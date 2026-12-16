/** The integration tests' database: `pwl_test` from docker-compose.yml, or TEST_DATABASE_URL. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://pwl:pwl@localhost:5432/pwl_test";

/** Environment for the integration tests: a full, valid env pointing at the test database. */
export const testEnv = {
  DATABASE_URL: TEST_DATABASE_URL,
  APP_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "integration-test-secret-integration-test-secret",
  OWNER_EMAIL: "owner@example.com",
  MAIL_TRANSPORT: "console",
  FX_PROVIDER: "fake",
  CRON_SECRET: "integration-test-cron-secret",
};

/** The tests wipe their database, so never let them point at one whose name doesn't end in _test. */
export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_test")) {
    throw new Error(`Integration tests need a database whose name ends in _test, got "${name}"`);
  }
}
