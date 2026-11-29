;(function () {
  let savedTheme
  try {
    savedTheme = window.localStorage.getItem('store-inventory-theme')
  } catch {
    // A blocked storage API must not prevent the viewport default.
  }

  const theme =
    savedTheme === 'light' || savedTheme === 'dark'
      ? savedTheme
      : window.matchMedia('(min-width: 1024px)').matches
        ? 'light'
        : 'dark'

  // The class also sets color-scheme through the CSP-safe external stylesheet.
  document.documentElement.classList.toggle('dark', theme === 'dark')
  // Keep these mobile header colors in sync with src/theme.ts themeColors.
  const themeColors = { light: '#F9FAFB', dark: '#1F2937' }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColors[theme])
})()
