import type { ReactNode } from 'react'
import type { PqChain } from './privacy/types'

/** Simplified marks for the chains people know best, on a 40 by 40 disc; the rest show initials */
const LOGOS: Readonly<Record<string, { readonly fill: string; readonly mark: ReactNode }>> = {
  zcash: {
    fill: '#f7b432',
    mark: (
      <>
        <path d="M18 6h4v4h7v3L17 26h12v4h-7v4h-4v-4h-7v-3l12-13H11v-4h7Z" fill="#111215" />
      </>
    )
  },
  ethereum: {
    fill: '#637fea',
    mark: (
      <>
        <path d="M20 4 10.8 20 20 25.4l9.2-5.4Z" />
        <path d="m20 4 9.2 16-9.2 5.4Z" fill="#c5d1ff" />
        <path d="M20 16 10.8 20l9.2 5.4 9.2-5.4Z" fill="#9caeec" />
        <path d="M20 16v9.4l-9.2-5.4Z" fill="#dce4ff" />
        <path d="M10.8 22 20 35.8 29.2 22 20 27.7Z" />
        <path d="M20 35.8 29.2 22 20 27.7Z" fill="#becdfb" />
      </>
    )
  },
  'bnb-chain': {
    fill: '#f4ba24',
    mark: (
      <>
        <path
          fill="#171713"
          d="m20 5 9 9-3.3 3.2L20 11.5l-5.7 5.7L11 14ZM5 20l3.3-3.3 3.3 3.3-3.3 3.3Zm11.6 0 3.4-3.4 3.4 3.4-3.4 3.4Zm11.8 0 3.3-3.3L35 20l-3.3 3.3ZM11 26l3.3-3.3 5.7 5.8 5.7-5.8L29 26l-9 9Z"
        />
      </>
    )
  },
  base: {
    fill: '#1758ff',
    mark: (
      <>
        <path d="M7 21.5a13 13 0 1 0 0-3H24v3Z" />
      </>
    )
  },
  arbitrum: {
    fill: '#192d42',
    mark: (
      <>
        <path d="m20 4 14 8v16l-14 8-14-8V12Z" fill="#1d334b" stroke="#abc5de" strokeWidth="2" />
        <path d="m8 28 8-16h4L11 30Zm5 3 9-19h4L16 33Z" />
        <path d="m20 25 2-4 6 10-4 2Z" fill="#248ada" />
        <path d="m23 19 2-4.5 8 13-3.5 2Z" fill="#50a7e7" />
      </>
    )
  },
  polygon: {
    fill: '#8351ea',
    mark: (
      <>
        <path
          d="m20 20.5 8-4.7 6 3.5v7l-6 3.5-6-3.5v-3M20 20.5l-8 4.7-6-3.5v-7l6-3.5 6 3.5v3"
          fill="none"
          stroke="white"
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </>
    )
  },
  bitcoin: {
    fill: '#ff951b',
    mark: (
      <>
        <path
          d="M16 6v4m5-4v4M16 30v4m5-4v4M12 11h9q10 0 4 8 8 8-3 10H12m4-18v18m0-10h8"
          fill="none"
          stroke="#fff"
          strokeWidth="3.1"
          transform="rotate(14 20 20)"
        />
      </>
    )
  },
  near: {
    fill: '#f9fafb',
    mark: (
      <>
        <path
          d="M9 30V10q0-2 2-1l18 22q2 1 2-1V10q0-3-2-1l-6 7m-6 8-6 7q-2 2-2-1"
          fill="none"
          stroke="#0b0b0b"
          strokeWidth="3.3"
          strokeLinejoin="round"
        />
      </>
    )
  },
  solana: {
    fill: '#121217',
    mark: (
      <>
        <path fill="#41f4b6" d="M11 9h23l-5 5H6Z" />
        <path fill="#5ca3ec" d="M6 17.5h23l5 5H11Z" />
        <path fill="#9954f8" d="M11 26h23l-5 5H6Z" />
      </>
    )
  },
  bittensor: {
    fill: 'white',
    mark: (
      <>
        <text fill="black" x="20" y="29" textAnchor="middle" fontSize="31">
          τ
        </text>
      </>
    )
  },
  sui: {
    fill: '#50aaf3',
    mark: (
      <>
        <path
          d="M20 5Q1 29 20 32Q39 29 20 5ZM13 16C11 22 26 21 23 31"
          fill="none"
          stroke="#fff"
          strokeWidth="2.5"
        />
      </>
    )
  },
  algorand: {
    fill: '#202327',
    mark: (
      <>
        <path d="M5 31 18 8h4l2 8h4v3h-3l3 12h-4l-2-9-6 9h-5l10-15-.8-3-10 18Z" />
      </>
    )
  },
  starknet: {
    fill: '#242072',
    mark: (
      <>
        <path d="M5 24C20 25 13 11 33 12C19 15 29 33 5 24" fill="#fc707a" />
        <path d="M5 24C15 34 30 10 35 18C27 20 25 36 5 24" />
        <path d="m12 8 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" />
      </>
    )
  },
  tron: {
    fill: '#df2032',
    mark: (
      <>
        <path
          d="M8 8 28 12 33 17 20 33 8 8 21 20 28 12M21 20 33 17M21 20 20 33"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
        />
      </>
    )
  },
  'xrp-ledger': {
    fill: '#2c3440',
    mark: (
      <>
        <path
          d="M7 10h3l7 7q3 3 6 0l7-7h3M7 30h3l7-7q3-3 6 0l7 7h3"
          fill="none"
          stroke="white"
          strokeWidth="2.5"
        />
      </>
    )
  },
  litecoin: {
    fill: '#416ec5',
    mark: (
      <>
        <path d="m17 7-3 12-4 2-1 4 4-2-2 8h18l1-5H18l1.5-6L25 17l1-4-5 2.7L23 7Z" />
      </>
    )
  },
  avalanche: {
    fill: '#e74349',
    mark: (
      <>
        <path d="M7 28 18 8q2-3 4 0l2 5-8 15ZM19 28l7-12 7 12Z" />
      </>
    )
  },
  optimism: {
    fill: '#ea142d',
    mark: (
      <>
        <text textAnchor="middle" fontSize="17" fontWeight="800" fontStyle="italic" x="20" y="26">
          OP
        </text>
      </>
    )
  },
  ton: {
    fill: '#109edc',
    mark: (
      <>
        <path
          d="M8 12H32L20 32ZM20 12V32"
          fill="none"
          stroke="white"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </>
    )
  },
  linea: {
    fill: '#fff',
    mark: (
      <>
        <path d="M10 9h5v16h15v5H10Z" fill="black" />
        <circle cx="27" cy="12" r="3" fill="black" />
      </>
    )
  }
}

/** A steady hue for a chain without a mark, so its initials keep the same colour */
function hue(name: string): number {
  return (name.charCodeAt(0) * 32 + name.length * 9) % 360
}

export function Coin({ chain }: { chain: PqChain }) {
  const logo = LOGOS[chain.id]
  if (!logo) {
    return (
      <span
        className="pq-coin is-mono"
        aria-hidden="true"
        style={{ background: `hsl(${hue(chain.name)} 35% 32%)` }}
      >
        {chain.symbol.slice(0, 2)}
      </span>
    )
  }
  return (
    <svg className="pq-coin" viewBox="0 0 40 40" fill="white" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill={logo.fill} />
      {logo.mark}
    </svg>
  )
}
