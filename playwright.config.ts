import { defineConfig, devices } from "@playwright/test";

/**
 * E2E-тесты: настоящий браузер ходит по сайту, как покупатель.
 * По умолчанию — уже запущенный `npm run dev` на :3000 (E2E_BASE_URL — другой адрес, например прод-сборка).
 * В CI сервер поднимает webServer ниже.
 *
 * E2E tests: a real browser walks the site like a shopper.
 * By default — the already running `npm run dev` on :3000 (E2E_BASE_URL — another address, e.g. a prod build).
 * In CI the webServer below starts the server.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false, // одна корзина/сессия на сайт WP — без гонок / one WP cart/session — no races
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /smoke|a11y/ },
  ],
  webServer: process.env.CI
    ? { command: "npm run start", url: baseURL, reuseExistingServer: false, timeout: 120_000 }
    : undefined,
});
