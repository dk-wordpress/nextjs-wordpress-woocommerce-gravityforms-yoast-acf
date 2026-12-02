import { expect, test } from "@playwright/test";

/**
 * Путь покупателя: товар → в корзину → корзина → оформление заказа (без оплаты).
 * Shopper path: product → add to cart → cart → checkout (no payment).
 */
test("add to cart and reach checkout", async ({ page }) => {
  await page.goto("/product/beanie");
  // Кнопка покупки — первая вне карточек «похожих товаров» (<article>). / The buy button — the first one outside related-product cards (<article>).
  await page.locator("main button:not(article button)", { hasText: "Add to cart" }).first().click();
  await expect(page.getByText(/has been added to your cart/i)).toBeVisible();

  await page.goto("/cart");
  await expect(page.locator("main")).toContainText(/beanie/i);

  await page.goto("/checkout");
  await expect(page.getByLabel(/first name/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /place order/i })).toBeVisible();
});

test("shop filters and sorting change the URL", async ({ page }) => {
  await page.goto("/shop");
  await page.locator("main select").first().selectOption("price");
  await expect(page).toHaveURL(/orderby=price/);
});
