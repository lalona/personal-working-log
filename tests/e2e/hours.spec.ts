import { expect, test } from "@playwright/test";

// Uses the seeded clients (pnpm db:seed): "Acme Corp" has a Jira URL.

test("log 15 minutes in three taps plus the description", async ({ page }, testInfo) => {
  const description = `E2E rápido ${testInfo.project.name} ${Date.now()}`;
  await page.goto("/horas");

  await page.getByRole("button", { name: "Nueva entrada" }).click(); // tap 1
  await page.getByRole("button", { name: "+15 min" }).click(); // tap 2
  await expect(page.locator("output")).toHaveText("15 min");
  await page.getByLabel("Descripción").fill(description);
  await page.getByRole("button", { name: "Guardar" }).click(); // tap 3

  await expect(page.getByText("Entrada guardada.")).toBeVisible();
  const today = page.getByRole("region", { name: "Hoy" });
  const row = today.getByRole("listitem").filter({ hasText: description });
  await expect(row).toContainText("15 min");
  await expect(row).toContainText("Sin enviar");
});

test("start/end entry: preview, Jira link, edit and delete", async ({ page }, testInfo) => {
  const description = `E2E rango ${testInfo.project.name} ${Date.now()} ABC-123`;
  await page.goto("/horas");

  await page.getByRole("button", { name: "Nueva entrada" }).click();
  await page.getByRole("dialog").getByLabel("Cliente").selectOption({ label: "Acme Corp" });
  await page.getByRole("radio", { name: "Inicio / fin" }).click();
  await page.getByLabel("Inicio").fill("09:00");
  await page.getByLabel("Fin").fill("10:08");
  await expect(page.getByText("Tiempo exacto: 1 h 08 min → se registrará 1 h 15 min")).toBeVisible();
  await page.getByLabel("Descripción").fill(description);
  await expect(page.getByLabel("Tickets detectados").getByText("ABC-123")).toBeVisible();
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page.getByText("Entrada guardada.")).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: description });
  await expect(row).toContainText("1 h 15 min");
  await expect(row).toContainText("09:00–10:08");
  const link = row.getByRole("link", { name: "ABC-123" });
  await expect(link).toHaveAttribute("href", "https://acme.atlassian.net/browse/ABC-123");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noreferrer");
  // The tickets it mentions, listed next to the entry (requirements §4.3).
  await expect(row.getByRole("list", { name: "Tickets de la entrada" })).toHaveText("ABC-123");

  // Edit: the form opens in start/end mode with the saved times.
  await row.getByRole("button", { name: "Acciones de la entrada" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  await expect(page.getByLabel("Inicio")).toHaveValue("09:00");
  await page.getByLabel("Fin").fill("11:00");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Entrada guardada.").first()).toBeVisible();
  await expect(row).toContainText("2 h");
  await expect(row).toContainText("09:00–11:00");

  // Delete, after confirming.
  await row.getByRole("button", { name: "Acciones de la entrada" }).click();
  await page.getByRole("menuitem", { name: "Eliminar" }).click();
  await page
    .getByRole("dialog", { name: "¿Eliminar esta entrada?" })
    .getByRole("button", { name: "Eliminar" })
    .click();
  await expect(page.getByText("Entrada eliminada.")).toBeVisible();
  await expect(row).toHaveCount(0);
});
