import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/client";
import * as schema from "@/db/schema";

/**
 * Better Auth. Phase 2 only needs the adapter, so the CLI can generate the auth tables
 * (`pnpm auth:generate`). The magic link plugin and session settings come in Phase 3.
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
});
