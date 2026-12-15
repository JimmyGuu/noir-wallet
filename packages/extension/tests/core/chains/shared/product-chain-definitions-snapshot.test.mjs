import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  getBundledBitcoinAssetDefinitions,
  getBundledEvmAssetDefinitions,
  getBundledInitialProductAssetDefinitions,
  getEvmBitcoinChainDefinitions,
  getInitialProductChainDefinitions,
  getNearWaitingChainDefinitions,
  getSolanaWaitingChainDefinitions,
  MAINNET_STARTER_PORTFOLIO_ASSET_IDS
} from '../../../../src/core/chains/registry/product-chain-definitions'

function definitionsFor(network) {
  return {
    initialChainDefinitions: getInitialProductChainDefinitions(network),
    evmBitcoinChainDefinitions: getEvmBitcoinChainDefinitions(network),
    bundledAssetDefinitions: getBundledInitialProductAssetDefinitions(network),
    bundledEvmAssetDefinitions: getBundledEvmAssetDefinitions(network),
    bundledBitcoinAssetDefinitions: getBundledBitcoinAssetDefinitions(network)
  }
}

export function serializeProductChainDefinitions() {
  return `${JSON.stringify(
    {
      mainnet: definitionsFor('mainnet'),
      testnet: definitionsFor('testnet'),
      solanaWaitingChainDefinitions: getSolanaWaitingChainDefinitions(),
      nearWaitingChainDefinitions: getNearWaitingChainDefinitions(),
      mainnetStarterPortfolioAssetIds: MAINNET_STARTER_PORTFOLIO_ASSET_IDS
    },
    null,
    2
  )}\n`
}

test('product chain definitions match the pinned snapshot', () => {
  const fixturePath = fileURLToPath(
    new URL('../../../fixtures/product-chain-definitions.json', import.meta.url)
  )
  assert.equal(serializeProductChainDefinitions(), readFileSync(fixturePath, 'utf8'))
})
