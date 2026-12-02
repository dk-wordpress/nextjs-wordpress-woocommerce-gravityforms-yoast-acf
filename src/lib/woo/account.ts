import "server-only";

import { CONTENT_CACHE } from "@/lib/wp/cache-life";
import { cacheLife } from "next/cache";
import { cookies } from "next/headers";

import { WP_URL, authHeaders } from "@/lib/wp/config";
import { WpRequestError } from "@/lib/wp/errors";
import { decodeEntities, stripTags } from "@/lib/wp/utils";
import { wpFetch } from "@/lib/wp/http";

/**
 * «Мой аккаунт» WooCommerce через плагин dk-headless (модуль Account).
 *
 * Кто вошёл: WP выдаёт токен своей сессии (WP_Session_Tokens) — храним его в httpOnly-cookie
 * на домене фронта. JS браузера его не видит; Next передаёт его в WP заголовком X-Customer-Token.
 * Сами запросы к WP идут с Application Password — без него эндпоинты аккаунта закрыты,
 * то есть вызвать их может только наш сервер, не браузер.
 *
 * WooCommerce "My account" via the dk-headless plugin (Account module).
 *
 * Who is logged in: WP issues its own session token (WP_Session_Tokens) — we keep it in an httpOnly cookie
 * on the frontend domain. Browser JS can't see it; Next passes it to WP in the X-Customer-Token header.
 * The WP requests themselves use the Application Password — without it the account endpoints are closed,
 * so only our server can call them, not the browser.
 */
export const CUSTOMER_COOKIE = "woo_customer";
const BASE = "/wp-json/headless/v1";

// ── Типы ──
// ── Types ──

export type AddressType = "billing" | "shipping";

export interface Address {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  phone: string;
  email?: string;
}

export interface Customer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  display_name: string;
  billing: Address;
  shipping: Address;
}

export interface OrderListItem {
  id: number;
  number: string;
  date: string | null;
  status: string;
  statusLabel: string;
  /** Уже отформатировано WooCommerce (валюта, разделители). / Already formatted by WooCommerce (currency, separators). */
  total: string;
  itemCount: number;
}

export interface OrderDetail {
  id: number;
  number: string;
  date: string | null;
  status: string;
  statusLabel: string;
  items: { name: string; quantity: number; total: string; meta: string; href: string | null }[];
  /** Строки итогов как в WooCommerce: «Подытог», «Доставка», «Способ оплаты», «Итого». / Totals rows as in WooCommerce: "Subtotal", "Shipping", "Payment method", "Total". */
  totals: { label: string; value: string }[];
  note: string;
  billing: string;
  shipping: string | null;
  email: string;
  phone: string;
  /** Заметки для покупателя (Order notes → Note to customer). / Notes for the customer (Order notes → Note to customer). */
  notes: { date: string; html: string }[];
}

export interface Download {
  id: string;
  product: string;
  name: string;
  url: string;
  remaining: string | number;
  expires: string | null;
}

export interface AuthSettings {
  registration: boolean;
  generateUsername: boolean;
  generatePassword: boolean;
}

// ── Запросы ──
// ── Requests ──

/** Ошибка аккаунта: status 401 — сессия истекла / не вошли. / Account error: status 401 — session expired / not logged in. */
export class AccountError extends WpRequestError {}
// Свой подкласс ошибки — чтобы ловить через instanceof только ошибки аккаунта.
// A dedicated error subclass — so instanceof catches only account errors.

