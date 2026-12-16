import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/env";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

type Client = { sql: postgres.Sql; db: Db };

// Kept on globalThis so dev hot reloads don't open a new pool each time.
const globalForDb = globalThis as typeof globalThis & { __pwlDb?: Client };

function createClient(url: string): Client {
  const sql = postgres(url, {
    // Neon's pooled URL goes through PgBouncer in transaction mode, which doesn't
    // support prepared statements. Turning them off works the same locally.
    prepare: false,
    max: 5,
  });
  return { sql, db: drizzle({ client: sql, schema }) };
}

function getClient(): Client {
  globalForDb.__pwlDb ??= createClient(getEnv().DATABASE_URL);
  return globalForDb.__pwlDb;
}

/**
 * The app's database (Postgres via postgres.js: the local Docker database, or Neon's pooled
 * URL in production). The pool opens on first use, so importing this module (for example
 * during `next build`) never needs the environment.
 */
export const db: Db = new Proxy({} as Db, {
  get(_target, property) {
    const real = getClient().db;
    const value: unknown = Reflect.get(real, property, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
  has(_target, property) {
    return Reflect.has(getClient().db, property);
  },
});

/** Closes the pool. For scripts and tests; the app never needs it. */
export async function closeDb(): Promise<void> {
  const client = globalForDb.__pwlDb;
  globalForDb.__pwlDb = undefined;
  await client?.sql.end();
}
