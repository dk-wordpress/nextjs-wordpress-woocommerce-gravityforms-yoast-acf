import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * Vitest — юнит-тесты чистых функций (утилиты WP, фильтры магазина, sitemap, вебхук, логика форм).
 * Как PHPUnit для WP: быстрые проверки без браузера и без запросов в WordPress.
 * Запуск: npm test (один раз) или npm run test:watch.
 *
 * Vitest — unit tests for pure functions (WP utils, shop filters, sitemap, webhook, form logic).
 * Like PHPUnit for WP: fast checks without a browser and without requests to WordPress.
 * Run: npm test (once) or npm run test:watch.
 */
export default defineConfig({
  resolve: {
    // Тот же алиас, что в tsconfig: "@/lib/…" → src/lib/…
    // The same alias as in tsconfig: "@/lib/…" → src/lib/…
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // "node" — без DOM: тестируем чистую логику, а не компоненты.
    // "node" — no DOM: we test pure logic, not components.
    environment: "node",
    include: ["__tests__/**/*.test.ts"],
  },
});
