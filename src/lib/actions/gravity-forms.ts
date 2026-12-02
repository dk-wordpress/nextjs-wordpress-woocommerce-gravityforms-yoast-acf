"use server";

import { headers } from "next/headers";

import { submitGravityForm } from "@/lib/wp/gravity-forms";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/lib/security/turnstile";
import { clientIp } from "@/lib/security/client-ip";
import { allowAction } from "@/lib/security/limit-action";
import { RATE_LIMIT_ERROR } from "@/lib/security/rate-limit";
import { redirect } from "next/navigation";
import { WP_URL } from "@/lib/wp/config";
import { confirmationTarget } from "@/lib/wp/utils";

/**
 * Server Action отправки Gravity Forms. Поля формы называются как в GF (input_1_3, input_2_2…),
 * поэтому FormData почти без изменений уходит в GFAPI::submit_form.
 *
 * The Gravity Forms submit Server Action. Form fields are named as in GF (input_1_3, input_2_2…),
 * so FormData goes to GFAPI::submit_form almost unchanged.
 */
export type GfFormState =
  | { status: "idle" }
  /** Шаг прошёл проверку GF — показать страницу page. / The step passed GF validation — show page `page`. */
  | { status: "page"; page: number; values: Record<string, string | string[]> }
  | {
      status: "invalid";
      errors: Record<string, string>;
      values: Record<string, string | string[]>;
      /** Страница с ошибками (у многошаговой формы). / The page with errors (for a multi-page form). */
      page?: number;
    }
  | {
      status: "error";
      message: string;
      values: Record<string, string | string[]>;
    }
  | { status: "done"; message: string };

export async function submitGravityFormAction(
  formId: number,
  _prev: GfFormState,
  form: FormData,
): Promise<GfFormState> {
  // formId из .bind() — от клиента, проверяем в рантайме (он идёт в путь запроса).
  // formId from .bind() comes from the client — check at runtime (it goes into the request path).
  if (!Number.isInteger(formId) || formId <= 0)
    return { status: "error", message: "Unknown form.", values: {} };
  // Ловушка для ботов: настоящие люди это скрытое поле не заполняют.
  // A bot trap: real people don't fill in this hidden field.
  if (String(form.get("gf_website") ?? ""))
    return { status: "done", message: "Thank you!" };

  const values: Record<string, string | string[]> = {};
  for (const [name, value] of form.entries()) {
    if (!name.startsWith("input_") || typeof value !== "string") continue;
    // Чекбоксы GF: input_5_1, input_5_2… — каждый отдельным ключом, как в обычной форме.
    // GF checkboxes: input_5_1, input_5_2… — each as its own key, as in a regular form.
    const prev = values[name];
    values[name] =
      prev === undefined ? value : ([] as string[]).concat(prev, value);
  }

  // Многошаговая форма: какая страница отправлена и куда идём (0 — финальная отправка).
  // Multi-page form: which page was submitted and where we go next (0 — final submission).
  const source = Math.max(1, Number(form.get("gf_source_page")) || 1);
  const target = Math.max(0, Number(form.get("gf_target_page")) || 0);
  // Капчу проверяем только на финальной отправке: переход между шагами ничего не создаёт.
  // The captcha is checked only on the final submit: moving between steps creates nothing.
  if (target === 0 && !(await allowAction("form")))
    return { status: "error", message: RATE_LIMIT_ERROR, values };
  if (target === 0 && !(await verifyTurnstile(form)))
    return { status: "error", message: TURNSTILE_ERROR, values };

  const h = await headers();
  let redirectTo: string | null = null;
  try {
    const result = await submitGravityForm(
      formId,
      values,
      {
        ip: await clientIp(),
        userAgent: h.get("user-agent") ?? "",
        // Страница фронта, с которой отправили форму, — «Embed URL» записи в GF.
        // The frontend page the form was submitted from — the entry's "Embed URL" in GF.
        sourceUrl: h.get("referer") ?? "",
      },
      { source, target },
    );
    if (!result.is_valid) {
      return {
        status: "invalid",
        errors: result.validation_messages,
        values,
        page: result.page_number || source,
      };
    }
    // «Далее»: GF проверил шаг и запись не создал — показываем следующую страницу.
    // "Next": GF validated the step and created no entry — show the next page.
    if (target > 0) return { status: "page", page: target, values };
    if (result.confirmation.type === "redirect" && result.confirmation.url) {
      redirectTo = confirmationTarget(result.confirmation.url, WP_URL);
    }
    if (!redirectTo) {
      return {
        status: "done",
        message: result.confirmation.message || "Thanks for contacting us! We will get in touch with you shortly.",
      };
    }
  } catch (err) {
    console.warn("[gravity-forms]", (err as Error).message);
    return {
      status: "error",
      message: "Could not submit the form. Please try again.",
      values,
    };
  }
  // Подтверждение-редирект (Confirmations → Redirect / Page) — прямо из Server Action, как в checkout.
  // redirect() бросает исключение NEXT_REDIRECT, поэтому он ВНЕ try/catch — иначе catch его бы проглотил.
  // Redirect confirmation (Confirmations → Redirect / Page) — straight from the Server Action, like checkout.
  // redirect() throws NEXT_REDIRECT, so it's OUTSIDE the try/catch — otherwise catch would swallow it.
  redirect(redirectTo);
}

