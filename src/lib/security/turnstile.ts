import "server-only";

/**
 * Cloudflare Turnstile — проверка токена на сервере (siteverify).
 * Виджет в форме кладёт токен в скрытое поле `cf-turnstile-response`; без серверной проверки
 * он ничего не защищает — бот просто не отправит виджет. Токен одноразовый и живёт 5 минут.
 * Нет TURNSTILE_SECRET_KEY — защита выключена (удобно для разработки без ключей).
 *
 * Cloudflare Turnstile — server-side token check (siteverify).
 * The widget puts the token into the hidden `cf-turnstile-response` field; without the server check
 * it protects nothing — a bot simply skips the widget. Tokens are single-use and live 5 minutes.
 * No TURNSTILE_SECRET_KEY — protection is off (handy for development without keys).
 */
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const TURNSTILE_ERROR = "Please confirm you are human and try again.";

export function turnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

export async function verifyTurnstile(form: FormData): Promise<boolean> {
  if (!turnstileEnabled()) return true;
  const token = String(form.get("cf-turnstile-response") ?? "");
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch(VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) console.warn("Turnstile rejected:", data["error-codes"]);
    return data.success === true;
  } catch (err) {
    // Cloudflare недоступен — fail closed: лучше попросить повторить, чем пропустить бота.
    // Cloudflare unreachable — fail closed: better to ask for a retry than let a bot through.
    console.warn("Turnstile verify failed:", (err as Error).message);
    return false;
  }
}
