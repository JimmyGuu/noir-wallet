import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ts = createRequire(import.meta.url)('typescript')
const repoRoot = path.resolve(fileURLToPath(new URL('../../../../..', import.meta.url)))
const srcRoot = path.join(repoRoot, 'packages/extension/src')
const fixturePath = path.join(
  repoRoot,
  'packages/extension/tests/fixtures/runtime-route-contract.json'
)
const suffixes = ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js']
const routeKeys = [
  'type',
  'auth',
  'action',
  'chain',
  'handler',
  'parsed',
  'keepPayloadAction',
  'restoreActionFrom'
]
const methodExports = [
  ['ZCASH_DAPP_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/zcash.ts'],
  ['EVM_DAPP_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/evm.ts'],
  ['BITCOIN_DAPP_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/bitcoin.ts'],
  ['NEAR_DAPP_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/near.ts'],
  ['SOLANA_DAPP_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/solana.ts'],
  [
    'NATIVE_TRANSFER_DAPP_RUNTIME_METHODS',
    'packages/extension/src/core/dapp/methods/native-transfer.ts'
  ],
  ['CAIP25_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/caip25.ts'],
  ['SHIELD_DAPP_RUNTIME_METHODS', 'packages/extension/src/core/dapp/methods/shield.ts']
]
const sourceCache = new Map()
const resolveCache = new Map()
const arrayCache = new Map()

function repoRelative(absPath) {
  return path.relative(repoRoot, absPath).split(path.sep).join('/')
}

function loadSource(absPath) {
  const cached = sourceCache.get(absPath)
  if (cached) return cached
  const kind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sourceFile = ts.createSourceFile(
    absPath,
    readFileSync(absPath, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    kind
  )
  sourceCache.set(absPath, sourceFile)
  return sourceFile
}

function literalText(node) {
  if (!node) return null
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  return null
}

function snippet(sourceFile, node) {
  return node.getText(sourceFile).replace(/\s+/g, ' ').slice(0, 160)
}

function fail(sourceFile, node, message) {
  const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
  throw new Error(
    `${message} (${repoRelative(sourceFile.fileName)}:${position.line + 1}:${position.character + 1}) ${snippet(sourceFile, node)}`
  )
}

function unwrap(node) {
  let current = node
  while (
    current &&
    (current.kind === ts.SyntaxKind.AsExpression ||
      current.kind === ts.SyntaxKind.SatisfiesExpression ||
      current.kind === ts.SyntaxKind.ParenthesizedExpression ||
      current.kind === ts.SyntaxKind.TypeAssertionExpression ||
      current.kind === ts.SyntaxKind.NonNullExpression)
  ) {
    current = current.expression
  }
  return current
}

function hasModifier(node, kind) {
  const modifiers = typeof ts.getModifiers === 'function' ? ts.getModifiers(node) : node.modifiers
  return modifiers?.some(modifier => modifier.kind === kind) ?? false
}

function resolveModule(fromAbs, specifier) {
  const cacheKey = `${fromAbs}\0${specifier}`
  if (resolveCache.has(cacheKey)) return resolveCache.get(cacheKey)
  const bare = specifier.split('?')[0]
  let base
  if (bare.startsWith('@/')) base = path.join(srcRoot, bare.slice(2))
  else if (bare.startsWith('.')) base = path.resolve(path.dirname(fromAbs), bare)
  else throw new Error(`Unresolved route module ${specifier} from ${repoRelative(fromAbs)}`)
  for (const suffix of suffixes) {
    const candidate = base + suffix
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      resolveCache.set(cacheKey, candidate)
      return candidate
    }
  }
  throw new Error(`Unresolved route module ${specifier} from ${repoRelative(fromAbs)}`)
}

function topLevelInitializer(sourceFile, name) {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name) {
        return declaration.initializer ?? null
      }
    }
  }
  return null
}

function localCallable(sourceFile, name) {
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return statement
    if (!ts.isVariableStatement(statement)) continue
    for (const declaration of statement.declarationList.declarations) {
      if (
        !ts.isIdentifier(declaration.name) ||
        declaration.name.text !== name ||
        !declaration.initializer
      ) {
        continue
      }
      const initializer = unwrap(declaration.initializer)
      if (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
        return initializer
    }
  }
  return null
}

