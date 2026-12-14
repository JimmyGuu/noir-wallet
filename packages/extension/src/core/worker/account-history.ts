import { WALLET_CONFIG } from '@/config/wallet'
import type { AccountHistoryEvidenceLoader, WebWallet } from '@/lib/wasm-pkg/zcash_wallet_wasm'
import { isValidZcashBirthdayHeight } from '../wallet/birthday-height'
import type { RPCSchema, ZcashAccountHistoryCoverage, ZcashRecoveryRange } from './types'

export async function readAccountHistoryCoverage(
  wallet: WebWallet,
  accountId: number
): Promise<ZcashAccountHistoryCoverage> {
  return parseAccountHistoryCoverage(await wallet.get_account_history_coverage(accountId))
}

function isTransparentRefusal(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    'compatibility' in value &&
    value.compatibility === 'unverifiedTransparentHistory'
  )
}

function parseAccountHistoryCoverage(coverage: unknown): ZcashAccountHistoryCoverage {
  if (
    coverage === null ||
    typeof coverage !== 'object' ||
    !('birthdayHeight' in coverage) ||
    !isValidZcashBirthdayHeight(coverage.birthdayHeight) ||
    !('compatibility' in coverage) ||
    !('ranges' in coverage) ||
    !Array.isArray(coverage.ranges)
  ) {
    throw new Error('Invalid Zcash account history coverage')
  }
  const { birthdayHeight, compatibility } = coverage
  if (isTransparentRefusal(coverage)) {
    return {
      birthdayHeight,
      compatible: false,
      compatibilityReason: 'unverifiedSpendIndex',
      ranges: []
    }
  }
  const rawRanges: unknown[] = coverage.ranges
  const ranges: ZcashRecoveryRange[] = []
  let minimumStart = birthdayHeight
  for (const range of rawRanges) {
    if (
      range === null ||
      typeof range !== 'object' ||
      !('startHeight' in range) ||
      !isValidZcashBirthdayHeight(range.startHeight) ||
      range.startHeight < minimumStart ||
      !('endHeightExclusive' in range) ||
      !isValidZcashBirthdayHeight(range.endHeightExclusive) ||
      range.endHeightExclusive <= range.startHeight
    ) {
      throw new Error('Invalid Zcash account history range')
    }
    minimumStart = range.endHeightExclusive
    ranges.push({ startHeight: range.startHeight, endExclusive: range.endHeightExclusive })
  }
  if (compatibility === 'compatible' && ranges[0]?.startHeight === birthdayHeight) {
    return { birthdayHeight, compatible: true, ranges }
  }
  if (compatibility === 'needsSync' || compatibility === 'unverifiedSpendIndex') {
    return { birthdayHeight, compatible: false, compatibilityReason: compatibility, ranges }
  }
  throw new Error('Invalid Zcash account history compatibility')
}

export async function extendAccountHistoryBatch(
  wallet: WebWallet,
  accountId: number,
  { startHeight, endExclusive }: ZcashRecoveryRange,
  targetHeight: number,
  loadEvidence?: AccountHistoryEvidenceLoader
): Promise<RPCSchema['wallet.extendAccountHistoryBatch']['response']> {
  if (
    !isValidZcashBirthdayHeight(targetHeight) ||
    !isValidZcashBirthdayHeight(startHeight) ||
    !isValidZcashBirthdayHeight(endExclusive) ||
    startHeight < targetHeight ||
    startHeight >= endExclusive ||
    endExclusive - startHeight > WALLET_CONFIG.SYNC.BATCH_MAX_BLOCKS
  ) {
    throw new Error('Invalid Zcash history extension batch')
  }
  const coversBatch = ({ ranges }: ZcashAccountHistoryCoverage) =>
    ranges.some(range => range.startHeight <= startHeight && range.endExclusive >= endExclusive)
  const before = await wallet.get_account_history_coverage(accountId)
  const coverage = parseAccountHistoryCoverage(before)
  if (isTransparentRefusal(before)) return 'incompatible'
  if (!coverage.compatible) throw new Error('Zcash account history extension is unavailable')
  const retry = coverage.birthdayHeight <= startHeight && coversBatch(coverage)
  if (!retry && coverage.birthdayHeight !== endExclusive) {
    throw new Error('Zcash history batch is not adjacent to the account birthday')
  }
  const after = await wallet.extend_account_history_batch(
    accountId,
    startHeight,
    endExclusive,
    loadEvidence
  )
  const extended = parseAccountHistoryCoverage(after)
  if (isTransparentRefusal(after) && extended.birthdayHeight === coverage.birthdayHeight)
    return 'incompatible'
  const expectedBirthday = retry ? coverage.birthdayHeight : startHeight
  if (
    !extended.compatible ||
    extended.birthdayHeight !== expectedBirthday ||
    !coversBatch(extended)
  ) {
    throw new Error('Zcash history extension did not cover the requested batch')
  }
  return 'applied'
}
