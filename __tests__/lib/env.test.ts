import { describe, expect, it } from "vitest";

import { validateEnv } from "@/lib/env";

const base = { WP_URL: "https://wp.example.com" };

describe("validateEnv", () => {
  it("accepts a minimal dev config", () => {
    expect(validateEnv({ ...base, NODE_ENV: "development" }).WP_API).toBe("rest");
  });
  it("rejects a bad WP_URL", () => {
    expect(() => validateEnv({ WP_URL: "ftp://x" })).toThrow(/WP_URL/);
  });
  it("requires both halves of a pair", () => {
    expect(() => validateEnv({ ...base, WP_USER: "api" })).toThrow(/WP_APP_PASSWORD/);
    expect(() => validateEnv({ ...base, TURNSTILE_SECRET_KEY: "x" })).toThrow(/Turnstile/);
  });
  it("requires SITE_URL in production, except against a local WP", () => {
    expect(() => validateEnv({ ...base, NODE_ENV: "production" })).toThrow(/SITE_URL/);
    expect(() => validateEnv({ WP_URL: "http://headless.local", NODE_ENV: "production" })).not.toThrow();
  });
});
