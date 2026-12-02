import { describe, expect, it, vi } from "vitest";

/**
 * Вердикты маршрутизации Proxy (check): 404, 308 на канонический адрес, rewrite на внутренний маршрут.
 * Ошибка здесь — ложный 404 или петля редиректов на живом сайте, поэтому покрываем основные ветки.
 * WP заменён фейком: пути и настройки чтения задаются прямо в тесте.
 *
 * Proxy routing verdicts (check): 404, 308 to the canonical URL, rewrite to an internal route.
 * A bug here means a false 404 or a redirect loop on the live site, so we cover the main branches.
 * WP is replaced by a fake: paths and reading settings are defined right in the test.
 */
vi.mock("server-only", () => ({}));
process.env.WP_URL ??= "http://wp.test";
process.env.WP_USER ??= "test";
process.env.WP_APP_PASSWORD ??= "test";

const { check } = await import("@/lib/routing/route-check");
type Deps = Parameters<typeof check>[1];
type Target = Awaited<ReturnType<Deps["resolve"]>>;

const PATHS: Record<string, Target> = {
  "blog/hello": { type: "post", id: 1, path: "/blog/hello" },
  "blog/multi": { type: "post", id: 2, path: "/blog/multi" },
  about: { type: "page", id: 10, path: "/about" },
  "about/team": { type: "page", id: 11, path: "/about/team" },
  news: { type: "page", id: 20, path: "/news" },
  home: { type: "page", id: 30, path: "/home" },
};

function deps(reading: Partial<Awaited<ReturnType<Deps["reading"]>>> = {}, pages = 3): Deps {
  return {
    routing: async () => routingOverride ?? { category: "blog/category", tag: "blog/tag", author: "blog/author", date: "blog", product: "product", posts: "blog", types: [], taxonomies: [], blog: true },
    reading: async () => ({ showOnFront: "posts", pageOnFront: 0, pageForPosts: 0, postsPerPage: 10, blogPublic: true, ...reading }),
    resolve: async (p) => PATHS[p] ?? null,
    resolveTerm: async (_t, p) => (p === "news-cat" ? { id: 5, path: `/${routingOverride?.category ?? "blog/category"}/news-cat` } : null),
    resolveAuthor: async (slug) => (slug === "admin" ? { id: 1, path: "/blog/author/admin" } : null),
    postPageCount: async (p) => (p === "blog/multi" ? 3 : 1),
    pageExists: async (n) => n <= pages,
  };
}

let routingOverride: Awaited<ReturnType<Deps["routing"]>> | null = null;

const run = (path: string, d = deps()) => check(path.split("/").filter(Boolean), d);

