import { expect, test, type Browser } from "@playwright/test";
import { createOwnerMagicLink } from "./helpers/owner-link";

/** A new browser (no shared cookies) signed in as the owner. */
async function signedInBrowser(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(await createOwnerMagicLink());
  await expect(page).toHaveURL(/\/horas$/);
  return { context, page };
}

test("signing out one device from another", async ({ browser }, testInfo) => {
  // Creates and removes sessions, so it runs in one project only: run in parallel with
  // itself, the "other most recent device" could be the other copy's session.
  test.skip(testInfo.project.name !== "desktop", "Runs once, in the desktop project");

  const laptop = await signedInBrowser(browser);
  const phone = await signedInBrowser(browser);

  // Both stay signed in.
  await laptop.page.goto("/reportes");
  await expect(laptop.page.getByRole("heading", { level: 1, name: "Reportes" })).toBeVisible();

  // The phone signs the laptop out: the laptop's session is the other most recent one.
  await phone.page.goto("/ajustes/dispositivos");
  await expect(phone.page.getByText("Este dispositivo")).toBeVisible();
  const items = phone.page.getByRole("listitem").filter({ hasNot: phone.page.getByText("Este dispositivo") });
  const countBefore = await items.count();
  await items.first().getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(items).toHaveCount(countBefore - 1);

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
