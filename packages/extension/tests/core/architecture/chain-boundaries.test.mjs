import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ts = createRequire(import.meta.url)('typescript')
const repoRoot = path.resolve(fileURLToPath(new URL('../../../../..', import.meta.url)))
const srcRoot = path.join(repoRoot, 'packages/extension/src')
const baselineDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'chain-boundary-baseline')
const suffixes = ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js']
const families = ['bitcoin', 'evm', 'near', 'solana', 'zcash']
const buckets = [...families, 'shared']
const forbiddenDirs = [
  'background',
  'popup',
  'services',
  'store',
  'content-script',
  'infrastructure/keyring'
]
const rootAllowlist = new Set([
  'packages/extension/src/infrastructure/chains/rpc-endpoints.ts',
  'packages/extension/src/infrastructure/chains/rpc-registry-client.ts',
  'packages/extension/src/infrastructure/chains/nym-private-broadcast-preferences.ts',
  'packages/extension/src/infrastructure/chains/zero-indexer-preferences.ts'
])
const publicEntry =
  /^packages\/extension\/src\/infrastructure\/chains\/(?:index\.(?:ts|tsx|js)|(?:bitcoin|evm|near|solana|zcash|shared)\/index\.(?:ts|tsx|js))$/

function repoRelative(absPath) {
  return path.relative(repoRoot, absPath).split(path.sep).join('/')
}

function listSources(directory, files) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) listSources(fullPath, files)
    else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      files.push(fullPath)
    }
  }
}

function literalText(node) {
  if (!node) return null
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  return null
}

