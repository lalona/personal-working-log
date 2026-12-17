import { expect, test, type Browser } from "@playwright/test";
import { archiveClient, sendReportFor } from "./helpers/reports";

async function reviewerPage(browser: Browser, path: string) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, locale: "es-MX" });
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

test("send, request changes, edit an entry, resend, approve", async ({ page, browser }, testInfo) => {
  // A whole report goes through the UI twice: longer than the default 30 s.
  test.slow();
  const id = `${testInfo.project.name} ${Date.now()}`;
  const client = `Cliente Versiones ${id}`;
  const description = `Versiones ACME-11 ${id}`;
  const { reportUrl, reviewPath: firstLink } = await sendReportFor(page, client, description);

  // The reviewer asks for changes.
  const reviewer = await reviewerPage(browser, firstLink);
  await reviewer.getByRole("button", { name: "Solicitar cambios" }).click();
  await reviewer.getByLabel("Tu nombre completo").fill("Ana Revisora");
  await reviewer.getByLabel("¿Qué hay que corregir?").fill("Fue hora y media, no una hora.");
  await reviewer.getByRole("button", { name: "Enviar solicitud de cambios" }).click();
  await expect(reviewer.getByRole("heading", { name: "Se solicitaron cambios" })).toBeVisible();

  // The owner sees the comment prominently.
  await page.goto(reportUrl);
  const changes = page.getByRole("region", { name: /Ana Revisora pidió cambios/ });
  await expect(changes).toContainText("Fue hora y media, no una hora.");

  // Edit the entry on /horas: 1 h → 1 h 30 min.
  await page.goto("/horas");
  const row = page.getByRole("listitem").filter({ hasText: description });
  await row.getByRole("button", { name: "Acciones de la entrada" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "+30 min" }).click();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
  await expect(row).toContainText("1 h 30 min");

  // Editar y reenviar → preview with the new amounts → send revision 2.
  await page.goto(reportUrl);
  await page.getByRole("link", { name: "Editar y reenviar" }).click();
  await expect(page).toHaveURL(/\/editar$/, { timeout: 15_000 });
  await page.getByRole("link", { name: "Vista previa y reenvío" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/enviar$/, { timeout: 15_000 });
  // 1.5 h × USD 40 × 18.4930 = $1,109.58 + 16% IVA = $1,287.11.
  await expect(page.getByText("$1,287.11 MXN").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Enviar reporte" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page).toHaveURL(reportUrl, { timeout: 15_000 });
  await expect(page.getByText("Pendiente", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Versión 2").first()).toBeVisible();

  // Revision 1 keeps its original entries and amounts, and the comment.
  const older = page.getByRole("region", { name: "Versiones anteriores" });
  await older.getByText(/Versión 1 · enviada el .* · 1\.00 h · \$858\.08 MXN/).click();
  await expect(older.getByText("1 h", { exact: true })).toBeVisible();
  await expect(older).toContainText("Fue hora y media, no una hora.");
  await expect(older).toContainText("$858.08 MXN");

  // The old link says the report was updated; the new one is pending and gets approved.
  await reviewer.reload();
  await expect(reviewer.getByText("Este reporte fue actualizado")).toBeVisible();
  const secondLink = await page.getByRole("link", { name: "Ver como revisor" }).getAttribute("href");
  expect(secondLink).not.toBe(firstLink);
  await reviewer.goto(secondLink!);
  await expect(reviewer.getByText("1.50 h · $1,287.11 MXN")).toBeVisible();
  await reviewer.getByRole("button", { name: "Aprobar", exact: true }).click();
  await reviewer.getByLabel("Tu nombre completo").fill("Ana Revisora");
  await reviewer.getByRole("button", { name: "Aprobar reporte" }).click();
  await reviewer.getByRole("button", { name: "Sí, aprobar" }).click();
  await expect(reviewer.getByRole("heading", { name: "Reporte aprobado" })).toBeVisible();
  await reviewer.context().close();

  await page.goto(reportUrl);
  await expect(page.getByText("Aprobado", { exact: true }).filter({ visible: true })).toBeVisible();
  const timeline = page.getByRole("region", { name: "Historial" });
  await expect(timeline).toContainText("Ana Revisora pidió cambios · Versión 1");
  await expect(timeline).toContainText("Aprobado por Ana Revisora · Versión 2");

  await archiveClient(page, client);
});
