export interface CatalogContacts {
  title: string
  store_title: string
  description: string
  address: string
  phones: string[]
  instagram_url: string
  bale_url: string
}

export const defaultContacts: CatalogContacts = {
  title: 'کاتالوگ محصولات',
  store_title: 'فروشگاه آنلاین خرازی آذین',
  description:
    'خرازی آذین | فروش انواع دکمه، زیپ، قیچی و سایر ابزارآلات خیاطی — خرید آنلاین و حضوری',
  address: 'بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم',
  phones: ['۰۲۱-۵۵۵۹۴۷۲۱', '۰۹۳۵۸۰۹۲۶۰۹', '۰۹۱۲۳۰۴۲۶۱۷'],
  instagram_url: 'https://www.instagram.com/kharazi.azzin',
  bale_url: 'https://ble.ir/kharazi_azin',
}

export function phoneHref(value: string): string {
  const number = value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[^+0-9]/g, '')
  return `tel:${number.startsWith('0') ? '+98' + number.slice(1) : number}`
}
