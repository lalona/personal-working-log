import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { getEnv } from "@/env";
import { sendMagicLinkEmail } from "@/lib/auth-email";

const DAY = 60 * 60 * 24;

export const MAGIC_LINK_EXPIRES_IN_SECONDS = 15 * 60;
export const SESSION_EXPIRES_IN_SECONDS = 90 * DAY;

/** Only the owner can log in. Compared case-insensitively. */
export function isOwnerEmail(email: string): boolean {
  return email.trim().toLowerCase() === getEnv().OWNER_EMAIL.trim().toLowerCase();
}

const env = getEnv();

export const auth = betterAuth({
  appName: "Registro de horas",
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  session: {
    // Each device stays signed in for 90 days, and the 90 days restart with use
    // (at most once a day, when the client calls /api/auth/get-session).
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
    updateAge: DAY,
  },
  rateLimit: {
    enabled: true,
    // Stored in Postgres so the limits hold across serverless instances.
    storage: "database",
    window: 60,
    max: 100,
  },
  plugins: [
    magicLink({
      expiresIn: MAGIC_LINK_EXPIRES_IN_SECONDS,
      // The owner user is created by the seed or `pnpm owner:create`; nobody can sign up.
      disableSignUp: true,
      // A database leak doesn't expose usable login links.
      storeToken: "hashed",
      rateLimit: { window: 60, max: 5 },
      async sendMagicLink({ email, url }) {
        // Any other email gets the same "check your email" answer, so the owner's
        // address is never revealed, but no email is sent.
        if (!isOwnerEmail(email)) return;
        await sendMagicLinkEmail({ to: email, url });
      },
    }),
    // Must be last: lets server actions set and clear the session cookie.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
