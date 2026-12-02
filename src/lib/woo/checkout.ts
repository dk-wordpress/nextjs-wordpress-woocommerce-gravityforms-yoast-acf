import "server-only";

import { cacheTag } from "next/cache";
import { TAG } from "@/lib/cache-tags";
import { cookies } from "next/headers";

import { attempt, type WpResult, withLifetime } from "@/lib/wp";
import { WP_URL, authHeaders } from "@/lib/wp/config";
import { formatAddress } from "./address";
import { WpRequestError } from "@/lib/wp/errors";
import { decodeEntities, stripTags, toHref } from "@/lib/wp/utils";

import { storeSessionFetch } from "./cart";
import type { Currency } from "./types";
import { secureCookies } from "@/lib/security/safe-path";
import { wpFetch } from "@/lib/wp/http";

/**
 * Оформление заказа через Store API (/wc/store/v1/checkout) — аналог страницы
 * «Оформление заказа» ([woocommerce_checkout]). Заказ создаётся в WooCommerce
 * со всеми его правилами: склад, купоны, налоги, письма покупателю и магазину.
 *
 * Checkout via the Store API (/wc/store/v1/checkout) — the equivalent of the
 * "Checkout" page ([woocommerce_checkout]). The order is created in WooCommerce
 * with all its rules: stock, coupons, taxes, emails to the customer and the store.
 */

// ── Настройки формы (плагин dk-headless (модуль Checkout)) ──
// ── Form settings (the dk-headless plugin (Checkout module)) ──

export type FieldMode = "hidden" | "optional" | "required";

export interface CheckoutSettings {
  defaultCountry: string;
  /** Код → название: «Продажа в страны» (WooCommerce → Настройки → Общие). / Code → name: "Selling location(s)" (WooCommerce → Settings → General). */
  countries: Record<string, string>;
  shippingCountries: Record<string, string>;
  /** Регионы для стран, где они есть (US, CA…). / States for countries that have them (US, CA…). */
  states: Record<string, Record<string, string>>;
  fields: { company: FieldMode; address_2: FieldMode; phone: FieldMode };
  terms: { title: string; href: string } | null;
  privacyHtml: string;
  /** Включённые способы оплаты с текстами для покупателя. / Enabled payment methods with customer-facing texts. */
  paymentMethods: { id: string; title: string; description: string }[];
  /** Правила полей по странам: обязательно / скрыто / подпись (WC_Countries::get_country_locale). / Per-country field rules: required / hidden / label (WC_Countries::get_country_locale). */
  locale: Record<string, Record<"state" | "postcode", LocaleField>>;
  /** «Returning customer? Click here to login» — включено в настройках WooCommerce. / Enabled in WooCommerce settings. */
  loginReminder: boolean;
  /** Купоны включены — показываем «Have a coupon?». / Coupons are enabled — show "Have a coupon?". */
  couponsEnabled: boolean;
  /** «Ship to a different address?» отмечено по умолчанию. / Checked by default. */
  shipToDifferent: boolean;
}

export interface LocaleField {
  required: boolean;
  hidden: boolean;
  label: string;
}

const FALLBACK_SETTINGS: CheckoutSettings = {
  defaultCountry: "",
  countries: {},
  shippingCountries: {},
  states: {},
  fields: { company: "optional", address_2: "optional", phone: "required" },
  terms: null,
  privacyHtml: "",
  paymentMethods: [],
  loginReminder: false,
  couponsEnabled: true,
  shipToDifferent: false,
  locale: {},
};

async function fetchCheckoutSettings(): Promise<CheckoutSettings> {
  // REST на сайте закрыт для гостей (кроме Store API) — авторизуемся, как и другие запросы к WP.
  // REST on the site is closed to guests (except the Store API) — we authenticate like other WP requests.
  const res = await wpFetch(`${WP_URL}/wp-json/headless/v1/checkout-settings`, { headers: authHeaders() });
  if (!res.ok) {
    throw new WpRequestError(`WP REST ${res.status} ${res.statusText}`, {
      api: "rest",
      endpoint: "/wp-json/headless/v1/checkout-settings",
      status: res.status,
    });
  }
  const j = (await res.json()) as {
    default_country: string;
    countries: Record<string, string>;
    shipping_countries: Record<string, string>;
    states: Record<string, Record<string, string>> | unknown[];
    fields: CheckoutSettings["fields"];
    terms: { title: string; url: string } | null;
    privacy_text: string;
    payment_methods: CheckoutSettings["paymentMethods"];
    locale?: CheckoutSettings["locale"] | unknown[];
    login_reminder?: boolean;
    coupons_enabled?: boolean;
    ship_to_different?: boolean;
  };
  return {
    defaultCountry: j.default_country,
    countries: j.countries,
    shippingCountries: j.shipping_countries,
    // Пустой ассоциативный массив PHP приходит как [] — приводим к объекту.
    // An empty PHP associative array arrives as [] — convert it to an object.
    states: Array.isArray(j.states) ? {} : j.states,
    fields: j.fields,
    terms: j.terms ? { title: decodeEntities(j.terms.title), href: toHref(j.terms.url, WP_URL).href } : null,
    privacyHtml: j.privacy_text,
    paymentMethods: j.payment_methods.map((m) => ({ ...m, title: decodeEntities(m.title) })),
    // Старая версия плагина поля locale не отдаёт — тогда форма берёт умолчания WooCommerce.
    // Older plugin versions don't return locale — then the form uses WooCommerce defaults.
    locale: j.locale && !Array.isArray(j.locale) ? j.locale : {},
    // Старый плагин этих полей не отдаёт — умолчания WooCommerce. / Older plugins don't send these — WooCommerce defaults.
    loginReminder: j.login_reminder ?? false,
    couponsEnabled: j.coupons_enabled ?? true,
    shipToDifferent: j.ship_to_different ?? false,
  };
}

