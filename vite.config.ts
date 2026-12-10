import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'

const BROWSER_TESTS = 'src/**/*.browser.test.{ts,tsx}'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // GitHub Pages віддає сайт з /claude-playground/; dev-сервер лишається на /
  base: command === 'build' ? '/claude-playground/' : '/',
  plugins: [react()],
  test: {
    // Два проєкти: unit — у jsdom, browser — у справжньому Chromium (Playwright, без вікна)
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          exclude: [...configDefaults.exclude, BROWSER_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          include: [BROWSER_TESTS],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
}))
