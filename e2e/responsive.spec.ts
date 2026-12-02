import { expect, test } from "@playwright/test";

/**
 * Самый узкий телефон (320px, iPhone SE 1-го поколения): ни одна страница не должна
 * прокручиваться по горизонтали — длинные слова, таблицы и формы должны помещаться.
 *
 * The narrowest phone (320px, 1st-gen iPhone SE): no page may scroll horizontally —
 * long words, tables and forms must fit.
 */
const PAGES = ["/", "/blog/hello-world", "/blog/category/uncategorized", "/contacts", "/shop", "/product/beanie", "/cart", "/checkout", "/my-account", "/my-account/register", "/flexible-demo", "/gutenberg-blocks", "/work", "/work/brand-refresh"];

test.use({ viewport: { width: 320, height: 640 } });

for (const path of PAGES) {
  test(`no horizontal scroll at 320px: ${path}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "viewport is set explicitly");
    await page.goto(path);
    await page.locator("main").waitFor();
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const wide = [...document.querySelectorAll<HTMLElement>("main *")]
        .filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1)
        .slice(0, 3)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 3).join(".")}`);
      return { scroll: doc.scrollWidth - doc.clientWidth, wide };
    });
    expect(overflow.scroll, overflow.wide.join("\n")).toBeLessThanOrEqual(0);
  });
}
