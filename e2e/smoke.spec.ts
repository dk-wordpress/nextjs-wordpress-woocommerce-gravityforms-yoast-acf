import { expect, test } from "@playwright/test";

import { trackConsoleErrors } from "./helpers";

/**
 * Дымовой тест: каждый шаблон открывается, есть <h1>/контент и нет ошибок в консоли.
 * Smoke test: every template opens, has an <h1>/content and no console errors.
 */
const PAGES = [
  { path: "/", text: /./ },
  { path: "/page/2", text: /./ },
  { path: "/blog/hello-world", text: /hello/i },
  { path: "/blog/category/uncategorized", text: /uncategorized/i },
  { path: "/search?s=hello", text: /hello/i },
  { path: "/contacts", text: /contact/i },
  { path: "/shop", text: /shop/i },
  { path: "/product/belt", text: /belt/i },
  { path: "/cart", text: /cart/i },
  { path: "/my-account", text: /my account/i },
];

for (const { path, text } of PAGES) {
  test(`opens ${path}`, async ({ page }) => {
    const noErrors = trackConsoleErrors(page);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator("main")).toContainText(text);
    noErrors();
  });
}

test("unknown URL → 404 page", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist-123");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/wandered off/i);
  await expect(page.getByRole("searchbox").last()).toBeVisible();
});
