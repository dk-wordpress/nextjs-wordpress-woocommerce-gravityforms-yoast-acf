import { existsSync, readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

/**
 * Тестовый покупатель: из env (CI) или из test-accounts.local.json (локально, в git не попадает).
 * Test customer: from env (CI) or from test-accounts.local.json (local, not in git).
 */
export function testCustomer(): { login: string; password: string } | null {
  if (process.env.E2E_USER && process.env.E2E_PASSWORD) {
    return { login: process.env.E2E_USER, password: process.env.E2E_PASSWORD };
  }
  if (!existsSync("test-accounts.local.json")) return null;
  const a = JSON.parse(readFileSync("test-accounts.local.json", "utf8")).local_qa_customer;
  return a ? { login: a.username, password: a.password } : null;
}

/**
 * Ошибки в консоли браузера — признак поломки (гидратация, 404 ресурсов и т.п.).
 * Browser console errors signal breakage (hydration, missing assets, etc.).
 */
export function trackConsoleErrors(page: Page): () => void {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return () => expect(errors, errors.join("\n")).toEqual([]);
}

/**
 * Ждём токен Turnstile в форме (виджет получает его асинхронно; без него сервер отклонит отправку).
 * Wait for the Turnstile token in the form (the widget gets it asynchronously; without it the server rejects the submit).
 */
export async function waitForTurnstile(page: Page, index = 0): Promise<void> {
  await expect
    .poll(() => page.locator('input[name="cf-turnstile-response"]').nth(index).inputValue().catch(() => ""))
    .not.toBe("");
}
