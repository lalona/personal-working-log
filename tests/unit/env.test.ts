import { describe, expect, it } from "vitest";
import { parseEnv } from "@/env";

const valid = {
  DATABASE_URL: "postgres://pwl:pwl@localhost:5432/pwl",
  APP_URL: "http://localhost:3000/",
  BETTER_AUTH_SECRET: "x".repeat(32),
  OWNER_EMAIL: "owner@example.com",
  MAIL_TRANSPORT: "mailpit",
  FX_PROVIDER: "fake",
  CRON_SECRET: "y".repeat(16),
};

describe("parseEnv", () => {
  it("accepts a valid local environment and trims the APP_URL trailing slash", () => {
    const env = parseEnv(valid);
    expect(env.APP_URL).toBe("http://localhost:3000");
    expect(env.MAIL_TRANSPORT).toBe("mailpit");
  });

  it("treats empty strings as unset", () => {
    expect(() => parseEnv({ ...valid, GMAIL_USER: "", BANXICO_TOKEN: "" })).not.toThrow();
  });

  it("requires the Gmail settings when MAIL_TRANSPORT=smtp", () => {
    expect(() => parseEnv({ ...valid, MAIL_TRANSPORT: "smtp" })).toThrow(
      /GMAIL_USER[\s\S]*GMAIL_APP_PASSWORD/,
    );
  });

  it("removes the spaces Google shows in the app password", () => {
    const env = parseEnv({
      ...valid,
      MAIL_TRANSPORT: "smtp",
      GMAIL_USER: "me@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
    });
    expect(env.GMAIL_APP_PASSWORD).toBe("abcdefghijklmnop");
  });

  it("requires BANXICO_TOKEN when FX_PROVIDER=banxico", () => {
    expect(() => parseEnv({ ...valid, FX_PROVIDER: "banxico" })).toThrow(/BANXICO_TOKEN/);
  });

  it("rejects invalid values without echoing secrets", () => {
    const secret = "short-secret";
    let message = "";
    try {
      parseEnv({ ...valid, BETTER_AUTH_SECRET: secret, DATABASE_URL: "mysql://x" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/BETTER_AUTH_SECRET/);
    expect(message).toMatch(/DATABASE_URL/);
    expect(message).not.toContain(secret);
  });

  it("rejects unknown MAIL_TRANSPORT values", () => {
    expect(() => parseEnv({ ...valid, MAIL_TRANSPORT: "resend" })).toThrow(/MAIL_TRANSPORT/);
  });
});
