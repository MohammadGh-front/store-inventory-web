export const PRICES = ['purchase', 'retail', 'wholesale'] as const
export type Price = (typeof PRICES)[number]

export const priceLabels: Record<Price, string> = {
  purchase: 'قیمت خرید',
  retail: 'قیمت تک',
  wholesale: 'قیمت عمده',
}

export const priceShortLabels: Record<Price, string> = {
  purchase: 'خرید',
  retail: 'تک',
  wholesale: 'عمده',
}
