import type {
  GfConditionalLogic,
  GfField,
  GfForm,
} from "@/lib/wp/gravity-forms";

/**
 * Логика формы Gravity Forms без React: условная логика, начальные значения, шаги.
 * Отдельный файл — чтобы проверять её тестами (Vitest) без браузера.
 *
 * Gravity Forms logic without React: conditional logic, initial values, pages.
 * A separate file so it can be tested (Vitest) without a browser.
 */

export type Values = Record<string, string | string[]>;

/**
 * "1.3" → "input_1_3" — так называются поля в обычной форме GF.
 *
 * "1.3" → "input_1_3" — that's how fields are named in a regular GF form.
 */
export const inputName = (id: string | number) =>
  `input_${String(id).replace(".", "_")}`;

/**
 * Значение поля для правил условной логики (по fieldId).
 *
 * Field value for conditional logic rules (by fieldId).
 */
function fieldValue(values: Values, fieldId: string): string[] {
  const exact = values[inputName(fieldId)];
  if (exact !== undefined) return ([] as string[]).concat(exact);
  // Чекбоксы: input_5_1, input_5_2… — собираем все отмеченные.
  // Checkboxes: input_5_1, input_5_2… — collect all checked ones.
  return Object.entries(values)
    .filter(([k]) => k.startsWith(`${inputName(fieldId)}_`))
    .flatMap(([, v]) => ([] as string[]).concat(v));
}

export function ruleMatches(
  rule: GfConditionalLogic["rules"][number],
  values: Values,
): boolean {
  const actual = fieldValue(values, rule.fieldId);
  const target = rule.value ?? "";
  const test = (v: string) => {
    switch (rule.operator) {
      case "is":
        return v === target;
      case "isnot":
        return v !== target;
      case ">":
        return Number(v) > Number(target);
      case "<":
        return Number(v) < Number(target);
      case "contains":
        return v.includes(target);
      case "starts_with":
        return v.startsWith(target);
      case "ends_with":
        return v.endsWith(target);
      default:
        return false;
    }
  };
  // "isnot" для множественных значений: ни одно не равно; остальные — хотя бы одно подходит.
  // "isnot" for multiple values: none equals; other operators — at least one matches.
  if (rule.operator === "isnot")
    return actual.length === 0 ? target !== "" : actual.every(test);
  return actual.length === 0 ? test("") : actual.some(test);
}

/**
 * Видимые поля. Как в GF: если секция скрыта условной логикой — скрыты и все поля
 * до следующей секции (секция в GF — это «группа»).
 *
 * Visible fields. Like GF: if a section is hidden by conditional logic, all fields
 * up to the next section are hidden too (a section in GF is a "group").
 */
export function visibleFields(fields: GfField[], values: Values): GfField[] {
  let sectionVisible = true;
  return fields.filter((f) => {
    if (f.type === "section") {
      sectionVisible = isVisible(f, values);
      return sectionVisible;
    }
    return sectionVisible && isVisible(f, values);
  });
}

/**
 * Ширина поля в колонках (из 12). Секции и HTML — на всю ширину.
 *
 * Field width in columns (out of 12). Sections and HTML span the full width.
 */
export function fieldSpan(f: GfField): number {
  if (f.type === "section" || f.type === "html") return 12;
  const span = f.columnSpan ?? 12;
  return span >= 1 && span <= 12 ? span : 12;
}

export function isVisible(field: GfField, values: Values): boolean {
  const logic = field.conditionalLogic;
  if (!logic?.rules?.length) return true;
  const matched =
    logic.logicType === "any"
      ? logic.rules.some((r) => ruleMatches(r, values))
      : logic.rules.every((r) => ruleMatches(r, values));
  return logic.actionType === "hide" ? !matched : matched;
}

/**
 * Начальные значения: defaultValue и isSelected из настроек формы.
 *
 * Initial values: defaultValue and isSelected from the form settings.
 */
export function initialValues(form: GfForm): Values {
  const v: Values = {};
  for (const f of form.fields) {
    if (f.defaultValue) v[inputName(f.id)] = f.defaultValue;
    const selected = f.choices?.find((c) => c.isSelected);
    if (selected && (f.type === "select" || f.type === "radio"))
      v[inputName(f.id)] = selected.value;
    else if (f.type === "select" && f.choices?.[0])
      v[inputName(f.id)] = f.choices[0].value;
    if (f.type === "address" && f.defaultCountry)
      v[`${inputName(f.id)}_6`] = f.defaultCountry;
  }
  return v;
}

/**
 * Поля по страницам: поле type "page" — разрыв (в GF оно стоит в начале следующей страницы).
 *
 * Fields by page: a type "page" field is a break (in GF it sits at the start of the next page).
 */
export function splitPages(
  fields: GfField[],
): { fields: GfField[]; breaker?: GfField }[] {
  const pages: { fields: GfField[]; breaker?: GfField }[] = [{ fields: [] }];
  for (const f of fields) {
    if (f.type === "page") {
      pages[pages.length - 1].breaker = f; // кнопки «Далее» этой страницы и «Назад» следующей / this page's "Next" and the next page's "Previous" buttons
      pages.push({ fields: [] });
    } else {
      pages[pages.length - 1].fields.push(f);
    }
  }
  return pages;
}
