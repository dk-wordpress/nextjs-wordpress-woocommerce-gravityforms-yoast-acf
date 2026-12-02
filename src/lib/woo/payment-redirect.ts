/**
 * Куда отправить покупателя после «Оформить заказ», если платёжный шлюз вернул redirect_url.
 * Where to send the customer after "Place order" when the payment gateway returned a redirect_url.
 *
 * - Офлайн-способы (банковский перевод, наложенный платёж, чек) возвращают адрес страницы
 *   «Заказ принят» самого WordPress — её фронт WP закрыт, поэтому показываем свою (null).
 *   Offline methods (bank transfer, COD, cheque) return WordPress's own "order received" URL —
 *   the WP frontend is closed, so we show ours instead (null).
 * - Онлайн-шлюзы (PayPal, Stripe Checkout, 3-D Secure) возвращают адрес оплаты — туда и уходим,
 *   иначе покупатель увидит «Заказ принят», так и не заплатив.
 *   Online gateways (PayPal, Stripe Checkout, 3-D Secure) return a payment URL — go there,
 *   otherwise the customer sees "Order received" without having paid.
 * - Только https и только известные хосты: адрес приходит из ответа сервера, но открытый
 *   редирект «куда угодно» нам не нужен. Свои шлюзы — через PAYMENT_REDIRECT_HOSTS.
 *   Only https and only known hosts: the URL comes from a server response, but we don't want an
 *   open "anywhere" redirect. Extra gateways — via PAYMENT_REDIRECT_HOSTS.
 */

/** Хосты популярных шлюзов (и их поддомены). / Hosts of popular gateways (and their subdomains). */
export const DEFAULT_PAYMENT_HOSTS = ["paypal.com", "stripe.com", "stripe.network", "mollie.com", "klarna.com", "squareup.com"];

const hostAllowed = (host: string, allowed: string[]) =>
  allowed.some((h) => host === h || host.endsWith("." + h));

export function paymentRedirect(
  url: string | null | undefined,
  wpUrl: string,
  extraHosts: string[] = [],
): string | null {
  if (!url) return null;
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  const wp = new URL(wpUrl);
  if (target.host === wp.host) {
    // Своя страница «спасибо» у WP → наша. Остальные страницы WP (order-pay) закрыты вместе с фронтом WP.
    // WP's own "thank you" page → ours. Other WP pages (order-pay) are closed together with the WP frontend.
    return null;
  }
  if (target.protocol !== "https:") return null;
  return hostAllowed(target.hostname, [...DEFAULT_PAYMENT_HOSTS, ...extraHosts]) ? target.toString() : null;
}

/** PAYMENT_REDIRECT_HOSTS="pay.example.com, gateway.bank" → ["pay.example.com", "gateway.bank"]. */
export function extraPaymentHosts(raw = process.env.PAYMENT_REDIRECT_HOSTS ?? ""): string[] {
  return raw.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
}
