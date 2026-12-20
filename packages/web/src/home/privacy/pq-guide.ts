/**
 * How to use each chain in Noir, for the quantum tracker's chain panel: the steps that make ZEC
 * quantum-safe, and the user guide's pages for every network Noir supports. Button names are the
 * wallet's own (packages/extension, QuantumSafeMigration.tsx and its i18n messages).
 */
import { NOIR_CHAINS, SWAP_CHAINS } from './pq'

export interface GuideLink {
  readonly label: string
  /** Under the docs home page */
  readonly path: string
}

export interface ChainGuide {
  readonly steps: readonly string[]
  /** Who the steps do not work for */
  readonly limit?: string
  readonly links: readonly GuideLink[]
}

const ZCASH_GUIDE: ChainGuide = {
  steps: [
    'Open Noir 2.2.1 or later. Select Public for transparent ZEC, or Shield for shielded ZEC.',
    'Point at the ZEC row and select Quantum-safe. The button shows only when that balance has ZEC ready to spend.',
    'Enter an amount or select Max, then select Upgrade to Quantum-Safe. From Shield, first tick the box to accept that the amount becomes public, then select Migrate Funds.',
    'Check both addresses and the fee, then select Confirm. The move is done when Noir shows Funds Migrated.'
  ],
  limit:
    'Works with accounts from a recovery phrase. Ledger, Keystone and imported private keys can’t do this yet.',
  links: [
    { label: 'Send and receive ZEC', path: 'wallet-guide/send-and-receive/#receive-zec' },
    { label: 'Shield and unshield ZEC', path: 'wallet-guide/shielded-funds/#zcash-shield' },
    {
      label: 'If your ZEC balance is still syncing',
      path: 'wallet-guide/install-and-setup/#synchronization'
    }
  ]
}

const EVM_GUIDE: ChainGuide = {
  steps: [],
  links: [
    {
      label: 'Send and receive EVM assets',
      path: 'wallet-guide/send-and-receive/#send-and-receive-evm-assets'
    },
    {
      label: 'Network, RPC and explorer settings',
      path: 'wallet-guide/install-and-setup/#networks'
    },
    { label: 'Protect your recovery phrase', path: 'wallet-guide/security/#recovery-phrase' }
  ]
}

const SWAP_GUIDE: ChainGuide = {
  steps: [],
  links: [
    { label: 'Swap assets in Noir', path: 'wallet-guide/swap/#choose-assets-and-amount' },
    {
      label: 'Add a custom EVM network',
      path: 'wallet-guide/install-and-setup/#custom-evm-networks'
    },
    {
      label: 'Send and receive EVM assets',
      path: 'wallet-guide/send-and-receive/#send-and-receive-evm-assets'
    }
  ]
}

/** The guide for a chain; null for one Noir does not support yet */
export function chainGuide(id: string): ChainGuide | null {
  if (SWAP_CHAINS.includes(id)) return SWAP_GUIDE
  if (!NOIR_CHAINS.includes(id)) return null
  return id === 'zcash' ? ZCASH_GUIDE : EVM_GUIDE
}
