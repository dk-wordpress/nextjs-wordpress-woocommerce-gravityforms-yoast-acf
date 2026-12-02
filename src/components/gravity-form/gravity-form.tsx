"use client";

import { CircleCheckIcon, LoaderCircleIcon } from "lucide-react";
import {
  useActionState,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  submitGravityFormAction,
  type GfFormState,
} from "@/lib/actions/gravity-forms";
import { cn } from "@/lib/utils";

import {
  fieldSpan,
  initialValues,
  inputName,
  splitPages,
  visibleFields,
  type Values,
} from "./logic";
import type {
  GfField,
  GfForm,
} from "@/lib/wp/gravity-forms";
import { TurnstileField } from "@/components/security/turnstile-field";

/**
 * Форма Gravity Forms, нарисованная нашими компонентами (shadcn), — вместо HTML+JS самого GF.
 * Имена полей как у GF (input_1, input_1_3, input_2_2), поэтому отправка уходит в GFAPI без переделок.
 * Условная логика считается здесь же, на лету (как gform_conditional_logic.js),
 * а окончательно её повторяет GF на сервере при проверке.
 *
 * A Gravity Forms form rendered with our own components (shadcn) instead of GF's own HTML+JS.
 * Field names match GF (input_1, input_1_3, input_2_2), so the submission goes to GFAPI unchanged.
 * Conditional logic is evaluated here on the fly (like gform_conditional_logic.js),
 * and GF repeats it authoritatively on the server during validation.
 */

// Полные имена классов (а не `sm:col-span-${n}`): Tailwind находит классы в исходниках как текст.
// Full class names (not `sm:col-span-${n}`): Tailwind finds classes in the sources as plain text.
const COLUMN_SPAN: Record<number, string> = {
  1: "sm:col-span-1",
  2: "sm:col-span-2",
  3: "sm:col-span-3",
  4: "sm:col-span-4",
  5: "sm:col-span-5",
  6: "sm:col-span-6",
  7: "sm:col-span-7",
  8: "sm:col-span-8",
  9: "sm:col-span-9",
  10: "sm:col-span-10",
  11: "sm:col-span-11",
  12: "sm:col-span-12",
};