function findBinding(sourceFile, name) {
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause) continue
    const specifier = literalText(statement.moduleSpecifier)
    if (!specifier) throw new Error(`Non-literal import in ${repoRelative(sourceFile.fileName)}`)
    const clause = statement.importClause
    if (clause.name?.text === name) return { kind: 'default', specifier }
    const bindings = clause.namedBindings
    if (!bindings) continue
    if (ts.isNamespaceImport(bindings) && bindings.name.text === name) {
      return { kind: 'namespace', specifier }
    }
    if (!ts.isNamedImports(bindings)) continue
    for (const element of bindings.elements) {
      if (element.name.text === name) {
        return {
          kind: 'named',
          specifier,
          imported: element.propertyName?.text ?? element.name.text
        }
      }
    }
  }
  if (topLevelInitializer(sourceFile, name) || localCallable(sourceFile, name))
    return { kind: 'local' }
  return { kind: 'missing' }
}

function starSpecifiers(sourceFile) {
  const specifiers = []
  for (const statement of sourceFile.statements) {
    if (!ts.isExportDeclaration(statement) || statement.exportClause || !statement.moduleSpecifier)
      continue
    const specifier = literalText(statement.moduleSpecifier)
    if (!specifier)
      throw new Error(`Non-literal star export in ${repoRelative(sourceFile.fileName)}`)
    specifiers.push(specifier)
  }
  return specifiers
}

function findDirectExport(sourceFile, name) {
  let reexport = null
  let localAlias = null
  for (const statement of sourceFile.statements) {
    if (ts.isVariableStatement(statement) && hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      for (const declaration of statement.declarationList.declarations) {
        if (
          ts.isIdentifier(declaration.name) &&
          declaration.name.text === name &&
          declaration.initializer
        ) {
          return { kind: 'expr', expr: declaration.initializer }
        }
      }
    }
    if (
      ts.isFunctionDeclaration(statement) &&
      statement.name?.text === name &&
      hasModifier(statement, ts.SyntaxKind.ExportKeyword)
    ) {
      return { kind: 'fn', fn: statement }
    }
    if (
      !ts.isExportDeclaration(statement) ||
      !statement.exportClause ||
      !ts.isNamedExports(statement.exportClause)
    ) {
      continue
    }
    for (const element of statement.exportClause.elements) {
      if (element.name.text !== name) continue
      const local = element.propertyName?.text ?? element.name.text
      if (statement.moduleSpecifier) {
        const specifier = literalText(statement.moduleSpecifier)
        if (!specifier) {
          throw new Error(
            `Non-literal re-export of ${name} in ${repoRelative(sourceFile.fileName)}`
          )
        }
        reexport = { kind: 'reexport', specifier, local }
      } else {
        localAlias = { kind: 'local', name: local }
      }
    }
  }
  return reexport ?? localAlias
}

function exportExists(absPath, name, stack) {
  const key = `exists:${absPath}#${name}`
  if (stack.has(key)) return false
  stack.add(key)
  const sourceFile = loadSource(absPath)
  if (findDirectExport(sourceFile, name)) return true
  for (const specifier of starSpecifiers(sourceFile)) {
    try {
      if (exportExists(resolveModule(absPath, specifier), name, stack)) return true
    } catch {
      // A broken star export is reported when no other export resolves the name.
    }
  }
  return false
}

function resolveExportExpr(absPath, name, stack) {
  const key = `export:${absPath}#${name}`
  if (stack.has(key)) throw new Error(`Cycle resolving ${name} from ${repoRelative(absPath)}`)
  stack.add(key)
  try {
    const sourceFile = loadSource(absPath)
    const direct = findDirectExport(sourceFile, name)
    if (direct?.kind === 'expr' || direct?.kind === 'fn') {
      return { sourceFile, expr: direct.expr ?? direct.fn }
    }
    if (direct?.kind === 'reexport') {
      return resolveExportExpr(resolveModule(absPath, direct.specifier), direct.local, stack)
    }
    if (direct?.kind === 'local') {
      const initializer = topLevelInitializer(sourceFile, direct.name)
      if (!initializer)
        throw new Error(`Export ${name} has no initializer in ${repoRelative(absPath)}`)
      return { sourceFile, expr: initializer }
    }
    const misses = []
    for (const specifier of starSpecifiers(sourceFile)) {
      let next
      try {
        next = resolveModule(absPath, specifier)
      } catch (error) {
        misses.push(error instanceof Error ? error.message : String(error))
        continue
      }
      if (exportExists(next, name, new Set(stack))) return resolveExportExpr(next, name, stack)
    }
    throw new Error(
      `Unresolved export ${name} from ${repoRelative(absPath)}${misses.length ? `: ${misses.join('; ')}` : ''}`
    )
  } finally {
    stack.delete(key)
  }
}

