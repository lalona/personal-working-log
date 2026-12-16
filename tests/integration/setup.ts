import { afterAll, beforeEach } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, db } from "@/db/client";
import { assertTestDatabase } from "./test-env";

/** Every table except Drizzle's own migrations table. */
async function truncateAll(): Promise<void> {
  const rows = await db.execute<{ tablename: string }>(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  if (rows.length === 0) return;
  const tables = rows.map(({ tablename }) => `"public"."${tablename}"`).join(", ");
  await db.execute(sql.raw(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`));
}

assertTestDatabase(process.env.DATABASE_URL ?? "");

beforeEach(async () => {
  await truncateAll();
});

afterAll(async () => {
  await closeDb();
});
