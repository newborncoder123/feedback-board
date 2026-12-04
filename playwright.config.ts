import { defineConfig, devices } from '@playwright/test';

// The browser tests run against their own servers and their own database
// (feedback_e2e), on ports that differ from the dev servers. The database is
// wiped and seeded each time the API server starts.
const API_URL = 'http://127.0.0.1:4101';
const WEB_URL = 'http://127.0.0.1:5274';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter @feedback-board/api e2e:serve',
      url: `${API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @feedback-board/web dev',
      url: WEB_URL,
      env: { WEB_PORT: '5274', API_PROXY_TARGET: API_URL },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
