import "server-only";

import { CONTENT_CACHE } from "./cache-life";
import { cacheLife, cacheTag } from "next/cache";
import { TAG, formTag } from "@/lib/cache-tags";

import { WP_URL, authHeaders } from "./config";
import { WpRequestError } from "./errors";
import { wpFetch } from "@/lib/wp/http";

/**
 * Gravity Forms в headless: схему формы отдаёт плагин dk-headless (модуль GravityForms),
 * а фронт рисует форму своими компонентами. Отправка — тоже через плагин (GFAPI::submit_form),
 * так что валидация, условная логика, записи (Entries), письма и подтверждения остаются в Gravity Forms.
 *
 * Gravity Forms headless: the form schema comes from the dk-headless plugin (GravityForms module),
 * and the frontend renders the form with its own components. Submission also goes through the plugin (GFAPI::submit_form),
 * so validation, conditional logic, Entries, notifications and confirmations stay in Gravity Forms.
 */

export interface GfConditionalLogic {
  actionType: "show" | "hide";
  logicType: "all" | "any";
  rules: { fieldId: string; operator: string; value: string }[];
}

export interface GfField {
  id: number;
  /** text, textarea, email, phone, select, radio, checkbox, name, address, section, html, consent… */
  type: string;
  label: string;
  /** HTML (как в редакторе GF). / HTML (as in the GF editor). */
  description: string;
  isRequired: boolean;
  placeholder: string;
  defaultValue: string;
  maxLength: number;
  conditionalLogic: GfConditionalLogic | null;
  choices: { text: string; value: string; isSelected: boolean }[] | null;
  /** Составные поля (имя, адрес, e-mail с подтверждением): id вида "1.3". / Compound fields (name, address, e-mail with confirmation): ids like "1.3". */
  inputs: { id: string; label: string; placeholder: string }[] | null;
  emailConfirm?: boolean;
  countries?: string[];
  defaultCountry?: string;
  /** Ширина в колонках из 12 (раскладка из конструктора). Старый плагин не отдаёт — тогда 12. / Width in columns out of 12 (layout from the form editor). Older plugin versions don't send it — then 12. */
  columnSpan?: number;
  dateType?: string;
  dateFormat?: string;
  timeFormat?: string;
  enableOther?: boolean;
  enableSelectAll?: boolean;
  /** Согласие: текст рядом с чекбоксом (HTML). / Consent: the text next to the checkbox (HTML). */
  checkboxLabel?: string;
  /** Разрыв страницы (type "page"): тексты кнопок «Далее» / «Назад». / Page break (type "page"): "Next" / "Previous" button labels. */
  nextButton?: string;
  previousButton?: string;
}

export interface GfForm {
  id: number;
  title: string;
  description: string;
  button: string;
  /** Многошаговая форма: индикатор (percentage | steps | none) и названия шагов. / Multi-page form: progress indicator (percentage | steps | none) and step names. */
  pagination?: { type: string; pages: string[] } | null;
  /** Текст «Назад» на последнем шаге. / "Previous" label on the last page. */
  lastPageButton?: string;
  fields: GfField[];
}

/**
 * Схема формы. Кэш на минуты + тег: правка формы в GF → revalidateTag(`gf-${id}`) из вебхука.
 * 'use cache' кэширует результат функции по её аргументам (как transient с ключом по $id);
 * cacheTag позволяет сбросить его по требованию, как delete_transient().
 *
 * Form schema. Cached for minutes + tagged: editing the form in GF → revalidateTag(`gf-${id}`) from a webhook.
 * 'use cache' caches the function's return value by its arguments (like a transient keyed by $id);
 * cacheTag lets you invalidate it on demand, like delete_transient().
 */
export async function getGravityForm(id: number): Promise<GfForm | null> {
  "use cache: remote";
  cacheTag(TAG.wp, formTag(id));
  cacheLife(CONTENT_CACHE);
  const res = await wpFetch(`${WP_URL}/wp-json/headless/v1/forms/${id}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new WpRequestError(`WP REST ${res.status} ${res.statusText}`, {
      api: "rest",
      endpoint: `/wp-json/headless/v1/forms/${id}`,
      status: res.status,
    });
  }
  return (await res.json()) as GfForm;
}

export interface GfSubmitResult {
  is_valid: boolean;
  validation_messages: Record<string, string>;
  confirmation: {
    type: "message" | "redirect";
    message: string;
    url: string | null;
  };
  /** Какую страницу показать (при ошибке — где первая ошибка). / Which page to show (on error — the page with the first error). */
  page_number?: number;
}

export async function submitGravityForm(
  id: number,
  values: Record<string, string | string[]>,
  visitor: { ip: string; userAgent: string; sourceUrl: string },
  pages: { source: number; target: number } = { source: 1, target: 0 },
): Promise<GfSubmitResult> {
  const res = await wpFetch(`${WP_URL}/wp-json/headless/v1/forms/${id}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({
      values,
      ip: visitor.ip,
      user_agent: visitor.userAgent,
      source_url: visitor.sourceUrl,
      source_page: pages.source,
      target_page: pages.target,
    }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as
    (GfSubmitResult & { message?: string }) | null;
  if (!res.ok || !json) {
    throw new WpRequestError(json?.message ?? `WP REST ${res.status}`, {
      api: "rest",
      endpoint: `/wp-json/headless/v1/forms/${id}/submit`,
      status: res.status,
    });
  }
  // Без 'use cache' и с cache: "no-store": отправку формы кэшировать нельзя (это POST с побочными эффектами).
  // No 'use cache' and cache: "no-store": a form submission must never be cached (it's a POST with side effects).
  return json;
}
