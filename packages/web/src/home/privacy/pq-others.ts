/**
 * The post-quantum tab's chains that are not in Noir. Checked by hand, on the days in pq-checked.ts. Free of browser, React and Vite globals.
 */
import type { PqSource } from './pq-notes'
import type { PqStatus } from './pq-status'

/** A chain Noir offers neither as a network nor in Swap: its status, where it stands and the sources */
export interface OtherChain {
  readonly id: string
  readonly name: string
  readonly symbol: string
  readonly status: PqStatus
  readonly text: string
  /** Every account is quantum-safe already, with nothing to switch on */
  readonly byDefault?: true
  /** The day a date in `text` falls due, YYYY-MM-DD: pq-check.mjs asks for a fresh look from then on */
  readonly recheck?: string
  readonly sources: readonly PqSource[]
}

/** Graded and sourced like the chains above, furthest along first */
export const OTHER_PQ: readonly OtherChain[] = [
  {
    id: 'sui',
    name: 'Sui',
    symbol: 'SUI',
    status: 'available',
    text: 'Accounts can switch to a quantum-safe key at the same address since 9 Dec. It is optional and still aimed at developers: the Slush wallet offers it in developer mode, with a public release planned for January 2027.',
    recheck: '2027-01-31',
    sources: [
      { label: 'Sui: Progress and plan', url: 'https://www.sui.io/post-quantum' },
      {
        label: 'Sui: Signatures on mainnet',
        url: 'https://www.sui.io/blog/post-quantum-signatures-mainnet'
      }
    ]
  },
  {
    id: 'canton',
    name: 'Canton',
    symbol: 'CC',
    status: 'available',
    text: 'Wallets can opt in to quantum-safe signing since 19 Dec, by moving assets to a wallet that supports it. Switching the key on an existing wallet is planned for Q1 2027.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Canton: Live on mainnet',
        url: 'https://x.com/CantonNetwork/status/2134298457510936603'
      },
      {
        label: 'Canton Foundation: The upgrade',
        url: 'https://canton.foundation/canton-network-fast-tracks-its-first-post-quantum-upgrade-for-onchain-finance/'
      }
    ]
  },
  {
    id: 'stellar',
    name: 'Stellar',
    symbol: 'XLM',
    status: 'available',
    text: 'Smart contract accounts can require a quantum-safe signature since November. Ordinary accounts can’t yet. Stellar’s target for them is Q1 2027, at the same address.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Stellar: Quantum update',
        url: 'https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update'
      },
      {
        label: 'CAP-87: Signature checks',
        url: 'https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md'
      }
    ]
  },
  {
    id: 'bittensor',
    name: 'Bittensor',
    symbol: 'TAO',
    status: 'available',
    text: 'You can create a new wallet with a quantum-safe key and move your TAO to it. Existing wallets keep today’s signatures. Block signing switched to quantum-safe keys on 17 Dec.',
    sources: [
      {
        label: 'Bittensor docs: Post-quantum guide',
        url: 'https://www.bittensor.com/docs/guides/post-quantum'
      }
    ]
  },
  {
    id: 'aptos',
    name: 'Aptos',
    symbol: 'APT',
    status: 'testing',
    text: 'Quantum-safe account signatures are on for the public testnet. A vote on turning them on for mainnet runs until 21 Dec.',
    recheck: '2026-12-21',
    sources: [
      { label: 'Aptos: Governance votes', url: 'https://governance.aptosfoundation.org/' },
      {
        label: 'AIP-137: The proposal',
        url: 'https://github.com/aptos-foundation/AIPs/blob/main/aips/aip-137-post-quantum-aptos-accounts-via-slh-dsa-sha2-128s.md'
      }
    ]
  },
  {
    id: 'tron',
    name: 'TRON',
    symbol: 'TRX',
    status: 'testing',
    text: 'Falcon signatures have been on for the Nile test network since July. The proposal for mainnet is a draft that keeps your address, and it needs a governance vote. No date.',
    sources: [
      { label: 'TIP-899: The proposal', url: 'https://github.com/tronprotocol/tips/issues/899' },
      {
        label: 'Nile test network: Live settings',
        url: 'https://nile.trongrid.io/wallet/getchainparameters'
      }
    ]
  },
  {
    id: 'xrp-ledger',
    name: 'XRP Ledger',
    symbol: 'XRP',
    status: 'testing',
    text: 'Several kinds of quantum-safe keys have run on AlphaNet, a test network. Mainnet has none, no algorithm is chosen, and validators must vote a change in.',
    sources: [
      {
        label: 'XRPL Foundation: The work so far',
        url: 'https://pages.xrpl.foundation/quantum-migration/'
      }
    ]
  },
  {
    id: 'bitcoin-cash',
    name: 'Bitcoin Cash',
    symbol: 'BCH',
    status: 'testing',
    text: 'Ordinary addresses have no quantum-safe option. Independent developers run an early vault app on mainnet and are trying more designs on a test network. Built-in signatures are proposed, with no date.',
    sources: [
      { label: 'PQVault: Project page', url: 'https://github.com/mainnet-pat/pq-vault' },
      {
        label: 'Bitcoin Cash Research: Proposed roadmap',
        url: 'https://bitcoincashresearch.org/t/chip-2026-12-pqr-bitcoin-cash-post-quantum-readiness-roadmap/2823'
      }
    ]
  },
  {
    id: 'tempo',
    name: 'Tempo',
    symbol: 'USD stablecoins',
    status: 'planned',
    text: 'Accounts can already change keys at the same address. Quantum-safe keys are due with the T15 upgrade: testnet on 7 Jan 2027 and mainnet on 12 Jan, both targets.',
    recheck: '2027-01-07',
    sources: [
      {
        label: 'Tempo docs: Network upgrades',
        url: 'https://tempo.com/docs/protocol/upgrades/network-upgrades'
      },
      {
        label: 'Tempo: Going post-quantum',
        url: 'https://tempo.xyz/blog/tempo-is-going-post-quantum/'
      }
    ]
  },
  {
    id: 'hedera',
    name: 'Hedera',
    symbol: 'HBAR',
    status: 'planned',
    text: 'Optional quantum-safe account keys are planned for the testnet by the end of Q1 2027. Mainnet follows, with no date yet. The proposal is an early draft.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Hedera: Roadmap',
        url: 'https://hedera.com/blog/roadmap-to-post-quantum-cryptography-on-hedera/'
      },
      {
        label: 'HIP-1594: The proposal',
        url: 'https://github.com/hiero-ledger/hiero-improvement-proposals/pull/1594'
      }
    ]
  },
  {
    id: 'cardano',
    name: 'Cardano',
    symbol: 'ADA',
    status: 'planned',
    text: 'A working draft from Input Output aims for a first quantum-safe version in Q4 2027, with users moving over until the end of 2029. The signature type and dates are still open.',
    recheck: '2027-12-31',
    sources: [
      {
        label: 'Input Output: Draft roadmap (PDF)',
        url: 'https://github.com/input-output-hk/cardano-pq-explorations/blob/main/reports/pdf/D3.1-cardano-pq-roadmap.pdf'
      },
      {
        label: 'Cardano: Technical proposal',
        url: 'https://github.com/cardano-foundation/CIPs/pull/1371'
      }
    ]
  },
  {
    id: 'dogecoin',
    name: 'Dogecoin',
    symbol: 'DOGE',
    status: 'planned',
    text: 'A draft proposal would let the network require a quantum-safe signature. It is not agreed and has no date. Trials on mainnet only record such signatures, and the network doesn’t check them.',
    sources: [
      { label: 'Dogecoin: The draft proposal', url: 'https://github.com/dogecoin/dips/pull/12' },
      {
        label: 'libdogecoin: Mainnet trials',
        url: 'https://github.com/dogecoinfoundation/libdogecoin/blob/0.1.5-dev/doc/spec/bip-post-quantum-signature-commitments.mediawiki'
      }
    ]
  },
  {
    id: 'sonic',
    name: 'Sonic',
    symbol: 'S',
    status: 'research',
    text: 'Validators come first, with quantum-safe keys targeted for Q1 2027. User accounts follow in a later upgrade that keeps your address. No date for that yet.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Sonic docs: Post-quantum roadmap',
        url: 'https://docs.soniclabs.com/technology/post-quantum-roadmap'
      }
    ]
  },
  {
    id: 'ton',
    name: 'TON',
    symbol: 'GRAM',
    status: 'research',
    text: 'Some wallets can register a quantum-safe backup key on mainnet since December. It can’t sign payments, and the recovery process that would use it isn’t designed yet.',
    sources: [
      { label: 'TON Core: Backup keys', url: 'https://t.me/toncore/141' },
      {
        label: 'TEP-911: The standard',
        url: 'https://github.com/ton-blockchain/TEPs/blob/master/text/0911-post-quantum-backup-commitments.md'
      }
    ]
  },
  {
    id: 'monero',
    name: 'Monero',
    symbol: 'XMR',
    status: 'research',
    text: 'Researchers have outlined three stages that end in a fully quantum-safe Monero. The first stage still uses today’s cryptography. No dates.',
    sources: [
      {
        label: 'Monero Research Lab: The outline',
        url: 'https://github.com/monero-project/research-lab/issues/167'
      }
    ]
  },
  {
    id: 'litecoin',
    name: 'Litecoin',
    symbol: 'LTC',
    status: 'research',
    text: 'Litecoin says its developers are studying the options and has not published a plan or dates. Its advice for now: use a new address each time, and avoid Taproot and MWEB for long-term savings.',
    sources: [
      {
        label: 'Litecoin: What is exposed',
        url: 'https://x.com/litecoin/status/2128987625679724566'
      },
      { label: 'Litecoin: Statement', url: 'https://x.com/litecoin/status/2129617291813769494' }
    ]
  },
  {
    id: 'cronos',
    name: 'Cronos',
    symbol: 'CRO',
    status: 'research',
    text: 'The next version, v1.9, prepares validators for quantum-safe keys, which would still need a governance vote. For user accounts, Cronos Labs is working on a shared plan with other Cosmos chains. No date.',
    sources: [
      {
        label: 'Cronos: v1.9 changes',
        url: 'https://github.com/crypto-org-chain/cronos/pull/2263'
      },
      {
        label: 'Cosmos: Working group',
        url: 'https://cosmos.network/blog/post-quantum-readiness-cosmos-stack'
      }
    ]
  },
  {
    id: 'algorand',
    name: 'Algorand',
    symbol: 'ALGO',
    status: 'available',
    text: 'Users can create a quantum-safe account on the live network today, for example in Pera Wallet. Existing accounts are not moved automatically. A second type of quantum-safe account is due in early 2027. Algorand aims to protect the rest of the network by the end of 2027.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Algorand: ML-DSA accounts early next year',
        url: 'https://x.com/Algorand/status/2134326392561299606'
      },
      {
        label: 'Algorand: How it uses quantum-safe signatures',
        url: 'https://algorand.co/blog/how-algorand-uses-post-quantum-signatures'
      },
      {
        label: 'Algorand: Quantum-safe accounts in Pera Wallet',
        url: 'https://algorand.co/blog/pera-is-now-multichain-your-evm-assets-algorand-assets-and-post-quantum-security-in-one-wallet'
      }
    ]
  },
  {
    id: 'arc',
    name: 'Arc',
    symbol: 'USDC',
    status: 'available',
    text: 'Smart contract accounts can already use a quantum-safe signature check built into Arc. Ordinary wallets cannot sign this way yet. Arc plans to add that next. No date.',
    sources: [
      {
        label: 'Arc: Quantum-safe security docs',
        url: 'https://docs.arc.io/arc/concepts/post-quantum-security'
      },
      {
        label: 'Circle: Readiness targets',
        url: 'https://www.circle.com/blog/circles-post-quantum-readiness-targets'
      }
    ]
  },
  {
    id: 'arcblock',
    name: 'ArcBlock',
    symbol: 'ABT',
    status: 'available',
    text: 'The live network accepts quantum-safe accounts, and existing accounts can move, since 5 December. ArcBlock’s own wallet doesn’t support this yet, so most users must wait. No date.',
    sources: [
      {
        label: 'ArcBlock: Launch announcement',
        url: 'https://www.arcblock.io/en/articles/arcblock-main-chain-opens-post-quantum-era/'
      },
      {
        label: 'ArcBlock: First account move',
        url: 'https://explorer.arcblock.io/main/transactions/0686D6235FFB726D7C55850D188D95A7793FD559E8E629CB7ACC371EFC299F7C'
      }
    ]
  },
  {
    id: 'polkadot',
    name: 'Polkadot',
    symbol: 'DOT',
    status: 'planned',
    text: 'Quantum-safe accounts are not live yet. Parity, a core developer, aims to offer them across Polkadot’s parachains by the end of March 2027. Users could then move their coins to a new key.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Polkadot: Parity’s quantum-safe plan',
        url: 'https://www.parity.io/blog/preparing-polkadot-for-the-post-quantum-era'
      },
      {
        label: 'Polkadot: Draft account proposal',
        url: 'https://github.com/polkadot-fellows/RFCs/pull/165'
      }
    ]
  },
  {
    id: 'internet-computer',
    name: 'Internet Computer',
    symbol: 'ICP',
    status: 'planned',
    text: 'Not live yet. DFINITY began adding quantum-safe signatures for user requests to the network’s code in December 2026, but nothing uses them yet. No date.',
    sources: [
      { label: 'DFINITY: First code change', url: 'https://github.com/dfinity/ic/pull/12460' },
      { label: 'DFINITY: Signature check code', url: 'https://github.com/dfinity/ic/pull/12490' }
    ]
  },
  {
    id: 'kaspa',
    name: 'Kaspa',
    symbol: 'KAS',
    status: 'planned',
    text: 'Quantum-safe addresses are not live yet. Kaspa developers propose adding them in an upgrade targeted for the end of January 2027. The community still has to adopt it.',
    recheck: '2027-01-31',
    sources: [
      {
        label: 'Kaspa: Core developer’s roadmap',
        url: 'https://someone235.medium.com/kaspas-roadmap-to-the-pqai-era-f8a2560c194e'
      },
      {
        label: 'Kaspa: Signature check code',
        url: 'https://github.com/kaspanet/rusty-kaspa/pull/1199'
      }
    ]
  },
  {
    id: 'cosmos',
    name: 'Cosmos Hub',
    symbol: 'ATOM',
    status: 'planned',
    text: 'Not live on the Cosmos Hub yet. The shared Cosmos software already supports quantum-safe accounts. The Hub plans to move accounts and validators in stages from early 2027.',
    recheck: '2027-01-31',
    sources: [
      {
        label: 'Cosmos Hub: Quantum readiness plan',
        url: 'https://forum.cosmos.network/t/the-cosmos-hub-and-post-quantum-readiness/17721'
      },
      {
        label: 'Cosmos: Quantum readiness update',
        url: 'https://cosmos.network/blog/post-quantum-readiness-cosmos-stack'
      }
    ]
  },
  {
    id: 'filecoin',
    name: 'Filecoin',
    symbol: 'FIL',
    status: 'planned',
    text: 'Not available yet. Filecoin plans an optional quantum-safe vault and then new quantum-safe accounts, both starting in early 2027. A detailed roadmap is due in January 2027.',
    recheck: '2027-01-31',
    sources: [
      {
        label: 'Filecoin: Plan for quantum safety',
        url: 'https://filecoin.io/blog/filecoins-plan-for-quantum-safety'
      },
      {
        label: 'Filecoin: Quantum-safe accounts proposal',
        url: 'https://github.com/filecoin-project/FIPs/discussions/1333'
      }
    ]
  },
  {
    id: 'ethereum-classic',
    name: 'Ethereum Classic',
    symbol: 'ETC',
    status: 'planned',
    text: 'Not available yet. Draft plans from December 2026 describe two network upgrades, the second adding quantum-safe accounts. No activation date is set.',
    sources: [
      {
        label: 'Ethereum Classic: Draft upgrade ECIP-1133',
        url: 'https://ecips.ethereumclassic.org/ECIPs/ecip-1133'
      },
      {
        label: 'Ethereum Classic: Community call 64',
        url: 'https://cc.ethereumclassic.org/calls/64/'
      }
    ]
  },
  {
    id: 'tezos',
    name: 'Tezos',
    symbol: 'XTZ',
    status: 'testing',
    text: 'Quantum-safe accounts run on a public test network and are switched off on the live one. A proposal now up for vote would add them and let users keep their address, around 25 February 2027.',
    recheck: '2027-02-25',
    sources: [
      {
        label: 'Tezos: Vienna proposals',
        url: 'https://forum.tezosagora.org/t/vienna-two-tezos-protocol-proposals-to-stay-ahead-of-quantum-and-ai-threats/7301'
      },
      {
        label: 'Tezos: Quantumnet test network',
        url: 'https://spotlight.tezos.com/introducing-quantumnet/'
      }
    ]
  },
  {
    id: 'stacks',
    name: 'Stacks',
    symbol: 'STX',
    status: 'testing',
    text: 'A demo vault on the live network has released funds with a quantum-safe signature. An opt-in vault is planned for April 2027, and ordinary accounts for the second half of 2027.',
    recheck: '2027-04-30',
    sources: [
      {
        label: 'Stacks: Quantum roadmap',
        url: 'https://www.stacks.co/blog/next-on-the-stacks-pq-roadmap-protected-block-production-and-assets-by-april-2027'
      },
      {
        label: 'Stacks: First quantum-safe transfer',
        url: 'https://www.stacks.co/blog/the-first-post-quantum-sbtc-transfer-on-stacks-mainnet'
      }
    ]
  },
  {
    id: 'sei',
    name: 'Sei',
    symbol: 'SEI',
    status: 'planned',
    text: 'Not available yet. A draft proposal would let users add a quantum-safe key and keep their address. A governance vote on it opened on 17 December 2026. No launch date.',
    recheck: '2026-12-21',
    sources: [
      {
        label: 'Sei: SIP-5 proposal',
        url: 'https://github.com/sei-protocol/sips/blob/main/sips/sip-5.md'
      },
      {
        label: 'Sei: Quantum safety post',
        url: 'https://blog.sei.io/keeping-the-sei-network-safe-from-quantum-computers/'
      }
    ]
  },
  {
    id: 'starknet',
    name: 'Starknet',
    symbol: 'STRK',
    status: 'testing',
    text: 'An experimental quantum-safe account made a transfer on mainnet in July. It is unaudited and not meant for real funds yet. Starknet aims for full protection in 2027.',
    recheck: '2027-12-31',
    sources: [
      { label: 'Starknet: Quantum roadmap', url: 'https://quantum.starkware.co/roadmap' },
      {
        label: 'Starknet: Quantum resistance post',
        url: 'https://www.starknet.io/blog/quantum-resistance/'
      }
    ]
  },
  {
    id: 'dash',
    name: 'Dash',
    symbol: 'DASH',
    status: 'planned',
    text: 'Quantum-safe addresses are not live yet. Dash is building them and aims to release them to everyone in February 2027. Moving coins to them will be optional.',
    recheck: '2027-02-28',
    sources: [
      {
        label: 'Dash: Quantum-safe upgrade plan',
        url: 'https://www.dash.org/blog/dash-post-quantum-cryptography/'
      },
      {
        label: 'Dash: Draft address specification',
        url: 'https://github.com/dashpay/dips/pull/202'
      }
    ]
  },
  {
    id: 'flare',
    name: 'Flare',
    symbol: 'FLR',
    status: 'planned',
    text: 'Quantum-safe accounts are not live yet. Flare plans to let users link a quantum-safe key to their existing address by the end of June 2027, if wallets support it.',
    recheck: '2027-06-30',
    sources: [
      {
        label: 'Flare: Path to quantum safety',
        url: 'https://flare.network/news/flares-path-to-post-quantum'
      },
      {
        label: 'Flare: Announcement on X',
        url: 'https://x.com/FlareNetworks/status/2132545715960459575'
      }
    ]
  },
  {
    id: 'celestia',
    name: 'Celestia',
    symbol: 'TIA',
    status: 'planned',
    text: 'Not live yet. Celestia plans to add quantum-safe accounts in late Q1 2027, switched on by a community vote. New accounts of the old type would end in Q3 2027.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Celestia: Post-quantum roadmap',
        url: 'https://blog.celestia.org/celestias-transition-to-post-quantum-cryptography/'
      },
      {
        label: 'Celestia: User account spec',
        url: 'https://github.com/celestiaorg/celestia-app/blob/main/docs/architecture/adr-035-post-quantum-user-accounts.md'
      }
    ]
  },
  {
    id: 'thorchain',
    name: 'THORChain',
    symbol: 'RUNE',
    status: 'planned',
    text: 'Not available yet. Draft code would let RUNE holders move to a quantum-safe account, but it is still under review and would start switched off. No date.',
    sources: [
      {
        label: 'THORChain: Quantum-safe accounts proposal',
        url: 'https://gitlab.com/thorchain/thornode/-/merge_requests/5449'
      },
      {
        label: 'THORChain: Quantum-safe push',
        url: 'https://blog.thorchain.org/thorchains-next-moves-v322-by-dec-11-an-aggregator-relaunch-and-a-post-quantum-push'
      }
    ]
  },
  {
    id: 'mantle',
    name: 'Mantle',
    symbol: 'MNT',
    status: 'research',
    text: 'Not available yet. Mantle has tried quantum-safe signatures on its test network and is researching accounts that could use them. No date.',
    sources: [
      {
        label: 'Mantle: Road to quantum-safe security',
        url: 'https://x.com/Mantle_Official/status/2128505666126147973'
      },
      {
        label: 'Mantle: December progress update',
        url: 'https://x.com/Mantle_Official/status/2132815470982210035'
      }
    ]
  },
  {
    id: 'injective',
    name: 'Injective',
    symbol: 'INJ',
    status: 'research',
    text: 'Not available yet. Injective says it is developing quantum-safe accounts that would keep the same address. A full roadmap is promised. No date.',
    sources: [
      {
        label: 'Injective: Official quantum statement',
        url: 'https://x.com/injective/status/2128854796216226150'
      },
      {
        label: 'Injective: Quantum-safe update',
        url: 'https://x.com/injective/status/2130423113074475125'
      }
    ]
  },
  {
    id: 'arweave',
    name: 'Arweave',
    symbol: 'AR',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts. Arweave’s software signs with two kinds of wallet key, and neither is quantum-safe.',
    sources: [
      {
        label: 'Arweave: Wallet key code',
        url: 'https://github.com/ArweaveTeam/arweave/blob/N.2.9.8/apps/arweave/src/ar_wallet.erl'
      }
    ]
  },
  {
    id: 'aztec',
    name: 'Aztec',
    symbol: 'AZTEC',
    status: 'planned',
    text: 'Not live yet. Accounts with quantum-safe signatures run on an internal test network that is not open to the public. Aztec aims for a fully quantum-safe network in 2027.',
    recheck: '2027-12-31',
    sources: [
      {
        label: 'Aztec: Internal test network',
        url: 'https://aztec.network/blog/post-quantum-aztec-running-internally'
      },
      {
        label: 'Aztec: 2027 target',
        url: 'https://aztec.network/blog/accelerating-post-quantum-aztec'
      }
    ]
  },
  {
    id: 'celo',
    name: 'Celo',
    symbol: 'CELO',
    status: 'research',
    text: 'Not available yet. Celo says it will be ready for quantum threats by the end of June 2027, including accounts. It has not published a design for them.',
    recheck: '2027-06-30',
    sources: [
      { label: 'Celo: Mid 2027 target', url: 'https://x.com/Celo/status/2132607830213714405' },
      {
        label: 'Celo: Quantum-safe accounts update',
        url: 'https://x.com/Celo/status/2132607846114369971'
      }
    ]
  },
  {
    id: 'conflux',
    name: 'Conflux',
    symbol: 'CFX',
    status: 'planned',
    text: 'Not live yet. Quantum-safe smart wallets are planned for mid 2027 after testing and audits, then built-in accounts in 2028. The full move is targeted for 2029.',
    recheck: '2027-06-30',
    sources: [
      {
        label: 'Conflux: Post-quantum roadmap',
        url: 'https://x.com/Conflux_Network/status/2130603422613372983'
      }
    ]
  },
  {
    id: 'decred',
    name: 'Decred',
    symbol: 'DCR',
    status: 'none',
    text: 'No quantum-safe accounts and no published plan for them. Only the optional coin mixing feature has quantum-safe protection today.',
    sources: [
      {
        label: 'Decred: Post on quantum safety',
        url: 'https://x.com/decredproject/status/2128620071320785122'
      },
      {
        label: 'Decred: Signature docs',
        url: 'https://docs.decred.org/research/elliptic-curve-signature-algorithms/'
      }
    ]
  },
  {
    id: 'derive',
    name: 'Derive',
    symbol: 'DRV',
    status: 'research',
    text: 'No quantum-safe keys yet. Derive says it will follow the quantum-safe signature standard Ethereum adopts, delivered in a regular upgrade. No date.',
    sources: [
      {
        label: 'Derive: Post-quantum roadmap',
        url: 'https://insights.derive.xyz/derives-post-quantum-roadmap/'
      }
    ]
  },
  {
    id: 'fraxtal',
    name: 'Fraxtal',
    symbol: 'FRAX',
    status: 'research',
    text: 'Not available yet. Frax says Fraxtal will adopt Ethereum’s account upgrade for quantum-safe signatures as soon as it is ready. No date.',
    sources: [
      {
        label: 'Frax: Quantum security plan',
        url: 'https://x.com/fraxfinance/status/2130023159533539636'
      }
    ]
  },
  {
    id: 'hashkey-chain',
    name: 'HSK Chain',
    symbol: 'HSK',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts in its docs or blog.',
    sources: [
      {
        label: 'HSK Chain: Latest network upgrade notice',
        url: 'https://docs.hskchain.net/docs/Notices/Beryl-Upgrade'
      }
    ]
  },
  {
    id: 'ink',
    name: 'Ink',
    symbol: 'ETH',
    status: 'none',
    text: 'Ink has published no quantum-safe plan of its own. It is built on the OP Stack, whose developers aim to add quantum-safe accounts in 2027, subject to a vote.',
    recheck: '2027-12-31',
    sources: [
      { label: 'Ink: Docs', url: 'https://docs.inkonchain.com/general/about' },
      {
        label: 'Optimism: OP Stack plan',
        url: 'https://optimism.io/blog/accelerating-the-post-quantum-roadmap-for-op-stack-chains'
      }
    ]
  },
  {
    id: 'iotex',
    name: 'IoTeX',
    symbol: 'IOTX',
    status: 'planned',
    text: 'Not available yet. A draft plan would let users switch to quantum-safe keys and keep their address. Some code is written but switched off. The target is March 2027, not guaranteed.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'IoTeX: Quantum map',
        url: 'https://iotex.io/blog/iotex-full-stack-post-quantum-inventory/'
      },
      {
        label: 'IoTeX: Draft account plan IIP-64',
        url: 'https://github.com/iotexproject/iips/blob/master/iip-64.md'
      }
    ]
  },
  {
    id: 'kaia',
    name: 'Kaia',
    symbol: 'KAIA',
    status: 'planned',
    text: 'Not live yet. Kaia aims to let users switch their account to a quantum-safe key on the live network by the end of March 2027, keeping the same address.',
    recheck: '2027-03-31',
    sources: [
      {
        label: 'Kaia: Quantum-safe plan',
        url: 'https://blog.kaia.io/how-kaia-becomes-post-quantum-ready-by-q1-2027/'
      },
      { label: 'Kaia: Roadmap', url: 'https://kaia.io/post-quantum' }
    ]
  },
  {
    id: 'kite',
    name: 'Kite',
    symbol: 'KITE',
    status: 'none',
    text: 'Kite has published no plan for quantum-safe accounts that we could find. We checked its docs, whitepaper and GitHub page.',
    sources: [
      {
        label: 'Kite: Account docs',
        url: 'https://docs.gokite.ai/kite-chain/5-advanced/account-abstraction-sdk'
      },
      { label: 'Kite: Whitepaper', url: 'https://gokite.ai/kite-whitepaper' }
    ]
  },
  {
    id: 'lighter',
    name: 'Lighter',
    symbol: 'LIT',
    status: 'research',
    text: 'No quantum-safe keys yet. Lighter is comparing options and says it will add quantum-safe signing for trading keys once it picks one. No date.',
    sources: [
      {
        label: 'Lighter: Post-quantum roadmap',
        url: 'https://x.com/Lighter_xyz/status/2128639083140583875'
      }
    ]
  },
  {
    id: 'linea',
    name: 'Linea',
    symbol: 'LINEA',
    status: 'research',
    text: 'Not available yet. Linea plans quantum-safe accounts in step with Ethereum, but has published no design for them. No date.',
    sources: [
      {
        label: 'Linea: 2027 security roadmap',
        url: 'https://linea.build/blog/linea-mainnet-pqai-2027-roadmap'
      }
    ]
  },
  {
    id: 'midnight',
    name: 'Midnight',
    symbol: 'NIGHT',
    status: 'research',
    text: 'Midnight still signs transactions with today’s cryptography. Proposals for quantum-safe signatures are open for review. No date.',
    sources: [
      {
        label: 'Midnight: Its path',
        url: 'https://midnight.network/blog/the-post-quantum-clock-and-midnights-path'
      },
      {
        label: 'Midnight: Design task',
        url: 'https://github.com/midnightntwrk/midnight-ledger/issues/798'
      }
    ]
  },
  {
    id: 'morph',
    name: 'Morph',
    symbol: 'BGB',
    status: 'research',
    text: 'Not live. Morph is studying the cost and ease of quantum-safe accounts and says user accounts will follow the same standard as Ethereum. No date.',
    sources: [
      {
        label: 'Morph: Quantum-safe position',
        url: 'https://blog.morph.network/preparing-for-the-post-quantum-era-where-morph-stands-how-we-see-it-and-what-comes-next/'
      }
    ]
  },
  {
    id: 'pearl',
    name: 'Pearl',
    symbol: 'PRL',
    status: 'testing',
    text: 'The live network accepts quantum-safe payments, and the team proved it with a real transfer in May 2026. Pearl’s own wallet cannot make them yet. Wallet support is planned. No date.',
    sources: [
      { label: 'Pearl: Whitepaper', url: 'https://pearlresearch.ai/research/int-whitepaper' },
      {
        label: 'Pearl: Wallet support plan',
        url: 'https://github.com/pearl-research-labs/pearl/issues/113'
      }
    ]
  },
  {
    id: 'pharos',
    name: 'Pharos',
    symbol: 'PROS',
    status: 'research',
    text: 'Pharos tested quantum-safe transactions internally in November and is building a test network. Nothing changes for users today. No date.',
    sources: [
      {
        label: 'Pharos: Where it stands',
        url: 'https://x.com/pharos_network/status/2128767058099962274'
      }
    ]
  },
  {
    id: 'provenance',
    name: 'Provenance Blockchain',
    symbol: 'HASH',
    status: 'planned',
    text: 'Not available yet. Provenance plans to upgrade its network in early 2027 and start moving accounts to quantum-safe keys from the second quarter of 2027. The dates are targets.',
    recheck: '2027-02-28',
    sources: [
      {
        label: 'Provenance: Quantum-safe migration plan (PDF)',
        url: 'https://www.provenance.io/Provenance-Blockchain-Post-Quantum-Migration-Plan.pdf'
      }
    ]
  },
  {
    id: 'ronin',
    name: 'Ronin',
    symbol: 'RON',
    status: 'none',
    text: 'No plan for quantum-safe accounts found in Ronin’s docs or blog. Ronin runs on Optimism’s software, which has its own 2027 plan, but Ronin has not published one.',
    recheck: '2027-12-31',
    sources: [
      { label: 'Ronin: Docs', url: 'https://docs.roninchain.com/basics/introduction' },
      {
        label: 'Ronin: Latest network upgrade',
        url: 'https://blog.roninchain.com/p/the-karst-upgrade-goes-live-october'
      }
    ]
  },
  {
    id: 'rootstock',
    name: 'Rootstock',
    symbol: 'RBTC',
    status: 'planned',
    text: 'Not live yet. The roadmap has a formal proposal and testnet work in 2027, then quantum-safe signatures and a new smart account on the main network in 2028.',
    recheck: '2027-12-31',
    sources: [
      {
        label: 'Rootstock: Post-quantum roadmap',
        url: 'https://rootstock.io/post-quantum-roadmap/'
      }
    ]
  },
  {
    id: 'skale',
    name: 'SKALE',
    symbol: 'SKL',
    status: 'planned',
    text: 'Not available yet. SKALE plans tools for quantum-safe vaults by early 2027, then quantum-safe transactions and wallets for users between April and September 2027.',
    recheck: '2027-02-28',
    sources: [
      {
        label: 'SKALE: Quantum resistance roadmap',
        url: 'https://x.com/SkaleNetwork/status/2130014538284097656'
      },
      {
        label: 'SKALE: Signature check code',
        url: 'https://github.com/skalenetwork/skaled/pull/2574'
      }
    ]
  },
  {
    id: 'stable',
    name: 'Stable',
    symbol: 'STABLE',
    status: 'none',
    text: 'No plan for quantum-safe accounts found in Stable’s docs or roadmap. Accounts there use standard Ethereum keys.',
    sources: [
      {
        label: 'Stable: Technical roadmap',
        url: 'https://www.stable.xyz/docs/en/explanation/technical-roadmap/'
      },
      {
        label: 'Stable: Accounts overview',
        url: 'https://www.stable.xyz/docs/en/explanation/accounts-overview/'
      }
    ]
  },
  {
    id: 'unichain',
    name: 'Unichain',
    symbol: 'ETH',
    status: 'none',
    text: 'Unichain has published no quantum-safe plan of its own. It is built on the OP Stack, whose developers aim to add quantum-safe accounts in 2027, subject to a vote.',
    recheck: '2027-12-31',
    sources: [
      { label: 'Unichain: Docs', url: 'https://developers.uniswap.org/docs/unichain' },
      {
        label: 'Optimism: OP Stack plan',
        url: 'https://optimism.io/blog/accelerating-the-post-quantum-roadmap-for-op-stack-chains'
      }
    ]
  },
  {
    id: 'vechain',
    name: 'VeChain',
    symbol: 'VET',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts on VeChain. Its docs, blog, forum and improvement proposals do not mention one.',
    sources: [
      {
        label: 'VeChain: Cryptography docs',
        url: 'https://docs.vechain.org/developer-resources/sdks-and-providers/sdk/cryptography'
      },
      {
        label: 'VeChain: 2026 roadmap',
        url: 'https://vechain.org/vechain-roadmap-2026-agentic-foundations-for-tomorrow-beyond'
      }
    ]
  },
  {
    id: 'world-chain',
    name: 'World Chain',
    symbol: 'WLD',
    status: 'none',
    text: 'We found no plan for quantum-safe accounts. World uses quantum-safe proofs in World ID, its identity system, but they don’t protect coins in a wallet.',
    sources: [
      {
        label: 'World: ProveKit for World ID',
        url: 'https://world.org/blog/engineering/provekit-privacy-for-the-real-world'
      },
      {
        label: 'World Chain: Draft account design',
        url: 'https://github.com/worldcoin/world-chain/blob/main/wips/wip-1001.md'
      }
    ]
  },
  {
    id: 'zksync',
    name: 'ZKsync Era',
    symbol: 'ZK',
    status: 'research',
    text: 'No quantum-safe accounts yet. Current work covers the proofs that secure the network. ZKsync calls moving user signatures a separate track. No date.',
    sources: [
      {
        label: 'ZKsync: Quantum-safe proofs update',
        url: 'https://www.zksync.io/blog/beyond-bn254-airbender-prime'
      }
    ]
  },
  {
    id: 'chia',
    name: 'Chia',
    symbol: 'XCH',
    status: 'research',
    text: 'Not yet in wallets. Chia says its coins can already be given quantum-safe rules. It is working on block signatures first, then a migration plan and wallet support. No date.',
    sources: [
      {
        label: 'Chia: 2026 year in review',
        url: 'https://www.chia.net/blog/2026-wrapped-an-ai-christmas-carol/'
      }
    ]
  },
  {
    id: 'dydx',
    name: 'dYdX',
    symbol: 'DYDX',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts on dYdX. Its wallets still use ordinary keys.',
    sources: [
      {
        label: 'dYdX: Accounts documentation',
        url: 'https://docs.dydx.xyz/concepts/trading/accounts'
      }
    ]
  },
  {
    id: 'flow',
    name: 'Flow',
    symbol: 'FLOW',
    status: 'none',
    text: 'We found no published plan to add quantum-safe accounts. Flow says its design would let accounts switch keys without changing address.',
    sources: [
      {
        label: 'Flow: What makes Flow different',
        url: 'https://flow.com/post/what-makes-flow-different-a-safe-resource-oriented-approach-to-digital-assets'
      },
      {
        label: 'Flow: Accounts documentation',
        url: 'https://developers.flow.com/build/cadence/basics/accounts'
      }
    ]
  },
  {
    id: 'immutable',
    name: 'Immutable',
    symbol: 'IMX',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts on Immutable. Its wallets still use ordinary keys.',
    sources: [
      {
        label: 'Immutable: Chain documentation',
        url: 'https://docs.immutable.com/docs/products/immutable-chain/differences-from-ethereum'
      }
    ]
  },
  {
    id: 'iota',
    name: 'IOTA',
    symbol: 'IOTA',
    status: 'research',
    text: 'Not practical yet. IOTA accounts can use custom signing rules, but quantum-safe checks cost too much to run today. The team says built-in support is in the works. No date.',
    sources: [
      { label: 'IOTA: Q2 2026 progress update', url: 'https://blog.iota.org/update-q2-2026/' },
      {
        label: 'IOTA: Developer reply on built-in support',
        url: 'https://github.com/iotaledger/iota/issues/14027'
      }
    ]
  },
  {
    id: 'katana',
    name: 'Katana',
    symbol: 'KAT',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts on Katana. Its wallets still use ordinary keys.',
    sources: [
      {
        label: 'Katana: Network information',
        url: 'https://docs.katana.network/katana/technical-reference/network-information/'
      }
    ]
  },
  {
    id: 'megaeth',
    name: 'MegaETH',
    symbol: 'MEGA',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts on MegaETH. Its wallets still use ordinary keys.',
    sources: [
      { label: 'MegaETH: Developer FAQ', url: 'https://docs.megaeth.com/developer-docs/faq' }
    ]
  },
  {
    id: 'multiversx',
    name: 'MultiversX',
    symbol: 'EGLD',
    status: 'planned',
    text: 'Not yet. The plan is to swap in a quantum-safe key and keep the same address. Testing on the public test network is planned from January 2027. No date for the live network.',
    recheck: '2027-01-31',
    sources: [
      {
        label: 'MultiversX: Making accounts quantum-proof',
        url: 'https://multiversx.com/quantum-proof'
      },
      {
        label: 'MultiversX: Roadmap from its founder',
        url: 'https://x.com/beniaminmincu/status/2133932683071762539'
      }
    ]
  },
  {
    id: 'nervos',
    name: 'Nervos CKB',
    symbol: 'CKB',
    status: 'available',
    text: 'You can move CKB to a quantum-safe address today, using a community wallet such as Quantum Purse. It is optional, and ordinary addresses are not quantum-safe.',
    sources: [
      {
        label: 'Nervos: Native quantum resistance',
        url: 'https://docs.nervos.org/docs/ckb-features/native-quantum-resistance'
      },
      {
        label: 'Nervos: Quantum-safe lock code and deployment',
        url: 'https://github.com/cryptape/quantum-resistant-lock-script'
      }
    ]
  },
  {
    id: 'qrl',
    name: 'QRL',
    symbol: 'QRL',
    status: 'available',
    byDefault: true,
    text: 'Quantum-safe since launch in 2018. Every address already uses quantum-safe keys, so there is nothing to switch on. QRL 2.0, which adds smart contracts, is still in testing. No date.',
    sources: [
      {
        label: 'QRL: QRL 2.0 release candidate update',
        url: 'https://www.theqrl.org/blog/qrl-20-release-candidate-rc1-imminent/'
      },
      { label: 'QRL: Roadmap', url: 'https://www.theqrl.org/roadmap/' }
    ]
  },
  {
    id: 'soneium',
    name: 'Soneium',
    symbol: 'ETH',
    status: 'none',
    text: 'Soneium has published no quantum-safe plan of its own. It is built on the OP Stack, whose developers aim to add quantum-safe accounts in 2027, subject to a vote.',
    recheck: '2027-12-31',
    sources: [
      { label: 'Soneium: User FAQ', url: 'https://docs.soneium.org/docs/users/faq' },
      {
        label: 'Optimism: OP Stack plan',
        url: 'https://optimism.io/blog/accelerating-the-post-quantum-roadmap-for-op-stack-chains'
      }
    ]
  },
  {
    id: 'vaulta',
    name: 'Vaulta',
    symbol: 'A',
    status: 'none',
    text: 'We found no published plan for quantum-safe accounts on Vaulta (formerly EOS). Its wallets still use ordinary keys.',
    sources: [
      {
        label: 'Vaulta: Accounts documentation',
        url: 'https://docs.vaulta.com/docs/latest/core-concepts/accounts/'
      }
    ]
  },
  {
    id: 'xdc',
    name: 'XDC Network',
    symbol: 'XDC',
    status: 'planned',
    text: 'Not on the live network yet. XDC reported tests of quantum-safe wallet signatures on its own test networks in December 2026. A wallet upgrade is proposed. No confirmed date.',
    sources: [
      { label: 'XDC: Post-quantum research', url: 'https://xdc.network/quantum/' },
      { label: 'XDC: Proposed migration roadmap', url: 'https://xdc.network/labs/quantum-roadmap/' }
    ]
  }
]
