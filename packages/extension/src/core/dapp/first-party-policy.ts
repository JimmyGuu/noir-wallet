import { isDevelopmentBuild } from '@/config/build-channel'

const AUTO_CONNECT_DAPP_ORIGINS: ReadonlySet<string> = new Set([
  'https://app.zknoir.com',
  'https://noirdevelop.refburrow.top'
])

// Task PEA workbench methods create addresses and sign without per-transaction prompts inside a
// task authorization, so they stay limited to the official workbench origins.
const WORKBENCH_DAPP_ORIGINS: ReadonlySet<string> = new Set([
  'https://app.zknoir.com',
  'https://noirdevelop.refburrow.top'
])

// Development builds also serve the workbench from a local dev server and from its hosted test
// deployment. Release builds never do.
const DEVELOPMENT_WORKBENCH_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1):[0-9]{2,5}$/
const DEVELOPMENT_HOSTED_WORKBENCH_ORIGIN = 'https://noir-workbench.pages.dev'

export function isDevelopmentWorkbenchOrigin(
  origin: string,
  development: boolean = isDevelopmentBuild()
): boolean {
  return (
    development &&
    (DEVELOPMENT_WORKBENCH_ORIGIN.test(origin) || origin === DEVELOPMENT_HOSTED_WORKBENCH_ORIGIN)
  )
}

export function isWorkbenchOrigin(origin: string): boolean {
  return WORKBENCH_DAPP_ORIGINS.has(origin) || isDevelopmentWorkbenchOrigin(origin)
}

/**
 * Where the wallet opens the workbench for a task: the site that trades with it, or the hosted
 * workbench in development builds. Null when neither is known.
 */
export function workbenchOriginFor(
  origin: string | null,
  development: boolean = isDevelopmentBuild()
): string | null {
  if (
    origin !== null &&
    (WORKBENCH_DAPP_ORIGINS.has(origin) || isDevelopmentWorkbenchOrigin(origin, development))
  ) {
    return origin
  }
  return development ? DEVELOPMENT_HOSTED_WORKBENCH_ORIGIN : null
}

export function shouldAutoConnectDApp(origin: string): boolean {
  return AUTO_CONNECT_DAPP_ORIGINS.has(origin)
}

export function getDAppSessionScopeLimit(origin?: string): number {
  // Official apps include the bundled catalog and up to 32 custom EVM networks.
  return origin !== undefined && shouldAutoConnectDApp(origin) ? 64 : 16
}
