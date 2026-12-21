import { useWalletStore } from '@/store/wallet-store'
import { GasStationApi } from './endpoints'

/** Popup pages ask Background for the current wallet session token. */
async function readPopupAccountToken(): Promise<string | null> {
  const walletId = useWalletStore.getState().currentWalletId
  if (!walletId) return null
  const response: unknown = await chrome.runtime.sendMessage({
    type: 'GET_NOIR_ACCOUNT_TOKEN',
    walletId
  })
  if (
    !response ||
    typeof response !== 'object' ||
    !('result' in response) ||
    typeof response.result !== 'string' ||
    !/^[0-9a-fA-F]{64}$/.test(response.result)
  ) {
    throw new Error('Gas Station account sign-in unavailable')
  }
  if (useWalletStore.getState().currentWalletId !== walletId) {
    throw new Error('Wallet changed during Gas Station account sign-in')
  }
  return response.result
}

/** Shared popup client. Origin defaults to NOIR_API_ORIGIN; tokenProvider supplies the Bearer token. */
export const gasStationApi = new GasStationApi({
  tokenProvider: readPopupAccountToken
})
