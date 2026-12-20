import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { formatDayFirst } from '../src/home/privacy/format.ts'
import { COMING_SOON, NOIR_CHAINS, isDay } from '../src/home/privacy/pq.ts'
import {
  NOTES_CHECKED,
  PQ_NOTES,
  PQ_UPCOMING,
  currentNotes,
  isAhead
} from '../src/home/privacy/pq-notes.ts'
import {
  byStatus,
  chainFromHash,
  chainHash,
  chainStatus,
  partWords,
  statusGroups,
  statusStep,
  usesAppsStage
} from '../src/home/privacy/pq-status.ts'
import { PQ_METRICS, PQ_STAGES } from '../src/home/privacy/types.ts'

function chain(id, accounts, extra = {}) {
  const parts = Object.fromEntries(PQ_METRICS.map(metric => [metric, 'research']))
  return { id, name: id, symbol: id, layer: 'L1', parts: { ...parts, accounts, ...extra } }
}

test('the six stages fold into four steps, by the accounts stage', () => {
  assert.deepEqual(
    PQ_STAGES.map(stage => chainStatus(chain('sui', stage))),
    ['research', 'planned', 'testing', 'testing', 'available', 'available']
  )
  // Nothing of its own to show yet
  assert.equal(chainStatus(chain('linea', 'follows-l1')), 'research')
  assert.equal(statusStep('research'), 1)
  assert.equal(statusStep('available'), 4)
  assert.equal(partWords('mainnet', 'accounts'), 'Opt-in on mainnet')
  assert.equal(partWords('not-applicable', 'consensus'), 'Already PQ')
})

test('Polygon reads as Testing from its devnet checks, never Available from them', () => {
  const devnet = chain('polygon', 'research', { apps: 'devnet' })
  assert.equal(chainStatus(devnet), 'testing')
  assert.ok(usesAppsStage(devnet))
  assert.equal(chainStatus(chain('polygon', 'research', { apps: 'mainnet' })), 'testing')
  assert.equal(chainStatus(chain('polygon', 'research')), 'research')
  const live = chain('polygon', 'mainnet', { apps: 'mainnet' })
  assert.equal(chainStatus(live), 'available')
  assert.equal(usesAppsStage(live), false)
  // Any other chain keeps to its accounts
  assert.equal(chainStatus(chain('base', 'research', { apps: 'devnet' })), 'research')
})

test('the board puts Noir’s chains first in a step; the list runs furthest along first', () => {
  const chains = [
    chain('aptos', 'research'),
    chain('base', 'research'),
    chain('zcash', 'mainnet'),
    chain('algorand', 'mainnet')
  ]
  const ids = list => list.map(item => item.id)
  const groups = statusGroups(chains)
  assert.deepEqual(
    groups.map(group => [group.status, ids(group.chains)]),
    [
      ['available', ['zcash', 'algorand']],
      ['testing', []],
      ['planned', []],
      ['research', ['base', 'aptos']]
    ]
  )
  assert.deepEqual(ids(byStatus(chains)), ['algorand', 'zcash', 'aptos', 'base'])
})

test('a chain’s panel has its own address', () => {
  assert.equal(chainHash('bnb-chain'), '#chain-bnb-chain')
  assert.equal(chainFromHash('#chain-bnb-chain'), 'bnb-chain')
  assert.equal(chainFromHash('#railgun'), null)
  assert.equal(chainFromHash('#chain-'), null)
  assert.equal(chainFromHash('#chain-<b>'), null)
})

test('every chain in Noir or coming to it has notes, with days that read', () => {
  const ids = [...NOIR_CHAINS, ...COMING_SOON]
  assert.deepEqual(Object.keys(PQ_NOTES).sort(), [...ids].sort())
  assert.ok(isDay(NOTES_CHECKED))
  for (const [id, notes] of Object.entries(PQ_NOTES)) {
    for (const item of [...notes.ahead, notes.hint ?? {}]) {
      if (item.until !== undefined) assert.ok(isDay(item.until), `${id}: ${item.until}`)
    }
    const days = notes.done.map(item => Date.parse(`${item.date} UTC`))
    assert.ok(
      days.every(day => day <= Date.parse(NOTES_CHECKED)),
      id
    )
    assert.deepEqual(
      days,
      [...days].sort((a, b) => b - a),
      `${id}: newest first`
    )
  }
  for (const item of PQ_UPCOMING) {
    assert.ok(ids.includes(item.chain), item.chain)
    assert.ok(isDay(item.until), item.until)
  }
  const untils = PQ_UPCOMING.map(item => item.until)
  assert.deepEqual(untils, [...untils].sort())
})

test('notes stop once the chain moves to another step, and dates pass at the end of their day', () => {
  assert.equal(currentNotes(chain('base', 'research')), PQ_NOTES.base)
  assert.equal(currentNotes(chain('base', 'public-testnet')), null)
  assert.equal(currentNotes(chain('sui', 'mainnet')), null)
  const item = { until: '2026-12-21' }
  assert.equal(isAhead(item, Date.parse('2026-12-21T23:59:00Z')), true)
  assert.equal(isAhead(item, Date.parse('2026-12-22T00:00:00Z')), false)
  assert.equal(isAhead({}, Date.parse('2030-01-01T00:00:00Z')), true)
  assert.equal(formatDayFirst('2026-12-07'), '7 Dec 2026')
})

test('the tracker keeps the site’s typeface, with Doto for its large figures only', () => {
  const css = readFileSync(new URL('../src/home/pq-readiness.css', import.meta.url), 'utf8')
  const families = [...css.matchAll(/(?:font-family|font)\s*:\s*([^;]+);/g)].map(match => match[1])
  assert.deepEqual(families.sort(), ["'Doto', ui-monospace, monospace", 'inherit'])
  for (const [, weight] of css.matchAll(/font-weight\s*:\s*([^;]+);/g)) {
    assert.ok(['400', '500', '600', '700'].includes(weight), `font-weight: ${weight}`)
  }
})
