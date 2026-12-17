import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:3000";
const ownerState = "playwright/.auth/owner.json";

/**
 * Login is rate-limited per IP (5 magic link requests a minute). Each project gets its own
 * random client IP per run, so repeated runs and parallel projects don't share a counter.
 */
function clientIp() {
  const part = () => Math.floor(Math.random() * 254) + 1;
  return { "x-forwarded-for": `10.${part()}.${part()}.${part()}` };
}

/**
 * The app under test never sends real email: it always uses Mailpit (from docker-compose.yml
 * locally, a service in CI), whatever MAIL_TRANSPORT says in .env. Reports are emailed to
 * their reviewer, so a test that sends one would otherwise reach a real inbox, and the
 * golden path reads the login link, the report email and the owner's notification there.
 * A server you started yourself is reused as is, so stop your own `pnpm dev` first.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Every test shares one server: under the full parallel suite, a save plus refresh can
  // take longer than the default 5 s.
  expect: { timeout: 10_000 },
  // The tests are bound by that one server, not by the browser: more workers only add
  // contention and flaky timeouts.
  workers: 4,
  use: {
    baseURL,
    locale: "es-MX",
    trace: "on-first-retry",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: { extraHTTPHeaders: clientIp() } },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], storageState: ownerState, extraHTTPHeaders: clientIp() },
      dependencies: ["setup"],
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], storageState: ownerState, extraHTTPHeaders: clientIp() },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // A production build, as in CI: `pnpm dev` compiles each route on first use, and under
    // the full parallel suite that made tests time out at random.
    command: "pnpm build && pnpm start",
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Variables already set win over .env in Next.js, so this overrides MAIL_TRANSPORT.
    env: { MAIL_TRANSPORT: "mailpit" },
  },
});
