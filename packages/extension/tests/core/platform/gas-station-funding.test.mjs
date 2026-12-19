import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import {
  calculateGasFunding,
  validateGasFundingRange
} from '../../../src/popup/pages/gas-station/gas-panel/requirement.ts'
import {
  resolveGasStationFunding,
  createGasStationOperation
} from '../../../src/popup/pages/gas-station/gas-panel/operation.ts'
import {
  defaultGasPayer,
  resolveGasStationFamily,
  supportsGasStation
} from '../../../src/popup/pages/gas-station/gas-panel/dispatch.ts'
import { previewGasFunding } from '../../../src/popup/pages/gas-station/gas-panel/funding.ts'
import {
  requestGasThenContinue,
  gasRequestPollDelay
} from '../../../src/popup/pages/gas-station/gas-panel/request-gas.ts'
import {
  exceedsGasStationBalance,
  feeGwei,
  fixedFour,
  gasTokenUsd,
  indicativeFreezeUsd
} from '../../../src/popup/pages/gas-station/gas-panel/fee-display.ts'
import { openEvmGasStationReview } from '../../../src/popup/pages/gas-station/gas-panel/evm.ts'
import { confirmWithGasStation } from '../../../src/popup/pages/gas-station/gas-panel/confirm.ts'
import { gasStationSubmissionCopy } from '../../../src/popup/pages/gas-station/gas-panel/submission.ts'

test('Gas Station fee display rounds rates and USD to four decimals without floating-point loss', () => {
  assert.equal(feeGwei('23190000000000', '100000'), '0.2319 Gwei')
  assert.equal(feeGwei('1', '21000'), '0.0000 Gwei')
  assert.equal(gasTokenUsd('1250000000000000', 18, '3500.12345'), '4.3751543125')
  assert.equal(gasTokenUsd('9007199254740993', 18, '1'), '0.009007199254740993')
  assert.equal(fixedFour('0.025249'), '0.0252')
  const quote = {
    price: '2',
    estimated_freeze_usd: '0.0252',
    freeze_buffer_rate: '0.02',
    service_fee_rate: '0.01'
  }
  assert.equal(indicativeFreezeUsd('20000000000000000', '10000000000000000', quote, 18), '0.0458')
  assert.equal(indicativeFreezeUsd('5000000000000000', '10000000000000000', quote, 18), '0.0149')
  assert.equal(exceedsGasStationBalance('0.0253', '0.0252'), true)
  assert.equal(exceedsGasStationBalance('0.0252', '0.0252'), false)
})

