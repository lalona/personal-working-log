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

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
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
    command: process.env.CI ? "pnpm build && pnpm start" : "pnpm dev",
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