/** Кэш на минуты: страны и способы оплаты меняются редко, тег "woo" — общий сброс магазина. / Cached for minutes: countries and payment methods rarely change; the "woo" tag purges the whole store. */
export async function getCheckoutSettings(): Promise<WpResult<CheckoutSettings>> {
  "use cache: remote";
  cacheTag(TAG.woo);
  const result = await attempt("Checkout settings", FALLBACK_SETTINGS, fetchCheckoutSettings);
  return withLifetime(result);
}

// ── Оформление ──
// ── Checkout ──

export interface CheckoutAddress {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  email: string;
  phone: string;
}

/** Адрес доставки — без e-mail (его в Store API нет). / Shipping address — no email (the Store API has none). */
export type ShippingAddress = Omit<CheckoutAddress, "email">;

export interface PlacedOrder {
  id: number;
  key: string;
  status: string;
  /** Для онлайн-оплаты платёжная система может прислать адрес перехода. / For online payment the gateway may return a redirect URL. */
  redirectUrl: string | null;
  paymentStatus: string;
}

/**
 * POST /checkout — создаёт заказ из текущей корзины. Ошибки валидации WooCommerce
 * (пустой e-mail, нет способа оплаты, товар закончился) приходят текстом — показываем как есть.
 *
 * POST /checkout — creates an order from the current cart. WooCommerce validation errors
 * (empty email, no payment method, out of stock) come as text — we show them as is.
 */
export async function placeOrder(input: {
  billing: CheckoutAddress;
  shipping: ShippingAddress | null;
  paymentMethod: string;
  note: string;
}): Promise<PlacedOrder> {
  const { email, ...shippingFromBilling } = input.billing;
  void email; // в адресе доставки e-mail не нужен / the shipping address doesn't need an email
  const res = await storeSessionFetch<{
    order_id: number;
    order_key: string;
    status: string;
    payment_result: { payment_status: string; redirect_url: string } | null;
  }>("/checkout", {
    method: "POST",
    saveToken: true,
    body: {
      billing_address: input.billing,
      shipping_address: input.shipping ?? shippingFromBilling,
      payment_method: input.paymentMethod,
      customer_note: input.note,
    },
  });
  return {
    id: res.order_id,
    key: res.order_key,
    status: res.status,
    redirectUrl: res.payment_result?.redirect_url || null,
    paymentStatus: res.payment_result?.payment_status ?? "",
  };
}

// ── «Заказ принят» (thankyou.php) ──
// ── "Order received" (thankyou.php) ──

/**
 * Данные последнего заказа — в httpOnly-cookie, а не в URL: e-mail покупателя
 * не должен светиться в адресной строке, истории и логах серверов.
 *
 * The last order's data lives in an httpOnly cookie, not in the URL: the customer's email
 * shouldn't show up in the address bar, browser history or server logs.
 */
const LAST_ORDER_COOKIE = "woo_last_order";

export async function rememberOrder(order: { id: number; key: string; email: string; paymentMethod: string }) {
  (await cookies()).set(LAST_ORDER_COOKIE, JSON.stringify(order), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: "/checkout",
    maxAge: 60 * 60 * 24, // сутки — потом страница «спасибо» уже не нужна / one day — after that the thank-you page is no longer needed
  });
}

