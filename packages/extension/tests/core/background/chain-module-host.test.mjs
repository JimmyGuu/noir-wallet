import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createChainModuleHost } from '../../../src/background/network/shared/chain-module-host.ts'

function fakeModule(calls) {
  return {
    family: 'fake',
    featureFlag: 'chain.fake',
    wallet: {
      routes: [{ action: 'x' }],
      create() {
        calls.push('wallet-create')
        return {
          x(message) {
            calls.push(['wallet', message])
            return 'wallet-ok'
          }
        }
      }
    },
    dapp: {
      namespace: 'fake',
      approvalActions: ['fakeConnect'],
      providerError(_code, message) {
        return new Error(message)
      },
      create() {
        calls.push('dapp-create')
        return {
          async request(request, origin) {
            calls.push(['dapp', request.method, origin])
            return 'dapp-ok'
          }
        }
      }
    },
    monitor: {
      alarm: 'fake-alarm',
      create() {
        calls.push('monitor-create')
        return {
          async init() {
            return undefined
          },
          async handleAlarm() {
            return undefined
          }
        }
      }
    }
  }
}

test('an enabled module exposes a session wallet route and reaches its handlers', async () => {
  const calls = []
  const host = createChainModuleHost({
    modules: { fake: fakeModule(calls) },
    enabledFlags: ['chain.fake']
  })
  assert.equal(host.walletRoutes.length, 1)
  const route = host.walletRoutes[0]
  assert.equal(route.type, 'network/transfer')
  assert.equal(route.auth, 'session')
  assert.equal(route.action, 'x')
  assert.equal(route.chain, 'fake')
  assert.equal(route.handler, 'network/transfer|x|fake')
  const wallet = await host.dispatchWallet(route.handler, { amount: '1' })
  assert.deepEqual(wallet, { handled: true, result: 'wallet-ok' })
  const dapp = await host.dispatchDapp('fake', { method: 'sign' }, 'https://app.example')
  assert.deepEqual(dapp, { handled: true, result: 'dapp-ok' })
  assert.deepEqual(calls, [
    'wallet-create',
    ['wallet', { amount: '1' }],
    'dapp-create',
    ['dapp', 'sign', 'https://app.example']
  ])
})

test('a module whose feature flag is disabled is not registered', async () => {
  const calls = []
  const host = createChainModuleHost({
    modules: { fake: fakeModule(calls) },
    enabledFlags: ['chain.other']
  })
  assert.deepEqual(host.walletRoutes, [])
  assert.equal(host.hasDapp('fake'), false)
  assert.deepEqual(await host.dispatchDapp('fake', { method: 'sign' }, 'https://app.example'), {
    handled: false
  })
  assert.equal(host.monitorFor('fake'), undefined)
  assert.deepEqual(calls, [])
})
