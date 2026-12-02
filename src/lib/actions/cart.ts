"use server";

/**
 * Server Actions корзины — аналог wc-ajax=add_to_cart / обработчиков формы cart.php.
 * После каждого изменения — refresh(): Next перерисует текущую страницу на сервере,
 * и счётчик в шапке, и страница корзины покажут новые данные.
 *
 * Cart Server Actions — the equivalent of wc-ajax=add_to_cart / cart.php form handlers.
 * After every change we call refresh(): Next re-renders the current page on the server,
 * so both the header counter and the cart page show the new data.
 *
 * "use server" в начале файла: все экспортируемые функции — Server Actions. Клиент вызывает их
 * как обычные async-функции, а Next превращает вызов в POST-запрос (как admin-ajax.php, но без ручного AJAX).
 *
 * "use server" at the top of the file: every exported function is a Server Action. The client calls them
 * like regular async functions, and Next turns the call into a POST request (like admin-ajax.php, without manual AJAX).
 */

import { refresh } from "next/cache";

import { cartApi } from "@/lib/woo/cart";
import { WpRequestError } from "@/lib/wp/errors";
import { allowAction } from "@/lib/security/limit-action";
import { RATE_LIMIT_ERROR } from "@/lib/security/rate-limit";

export type CartActionResult = { ok: true; count: number } | { ok: false; message: string };

async function run(fn: () => ReturnType<typeof cartApi.add>): Promise<CartActionResult> {
  // Каждое действие с корзиной — запрос к WP: ограничиваем частоту, чтобы скрипт не завалил сайт.
  // Every cart action is a request to WP: rate-limit it so a script can't flood the site.
  if (!(await allowAction("cart"))) return { ok: false, message: RATE_LIMIT_ERROR };
  try {
    const cart = await fn();
    // refresh() — перерисовать текущую страницу на сервере (данные корзины не кэшируются).
    // refresh() re-renders the current page on the server (cart data isn't cached).
    refresh();
    return { ok: true, count: cart.itemsCount };
  } catch (err) {
    console.warn("[cart]", (err as Error).message);
    // 4xx от Store API — понятный покупателю текст WooCommerce; остальное — общий.
    // 4xx from the Store API is customer-friendly WooCommerce text; anything else gets a generic message.
    const message =
      err instanceof WpRequestError && err.status !== undefined && err.status < 500
        ? err.message
        : "Could not update the cart. Please try again.";
    return { ok: false, message };
  }
}

/** Ключ строки корзины WooCommerce — md5 (32 hex). / A WooCommerce cart item key is an md5 (32 hex). */
const cartKey = (k: unknown) => (typeof k === "string" && /^[a-f0-9]{32}$/.test(k) ? k : null);
/** Максимум позиций сгруппированного товара за раз. / Max grouped product items per call. */
const MAX_GROUPED = 50;

const positiveInt = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 ? (n as number) : null);

/** id — товар или конкретная вариация (у вариации свой id). / id — a product or a specific variation (a variation has its own id). */
export async function addToCart(id: number, quantity = 1): Promise<CartActionResult> {
  const pid = positiveInt(id);
  const qty = positiveInt(quantity);
  if (!pid || !qty) return { ok: false, message: "Invalid product or quantity." };
  return run(() => cartApi.add(pid, qty));
}

export type GroupedAddResult =
  | { ok: true; added: string[]; errors: string[]; count: number }
  | { ok: false; message: string };

/**
 * Сгруппированный товар: несколько позиций одной кнопкой — как WC_Form_Handler::add_to_cart_handler_grouped().
 * Каждую позицию добавляем по очереди (корзина Store API меняется последовательно), ошибки собираем,
 * а не обрываем: что смогли — добавили, про остальное — сообщение.
 *
 * Grouped product: several items with one button — like WC_Form_Handler::add_to_cart_handler_grouped().
 * Items are added one by one (the Store API cart changes sequentially); errors are collected
 * instead of aborting: whatever we could add is added, the rest gets a message.
 */
export async function addGroupedToCart(items: { id: number; name: string; quantity: number }[]): Promise<GroupedAddResult> {
  // Аргументы Server Action — пользовательский ввод: проверяем тип, режем длину, убираем дубли.
  // Server Action arguments are user input: check the type, cap the length, drop duplicates.
  if (!Array.isArray(items) || items.length > MAX_GROUPED) return { ok: false, message: "Invalid products." };
  if (!(await allowAction("cart"))) return { ok: false, message: RATE_LIMIT_ERROR };
  const seen = new Set<number>();
  const valid = items
    .filter((i) => i && typeof i === "object" && positiveInt(i.id) && positiveInt(i.quantity) && !seen.has(i.id) && seen.add(i.id))
    .map((i) => ({ id: i.id, quantity: i.quantity, name: typeof i.name === "string" ? i.name.slice(0, 200) : "Product" }));
  if (valid.length === 0) {
    return { ok: false, message: "Please choose the quantity of items you wish to add to your cart…" };
  }
  const added: string[] = [];
  const errors: string[] = [];
  let count = 0;
  for (const item of valid) {
    try {
      count = (await cartApi.add(item.id, item.quantity)).itemsCount;
      added.push(item.name);
    } catch (err) {
      console.warn("[cart] grouped", (err as Error).message);
      errors.push(
        err instanceof WpRequestError && err.status !== undefined && err.status < 500
          ? err.message
          : `Could not add “${item.name}” to the cart.`,
      );
    }
  }
  if (added.length) refresh();
  return { ok: true, added, errors, count };
}

export async function updateCartItem(key: string, quantity: number): Promise<CartActionResult> {
  const k = cartKey(key);
  if (!k || !Number.isInteger(quantity) || quantity < 0 || quantity > 10_000) return { ok: false, message: "Invalid quantity." };
  // 0 штук = удалить строку (как в WooCommerce).
  // 0 items = remove the line (as in WooCommerce).
  return run(() => (quantity === 0 ? cartApi.remove(k) : cartApi.update(k, quantity)));
}

export async function removeCartItem(key: string): Promise<CartActionResult> {
  const k = cartKey(key);
  if (!k) return { ok: false, message: "Invalid cart item." };
  return run(() => cartApi.remove(k));
}

/** Для формы купона (useActionState): (prev, formData). / For the coupon form (useActionState): (prev, formData). */
export async function applyCouponAction(_prev: CartActionResult | null, form: FormData): Promise<CartActionResult> {
  const code = String(form.get("coupon") ?? "").trim().slice(0, 100);
  if (!code) return { ok: false, message: "Please enter a coupon code." };
  // Перебор кодов купонов. / Coupon code guessing.
  if (!(await allowAction("coupon"))) return { ok: false, message: RATE_LIMIT_ERROR };
  return run(() => cartApi.applyCoupon(code));
}

export async function removeCoupon(code: string): Promise<CartActionResult> {
  if (typeof code !== "string" || !code || code.length > 100) return { ok: false, message: "Invalid coupon." };
  return run(() => cartApi.removeCoupon(code));
}
