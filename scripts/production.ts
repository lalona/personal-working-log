/**
 * Runs a database command against production, without touching `.env` (which stays on the
 * local Docker database). Usage:
 *
 *   pnpm prod migrate        # pnpm db:migrate against production
 *   pnpm prod owner:create   # pnpm owner:create against production
 *
 * The production connection string lives in `.env.production.local` (git-ignored), as
 * `DATABASE_URL=...`. Every variable in that file overrides `.env` for the command. It shows
 * the target and asks for confirmation; `--yes` skips the question.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseEnv } from "node:util";

const FILE = ".env.production.local";
const COMMANDS = { migrate: "db:migrate", "owner:create": "owner:create" } as const;

async function main(): Promise<number> {
  const [name, ...flags] = process.argv.slice(2);
  if (!name || !(name in COMMANDS)) {
    console.error(`Usage: pnpm prod <${Object.keys(COMMANDS).join("|")}> [--yes]`);
    return 1;
  }
  if (!existsSync(FILE)) {
    console.error(`${FILE} not found. Create it with the production DATABASE_URL (from Neon).`);
    return 1;
  }
  const overrides = parseEnv(readFileSync(FILE, "utf8"));
  const url = overrides.DATABASE_URL;
  if (!url) {
    console.error(`${FILE} has no DATABASE_URL.`);
    return 1;
  }
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    console.error(`DATABASE_URL in ${FILE} is not a valid URL.`);
    return 1;
  }
  if (["localhost", "127.0.0.1", "::1"].includes(target.hostname)) {
    console.error(`DATABASE_URL in ${FILE} points at ${target.hostname}, not production.`);
    return 1;
  }

  // Never print the password: only the host and database name.
  console.log(`Production database: ${target.hostname}${target.pathname}`);
  console.log(`Command: pnpm ${COMMANDS[name as keyof typeof COMMANDS]}`);
  if (!flags.includes("--yes")) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question("Run it against production? Type yes to continue: ");
    prompt.close();
    if (answer.trim().toLowerCase() !== "yes") {
      console.log("Cancelled.");
      return 1;
    }
  }

  // Variables already set win over .env, so these reach the command as they are.
  // One fixed string from COMMANDS: nothing typed by the user reaches the shell.
  const result = spawnSync(`pnpm ${COMMANDS[name as keyof typeof COMMANDS]}`, {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, ...overrides },
  });
  return result.status ?? 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
