import "server-only";

import { clientIp } from "@/lib/security/client-ip";
import { LIMITS, rateLimit } from "@/lib/security/rate-limit";

/**
 * true — можно продолжать. Ключ: действие + IP посетителя (без IP — общий ключ «unknown»).
 * true — go ahead. Key: action + visitor IP (no IP — the shared "unknown" key).
 */
export async function allowAction(action: keyof typeof LIMITS): Promise<boolean> {
  const [max, windowMs] = LIMITS[action];
  const ip = (await clientIp()) || "unknown";
  const r = rateLimit(`${action}:${ip}`, max, windowMs);
  if (!r.ok) console.warn(`Rate limit: ${action} from ${ip}, retry in ${r.retryAfter}s`);
  return r.ok;
}
