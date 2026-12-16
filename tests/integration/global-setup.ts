import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { assertTestDatabase, TEST_DATABASE_URL } from "./test-env";

/** Runs once per test run: rebuilds the test database from the migrations. */
export default async function setup(): Promise<void> {
  assertTestDatabase(TEST_DATABASE_URL);
  const sql = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(
      "DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
    );
    await migrate(drizzle({ client: sql }), { migrationsFolder: "src/db/migrations" });
  } finally {
    await sql.end();
  }
}
