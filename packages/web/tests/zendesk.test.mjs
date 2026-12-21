import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ZENDESK_SNIPPET_SRC,
  ZENDESK_Z_INDEX,
  closeZendeskChat,
  createZendeskSession,
  installZendeskSnippet,
  openZendeskChat
} from '../src/lib/zendesk.ts'

test('the website loads the same Zendesk snippet as the dashboard', () => {
  assert.equal(
    ZENDESK_SNIPPET_SRC,
    'https://static.zdassets.com/ekr/snippet.js?key=5531fb3e-bf22-4e06-87fe-14fa6b318c3f'
  )
})

test('the snippet settings are installed once', () => {
  const scripts = []
  const host = {
    document: {
      getElementById(id) {
        return scripts.find(script => script.id === id)
      },
      createElement() {
        return { id: '', async: false, src: '' }
      },
      body: {
        appendChild(node) {
          scripts.push(node)
        }
      }
    }
  }
  const snippet = installZendeskSnippet(host)
  assert.equal(installZendeskSnippet(host), snippet)
  assert.deepEqual(scripts, [snippet])
  assert.equal(snippet.id, 'ze-snippet')
  assert.equal(snippet.src, ZENDESK_SNIPPET_SRC)
  assert.equal(host.zESettings.webWidget.zIndex, ZENDESK_Z_INDEX)
  assert.equal(host.zESettings.webWidget.offset.mobile.vertical, '16px')
})

/**
 * Zendesk on a page. The snippet's zE only queues calls. The widget that loads replaces it, names
 * itself in zE.widget, runs the queue, and throws on the other widget's commands.
 */
function fakeZendesk(widget) {
  const namespace = widget === 'classic' ? 'webWidget' : 'messenger'
  const queue = []
  const commands = []
  const listeners = { open: new Set(), close: new Set() }
  const run = command => () => {
    commands.push(command)
    for (const listener of listeners[command]) listener()
  }
  const listen = event => listener => {
    listeners[event].add(listener)
    return widget === 'classic' ? undefined : () => listeners[event].delete(listener)
  }
  const methods = {
    [namespace]: { open: run('open'), close: run('close') },
    [`${namespace}:on`]: { open: listen('open'), close: listen('close') },
    ...(widget === 'messenger' && { 'messenger:set': { zIndex() {} } })
  }
  const zendesk = {
    zE: undefined,
    commands,
    runSnippet() {
      zendesk.zE = (...args) => void queue.push(args)
    },
    loadWidget() {
      const zE = (group, name, ...args) => {
        if (typeof group === 'function') return group()
        const method = methods[group]?.[name]
        if (!method) throw new Error(`Method ${group}.${name} does not exist.`)
        return method(...args)
      }
      zE.widget = widget
      zendesk.zE = zE
      for (const args of queue.splice(0)) zE(...args)
    }
  }
  return zendesk
}

function harness(widget, href, loaded = true) {
  const zendesk = fakeZendesk(widget)
  const openChanges = []
  let current = href
  const session = createZendeskSession({
    getApi: () => zendesk.zE,
    getHref: () => current,
    onOpenChange: open => openChanges.push(open)
  })
  assert.equal(session.connect(), false)
  zendesk.runSnippet()
  assert.equal(session.connect(), true)
  if (loaded) zendesk.loadWidget()
  return {
    openChanges,
    zE: () => zendesk.zE,
    commands: () => zendesk.commands,
    navigate(next) {
      current = next
      session.navigate()
    },
    load: () => zendesk.loadWidget(),
    dispose: () => session.dispose()
  }
}

// The Zendesk account decides which widget the site gets, so every case holds for both
for (const widget of ['messenger', 'classic']) {
  test(`${widget}: opens for an explicit link and ordinary visits remain collapsed`, () => {
    const opened = harness(widget, 'https://www.zknoir.com/shield-and-win?zendesk=1')
    assert.deepEqual(opened.commands(), ['open'])
    opened.dispose()

    const collapsed = harness(widget, 'https://www.zknoir.com/?zendesk=0')
    assert.deepEqual(collapsed.commands(), ['close'])
    collapsed.navigate('https://www.zknoir.com/frost')
    assert.deepEqual(collapsed.commands(), ['close'])
    collapsed.dispose()
  })

  test(`${widget}: waits for the widget to load before opening the requested chat`, () => {
    const pending = harness(widget, 'https://www.zknoir.com/lending?zendesk=1', false)
    assert.deepEqual(pending.commands(), [])
    pending.load()
    assert.deepEqual(pending.commands(), ['open'])
    pending.dispose()
  })

  test(`${widget}: a delayed load follows the latest navigation request`, () => {
    const pending = harness(widget, 'https://www.zknoir.com/?zendesk=1', false)
    pending.navigate('https://www.zknoir.com/')
    pending.load()
    assert.deepEqual(pending.commands(), ['close'])
    pending.dispose()
  })

  test(`${widget}: the same support link opens once and a later visit can open it again`, () => {
    const page = harness(widget, 'https://www.zknoir.com/')
    const support = 'https://www.zknoir.com/?zendesk=1'
    page.navigate(support)
    page.navigate(support)
    assert.deepEqual(page.commands(), ['close', 'open'])
    page.navigate('https://www.zknoir.com/')
    page.navigate(support)
    assert.deepEqual(page.commands(), ['close', 'open', 'open'])
    page.dispose()
  })

  test(`${widget}: the page follows the chat until it stops listening`, () => {
    const page = harness(widget, 'https://www.zknoir.com/?zendesk=1')
    closeZendeskChat(page.zE())
    assert.deepEqual(page.openChanges, [true, false])
    page.dispose()
    openZendeskChat({ zE: page.zE() })
    assert.deepEqual(page.commands(), ['open', 'close', 'open'])
    assert.deepEqual(page.openChanges, [true, false])
  })

  test(`${widget}: a chat button opens the chat, or asks for it while the widget is loading`, () => {
    const urls = []
    const page = zE => ({
      zE,
      location: { href: 'https://www.zknoir.com/feedback-rewards#submit' },
      history: { state: null, replaceState: (state, unused, url) => urls.push(url) }
    })
    const loaded = harness(widget, 'https://www.zknoir.com/feedback-rewards')
    openZendeskChat(page(loaded.zE()))
    assert.deepEqual(loaded.commands(), ['close', 'open'])
    assert.deepEqual(urls, [])
    loaded.dispose()

    // Before the snippet has run, then while its zE only queues calls
    const loading = harness(widget, 'https://www.zknoir.com/feedback-rewards#submit', false)
    openZendeskChat(page(undefined))
    openZendeskChat(page(loading.zE()))
    const requested = 'https://www.zknoir.com/feedback-rewards?zendesk=1#submit'
    assert.deepEqual(urls, [requested, requested])
    // The widget opens the chat for that URL when it loads
    loading.navigate(requested)
    loading.load()
    assert.deepEqual(loading.commands(), ['open'])
    loading.dispose()
  })
}
