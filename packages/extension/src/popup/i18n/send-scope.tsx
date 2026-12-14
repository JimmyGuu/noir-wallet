import { createContext, useContext, type ReactNode } from 'react'
import { useTranslation } from '@/i18n'
import { WALLET_LOCALES, type WalletLocale } from '@/i18n/locale'
import { commonMessages } from '@/i18n/messages/common'
import { sendMessages } from '@/i18n/messages/send'

const SendCopyContext = createContext(false)

type SendRow = readonly [string, string, string]
type SendKey = keyof typeof sendMessages

const sendRows = sendMessages as Readonly<Record<string, SendRow>>
const commonRows = commonMessages as Readonly<Record<string, SendRow>>
const keyByEnglish = new Map<string, SendKey>(
  (Object.keys(sendMessages) as SendKey[]).map(key => [sendMessages[key][0], key])
)

export function SendCopyScope({
  enabled = true,
  children
}: {
  readonly enabled?: boolean
  readonly children: ReactNode
}) {
  return <SendCopyContext.Provider value={enabled}>{children}</SendCopyContext.Provider>
}

export function useSendCopyEnabled() {
  return useContext(SendCopyContext)
}

function readSendText(
  key: string,
  locale: WalletLocale,
  values?: Readonly<Record<string, string>>
) {
  const row = sendRows[key] ?? commonRows[key]
  const index = Math.max(WALLET_LOCALES.indexOf(locale), 0)
  const text = row?.[index] || row?.[0] || key
  if (!values || !row) return text
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? values[name] : placeholder
  )
}

function createSendCopy(locale: WalletLocale) {
  return (text: string): string => {
    if (locale === 'en') return text
    const key = keyByEnglish.get(text)
    if (key) return readSendText(key, locale)

    const blockEstimate = /^~(\d+) blocks$/.exec(text)
    if (blockEstimate) return readSendText('approximateBlocks', locale, { count: blockEstimate[1] })
    const timeEstimate = /^([<~]?\d+(?:–\d+)?) (sec|min)(\+?)$/.exec(text)
    if (timeEstimate) {
      return (
        readSendText(timeEstimate[2] === 'sec' ? 'seconds' : 'minutes', locale, {
          value: timeEstimate[1]
        }) + timeEstimate[3]
      )
    }
    return text
  }
}

export function useSendCopy(enabledOverride?: boolean) {
  const scoped = useSendCopyEnabled()
  const enabled = enabledOverride ?? scoped
  const { locale } = useTranslation()
  const activeLocale: WalletLocale = enabled ? locale : 'en'
  const t = (key: string, values?: Readonly<Record<string, string | number>>) =>
    readSendText(
      key,
      activeLocale,
      values &&
        Object.fromEntries(Object.entries(values).map(([name, value]) => [name, String(value)]))
    )
  return { t, copy: createSendCopy(activeLocale) }
}
