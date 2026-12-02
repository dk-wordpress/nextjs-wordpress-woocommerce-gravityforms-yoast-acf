import { describe, expect, it } from "vitest";

import { formatAddress } from "@/lib/woo/address";

const names = {
  countries: { US: "United States (US)", DE: "Germany" },
  states: { US: { CA: "California" } },
  baseCountry: "US",
};

describe("formatAddress (like WC_Countries::get_formatted_address)", () => {
  it("US format, store country omitted", () => {
    expect(
      formatAddress({ first_name: "Qa", last_name: "Guest", address_1: "1 Market St", city: "San Francisco", state: "CA", postcode: "94105", country: "US" }, names),
    ).toEqual(["Qa Guest", "1 Market St", "San Francisco, CA 94105"]);
  });
  it("German format: company first, postcode before city, country shown", () => {
    expect(
      formatAddress({ first_name: "Max", last_name: "M", company: "ACME", address_1: "Str. 1", city: "Berlin", postcode: "10115", country: "DE" }, names),
    ).toEqual(["ACME", "Max M", "Str. 1", "10115 Berlin", "Germany"]);
  });
  it("missing parts leave no empty lines or stray commas", () => {
    expect(formatAddress({ first_name: "A", city: "LA", country: "US" }, names)).toEqual(["A", "LA"]);
  });
});
