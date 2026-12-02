import { createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.REVALIDATE_SECRET = "test-secret-1234567890";
const { verifyStaffToken } = await import("@/lib/security/staff-token");

/**
 * Токен собираем так же, как PHP (StaffToken::issue): base64url(JSON) + "." + HMAC(ключ = HMAC(secret, "headless-staff-bar")).
 * The token is built exactly like PHP (StaffToken::issue) does.
 */
function sign(payload: object, secret = process.env.REVALIDATE_SECRET!): string {
  const key = createHmac("sha256", secret).update("headless-staff-bar").digest("hex");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", key).update(body).digest("hex")}`;
}

const payload = {
  uid: 1,
  name: "admin",
  avatar: "",
  caps: { posts: true, pages: true, terms: true, products: true, users: true },
  admin: "http://wp.test/wp-admin/",
  profile: "http://wp.test/wp-admin/profile.php",
  logout: "http://wp.test/wp-login.php?action=logout&_wpnonce=x",
  exp: Math.floor(Date.now() / 1000) + 3600,
};

describe("verifyStaffToken", () => {
  it("accepts a token signed like the plugin does", () => {
    expect(verifyStaffToken(sign(payload))?.name).toBe("admin");
  });
  it("rejects a tampered payload, a wrong secret and garbage", () => {
    const [, sig] = sign(payload).split(".");
    const forged = `${Buffer.from(JSON.stringify({ ...payload, uid: 2 })).toString("base64url")}.${sig}`;
    expect(verifyStaffToken(forged)).toBeNull();
    expect(verifyStaffToken(sign(payload, "another-secret-123456"))).toBeNull();
    expect(verifyStaffToken("abc.def")).toBeNull();
    expect(verifyStaffToken(undefined)).toBeNull();
  });
  it("rejects an expired token", () => {
    expect(verifyStaffToken(sign({ ...payload, exp: Math.floor(Date.now() / 1000) - 1 }))).toBeNull();
  });
});
