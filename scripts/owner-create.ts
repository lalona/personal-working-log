/**
 * Creates the owner's user for OWNER_EMAIL (sign-up is disabled, so this is required once
 * per database). Safe to run again. Usage: `pnpm owner:create`.
 */
import { closeDb } from "../src/db/client";
import { getEnv } from "../src/env";
import { ensureOwnerUser } from "../src/server/owner";

async function main(): Promise<void> {
  const { OWNER_EMAIL } = getEnv();
  const { created } = await ensureOwnerUser(OWNER_EMAIL);
  console.log(created ? "Owner user created." : "Owner user already exists.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
