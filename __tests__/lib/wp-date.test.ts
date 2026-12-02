import { describe, expect, it } from "vitest";

import { formatWpDate, wpLocaleToBcp47, wpTimeZone } from "@/lib/wp/wp-date";

const en = { timeZone: "UTC", locale: "en-US" };
const at = "2023-01-16T21:05:09Z";

describe("formatWpDate (PHP date() formats from Settings → General)", () => {
  it("WP default formats", () => {
    expect(formatWpDate(at, "F j, Y", en)).toBe("January 16, 2023");
    expect(formatWpDate(at, "g:i a", en)).toBe("9:05 pm");
    expect(formatWpDate(at, "Y-m-d", en)).toBe("2023-01-16");
    expect(formatWpDate(at, "m/d/Y", en)).toBe("01/16/2023");
    expect(formatWpDate(at, "d/m/Y", en)).toBe("16/01/2023");
    expect(formatWpDate(at, "H:i", en)).toBe("21:05");
  });

  it("escapes, ordinals and weekday names", () => {
    expect(formatWpDate(at, "l, jS \\o\\f F", en)).toBe("Monday, 16th of January");
    expect(formatWpDate("2023-01-02T00:00:00Z", "jS", en)).toBe("2nd");
  });

  it("site timezone: named zone and a plain UTC offset", () => {
    expect(formatWpDate(at, "Y-m-d H:i", { timeZone: "Europe/Kyiv", locale: "en-US" })).toBe("2023-01-16 23:05");
    expect(formatWpDate(at, "Y-m-d H:i P", { timeZone: "+05:30", locale: "en-US" })).toBe("2023-01-17 02:35 +05:30");
    expect(formatWpDate(at, "H:i P", { timeZone: "-03:00", locale: "en-US" })).toBe("18:05 -03:00");
  });

  it("site language for month names", () => {
    expect(formatWpDate(at, "j F Y", { timeZone: "UTC", locale: "de-DE" })).toBe("16 Januar 2023");
  });

  it("WP site-time strings without a zone stay as written (post_date)", () => {
    expect(formatWpDate("2026-12-01T13:05:46", "Y-m-d H:i", { timeZone: "Europe/Kyiv", locale: "en-US" })).toBe("2026-12-01 13:05");
    expect(formatWpDate("2026-12-01T13:05:46", "H:i P", { timeZone: "+05:30", locale: "en-US" })).toBe("13:05 +05:30");
    expect(formatWpDate("2026-07-01T13:05:46", "H:i P", { timeZone: "Europe/Kyiv", locale: "en-US" })).toBe("13:05 +03:00");
  });

  it("broken date → empty string", () => {
    expect(formatWpDate("not a date", "Y", en)).toBe("");
  });
});

describe("WP settings → Intl", () => {
  it("locale", () => {
    expect(wpLocaleToBcp47("uk")).toBe("uk");
    expect(wpLocaleToBcp47("en_US")).toBe("en-US");
    expect(wpLocaleToBcp47("")).toBe("en-US");
  });
  it("timezone string or offset", () => {
    expect(wpTimeZone("Europe/Kyiv", 0)).toBe("Europe/Kyiv");
    expect(wpTimeZone("", 5.5)).toBe("+05:30");
    expect(wpTimeZone("", "-3")).toBe("-03:00");
    expect(wpTimeZone("", 0)).toBe("+00:00");
  });
});
