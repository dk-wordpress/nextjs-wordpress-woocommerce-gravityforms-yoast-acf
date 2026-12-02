import { z } from "zod";

/**
 * Проверка переменных окружения при старте (zod). Ошибка в .env — сборка/запуск падает сразу
 * с понятным списком, а не странным поведением на живом сайте.
 * Вызывается из next.config.ts. Аналог в WP — проверка констант wp-config.php в начале плагина.
 *
 * Environment variable check at startup (zod). A mistake in .env fails the build/start right away
 * with a clear list, instead of odd behaviour on the live site.
 * Called from next.config.ts. The WP equivalent is checking wp-config.php constants at plugin start.
 */
const optional = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v.trim() : undefined));

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    WP_URL: z.url({ protocol: /^https?$/, error: "WP_URL must be an http(s) URL of the WordPress site" }),
    WP_USER: optional,
    WP_APP_PASSWORD: optional,
    WP_API: z.enum(["rest", "graphql"]).default("rest"),
    SITE_URL: optional.pipe(z.url({ protocol: /^https?$/ }).optional()),
    REVALIDATE_SECRET: optional.pipe(z.string().min(16, "REVALIDATE_SECRET: at least 16 characters").optional()),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: optional,
    TURNSTILE_SECRET_KEY: optional,
    PAYMENT_REDIRECT_HOSTS: optional,
    TURNSTILE_DISABLED: optional,
    STAFF_TOKEN_SECRET: optional,
    TRUSTED_IP_HEADER: optional.pipe(z.string().regex(/^[a-z0-9-]+$/i, "TRUSTED_IP_HEADER: a header name").optional()),
  })
  // Пары: либо обе переменные, либо ни одной. / Pairs: both variables or neither.
  .refine((e) => !e.WP_USER === !e.WP_APP_PASSWORD, {
    message: "Set both WP_USER and WP_APP_PASSWORD (or neither)",
    path: ["WP_APP_PASSWORD"],
  })
  .refine((e) => !e.NEXT_PUBLIC_TURNSTILE_SITE_KEY === !e.TURNSTILE_SECRET_KEY, {
    message: "Set both Turnstile keys (or neither)",
    path: ["TURNSTILE_SECRET_KEY"],
  })
  // В проде нужен адрес сайта (canonical, OG, карты, cookie secure) — кроме локальной сборки против локального WP.
  // Production needs the site URL (canonical, OG, sitemaps, cookie secure) — except a local build against a local WP.
  .refine(
    (e) => e.NODE_ENV !== "production" || !!e.SITE_URL || /\.(local|test)$|^localhost$/.test(new URL(e.WP_URL).hostname),
    { message: "SITE_URL is required in production", path: ["SITE_URL"] },
  );

export type Env = z.infer<typeof schema>;

export function validateEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  • ${i.path.join(".") || "env"}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${lines.join("\n")}\nSee .env.example.`);
  }
  return result.data;
}
