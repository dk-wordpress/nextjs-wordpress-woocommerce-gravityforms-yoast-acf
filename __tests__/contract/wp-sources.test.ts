import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Контрактный тест WpSource: REST и GraphQL на одних и тех же данных WP должны давать
 * ОДИНАКОВЫЕ доменные объекты. Это то, на чём держится вся абстракция «компоненты не знают, какой API».
 *
 * Ответы WP записаны в __tests__/fixtures/wp (тест работает без WordPress и сети).
 * Перезаписать с живого сайта: RECORD_FIXTURES=1 node --env-file=.env.local node_modules/.bin/vitest run __tests__/contract
 * (заголовки авторизации в фикстуры не пишутся — только URL/тело запроса и ответ).
 *
 * WpSource contract test: REST and GraphQL on the same WP data must produce
 * the SAME domain objects. The whole "components don't know which API" abstraction rests on this.
 *
 * WP responses are recorded in __tests__/fixtures/wp (the test runs without WordPress or network).
 * Re-record from the live site: RECORD_FIXTURES=1 node --env-file=.env.local node_modules/.bin/vitest run __tests__/contract
 * (auth headers are not written to fixtures — only the request URL/body and the response).
 */
vi.mock("server-only", () => ({}));

const RECORD = process.env.RECORD_FIXTURES === "1";
const DIR = "__tests__/fixtures/wp";
// В режиме воспроизведения WP_URL — адрес сайта, с которого записаны фикстуры: ссылки в ответах указывают на него.
// In replay mode WP_URL is the site the fixtures were recorded from: links in the responses point at it.
const META = `${DIR}/_meta.json`;
if (RECORD) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(META, JSON.stringify({ wpUrl: process.env.WP_URL }));
} else if (existsSync(META)) {
  process.env.WP_URL = (JSON.parse(readFileSync(META, "utf8")) as { wpUrl: string }).wpUrl;
}
process.env.WP_API ??= "rest";
// Для воспроизведения реальные доступы не нужны — запросы не уходят в сеть. / Replay needs no real credentials — nothing hits the network.
process.env.WP_USER ??= "fixture";
process.env.WP_APP_PASSWORD ??= "fixture";

/** Ключ фикстуры: метод + путь + тело (без хоста — фикстуры не зависят от адреса сайта). / Fixture key: method + path + body (no host). */
function keyOf(url: string, init?: RequestInit): string {
  const u = new URL(url);
  const raw = `${init?.method ?? "GET"} ${u.pathname}${u.search} ${typeof init?.body === "string" ? init.body : ""}`;
  return createHash("sha1").update(raw).digest("hex").slice(0, 16);
}

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const file = `${DIR}/${keyOf(url, init)}.json`;
    if (RECORD) {
      const res = await realFetch(input, init);
      const body = await res.text();
      const headers = Object.fromEntries(
        [...res.headers].filter(([k]) => /^(content-type|x-wp-total|x-wp-totalpages|link)$/i.test(k)),
      );
      writeFileSync(file, JSON.stringify({ status: res.status, headers, body }, null, 1));
      return new Response(body, { status: res.status, headers });
    }
    if (!existsSync(file)) throw new Error(`No fixture for ${init?.method ?? "GET"} ${url} — re-record with RECORD_FIXTURES=1`);
    const f = JSON.parse(readFileSync(file, "utf8")) as { status: number; headers: Record<string, string>; body: string };
    return new Response(f.body, { status: f.status, headers: f.headers });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

/** Поля, которые обязаны совпасть. / Fields that must match. */
const postShape = (p: { id: number; slug: string; path: string; title: string; date: string; format: string } | null) =>
  p && { id: p.id, slug: p.slug, path: p.path, title: p.title, date: p.date.slice(0, 19), format: p.format };

describe("WpSource contract: REST ≡ GraphQL", async () => {
  const { restSource } = await import("@/lib/wp/rest");
  const { graphqlSource } = await import("@/lib/wp/graphql");

  it("getPost", async () => {
    const [a, b] = await Promise.all([restSource.getPost("hello-world"), graphqlSource.getPost("hello-world")]);
    expect(a).not.toBeNull();
    expect(postShape(b)).toEqual(postShape(a));
    expect(b?.titleHtml).toBe(a?.titleHtml);
    expect(b?.protected).toBe(a?.protected);
    expect(b?.image?.url ?? null).toBe(a?.image?.url ?? null);
    const seo = (m: typeof a) => m && { ...m.seo, schema: null, modifiedTime: null, ogImage: m.seo.ogImage?.url ?? null };
    expect(seo(b)).toEqual(seo(a));
  });

  it("getPage", async () => {
    const [a, b] = await Promise.all([
      restSource.getPage({ path: "sample-page" }),
      graphqlSource.getPage({ path: "sample-page" }),
    ]);
    expect(a).not.toBeNull();
    expect(b && { id: b.id, path: b.path, title: b.title }).toEqual(a && { id: a.id, path: a.path, title: a.title });
  });

  it("getPosts: same ids, totals and order", async () => {
    const args = { page: 1, perPage: 5, filter: { kind: "all" as const } };
    const [a, b] = await Promise.all([restSource.getPosts(args), graphqlSource.getPosts(args)]);
    expect(b.posts.map((p) => p.id)).toEqual(a.posts.map((p) => p.id));
    expect(b.totalPages).toBe(a.totalPages);
  });

  it("getSiteSettings: formats, timezone, language", async () => {
    const [a, b] = await Promise.all([restSource.getSiteSettings(), graphqlSource.getSiteSettings()]);
    expect(b).toEqual(a);
  });

  // Flexible Content есть только в ACF PRO — в ночном CI (чистый WP) его нет, там CONTRACT_NO_ACF=1.
  // Flexible Content is ACF PRO only — the nightly CI (a clean WP) doesn't have it, so it sets CONTRACT_NO_ACF=1.
  it.skipIf(process.env.CONTRACT_NO_ACF === "1")("ACF Flexible Content sections: same data from both APIs", async () => {
    const [a, b] = await Promise.all([
      restSource.getPage({ path: "flexible-demo" }),
      graphqlSource.getPage({ path: "flexible-demo" }),
    ]);
    expect(a?.sections.map((s) => s.layout)).toEqual(["hero", "text", "media_text", "cards", "faq", "cta"]);
    expect(b?.sections).toEqual(a?.sections);
  });

  it("sticky posts: same ids from both APIs", async () => {
    const args = { page: 1, perPage: 10, filter: { kind: "sticky" as const } };
    const [a, b] = await Promise.all([restSource.getPosts(args), graphqlSource.getPosts(args)]);
    expect(a.posts.length).toBeGreaterThan(0);
    expect(b.posts.map((p) => p.id)).toEqual(a.posts.map((p) => p.id));
  });

  it("theme options: same from both APIs", async () => {
    const [a, b] = await Promise.all([restSource.getThemeOptions(), graphqlSource.getThemeOptions()]);
    expect(b).toEqual(a);
  });

  it("getReadingSettings", async () => {
    const [a, b] = await Promise.all([restSource.getReadingSettings(), graphqlSource.getReadingSettings()]);
    expect(b).toEqual(a);
  });

  it("unknown post → null in both", async () => {
    const [a, b] = await Promise.all([
      restSource.getPost("no-such-post-contract"),
      graphqlSource.getPost("no-such-post-contract"),
    ]);
    expect(a).toBeNull();
    expect(b).toBeNull();
  });
});
