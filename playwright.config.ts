import { defineConfig } from '@playwright/test';
import path from 'node:path';

const e2eStorageDir = path.resolve(__dirname, 'storage', 'e2e-run');

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: {
    timeout: 20_000
  },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4300',
    trace: 'retain-on-failure',
    headless: true
  },
  webServer: [
    {
      command: 'node apps/api/dist/index.js',
      url: 'http://localhost:4400/api/v1/health',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        API_PORT: '4400',
        API_BASE_URL: 'http://localhost:4400',
        WEB_BASE_URL: 'http://localhost:4300',
        STORAGE_DIR: e2eStorageDir,
        DATABASE_URL: `sqlite://${path.join(e2eStorageDir, 'e2e.db')}`,
        ALLOW_LOCALHOST_TARGETS: 'true',
        EMBEDDED_WORKER: 'true',
        WORKER_POLL_INTERVAL_MS: '400'
      }
    },
    {
      command: 'npm --workspace @aua/web run start -- -p 4300',
      url: 'http://localhost:4300',
      reuseExistingServer: !process.env.CI,
      timeout: 45_000,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        NEXT_PUBLIC_API_URL: 'http://localhost:4400'
      }
    }
  ]
});
