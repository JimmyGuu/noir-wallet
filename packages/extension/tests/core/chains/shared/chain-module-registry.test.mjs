import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHAIN_MODULES } from '../../../../src/infrastructure/chains/index.ts'
import { getInitialProductChainDefinitions } from '../../../../src/core/chains/registry/product-chain-definitions.ts'

function productFamilies(network) {
  return [
    ...new Set(
      getInitialProductChainDefinitions(network)
        .map(definition => definition.family)
        .filter(family => family !== 'tron')
    )
  ].sort()
}

test('CHAIN_MODULES keys are the product families except tron', () => {
  const keys = Object.keys(CHAIN_MODULES)
  assert.deepEqual(keys, productFamilies('mainnet'))
  assert.deepEqual(keys, productFamilies('testnet'))
  assert.equal(keys.includes('tron'), false)
})

test('each featureFlag matches that family product definition', () => {
  for (const network of ['mainnet', 'testnet']) {
    const flagsByFamily = new Map()
    for (const definition of getInitialProductChainDefinitions(network)) {
      if (definition.family === 'tron') continue
      const flags = flagsByFamily.get(definition.family) ?? new Set()
      flags.add(definition.featureFlag)
      flagsByFamily.set(definition.family, flags)
    }
    for (const [family, flags] of flagsByFamily) {
      assert.equal(flags.size, 1, family)
      assert.equal(CHAIN_MODULES[family].featureFlag, [...flags][0])
      assert.equal(CHAIN_MODULES[family].family, family)
    }
  }
})

test('dapp modules list approval actions and wallet actions are unique per family', () => {
  for (const chainModule of Object.values(CHAIN_MODULES)) {
    if (chainModule.dapp) {
      assert.ok(chainModule.dapp.approvalActions.length > 0, chainModule.family)
    }
    if (!chainModule.wallet) continue
    const actions = chainModule.wallet.routes.map(route => route.action)
    assert.equal(new Set(actions).size, actions.length, chainModule.family)
  }
})
