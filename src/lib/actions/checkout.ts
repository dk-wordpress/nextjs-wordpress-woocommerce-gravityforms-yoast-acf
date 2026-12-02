"use server";

/**
 * Server Action «Оформить заказ» — аналог обработчика формы checkout (WC_Checkout::process_checkout).
 * Валидацию по-настоящему делает WooCommerce (Store API): обязательные поля, склад, оплата.
 * Мы проверяем только очевидное, чтобы не гонять запрос впустую.
 *
 * The "Place order" Server Action — the equivalent of the checkout form handler (WC_Checkout::process_checkout).
 * Real validation is done by WooCommerce (Store API): required fields, stock, payment.
 * We only check the obvious so we don't send a pointless request.
 */

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { cartApi } from "@/lib/woo/cart";
import { pickAddress } from "@/lib/woo/address";
import { placeOrder, rememberOrder, type ShippingAddress } from "@/lib/woo/checkout";
import { extraPaymentHosts, paymentRedirect } from "@/lib/woo/payment-redirect";
import { WP_URL } from "@/lib/wp/config";
import { WpRequestError } from "@/lib/wp/errors";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/lib/security/turnstile";
import { allowAction } from "@/lib/security/limit-action";
import { RATE_LIMIT_ERROR } from "@/lib/security/rate-limit";

export type CheckoutFormState =
  | { status: "idle" }
  | { status: "error"; message: string; values: Record<string, string> };



// Сигнатура (prevState, formData) — для useActionState в форме: возвращённое состояние придёт обратно в компонент.
// The (prevState, formData) signature is for useActionState in the form: the returned state goes back to the component.
export async function placeOrderAction(_prev: CheckoutFormState, form: FormData): Promise<CheckoutFormState> {
  const values = Object.fromEntries(
    [...form.entries()].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v).trim()]),
  );
  // Защита от перебора карт (card testing) ботами. / Protection against bot card testing.
  if (!(await allowAction("checkout"))) return { status: "error", message: RATE_LIMIT_ERROR, values };
  if (!(await verifyTurnstile(form))) return { status: "error", message: TURNSTILE_ERROR, values };
  const billing = pickAddress(values, "billing");
  // «Ship to a different address?» — свой адрес доставки (без e-mail), иначе — платёжный.
  // "Ship to a different address?" — its own shipping address (without email), otherwise the billing one.
  let shipping: ShippingAddress | null = null;
  if (values.ship_to_different_address === "on") {
    const { email, ...rest } = pickAddress(values, "shipping");
    void email; // у адреса доставки e-mail нет / the shipping address has no email
    shipping = rest;
  }
  const paymentMethod = values.payment_method ?? "";

  if (!billing.email) return { status: "error", message: "Please enter your email address — the order confirmation will be sent there.", values };
  if (!paymentMethod) return { status: "error", message: "Please select a payment method.", values };
  if (values.terms_required === "1" && values.terms !== "on") {
    return { status: "error", message: "Please read and accept the terms and conditions to proceed with your order.", values };
  }

  let orderId: number;
  let payUrl: string | null = null;
  try {
    const order = await placeOrder({
      billing,
      shipping,
      paymentMethod,
      note: values.order_comments ?? "",
    });
    if (order.paymentStatus === "failure" || order.paymentStatus === "error") {
      return { status: "error", message: "Payment failed. Please try another payment method.", values };
    }
    await rememberOrder({ id: order.id, key: order.key, email: billing.email, paymentMethod });
    // Покупатель вошёл → Store API уже оформил заказ от его имени (X-Customer-Token), привязывать не нужно.
    // Customer is logged in → the Store API already placed the order as them (X-Customer-Token), no need to attach it.
    orderId = order.id;
    // Онлайн-шлюз (PayPal, Stripe 3-D Secure) прислал адрес оплаты → туда, а не на «Заказ принят».
    // An online gateway (PayPal, Stripe 3-D Secure) sent a payment URL → go there, not to "Order received".
    payUrl = paymentRedirect(order.redirectUrl, WP_URL, extraPaymentHosts());
  } catch (err) {
    console.warn("[checkout]", (err as Error).message);
    const message =
      err instanceof WpRequestError && err.status !== undefined && err.status < 500
        ? err.message
        : "Could not place the order. Please try again.";
    return { status: "error", message, values };
  }
  // redirect() бросает специальное исключение — поэтому вне try/catch.
  // redirect() throws a special exception — hence outside try/catch.
  redirect(payUrl ?? `/checkout/order-received/${orderId}`);
}

/**
 * Адрес на чекауте изменился (страна, регион, индекс, город) — сообщаем WooCommerce, он пересчитает
 * тарифы доставки и итог. Как AJAX update_order_review в классической теме.
 *
 * The checkout address changed (country, state, postcode, city) — tell WooCommerce so it recalculates
 * shipping rates and the total. Like the AJAX update_order_review in a classic theme.
 */
export async function updateCheckoutDestination(
  destination: { country: string; state: string; postcode: string; city: string },
  shipToDifferent: boolean,
  billing: { country: string; state: string; postcode: string; city: string },
): Promise<void> {
  try {
    await cartApi.updateCustomer({ billing, shipping: shipToDifferent ? destination : billing });
    refresh();
  } catch (err) {
    // Не критично: окончательно WooCommerce пересчитает всё при оформлении. / Not critical: WooCommerce recalculates on place order anyway.
    console.warn("[checkout] destination update failed:", (err as Error).message);
  }
}

/** Выбор тарифа доставки (если товарам нужна доставка). / Choosing a shipping rate (if the items need shipping). */
export async function selectShippingRate(packageId: number, rateId: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await cartApi.selectShippingRate(packageId, rateId);
    refresh();
    return { ok: true };
  } catch (err) {
    // Наружу — общий текст: сырое сообщение может содержать детали WP/сервера. / Generic text outward: the raw message may leak WP/server details.
    console.warn("selectShippingRate:", (err as Error).message);
    return { ok: false, message: "Could not update the shipping method. Please try again." };
  }
}
