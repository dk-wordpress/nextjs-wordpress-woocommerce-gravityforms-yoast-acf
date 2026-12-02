import "server-only";

/**
 * Cloudflare Turnstile — проверка токена на сервере (siteverify).
 * Виджет в форме кладёт токен в скрытое поле `cf-turnstile-response`; без серверной проверки
 * он ничего не защищает — бот просто не отправит виджет. Токен одноразовый и живёт 5 минут.
 * Нет ключей: в разработке защита выключена; в продакшене формы закрыты (fail closed), пока не заданы ключи
 * или явно не выключено TURNSTILE_DISABLED=true — чтобы забытый ключ не открыл формы ботам молча.
 *
 * Cloudflare Turnstile — server-side token check (siteverify).
 * The widget puts the token into the hidden `cf-turnstile-response` field; without the server check
 * it protects nothing — a bot simply skips the widget. Tokens are single-use and live 5 minutes.
 * No keys: off in development; in production the forms are closed (fail closed) until the keys are set
 * or TURNSTILE_DISABLED=true is set explicitly — so a forgotten key doesn't silently open the forms to bots.
 */
import { SITE_URL } from "@/lib/wp/config";
import { clientIp } from "@/lib/security/client-ip";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const TURNSTILE_ERROR = "Please confirm you are human and try again.";

export function turnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

/** Тестовые ключи Cloudflare (1x…/2x…/3x…) отвечают hostname "example.com" — его не сверяем. / Cloudflare test keys answer hostname "example.com" — don't compare it. */
export const isTestSecret = (secret: string) => /^[123]x0{20,}/.test(secret);

/** Без ключей: разработка — пропускаем; прод — только если явно выключено. / Without keys: dev — allow; prod — only if explicitly disabled. */
export function turnstileMissingAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" || env.TURNSTILE_DISABLED === "true";
}

async function verifyBody(secret: string, token: string): Promise<URLSearchParams> {
  const body = new URLSearchParams({ secret, response: token });
  const ip = await clientIp();
  if (ip) body.set("remoteip", ip);
  return body;
}

export async function verifyTurnstile(form: FormData): Promise<boolean> {
  if (!turnstileEnabled()) {
    if (turnstileMissingAllowed()) return true;
    console.warn("Turnstile keys are missing in production — form rejected (set the keys or TURNSTILE_DISABLED=true).");
    return false;
  }
  const secret = process.env.TURNSTILE_SECRET_KEY!;
  const token = String(form.get("cf-turnstile-response") ?? "");
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch(VERIFY_URL, {
      method: "POST",
      // remoteip — Cloudflare сверит IP решавшего с IP отправившего. / remoteip — Cloudflare matches the solver's IP to the sender's.
      body: await verifyBody(secret, token),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    const data = (await res.json()) as { success?: boolean; hostname?: string; "error-codes"?: string[] };
    if (!data.success) {
      console.warn("Turnstile rejected:", data["error-codes"]);
      return false;
    }
    // Токен решён на НАШЕМ сайте, а не на чужом с тем же sitekey. / The token was solved on OUR site, not another one with the same sitekey.
    if (!isTestSecret(secret) && data.hostname !== new URL(SITE_URL).hostname) {
      console.warn("Turnstile hostname mismatch:", data.hostname);
      return false;
    }
    return true;
  } catch (err) {
    // Cloudflare недоступен — fail closed: лучше попросить повторить, чем пропустить бота.
    // Cloudflare unreachable — fail closed: better to ask for a retry than let a bot through.
    console.warn("Turnstile verify failed:", (err as Error).message);
    return false;
  }
}
