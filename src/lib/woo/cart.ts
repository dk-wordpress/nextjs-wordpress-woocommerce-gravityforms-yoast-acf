import "server-only";

import { cookies, headers } from "next/headers";

import { WP_URL } from "@/lib/wp/config";
import { WpRequestError } from "@/lib/wp/errors";
import { decodeEntities, stripTags, toHref } from "@/lib/wp/utils";
import type { WpImage } from "@/lib/wp/types";

import type { Currency } from "./types";
import { secureCookies } from "@/lib/security/safe-path";
import { clientIp } from "@/lib/security/client-ip";
import { customerToken } from "./account";
import { wpFetch } from "@/lib/wp/http";

/**
 * Корзина WooCommerce через Store API (/wc/store/v1/cart).
 *
 * Как WooCommerce узнаёт «чья корзина»: в обычном WP — по cookie wp_woocommerce_session_*.
 * В headless Store API выдаёт Cart-Token (JWT) в заголовке ответа, а мы шлём его обратно
 * в заголовке Cart-Token. С токеном nonce не нужен.
 *
 * Токен храним в httpOnly-cookie на домене фронта: JS браузера его не видит (защита от XSS),
 * а Next читает на сервере и передаёт в Store API. Ставить cookie можно только
 * в Server Action / Route Handler — поэтому токен появляется при первом «В корзину».
 *
 * The WooCommerce cart via the Store API (/wc/store/v1/cart).
 *
 * How WooCommerce knows "whose cart": in regular WP — via the wp_woocommerce_session_* cookie.
 * Headless, the Store API issues a Cart-Token (JWT) in a response header, and we send it back
 * in the Cart-Token header. With the token no nonce is needed.
 *
 * We keep the token in an httpOnly cookie on the frontend domain: browser JS can't see it (XSS protection),
 * while Next reads it on the server and passes it to the Store API. Cookies can only be set
 * in a Server Action / Route Handler — so the token appears on the first "Add to cart".
 */
const CART_COOKIE = "woo_cart_token";
const STORE = "/wp-json/wc/store/v1";

// ── Доменные типы ──
// ── Domain types ──

export interface CartItem {
  /** Ключ строки корзины — по нему меняют количество и удаляют. / Cart line key — used to change quantity and remove. */
  key: string;
  productId: number;
  name: string;
  href: string;
  image: WpImage | null;
  /** «Цвет: Синий», «Лого: Да» — для вариаций. / "Color: Blue", "Logo: Yes" — for variations. */
  variation: { attribute: string; value: string }[];
  quantity: number;
  limits: { min: number; max: number; step: number; editable: boolean };
  /** Цена за штуку и сумма строки — в minor units. / Unit price and line total — in minor units. */
  price: number;
  regularPrice: number;
  lineTotal: number;
  /** Сумма строки до купонов — её показывает обзор заказа WooCommerce. / Line total before coupons — what the WooCommerce order review shows. */
  lineSubtotal: number;
}

export interface Cart {
  items: CartItem[];
  itemsCount: number;
  coupons: { code: string; discount: number }[];
  totals: {
    /** Сумма товаров до скидок. / Items subtotal before discounts. */
    items: number;
    discount: number;
    /** null — доставка ещё не рассчитана (нет адреса). / null — shipping not calculated yet (no address). */
    shipping: number | null;
    tax: number;
    total: number;
  };
  currency: Currency;
  needsShipping: boolean;
  needsPayment: boolean;
  /** ID доступных способов оплаты (названия — из headless/v1/checkout-settings). / IDs of available payment methods (titles come from headless/v1/checkout-settings). */
  paymentMethods: string[];
  /** Пакеты доставки с тарифами (если товарам нужна доставка). / Shipping packages with rates (if the items need shipping). */
  shippingPackages: {
    id: number;
    name: string;
    rates: { id: string; name: string; price: number; selected: boolean }[];
    /** Куда считается доставка (страна/регион/город из сессии) — для «Shipping to …». / Where shipping is calculated to — for "Shipping to …". */
    destination: { country: string; state: string; city: string; postcode: string };
  }[];
  /** Адрес из сессии WooCommerce — предзаполняем форму. / Address from the WooCommerce session — used to prefill the form. */
  billingAddress: Record<string, string>;
  /** Ошибки WooCommerce по корзине: «товара больше нет в наличии» и т.п. / WooCommerce cart errors: "product is no longer in stock", etc. */
  errors: string[];
}

