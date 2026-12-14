import assert from 'node:assert/strict'
import test from 'node:test'
import { WALLET_CONFIG } from '../../../../src/config/wallet.ts'
import { extendAccountHistoryBatch } from '../../../../src/core/worker/account-history.ts'
import { createAccountHistoryEvidenceLoader } from '../../../../src/core/worker/account-history-evidence.ts'

const range = { startHeight: 419200, endExclusive: 419202 }
const retained = {
  birthdayHeight: range.endExclusive,
  compatibility: 'compatible',
  ranges: [{ startHeight: range.endExclusive, endHeightExclusive: 419300 }]
}
const refused = { ...retained, compatibility: 'unverifiedTransparentHistory' }
const genesis = '00040fe8ec8471911baa1db1266ea15d' + '0'.repeat(32)

test('returns incompatible for transparent refusal before or after evidence, only applies proven coverage', async () => {
  const load = async () => Uint8Array.of(42)
  const apply = (before, scan) =>
    extendAccountHistoryBatch(
      { get_account_history_coverage: async () => before, extend_account_history_batch: scan },
      3,
      range,
      range.startHeight,
      load
    )
  assert.equal(await apply(refused, assert.fail), 'incompatible')
  assert.equal(await apply(retained, async () => refused), 'incompatible')
  await assert.rejects(
    apply(retained, async () => ({ ...refused, birthdayHeight: range.startHeight }))
  )
  await assert.rejects(apply(retained, async () => retained))
  assert.equal(
    await apply(retained, async (account, start, end, loadEvidence) => {
      assert.deepEqual([account, start, end], [3, range.startHeight, range.endExclusive])
      assert.equal(loadEvidence, load)
      return {
        ...retained,
        birthdayHeight: start,
        ranges: [{ startHeight: start, endHeightExclusive: 419300 }]
      }
    }),
    'applied'
  )
})

test('attests once per batch and sends only public selectors for bounded raw data', async context => {
  const requests = []
  let data = '0aFe'
  let nodeGenesis = genesis
  context.mock.method(globalThis, 'fetch', async (_url, init) => {
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'error')
    assert.equal(init.referrerPolicy, 'no-referrer')
    const request = JSON.parse(init.body)
    requests.push(request)
    return Response.json({ id: 1, result: request.method === 'getblockhash' ? nodeGenesis : data })
  })
  const controller = new AbortController()
  const load = createAccountHistoryEvidenceLoader('mainnet', range, controller.signal)
  const txId = 'a'.repeat(64)
  const block = { kind: 'block', height: range.startHeight, walletId: 'must never leave worker' }
  await assert.rejects(load({ ...block, height: range.endExclusive }))
  await assert.rejects(load({ kind: 'transaction', txId: 'invalid' }))
  assert.equal(requests.length, 0)
  const results = await Promise.all([load(block), load({ kind: 'transaction', txId })])
  assert.deepEqual(results, [Uint8Array.of(10, 254), Uint8Array.of(10, 254)])
  assert.deepEqual(
    requests,
    [
      ['getblockhash', [0]],
      ['getblock', [String(range.startHeight), 0]],
      ['getrawtransaction', [txId, 0]]
    ].map(([method, params]) => ({ jsonrpc: '2.0', id: 1, method, params }))
  )
  for (data of ['', 'xyz', 'af'.repeat(2_000_001), 'a'.repeat(4_002_000)]) {
    await assert.rejects(load(block))
  }
  controller.abort()
  await assert.rejects(load(block), { name: 'AbortError' })
  const callsBefore = requests.length
  nodeGenesis = '0'.repeat(64)
  await assert.rejects(
    createAccountHistoryEvidenceLoader('mainnet', range, new AbortController().signal)(block),
    /network mismatch/
  )
  assert.equal(requests.length, callsBefore + 1)
  await assert.rejects(
    createAccountHistoryEvidenceLoader('testnet', range, new AbortController().signal)(block),
    /node is unavailable/
  )
  assert.equal(requests.length, callsBefore + 1)
})

test('rejects history batches over the shared limit before touching wallet state', async () => {
  const oversized = {
    ...range,
    endExclusive: range.startHeight + WALLET_CONFIG.SYNC.BATCH_MAX_BLOCKS + 1
  }
  await assert.rejects(
    extendAccountHistoryBatch(
      { get_account_history_coverage: assert.fail, extend_account_history_batch: assert.fail },
      3,
      oversized,
      range.startHeight
    ),
    /Invalid Zcash history extension batch/
  )
})
