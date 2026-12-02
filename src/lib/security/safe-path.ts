/**
 * Безопасный внутренний путь для редиректа (защита от open redirect).
 * Проверка «начинается с / и не с //» недостаточна: браузер читает `/\evil.com` как `//evil.com`.
 * Поэтому разбираем через URL относительно фиктивного origin и сверяем origin.
 *
 * A safe internal path for redirects (open-redirect protection).
 * "Starts with / but not //" isn't enough: browsers read `/\evil.com` as `//evil.com`.
 * So we parse with URL against a dummy origin and compare origins.
 */
export function safePath(raw: string, fallback = "/"): string {
  if (!raw.startsWith("/")) return fallback;
  try {
    const base = "http://internal.invalid";
    const url = new URL(raw, base);
    if (url.origin !== base) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

/** Флаг secure для cookie: по протоколу SITE_URL, а не по NODE_ENV (prod на http — не редкость в Docker). / Cookie secure flag from SITE_URL's protocol, not NODE_ENV. */
export function secureCookies(): boolean {
  const site = process.env.SITE_URL;
  return site ? site.startsWith("https://") : process.env.NODE_ENV === "production";
}
