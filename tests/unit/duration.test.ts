import { describe, expect, it } from "vitest";
import { formatDuration, minutesBetween, roundToQuarter, toDecimalHours } from "@/domain/duration";

describe("roundToQuarter", () => {
  it.each([
    [67, 60], // 1 h 07 → 1 h
    [68, 75], // 1 h 08 → 1 h 15
    [5, 15], // never below 15
    [22, 15],
    [23, 30],
    [0, 15],
    [7, 15],
    [8, 15],
    [15, 15],
    [30, 30],
    [52, 45],
    [53, 60],
    [480, 480],
  ])("%i min → %i min", (input, expected) => {
    expect(roundToQuarter(input)).toBe(expected);
  });

  it.each([-1, 1.5, Number.NaN])("rejects %s", (input) => {
    expect(() => roundToQuarter(input)).toThrow(RangeError);
  });
});

describe("minutesBetween", () => {
  it("returns the exact minutes", () => {
    expect(minutesBetween("09:00", "10:08")).toBe(68);
    expect(minutesBetween("00:00", "23:59")).toBe(1439);
    expect(minutesBetween("13:45", "14:00")).toBe(15);
  });

  it("throws when end is not after start", () => {
    expect(() => minutesBetween("10:00", "10:00")).toThrow(RangeError);
    expect(() => minutesBetween("10:00", "09:59")).toThrow(RangeError);
  });

  it.each(["9:00", "24:00", "10:60", "10:00:00", "", "ab:cd"])("rejects the invalid time %j", (value) => {
    expect(() => minutesBetween(value, "23:00")).toThrow(RangeError);
  });

  it("works together with roundToQuarter", () => {
    expect(roundToQuarter(minutesBetween("09:00", "10:07"))).toBe(60);
    expect(roundToQuarter(minutesBetween("09:00", "10:08"))).toBe(75);
  });
});

describe("formatDuration", () => {
  it.each([
    [75, "1 h 15 min"],
    [68, "1 h 08 min"],
    [61, "1 h 01 min"],
    [45, "45 min"],
    [120, "2 h"],
    [15, "15 min"],
    [0, "0 min"],
    [735, "12 h 15 min"],
  ])("%i → %s", (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });

  it("rejects negative or fractional minutes", () => {
    expect(() => formatDuration(-15)).toThrow(RangeError);
    expect(() => formatDuration(7.5)).toThrow(RangeError);
  });
});

describe("toDecimalHours", () => {
  it.each([
    [735, "12.25"],
    [15, "0.25"],
    [30, "0.50"],
    [45, "0.75"],
    [60, "1.00"],
    [0, "0.00"],
    [1, "0.02"], // 0.01666… rounds half up
    [20, "0.33"],
    [40, "0.67"],
  ])("%i → %s", (input, expected) => {
    expect(toDecimalHours(input)).toBe(expected);
  });

  it("rejects negative minutes", () => {
    expect(() => toDecimalHours(-1)).toThrow(RangeError);
  });
});
