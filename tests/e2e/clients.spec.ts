import { expect, test } from "@playwright/test";

test("client validation errors are shown in Spanish", async ({ page }) => {
  await page.goto("/clientes/nuevo");
  await expect(page.getByLabel("IVA (%)")).not.toHaveValue("");
  await page.getByLabel("Correo del revisor").fill("no-es-correo");
  await page.getByLabel("Tarifa por hora (USD)").fill("0");
  await page.getByLabel("IVA (%)").fill("120");
  await page.getByLabel(/URL de Jira/).fill("http://acme.atlassian.net");
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page.getByText("Revisa los campos marcados.")).toBeVisible();
  await expect(page.getByText("Este campo es obligatorio.")).toHaveCount(2); // name, reviewer name
  await expect(page.getByText("Escribe un correo electrónico válido.")).toBeVisible();
  await expect(page.getByText(/Escribe una tarifa mayor a 0/)).toBeVisible();
  await expect(page.getByText(/Escribe un porcentaje entre 0 y 100/)).toBeVisible();
  await expect(page.getByText(/Escribe una dirección que empiece con https:\/\//)).toBeVisible();
  // The submitted values stay in the form.
  await expect(page.getByLabel("Correo del revisor")).toHaveValue("no-es-correo");
});

test("create, edit, archive and unarchive a client", async ({ page }, testInfo) => {
  const name = `Cliente E2E ${testInfo.project.name} ${Date.now()}`;

  await page.goto("/clientes");
  await page.getByRole("link", { name: "Nuevo cliente" }).click();
  await page.getByLabel("Nombre del cliente").fill(name);
  await page.getByLabel("Nombre del revisor").fill("Ana Revisora");
  await page.getByLabel("Correo del revisor").fill("ana@example.com");
  await page.getByLabel("Tarifa por hora (USD)").fill("40");
  await page.getByLabel("Idioma de los correos").selectOption("en");
  await page.getByLabel(/URL de Jira/).fill("https://acme.atlassian.net/");
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page).toHaveURL(/\/clientes$/);
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("USD 40.00 por hora · IVA 16% · Correos en inglés · acme.atlassian.net");

  // Edit: the form shows the saved, normalized values.
  await row.getByRole("link", { name: `Editar: ${name}` }).click();
  await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  // Pages visited before can stay in the DOM, hidden: only look at the visible form.
  const editForm = page.locator("form").filter({ visible: true });
  await expect(editForm.getByLabel(/URL de Jira/)).toHaveValue("https://acme.atlassian.net");
  await expect(editForm.getByLabel("Idioma de los correos")).toHaveValue("en");
  await editForm.getByLabel("Tarifa por hora (USD)").fill("45.5");
  await editForm.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/clientes$/);
  await expect(row).toContainText("USD 45.50 por hora");

  // Archive: it moves to the Archivados tab.
  await row.getByRole("button", { name: `Archivar: ${name}` }).click();
  await expect(page.getByRole("tabpanel").getByText(name)).toHaveCount(0);
  await page.getByRole("tab", { name: /Archivados/ }).click();
  const archivedRow = page.getByRole("tabpanel").getByRole("listitem").filter({ hasText: name });
  await expect(archivedRow).toBeVisible();

  // Unarchive: back in Activos.
  await archivedRow.getByRole("button", { name: `Desarchivar: ${name}` }).click();
  await expect(page.getByRole("tabpanel").getByText(name)).toHaveCount(0);
  await page.getByRole("tab", { name: /Activos/ }).click();
  await expect(page.getByRole("tabpanel").getByText(name)).toBeVisible();
});

test("settings: Spanish errors, then save", async ({ page }, testInfo) => {
  // Settings are shared, so only one project changes them.
  test.skip(testInfo.project.name !== "desktop", "Runs once, in the desktop project");

  await page.goto("/ajustes");
  const days = page.getByLabel("Días para el recordatorio");
  const original = await days.inputValue();
  await expect(page.getByText("Correo para entrar y recibir avisos")).toBeVisible();

  await days.fill("0");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Escribe un número entero de días entre 1 y 60.")).toBeVisible();

  await days.fill(original);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Ajustes guardados.")).toBeVisible();
  await expect(page.getByText("Escribe un número entero de días entre 1 y 60.")).toHaveCount(0);
});