test('Gas Station funds the full network fee regardless of native balance and never covers principal', () => {
  assert.equal(
    calculateGasFunding({ nativeBalance: '105', nativePrincipal: '100', maximumNetworkFee: '20' }),
    '20'
  )
  assert.equal(
    calculateGasFunding({ nativeBalance: '120', nativePrincipal: '100', maximumNetworkFee: '20' }),
    '20'
  )
  assert.equal(
    calculateGasFunding({
      nativeBalance: '9007199254740993',
      nativePrincipal: '0',
      maximumNetworkFee: '20'
    }),
    '20'
  )
  assert.throws(
    () =>
      calculateGasFunding({ nativeBalance: '99', nativePrincipal: '100', maximumNetworkFee: '20' }),
    /principal/
  )
  assert.equal(validateGasFundingRange('15', '10', '20'), true)
  assert.equal(validateGasFundingRange('0', '0', '0'), false)
  assert.equal(validateGasFundingRange('21', '10', '20'), false)
  const chain = {
    chain: 'eth',
    chain_family: 'evm',
    chain_id: 1,
    gas_enabled: true,
    gas_min_amount: '10',
    gas_max_amount: '20'
  }
  const operation = {
    scope: 'wallet:account:eth',
    chain: 'eth',
    chainId: 'eip155:1',
    sourceAddress: '0x123',
    nativeBalance: '105',
    nativePrincipal: '100',
    maximumNetworkFee: '20',
    feeLoading: false,
    supported: true
  }
  assert.equal(resolveGasStationFunding([chain], operation)?.amount, '20')
  assert.equal(resolveGasStationFunding([chain], { ...operation, chainId: 'eip155:2' }), null)
  assert.equal(
    resolveGasStationFunding([chain], { ...operation, nativeBalance: '125' })?.amount,
    '20'
  )
  assert.equal(resolveGasStationFunding([chain], { ...operation, maximumNetworkFee: '9' }), null)
  assert.equal(resolveGasStationFunding([chain], { ...operation, maximumNetworkFee: '21' }), null)
  const { chain: _chain, supported: _supported, ...input } = operation
  assert.deepEqual(createGasStationOperation(input), operation)
  assert.equal(createGasStationOperation({ ...input, chainId: 'eip155:8453' }).supported, false)
  assert.equal(createGasStationOperation({ ...input, chainId: 'eip155:10' }).supported, false)
  assert.equal(resolveGasStationFamily('eip155:1'), 'evm')
  assert.equal(resolveGasStationFamily('eip155:8453'), null)
  assert.equal(resolveGasStationFamily('solana:mainnet'), null)
  assert.equal(
    supportsGasStation({ chainId: 'eip155:1', family: 'evm', sourceDomain: 'public' }),
    true
  )
  assert.equal(
    supportsGasStation({ chainId: 'eip155:56', family: 'evm', sourceDomain: 'private' }),
    true
  )
  assert.equal(
    supportsGasStation({ chainId: 'eip155:1', family: 'evm', sourceDomain: 'shield' }),
    false
  )
  assert.equal(
    supportsGasStation({ chainId: 'eip155:8453', family: 'evm', sourceDomain: 'public' }),
    false
  )
  assert.equal(supportsGasStation({ chainId: 'solana:mainnet', family: 'solana' }), false)
  assert.equal(supportsGasStation({}), false)
  assert.equal(defaultGasPayer({ priority: false, supported: true }), 'token')
  assert.equal(defaultGasPayer({ priority: true, supported: false }), 'token')
  assert.equal(defaultGasPayer({ priority: true, supported: true }), 'station')
  assert.equal(defaultGasPayer({ priority: false, supported: false }), 'token')
  const opened = openEvmGasStationReview({
    intentKey: 'send:1',
    sourceAddress: '0xabc',
    nativeBalance: '105',
    nativePrincipal: '100',
    maximumNetworkFee: '20',
    scope: 'wallet:account:eth',
    chainId: 'eip155:1',
    feeKey: 'send:1:fast'
  })
  assert.equal(opened.ok, true)
  if (opened.ok) {
    assert.deepEqual(opened.review, {
      intentKey: 'send:1',
      chainId: 'eip155:1',
      chain: 'eth',
      sourceAddress: '0xabc',
      feeRaw: '20',
      feeKey: 'send:1:fast'
    })
  }
  assert.equal(
    openEvmGasStationReview({
      intentKey: 'send:1',
      sourceAddress: '0xabc',
      nativeBalance: '99',
      nativePrincipal: '100',
      maximumNetworkFee: '20',
      scope: 'wallet:account:eth',
      chainId: 'eip155:1',
      feeKey: 'send:1:fast'
    }).ok,
    false
  )
})

test('Gas Station confirm continues token payers and funds station payers only when the fee key matches', async () => {
  let continued = 0
  const token = await confirmWithGasStation({
    payer: 'token',
    chainId: 'eip155:1',
    review: null,
    openReview: () => ({ ok: false, error: 'unused' }),
    fund: async () => {
      throw new Error('token payer must not fund')
    },
    feeKey: 'send:1:fast',
    continue: async () => {
      continued += 1
    },
    describeError: () => 'failed'
  })
  assert.equal(token.error, null)
  assert.equal(continued, 1)

  const review = {
    intentKey: 'send:1',
    chainId: 'eip155:1',
    chain: 'eth',
    sourceAddress: '0xabc',
    feeRaw: '20',
    feeKey: 'send:1:fast'
  }
  const funded = []
  const station = await confirmWithGasStation({
    payer: 'station',
    chainId: 'eip155:1',
    review,
    openReview: () => ({ ok: true, review }),
    fund: async request => {
      funded.push(request.feeKey)
      if (request.review.feeKey !== request.feeKey) {
        return { error: 'The transaction changed. Refresh the Gas Station quote.' }
      }
      await request.continue()
      return { error: null }
    },
    feeKey: 'send:1:fast',
    continue: async () => {
      continued += 1
    },
    describeError: () => 'failed'
  })
  assert.equal(station.error, null)
  assert.equal(continued, 2)
  assert.deepEqual(funded, ['send:1:fast'])

  const stale = await confirmWithGasStation({
    payer: 'station',
    chainId: 'eip155:1',
    review,
    openReview: () => ({ ok: true, review }),
    fund: async request => {
      if (request.review.feeKey !== request.feeKey) {
        return { error: 'The transaction changed. Refresh the Gas Station quote.' }
      }
      await request.continue()
      return { error: null }
    },
    feeKey: 'send:1:standard',
    continue: async () => {
      continued += 1
    },
    describeError: () => 'failed'
  })
  assert.equal(stale.error, 'The transaction changed. Refresh the Gas Station quote.')
  assert.equal(continued, 2)
  assert.deepEqual(gasStationSubmissionCopy('funding', 'SENT'), {
    submissionTitle: 'Requesting gas',
    submissionDescription: 'Sent, waiting for confirmation'
  })
  assert.deepEqual(gasStationSubmissionCopy('funding', 'PENDING'), {
    submissionTitle: 'Requesting gas',
    submissionDescription: 'Processing'
  })
  assert.equal(gasStationSubmissionCopy('submitting', 'SETTLED'), undefined)
})

