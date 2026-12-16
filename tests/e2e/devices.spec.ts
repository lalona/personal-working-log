import { expect, test, type Browser } from "@playwright/test";
import { createOwnerMagicLink } from "./helpers/owner-link";

// The laptop gets a user agent no other session uses, so the phone can pick its session
// without touching the owner session the other tests share (they run in parallel).
const LAPTOP_UA =
  "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0";

/** A new browser (no shared cookies) signed in as the owner. */
async function signedInBrowser(browser: Browser, userAgent?: string) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, userAgent });
  const page = await context.newPage();
  await page.goto(await createOwnerMagicLink());
  await expect(page).toHaveURL(/\/horas$/);
  return { context, page };
}

test("signing out one device from another", async ({ browser }, testInfo) => {
  // Creates and removes sessions, so it runs in one project only: run in parallel with
  // itself, the "other most recent device" could be the other copy's session.
  test.skip(testInfo.project.name !== "desktop", "Runs once, in the desktop project");

  const laptop = await signedInBrowser(browser, LAPTOP_UA);
  const phone = await signedInBrowser(browser);

  // Both stay signed in.
  await laptop.page.goto("/reportes");
  await expect(laptop.page.getByRole("heading", { level: 1, name: "Reportes" })).toBeVisible();

  // The phone signs the laptop out. Most recent first, so a leftover laptop session
  // from an earlier failed run can't come before this one.
  await phone.page.goto("/ajustes/dispositivos");
  await expect(phone.page.getByText("Este dispositivo")).toBeVisible();
  const laptops = phone.page
    .getByRole("listitem")
    .filter({ hasText: "Opera" })
    .filter({ hasText: "ChromeOS" });
  const countBefore = await laptops.count();
  expect(countBefore).toBeGreaterThan(0);
  await laptops.first().getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(laptops).toHaveCount(countBefore - 1);

  // The laptop is back at the login page; the phone is still signed in.
  await laptop.page.goto("/horas");
  await expect(laptop.page).toHaveURL(/\/login$/);
  await phone.page.goto("/horas");
  await expect(phone.page.getByRole("heading", { level: 1, name: "Horas" })).toBeVisible();

  // Signing out this device clears its cookie.
  await phone.page.goto("/ajustes/dispositivos");
  await phone.page
    .getByRole("listitem")
    .filter({ has: phone.page.getByText("Este dispositivo") })
    .getByRole("button", { name: "Cerrar sesión" })
    .click();
  await expect(phone.page).toHaveURL(/\/login$/);
  await phone.page.goto("/horas");
  await expect(phone.page).toHaveURL(/\/login$/);

  await laptop.context.close();
  await phone.context.close();
});
