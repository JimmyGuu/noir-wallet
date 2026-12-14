import type { MessageCatalog } from '../translator'

export const swapMessages = {
  notEnoughNear: [
    'Not enough NEAR. Available {available} NEAR. Required {required} NEAR.',
    'NEAR가 부족합니다. 사용 가능 {available} NEAR. 필요 {required} NEAR.',
    'NEAR 不足。可用 {available} NEAR，需要 {required} NEAR。'
  ]
} as const satisfies MessageCatalog
