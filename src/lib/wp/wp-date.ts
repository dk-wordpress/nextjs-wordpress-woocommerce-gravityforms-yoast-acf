/**
 * Дата по PHP-формату WordPress («Настройки → Общие → Формат даты/времени»): "F j, Y", "d.m.Y", "g:i a"…
 * Аналог date_i18n()/wp_date(): учитывает часовой пояс сайта (именованный "Europe/Kyiv" или смещение "+02:00")
 * и язык сайта (названия месяцев/дней — через Intl на нужном языке). Чистая функция — покрыта тестами.
 *
 * A date in WordPress's PHP format ("Settings → General → Date/Time Format"): "F j, Y", "d.m.Y", "g:i a"…
 * The equivalent of date_i18n()/wp_date(): respects the site timezone (named "Europe/Kyiv" or an offset "+02:00")
 * and the site language (month/day names via Intl in that language). A pure function — covered by tests.
 */
/** Значения WP по умолчанию. / WP defaults. */
export const DEFAULT_DATE_FORMAT = "F j, Y";
export const DEFAULT_TIME_FORMAT = "g:i a";

export interface WpDateOptions {
  /** IANA "Europe/Kyiv" или смещение "+02:00" / "-05:30" (WP без города). / IANA name or a UTC offset. */
  timeZone: string;
  /** BCP 47: "en-US", "uk-UA". */
  locale: string;
}

type Wall = { y: number; m: number; d: number; H: number; i: number; s: number; dow: number; offsetMin: number };

const OFFSET = /^([+-])(\d{2}):?(\d{2})$/;

/** «Часы на стене» в часовом поясе сайта. / The "wall clock" in the site timezone. */
function wall(date: Date, timeZone: string): Wall {
  const off = timeZone.match(OFFSET);
  if (off || timeZone === "UTC" || !timeZone) {
    const offsetMin = off ? (off[1] === "-" ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3])) : 0;
    const t = new Date(date.getTime() + offsetMin * 60_000);
    return {
      y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
      H: t.getUTCHours(), i: t.getUTCMinutes(), s: t.getUTCSeconds(), dow: t.getUTCDay(), offsetMin,
    };
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric", weekday: "short",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const w = { y: +parts.year, m: +parts.month, d: +parts.day, H: +parts.hour % 24, i: +parts.minute, s: +parts.second };
  const asUtc = Date.UTC(w.y, w.m - 1, w.d, w.H, w.i, w.s);
  const dow = new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
  return { ...w, dow, offsetMin: Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000) };
}

const pad = (n: number, len = 2) => String(Math.abs(n)).padStart(len, "0");

function name(locale: string, opts: Intl.DateTimeFormatOptions, utc: Date): string {
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(utc);
}

function ordinal(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
}

/** ISO без пояса: "2026-12-01T13:05:46". / An ISO string without a timezone. */
const NAIVE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Строка → момент времени. WP отдаёт date записей/комментариев во ВРЕМЕНИ САЙТА без пояса (post_date),
 * а date_gmt — в UTC. Строку без пояса считаем временем сайта: находим смещение пояса в этот момент.
 * A string → an instant. WP returns post/comment `date` in SITE time without a zone (post_date), `date_gmt` in UTC.
 * A string without a zone is treated as site time: we find the zone's offset at that moment.
 */
function toInstant(input: Date | string, timeZone: string): Date {
  if (typeof input !== "string") return input;
  const m = input.match(NAIVE);
  if (!m) return new Date(input);
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  const offsetMin = wall(new Date(guess), timeZone).offsetMin;
  return new Date(guess - offsetMin * 60_000);
}

export function formatWpDate(input: Date | string, format: string, opts: WpDateOptions): string {
  const date = toInstant(input, opts.timeZone);
  if (Number.isNaN(date.getTime())) return "";
  const w = wall(date, opts.timeZone);
  const day = new Date(Date.UTC(w.y, w.m - 1, w.d));
  const offH = Math.trunc(w.offsetMin / 60);
  const offM = Math.abs(w.offsetMin % 60);
  const sign = w.offsetMin < 0 ? "-" : "+";
  const h12 = w.H % 12 || 12;

  let out = "";
  for (let k = 0; k < format.length; k++) {
    const c = format[k];
    switch (c) {
      case "\\": out += format[++k] ?? ""; break; // экранированный символ / an escaped character
      case "d": out += pad(w.d); break;
      case "j": out += w.d; break;
      case "S": out += ordinal(w.d); break;
      case "D": out += name(opts.locale, { weekday: "short" }, day); break;
      case "l": out += name(opts.locale, { weekday: "long" }, day); break;
      case "N": out += w.dow || 7; break;
      case "w": out += w.dow; break;
      case "F": out += name(opts.locale, { month: "long" }, day); break;
      case "M": out += name(opts.locale, { month: "short" }, day); break;
      case "m": out += pad(w.m); break;
      case "n": out += w.m; break;
      case "t": out += new Date(Date.UTC(w.y, w.m, 0)).getUTCDate(); break;
      case "Y": out += w.y; break;
      case "y": out += pad(w.y % 100); break;
      case "a": out += w.H < 12 ? "am" : "pm"; break;
      case "A": out += w.H < 12 ? "AM" : "PM"; break;
      case "g": out += h12; break;
      case "G": out += w.H; break;
      case "h": out += pad(h12); break;
      case "H": out += pad(w.H); break;
      case "i": out += pad(w.i); break;
      case "s": out += pad(w.s); break;
      case "O": out += `${sign}${pad(offH)}${pad(offM)}`; break;
      case "P": out += `${sign}${pad(offH)}:${pad(offM)}`; break;
      case "T": out += OFFSET.test(opts.timeZone) || !opts.timeZone ? `UTC${sign}${pad(offH)}:${pad(offM)}` : opts.timeZone; break;
      case "e": out += opts.timeZone || "UTC"; break;
      case "U": out += Math.floor(date.getTime() / 1000); break;
      case "c": out += formatWpDate(date, "Y-m-d\\TH:i:sP", opts); break;
      case "r": out += formatWpDate(date, "D, d M Y H:i:s O", { ...opts, locale: "en-US" }); break;
      default: out += c;
    }
  }
  return out;
}

/** "en_US" (get_locale) → "en-US" (BCP 47 для Intl и <html lang>). / "en_US" → "en-US" for Intl and <html lang>. */
export function wpLocaleToBcp47(locale: string | null | undefined): string {
  const tag = (locale || "en_US").replace("_", "-");
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? "en-US";
  } catch {
    return "en-US";
  }
}

/** timezone_string или смещение gmt_offset (часы, бывает 5.5) → "Europe/Kyiv" / "+05:30". */
export function wpTimeZone(timezoneString: string | null | undefined, gmtOffset: number | string | null | undefined): string {
  if (timezoneString) return timezoneString;
  const hours = Number(gmtOffset) || 0;
  const total = Math.round(hours * 60);
  const sign = total < 0 ? "-" : "+";
  return `${sign}${pad(Math.floor(Math.abs(total) / 60))}:${pad(Math.abs(total) % 60)}`;
}
