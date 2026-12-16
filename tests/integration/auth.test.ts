import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { eq, like, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { session, user, verification } from "@/db/schema";
import { auth } from "@/lib/auth";
import { consoleOutbox } from "@/lib/mailer";
import { listDevices, signOutDevice, signOutOtherDevices } from "@/server/devices";
import { ensureOwnerUser } from "@/server/owner";

const BASE = "http://localhost:3000";
const OWNER = "owner@example.com";

/** Each test uses its own IP so the rate limiter never mixes tests. */
let ip = "";

function call(path: string, init: RequestInit & { cookie?: string } = {}): Promise<Response> {
  const url = path.startsWith("http") ? path : `${BASE}/api/auth${path}`;
  return auth.handler(
    new Request(url, {
      ...init,
      redirect: "manual",
      headers: {
        origin: BASE,
        "content-type": "application/json",
        "x-forwarded-for": ip,
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36",
        ...(init.cookie ? { cookie: init.cookie } : {}),
      },
    }),
  );
}

function requestLink(email: string): Promise<Response> {
  return call("/sign-in/magic-link", {
    method: "POST",
    body: JSON.stringify({ email, callbackURL: "/horas", errorCallbackURL: "/login" }),
  });
}

/** Requests a link for the owner and returns the URL from the captured email. */
async function ownerLink(): Promise<string> {
  const response = await requestLink(OWNER);
  expect(response.status).toBe(200);
  const url = consoleOutbox.at(-1)?.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error("no magic link email");
  return url;
}

/** Opens a magic link like a browser would. Returns the redirect and the session cookie. */
async function openLink(url: string): Promise<{ location: string; cookie: string | null }> {
  const response = await call(url);
  expect(response.status).toBe(302);
  const setCookie = response.headers.getSetCookie().find((value) => value.includes("session_token="));
  return { location: response.headers.get("location") ?? "", cookie: setCookie?.split(";")[0] ?? null };
}

async function signIn(): Promise<string> {
  const { cookie } = await openLink(await ownerLink());
  if (!cookie) throw new Error("no session cookie");
  return cookie;
}

async function currentSession(cookie: string) {
  const response = await call("/get-session", { cookie });
  return (await response.json()) as { session: { id: string; expiresAt: string } } | null;
}

beforeEach(async () => {
  consoleOutbox.length = 0;
  ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  await ensureOwnerUser(OWNER);
});

describe("magic link login", () => {
  it("emails the owner a Spanish link that signs them in and redirects to /horas", async () => {
    const url = await ownerLink();
    const email = consoleOutbox.at(-1);
    expect(email).toMatchObject({ to: OWNER, subject: "Tu enlace para entrar al registro de horas" });
    expect(email?.text).toContain("vence en 15 minutos");
    expect(url).toMatch(/^http:\/\/localhost:3000\/api\/auth\/magic-link\/verify\?token=/);

    const { location, cookie } = await openLink(url);
    expect(location).toBe(`${BASE}/horas`);
    expect(cookie).toMatch(/session_token=/);
    expect(await currentSession(cookie!)).not.toBeNull();
  });

  it("matches the owner's email case-insensitively", async () => {
    await requestLink("  Owner@Example.COM ".trim());
    expect(consoleOutbox).toHaveLength(1);
  });

  it("answers the same for any other email, but sends nothing and creates no user", async () => {
    const response = await requestLink("stranger@example.com");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: true });
    expect(consoleOutbox).toHaveLength(0);
    expect(await db.select().from(user).where(eq(user.email, "stranger@example.com"))).toHaveLength(0);
  });

  it("stores the link hashed, valid for 15 minutes", async () => {
    const url = await ownerLink();
    const token = new URL(url).searchParams.get("token");
    const [row] = await db.select().from(verification).where(like(verification.identifier, "magic-link:%"));
    expect(row?.identifier).not.toContain(token);
    const minutes = (row!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it("works only once", async () => {
    const url = await ownerLink();
    await openLink(url);
    const second = await openLink(url);
    expect(second.cookie).toBeNull();
    expect(second.location).toBe(`${BASE}/login?error=INVALID_TOKEN`);
  });

  it("rejects an expired link", async () => {
    const url = await ownerLink();
    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    const result = await openLink(url);
    expect(result.cookie).toBeNull();
    expect(result.location).toBe(`${BASE}/login?error=INVALID_TOKEN`);
  });

  it("rate-limits link requests: 5 per minute", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await requestLink("stranger@example.com")).status).toBe(200);
    }
    expect((await requestLink(OWNER)).status).toBe(429);
    expect(consoleOutbox).toHaveLength(0);
  });

  it("keeps each device signed in for 90 days", async () => {
    const cookie = await signIn();
    const current = await currentSession(cookie);
    const days = (new Date(current!.session.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89.9);
    expect(days).toBeLessThanOrEqual(90);
  });

  it("renews the 90 days when the device is used after a day", async () => {
    const cookie = await signIn();
    const sessionId = (await currentSession(cookie))!.session.id;
    // Pretend the session was last renewed 2 days ago.
    await db
      .update(session)
      .set({ expiresAt: sql`now() + interval '88 days'` })
      .where(eq(session.id, sessionId));

    const response = await call("/get-session", { cookie });
    expect(response.headers.getSetCookie().some((value) => value.includes("session_token="))).toBe(true);
    const [row] = await db.select().from(session).where(eq(session.id, sessionId));
    const days = (row!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89.9);
  });
});

describe("devices", () => {
  it("lists both devices and signs one out from the other", async () => {
    const laptop = await signIn();
    const phone = await signIn();
    const owner = await ensureOwnerUser(OWNER);
    const laptopId = (await currentSession(laptop))!.session.id;
    const phoneId = (await currentSession(phone))!.session.id;

    const devices = await listDevices(owner.id, phoneId);
    expect(devices).toHaveLength(2);
    expect(devices.find((device) => device.isCurrent)?.sessionId).toBe(phoneId);

    await signOutDevice(owner.id, laptopId);
    expect(await currentSession(laptop)).toBeNull();
    expect(await currentSession(phone)).not.toBeNull();
  });

  it("signs out every other device", async () => {
    const a = await signIn();
    const b = await signIn();
    const c = await signIn();
    const owner = await ensureOwnerUser(OWNER);
    const cId = (await currentSession(c))!.session.id;

    expect(await signOutOtherDevices(owner.id, cId)).toBe(2);
    expect(await currentSession(a)).toBeNull();
    expect(await currentSession(b)).toBeNull();
    expect(await currentSession(c)).not.toBeNull();
  });

  it("never signs out another user's session", async () => {
    const cookie = await signIn();
    const sessionId = (await currentSession(cookie))!.session.id;
    await signOutDevice(randomUUID(), sessionId);
    await signOutOtherDevices(randomUUID(), "none");
    expect(await currentSession(cookie)).not.toBeNull();
  });
});

describe("ensureOwnerUser", () => {
  it("creates the owner once, lowercased and verified", async () => {
    const again = await ensureOwnerUser(" OWNER@example.com ");
    expect(again.created).toBe(false);
    const rows = await db.select().from(user);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: OWNER, emailVerified: true });
  });
});
