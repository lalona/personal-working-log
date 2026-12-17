import { expect, test, type Page } from "@playwright/test";

// Uses the seeded clients (pnpm db:seed). Entries are created today and deleted at the end.

async function deleteEntry(page: Page, description: string) {
  const row = page.getByRole("listitem").filter({ hasText: description });
  await row.first().getByRole("button", { name: "Acciones de la entrada" }).click();
  await page.getByRole("menuitem", { name: "Eliminar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eliminar" }).click();
}

test("new entry from any page: + button on phones, the n shortcut on desktop", async ({ page }, testInfo) => {
  await page.goto("/clientes");
  await expect(page.getByRole("heading", { level: 1, name: "Clientes" })).toBeVisible();
  // Enabled once interactive: the shortcut listener is attached by then too.
  await expect(page.getByRole("button", { name: "Nueva entrada" })).toBeEnabled();
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Nueva entrada" }).click();
  } else {
    await page.keyboard.press("n");
  }
  await expect(page).toHaveURL(/\/horas$/);
  const form = page.getByRole("dialog", { name: "Nueva entrada" });
  await expect(form).toBeVisible();

  // Closing it leaves the list; the shortcut doesn't fire while typing in a field.
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  if (testInfo.project.name === "desktop") {
    const from = page.getByLabel("Desde");
    await from.press("n");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await from.blur();
    await page.keyboard.press("n");
    await expect(form).toBeVisible();
  }
});

test("Duplicar and suggestions", async ({ page }, testInfo) => {
  // Several saves and deletes: it timed out at 30 s under the full parallel suite.
  test.slow();
  const id = `${testInfo.project.name}${Date.now()}`;
  // A Jira project key no other run uses, so only this test's key can be suggested.
  const key = `${testInfo.project.name === "mobile" ? "M" : "D"}${Date.now()}-17`;
  const description = `E2E sugerencia ${id} ${key}`;
  await page.goto("/horas");

  // A first entry, for Acme.
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  let form = page.getByRole("dialog");
  await form.getByLabel("Cliente").selectOption({ label: "Acme Corp" });
  await form.getByRole("button", { name: "+30 min" }).click();
  await form.getByLabel("Descripción").fill(description);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
  const rows = page
    .getByRole("region", { name: "Hoy" })
    .getByRole("listitem")
    .filter({ hasText: description });
  await expect(rows).toHaveCount(1);

  // Duplicar: same client, duration and description, dated today.
  await rows.first().getByRole("button", { name: "Acciones de la entrada" }).click();
  await page.getByRole("menuitem", { name: "Duplicar" }).click();
  form = page.getByRole("dialog", { name: "Duplicar entrada" });
  await expect(form.getByLabel("Descripción")).toHaveValue(description);
  await expect(form.locator("output")).toHaveText("30 min");
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
  await expect(rows).toHaveCount(2);

  // Suggestions for the same client while typing: whole descriptions and Jira keys.
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  form = page.getByRole("dialog", { name: "Nueva entrada" });
  await form.getByLabel("Cliente").selectOption({ label: "Acme Corp" });
  const suggestions = form.getByRole("group", { name: "Sugerencias" });
  await form.getByLabel("Descripción").fill(`sugerencia ${id}`);
  await suggestions.getByRole("button", { name: description }).click();
  await expect(form.getByLabel("Descripción")).toHaveValue(description);

  await form.getByLabel("Descripción").fill(`Seguimiento ${key.slice(0, -1)}`);
  await suggestions.getByRole("button", { name: key, exact: true }).click();
  await expect(form.getByLabel("Descripción")).toHaveValue(`Seguimiento ${key} `);

  // Another client has no such history.
  await form.getByLabel("Cliente").selectOption({ label: "Globex" });
  await form.getByLabel("Descripción").fill(`sugerencia ${id}`);
  await expect(suggestions).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Clean up.
  await deleteEntry(page, description);
  await expect(rows).toHaveCount(1);
  await deleteEntry(page, description);
  await expect(rows).toHaveCount(0);
});
