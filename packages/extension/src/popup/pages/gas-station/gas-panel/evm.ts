import type { EvmFeeSelection } from '@/infrastructure/chains/evm'
import { formatBaseUnitAmount } from '@/lib/number-format'
import type { EvmFeeDefaults } from '@/popup/services/network-fee-presentation'
import { gasStationBalanceScope } from '@/store/gas-station-store'
import { calculateGasFunding } from './requirement'
import { createGasStationOperation, createGasStationQuote } from './operation'
import type { GasStationFeeView } from './panel'
import type { GasStationPanelPreviewModel } from './preview'

export interface GasStationReview {
  readonly intentKey: string
  readonly chainId: string
  readonly chain: string
  readonly sourceAddress: string
  readonly feeRaw: string
  readonly feeKey: string
}

export function openEvmGasStationReview(input: {
  readonly intentKey: string
  readonly sourceAddress: string
  readonly nativeBalance: string
  readonly nativePrincipal: string
  readonly maximumNetworkFee: string
  readonly scope: string
  readonly chainId: string
  readonly feeKey: string
}): { ok: true; review: GasStationReview } | { ok: false; error: string } {
  let funded = input.maximumNetworkFee
  try {
    funded = calculateGasFunding({
      nativeBalance: input.nativeBalance,
      nativePrincipal: input.nativePrincipal,
      maximumNetworkFee: input.maximumNetworkFee
    })
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : 'Gas Station is unavailable on this chain'
    }
  }
  const operation = createGasStationOperation({
    scope: input.scope,
    chainId: input.chainId,
    sourceAddress: input.sourceAddress,
    nativeBalance: input.nativeBalance,
    nativePrincipal: input.nativePrincipal,
    maximumNetworkFee: input.maximumNetworkFee,
    feeLoading: false,
    feeKey: input.feeKey
  })
  if (!operation.supported || funded === '0') {
    return { ok: false, error: 'Gas Station is unavailable on this chain' }
  }
  return {
    ok: true,
    review: {
      intentKey: input.intentKey,
      chainId: input.chainId,
      chain: operation.chain,
      sourceAddress: input.sourceAddress,
      feeRaw: funded,
      feeKey: input.feeKey
    }
  }
}

export function createEvmGasStationPreview(input: {
  readonly walletId: string | null
  readonly accountId: string | null
  readonly networkMode: string
  readonly chainId: string
  readonly feeSelection: EvmFeeSelection
  readonly feePreview: {
    readonly amountRaw: string | null
    readonly loading: boolean
    readonly details:
      | (EvmFeeDefaults & {
          readonly tierMaximumFeeWei?: Partial<Record<'low' | 'standard' | 'fast', string>>
          readonly transactionType?: 'legacy' | 'eip1559'
        })
      | null
  }
  readonly nativeDecimals: number
  readonly nativeSymbol: string
  readonly payer: GasStationPanelPreviewModel['payer']
  readonly onPayerChange: GasStationPanelPreviewModel['onPayerChange']
  readonly onSelectSpeed: GasStationFeeView['onSelectSpeed']
  readonly onFeeSelectionChange: (selection: EvmFeeSelection) => void | Promise<void>
}): GasStationPanelPreviewModel {
  const tiers = input.feePreview.details?.tierMaximumFeeWei
  const previewFee = input.feePreview.amountRaw
    ? formatBaseUnitAmount(input.feePreview.amountRaw, input.nativeDecimals)
    : '—'
  return {
    operation: createGasStationQuote({
      chainId: input.chainId,
      amount: input.feePreview.amountRaw,
      feeLoading: input.feePreview.loading
    }),
    balanceScope:
      input.walletId && input.accountId && input.networkMode === 'mainnet'
        ? gasStationBalanceScope(input.networkMode, input.walletId, input.accountId)
        : null,
    payer: input.payer,
    onPayerChange: input.onPayerChange,
    fee: {
      selectedSpeed: input.feeSelection.kind === 'tier' ? input.feeSelection.tier : 'custom',
      tierAmounts: {
        ...tiers,
        ...(input.feeSelection.kind === 'tier' && input.feePreview.amountRaw
          ? { [input.feeSelection.tier]: input.feePreview.amountRaw }
          : {})
      },
      gasLimit: input.feePreview.details?.gasLimit ?? null,
      selectedFeePerGasWei: input.feePreview.details?.maxFeePerGasWei ?? null,
      nativeDecimals: input.nativeDecimals,
      customFee: input.feeSelection.kind !== 'tier',
      canEditCustom: input.feePreview.details != null || input.feeSelection.kind !== 'tier',
      onSelectSpeed: input.onSelectSpeed,
      onEditCustom: () => undefined
    },
    customGas: {
      selection: input.feeSelection,
      amount: previewFee,
      symbol: input.nativeSymbol,
      customDefaults: input.feePreview.details,
      feeModel:
        input.feePreview.details?.transactionType ??
        (input.feeSelection.kind === 'legacy' ? 'legacy' : 'eip1559'),
      onSelectionChange: input.onFeeSelectionChange
    }
  }
}