function isFreeze(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === 'freeze' &&
    ts.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === 'Object' &&
    node.arguments.length === 1
  )
}

function evalValue(sourceFile, expression, env, seen = new Set()) {
  const node = unwrap(expression)
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text
    for (const span of node.templateSpans) {
      const value = evalValue(sourceFile, span.expression, env, seen)
      if (typeof value !== 'string')
        fail(sourceFile, span.expression, 'Route template span must be a string')
      text += value + span.literal.text
    }
    return text
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (ts.isIdentifier(node)) {
    if (env.has(node.text)) return env.get(node.text)
    if (seen.has(node.text)) fail(sourceFile, node, `Cycle in route value ${node.text}`)
    seen.add(node.text)
    const initializer = topLevelInitializer(sourceFile, node.text)
    if (!initializer) fail(sourceFile, node, `Unresolved route value ${node.text}`)
    return evalValue(sourceFile, initializer, env, seen)
  }
  fail(sourceFile, node, 'Unresolved route value')
}

function propertyName(sourceFile, property) {
  if (ts.isComputedPropertyName(property.name)) fail(sourceFile, property, 'Computed route field')
  if (
    ts.isIdentifier(property.name) ||
    ts.isStringLiteral(property.name) ||
    ts.isNumericLiteral(property.name)
  ) {
    return property.name.text
  }
  fail(sourceFile, property, 'Unsupported route field name')
}

function routeFromObject(sourceFile, object, env) {
  const fields = {}
  for (const property of object.properties) {
    if (ts.isSpreadAssignment(property)) fail(sourceFile, property, 'Route object spread')
    if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) {
      fail(sourceFile, property, 'Unsupported route property')
    }
    const name = propertyName(sourceFile, property)
    if (Object.hasOwn(fields, name)) fail(sourceFile, property, `Duplicate route field ${name}`)
    const valueNode = ts.isShorthandPropertyAssignment(property)
      ? property.name
      : property.initializer
    fields[name] = evalValue(sourceFile, valueNode, env)
  }
  for (const key of Object.keys(fields)) {
    if (!routeKeys.includes(key)) fail(sourceFile, object, `Unexpected route field ${key}`)
  }
  for (const key of routeKeys) {
    if (key !== 'restoreActionFrom' && !Object.hasOwn(fields, key)) {
      fail(sourceFile, object, `Missing route field ${key}`)
    }
  }
  const stringField = key => {
    if (typeof fields[key] !== 'string') fail(sourceFile, object, `${key} must be a string`)
    return fields[key]
  }
  const booleanField = key => {
    if (typeof fields[key] !== 'boolean') fail(sourceFile, object, `${key} must be a boolean`)
    return fields[key]
  }
  return {
    type: stringField('type'),
    auth: stringField('auth'),
    action: stringField('action'),
    chain: stringField('chain'),
    handler: stringField('handler'),
    parsed: booleanField('parsed'),
    keepPayloadAction: booleanField('keepPayloadAction'),
    restoreActionFrom: Object.hasOwn(fields, 'restoreActionFrom')
      ? stringField('restoreActionFrom')
      : null
  }
}

function returnedObject(sourceFile, fn) {
  if ((ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && fn.body && !ts.isBlock(fn.body)) {
    const body = unwrap(fn.body)
    if (ts.isObjectLiteralExpression(body)) return body
  }
  if (fn.body && ts.isBlock(fn.body)) {
    const returns = fn.body.statements.filter(
      statement => ts.isReturnStatement(statement) && statement.expression
    )
    if (returns.length === 1) {
      const value = unwrap(returns[0].expression)
      if (ts.isObjectLiteralExpression(value)) return value
    }
  }
  fail(sourceFile, fn, 'Route helper must return an object')
}

function resolveCallable(sourceFile, name, stack) {
  const local = localCallable(sourceFile, name)
  if (local) return { sourceFile, fn: local }
  const binding = findBinding(sourceFile, name)
  if (binding.kind === 'named') {
    const file = resolveModule(sourceFile.fileName, binding.specifier)
    const exported = resolveExportExpr(file, binding.imported, stack)
    const fn = unwrap(exported.expr)
    if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn)) {
      return { sourceFile: exported.sourceFile, fn }
    }
  }
  throw new Error(`Unresolved route helper ${name} in ${repoRelative(sourceFile.fileName)}`)
}

