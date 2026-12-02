import { expect, test } from "@playwright/test";

import { testCustomer, waitForTurnstile } from "./helpers";

/**
 * Вход/выход покупателя. Входов мало: на сайте лимит попыток (rate limit).
 * Customer login/logout. Few logins: the site has an attempt limit (rate limit).
 */
test("wrong password shows a generic error", async ({ page }) => {
  await page.goto("/my-account");
  await page.getByLabel(/username or email/i).fill("nobody-e2e@example.com");
  await page.getByLabel("Password *").first().fill("wrong-password");
  await waitForTurnstile(page);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText(/incorrect username or password/i)).toBeVisible();
});

test("customer logs in, sees orders, logs out", async ({ page }) => {
  const user = testCustomer();
  test.skip(!user, "No test customer (E2E_USER/E2E_PASSWORD or test-accounts.local.json)");
  await page.goto("/my-account");
  await page.getByLabel(/username or email/i).fill(user!.login);
  await page.getByLabel("Password *").first().fill(user!.password);
  await waitForTurnstile(page);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText(/from your account dashboard/i)).toBeVisible();

  await page.getByRole("navigation", { name: "My account" }).getByRole("link", { name: "Orders" }).click();
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).first().click();
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
});
