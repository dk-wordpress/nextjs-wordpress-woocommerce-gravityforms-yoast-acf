import { describe, expect, it } from "vitest";

import { extraPaymentHosts, paymentRedirect } from "@/lib/woo/payment-redirect";

const WP = "https://wp.example.com";

describe("paymentRedirect", () => {
  it("WP's own order-received page → our page (null)", () => {
    expect(paymentRedirect("https://wp.example.com/checkout/order-received/12/?key=wc_order_x", WP)).toBeNull();
  });
  it("known gateways and their subdomains → redirect", () => {
    expect(paymentRedirect("https://www.paypal.com/cgi-bin/webscr?cmd=_express", WP)).toBe("https://www.paypal.com/cgi-bin/webscr?cmd=_express");
    expect(paymentRedirect("https://checkout.stripe.com/c/pay/cs_test", WP)).toContain("checkout.stripe.com");
  });
  it("unknown hosts, look-alikes and http → null", () => {
    expect(paymentRedirect("https://evil.example/pay", WP)).toBeNull();
    expect(paymentRedirect("https://paypal.com.evil.example/pay", WP)).toBeNull();
    expect(paymentRedirect("https://notpaypal.com/pay", WP)).toBeNull();
    expect(paymentRedirect("http://www.paypal.com/pay", WP)).toBeNull();
    expect(paymentRedirect("javascript:alert(1)", WP)).toBeNull();
    expect(paymentRedirect("", WP)).toBeNull();
  });
  it("extra hosts from env", () => {
    expect(paymentRedirect("https://pay.bank.test/x", WP, extraPaymentHosts(" pay.bank.test , other.test"))).toBe("https://pay.bank.test/x");
  });
});
