import { expect, test, type Page } from "@playwright/test";

// Uses a client of its own, so the draft never takes entries other tests create.

/** The date in the owner's time zone (the seeded default), as yyyy-MM-dd. */
function ownerDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(date);
}

async function createClient(page: Page, name: string) {
  await page.goto("/clientes/nuevo");
  await page.getByLabel("Nombre del cliente").fill(name);
  await page.getByLabel("Nombre del revisor").fill("Ana Revisora");
  await page.getByLabel("Correo del revisor").fill("ana@example.com");
  await page.getByLabel("Tarifa por hora (USD)").fill("40");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/clientes$/);
}

async function createEntry(page: Page, client: string, date: string, description: string) {
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Cliente").selectOption({ label: client });
  await form.getByLabel("Fecha").fill(date);
  await form.getByRole("button", { name: "+1 h" }).click();
  await form.getByLabel("Descripción").fill(description);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
}

test("create, edit and discard a report draft", async ({ page }, testInfo) => {
  const id = `${testInfo.project.name} ${Date.now()}`;
  const client = `Cliente Reportes ${id}`;
  // "Today" and "a week before" always fall in this week and last week.
  const today = new Date();
  const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  await createClient(page, client);

  await page.goto("/horas");
  await createEntry(page, client, ownerDate(weekAgo), `Reporte viejo ${id}`);
  await createEntry(page, client, ownerDate(today), `Reporte A ${id}`);
  await createEntry(page, client, ownerDate(today), `Reporte B ${id}`);

  // New report: pick the client; every unsent entry starts ticked.
  await page.goto("/reportes");
  await page.getByRole("link", { name: "Nuevo reporte" }).click();
  await page.getByRole("link", { name: new RegExp(client) }).click();
  const picker = page.locator("form").filter({ visible: true, hasText: "Seleccionar" });
  const box = (text: string) => picker.getByRole("checkbox", { name: new RegExp(text) });
  await expect(picker.getByText("3 entradas seleccionadas · 3 h (3.00 h)")).toBeVisible();

  // A quick range selects only its entries; then adjust by hand.
  await picker.getByRole("button", { name: "Semana pasada" }).click();
  await expect(box(`Reporte viejo ${id}`)).toBeChecked();
  await expect(box(`Reporte A ${id}`)).not.toBeChecked();
  await picker.getByRole("button", { name: "Todas" }).click();
  await box(`Reporte viejo ${id}`).uncheck();
  await expect(picker.getByText("2 entradas seleccionadas · 2 h (2.00 h)")).toBeVisible();
  await picker.getByRole("button", { name: "Crear borrador" }).click();

  // The draft holds the two entries; the other one is offered, unticked.
  await expect(page).toHaveURL(/\/reportes\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const draft = page.locator("form").filter({ visible: true, hasText: "Guardar cambios" });
  await expect(page.getByRole("heading", { level: 1, name: client })).toBeVisible();
  await expect(page.getByText("Borrador", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(draft.getByRole("checkbox", { name: new RegExp(`Reporte A ${id}`) })).toBeChecked();
  await expect(draft.getByRole("checkbox", { name: new RegExp(`Reporte viejo ${id}`) })).not.toBeChecked();

  // Add the old entry and save: the header total follows.
  await draft.getByRole("checkbox", { name: new RegExp(`Reporte viejo ${id}`) }).check();
  await draft.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Borrador guardado.")).toBeVisible();
  await expect(page.getByText(/Total 3 h \(3\.00 h\)/).filter({ visible: true })).toBeVisible();

  // It shows in the list, filtered by status.
  await page.goto("/reportes?status=draft");
  const row = page.getByRole("listitem").filter({ hasText: client });
  await expect(row).toContainText("3.00 h");
  await expect(row).toContainText("Total al enviar");

  // Discard: back to the list, and the entries are unsent again.
  await row.getByRole("link").click();
  await expect(page).toHaveURL(/\/reportes\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await page.getByRole("button", { name: "Descartar borrador" }).filter({ visible: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Descartar" }).click();
  await expect(page).toHaveURL(/\/reportes$/);
  await expect(page.getByRole("listitem").filter({ hasText: client })).toHaveCount(0);

  await page.goto("/reportes/nuevo");
  await expect(page.getByRole("link", { name: new RegExp(client) })).toContainText("3 entradas sin enviar");

  // Archive the client so runs don't pile up active clients.
  await page.goto("/clientes");
  await page
    .getByRole("listitem")
    .filter({ hasText: client })
    .getByRole("button", { name: `Archivar: ${client}` })
    .click();
  await expect(page.getByRole("button", { name: `Archivar: ${client}` })).toHaveCount(0);
});

test("preview and send a report", async ({ page }, testInfo) => {
  const id = `${testInfo.project.name} ${Date.now()}`;
  const client = `Cliente Envío ${id}`;
  await createClient(page, client);
  await page.goto("/horas");
  await createEntry(page, client, ownerDate(new Date()), `Envío ACME-7 ${id}`);

  await page.goto("/reportes/nuevo");
  await page.getByRole("link", { name: new RegExp(client) }).click();
  await page
    .locator("form")
    .filter({ visible: true, hasText: "Seleccionar" })
    .getByRole("button", { name: "Crear borrador" })
    .click();
  await expect(page).toHaveURL(/\/reportes\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const reportUrl = page.url();

  // Preview: the rate, the breakdown and the real email. 1 h × USD 40 × 18.4930 + 16% IVA.
  await page.getByRole("link", { name: "Vista previa y envío" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/enviar$/, { timeout: 15_000 });
  await expect(page.getByText(/Tipo de cambio FIX del \d{2}\/\d{2}\/\d{4}: \d+\.\d{4}/)).toBeVisible();
  await expect(page.getByText("$858.08 MXN").filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Asunto: Horas para revisión: Cliente Envío/)).toBeVisible();
  await expect(
    page.frameLocator('iframe[title="Vista previa del correo"]').getByText(`Envío ACME-7 ${id}`),
  ).toBeVisible();

  // Send, after confirming.
  await page.getByRole("button", { name: "Enviar reporte" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ana@example.com");
  await expect(dialog).toContainText("$858.08 MXN");
  await dialog.getByRole("button", { name: "Enviar", exact: true }).click();

  // The report is pending, with its snapshot; the email went out.
  await expect(page).toHaveURL(reportUrl, { timeout: 15_000 });
  await expect(page.getByText("Pendiente", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Enviado a Ana Revisora \(ana@example\.com\)/)).toBeVisible();
  await expect(page.getByText("El correo no se envió")).toHaveCount(0);
  await expect(page.getByText("$858.08 MXN").filter({ visible: true })).toBeVisible();

  // Resend and remind: both show in the timeline and the email log.
  const actions = page.getByRole("group", { name: "Acciones del reporte" });
  await actions.getByRole("button", { name: "Reenviar correo" }).click();
  await expect(page.getByText("Correo reenviado.", { exact: true })).toBeVisible();
  await actions.getByRole("button", { name: "Enviar recordatorio" }).click();
  await expect(page.getByText("Recordatorio enviado.", { exact: true })).toBeVisible();
  const timeline = page.getByRole("region", { name: "Historial" });
  await expect(timeline).toContainText("Enviado al revisor");
  await expect(timeline).toContainText("Correo reenviado");
  await expect(timeline).toContainText("Recordatorio enviado");
  await expect(page.getByText("1 recordatorio enviado", { exact: false })).toBeVisible();
  await expect(page.getByRole("region", { name: "Correos" }).getByRole("listitem")).toHaveCount(3);

  // Its entry is locked on /horas.
  await page.goto("/horas");
  const row = page.getByRole("listitem").filter({ hasText: `Envío ACME-7 ${id}` });
  await expect(row).toContainText("Pendiente");

  // Cancel: the report is cancelled and the entry is unsent again.
  await page.goto(reportUrl);
  await page.getByRole("button", { name: "Cancelar reporte" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(page.getByText("Cancelado", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Historial" })).toContainText("Reporte cancelado");
  await expect(page.getByRole("group", { name: "Acciones del reporte" })).toHaveCount(0);
  await page.goto("/horas");
  await expect(page.getByRole("listitem").filter({ hasText: `Envío ACME-7 ${id}` })).toContainText(
    "Sin enviar",
  );

  await page.goto("/clientes");
  await page
    .getByRole("listitem")
    .filter({ hasText: client })
    .getByRole("button", { name: `Archivar: ${client}` })
    .click();
  await expect(page.getByRole("button", { name: `Archivar: ${client}` })).toHaveCount(0);
});
