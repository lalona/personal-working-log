import { expect, type Page } from "@playwright/test";

// Report helpers for the E2E tests. Each test uses a client of its own, so its drafts never
// take entries other tests create.

/** The date in the owner's time zone (the seeded default), as yyyy-MM-dd. */
export function ownerDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(date);
}

export async function createClient(
  page: Page,
  name: string,
  language: "es" | "en" = "es",
  reviewerEmail = "ana@example.com",
) {
  await page.goto("/clientes/nuevo");
  await page.getByLabel("Nombre del cliente").fill(name);
  await page.getByLabel("Nombre del revisor").fill("Ana Revisora");
  await page.getByLabel("Correo del revisor").fill(reviewerEmail);
  await page.getByLabel("Tarifa por hora (USD)").fill("40");
  await page.getByLabel("Idioma de los correos").selectOption(language);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/clientes$/);
}

export async function createEntry(page: Page, client: string, date: string, description: string) {
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Cliente").selectOption({ label: client });
  await form.getByLabel("Fecha").fill(date);
  await form.getByRole("button", { name: "+1 h" }).click();
  await form.getByLabel("Descripción").fill(description);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
}

/**
 * Creates a client with one 1-hour entry, and sends it as a report through the UI.
 * Returns the report's URL in the app and the reviewer's link.
 */
export async function sendReportFor(
  page: Page,
  client: string,
  description: string,
  language: "es" | "en" = "es",
): Promise<{ reportUrl: string; reviewPath: string }> {
  await createClient(page, client, language);
  await page.goto("/horas");
  await createEntry(page, client, ownerDate(new Date()), description);

  await page.goto("/reportes/nuevo");
  await page.getByRole("link", { name: new RegExp(client) }).click();
  await page
    .locator("form")
    .filter({ visible: true, hasText: "Seleccionar" })
    .getByRole("button", { name: "Crear borrador" })
    .click();
  await expect(page).toHaveURL(/\/reportes\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const reportUrl = page.url();

  await page.getByRole("link", { name: "Vista previa y envío" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/enviar$/, { timeout: 15_000 });
  await page.getByRole("button", { name: "Enviar reporte" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page).toHaveURL(reportUrl, { timeout: 15_000 });

  const href = await page.getByRole("link", { name: "Ver como revisor" }).getAttribute("href");
  if (!href) throw new Error("No reviewer link");
  return { reportUrl, reviewPath: href };
}

/** Archives the test's client, so runs don't pile up active clients. */
export async function archiveClient(page: Page, client: string) {
  await page.goto("/clientes");
  await page
    .getByRole("listitem")
    .filter({ hasText: client })
    .getByRole("button", { name: `Archivar: ${client}` })
    .click();
  await expect(page.getByRole("button", { name: `Archivar: ${client}` })).toHaveCount(0);
}
