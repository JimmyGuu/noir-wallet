import { useState } from 'react'
import { ChainSelector } from '@/popup/components/common/ChainSelector'
import { NetworkSelectorTrigger } from '@/popup/components/common/NetworkSelectorTrigger'
import type { GasStationChain } from '../api/endpoints'

interface GasStationWithdrawDestinationProps {
  chains: GasStationChain[]
  chain: GasStationChain | undefined
  onChainChange: (chain: string) => void
  destination: string
  destinationError: string | null
  onDestinationChange: (destination: string) => void
}

const chainLabels: Record<string, string> = {
  eth: 'Ethereum',
  bnb: 'BNB Chain',
  base: 'Base',
  arb: 'Arbitrum',
  op: 'Optimism',
  pol: 'Polygon',
  sol: 'Solana',
  near: 'NEAR'
}
const chainIcons: Record<string, string> = {
  bnb: 'bsc',
  arb: 'arbitrum',
  op: 'optimism',
  pol: 'polygon',
  sol: 'solana'
}

export function GasStationWithdrawDestination({
  chains,
  chain,
  onChainChange,
  destination,
  destinationError,
  onDestinationChange
}: GasStationWithdrawDestinationProps) {
  const [networkOpen, setNetworkOpen] = useState(false)
  const errorId = 'gas-station-withdraw-destination-error'
  return (
    <section className="mt-[32px]">
      <div className="flex items-center justify-between gap-2 text-sm leading-[18px]">
        <span className="font-medium text-[#A7A9AF]">Send to</span>
        <NetworkSelectorTrigger
          name={chain ? (chainLabels[chain.chain] ?? chain.chain.toUpperCase()) : 'Select network'}
          icon={chain ? (chainIcons[chain.chain] ?? chain.chain) : undefined}
          iconSize={20}
          onSelect={() => setNetworkOpen(true)}
          ariaLabel="Select withdrawal network"
        />
      </div>
      <input
        type="text"
        value={destination}
        disabled={!chain}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        placeholder="Enter withdrawal address"
        aria-label="Withdrawal destination address"
        aria-invalid={destinationError ? true : undefined}
        aria-describedby={destinationError ? errorId : undefined}
        onChange={event => onDestinationChange(event.target.value)}
        className="wallet-interactive mt-[9px] h-[54px] w-full rounded-[10px] border border-white/10 bg-white/5 px-[14px] font-mono text-sm font-medium text-white outline-none placeholder:font-sans placeholder:text-white/30 hover:border-white/35 focus-visible:border-white/35 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-[#FFB5B5]"
      />
      {destinationError && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-[#FFB5B5]">
          {destinationError}
        </p>
      )}
      <ChainSelector
        open={networkOpen}
        onOpenChange={setNetworkOpen}
        options={chains.map(item => ({
          id: item.chain,
          name: chainLabels[item.chain] ?? item.chain.toUpperCase(),
          icon: chainIcons[item.chain] ?? item.chain
        }))}
        selectedId={chain?.chain}
        onSelect={onChainChange}
        title="Select withdrawal network"
      />
    </section>
  )
}