export function GravityForm({
  form,
  showTitle,
  showDescription,
}: {
  form: GfForm;
  showTitle: boolean;
  showDescription: boolean;
}) {
  const [state, action, pending] = useActionState<GfFormState, FormData>(
    submitGravityFormAction.bind(null, form.id),
    { status: "idle" },
  );
  // Значения нужны для условной логики — следим за всеми полями через onChange формы.
  // Values are needed for conditional logic — we track all fields via the form's onChange.
  const [values, setValues] = useState<Values>(() => initialValues(form));
  // startTransition: action из useActionState, вызванный вручную (не через <form action>),
  // нужно оборачивать в transition — иначе React не выставит pending и предупредит в консоли.
  // startTransition: an action from useActionState called manually (not via <form action>)
  // must be wrapped in a transition — otherwise React won't set pending and warns in the console.
  const [, startTransition] = useTransition();

  // ── Шаги (поля type "page" делят форму на страницы, как в GF) ──
  // ── Pages (type "page" fields split the form into pages, like GF) ──
  const pages = splitPages(form.fields);
  const pageCount = pages.length;
  // Текущая страница: из ответа сервера (GF проверил шаг / нашёл ошибку) или «Назад» на клиенте.
  // «Назад» запоминаем вместе с состоянием, к которому он относится, — без useEffect.
  // Current page: from the server response (GF validated the step / found an error) or "Previous" on the client.
  // "Previous" is stored together with the state it belongs to — no useEffect needed.
  const [back, setBack] = useState<{ page: number; for: GfFormState } | null>(
    null,
  );
  const serverPage =
    state.status === "page" || state.status === "invalid"
      ? (state.page ?? 1)
      : 1;
  const page =
    back && back.for === state ? back.page : Math.min(serverPage, pageCount);

  if (state.status === "done") {
    return (
      <div
        role="status"
        className="flex gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5"
      >
        <CircleCheckIcon
          className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden
        />
        {/* Текст подтверждения из GF (Confirmations) — HTML, который отдал WP. */}
        {/* Confirmation text from GF (Confirmations) — HTML returned by WP. */}
        <div
          className="text-sm [&_a]:underline"
          dangerouslySetInnerHTML={{ __html: state.message }}
        />
      </div>
    );
  }

  const errors = state.status === "invalid" ? state.errors : {};
  const valueOf = (name: string) => {
    const v = values[name];
    return Array.isArray(v) ? v[0] : v;
  };
  const visible = new Set(visibleFields(form.fields, values).map((f) => f.id));

  /**
   * Отправка вручную (а не через action формы): так React не сбрасывает форму после ответа
   * и введённое на всех шагах остаётся на месте. Проверяем браузером только поля текущего шага —
   * остальные шаги спрятаны, их required не должны мешать.
   *
   * Manual submit (instead of the form's action): this way React doesn't reset the form after the response
   * and input on every page stays in place. The browser validates only the current page's fields —
   * the other pages are hidden, and their required attributes must not get in the way.
   */
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const current = formEl.querySelector<HTMLElement>(
      `[data-gf-page="${page}"]`,
    );
    const invalid = [
      ...(current?.querySelectorAll<HTMLInputElement>(
        "input, select, textarea",
      ) ?? []),
    ].find((el) => el.willValidate && !el.checkValidity());
    if (invalid) {
      invalid.reportValidity();
      return;
    }
    const data = new FormData(formEl, submitter);
    data.set("gf_source_page", String(page));
    startTransition(() => action(data));
  };

  const pageField = (n: number) => pages[n - 1]?.breaker; // поле "page", которое ОТКРЫВАЕТ шаг n+1 / the "page" field that OPENS step n+1
  const nextText = pageField(page)?.nextButton || "Next";
  const prevText =
    (page === pageCount
      ? form.lastPageButton
      : pages[page - 2]?.breaker?.previousButton) || "Previous";

  return (
    <form
      action={action}
      onSubmit={submit}
      noValidate
      onChange={(e) => {
        const next: Values = {};
        for (const [k, v] of new FormData(e.currentTarget).entries()) {
          if (typeof v !== "string") continue;
          const prev = next[k];
          next[k] = prev === undefined ? v : ([] as string[]).concat(prev, v);
        }
        setValues(next);
      }}
      className="grid gap-5"
    >
      {showTitle && <h2 className="text-2xl font-semibold">{form.title}</h2>}
      {showDescription && form.description && (
        <div
          className="text-muted-foreground"
          dangerouslySetInnerHTML={{ __html: form.description }}
        />
      )}

      {pageCount > 1 && (
        <Progress form={form} page={page} pageCount={pageCount} />
      )}

      {/* Honeypot: скрыт от людей, боты заполняют. */}
      {/* Honeypot: hidden from people, bots fill it in. */}
      <input
        type="text"
        name="gf_website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="hidden"
      />

      {Object.keys(errors).length > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          There was a problem with your submission. Please review the fields below.
        </p>
      )}
      {state.status === "error" && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {state.message}
        </p>
      )}

      {/* Все шаги в DOM (спрятанные — hidden): так FormData содержит значения всех страниц,
          как скрытые страницы в обычной форме GF. Сетка 12 колонок — раскладка из конструктора. */}
      {/* All pages are in the DOM (inactive ones are hidden): so FormData has values from every page,
          like hidden pages in a regular GF form. The 12-column grid is the layout from the form editor. */}
      {pages.map((p, i) => (
        <div
          key={i}
          data-gf-page={i + 1}
          hidden={i + 1 !== page}
          className="grid gap-5 sm:grid-cols-12"
        >
          {p.fields
            .filter((f) => visible.has(f.id))
            .map((field) => (
              <div key={field.id} className={COLUMN_SPAN[fieldSpan(field)]}>
                <FieldRenderer
                  field={field}
                  error={errors[String(field.id)]}
                  valueOf={valueOf}
                />
              </div>
            ))}
        </div>
      ))}

      {/* Капча — только на последнем шаге (проверяется при финальной отправке). / Captcha only on the last page (checked on the final submit). */}
      {page === pageCount && <TurnstileField resetKey={state} />}
      <div className="flex flex-wrap gap-3">
        {page > 1 && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => setBack({ page: page - 1, for: state })}
          >
            {prevText}
          </Button>
        )}
        {page < pageCount ? (
          // «Далее»: GF проверит этот шаг (target_page = следующий) и запись не создаст.
          // "Next": GF validates this page (target_page = next) and does not create an entry.
          <Button
            type="submit"
            name="gf_target_page"
            value={String(page + 1)}
            variant="cta"
            size="lg"
            disabled={pending}
          >
            {pending && <LoaderCircleIcon className="animate-spin" />}
            {nextText}
          </Button>
        ) : (
          <Button
            type="submit"
            name="gf_target_page"
            value="0"
            variant="cta"
            size="lg"
            disabled={pending}
          >
            {pending && <LoaderCircleIcon className="animate-spin" />}
            {form.button}
          </Button>
        )}
      </div>
    </form>
  );
}

