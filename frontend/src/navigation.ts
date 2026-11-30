import {
  DatabaseBackup,
  KeyRound,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackageSearch,
  Settings,
  UserRound,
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

export const primaryNavigation: NavigationItem[] = [
  { path: '/', title: 'داشبورد', icon: LayoutDashboard },
  { path: '/products', title: 'کالاها', icon: Package, permission: 'product:read' },
  {
    path: '/incomplete-products',
    title: 'کالاهای ناقص',
    icon: PackageSearch,
    permission: 'product:incomplete',
  },
  { path: '/settings', title: 'تنظیمات', icon: Settings, permission: 'settings:manage' },
]

export const desktopSecondaryNavigation: NavigationItem[] = [
  {
    path: '/bale-outbox',
    title: 'صف پیام‌های بله',
    icon: MessageCircle,
    permission: 'settings:manage',
  },
  { path: '/backups', title: 'پشتیبان‌گیری', icon: DatabaseBackup, permission: 'backup:manage' },
]

export const secondaryNavigation: NavigationItem[] = [
  { path: '/profile', title: 'پروفایل', icon: UserRound },
  { path: '/change-password', title: 'تغییر رمز عبور', icon: KeyRound },
  ...desktopSecondaryNavigation,
]

export const addProductPage: Page = {
  path: '/products/new',
  title: 'افزودن کالا',
  permission: 'product:write',
}

export const pages: Page[] = [...primaryNavigation, ...secondaryNavigation, addProductPage]
