import { defineConfig } from "drizzle-kit";

// drizzle-kit doesn't load .env by itself. Variables already set (CI, Vercel) win.
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file: rely on the process environment.
}

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: { url },
});
