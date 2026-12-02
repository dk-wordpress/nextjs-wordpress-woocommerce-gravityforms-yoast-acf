import { describe, expect, it } from "vitest";

import { fieldSpan, initialValues, splitPages, visibleFields } from "@/components/gravity-form/logic";
import type { GfField, GfForm } from "@/lib/wp/gravity-forms";

/**
 * Поле с настройками по умолчанию — в тесте задаём только важное.
 *
 * A field with default settings — the test only sets what matters.
 */
const field = (id: number, type: string, extra: Partial<GfField> = {}): GfField => ({
  id,
  type,
  label: `F${id}`,
  description: "",
  isRequired: false,
  placeholder: "",
  defaultValue: "",
  maxLength: 0,
  conditionalLogic: null,
  choices: null,
  inputs: null,
  ...extra,
});

const showIf = (fieldId: string, operator: string, value: string) => ({
  actionType: "show" as const,
  logicType: "all" as const,
  rules: [{ fieldId, operator, value }],
});

describe("conditional logic", () => {
  const fields = [
    field(1, "select"),
    field(2, "text", { conditionalLogic: showIf("1", "is", "Phone") }),
    field(3, "section", { conditionalLogic: showIf("1", "is", "Phone") }),
    field(4, "text"), // внутри секции 3 / inside section 3
    field(5, "section"),
    field(6, "text"),
  ];
  const ids = (values: Record<string, string | string[]>) => visibleFields(fields, values).map((f) => f.id);

  it("a hidden section hides fields up to the next section", () => {
    expect(ids({ input_1: "Email" })).toEqual([1, 5, 6]);
  });
  it("condition met — everything is visible", () => {
    expect(ids({ input_1: "Phone" })).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("checkboxes (input_7_1, input_7_2) count as one field", () => {
    const f = [field(7, "checkbox"), field(8, "text", { conditionalLogic: showIf("7", "is", "Fri") })];
    expect(visibleFields(f, { input_7_1: "Mon", input_7_5: "Fri" }).map((x) => x.id)).toEqual([7, 8]);
    expect(visibleFields(f, { input_7_1: "Mon" }).map((x) => x.id)).toEqual([7]);
  });
});

describe("splitPages", () => {
  it("a page field splits the form into steps and carries button texts", () => {
    const pages = splitPages([
      field(1, "text"),
      field(2, "page", { nextButton: "Next" }),
      field(3, "text"),
      field(4, "page"),
      field(5, "textarea"),
    ]);
    expect(pages.map((p) => p.fields.map((f) => f.id))).toEqual([[1], [3], [5]]);
    expect(pages[0].breaker?.nextButton).toBe("Next");
    expect(pages[2].breaker).toBeUndefined();
  });
  it("a form without page breaks is one step", () => {
    expect(splitPages([field(1, "text")])).toHaveLength(1);
  });
});

describe("initialValues / fieldSpan", () => {
  it("default values from the form editor", () => {
    const form: GfForm = {
      id: 1,
      title: "",
      description: "",
      button: "Submit",
      fields: [
        field(1, "text", { defaultValue: "Hi" }),
        field(2, "select", { choices: [{ text: "A", value: "a", isSelected: false }, { text: "B", value: "b", isSelected: false }] }),
        field(3, "radio", { choices: [{ text: "X", value: "x", isSelected: true }] }),
        field(4, "address", { defaultCountry: "Georgia" }),
      ],
    };
    expect(initialValues(form)).toEqual({ input_1: "Hi", input_2: "a", input_3: "x", input_4_6: "Georgia" });
  });
  it("column width: sections span the full row, junk → 12", () => {
    expect(fieldSpan(field(1, "text", { columnSpan: 6 }))).toBe(6);
    expect(fieldSpan(field(1, "section", { columnSpan: 6 }))).toBe(12);
    expect(fieldSpan(field(1, "text", { columnSpan: 40 }))).toBe(12);
  });
});
