import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Автоматическая проверка доступности (axe-core, правила WCAG 2.2 A/AA) по всем основным шаблонам.
 * axe находит ~половину проблем; остальное — клавиатура и скринридер (тест skip link ниже).
 *
 * Automated accessibility check (axe-core, WCAG 2.2 A/AA rules) across all main templates.
 * axe catches ~half of the issues; the rest is keyboard and screen reader (see the skip link test).
 */
const PAGES = ["/", "/blog/hello-world", "/blog/category/uncategorized", "/search?s=hello", "/contacts", "/shop", "/product/beanie", "/cart", "/checkout", "/my-account", "/my-account/register", "/flexible-demo", "/gutenberg-blocks", "/work", "/work/brand-refresh"];

for (const path of PAGES) {
  test(`a11y ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.locator("main").waitFor();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      // Iframe Turnstile — чужой код, его не проверяем. / The Turnstile iframe is third-party code — skip it.
      .exclude("iframe")
      .analyze();
    const report = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
    expect(report, report.join("\n")).toEqual([]);
  });
}

test("skip link moves focus to the content", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard test");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#content")).toBeFocused();
});
