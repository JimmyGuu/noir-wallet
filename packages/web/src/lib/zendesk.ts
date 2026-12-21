// Same Zendesk account as the Noir dashboard.
export const ZENDESK_SNIPPET_SRC =
  'https://static.zdassets.com/ekr/snippet.js?key=5531fb3e-bf22-4e06-87fe-14fa6b318c3f'

// Above the home page sticky header (z-index 50). The dashboard uses 45 so its own overlays stay on top.
export const ZENDESK_Z_INDEX = 60

/**
 * The snippet's `zE` only queues calls. Once the widget has loaded, `zE` runs them and `widget` says
 * which one the Zendesk account serves: Messaging, or the older Web Widget (Classic). Each has its
 * own commands and throws on the other's.
 */
export interface ZendeskApi {
  (...args: unknown[]): void | (() => void)
  widget?: 'messenger' | 'classic'
}

declare global {
  interface Window {
    zE?: ZendeskApi
    zESettings?: ZendeskSettings
  }
}

export interface ZendeskSettings {
  webWidget: {
    zIndex: number
    offset: {
      horizontal: string
      vertical: string
      mobile: { horizontal: string; vertical: string }
    }
  }
}

interface ZendeskScript {
  id: string
  async: boolean
  src: string
  addEventListener(type: 'load', listener: () => void): void
  removeEventListener(type: 'load', listener: () => void): void
}

export interface ZendeskHost {
  zESettings?: ZendeskSettings
  document: {
    getElementById(id: string): ZendeskScript | null
    createElement(tag: 'script'): ZendeskScript
    body: { appendChild(node: ZendeskScript): void }
  }
}

interface LaunchState {
  lastAutoOpenedHref: string | null
}

export interface ZendeskSession {
  connect(): boolean
  navigate(): void
  dispose(): void
}

export function zendeskWidgetSettings(): ZendeskSettings {
  return {
    webWidget: {
      zIndex: ZENDESK_Z_INDEX,
      offset: {
        horizontal: '16px',
        vertical: '16px',
        // The dashboard lifts the launcher above its mobile tab bar. This site has no tab bar.
        mobile: { horizontal: '16px', vertical: '16px' }
      }
    }
  }
}

// Classic takes its layer and position from these settings. Messaging ignores them.
export function installZendeskSnippet(host?: ZendeskHost): ZendeskScript {
  const target = host ?? (window as unknown as ZendeskHost)
  target.zESettings = zendeskWidgetSettings()
  const installed = target.document.getElementById('ze-snippet')
  if (installed) return installed
  const script = target.document.createElement('script')
  script.id = 'ze-snippet'
  script.async = true
  script.src = ZENDESK_SNIPPET_SRC
  target.document.body.appendChild(script)
  return script
}

// `?zendesk=1` opens the chat once per URL. Other visits clear that request.
// The first connection closes the widget when the page did not ask for it.
export function zendeskLaunchCommand(
  href: string,
  state: LaunchState,
  initial: boolean
): { command: 'open' | 'close' | null; state: LaunchState } {
  let requested = false
  try {
    requested = new URL(href).searchParams.get('zendesk') === '1'
  } catch {
    requested = false
  }
  if (!requested) {
    return { command: initial ? 'close' : null, state: { lastAutoOpenedHref: null } }
  }
  if (state.lastAutoOpenedHref === href) {
    return { command: null, state }
  }
  return { command: 'open', state: { lastAutoOpenedHref: href } }
}

function commandNamespace(zE: ZendeskApi): 'messenger' | 'webWidget' {
  return zE.widget === 'classic' ? 'webWidget' : 'messenger'
}

export interface ZendeskPage {
  zE?: ZendeskApi
  location: { href: string }
  history: { state: unknown; replaceState(state: unknown, unused: string, url: string): void }
}

/**
 * Opens the chat from a button on the page. While the widget is still loading, it asks for the
 * chat in the URL instead (`?zendesk=1`), so the chat opens as soon as the widget connects.
 */
export function openZendeskChat(page?: ZendeskPage): void {
  const target = page ?? (window as unknown as ZendeskPage)
  if (target.zE?.widget) {
    target.zE(commandNamespace(target.zE), 'open')
    return
  }
  const url = new URL(target.location.href)
  url.searchParams.set('zendesk', '1')
  target.history.replaceState(target.history.state, '', url.href)
}

export function closeZendeskChat(zE: ZendeskApi | undefined = window.zE): void {
  zE?.(commandNamespace(zE), 'close')
}

export function createZendeskSession(options: {
  getApi: () => ZendeskApi | undefined
  getHref: () => string
  onOpenChange: (open: boolean) => void
}): ZendeskSession {
  let state: LaunchState = { lastAutoOpenedHref: null }
  let connected = false
  let loaded = false
  let active = true
  const unsubscribe: Array<() => void> = []

  function apply(zE: ZendeskApi, initial: boolean) {
    const next = zendeskLaunchCommand(options.getHref(), state, initial)
    state = next.state
    if (next.command) zE(commandNamespace(zE), next.command)
  }

  function start() {
    // The loaded widget has replaced the snippet's zE
    const zE = options.getApi()
    if (!zE || !active) return
    loaded = true
    const namespace = commandNamespace(zE)
    if (namespace === 'messenger') zE('messenger:set', 'zIndex', ZENDESK_Z_INDEX)
    for (const [event, open] of [
      ['open', true],
      ['close', false]
    ] as const) {
      // Only Messaging returns a cleanup function
      const cleanup = zE(`${namespace}:on`, event, () => {
        if (!active) return
        options.onOpenChange(open)
      })
      if (typeof cleanup === 'function') unsubscribe.push(cleanup)
    }
    apply(zE, true)
  }

  return {
    connect() {
      const zE = options.getApi()
      if (!zE || connected) return connected
      connected = true
      // Runs as soon as the widget has loaded, before it draws anything
      zE(start)
      return true
    },
    navigate() {
      const zE = options.getApi()
      if (zE && loaded) apply(zE, false)
    },
    dispose() {
      active = false
      for (const cleanup of unsubscribe) cleanup()
    }
  }
}
