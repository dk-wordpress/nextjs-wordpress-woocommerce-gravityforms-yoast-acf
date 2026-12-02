import type { CheckoutAddress } from "./checkout";

/**
 * Адрес строками по формату страны — как WC_Countries::get_formatted_address():
 * у каждой страны свой порядок (США: «City, ST 12345», Германия: «12345 City»),
 * страну магазина WooCommerce не пишет. Чистая функция — проверяется тестами.
 *
 * An address as lines in the country's format — like WC_Countries::get_formatted_address():
 * each country has its own order (US: "City, ST 12345", Germany: "12345 City"),
 * and WooCommerce omits the store's own country. A pure function — covered by tests.
 */

export interface AddressParts {
  first_name?: string;
  last_name?: string;
  company?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
}

// Шаблоны из WC_Countries::get_address_formats() для частых стран; остальные — формат по умолчанию.
// Templates from WC_Countries::get_address_formats() for common countries; the rest use the default format.
const DEFAULT = "{name}\n{company}\n{address_1}\n{address_2}\n{city}\n{state}\n{postcode}\n{country}";
const FORMATS: Record<string, string> = {
  US: "{name}\n{company}\n{address_1}\n{address_2}\n{city}, {state_code} {postcode}\n{country}",
  CA: "{company}\n{name}\n{address_1}\n{address_2}\n{city} {state_code} {postcode}\n{country}",
  AU: "{name}\n{company}\n{address_1}\n{address_2}\n{city} {state} {postcode}\n{country}",
  GB: "{name}\n{company}\n{address_1}\n{address_2}\n{city}\n{state}\n{postcode}\n{country}",
  DE: "{company}\n{name}\n{address_1}\n{address_2}\n{postcode} {city}\n{country}",
  AT: "{company}\n{name}\n{address_1}\n{address_2}\n{postcode} {city}\n{country}",
  FR: "{company}\n{name}\n{address_1}\n{address_2}\n{postcode} {city_upper}\n{country}",
  IT: "{company}\n{name}\n{address_1}\n{address_2}\n{postcode}\n{city}\n{state_upper}\n{country}",
  ES: "{name}\n{company}\n{address_1}\n{address_2}\n{postcode} {city}\n{state}\n{country}",
  NL: "{company}\n{name}\n{address_1}\n{address_2}\n{postcode} {city}\n{country}",
  PL: "{company}\n{name}\n{address_1}\n{address_2}\n{postcode} {city}\n{country}",
  UA: "{name}\n{company}\n{address_1}\n{address_2}\n{city}\n{state}\n{postcode}\n{country}",
};

export function formatAddress(
  a: AddressParts,
  names: { countries: Record<string, string>; states: Record<string, Record<string, string>>; baseCountry: string },
): string[] {
  const country = a.country ?? "";
  const stateName = names.states[country]?.[a.state ?? ""] ?? a.state ?? "";
  const values: Record<string, string> = {
    name: [a.first_name, a.last_name].filter(Boolean).join(" "),
    company: a.company ?? "",
    address_1: a.address_1 ?? "",
    address_2: a.address_2 ?? "",
    city: a.city ?? "",
    city_upper: (a.city ?? "").toUpperCase(),
    state: stateName,
    state_code: a.state ?? "",
    state_upper: stateName.toUpperCase(),
    postcode: a.postcode ?? "",
    // Страну магазина не показываем — как WooCommerce. / The store's country is omitted — like WooCommerce.
    country: country && country !== names.baseCountry ? (names.countries[country] ?? country) : "",
  };
  return (FORMATS[country] ?? DEFAULT)
    .split("\n")
    .map((line) =>
      line
        .replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "")
        .replace(/\s+,/g, ",")
        .replace(/^[\s,]+|[\s,]+$/g, "")
        .replace(/\s{2,}/g, " "),
    )
    .filter(Boolean);
}

/**
 * Поля адреса из формы с префиксом (billing_…/shipping_…). Объект собран явно по ключам типа —
 * если CheckoutAddress изменится, TypeScript покажет это место (раньше был as unknown as — типы молчали).
 *
 * Address fields from the form by prefix (billing_…/shipping_…). The object is built key by key from the type —
 * if CheckoutAddress changes, TypeScript flags this spot (it used to be as unknown as — types stayed silent).
 */
export function pickAddress(values: Record<string, string>, prefix: "billing" | "shipping"): CheckoutAddress {
  const v = (f: keyof CheckoutAddress) => values[`${prefix}_${f}`] ?? "";
  return {
    first_name: v("first_name"),
    last_name: v("last_name"),
    company: v("company"),
    address_1: v("address_1"),
    address_2: v("address_2"),
    city: v("city"),
    state: v("state"),
    postcode: v("postcode"),
    country: v("country"),
    email: v("email"),
    phone: v("phone"),
  } satisfies CheckoutAddress;
}
