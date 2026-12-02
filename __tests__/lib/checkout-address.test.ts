import { describe, expect, it } from "vitest";

import { pickAddress } from "@/lib/woo/address";
import { confirmationTarget } from "@/lib/wp/utils";

describe("pickAddress (checkout form → CheckoutAddress)", () => {
  const values = {
    billing_first_name: "Ann",
    billing_email: "ann@example.com",
    billing_country: "US",
    shipping_first_name: "Bob",
    shipping_city: "Austin",
  };
  it("takes only fields with the given prefix, missing ones are empty", () => {
    const billing = pickAddress(values, "billing");
    expect(billing.first_name).toBe("Ann");
    expect(billing.email).toBe("ann@example.com");
    expect(billing.city).toBe("");
    expect(Object.keys(billing)).toHaveLength(11);
  });
  it("shipping prefix doesn't leak billing values", () => {
    const shipping = pickAddress(values, "shipping");
    expect(shipping).toMatchObject({ first_name: "Bob", city: "Austin", country: "", email: "" });
  });
});

describe("confirmationTarget (Gravity Forms redirect)", () => {
  const wp = "https://cms.example.com";
  it("turns a WP link into a frontend path", () => {
    expect(confirmationTarget("https://cms.example.com/thank-you/", wp)).toBe("/thank-you");
  });
  it("keeps external http(s) links", () => {
    expect(confirmationTarget("https://partner.example.org/x", wp)).toBe("https://partner.example.org/x");
  });
  it("rejects other protocols", () => {
    expect(confirmationTarget("javascript:alert(1)", wp)).toBeNull();
  });
});
