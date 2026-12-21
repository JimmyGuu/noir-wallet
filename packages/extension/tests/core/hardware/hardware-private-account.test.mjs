import assert from 'node:assert/strict'
import { afterEach, it } from 'node:test'
import { publicKeyToAddress } from 'viem/accounts'
import {
  cancelIncognitoDeviceRequests,
  confirmLedgerIncognito,
  registerIncognitoDeviceTabLifecycle,
  requestKeystoneIncognitoExport
} from '../../../src/background/hardware-private-account.ts'
import { INCOGNITO_DEVICE_PORT } from '../../../src/lib/hardware-incognito-device.ts'

function event() {
  const listeners = new Set()
  return {
    addListener: listener => listeners.add(listener),
    removeListener: listener => listeners.delete(listener),
    fire: (...args) => listeners.forEach(listener => listener(...args))
  }
}

const onConnect = event()
const onRemoved = event()
const onUpdated = event()
let nextId = 1
let opened
globalThis.chrome = {
  runtime: { id: 'wallet', getURL: path => `chrome-extension://wallet/${path}`, onConnect },
  tabs: {
    onRemoved,
    onUpdated,
    create: async () => ({ id: nextId++ }),
    update: async (id, { url }) => opened.resolve({ id, url }),
    remove: async id => onRemoved.fire(id)
  }
}
registerIncognitoDeviceTabLifecycle()
afterEach(() => cancelIncognitoDeviceRequests('Test cleanup'))

function connect(tab, overrides = {}) {
  const requestId = new URLSearchParams(tab.url.split('?')[1]).get('requestId')
  const ready = Promise.withResolvers()
  const port = {
    name: INCOGNITO_DEVICE_PORT + requestId,
    sender: { id: 'wallet', frameId: 0, url: tab.url.split('#')[0], tab, ...overrides },
    onDisconnect: event(),
    onMessage: event(),
    disconnected: false,
    disconnect: () => {
      port.disconnected = true
    },
    postMessage: ready.resolve,
    view: ready.promise
  }
  onConnect.fire(port)
  return port
}

const primary = {
  publicKey:
    '0x0479be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8'
}
primary.address = publicKeyToAddress(primary.publicKey).toLowerCase()
const incognito = {
  publicKey:
    '0x04c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee51ae168fea63dc339a3c58419466ceaeef7f632653266d0e1236431a950cfe52a'
}
incognito.address = publicKeyToAddress(incognito.publicKey).toLowerCase()
const accountExport = {
  protocol: 'crypto-multi-accounts-v1',
  masterFingerprintHex: '01234567',
  keys: [
    {
      derivationPath: "m/44'/60'/0'",
      publicKeyHex: '02' + primary.publicKey.slice(4, 68),
      chainCodeHex: '11'.repeat(32)
    }
  ]
}

it('confirms a Ledger pair only from its own top-level setup tab and consumes the request', async () => {
  opened = Promise.withResolvers()
  const result = confirmLedgerIncognito("m/44'/60'/0'/0/4", primary.address, async () => {})
  const tab = await opened.promise
  assert.ok(!tab.url.includes(primary.address))
  assert.ok(connect(tab, { tab: { ...tab, id: 99 } }).disconnected)
  assert.ok(connect(tab, { frameId: 1 }).disconnected)
  assert.ok(connect(tab, { tab: { ...tab, url: tab.url + '0' } }).disconnected)
  const port = connect(tab)
  const view = await port.view
  assert.equal(view.publicAddress, primary.address)
  assert.equal(view.incognitoPath, "m/44'/60'/1000000'/0/4")
  assert.ok(connect(tab).disconnected)
  port.onMessage.fire({ kind: 'ledger', primary, incognito })
  assert.deepEqual(await result, { ...incognito, derivationPath: view.incognitoPath })
  assert.ok(connect(tab).disconnected)
})

it('rejects mismatched Ledger Public accounts and invalid target keys', async () => {
  for (const response of [
    { primary: incognito, incognito: primary },
    { primary, incognito: { ...incognito, publicKey: primary.publicKey } },
    { primary, incognito: primary }
  ]) {
    opened = Promise.withResolvers()
    const result = confirmLedgerIncognito("m/44'/60'/0'/4", primary.address, async () => {})
    const port = connect(await opened.promise)
    await port.view
    port.onMessage.fire({ kind: 'ledger', ...response })
    await assert.rejects(result, /verify/)
  }
})

it('accepts only a parsed Keystone Multi-Coin export and rechecks account state on submission', async () => {
  for (const scenario of ['valid', 'invalid', 'changed']) {
    opened = Promise.withResolvers()
    let active = true
    const result = requestKeystoneIncognitoExport(async () => {
      assert.ok(active)
    })
    const port = connect(await opened.promise)
    assert.equal((await port.view).kind, 'keystone')
    active = scenario !== 'changed'
    port.onMessage.fire({
      kind: 'keystone',
      accountExport: scenario === 'invalid' ? {} : accountExport
    })
    if (scenario === 'valid') assert.deepEqual(await result, accountExport)
    else await assert.rejects(result, /verify/)
  }
})

it('rejects an expired response even when the expiry timer has not fired', async context => {
  opened = Promise.withResolvers()
  const result = requestKeystoneIncognitoExport(async () => {})
  const port = connect(await opened.promise)
  const { expiresAt } = await port.view
  context.mock.method(Date, 'now', () => expiresAt)
  port.onMessage.fire({ kind: 'keystone', accountExport })
  await assert.rejects(result, /expired/)
})

it('discards a response if the tab closes, navigates or the wallet locks during validation', async () => {
  for (const scenario of ['removed', 'disconnected', 'navigated', 'locked']) {
    opened = Promise.withResolvers()
    const gate = Promise.withResolvers()
    let validating = false
    const result = requestKeystoneIncognitoExport(async () => {
      if (validating) await gate.promise
    })
    const tab = await opened.promise
    const port = connect(tab)
    await port.view
    validating = true
    port.onMessage.fire({ kind: 'keystone', accountExport })
    if (scenario === 'removed') onRemoved.fire(tab.id)
    if (scenario === 'disconnected') port.onDisconnect.fire()
    if (scenario === 'navigated') onUpdated.fire(tab.id, { url: tab.url + '0' })
    if (scenario === 'locked') cancelIncognitoDeviceRequests('Wallet locked')
    gate.resolve()
    await assert.rejects(result, /interrupted|locked/)
    assert.ok(port.disconnected)
  }
})
