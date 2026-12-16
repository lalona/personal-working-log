import { describe, expect, it } from "vitest";
import {
  clientInputSchema,
  isValidTimeZone,
  parseEntryForm,
  parseForm,
  parseJiraBaseUrl,
  parsePercent,
  parseRateUsd,
  settingsInputSchema,
} from "@/domain/forms";

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("parseRateUsd", () => {
  it.each([
    ["40", "40.00"],
    ["40.5", "40.50"],
    ["35.55", "35.55"],
    [" 1,200.00 ", "1200.00"],
    ["0.01", "0.01"],
    ["007", "7.00"],
    ["99999999.99", "99999999.99"],
  ])("%j → %s", (input, expected) => {
    expect(parseRateUsd(input)).toBe(expected);
  });

  it.each(["", "0", "0.00", "-5", "40.555", "abc", "1e3", "40.", ".5", "123456789", "$40"])(
    "rejects %j",
    (input) => {
      expect(parseRateUsd(input)).toBeNull();
    },
  );
});

describe("parsePercent", () => {
  it.each([
    ["16", "16.00"],
    ["0", "0.00"],
    ["100", "100.00"],
    ["8.5", "8.50"],
    ["16.00", "16.00"],
  ])("%j → %s", (input, expected) => {
    expect(parsePercent(input)).toBe(expected);
  });

  it.each(["", "-1", "100.01", "101", "16.555", "1000", "abc", "16%"])("rejects %j", (input) => {
    expect(parsePercent(input)).toBeNull();
  });
});