/**
 * Индикатор шагов (Pagination в настройках формы): «Шаг 2 из 3» + полоса или список шагов.
 *
 * Page indicator (Pagination in form settings): "Step 2 of 3" + a progress bar or a list of steps.
 */
function Progress({
  form,
  page,
  pageCount,
}: {
  form: GfForm;
  page: number;
  pageCount: number;
}) {
  const type = form.pagination?.type ?? "percentage";
  if (type === "none") return null;
  const titles = form.pagination?.pages ?? [];
  const title = titles[page - 1];
  if (type === "steps") {
    return (
      <ol className="flex flex-wrap gap-2 text-sm" aria-label="Form steps">
        {Array.from({ length: pageCount }, (_, i) => (
          <li
            key={i}
            aria-current={i + 1 === page ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1",
              i + 1 === page
                ? "border-primary bg-primary/10 font-semibold"
                : i + 1 < page
                  ? "text-muted-foreground"
                  : "opacity-60",
            )}
          >
            <span className="tabular-nums">{i + 1}</span>
            {titles[i]}
          </li>
        ))}
      </ol>
    );
  }
  const percent = Math.round(((page - 1) / pageCount) * 100);
  return (
    <div className="grid gap-2">
      <p className="text-sm">
        Step {page} of {pageCount}
        {title && <span className="font-semibold"> — {title}</span>}
      </p>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full bg-primary transition-[width] duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

const selectClass =
  "h-9 w-full rounded-md border bg-transparent px-3 text-sm dark:bg-input/30 aria-invalid:border-destructive";

function FieldRenderer({
  field: f,
  error,
  valueOf,
}: {
  field: GfField;
  error?: string;
  valueOf: (name: string) => string | undefined;
}) {
  const id = useId();
  const name = inputName(f.id);
  const invalid = Boolean(error);
  const required = f.isRequired;

  // Секция — заголовок группы полей (gsection).
  // A section is a field group heading (gsection).
  if (f.type === "section") {
    return (
      <div className="mt-2 grid gap-1 border-b pb-2">
        <h3 className="text-lg font-semibold">{f.label}</h3>
        {f.description && (
          <div
            className="text-sm text-muted-foreground"
            dangerouslySetInnerHTML={{ __html: f.description }}
          />
        )}
      </div>
    );
  }
  if (f.type === "html") {
    return (
      <div
        className="text-sm"
        dangerouslySetInnerHTML={{ __html: f.description }}
      />
    );
  }
  if (f.type === "hidden") {
    return (
      <input
        type="hidden"
        name={name}
        defaultValue={valueOf(name) ?? f.defaultValue}
      />
    );
  }

  let control: ReactNode;
  switch (f.type) {
    case "textarea":
      control = (
        <Textarea
          id={id}
          name={name}
          required={required}
          aria-invalid={invalid}
          rows={5}
          maxLength={f.maxLength || undefined}
          placeholder={f.placeholder}
          defaultValue={valueOf(name)}
        />
      );
      break;
    case "select":
      control = (
        <select
          id={id}
          name={name}
          required={required}
          aria-invalid={invalid}
          defaultValue={valueOf(name)}
          className={selectClass}
        >
          {f.placeholder && <option value="">{f.placeholder}</option>}
          {f.choices?.map((c) => (
            <option key={c.value} value={c.value}>
              {c.text}
            </option>
          ))}
        </select>
      );
      break;
    case "multiselect":
      // Несколько значений с одним именем — action соберёт их в массив (как input_7[] в GF).
      // Several values with one name — the action collects them into an array (like input_7[] in GF).
      control = (
        <select
          id={id}
          name={name}
          multiple
          required={required}
          aria-invalid={invalid}
          defaultValue={f.choices
            ?.filter((c) => c.isSelected)
            .map((c) => c.value)}
          className={cn(selectClass, "h-auto min-h-24 py-1")}
        >
          {f.choices?.map((c) => (
            <option key={c.value} value={c.value}>
              {c.text}
            </option>
          ))}
        </select>
      );
      break;
    case "radio":
      control = (
        <RadioControl
          field={f}
          labelId={`${id}-label`}
          defaultValue={valueOf(name)}
        />
      );
      break;
    case "checkbox":
      control = <CheckboxControl field={f} />;
      break;
    case "time":
      control = <TimeControl field={f} id={id} invalid={invalid} />;
      break;
    case "date":
      control = <DateControl field={f} id={id} invalid={invalid} />;
      break;
    case "consent":
      control = (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name={`${name}_1`}
            value="1"
            required={required}
            className="mt-0.5 accent-primary"
          />
          <span
            dangerouslySetInnerHTML={{ __html: f.checkboxLabel || f.description || f.label }}
          />
        </label>
      );
      break;
    case "name":
    case "address":
      control = (
        <div className="grid gap-3 sm:grid-cols-2">
          {f.inputs?.map((input) => {
            const n = inputName(input.id);
            const isCountry = f.type === "address" && input.id.endsWith(".6");
            const wide =
              f.type === "address" &&
              (input.id.endsWith(".1") || input.id.endsWith(".2"));
            return (
              <div
                key={input.id}
                className={cn("grid gap-1", wide && "sm:col-span-2")}
              >
                {isCountry ? (
                  <select
                    id={`${id}-${input.id}`}
                    name={n}
                    defaultValue={valueOf(n) ?? ""}
                    aria-invalid={invalid}
                    className={selectClass}
                  >
                    <option value="" />
                    {f.countries?.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={`${id}-${input.id}`}
                    name={n}
                    // Обязательность составного поля GF проверяет сам (например, нужны имя и фамилия).
                    // GF validates required-ness of a composite field itself (e.g. first and last name needed).
                    aria-invalid={invalid}
                    placeholder={input.placeholder}
                    defaultValue={valueOf(n)}
                    autoComplete={autocomplete(input.id, f.type)}
                  />
                )}
                <Label
                  htmlFor={`${id}-${input.id}`}
                  className="text-xs font-normal text-muted-foreground"
                >
                  {input.label}
                </Label>
              </div>
            );
          })}
        </div>
      );
      break;
    case "email":
      control =
        f.emailConfirm && f.inputs?.length === 2 ? (
          // E-mail с подтверждением: input_2 и input_2_2.
          // E-mail with confirmation: input_2 and input_2_2.
          <div className="grid gap-3 sm:grid-cols-2">
            {f.inputs.map((input, i) => {
              const n = i === 0 ? name : inputName(input.id);
              return (
                <div key={input.id} className="grid gap-1">
                  <Input
                    id={`${id}-${i}`}
                    type="email"
                    name={n}
                    required={required}
                    aria-invalid={invalid}
                    defaultValue={valueOf(n)}
                    autoComplete="email"
                  />
                  <Label
                    htmlFor={`${id}-${i}`}
                    className="text-xs font-normal text-muted-foreground"
                  >
                    {input.label}
                  </Label>
                </div>
              );
            })}
          </div>
        ) : (
          <Input
            id={id}
            type="email"
            name={name}
            required={required}
            aria-invalid={invalid}
            placeholder={f.placeholder}
            defaultValue={valueOf(name)}
            autoComplete="email"
          />
        );
      break;
    default: {
      // text, phone, number, website, date… — обычное поле с подходящим type.
      // text, phone, number, website, date… — a regular input with the matching type.
      const type =
        { phone: "tel", number: "number", website: "url", date: "date" }[
          f.type
        ] ?? "text";
      control = (
        <Input
          id={id}
          type={type}
          name={name}
          required={required}
          aria-invalid={invalid}
          maxLength={f.maxLength || undefined}
          placeholder={f.placeholder}
          defaultValue={valueOf(name)}
          autoComplete={f.type === "phone" ? "tel" : undefined}
        />
      );
    }
  }

  const grouped =
    ["name", "address", "radio", "checkbox", "time"].includes(f.type) ||
    (f.type === "email" && f.emailConfirm);
  return (
    <div className="grid gap-2">
      {f.type !== "consent" &&
        (grouped ? (
          <span id={`${id}-label`} className="text-sm font-medium">
            {f.label}
            {required && <span className="text-destructive"> *</span>}
          </span>
        ) : (
          <Label htmlFor={id}>
            {f.label}
            {required && <span className="text-destructive"> *</span>}
          </Label>
        ))}
      {control}
      {f.description && f.type !== "consent" && (
        <div
          className="text-xs text-muted-foreground"
          dangerouslySetInnerHTML={{ __html: f.description }}
        />
      )}
      {/* Сообщение валидации от Gravity Forms. */}
      {/* Validation message from Gravity Forms. */}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function autocomplete(inputId: string, type: string): string | undefined {
  const suffix = inputId.split(".")[1];
  if (type === "name")
    return {
      "2": "honorific-prefix",
      "3": "given-name",
      "4": "additional-name",
      "6": "family-name",
    }[suffix];
  return {
    "1": "address-line1",
    "2": "address-line2",
    "3": "address-level2",
    "4": "address-level1",
    "5": "postal-code",
    "6": "country-name",
  }[suffix];
}

/**
 * Radio + «Other» (enableOtherChoice): GF ждёт value="gf_other_choice" и текст в input_X_other.
 *
 * Radio + "Other" (enableOtherChoice): GF expects value="gf_other_choice" and the text in input_X_other.
 */
function RadioControl({
  field: f,
  labelId,
  defaultValue,
}: {
  field: GfField;
  labelId: string;
  defaultValue?: string;
}) {
  const name = inputName(f.id);
  const [other, setOther] = useState(defaultValue === "gf_other_choice");
  return (
    <div role="radiogroup" aria-labelledby={labelId} className="grid gap-2">
      {f.choices?.map((c) => (
        <label key={c.value} className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={name}
            value={c.value}
            required={f.isRequired}
            defaultChecked={defaultValue === c.value}
            onChange={() => setOther(false)}
            className="accent-primary"
          />
          {c.text}
        </label>
      ))}
      {f.enableOther && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={name}
              value="gf_other_choice"
              required={f.isRequired}
              defaultChecked={other}
              onChange={() => setOther(true)}
              className="accent-primary"
            />
            Other
          </label>
          {other && (
            <Input
              name={`${name}_other`}
              required
              aria-label="Other — please specify"
              className="h-8 max-w-xs"
              autoFocus
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Checkboxes + «Select All» (enableSelectAll). Каждый вариант — input_X_1, input_X_2… как в GF.
 *
 * Checkboxes + "Select All" (enableSelectAll). Each choice is input_X_1, input_X_2… like GF.
 */
function CheckboxControl({ field: f }: { field: GfField }) {
  const name = inputName(f.id);
  const ref = useRef<HTMLDivElement>(null);
  const toggleAll = () => {
    const boxes = [
      ...(ref.current?.querySelectorAll<HTMLInputElement>(
        "input[type=checkbox]",
      ) ?? []),
    ];
    const allChecked = boxes.every((b) => b.checked);
    boxes.forEach((b) => (b.checked = !allChecked));
    // Сообщаем форме об изменении — пересчитается условная логика.
    // Notify the form about the change — conditional logic gets recalculated.
    boxes[0]?.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return (
    <div ref={ref} className="grid gap-2">
      {f.enableSelectAll && (
        <button
          type="button"
          onClick={toggleAll}
          className="justify-self-start text-sm text-primary underline-offset-4 hover:underline"
        >
          Select All / Deselect All
        </button>
      )}
      {f.choices?.map((c, i) => (
        <label key={c.value} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name={`${name}_${i + 1}`}
            value={c.value}
            defaultChecked={c.isSelected}
            className="accent-primary"
          />
          {c.text}
        </label>
      ))}
    </div>
  );
}

/**
 * Time: часы, минуты и AM/PM (для 12-часового формата). GF ждёт массив input_X[] = [часы, минуты, am/pm].
 *
 * Time: hours, minutes and AM/PM (for the 12-hour format). GF expects an array input_X[] = [hours, minutes, am/pm].
 */
function TimeControl({
  field: f,
  id,
  invalid,
}: {
  field: GfField;
  id: string;
  invalid: boolean;
}) {
  const name = inputName(f.id);
  const is12 = f.timeFormat !== "24";
  return (
    <div className="flex items-end gap-2">
      <div className="grid gap-1">
        <Input
          id={`${id}-h`}
          name={name}
          inputMode="numeric"
          maxLength={2}
          required={f.isRequired}
          aria-invalid={invalid}
          className="w-16 text-center"
          placeholder="HH"
        />
        <Label
          htmlFor={`${id}-h`}
          className="text-xs font-normal text-muted-foreground"
        >
          Hours
        </Label>
      </div>
      <span className="pb-6">:</span>
      <div className="grid gap-1">
        <Input
          id={`${id}-m`}
          name={name}
          inputMode="numeric"
          maxLength={2}
          required={f.isRequired}
          aria-invalid={invalid}
          className="w-16 text-center"
          placeholder="MM"
        />
        <Label
          htmlFor={`${id}-m`}
          className="text-xs font-normal text-muted-foreground"
        >
          Minutes
        </Label>
      </div>
      {is12 && (
        <div className="grid gap-1">
          <select
            name={name}
            aria-label="AM/PM"
            className={cn(selectClass, "w-20")}
          >
            <option value="am">AM</option>
            <option value="pm">PM</option>
          </select>
          <span className="text-xs text-transparent">.</span>
        </div>
      )}
    </div>
  );
}

/**
 * Date: показываем удобный нативный выбор даты, а в форму кладём то, что ждёт GF:
 *  • datepicker — одна строка в формате поля (mdy → 12/31/2026, dmy_dot → 31.12.2026…);
 *  • datefield / datedropdown — три значения input_X[] в порядке формата (м/д/г, д/м/г или г/м/д).
 *
 * Date: show a convenient native date picker, but put into the form what GF expects:
 *  • datepicker — a single string in the field's format (mdy → 12/31/2026, dmy_dot → 31.12.2026…);
 *  • datefield / datedropdown — three input_X[] values in format order (m/d/y, d/m/y or y/m/d).
 */
function DateControl({
  field: f,
  id,
  invalid,
}: {
  field: GfField;
  id: string;
  invalid: boolean;
}) {
  const name = inputName(f.id);
  const [iso, setIso] = useState(""); // yyyy-mm-dd от <input type="date"> / yyyy-mm-dd from <input type="date">
  const [y, m, d] = iso ? iso.split("-") : ["", "", ""];
  const format = f.dateFormat || "mdy";
  const order = format.startsWith("dmy")
    ? [d, m, y]
    : format.startsWith("ymd")
      ? [y, m, d]
      : [m, d, y];
  const separator = format.endsWith("_dash")
    ? "-"
    : format.endsWith("_dot")
      ? "."
      : "/";
  const single = !f.dateType || f.dateType === "datepicker";

  return (
    <>
      <Input
        id={id}
        type="date"
        required={f.isRequired}
        aria-invalid={invalid}
        value={iso}
        onChange={(e) => setIso(e.target.value)}
        className="max-w-xs"
      />
      {single ? (
        <input
          type="hidden"
          name={name}
          value={iso ? order.join(separator) : ""}
        />
      ) : (
        order.map((part, i) => (
          <input key={i} type="hidden" name={name} value={part ?? ""} />
        ))
      )}
    </>
  );
}
