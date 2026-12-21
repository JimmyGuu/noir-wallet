import { test } from 'node:test'
import { expect } from '@playwright/test'

import {
  getIncognito,
  getNetworkExecutionCapabilities
} from '../../../src/popup/services/account-networks-client.ts'
import { createInitialProductChainRegistry } from '../../../src/core/chains/registry/index.ts'
const registry = createInitialProductChainRegistry('mainnet')
const canCompleteIncognitoSetup = value => getIncognito(value, 'mainnet').canSetup

function account({ walletSource, accountIndex = 0, chainIds }) {
  return {
    accountIndex,
    walletSource,
    networks: chainIds.map(id => ({ chain: registry.get(id), addresses: [] }))
  }
}

test('allows Incognito setup for EVM and NEAR index-0 private keys', () => {
  expect(
    canCompleteIncognitoSetup(
      account({
        walletSource: { kind: 'private-key', chainFamily: 'eip155' },
        chainIds: ['eip155:1']
      })
    )
  ).toBe(true)
  expect(
    canCompleteIncognitoSetup(
      account({
        walletSource: { kind: 'private-key', chainFamily: 'near' },
        chainIds: ['near:mainnet']
      })
    )
  ).toBe(true)
  expect(
    canCompleteIncognitoSetup(
      account({
        walletSource: { kind: 'software' },
        chainIds: ['eip155:1']
      })
    )
  ).toBe(true)
})

test('rejects later NEAR key indexes, hardware wallets, and missing accounts', () => {
  expect(
    canCompleteIncognitoSetup(
      account({
        walletSource: { kind: 'private-key', chainFamily: 'near' },
        accountIndex: 1,
        chainIds: ['near:mainnet']
      })
    )
  ).toBe(false)
  expect(
    canCompleteIncognitoSetup(
      account({
        walletSource: {
          kind: 'hardware',
          hardware: { vendor: 'ledger', capabilities: ['evm', 'near'] }
        },
        chainIds: ['eip155:1', 'near:mainnet']
      })
    )
  ).toBe(false)
  expect(
    canCompleteIncognitoSetup(
      account({
        walletSource: {
          kind: 'hardware',
          hardware: { vendor: 'keystone', capabilities: ['evm', 'near'] }
        },
        chainIds: ['eip155:1', 'near:mainnet']
      })
    )
  ).toBe(false)
  expect(canCompleteIncognitoSetup(null)).toBe(false)
  expect(canCompleteIncognitoSetup(undefined)).toBe(false)
})

test('selects only the bound identity without disabling unrelated Public networks', () => {
  const mixed = account({
    walletSource: { kind: 'software' },
    chainIds: ['near:mainnet', 'eip155:1']
  })
  mixed.networks[0].privateExecutionAddress = 'ab'.repeat(32)
  const solana = registry.list().find(chain => chain.family === 'solana')
  mixed.networks.push({ chain: solana, addresses: [] })
  const projection = getIncognito(mixed, 'mainnet')
  expect(projection.transactionNetworks.map(entry => entry.chain.id)).toEqual(['near:mainnet'])
  expect(getNetworkExecutionCapabilities(mixed, solana.id, 'main', 'mainnet').transaction).toBe(
    true
  )
  expect(getNetworkExecutionCapabilities(mixed, solana.id, 'private', 'mainnet').transaction).toBe(
    false
  )
  expect(getNetworkExecutionCapabilities(mixed, 'eip155:1', 'private', 'mainnet').transaction).toBe(
    false
  )
  expect(getIncognito(mixed, 'testnet').available).toBe(false)
})
