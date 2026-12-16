import { test as setup, expect } from "@playwright/test";
import { createOwnerMagicLink } from "./helpers/owner-link";

/** Signs the owner in once, through a real magic link, and saves the session for the other tests. */
setup("sign in as the owner", async ({ page }) => {
  await page.goto(await createOwnerMagicLink());
  await expect(page).toHaveURL(/\/horas$/);
  await page.context().storageState({ path: "playwright/.auth/owner.json" });
});
