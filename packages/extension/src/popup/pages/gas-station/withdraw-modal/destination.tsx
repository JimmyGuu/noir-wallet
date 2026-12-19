import { useState } from 'react'
import { Icon } from '@iconify/react'
import { formatSortAddress } from '@/lib/format'
import { ChainSelector } from '@/popup/components/common/ChainSelector'
import { NetworkSelectorTrigger } from '@/popup/components/common/NetworkSelectorTrigger'
import { Dialog, DialogContent, DialogTitle } from '@/popup/components/ui/dialog'
import type { GasStationChain } from '../api/endpoints'

interface GasStationWithdrawDestinationProps {
  chains: GasStationChain[]
  chain: GasStationChain | undefined
  onChainChange: (chain: string) => void
  destinations: string[]
  destination: string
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
  destinations,
  destination,
  onDestinationChange
}: GasStationWithdrawDestinationProps) {
  const [networkOpen, setNetworkOpen] = useState(false)
  const [addressOpen, setAddressOpen] = useState(false)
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
      <button
        type="button"
        aria-label="Select bound withdrawal destination"
        aria-haspopup="dialog"
        disabled={!destinations.length}
        onClick={() => setAddressOpen(true)}
        className="wallet-interactive mt-[9px] flex h-[54px] w-full items-center justify-between rounded-[10px] border border-white/10 bg-white/5 px-[14px] text-left text-base font-medium text-white hover:border-white/35 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="min-w-0 truncate" title={destination}>
          {destination ? formatSortAddress(destination) : 'No bound address'}
        </span>
        <Icon icon="lucide:chevron-down" width={16} height={16} className="shrink-0" aria-hidden />
      </button>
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
      <Dialog open={addressOpen && destinations.length > 0} onOpenChange={setAddressOpen}>
        <DialogContent
          position="bottom"
          scroll="body"
          showCloseButton
          className="gap-0 rounded-t-2xl border-foreground/10 bg-popover px-4 pb-5 text-foreground"
        >
          <DialogTitle className="py-4 text-lg font-medium">Select bound address</DialogTitle>
          <div
            role="radiogroup"
            aria-label="Bound withdrawal destinations"
            className="max-h-64 overflow-y-auto"
          >
            {destinations.map(address => (
              <button
                key={address}
                type="button"
                role="radio"
                aria-checked={address === destination}
                onClick={() => {
                  onDestinationChange(address)
                  setAddressOpen(false)
                }}
                className="wallet-interactive flex min-h-14 w-full items-center justify-between gap-2 border-b border-white/10 text-left font-mono text-sm hover:text-primary"
              >
                <span className="min-w-0 truncate" title={address}>
                  {formatSortAddress(address)}
                </span>
                {address === destination && (
                  <Icon
                    icon="lucide:check"
                    width={18}
                    height={18}
                    className="shrink-0 text-primary"
                    aria-hidden
                  />
                )}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
