import { createServer } from 'node:net';
import { defineConfig, devices } from '@playwright/test';

const freePort = () =>
  new Promise((done, fail) => {
    const s = createServer().once('error', fail).listen(0, () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

// Workers re-load this file and inherit the env, so they all see the port the runner picked.
process.env.E2E_PORT ??= String(await freePort());
const baseURL = `http://localhost:${process.env.E2E_PORT}`;

export default defineConfig({
  testDir: 'e2e',
  // The app keeps users, sessions and trips in memory: one server, one worker, no retries.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node src/server.js',
    url: `${baseURL}/health`,
    env: { PORT: process.env.E2E_PORT },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
