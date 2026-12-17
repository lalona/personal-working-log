import { expect, test } from "@playwright/test";
import { linkIn, loadEnv, waitForMail } from "./helpers/mailpit";
import { archiveClient, createClient, ownerDate } from "./helpers/reports";

// The whole flow, as the owner and the reviewer would live it, with every email read from
// Mailpit: log in with the emailed link, create a client, log hours by duration and by
// start/end, send the report, approve it from the emailed link, and get the notification.
// Runs once (desktop): the login link is single-use, so two projects reading the newest
// login email at the same time would race.

test.use({ storageState: { cookies: [], origins: [] } });

test("golden path: login, client, hours, report, approval, notification", async ({
  page,
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Runs once, in the desktop project");
  test.slow();
  const ownerEmail = loadEnv().OWNER_EMAIL!;
  const id = Date.now();
  const client = `Cliente Golden ${id}`;
  const reviewerEmail = `revisor+${id}@example.com`;

  // 1. Log in with the magic link from the email.
  const loginRequestedAt = Date.now();
  await page.goto("/horas");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Correo electrónico").fill(ownerEmail);
  await page.getByRole("button", { name: "Enviarme un enlace" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/Te enviamos un enlace a tu correo/);
  const loginEmail = await waitForMail(ownerEmail, "Tu enlace para entrar", loginRequestedAt);
  await page.goto(linkIn(loginEmail, "/api/auth/magic-link/verify"));
  await expect(page).toHaveURL(/\/horas$/);
  await expect(page.getByRole("heading", { level: 1, name: "Horas" })).toBeVisible();

  // 2. A client of its own, with a reviewer address only this run uses.
  await createClient(page, client, "es", reviewerEmail);

  // 3. One entry by duration (1 h) and one by start/end (09:00–10:08 → 1 h 15 min).
  const today = ownerDate(new Date());
  await page.goto("/horas");
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  let form = page.getByRole("dialog");
  await form.getByLabel("Cliente").selectOption({ label: client });
  await form.getByLabel("Fecha").fill(today);
  await form.getByRole("button", { name: "+1 h" }).click();
  await form.getByLabel("Descripción").fill(`GOLD-1 análisis ${id}`);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);

  await page.getByRole("button", { name: "Nueva entrada" }).click();
  form = page.getByRole("dialog");
  await form.getByLabel("Cliente").selectOption({ label: client });
  await form.getByLabel("Fecha").fill(today);
  await form.getByRole("radio", { name: "Inicio / fin" }).click();
  await form.getByLabel("Inicio").fill("09:00");
  await form.getByLabel("Fin").fill("10:08");
  await form.getByLabel("Descripción").fill(`GOLD-2 desarrollo ${id}`);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
  const rows = page.getByRole("listitem").filter({ hasText: String(id) });
  await expect(rows).toHaveCount(2);

  // 4. Create the report and send it. 2.25 h × USD 40 × 18.4930 = $1,664.37 + 16% IVA.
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
  await expect(page.getByText("$1,930.67 MXN").filter({ visible: true }).first()).toBeVisible();
  const sentAt = Date.now();
  await page.getByRole("button", { name: "Enviar reporte" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page).toHaveURL(reportUrl, { timeout: 15_000 });
  await expect(page.getByText("Pendiente", { exact: true }).filter({ visible: true })).toBeVisible();

  // 5. The reviewer gets the email and approves from its link, in a browser of their own.
  const reportEmail = await waitForMail(reviewerEmail, `Horas para revisión: ${client}`, sentAt);
  expect(reportEmail.Subject).toContain("2.25 h");
  expect(reportEmail.Text).toContain("GOLD-1");
  const reviewer = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await reviewer.goto(linkIn(reportEmail, "/r/"));
  await expect(reviewer.getByText("2.25 h · $1,930.67 MXN")).toBeVisible();
  const decidedAt = Date.now();
  await reviewer.getByRole("button", { name: "Aprobar", exact: true }).click();
  await reviewer.getByLabel("Tu nombre completo").fill("Ana Revisora");
  await reviewer.getByRole("button", { name: "Aprobar reporte" }).click();
  await reviewer.getByRole("button", { name: "Sí, aprobar" }).click();
  await expect(reviewer.getByRole("heading", { name: "Reporte aprobado" })).toBeVisible();
  await reviewer.context().close();

  // 6. The owner is notified by email, and the report shows as approved.
  const notification = await waitForMail(ownerEmail, `Aprobado: ${client}`, decidedAt);
  expect(notification.Text).toContain("Ana Revisora");
  await page.goto(reportUrl);
  await expect(page.getByText("Aprobado", { exact: true }).filter({ visible: true })).toBeVisible();

  await archiveClient(page, client);
});
