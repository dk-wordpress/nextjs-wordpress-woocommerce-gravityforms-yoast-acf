import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { TAG } from "@/lib/cache-tags";

vi.mock("server-only", () => ({}));
process.env.WP_URL ??= "http://wp.test";
process.env.WP_USER ??= "test";
process.env.WP_APP_PASSWORD ??= "test";
const { contractProblems, SUPPORTED_API } = await import("@/lib/wp/contract");

/**
 * Словарь кэш-тегов: TS (src/lib/cache-tags.ts) и PHP (Revalidate::TAGS) обязаны совпадать.
 * Читаем PHP-файл как текст — без WordPress. Новый тег в одном месте без другого — красный тест.
 *
 * The cache tag vocabulary: TS (src/lib/cache-tags.ts) and PHP (Revalidate::TAGS) must match.
 * We read the PHP file as text — no WordPress needed. A new tag on one side only → a red test.
 */
// Плагин — отдельный репозиторий. Ищем его рядом: HEADLESS_PLUGIN_DIR, ../headless-wp-helper-plugin
// или .plugin/dk-headless (так его кладёт ночной CI). Не нашли — тест пропускается.
// The plugin is a separate repository. Look for it nearby: HEADLESS_PLUGIN_DIR, ../headless-wp-helper-plugin
// or .plugin/dk-headless (where the nightly CI puts it). Not found — the test is skipped.
const revalidatePhp = [process.env.HEADLESS_PLUGIN_DIR, "../headless-wp-helper-plugin", ".plugin/dk-headless"]
  .filter((d): d is string => !!d)
  .map((d) => resolve(d, "App/Module/Revalidate.php"))
  .find((f) => existsSync(f));

describe.skipIf(!revalidatePhp)("cache tags: TS ≡ PHP", () => {
  const php = revalidatePhp ? readFileSync(revalidatePhp, "utf8") : "";
  const list = (name: string) =>
    [...(php.match(new RegExp(`const ${name}\\s*=\\s*array\\(([^)]*)\\)`))?.[1] ?? "").matchAll(/'([^']+)'/g)].map((m) => m[1]);

  it("static tags", () => {
    expect(list("TAGS").sort()).toEqual(Object.values(TAG).sort());
  });

  it("every literal tag the plugin sends is in its vocabulary", () => {
    const used = [...php.matchAll(/array\(\s*((?:'[a-z-]+'(?:,\s*)?)+)\s*\)/g)]
      .flatMap((m) => [...m[1].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]))
      .filter((t) => /^(wp|woo)(-[a-z]+)?$/.test(t));
    const vocab = new Set(list("TAGS"));
    expect(used.filter((t) => !vocab.has(t))).toEqual([]);
  });
});

describe("contractProblems", () => {
  const meta = {
    version: "1.0.0",
    api: SUPPORTED_API,
    modules: {},
    tags: { static: Object.values(TAG), patterns: ["comments-{id}", "product-{slug}", "gf-{id}"] },
    routing: { category: "blog/category", tag: "blog/tag", author: "blog/author", date: "blog", product: "product", myAccount: "my-account" },
  };

  it("matching plugin → no problems", () => {
    expect(contractProblems(meta)).toEqual([]);
  });

  it("reports version and tag drift", () => {
    const problems = contractProblems({
      ...meta,
      api: 2,
      tags: { ...meta.tags, static: [...meta.tags.static, "woo-reviews"] },
    });
    expect(problems).toHaveLength(2);
    expect(problems.join("\n")).toMatch(/API v2[\s\S]*woo-reviews/);
  });
});
