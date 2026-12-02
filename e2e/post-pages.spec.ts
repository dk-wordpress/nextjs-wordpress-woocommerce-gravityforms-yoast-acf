import { expect, test } from "@playwright/test";

/**
 * Многостраничная запись (<!--nextpage-->): ссылки «Pages: 1 2» ведут туда и обратно без 404.
 * A multi-page post (<!--nextpage-->): the "Pages: 1 2" links go back and forth without a 404.
 */
test("post page links: 2 → 1 → 2", async ({ page }) => {
  const post = "/blog/post-format-gallery";
  await page.goto(`${post}/2`);
  const pages = page.locator('nav:has-text("Pages:")');
  await pages.getByRole("link", { name: "1", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${post}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/gallery/i);

  await pages.getByRole("link", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${post}/2$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/gallery/i);
});

test("/post/1 redirects to the post itself", async ({ page }) => {
  const res = await page.goto("/blog/post-format-gallery/1");
  expect(res?.status()).toBe(200);
  await expect(page).toHaveURL(/\/blog\/post-format-gallery$/);
});
