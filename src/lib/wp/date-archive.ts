import { formatWpDate } from "./wp-date";

/**
 * Архивы по датам — как в WP: /blog/2023, /blog/2023/01, /blog/2023/01/13 (+ /page/N).
 * На них ведут блоки «Архивы» и «Календарь» и виджеты WP. Чистые функции — без запросов, есть тесты.
 * Аналог в WP: rewrite-правила date_archive + is_year() / is_month() / is_day().
 *
 * Date archives — like in WP: /blog/2023, /blog/2023/01, /blog/2023/01/13 (+ /page/N).
 * The "Archives" and "Calendar" blocks and WP widgets link to them. Pure functions — no requests, covered by tests.
 * WP analogy: the date_archive rewrite rules + is_year() / is_month() / is_day().
 */

export interface DateArchive {
  year: number;
  /** 1–12 */
  month?: number;
  /** 1–31 */
  day?: number;
}

const YEAR = /^\d{4}$/;
const TWO = /^\d{2}$/;
const PAGE_N = /^[1-9]\d*$/;

/**
 * Сегменты после префикса ("2023","01","page","2") → дата + номер страницы.
 * null — это не архив по дате (или невозможная дата: 2023/13, 2023/02/30).
 *
 * Segments after the prefix ("2023","01","page","2") → date + page number.
 * null — not a date archive (or an impossible date: 2023/13, 2023/02/30).
 */
export function parseDateArchive(segments: string[]): { date: DateArchive; page: number } | null {
  let rest = segments;
  let page = 1;
  if (rest.length >= 3 && rest.at(-2) === "page" && PAGE_N.test(rest.at(-1)!)) {
    page = Number(rest.at(-1));
    rest = rest.slice(0, -2);
  }
  const [y, m, d, ...extra] = rest;
  if (!y || !YEAR.test(y) || extra.length) return null;
  const date: DateArchive = { year: Number(y) };
  if (m !== undefined) {
    if (!TWO.test(m) || Number(m) < 1 || Number(m) > 12) return null;
    date.month = Number(m);
  }
  if (d !== undefined) {
    // День проверяем по календарю: Date.UTC(2023, 1, 30) «перескочит» в март.
    // Check the day against the calendar: Date.UTC(2023, 1, 30) would "roll over" into March.
    const day = Number(d);
    const probe = new Date(Date.UTC(date.year, date.month! - 1, day));
    if (!TWO.test(d) || probe.getUTCMonth() !== date.month! - 1) return null;
    date.day = day;
  }
  return { date, page };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Путь архива на фронте: base "blog" → "/blog/2023/01", страница 2 → "/blog/2023/01/page/2". / Archive path on the frontend. */
export function dateArchivePath(base: string, d: DateArchive, page = 1): string {
  const parts = [base, String(d.year), d.month && pad(d.month), d.day && pad(d.day)].filter(Boolean);
  return `/${parts.join("/")}${page > 1 ? `/page/${page}` : ""}`;
}

/**
 * Заголовок архива — как get_the_archive_title(): "Year: 2023", "Month: January 2023", "Day: January 13, 2023".
 * WP берёт тут не «Формат даты» из настроек, а свои форматы архивов ("Y", "F Y", "F j, Y"), переведённые на язык сайта —
 * поэтому язык (locale) берём из «Настройки → Общие», а форматы — как в ядре.
 *
 * Archive title — like get_the_archive_title(). WP uses its own archive formats ("Y", "F Y", "F j, Y") here,
 * not the Date Format setting, translated into the site language — so the locale comes from Settings → General.
 */
export function dateArchiveTitle(d: DateArchive, locale = "en-US"): string {
  const date = new Date(Date.UTC(d.year, (d.month ?? 1) - 1, d.day ?? 1));
  const fmt = (format: string) => formatWpDate(date, format, { timeZone: "UTC", locale });
  if (d.day) return `Day: ${fmt("F j, Y")}`;
  if (d.month) return `Month: ${fmt("F Y")}`;
  return `Year: ${d.year}`;
}

/**
 * Диапазон для REST (?after=…&before=…, время сайта, границы не включаются):
 * после последней секунды предыдущего периода и до начала следующего.
 *
 * The range for REST (?after=…&before=…, site time, bounds are exclusive):
 * after the last second of the previous period and before the start of the next one.
 */
export function dateArchiveRange(d: DateArchive): { after: string; before: string } {
  const start = Date.UTC(d.year, (d.month ?? 1) - 1, d.day ?? 1);
  const end = d.day
    ? Date.UTC(d.year, d.month! - 1, d.day + 1)
    : d.month
      ? Date.UTC(d.year, d.month, 1)
      : Date.UTC(d.year + 1, 0, 1);
  // toISOString() → "2023-01-01T00:00:00.000Z"; REST ждёт местное время сайта без «Z».
  // toISOString() → "2023-01-01T00:00:00.000Z"; REST expects the site's local time without "Z".
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19);
  return { after: iso(start - 1000), before: iso(end) };
}
