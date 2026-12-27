import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    watch: { usePolling: true, interval: 1000 },
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API_PROXY_TARGET ?? 'http://backend:8000',
        // Keep the browser's Host header: the API compares it with Origin for CSRF (D124).
        changeOrigin: false,
      },
    },
  },
  test: {
    // Bound jsdom contention on Docker/CI without weakening assertions or timeouts.
    maxWorkers: 2,
    exclude: ['e2e/**', 'node_modules/**', 'dist/**', 'playwright-report/**', 'test-results/**'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['frontend'],
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API_PROXY_TARGET ?? 'http://backend:8000',
        changeOrigin: false,
      },
    },
  },
})
