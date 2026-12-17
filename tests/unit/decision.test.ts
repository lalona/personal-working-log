import { describe, expect, it } from "vitest";
import { clientIpFrom, COMMENT_MAX, isWellFormedToken, NAME_MAX, parseDecisionForm } from "@/domain/decision";

describe("parseDecisionForm", () => {
  it("approves with a name; the comment is optional", () => {
    expect(parseDecisionForm({ decision: "approved", name: "  Ana   María López ", comment: "" })).toEqual({
      ok: true,
      data: { decision: "approved", name: "Ana María López", comment: null },
    });
    expect(
      parseDecisionForm({ decision: "approved", name: "Ana López", comment: " Todo bien " }),
    ).toMatchObject({
      data: { comment: "Todo bien" },
    });
  });

  it("requests changes with a name and a comment, keeping line breaks", () => {
    expect(
      parseDecisionForm({
        decision: "changes_requested",
        name: "Ana López",
        comment: "Falta ACME-3\nRevisar día 2",
      }),
    ).toEqual({
      ok: true,
      data: { decision: "changes_requested", name: "Ana López", comment: "Falta ACME-3\nRevisar día 2" },
    });
  });

  it("requires a name of at least 3 characters, and a comment to request changes", () => {
    expect(parseDecisionForm({ decision: "changes_requested", name: " Al ", comment: "  " })).toEqual({
      ok: false,
      fieldErrors: { name: "nameRequired", comment: "commentRequired" },
    });
    expect(parseDecisionForm({ decision: "approved", name: undefined, comment: undefined })).toEqual({
      ok: false,
      fieldErrors: { name: "nameRequired" },
    });
  });

  it("limits the lengths", () => {
    expect(
      parseDecisionForm({
        decision: "changes_requested",
        name: "a".repeat(NAME_MAX + 1),
        comment: "b".repeat(COMMENT_MAX + 1),
      }),
    ).toEqual({ ok: false, fieldErrors: { name: "nameTooLong", comment: "commentTooLong" } });
    expect(parseDecisionForm({ decision: "approved", name: "a".repeat(NAME_MAX), comment: "" })?.ok).toBe(
      true,
    );
  });

  it("returns null for an unknown decision", () => {
    expect(parseDecisionForm({ decision: "cancelled", name: "Ana López", comment: "" })).toBeNull();
  });
});

describe("clientIpFrom", () => {
  it("takes the first address", () => {
    expect(clientIpFrom("203.0.113.5, 10.0.0.1")).toBe("203.0.113.5");
    expect(clientIpFrom(" 2001:db8::1 ")).toBe("2001:db8::1");
    expect(clientIpFrom(null)).toBeNull();
    expect(clientIpFrom("")).toBeNull();
  });
});

describe("isWellFormedToken", () => {
  it("accepts 43 base64url characters only", () => {
    expect(isWellFormedToken("A".repeat(42) + "_")).toBe(true);
    expect(isWellFormedToken("A".repeat(42))).toBe(false);
    expect(isWellFormedToken("A".repeat(42) + "=")).toBe(false);
    expect(isWellFormedToken("vista-previa")).toBe(false);
  });
});
