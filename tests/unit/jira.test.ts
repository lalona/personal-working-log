import { describe, expect, it } from "vitest";
import { extractJiraKeys, minutesPerTicket, toSegments } from "@/domain/jira";

describe("extractJiraKeys", () => {
  it.each([
    ["ABC-123", ["ABC-123"]],
    ["A1_B-9", ["A1_B-9"]],
    ["Fixed (ABC-123).", ["ABC-123"]],
    ["ABC-1, ABC-2; XYZ-30: done", ["ABC-1", "ABC-2", "XYZ-30"]],
    ["see https://acme.atlassian.net/browse/OPS-42", ["OPS-42"]],
    ["[PROJ-7]\nline two DEV-8!", ["PROJ-7", "DEV-8"]],
  ])("finds the keys in %j", (text, keys) => {
    expect(extractJiraKeys(text)).toEqual(keys);
  });

  it.each(["abc-123", "ABC-0", "ABC-012", "ABC123", "A-1", "ABC-", "-123", "xABC-123", "ABC-123x", "Abc-12"])(
    "does not match %j",
    (text) => {
      expect(extractJiraKeys(text)).toEqual([]);
    },
  );

  it("returns unique keys in order of first appearance", () => {
    expect(extractJiraKeys("XYZ-2 then ABC-1, back to XYZ-2 and ABC-1")).toEqual(["XYZ-2", "ABC-1"]);
  });

  it("returns an empty list for empty text", () => {
    expect(extractJiraKeys("")).toEqual([]);
  });

  it("can be called repeatedly (no shared regex state)", () => {
    expect(extractJiraKeys("ABC-1")).toEqual(["ABC-1"]);
    expect(extractJiraKeys("ABC-1")).toEqual(["ABC-1"]);
  });
});

describe("toSegments", () => {
  it("links keys when the Jira base URL is set", () => {
    expect(toSegments("Fixed ABC-123 and (XYZ-9).", "https://acme.atlassian.net")).toEqual([
      { type: "text", value: "Fixed " },
      { type: "jira", key: "ABC-123", url: "https://acme.atlassian.net/browse/ABC-123" },
      { type: "text", value: " and (" },
      { type: "jira", key: "XYZ-9", url: "https://acme.atlassian.net/browse/XYZ-9" },
      { type: "text", value: ")." },
    ]);
  });

  it("leaves keys without a URL when there is no base URL", () => {
    expect(toSegments("ABC-1 done")).toEqual([
      { type: "jira", key: "ABC-1" },
      { type: "text", value: " done" },
    ]);
    expect(toSegments("ABC-1", null)).toEqual([{ type: "jira", key: "ABC-1" }]);
  });

  it("trims trailing slashes from the base URL", () => {
    expect(toSegments("ABC-1", "https://acme.atlassian.net//")).toEqual([
      { type: "jira", key: "ABC-1", url: "https://acme.atlassian.net/browse/ABC-1" },
    ]);
  });

  it.each(["http://acme.atlassian.net", "javascript:alert(1)", "acme.atlassian.net", "https://"])(
    "never builds a link from the non-https base %j",
    (base) => {
      expect(toSegments("ABC-1", base)).toEqual([{ type: "jira", key: "ABC-1" }]);
    },
  );

  it("keeps HTML and line breaks as plain text", () => {
    const text = '<img src=x onerror="alert(1)">\nABC-1';
    expect(toSegments(text)).toEqual([
      { type: "text", value: '<img src=x onerror="alert(1)">\n' },
      { type: "jira", key: "ABC-1" },
    ]);
  });

  it("returns a single text segment when there are no keys, and nothing for empty text", () => {
    expect(toSegments("plain text")).toEqual([{ type: "text", value: "plain text" }]);
    expect(toSegments("")).toEqual([]);
  });

  it("joins back into the original text", () => {
    const text = "A ABC-1 B ABC-1 C (XY-22)";
    const joined = toSegments(text, "https://x.atlassian.net")
      .map((segment) => (segment.type === "text" ? segment.value : segment.key))
      .join("");
    expect(joined).toBe(text);
  });
});

describe("minutesPerTicket", () => {
  it("gives all of an entry's minutes to its only key", () => {
    expect(minutesPerTicket([{ minutes: 60, description: "ABC-1 work" }])).toEqual([
      { key: "ABC-1", minutes: 60 },
    ]);
  });

  it("splits an entry with 2 keys evenly", () => {
    expect(minutesPerTicket([{ minutes: 60, description: "ABC-1 and ABC-2" }])).toEqual([
      { key: "ABC-1", minutes: 30 },
      { key: "ABC-2", minutes: 30 },
    ]);
  });

  it("puts entries without keys under null (Sin ticket)", () => {
    expect(minutesPerTicket([{ minutes: 45, description: "meeting" }])).toEqual([{ key: null, minutes: 45 }]);
  });

  it("splits in whole minutes that add up to the entry", () => {
    expect(minutesPerTicket([{ minutes: 15, description: "ABC-1 ABC-2" }])).toEqual([
      { key: "ABC-1", minutes: 8 },
      { key: "ABC-2", minutes: 7 },
    ]);
    const split = minutesPerTicket([{ minutes: 60, description: "A1-1 A1-2 A1-3 A1-4 A1-5 A1-6 A1-7" }]);
    expect(split.reduce((sum, item) => sum + item.minutes, 0)).toBe(60);
    expect(split.map((item) => item.minutes)).toEqual([9, 9, 9, 9, 8, 8, 8]);
  });

  it("counts a key repeated in one entry once", () => {
    expect(minutesPerTicket([{ minutes: 30, description: "ABC-1 … ABC-1" }])).toEqual([
      { key: "ABC-1", minutes: 30 },
    ]);
  });

  it("adds up across entries and sorts by minutes, descending", () => {
    const result = minutesPerTicket([
      { minutes: 60, description: "ABC-140 review" },
      { minutes: 120, description: "ABC-123" },
      { minutes: 60, description: "standup" },
      { minutes: 240, description: "ABC-123 again" },
      { minutes: 60, description: "ABC-123 and ABC-140" },
      { minutes: 60, description: "ABC-140" },
    ]);
    expect(result).toEqual([
      { key: "ABC-123", minutes: 390 },
      { key: "ABC-140", minutes: 150 },
      { key: null, minutes: 60 },
    ]);
    expect(result.reduce((sum, item) => sum + item.minutes, 0)).toBe(600);
  });

  it("keeps first-appearance order for ties", () => {
    expect(
      minutesPerTicket([
        { minutes: 30, description: "no key" },
        { minutes: 30, description: "XYZ-1" },
        { minutes: 30, description: "ABC-1" },
      ]).map((item) => item.key),
    ).toEqual([null, "XYZ-1", "ABC-1"]);
  });

  it("returns an empty list for no entries", () => {
    expect(minutesPerTicket([])).toEqual([]);
  });

  it("rejects invalid minutes", () => {
    expect(() => minutesPerTicket([{ minutes: -15, description: "ABC-1" }])).toThrow(RangeError);
  });
});
