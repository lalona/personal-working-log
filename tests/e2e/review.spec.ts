import { expect, test, type Browser } from "@playwright/test";
import { archiveClient, sendReportFor } from "./helpers/reports";

// The reviewer's approval page. The reviewer has no account: their pages open in a
// browser context without the owner's session.

async function reviewerPage(browser: Browser, path: string) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, locale: "es-MX" });
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

test("approve: the owner's preview, then the reviewer signs and approves", async ({
  page,
  browser,
}, testInfo) => {
  // A whole report goes through the UI: longer than the default 30 s under the full suite.
  test.slow();
  const id = `${testInfo.project.name} ${Date.now()}`;
  const client = `Cliente Revisión ${id}`;
  const { reportUrl, reviewPath } = await sendReportFor(page, client, `Revisión ACME-9 ${id}`);

  // The owner's preview: a banner, the actions disabled, and it doesn't count as opened.
  await page.goto(reviewPath);
  await expect(page.getByRole("note")).toContainText("Vista previa del revisor");
  await expect(page.getByRole("button", { name: "Aprobar", exact: true })).toBeDisabled();
  await page.goto(reportUrl);
  await expect(page.getByRole("region", { name: "Historial" })).not.toContainText("abrió el enlace");

  // The reviewer: the same details as the email, no owner navigation.
  const reviewer = await reviewerPage(browser, reviewPath);
  await expect(reviewer.getByRole("heading", { level: 1, name: `Horas para ${client}` })).toBeVisible();
  await expect(reviewer.getByText("1.00 h · $858.08 MXN")).toBeVisible();
  await expect(reviewer.getByRole("region", { name: "Horas por ticket" })).toContainText("ACME-9: 1 h");
  await expect(reviewer.getByRole("navigation")).toHaveCount(0);
  await expect(reviewer.getByRole("note")).toHaveCount(0);

  // Approve: the name is required, then a confirmation.
  await reviewer.getByRole("button", { name: "Aprobar", exact: true }).click();
  const approveButton = reviewer.getByRole("button", { name: "Aprobar reporte" });
  await expect(approveButton).toBeDisabled();
  await reviewer.getByLabel("Tu nombre completo").fill("Ana Revisora López");
  await approveButton.click();
  await expect(
    reviewer.getByText("Apruebas 1.00 h por $858.08 MXN, firmado como Ana Revisora López."),
  ).toBeVisible();
  await reviewer.getByRole("button", { name: "Sí, aprobar" }).click();

  // Read-only summary.
  await expect(reviewer.getByRole("heading", { name: "Reporte aprobado" })).toBeVisible();
  await expect(reviewer.getByText(/Aprobado por Ana Revisora López el \d{2}\/\d{2}\/\d{4}\./)).toBeVisible();
  await expect(reviewer.getByRole("button", { name: "Aprobar", exact: true })).toHaveCount(0);
  await reviewer.reload();
  await expect(reviewer.getByRole("heading", { name: "Reporte aprobado" })).toBeVisible();
  await reviewer.context().close();

  // The owner sees it.
  await page.goto(reportUrl);
  await expect(page.getByText("Aprobado", { exact: true }).filter({ visible: true })).toBeVisible();
  const timeline = page.getByRole("region", { name: "Historial" });
  await expect(timeline).toContainText("El revisor abrió el enlace");
  await expect(timeline).toContainText("Aprobado por Ana Revisora López");
  await expect(page.getByRole("region", { name: "Correos" })).toContainText("Aviso de decisión");

  await archiveClient(page, client);
});

test("request changes in English; a second tab can't decide again", async ({ page, browser }, testInfo) => {
  // A whole report goes through the UI: longer than the default 30 s under the full suite.
  test.slow();
  const id = `${testInfo.project.name} ${Date.now()}`;
  const client = `Client Review ${id}`;
  const { reportUrl, reviewPath } = await sendReportFor(page, client, `Review WEB-4 ${id}`, "en");

  // Two tabs on the pending page.
  const first = await reviewerPage(browser, reviewPath);
  const second = await first.context().newPage();
  await second.goto(reviewPath);
  await expect(first.getByRole("heading", { level: 1, name: `Hours for ${client}` })).toBeVisible();
  await expect(first.getByText("Exchange rate", { exact: false }).first()).toBeVisible();

  // Request changes: the comment is required.
  await first.getByRole("button", { name: "Request changes" }).click();
  await first.getByLabel("Your full name").fill("Ana Reviewer");
  await first.getByLabel("What needs to change?").fill("Please split WEB-4 by day.");
  await first.getByRole("button", { name: "Send change request" }).click();
  await expect(first.getByRole("heading", { name: "Changes requested" })).toBeVisible();
  await expect(first.getByText("Please split WEB-4 by day.")).toBeVisible();

  // The other tab tries to approve: refused, and it shows the decision already made.
  await second.getByRole("button", { name: "Approve", exact: true }).click();
  await second.getByLabel("Your full name").fill("Someone Else");
  await second.getByRole("button", { name: "Approve report" }).click();
  await second.getByRole("button", { name: "Yes, approve" }).click();
  await expect(second.getByRole("heading", { name: "Changes requested" })).toBeVisible();
  await expect(second.getByText(/Ana Reviewer requested changes on/)).toBeVisible();
  await first.context().close();

  // The owner sees the comment; the entry is editable again.
  await page.goto(reportUrl);
  await expect(
    page.getByText("Cambios solicitados", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Historial" })).toContainText("Please split WEB-4 by day.");
  await page.goto("/horas");
  await expect(page.getByRole("listitem").filter({ hasText: `Review WEB-4 ${id}` })).toContainText(
    "Cambios solicitados",
  );

  await archiveClient(page, client);
});

test("unknown links show the same bilingual message", async ({ browser }) => {
  const reviewer = await reviewerPage(browser, `/r/${"x".repeat(43)}`);
  await expect(reviewer.getByText("Este enlace ya no es válido.")).toBeVisible();
  await expect(reviewer.getByText("This link is no longer valid.")).toBeVisible();
  const response = await reviewer.request.get(`/r/${"x".repeat(43)}`);
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  await reviewer.context().close();
});