describe("parseJiraBaseUrl", () => {
  it.each([
    ["https://acme.atlassian.net", "https://acme.atlassian.net"],
    ["https://acme.atlassian.net/", "https://acme.atlassian.net"],
    ["  https://ACME.atlassian.net//  ", "https://acme.atlassian.net"],
    ["https://jira.example.com/jira/", "https://jira.example.com/jira"],
    ["https://acme.atlassian.net/?x=1#top", "https://acme.atlassian.net"],
  ])("%j → %s", (input, expected) => {
    expect(parseJiraBaseUrl(input)).toBe(expected);
  });

  it("treats an empty value as no Jira URL", () => {
    expect(parseJiraBaseUrl("")).toBeNull();
    expect(parseJiraBaseUrl("   ")).toBeNull();
  });

  it.each([
    "http://acme.atlassian.net",
    "acme.atlassian.net",
    "javascript:alert(1)",
    "ftp://acme.atlassian.net",
    "https://user:pass@acme.atlassian.net",
    "https://",
  ])("rejects %j", (input) => {
    expect(parseJiraBaseUrl(input)).toBeUndefined();
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA names", () => {
    expect(isValidTimeZone("America/Denver")).toBe(true);
    expect(isValidTimeZone("America/Mexico_City")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});

const validClient = {
  name: "Acme",
  reviewerName: "Ana Revisora",
  reviewerEmail: "ana@acme.example",
  rateUsd: "40",
  ivaPercent: "16",
  emailLanguage: "es",
  jiraBaseUrl: "https://acme.atlassian.net/",
};

describe("client form", () => {
  it("normalizes valid input", () => {
    const result = parseForm(clientInputSchema, formData({ ...validClient, name: "  Acme  " }));
    expect(result).toEqual({
      ok: true,
      data: {
        name: "Acme",
        reviewerName: "Ana Revisora",
        reviewerEmail: "ana@acme.example",
        rateUsd: "40.00",
        ivaPercent: "16.00",
        emailLanguage: "es",
        jiraBaseUrl: "https://acme.atlassian.net",
      },
    });
  });

  it("allows no Jira URL", () => {
    const result = parseForm(clientInputSchema, formData({ ...validClient, jiraBaseUrl: "" }));
    expect(result.ok && result.data.jiraBaseUrl).toBeNull();
  });

  it("returns one error key per invalid field", () => {
    const result = parseForm(
      clientInputSchema,
      formData({
        name: "",
        reviewerName: "x".repeat(121),
        reviewerEmail: "not-an-email",
        rateUsd: "0",
        ivaPercent: "120",
        emailLanguage: "fr",
        jiraBaseUrl: "http://acme.atlassian.net",
      }),
    );
    expect(result).toEqual({
      ok: false,
      fieldErrors: {
        name: "required",
        reviewerName: "tooLong",
        reviewerEmail: "email",
        rateUsd: "rate",
        ivaPercent: "iva",
        emailLanguage: "language",
        jiraBaseUrl: "jiraUrl",
      },
    });
  });

  it("says 'required' for missing fields", () => {
    const result = parseForm(clientInputSchema, new FormData());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toMatchObject({
        name: "required",
        reviewerEmail: "required",
        rateUsd: "required",
        ivaPercent: "required",
      });
      expect(result.fieldErrors.jiraBaseUrl).toBeUndefined();
    }
  });
});

describe("settings form", () => {
  const valid = {
    ownerName: "Eduardo",
    defaultIvaPercent: "16",
    reminderAfterDays: "3",
    timezone: "America/Denver",
  };

  it("normalizes valid input", () => {
    expect(parseForm(settingsInputSchema, formData(valid))).toEqual({
      ok: true,
      data: {
        ownerName: "Eduardo",
        defaultIvaPercent: "16.00",
        reminderAfterDays: 3,
        timezone: "America/Denver",
      },
    });
  });

  it.each(["0", "61", "2.5", "-1", "abc", "100"])("rejects %j reminder days", (reminderAfterDays) => {
    const result = parseForm(settingsInputSchema, formData({ ...valid, reminderAfterDays }));
    expect(result).toEqual({ ok: false, fieldErrors: { reminderAfterDays: "reminderDays" } });
  });

  it("rejects an unknown time zone and a missing name", () => {
    const result = parseForm(
      settingsInputSchema,
      formData({ ...valid, ownerName: " ", timezone: "Nowhere/City" }),
    );
    expect(result).toEqual({ ok: false, fieldErrors: { ownerName: "required", timezone: "timezone" } });
  });
});

describe("entry form", () => {
  const clientId = "3f2b8c1e-6a4d-4e8f-9b7a-1c2d3e4f5a6b";
  const base = { clientId, workDate: "2026-12-16", description: "  ABC-1 revisión  " };

  it("accepts a duration in 15-minute chunks", () => {
    expect(parseEntryForm(formData({ ...base, mode: "duration", minutes: "75" }))).toEqual({
      ok: true,
      data: {
        clientId,
        workDate: "2026-12-16",
        minutes: 75,
        startTime: null,
        endTime: null,
        description: "ABC-1 revisión",
      },
    });
  });

  it.each(["0", "10", "20", "-15", "1.5", "", "abc", "1455"])("rejects %j minutes", (minutes) => {
    expect(parseEntryForm(formData({ ...base, mode: "duration", minutes }))).toEqual({
      ok: false,
      fieldErrors: { minutes: "minutes" },
    });
  });

  it("ignores start and end times in duration mode", () => {
    const result = parseEntryForm(
      formData({ ...base, mode: "duration", minutes: "30", startTime: "09:00", endTime: "x" }),
    );
    expect(result).toMatchObject({ ok: true, data: { minutes: 30, startTime: null, endTime: null } });
  });

  it.each([
    ["09:00", "10:07", 60],
    ["09:00", "10:08", 75],
    ["09:00", "09:05", 15],
    ["13:45", "14:00", 15],
  ])("rounds %s–%s to %i minutes and keeps the times", (startTime, endTime, minutes) => {
    expect(parseEntryForm(formData({ ...base, mode: "range", startTime, endTime }))).toEqual({
      ok: true,
      data: { clientId, workDate: "2026-12-16", minutes, startTime, endTime, description: "ABC-1 revisión" },
    });
  });

  it("needs end after start, and valid times", () => {
    expect(
      parseEntryForm(formData({ ...base, mode: "range", startTime: "10:00", endTime: "10:00" })),
    ).toEqual({
      ok: false,
      fieldErrors: { endTime: "timeRange" },
    });
    expect(parseEntryForm(formData({ ...base, mode: "range", startTime: "25:00", endTime: "" }))).toEqual({
      ok: false,
      fieldErrors: { startTime: "time", endTime: "required" },
    });
  });

  it("reports every invalid base field", () => {
    expect(
      parseEntryForm(
        formData({
          clientId: "nope",
          workDate: "2026-02-30",
          description: " ",
          mode: "duration",
          minutes: "15",
        }),
      ),
    ).toEqual({
      ok: false,
      fieldErrors: { clientId: "client", workDate: "date", description: "required" },
    });
    expect(parseEntryForm(formData({ ...base, clientId: "", mode: "duration", minutes: "15" }))).toEqual({
      ok: false,
      fieldErrors: { clientId: "client" },
    });
  });

  it("rejects an unknown mode", () => {
    expect(parseEntryForm(formData({ ...base, mode: "chunks" }))).toEqual({
      ok: false,
      fieldErrors: { mode: "required" },
    });
  });

  it("rejects descriptions over 2000 characters", () => {
    const result = parseEntryForm(
      formData({ ...base, mode: "duration", minutes: "15", description: "x".repeat(2001) }),
    );
    expect(result).toEqual({ ok: false, fieldErrors: { description: "tooLong" } });
  });
});