describe("route check", () => {
  it("existing post and page pass through", async () => {
    expect(await run("blog/hello")).toEqual({ kind: "next" });
    expect(await run("about/team")).toEqual({ kind: "next" });
  });

  it("unknown path → 404", async () => {
    expect(await run("blog/nope")).toEqual({ kind: "404" });
  });

  it("wrong parent → 308 to the canonical path", async () => {
    // resolve() нашёл страницу по последнему сегменту, а путь другой. / resolve() found the page, but the path differs.
    const d = deps();
    d.resolve = async () => PATHS["about/team"];
    expect(await run("wrong/team", d)).toEqual({ kind: "redirect", to: "/about/team" });
  });

  it("comment-page-N → ?cpage=N", async () => {
    expect(await run("blog/hello/comment-page-2")).toEqual({ kind: "redirect", to: "/blog/hello?cpage=2" });
  });

  it("multi-page post: /2 ok, /1 → post, beyond count → post", async () => {
    expect(await run("blog/multi/2")).toEqual({ kind: "next" });
    expect(await run("blog/multi/1")).toEqual({ kind: "redirect", to: "/blog/multi" });
    expect(await run("blog/multi/9")).toEqual({ kind: "redirect", to: "/blog/multi" });
  });

  it("home pagination: /page/1 → /, existing page passes, too far → 404, junk → 404", async () => {
    expect(await run("page/1")).toEqual({ kind: "redirect", to: "/" });
    expect(await run("page/2")).toEqual({ kind: "next" });
    expect(await run("page/9")).toEqual({ kind: "404" });
    expect(await run("page/02")).toEqual({ kind: "404" });
  });

  it("static front page: /page/N → 404, front page path → /, posts page paginates", async () => {
    const d = deps({ showOnFront: "page", pageOnFront: 30, pageForPosts: 20 });
    expect(await run("page/2", d)).toEqual({ kind: "404" });
    expect(await run("home", d)).toEqual({ kind: "redirect", to: "/" });
    expect(await run("news/page/2", d)).toEqual({ kind: "next" });
    expect(await run("news/page/1", d)).toEqual({ kind: "redirect", to: "/news" });
    expect(await run("about/page/2", d)).toEqual({ kind: "404" });
  });

  it("category archive: rewrite to the internal route, /page/1 → archive, unknown → 404", async () => {
    expect(await run("blog/category/news-cat")).toEqual({ kind: "rewrite", to: "/category/news-cat" });
    expect(await run("blog/category/news-cat/page/2")).toEqual({ kind: "rewrite", to: "/category/news-cat/page/2" });
    expect(await run("blog/category/news-cat/page/1")).toEqual({ kind: "redirect", to: "/blog/category/news-cat" });
    expect(await run("blog/category/missing")).toEqual({ kind: "404" });
  });

  it("author archive", async () => {
    expect(await run("blog/author/admin")).toEqual({ kind: "rewrite", to: "/author/admin" });
    expect(await run("blog/author/admin/page/1")).toEqual({ kind: "redirect", to: "/blog/author/admin" });
    expect(await run("blog/author/ghost")).toEqual({ kind: "404" });
  });

  it("date archive: valid → rewrite, impossible date → 404", async () => {
    expect(await run("blog/2023/01")).toEqual({ kind: "rewrite", to: "/date/2023/01" });
    expect(await run("blog/2023/13")).toEqual({ kind: "404" });
  });
  it("custom Permalinks bases: /topics and /label without the /blog front", async () => {
    routingOverride = { category: "topics", tag: "label", author: "blog/author", date: "blog", product: "item", posts: "blog", types: [], taxonomies: [], blog: true };
    try {
      expect(await run("topics/news-cat")).toEqual({ kind: "rewrite", to: "/category/news-cat" });
      expect(await run("blog/category/news-cat")).toEqual({ kind: "404" });
    } finally {
      routingOverride = null;
    }
  });

  it("no date prefix (structure /%postname%/): /2023/01 is a date archive", async () => {
    routingOverride = { category: "category", tag: "tag", author: "author", date: "", product: "product", posts: "", types: [], taxonomies: [], blog: true };
    try {
      expect(await run("2023/01")).toEqual({ kind: "rewrite", to: "/date/2023/01" });
      // Запись со структурой /%year%/%monthnum%/%postname%/ — не архив. / A post with a dated structure — not an archive.
      PATHS["2026/12/hello"] = { type: "post", id: 3, path: "/2026/12/hello" };
      expect(await run("2026/12/hello")).toEqual({ kind: "next" });
    } finally {
      routingOverride = null;
    }
  });
  it("Disable Blog: posts and blog archives → 301 home, pages still work", async () => {
    routingOverride = { category: "blog/category", tag: "blog/tag", author: "blog/author", date: "blog", product: "product", posts: "blog", types: [], taxonomies: [], blog: false };
    try {
      // Запись, которую WP уже не отдаёт (Disable Blog убрал /wp/v2/posts). / A post WP no longer returns.
      expect(await run("blog/gone-with-the-blog")).toEqual({ kind: "redirect", to: "/" });
      for (const p of ["blog/hello", "blog/multi/2", "blog/category/news-cat", "blog/author/admin", "blog/2023/01", "page/2"]) {
        expect(await run(p), p).toEqual({ kind: "redirect", to: "/" });
      }
      expect(await run("about/team")).toEqual({ kind: "next" });
    } finally {
      routingOverride = null;
    }
  });
  it("custom post types and taxonomies", async () => {
    const { matchCustom } = await import("@/lib/routing/route-check");
    const routing = {
      category: "blog/category", tag: "blog/tag", author: "blog/author", date: "blog", product: "product", posts: "blog", blog: true,
      types: [{ name: "portfolio", label: "Portfolio", singular: "Project", restBase: "portfolio", slug: "work", archive: "work", hierarchical: false }],
      taxonomies: [{ name: "skill", label: "Skills", restBase: "skill", slug: "skill", types: ["portfolio"], hierarchical: true }],
    };
    const m = (p: string) => matchCustom(p.split("/").filter(Boolean), routing);
    expect(m("work")).toEqual({ kind: "archive", type: "portfolio", page: 1 });
    expect(m("work/page/2")).toEqual({ kind: "archive", type: "portfolio", page: 2 });
    expect(m("work/brand-refresh")).toEqual({ kind: "item", type: "portfolio", path: "brand-refresh" });
    expect(m("work/a/b")).toBeNull();
    expect(m("skill/design")).toEqual({ kind: "term", taxonomy: "skill", path: "design", page: 1 });
    expect(m("skill/design/page/3")).toEqual({ kind: "term", taxonomy: "skill", path: "design", page: 3 });
    expect(m("blog/hello")).toBeNull();
  });
});
