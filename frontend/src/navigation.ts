import {
  ShieldCheck,
  KeyRound,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackageSearch,
  Settings,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface Page {
  path: string
  title: string
  /** Action name from the API's policy map. Pages without one are open to every account. */
  permission?: string
}

export interface NavigationItem extends Page {
  icon: LucideIcon
}

export const incompleteProductsPath = '/incomplete-products'

export const primaryNavigation: NavigationItem[] = [
  { path: '/', title: 'داشبورد', icon: LayoutDashboard },
  { path: '/products', title: 'محصولات', icon: Package, permission: 'product:read' },
  {
    path: incompleteProductsPath,
    title: 'محصولات ناقص',
    icon: PackageSearch,
    permission: 'product:incomplete',
  },
  { path: '/settings', title: 'تنظیمات', icon: Settings, permission: 'settings:manage' },
  { path: '/users', title: 'مدیریت کاربران', icon: Users, permission: 'account:manage' },
]

export const desktopSecondaryNavigation: NavigationItem[] = [
  {
    path: '/bale-outbox',
    title: 'صف پیام‌های بله',
    icon: MessageCircle,
    permission: 'settings:manage',
  },
  {
    path: '/developer',
    title: 'پنل توسعه‌دهنده',
    icon: ShieldCheck,
    permission: 'developer:manage',
  },
]

export const secondaryNavigation: NavigationItem[] = [
  { path: '/profile', title: 'پروفایل', icon: UserRound },
  { path: '/change-password', title: 'تغییر رمز عبور', icon: KeyRound },
  ...desktopSecondaryNavigation,
]

export const addProductPage: Page = {
  path: '/products/new',
  title: 'افزودن محصول',
  permission: 'product:write',
}

export const productDetailPage: Page = {
  path: '/products/:id',
  title: 'جزئیات محصول',
  permission: 'product:read',
}

export const productEditPage: Page = {
  path: '/products/:id/edit',
  title: 'ویرایش محصول',
  permission: 'product:write',
}

// `/products/new` comes before `/products/:id`, so the first match is the right page.
export const pages: Page[] = [
  ...primaryNavigation,
  ...secondaryNavigation,
  addProductPage,
  productDetailPage,
  productEditPage,
]
