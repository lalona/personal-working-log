import { describe, expect, it } from "vitest";
import { generateToken } from "@/lib/tokens";

describe("generateToken", () => {
  it("returns 32 random bytes as base64url (43 characters, URL safe)", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("returns a different token each time", () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateToken));
    expect(tokens.size).toBe(1000);
  });
});