function oneLine(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function moduleEdges(absPath) {
  const source = readFileSync(absPath, 'utf8')
  const kind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sourceFile = ts.createSourceFile(absPath, source, ts.ScriptTarget.Latest, false, kind)
  const edges = []
  const visit = node => {
    if (ts.isImportDeclaration(node)) {
      edges.push(literalText(node.moduleSpecifier) ?? oneLine(node.moduleSpecifier.getText(sourceFile)))
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      edges.push(literalText(node.moduleSpecifier) ?? oneLine(node.moduleSpecifier.getText(sourceFile)))
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const argument = node.arguments[0]
      if (argument) edges.push(literalText(argument) ?? oneLine(argument.getText(sourceFile)))
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return edges
}

function resolveExisting(fromAbs, specifier) {
  const bare = specifier.split('?')[0]
  let base
  if (bare.startsWith('@/')) base = path.join(srcRoot, bare.slice(2))
  else if (bare.startsWith('.')) base = path.resolve(path.dirname(fromAbs), bare)
  else return null
  for (const suffix of suffixes) {
    const candidate = base + suffix
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

function intentRepoPath(fromAbs, specifier) {
  const bare = specifier.split('?')[0]
  if (bare.startsWith('@/')) return `packages/extension/src/${bare.slice(2)}`
  if (!bare.startsWith('.')) return null
  const relative = path.relative(repoRoot, path.resolve(path.dirname(fromAbs), bare))
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null
  return relative.split(path.sep).join('/')
}

function chainsBucket(repoPath) {
  if (!repoPath) return null
  const normalized = repoPath.split('?')[0].replace(/\\/g, '/')
  const marker = 'infrastructure/chains/'
  const index = normalized.indexOf(marker)
  if (index < 0) {
    return normalized.endsWith('infrastructure/chains') ? { bucket: 'shared', kind: 'root' } : null
  }
  const segment = normalized
    .slice(index + marker.length)
    .split('/')[0]
    .replace(/\.(ts|tsx|js)$/, '')
  if (!segment) return { bucket: 'shared', kind: 'root' }
  if (families.includes(segment)) return { bucket: segment, kind: 'family' }
  if (segment === 'shared') return { bucket: 'shared', kind: 'shared' }
  return { bucket: 'shared', kind: 'root' }
}

function isForbidden(srcRelative) {
  const relative = srcRelative.replace(/\\/g, '/').split('?')[0]
  const withoutExtension = relative.replace(/\.(ts|tsx|js)$/, '')
  const bare = withoutExtension.endsWith('/index')
    ? withoutExtension.slice(0, -'/index'.length)
    : withoutExtension
  if (bare === 'lib/runtime-request') return true
  return forbiddenDirs.some(
    dir =>
      relative === dir ||
      relative.startsWith(`${dir}/`) ||
      bare === dir ||
      bare.startsWith(`${dir}/`)
  )
}

function isAliasEntry(specifier) {
  if (!specifier.startsWith('@/infrastructure/chains')) return false
  const body = specifier
    .slice(2)
    .split('?')[0]
    .replace(/\.(ts|tsx|js)$/, '')
    .replace(/\/index$/, '')
  return (
    body === 'infrastructure/chains' ||
    families.concat('shared').some(name => body === `infrastructure/chains/${name}`)
  )
}

function entryLine(source, target, rule) {
  if (/\s/.test(source) || /\s/.test(target)) {
    throw new Error(`Boundary entry has whitespace: ${source} -> ${target}`)
  }
  return `${source} ${target} ${rule}`
}

function classify(sourceAbs, specifier) {
  const sourceRel = repoRelative(sourceAbs)
  const sourceLoc = chainsBucket(sourceRel)
  const resolvedAbs = resolveExisting(sourceAbs, specifier)
  const resolvedRel = resolvedAbs ? repoRelative(resolvedAbs) : null
  const intentRel = resolvedRel ? null : intentRepoPath(sourceAbs, specifier)
  const targetLoc = chainsBucket(resolvedRel ?? intentRel ?? '')
  const srcRelative = resolvedAbs
    ? path.relative(srcRoot, resolvedAbs).split(path.sep).join('/')
    : intentRel?.startsWith('packages/extension/src/')
      ? intentRel.slice('packages/extension/src/'.length)
      : null
  const label = resolvedRel ?? specifier

  if (
    sourceLoc?.kind === 'family' &&
    targetLoc?.kind === 'family' &&
    sourceLoc.bucket !== targetLoc.bucket
  ) {
    return { bucket: sourceLoc.bucket, line: entryLine(sourceRel, label, 'R1') }
  }
  if (sourceLoc && srcRelative && isForbidden(srcRelative)) {
    return { bucket: sourceLoc.bucket, line: entryLine(sourceRel, label, 'R2') }
  }
  if (!sourceLoc && targetLoc) {
    if (resolvedRel && (rootAllowlist.has(resolvedRel) || publicEntry.test(resolvedRel))) return null
    if (!resolvedRel && isAliasEntry(specifier)) return null
    return { bucket: targetLoc.bucket, line: entryLine(sourceRel, label, 'R3') }
  }
  return null
}

export function collectBoundaryBaselines() {
  if (!existsSync(path.join(srcRoot, 'background/runtime/all-routes.ts'))) {
    throw new Error(`Repo root is not the extension workspace: ${repoRoot}`)
  }
  const grouped = Object.fromEntries(buckets.map(name => [name, new Set()]))
  const files = []
  listSources(srcRoot, files)
  for (const file of files) {
    for (const specifier of moduleEdges(file)) {
      if (!specifier) continue
      const violation = classify(file, specifier)
      if (!violation) continue
      if (!grouped[violation.bucket]) throw new Error(`Unattributed boundary violation ${violation.line}`)
      grouped[violation.bucket].add(violation.line)
    }
  }
  return {
    scanned: files.length,
    baselines: Object.fromEntries(buckets.map(name => [name, [...grouped[name]].sort()]))
  }
}

const collected = collectBoundaryBaselines()

for (const name of buckets) {
  test(`chain boundary baseline ${name}`, () => {
    assert.ok(collected.scanned > 0, 'scanned no source files')
    const baseline = JSON.parse(readFileSync(path.join(baselineDir, `${name}.json`), 'utf8'))
    assert.ok(Array.isArray(baseline), `${name}.json must be an array of strings`)
    assert.ok(
      baseline.every(line => typeof line === 'string'),
      `${name}.json must be an array of strings`
    )
    assert.deepEqual(baseline, [...baseline].sort(), `${name}.json entries must be sorted`)
    assert.equal(new Set(baseline).size, baseline.length, `${name}.json has duplicate entries`)
    const actual = collected.baselines[name]
    const problems = []
    for (const line of actual) {
      if (!baseline.includes(line)) problems.push(`baseline is missing ${line}`)
    }
    for (const line of baseline) {
      if (!actual.includes(line)) problems.push(`baseline entry is no longer a violation: ${line}`)
    }
    assert.deepEqual(actual, baseline, problems.join('\n'))
  })
}