export async function accountFetch<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const res = await wpFetch(`${WP_URL}${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init.token && { "X-Customer-Token": init.token }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store", // персональные данные — никакого кэша / personal data — no caching
  });
  const json = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!res.ok || json === null) {
    throw new AccountError(decodeEntities(stripTags(json?.message ?? `WP REST ${res.status}`)), {
      api: "rest",
      endpoint: `${BASE}${path}`,
      status: res.status,
    });
  }
  return json;
}

/** Токен из cookie (или null). / Token from the cookie (or null). */
export async function customerToken(): Promise<string | null> {
  return (await cookies()).get(CUSTOMER_COOKIE)?.value ?? null;
}

/**
 * Текущий покупатель или null (не вошёл / сессия истекла / вышел на другом устройстве).
 * Удалить протухшую cookie здесь нельзя (рендер) — это сделает следующий Server Action.
 *
 * The current customer or null (not logged in / session expired / logged out on another device).
 * A stale cookie can't be deleted here (rendering) — the next Server Action will do it.
 */
export async function getCustomer(): Promise<Customer | null> {
  const token = await customerToken();
  if (!token) return null;
  try {
    return await accountFetch<Customer>("/account", { token });
  } catch (err) {
    if (err instanceof AccountError && err.status === 401) return null;
    throw err;
  }
}

/** Требует входа: null → страница покажет форму входа. / Requires login: null → the page shows the login form. */
async function withToken<T>(fn: (token: string) => Promise<T>): Promise<T | null> {
  const token = await customerToken();
  if (!token) return null;
  try {
    return await fn(token);
  } catch (err) {
    if (err instanceof AccountError && (err.status === 401 || err.status === 404)) return null;
    throw err;
  }
}

export function getOrders(page: number) {
  return withToken(async (token) => {
    const r = await accountFetch<{
      orders: {
        id: number;
        number: string;
        date: string | null;
        status: string;
        status_label: string;
        total: string;
        item_count: number;
      }[];
      total: number;
      pages: number;
    }>(`/account/orders?page=${page}`, { token });
    return {
      orders: r.orders.map(
        (o): OrderListItem => ({
          id: o.id,
          number: o.number,
          date: o.date,
          status: o.status,
          statusLabel: o.status_label,
          total: o.total,
          itemCount: o.item_count,
        }),
      ),
      total: r.total,
      pages: r.pages,
    };
  });
}

export function getOrder(id: number) {
  return withToken(async (token) => {
    const o = await accountFetch<{
      id: number;
      number: string;
      date: string | null;
      status: string;
      status_label: string;
      items: { name: string; quantity: number; total: string; meta: string; permalink: string | null }[];
      totals: { label: string; value: string }[];
      note: string;
      billing: string;
      shipping: string | null;
      email: string;
      phone: string;
      notes: { date: string; content: string }[];
    }>(`/account/orders/${id}`, { token });
    return {
      id: o.id,
      number: o.number,
      date: o.date,
      status: o.status,
      statusLabel: o.status_label,
      items: o.items.map((i) => ({
        name: decodeEntities(i.name),
        quantity: i.quantity,
        total: i.total,
        meta: i.meta,
        href: i.permalink ? new URL(i.permalink).pathname.replace(/\/$/, "") : null,
      })),
      totals: o.totals.map((t) => ({ label: t.label.replace(/:$/, ""), value: t.value })),
      note: o.note,
      billing: o.billing,
      shipping: o.shipping,
      email: o.email,
      phone: o.phone,
      notes: o.notes.map((n) => ({ date: n.date, html: n.content })),
    } satisfies OrderDetail;
  });
}

export function getDownloads() {
  return withToken((token) => accountFetch<Download[]>("/account/downloads", { token }));
}

/** Настройки регистрации WooCommerce (Настройки → Аккаунты и приватность). Меняются редко → кэш. / WooCommerce registration settings (Settings → Accounts & Privacy). Rarely change → cached. */
export async function getAuthSettings(): Promise<AuthSettings> {
  "use cache: remote";
  cacheLife(CONTENT_CACHE);
  try {
    const s = await accountFetch<{ registration: boolean; generate_username: boolean; generate_password: boolean }>(
      "/auth/settings",
    );
    return { registration: s.registration, generateUsername: s.generate_username, generatePassword: s.generate_password };
  } catch {
    // Плагин не установлен — только вход, без регистрации.
    // Plugin not installed — login only, no registration.
    return { registration: false, generateUsername: true, generatePassword: true };
  }
}
