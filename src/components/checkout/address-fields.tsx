"use client";

import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { CheckoutSettings, FieldMode } from "@/lib/woo/checkout";

export type Destination = { country: string; state: string; postcode: string; city: string };

/**
 * Поля адреса — как form-billing.php / form-shipping.php: один компонент для обоих,
 * отличается префиксом имён (billing_… / shipping_…) и списком стран.
 * Правила полей по стране (регион обязателен/скрыт, подписи) — из WC_Countries::get_country_locale().
 *
 * Address fields — like form-billing.php / form-shipping.php: one component for both,
 * differing by the name prefix (billing_… / shipping_…) and the country list.
 * Per-country field rules (state required/hidden, labels) come from WC_Countries::get_country_locale().
 */
export function AddressFields({
  prefix,
  settings,
  countries,
  value,
  withContact = false,
  onDestinationChange,
}: {
  prefix: "billing" | "shipping";
  settings: CheckoutSettings;
  /** Billing — «Selling location(s)», shipping — «Shipping location(s)». */
  countries: Record<string, string>;
  /** Начальное значение поля (из сессии или после ошибки). / Initial field value (from the session or after an error). */
  value: (name: string) => string;
  /** Телефон и e-mail — только в платёжном адресе. / Phone and email — only in the billing address. */
  withContact?: boolean;
  /** Страна/регион/индекс/город изменились — пора пересчитать доставку. / Country/state/postcode/city changed — time to recalc shipping. */
  onDestinationChange?: (destination: Destination) => void;
}) {
  const codes = Object.keys(countries);
  const [country, setCountry] = useState(value("country") || settings.defaultCountry || codes[0] || "");
  const states = settings.states[country];
  const rules = settings.locale[country];
  const stateRule = rules?.state ?? { required: true, hidden: false, label: "" };
  const postcodeRule = rules?.postcode ?? { required: true, hidden: false, label: "" };
  const modeOf = (r: { required: boolean; hidden: boolean }): FieldMode =>
    r.hidden ? "hidden" : r.required ? "required" : "optional";

  // Текущие значения читаем из формы по имени (form.elements) — поля неуправляемые (uncontrolled),
  // как обычная HTML-форма; форму берём из самого события (e.currentTarget.form).
  // We read current values from the form by name (form.elements) — the fields are uncontrolled,
  // like a plain HTML form; the form comes from the event itself (e.currentTarget.form).
  const emit = (form: HTMLFormElement | null, nextCountry = country) => {
    if (!onDestinationChange || !form) return;
    const read = (n: string) => {
      const el = form.elements.namedItem(`${prefix}_${n}`);
      return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value : "";
    };
    // Регион другой страны не подходит — при смене страны отправляем без него.
    // A state of another country doesn't fit — when the country changes, send without it.
    onDestinationChange({
      country: nextCountry,
      state: nextCountry === country ? read("state") : "",
      postcode: read("postcode"),
      city: read("city"),
    });
  };
  const onBlurEmit = (e: React.FocusEvent<HTMLInputElement>) => emit(e.currentTarget.form);

  const field = (name: string, label: string, mode: FieldMode, props: React.ComponentProps<typeof Input> & { wide?: boolean } = {}) => (
    <Field key={name} name={`${prefix}_${name}`} label={label} mode={mode} defaultValue={value(name)} {...props} />
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field("first_name", "First name", "required", { autoComplete: `${prefix} given-name` })}
      {field("last_name", "Last name", "required", { autoComplete: `${prefix} family-name` })}
      {field("company", "Company name", settings.fields.company, { autoComplete: `${prefix} organization`, wide: true })}

      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`${prefix}_country`}>Country / Region *</Label>
        {codes.length > 1 ? (
          <select
            id={`${prefix}_country`}
            name={`${prefix}_country`}
            required
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              emit(e.currentTarget.form, e.target.value);
            }}
            autoComplete={`${prefix} country`}
            className="h-9 rounded-md border bg-transparent px-3 text-sm dark:bg-input/30"
          >
            {codes.map((code) => (
              <option key={code} value={code}>
                {countries[code]}
              </option>
            ))}
          </select>
        ) : (
          <>
            <p className="text-sm">{countries[country] ?? country}</p>
            <input type="hidden" name={`${prefix}_country`} value={country} />
          </>
        )}
      </div>

      {field("address_1", "Street address", "required", {
        autoComplete: `${prefix} address-line1`,
        placeholder: "House number and street name",
        wide: true,
      })}
      {field("address_2", "Apartment, suite, unit, etc.", settings.fields.address_2, {
        autoComplete: `${prefix} address-line2`,
        wide: true,
      })}
      {field("city", "Town / City", "required", { autoComplete: `${prefix} address-level2`, onBlur: onBlurEmit })}

      {stateRule.hidden ? null : states ? (
        <div className="grid gap-2">
          <Label htmlFor={`${prefix}_state`}>
            {stateRule.label || "State / County"}
            {stateRule.required && " *"}
          </Label>
          {/* key: другая страна — другой список, выбор сбрасываем. */}
          {/* key: a different country means a different list, so the selection is reset. */}
          <select
            key={country}
            id={`${prefix}_state`}
            name={`${prefix}_state`}
            required={stateRule.required}
            defaultValue={value("state")}
            onChange={(e) => emit(e.currentTarget.form)}
            autoComplete={`${prefix} address-level1`}
            className="h-9 rounded-md border bg-transparent px-3 text-sm dark:bg-input/30"
          >
            <option value="">Select an option…</option>
            {Object.entries(states).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <Field
          key={`state-${country}`}
          name={`${prefix}_state`}
          label={stateRule.label || "State / County"}
          mode={modeOf(stateRule)}
          defaultValue={value("state")}
          autoComplete={`${prefix} address-level1`}
          onBlur={onBlurEmit}
        />
      )}

      {field("postcode", postcodeRule.label || "Postcode / ZIP", modeOf(postcodeRule), {
        autoComplete: `${prefix} postal-code`,
        onBlur: onBlurEmit,
      })}

      {withContact && (
        <>
          {field("phone", "Phone", settings.fields.phone, { type: "tel", autoComplete: "tel" })}
          {field("email", "Email address", "required", { type: "email", autoComplete: "email", wide: true })}
        </>
      )}
    </div>
  );
}

/**
 * Поле адреса: hidden — не выводим, required/optional — звёздочка и атрибут required (как в WooCommerce).
 *
 * An address field: hidden — not rendered; required/optional — asterisk and the required attribute (as in WooCommerce).
 */
function Field({
  name,
  label,
  mode,
  wide,
  ...input
}: {
  name: string;
  label: string;
  mode: FieldMode;
  wide?: boolean;
} & Omit<React.ComponentProps<typeof Input>, "name" | "required">) {
  const id = useId();
  if (mode === "hidden") return null;
  return (
    <div className={cn("grid gap-2", wide && "sm:col-span-2")}>
      <Label htmlFor={id}>
        {label}
        {mode === "required" ? (
          " *"
        ) : (
          <span className="font-normal text-muted-foreground"> (optional)</span>
        )}
      </Label>
      <Input id={id} name={name} required={mode === "required"} {...input} />
    </div>
  );
}
