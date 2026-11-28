import { defineConfig } from '@playwright/test'

const port = process.env.IME_DEMO_PORT ?? '4173'
const url = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './test/browser',
  workers: 2,
  reporter: 'list',
  use: { baseURL: url },
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({ name: browserName, use: { browserName } })),
  webServer: { command: 'node scripts/serve-demo.mjs', url, reuseExistingServer: false },
})
