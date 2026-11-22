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

export interface NavigationItem {
  path: string
  title: string
  icon: LucideIcon
}

export const primaryNavigation: NavigationItem[] = [
  { path: '/', title: 'داشبورد', icon: LayoutDashboard },
  { path: '/products', title: 'کالاها', icon: Package },
  { path: '/incomplete-products', title: 'کالاهای ناقص', icon: PackageSearch },
  { path: '/settings', title: 'تنظیمات', icon: Settings },
]

export const desktopSecondaryNavigation: NavigationItem[] = [
  { path: '/bale-outbox', title: 'صف پیام‌های بله', icon: MessageCircle },
  { path: '/backups', title: 'پشتیبان‌گیری', icon: DatabaseBackup },
]

export const secondaryNavigation: NavigationItem[] = [
  { path: '/profile', title: 'پروفایل', icon: UserRound },
  { path: '/change-password', title: 'تغییر رمز عبور', icon: KeyRound },
  ...desktopSecondaryNavigation,
]

export const pages = [
  ...primaryNavigation,
  ...secondaryNavigation,
  { path: '/products/new', title: 'افزودن کالا' },
]