export interface OrderSummary {
  id: number;
  number: string;
  status: string;
  date: string | null;
  items: { key: string; name: string; quantity: number; total: number; variation: string }[];
  totals: { items: number; discount: number; shipping: number; tax: number; total: number };
  currency: Currency;
  paymentMethodTitle: string;
  billing: CheckoutAddress;
  /** Адрес доставки — только если товарам нужна доставка. / Shipping address — only if the items need shipping. */
  shipping: CheckoutAddress | null;
  /** Адреса строками по формату страны (как в письмах WooCommerce). / Addresses as lines in the country format (like WooCommerce emails). */
  billingLines: string[];
  shippingLines: string[] | null;
  note: string;
}

/** Заказ для страницы подтверждения: Store API отдаёт его по id + order key + e-mail. / The order for the confirmation page: the Store API returns it by id + order key + email. */
export async function getLastOrder(orderId: number): Promise<OrderSummary | null> {
  const raw = (await cookies()).get(LAST_ORDER_COOKIE)?.value;
  if (!raw) return null;
  let saved: { id: number; key: string; email: string; paymentMethod?: string };
  try {
    saved = JSON.parse(raw);
  } catch {
    return null;
  }
  // Чужой номер в URL — не показываем (cookie хранит только свой последний заказ).
  // Someone else's number in the URL — not shown (the cookie only holds your own last order).
  if (saved.id !== orderId) return null;

  const qs = new URLSearchParams({ key: saved.key, billing_email: saved.email });
  const res = await wpFetch(`${WP_URL}/wp-json/wc/store/v1/order/${orderId}?${qs}`, { cache: "no-store" });
  if (!res.ok) return null;
  const o = (await res.json()) as {
    id: number;
    status: string;
    items: {
      key: string;
      name: string;
      quantity: number;
      totals: { line_total: string; line_subtotal?: string };
      variation: { attribute: string; value: string }[];
    }[];
    totals: {
      total_items: string;
      total_discount: string;
      total_shipping: string | null;
      total_tax: string;
      total_price: string;
      currency_code: string;
      currency_symbol: string;
      currency_minor_unit: number;
      currency_decimal_separator: string;
      currency_thousand_separator: string;
      currency_prefix: string;
      currency_suffix: string;
    };
    billing_address: CheckoutAddress;
    shipping_address?: CheckoutAddress;
    needs_shipping?: boolean;
    payment_method?: string;
    customer_note?: string;
  };
  const t = o.totals;
  return {
    id: o.id,
    number: String(o.id),
    status: o.status,
    date: null,
    // У позиций заказа в Store API key — ключ самого заказа (одинаковый у всех), поэтому свой.
    // In the Store API, order item key is the order's own key (same for all items), so we build our own.
    items: o.items.map((i, index) => ({
      key: `${index}-${i.key}`,
      name: decodeEntities(stripTags(i.name)),
      quantity: i.quantity,
      // Как order-details.php: сумма строки до купонов, скидка — отдельной строкой.
      // Like order-details.php: the line total before coupons, the discount is a separate row.
      total: Number(i.totals.line_subtotal ?? i.totals.line_total),
      variation: i.variation.map((v) => `${decodeEntities(v.attribute)}: ${decodeEntities(v.value)}`).join(" · "),
    })),
    totals: {
      items: Number(t.total_items),
      discount: Number(t.total_discount),
      shipping: Number(t.total_shipping ?? 0),
      tax: Number(t.total_tax),
      total: Number(t.total_price),
    },
    currency: {
      code: t.currency_code,
      symbol: t.currency_symbol,
      minorUnit: t.currency_minor_unit,
      decimalSeparator: t.currency_decimal_separator,
      thousandSeparator: t.currency_thousand_separator,
      prefix: decodeEntities(t.currency_prefix),
      suffix: decodeEntities(t.currency_suffix),
    },
    // Название способа оплаты Store API в заказе не отдаёт — берём по id из настроек чекаута.
    // The Store API doesn't return the payment method title in the order — we look it up by id in checkout settings.
    paymentMethodTitle: await paymentTitle(o.payment_method ?? saved.paymentMethod ?? ""),
    billing: o.billing_address,
    shipping: o.needs_shipping !== false && o.shipping_address?.address_1 ? o.shipping_address : null,
    ...(await addressLines(o.billing_address, o.needs_shipping !== false && o.shipping_address?.address_1 ? o.shipping_address : null)),
    note: o.customer_note ?? "",
  };
}

async function addressLines(billing: CheckoutAddress, shipping: CheckoutAddress | null) {
  const { data } = await getCheckoutSettings();
  const names = { countries: { ...data.countries, ...data.shippingCountries }, states: data.states, baseCountry: data.defaultCountry };
  return {
    billingLines: formatAddress(billing, names),
    shippingLines: shipping ? formatAddress(shipping, names) : null,
  };
}

async function paymentTitle(id: string): Promise<string> {
  if (!id) return "";
  const { data } = await getCheckoutSettings();
  return data.paymentMethods.find((m) => m.id === id)?.title ?? id;
}
