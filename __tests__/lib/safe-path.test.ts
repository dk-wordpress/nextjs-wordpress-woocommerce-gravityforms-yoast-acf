import { describe, expect, it } from "vitest";

import { safePath } from "@/lib/security/safe-path";

describe("safePath", () => {
  it("keeps internal paths", () => {
    expect(safePath("/my-account/orders?x=1#a")).toBe("/my-account/orders?x=1#a");
  });
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/\t/evil.com"])(
    "rejects %s",
    (raw) => expect(safePath(raw, "/fallback")).toBe("/fallback"),
  );
});
