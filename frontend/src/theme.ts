// Mobile header backgrounds: surface-light and charcoal in tailwind.config.js.
export const themeColors = { light: '#F9FAFB', dark: '#1F2937' } as const

export function updateThemeColor(isDark: boolean) {
  document
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', themeColors[isDark ? 'dark' : 'light'])
}
