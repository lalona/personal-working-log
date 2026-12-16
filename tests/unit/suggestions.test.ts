import { describe, expect, it } from "vitest";
import {
  applyKeySuggestion,
  jiraKeysFrom,
  normalizeForSearch,
  suggestDescriptions,
  suggestJiraKeys,
} from "@/domain/suggestions";

describe("normalizeForSearch", () => {
  it("lowercases, strips accents and collapses spaces", () => {
    expect(normalizeForSearch("  Revisión  de\nCÓDIGO ")).toBe("revision de codigo");
  });
});

describe("suggestDescriptions", () => {
  const history = [
    "Revisión de código ABC-12",
    "Daily y planeación",
    "Code review del módulo de pagos",
    "revisión de código ABC-12",
    "Despliegue a producción",
  ];

  it("needs at least 2 characters", () => {
    expect(suggestDescriptions(history, "")).toEqual([]);
    expect(suggestDescriptions(history, " r ")).toEqual([]);
  });

  it("matches without case or accents, prefixes first, keeping recency order", () => {
    expect(suggestDescriptions(history, "revision")).toEqual([
      "Revisión de código ABC-12",
      "revisión de código ABC-12",
    ]);
    expect(suggestDescriptions(history, "de")).toEqual([
      "Despliegue a producción",
      "Revisión de código ABC-12",
      "Code review del módulo de pagos",
      "revisión de código ABC-12",
    ]);
  });

  it("drops repeats, exact matches, and respects the limit", () => {
    expect(suggestDescriptions(["Daily", "Daily", "Daily sync"], "daily")).toEqual(["Daily sync"]);
    expect(suggestDescriptions(history, "o", 2)).toEqual([]);
    expect(suggestDescriptions(history, "de", 2)).toHaveLength(2);
  });
});

describe("jiraKeysFrom", () => {
  it("collects keys without repeats, in order", () => {
    expect(jiraKeysFrom(["ABC-12 y ABC-7", "nada", "XYZ-1, ABC-12"])).toEqual(["ABC-12", "ABC-7", "XYZ-1"]);
  });
});

describe("suggestJiraKeys", () => {
  const keys = ["ABC-123", "ABC-12", "ABD-4", "XYZ-9"];

  it("completes the word at the end, ignoring case", () => {
    expect(suggestJiraKeys(keys, "Revisé ab")).toEqual(["ABC-123", "ABC-12", "ABD-4"]);
    expect(suggestJiraKeys(keys, "abc-")).toEqual(["ABC-123", "ABC-12"]);
    expect(suggestJiraKeys(keys, "Fix abc-12")).toEqual(["ABC-123"]);
    expect(suggestJiraKeys(keys, "x")).toEqual([]);
  });

  it("suggests nothing after a space, for other words, or for a complete key", () => {
    expect(suggestJiraKeys(keys, "ABC ")).toEqual([]);
    expect(suggestJiraKeys(keys, "hola")).toEqual([]);
    expect(suggestJiraKeys(["ABC-12"], "ABC-12")).toEqual([]);
    expect(suggestJiraKeys(keys, "a.b")).toEqual([]);
  });

  it("respects the limit", () => {
    expect(suggestJiraKeys(keys, "ab", 1)).toEqual(["ABC-123"]);
  });
});

describe("applyKeySuggestion", () => {
  it("replaces the word being typed and adds a space", () => {
    expect(applyKeySuggestion("Revisé abc-1", "ABC-123")).toBe("Revisé ABC-123 ");
    expect(applyKeySuggestion("ab", "ABD-4")).toBe("ABD-4 ");
    expect(applyKeySuggestion("Línea 1\nxy", "XYZ-9")).toBe("Línea 1\nXYZ-9 ");
  });

  it("appends when nothing is being typed", () => {
    expect(applyKeySuggestion("Hecho: ", "ABC-12")).toBe("Hecho: ABC-12 ");
  });
});