const FALLBACK_CURRENCY: Currency = {
  code: "",
  symbol: "",
  minorUnit: 2,
  decimalSeparator: ",",
  thousandSeparator: " ",
  prefix: "",
  suffix: "",
};

export const EMPTY_CART: Cart = {
  items: [],
  itemsCount: 0,
  coupons: [],
  totals: { items: 0, discount: 0, shipping: null, tax: 0, total: 0 },
  currency: FALLBACK_CURRENCY,
  needsShipping: false,
  needsPayment: false,
  paymentMethods: [],
  shippingPackages: [],
  billingAddress: {},
  errors: [],
};

// ── «Сырой» ответ Store API ──
// ── Raw Store API response ──

interface RawCart {
  items: {
    key: string;
    id: number;
    name: string;
    permalink: string;
    quantity: number;
    quantity_limits: {
      minimum: number;
      maximum: number;
      multiple_of: number;
      editable: boolean;
    };
    images: { src: string; alt: string }[];
    variation: { attribute: string; value: string }[];
    prices: { price: string; regular_price: string };
    totals: { line_total: string; line_subtotal: string };
  }[];
  items_count: number;
  coupons: { code: string; totals: { total_discount: string } }[];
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
  needs_shipping: boolean;
  needs_payment: boolean;
  payment_methods: string[];
  shipping_rates: {
    package_id: number;
    name: string;
    destination?: { country?: string; state?: string; city?: string; postcode?: string };
    shipping_rates: {
      rate_id: string;
      name: string;
      price: string;
      selected: boolean;
    }[];
  }[];
  billing_address: Record<string, string>;
  errors: { message: string }[];
}

