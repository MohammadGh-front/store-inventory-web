export const PRICES = ['purchase', 'retail', 'wholesale'] as const
export type Price = (typeof PRICES)[number]

export const priceLabels: Record<Price, string> = {
  purchase: 'قیمت خرید',
  retail: 'قیمت خرده‌فروشی',
  wholesale: 'قیمت عمده‌فروشی',
}

export const priceShortLabels: Record<Price, string> = {
  purchase: 'خرید',
  retail: 'خرده‌فروشی',
  wholesale: 'عمده‌فروشی',
}
