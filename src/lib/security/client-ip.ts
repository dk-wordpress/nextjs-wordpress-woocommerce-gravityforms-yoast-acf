import "server-only";

import { isIP } from "node:net";
import { headers } from "next/headers";

/**
 * Реальный IP посетителя. Левый элемент X-Forwarded-For пишет сам клиент — ему верить нельзя
 * (подделав его, бот обходит лимиты входа и flood-контроль комментариев в WP).
 * Берём заголовок, который ставит именно наша платформа: TRUSTED_IP_HEADER
 * (cf-connecting-ip за Cloudflare, x-real-ip за nginx/Railway, x-vercel-forwarded-for на Vercel).
 * Без настройки — правый (последний) элемент X-Forwarded-For: его добавил ближайший прокси.
 *
 * The visitor's real IP. The leftmost X-Forwarded-For entry is written by the client — don't trust it
 * (by faking it a bot bypasses login limits and WP comment flood control).
 * Use the header our platform sets: TRUSTED_IP_HEADER (cf-connecting-ip behind Cloudflare,
 * x-real-ip behind nginx/Railway, x-vercel-forwarded-for on Vercel).
 * Not configured — the rightmost X-Forwarded-For entry: the nearest proxy added it.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const trusted = process.env.TRUSTED_IP_HEADER?.toLowerCase();
  const raw = trusted
    ? h.get(trusted)?.split(",")[0]
    : h.get("x-forwarded-for")?.split(",").at(-1);
  const ip = raw?.trim() ?? "";
  return isIP(ip) ? ip : "";
}