function routeFromCall(sourceFile, call, stack) {
  if (!ts.isIdentifier(call.expression)) fail(sourceFile, call, 'Unsupported route call')
  const resolved = resolveCallable(sourceFile, call.expression.text, stack)
  const names = resolved.fn.parameters.map(parameter => {
    if (parameter.dotDotDotToken || !ts.isIdentifier(parameter.name)) {
      fail(resolved.sourceFile, parameter, 'Unsupported route parameter')
    }
    return parameter.name.text
  })
  if (call.arguments.length !== names.length) fail(sourceFile, call, 'Route call arity')
  const env = new Map()
  names.forEach((name, index) => {
    env.set(name, evalValue(sourceFile, call.arguments[index], new Map()))
  })
  return routeFromObject(resolved.sourceFile, returnedObject(resolved.sourceFile, resolved.fn), env)
}

function expandFromExport(absPath, name, stack) {
  const key = `array:${absPath}#${name}`
  if (arrayCache.has(key)) return arrayCache.get(key)
  if (stack.has(key))
    throw new Error(`Cycle resolving routes ${name} from ${repoRelative(absPath)}`)
  stack.add(key)
  try {
    const resolved = resolveExportExpr(absPath, name, stack)
    const value = expandArrayExpr(resolved.sourceFile, resolved.expr, stack)
    arrayCache.set(key, value)
    return value
  } finally {
    stack.delete(key)
  }
}

function expandIdentifier(sourceFile, name, stack) {
  const binding = findBinding(sourceFile, name)
  if (binding.kind === 'named') {
    return expandFromExport(
      resolveModule(sourceFile.fileName, binding.specifier),
      binding.imported,
      stack
    )
  }
  if (binding.kind === 'default') {
    throw new Error(
      `Default route import ${name} from ${binding.specifier} in ${repoRelative(sourceFile.fileName)}`
    )
  }
  if (binding.kind === 'local') {
    const key = `localarray:${sourceFile.fileName}#${name}`
    if (stack.has(key)) throw new Error(`Cycle resolving routes ${name}`)
    stack.add(key)
    try {
      const initializer = topLevelInitializer(sourceFile, name)
      if (!initializer) {
        throw new Error(`Unresolved route name ${name} in ${repoRelative(sourceFile.fileName)}`)
      }
      return expandArrayExpr(sourceFile, initializer, stack)
    } finally {
      stack.delete(key)
    }
  }
  throw new Error(`Unresolved route name ${name} in ${repoRelative(sourceFile.fileName)}`)
}

function expandSpread(sourceFile, expression, stack) {
  const node = unwrap(expression)
  if (ts.isIdentifier(node)) return expandIdentifier(sourceFile, node.text, stack)
  if (
    ts.isPropertyAccessExpression(node) &&
    ts.isIdentifier(node.expression) &&
    ts.isIdentifier(node.name)
  ) {
    const binding = findBinding(sourceFile, node.expression.text)
    if (binding.kind === 'namespace') {
      return expandFromExport(
        resolveModule(sourceFile.fileName, binding.specifier),
        node.name.text,
        stack
      )
    }
  }
  fail(sourceFile, expression, 'Unresolved route spread')
}

function expandArrayExpr(sourceFile, expression, stack) {
  const node = unwrap(expression)
  if (isFreeze(node)) return expandArrayExpr(sourceFile, node.arguments[0], stack)
  if (ts.isIdentifier(node)) return expandIdentifier(sourceFile, node.text, stack)
  if (!ts.isArrayLiteralExpression(node)) fail(sourceFile, node, 'Unresolved route array')
  const routes = []
  for (const element of node.elements) {
    if (!element || element.kind === ts.SyntaxKind.OmittedExpression) {
      fail(sourceFile, node, 'Route array hole')
    }
    if (ts.isSpreadElement(element)) {
      routes.push(...expandSpread(sourceFile, element.expression, stack))
      continue
    }
    const value = unwrap(element)
    if (ts.isObjectLiteralExpression(value)) {
      routes.push(routeFromObject(sourceFile, value, new Map()))
      continue
    }
    if (ts.isCallExpression(value)) {
      routes.push(routeFromCall(sourceFile, value, stack))
      continue
    }
    fail(sourceFile, element, 'Unresolved route element')
  }
  return routes
}