test('Gas Station quote requests only the chain and amount', async () => {
  const calls = []
  const request = { chain: 'eth', amount: '20' }
  const api = {
    quote: async (chain, amount) => {
      calls.push([chain, amount])
      return {
        price: '1',
        price_time: 1,
        amount_usd: '1',
        freeze_buffer_rate: '0',
        service_fee_rate: '0',
        estimated_freeze_usd: '1'
      }
    }
  }
  assert.equal((await previewGasFunding(request, () => request, api)).estimated_freeze_usd, '1')
  assert.deepEqual(calls, [['eth', '20']])
  await assert.rejects(
    previewGasFunding(request, () => ({ chain: 'eth', amount: '21' }), api),
    /changed/
  )
})

test('Gas request polling continues only after SETTLED and reuses the supplied key', async () => {
  assert.equal(gasRequestPollDelay(0, 2_500), 2_500)
  assert.equal(gasRequestPollDelay(0, 180_001), 15_000)
  const statuses = ['PENDING', 'SENT', 'SETTLED']
  let reads = 0
  let continued = 0
  const keys = []
  const api = {
    createGasRequest: async body => {
      keys.push(body.idempotency_key)
      return { id: '9', status: 'PENDING' }
    },
    gasRequest: async () => ({ status: statuses[reads++ % statuses.length], error: null })
  }
  const input = {
    api,
    request: { chain: 'eth', recipient: '0xabc', amount: '20' },
    idempotencyKey: 'same-key',
    signal: new AbortController().signal,
    onStatus: () => {},
    wait: async () => {},
    continue: async () => {
      continued += 1
    }
  }
  await requestGasThenContinue(input)
  await requestGasThenContinue(input)
  assert.equal(continued, 2)
  assert.deepEqual(keys, ['same-key', 'same-key'])
  assert.equal(reads, 6)
})

test('Gas request terminal failures do not continue the transaction', async () => {
  for (const status of ['RELEASED', 'REJECTED']) {
    let continued = 0
    await assert.rejects(
      requestGasThenContinue({
        api: {
          createGasRequest: async () => ({ id: '9', status: 'PENDING' }),
          gasRequest: async () => ({
            status,
            error: status === 'REJECTED' ? 'Recipient is not bound' : null
          })
        },
        request: { chain: 'eth', recipient: '0xabc', amount: '20' },
        idempotencyKey: 'once',
        signal: new AbortController().signal,
        onStatus: () => {},
        wait: async () => {},
        continue: async () => {
          continued += 1
        }
      }),
      status === 'REJECTED' ? /not bound/ : /released/
    )
    assert.equal(continued, 0)
  }
})

test('An aborted gas request does not continue the transaction', async () => {
  let continued = 0
  const controller = new AbortController()
  await assert.rejects(
    requestGasThenContinue({
      api: {
        createGasRequest: async () => ({ id: '9', status: 'PENDING' }),
        gasRequest: async () => ({ status: 'SETTLED', error: null })
      },
      request: { chain: 'eth', recipient: '0xabc', amount: '20' },
      idempotencyKey: 'once',
      signal: controller.signal,
      onStatus: () => {},
      wait: async () => {
        controller.abort()
      },
      continue: async () => {
        continued += 1
      }
    })
  )
  assert.equal(continued, 0)
})
