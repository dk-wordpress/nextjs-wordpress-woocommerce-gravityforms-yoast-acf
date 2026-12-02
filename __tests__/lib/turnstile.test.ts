import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
process.env.WP_URL ??= "http://wp.test";
const { isTestSecret, turnstileMissingAllowed } = await import("@/lib/security/turnstile");

describe("turnstile", () => {
  it("missing keys: allowed in dev, closed in production unless explicitly disabled", () => {
    expect(turnstileMissingAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(turnstileMissingAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(turnstileMissingAllowed({ NODE_ENV: "production", TURNSTILE_DISABLED: "true" })).toBe(true);
  });
  it("recognises Cloudflare test secrets only", () => {
    expect(isTestSecret("1x0000000000000000000000000000000AA")).toBe(true);
    expect(isTestSecret("0x4AAAAAAAreal-secret")).toBe(false);
  });
});