function expandStringName(sourceFile, name, stack) {
  const binding = findBinding(sourceFile, name)
  if (binding.kind === 'named') {
    const file = resolveModule(sourceFile.fileName, binding.specifier)
    const resolved = resolveExportExpr(file, binding.imported, stack)
    return expandStrings(resolved.sourceFile, resolved.expr, stack)
  }
  if (binding.kind !== 'local') {
    throw new Error(`Unresolved method array ${name} in ${repoRelative(sourceFile.fileName)}`)
  }
  const key = `str:${sourceFile.fileName}#${name}`
  if (stack.has(key)) throw new Error(`Cycle in method array ${name}`)
  stack.add(key)
  try {
    const initializer = topLevelInitializer(sourceFile, name)
    if (!initializer)
      throw new Error(`Unresolved method array ${name} in ${repoRelative(sourceFile.fileName)}`)
    return expandStrings(sourceFile, initializer, stack)
  } finally {
    stack.delete(key)
  }
}

function expandStrings(sourceFile, expression, stack) {
  const node = unwrap(expression)
  if (isFreeze(node)) return expandStrings(sourceFile, node.arguments[0], stack)
  if (ts.isIdentifier(node)) return expandStringName(sourceFile, node.text, stack)
  if (!ts.isArrayLiteralExpression(node)) fail(sourceFile, node, 'Unresolved method array')
  const values = []
  for (const element of node.elements) {
    if (!element || element.kind === ts.SyntaxKind.OmittedExpression) {
      fail(sourceFile, node, 'Method array hole')
    }
    if (ts.isSpreadElement(element)) {
      const spread = unwrap(element.expression)
      if (!ts.isIdentifier(spread)) fail(sourceFile, element, 'Unresolved method spread')
      values.push(...expandStringName(sourceFile, spread.text, stack))
      continue
    }
    if (ts.isStringLiteral(element) || ts.isNoSubstitutionTemplateLiteral(element)) {
      values.push(element.text)
      continue
    }
    fail(sourceFile, element, 'Unresolved dApp method')
  }
  return values
}

function readExportedStrings(absPath, name) {
  const resolved = resolveExportExpr(absPath, name, new Set())
  return expandStrings(resolved.sourceFile, resolved.expr, new Set())
}

function readLocalStrings(absPath, name) {
  const sourceFile = loadSource(absPath)
  const initializer = topLevelInitializer(sourceFile, name)
  if (!initializer) throw new Error(`Missing ${name} in ${repoRelative(absPath)}`)
  return expandStrings(sourceFile, initializer, new Set())
}

export function collectRuntimeRouteContract() {
  const allRoutes = path.join(srcRoot, 'background/runtime/all-routes.ts')
  if (!existsSync(allRoutes))
    throw new Error(`Repo root is not the extension workspace: ${repoRoot}`)
  const routes = expandFromExport(allRoutes, 'allRuntimeRoutes', new Set())
  if (routes.length === 0) throw new Error('allRuntimeRoutes resolved to an empty list')
  const dappMethods = {}
  for (const [name, relativePath] of methodExports) {
    const values = readExportedStrings(path.join(repoRoot, relativePath), name)
    if (values.length === 0) throw new Error(`${name} resolved to an empty list`)
    dappMethods[name] = values
  }
  const approvalActions = readLocalStrings(
    path.join(srcRoot, 'popup/services/dapp-approval-request.ts'),
    'SUPPORTED_APPROVAL_ACTIONS'
  )
  if (approvalActions.length === 0)
    throw new Error('SUPPORTED_APPROVAL_ACTIONS resolved to an empty list')
  return { routes, dappMethods, approvalActions }
}

test('runtime route contract matches the snapshot', () => {
  const actual = `${JSON.stringify(collectRuntimeRouteContract(), null, 2)}\n`
  assert.equal(readFileSync(fixturePath, 'utf8'), actual)
})