function toCart(c: RawCart): Cart {
  const t = c.totals;
  return {
    items: c.items.map((i) => ({
      key: i.key,
      productId: i.id,
      name: decodeEntities(stripTags(i.name)),
      // У вариации в permalink — ?attribute_pa_color=…; страница товара их пока не читает.
      // A variation's permalink has ?attribute_pa_color=…; the product page doesn't read these yet.
      href: toHref(i.permalink.split("?")[0], WP_URL).href,
      image: i.images[0]
        ? {
            url: i.images[0].src,
            alt: i.images[0].alt,
            width: null,
            height: null,
          }
        : null,
      variation: i.variation.map((v) => ({
        attribute: decodeEntities(v.attribute),
        value: decodeEntities(v.value),
      })),
      quantity: i.quantity,
      limits: {
        min: i.quantity_limits.minimum,
        max: i.quantity_limits.maximum,
        step: i.quantity_limits.multiple_of,
        editable: i.quantity_limits.editable,
      },
      price: Number(i.prices.price),
      regularPrice: Number(i.prices.regular_price),
      lineTotal: Number(i.totals.line_total),
      lineSubtotal: Number(i.totals.line_subtotal),
    })),
    itemsCount: c.items_count,
    coupons: c.coupons.map((cp) => ({
      code: cp.code,
      discount: Number(cp.totals.total_discount),
    })),
    totals: {
      items: Number(t.total_items),
      discount: Number(t.total_discount),
      shipping: t.total_shipping === null ? null : Number(t.total_shipping),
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
    needsShipping: c.needs_shipping,
    needsPayment: c.needs_payment,
    paymentMethods: c.payment_methods,
    shippingPackages: c.shipping_rates.map((p) => ({
      id: p.package_id,
      name: decodeEntities(p.name),
      rates: p.shipping_rates.map((r) => ({
        id: r.rate_id,
        name: decodeEntities(r.name),
        price: Number(r.price),
        selected: r.selected,
      })),
      destination: {
        country: p.destination?.country ?? "",
        state: p.destination?.state ?? "",
        city: p.destination?.city ?? "",
        postcode: p.destination?.postcode ?? "",
      },
    })),
    billingAddress: c.billing_address,
    errors: c.errors.map((e) => decodeEntities(stripTags(e.message))),
  };
}

// ── Запросы ──
// ── Requests ──

/**
 * Запрос к Store API от имени корзины посетителя (с Cart-Token из cookie).
 * Если пришёл новый токен (первый товар или старый истёк) — сохраняем в cookie.
 * saveToken=false — при рендере (там cookie ставить нельзя). Общий для корзины и оформления заказа.
 *
 * A Store API request on behalf of the visitor's cart (with the Cart-Token from the cookie).
 * If a new token arrives (first item, or the old one expired) — we save it to the cookie.
 * saveToken=false — during rendering (cookies can't be set there). Shared by cart and checkout.
 */
export async function storeSessionFetch<T>(
  path: string,
  init: {
    method?: "GET" | "POST" | "PUT";
    body?: unknown;
    saveToken?: boolean;
  } = {},
): Promise<T> {
  const store = await cookies();
  // cookies() из next/headers — как $_COOKIE в PHP, но асинхронно; set() работает только в Server Action / Route Handler.
  // cookies() from next/headers is like $_COOKIE in PHP, but async; set() only works in a Server Action / Route Handler.
  let token = store.get(CART_COOKIE)?.value;
  // Новый посетитель: изменять корзину без Cart-Token Store API не даст (требует nonce).
  // Поэтому сначала GET /cart — он выдаёт токен новой пустой корзины.
  // A new visitor: the Store API won't let you modify a cart without a Cart-Token (it requires a nonce).
  // So first GET /cart — it issues a token for a new empty cart.
  const writes = Boolean(init.method && init.method !== "GET");
  // Токен новой пустой корзины. / A token for a new empty cart.
  const freshToken = async () =>
    (await wpFetch(`${WP_URL}${STORE}/cart`, { cache: "no-store" })).headers.get(
      "Cart-Token",
    ) ?? undefined;
  if (!token && writes) token = await freshToken();

  // Вошедший покупатель: Store API выполняет запрос от его имени (плагин dk-headless проверяет токен) —
  // заказ сразу его, работают купоны «только для зарегистрированных» и лимиты на покупателя.
  // A logged-in customer: the Store API runs the request as them (the dk-headless plugin checks the token) —
  // the order is theirs right away, "registered customers only" coupons and per-customer limits apply.
  const customer = await customerToken();
  const send = async (cartToken: string | undefined) =>
    wpFetch(`${WP_URL}${STORE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(cartToken && { "Cart-Token": cartToken }),
        ...(customer && { "X-Customer-Token": customer }),
        // IP и браузер покупателя, а не сервера Next: WooCommerce пишет их в заказ
        // (WC_Geolocation читает X-Forwarded-For) — для антифрода и истории заказа.
        // The customer's IP and browser, not the Next server's: WooCommerce stores them in the order
        // (WC_Geolocation reads X-Forwarded-For) — for anti-fraud and order history.
        ...(await visitorHeaders()),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store", // корзина у каждого своя — никакого кэша / each visitor has their own cart — no caching
    });

  let res = await send(token);
  // Токен из cookie просрочен (живёт 48 ч) или от другого сайта → Store API его игнорирует и требует
  // nonce (401). Берём токен новой корзины и повторяем запрос один раз — старая корзина всё равно недоступна.
  // The cookie token is expired (it lives 48 h) or from another site → the Store API ignores it and asks
  // for a nonce (401). Get a token for a new cart and retry once — the old cart is unreachable anyway.
  if (writes && res.status === 401) {
    token = await freshToken();
    res = await send(token);
  }

  const newToken = res.headers.get("Cart-Token") ?? token;
  if (
    init.saveToken &&
    newToken &&
    newToken !== store.get(CART_COOKIE)?.value
  ) {
    store.set(CART_COOKIE, newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookies(),
      path: "/",
      maxAge: 60 * 60 * 48, // столько живёт токен корзины Store API по умолчанию / the default lifetime of a Store API cart token
    });
  }

  const json = (await res.json()) as T & { code?: string; message?: string };
  if (!res.ok) {
    // Ошибки WooCommerce понятны покупателю: «Недостаточно товара на складе», «Купон не существует».
    // WooCommerce errors are customer-friendly: "Not enough stock", "Coupon does not exist".
    throw new WpRequestError(
      decodeEntities(stripTags(json.message ?? `Store API ${res.status}`)),
      {
        api: "rest",
        endpoint: `${STORE}${path}`,
        status: res.status,
      },
    );
  }
  return json;
}

async function cartRequest(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; saveToken?: boolean } = {},
): Promise<Cart> {
  return toCart(await storeSessionFetch<RawCart>(path, init));
}

async function visitorHeaders(): Promise<Record<string, string>> {
  const h = await headers();
  const ip = await clientIp();
  const ua = h.get("user-agent");
  return {
    ...(ip && { "X-Forwarded-For": ip }),
    ...(ua && { "User-Agent": ua }),
  };
}

/** Текущая корзина для рендера. Нет cookie — корзина пустая, запрос к WP не нужен. / The current cart for rendering. No cookie — the cart is empty, no request to WP needed. */
export async function getCart(): Promise<Cart> {
  const token = (await cookies()).get(CART_COOKIE)?.value;
  if (!token) return EMPTY_CART;
  return cartRequest("/cart");
}

/** Для Server Actions: каждая сохраняет новый токен в cookie, если он пришёл. / For Server Actions: each one saves a new token to the cookie if one arrives. */
export const cartApi = {
  add: (id: number, quantity: number) =>
    cartRequest("/cart/add-item", {
      method: "POST",
      body: { id, quantity },
      saveToken: true,
    }),
  update: (key: string, quantity: number) =>
    cartRequest("/cart/update-item", {
      method: "POST",
      body: { key, quantity },
      saveToken: true,
    }),
  remove: (key: string) =>
    cartRequest("/cart/remove-item", {
      method: "POST",
      body: { key },
      saveToken: true,
    }),
  applyCoupon: (code: string) =>
    cartRequest("/cart/apply-coupon", {
      method: "POST",
      body: { code },
      saveToken: true,
    }),
  /**
   * Адрес покупателя в сессии корзины — от него WooCommerce считает тарифы доставки и налоги
   * (как AJAX update_order_review на классическом чекауте).
   *
   * The customer's address in the cart session — WooCommerce calculates shipping rates and taxes from it
   * (like the AJAX update_order_review on the classic checkout).
   */
  updateCustomer: (address: { billing?: Record<string, string>; shipping?: Record<string, string> }) =>
    cartRequest("/cart/update-customer", {
      method: "POST",
      body: {
        ...(address.billing && { billing_address: address.billing }),
        ...(address.shipping && { shipping_address: address.shipping }),
      },
      saveToken: true,
    }),
  selectShippingRate: (packageId: number, rateId: string) =>
    cartRequest("/cart/select-shipping-rate", {
      method: "POST",
      body: { package_id: packageId, rate_id: rateId },
      saveToken: true,
    }),
  removeCoupon: (code: string) =>
    cartRequest("/cart/remove-coupon", {
      method: "POST",
      body: { code },
      saveToken: true,
    }),
};
