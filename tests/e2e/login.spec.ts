import { expect, test } from "@playwright/test";

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("owner pages redirect to the Spanish login page", async ({ page }) => {
    await page.goto("/horas");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  });

  test("any email gets the same 'check your email' message", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill("someone@example.com");
    await page.getByRole("button", { name: "Enviarme un enlace" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(/Te enviamos un enlace a tu correo/);
  });

  test("an expired or used link shows a clear Spanish message", async ({ page }) => {
    await page.goto(
      "/api/auth/magic-link/verify?token=not-a-real-token&callbackURL=%2Fhoras&errorCallbackURL=%2Flogin",
    );
    await expect(page).toHaveURL(/\/login\?error=INVALID_TOKEN$/);
    await expect(
      page.getByText("Este enlace ya no es válido: expiró o ya se usó. Pide uno nuevo."),
    ).toBeVisible();
  });
});

test("the devices page shows this device", async ({ page }) => {
  await page.goto("/ajustes");
  await page.getByRole("link", { name: /Dispositivos con sesión iniciada/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dispositivos" })).toBeVisible();
  await expect(page.getByText("Este dispositivo")).toBeVisible();
  await expect(page.getByText(/Chrome en (Windows|Android|Linux|macOS)/).first()).toBeVisible();
});
