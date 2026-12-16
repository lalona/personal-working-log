/**
 * Creates a real magic link for the owner, the way the login form does, and returns its URL.
 * Runs Better Auth in the test process against the dev database (from .env), and reads the
 * link from this process's outbox.
 */
export async function createOwnerMagicLink(): Promise<string> {
  try {
    process.loadEnvFile(".env");
  } catch {
    // CI sets the variables directly.
  }
  const { getEnv } = await import("@/env");
  const { ensureOwnerUser } = await import("@/server/owner");
  const { auth } = await import("@/lib/auth");
  const { magicLinkOutbox } = await import("@/lib/auth-email");

  const { OWNER_EMAIL } = getEnv();
  await ensureOwnerUser(OWNER_EMAIL);
  await auth.api.signInMagicLink({
    body: { email: OWNER_EMAIL, callbackURL: "/horas", errorCallbackURL: "/login" },
    headers: new Headers(),
  });
  const url = magicLinkOutbox.at(-1)?.url;
  if (!url) throw new Error("No magic link was created");
  return url;
}
