import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: 'http://localhost:8001',
  },
  projects: [
    {
      name: 'e2e',
      testDir: './e2e',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // CI tests a built app: the dev server compiles each module on first request,
  // and with several browsers loading it cold, pages miss their timeouts.
  webServer: process.env.CI
    ? {
        command:
          'yarn build --sourcemap false && yarn preview --port 8001 --strictPort',
        url: 'http://localhost:8001',
        env: { VITE_API_URL: 'http://localhost:8000/' },
        // Covers the build.
        timeout: 5 * 60 * 1000,
      }
    : {
        command: 'yarn start',
        url: 'http://localhost:8001',
        reuseExistingServer: true,
      },
});
