import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { openPostPassword, sealPostPassword } = await import("@/lib/wp/post-password");

describe("post password cookie", () => {
  it("round-trips and doesn't contain the password", () => {
    const sealed = sealPostPassword(7, "s3cret pass");
    expect(sealed).not.toContain("s3cret");
    expect(openPostPassword(7, sealed)).toBe("s3cret pass");
  });
  it("rejects another post, tampering and the old plain-text format", () => {
    const sealed = sealPostPassword(7, "x");
    expect(openPostPassword(8, sealed)).toBeNull();
    expect(openPostPassword(7, sealed.slice(0, -2) + "AA")).toBeNull();
    expect(openPostPassword(7, "plain-password")).toBeNull();
    expect(openPostPassword(7, undefined)).toBeNull();
  });
});
