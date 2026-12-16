/** Runs once when the server starts: fail fast if the environment is invalid. */
export async function register() {
  const { getEnv } = await import("@/env");
  getEnv();
}
