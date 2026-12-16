import { describe, expect, it } from "vitest";
import { parseManualFxRate } from "@/domain/fx-rate";

describe("parseManualFxRate", () => {
  it.each([
    ["18.4930", "18.4930"],
    ["18.5", "18.5000"],
    [" 18 ", "18.0000"],
    ["18,49", "18.4900"],
    ["999999.9999", "999999.9999"],
  ])("reads %j as %s", (input, expected) => {
    expect(parseManualFxRate(input)).toBe(expected);
  });

  it.each(["", "abc", "0", "0.0000", "-18.49", "18.49301", "1,018.49", "1000000", "18.", ".5", "18.4.9"])(
    "rejects %j",
    (input) => {
      expect(parseManualFxRate(input)).toBeNull();
    },
  );
});
