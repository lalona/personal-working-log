import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { archiveClient, sendReportFor } from "./helpers/reports";

// Accessibility pass: axe finds no serious or critical WCAG 2.1 A/AA issue on the main
// pages (labels, names, contrast, landmarks), and the entry form works from the keyboard.

async function expectNoSeriousViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      rule: violation.id,
      help: violation.help,
      nodes: violation.nodes.slice(0, 3).map((node) => `${node.html.slice(0, 160)} → ${node.failureSummary}`),
    }));
  expect(serious, `${label}: ${JSON.stringify(serious, null, 2)}`).toEqual([]);
}

test("owner pages have no serious accessibility issues", async ({ page }) => {
  // Six pages, each scanned by axe: longer than the default 30 s on the dev server.
  test.slow();
  for (const [path, heading] of [
    ["/horas", "Horas"],
    ["/reportes", "Reportes"],
    ["/reportes/nuevo", "Nuevo reporte"],
    ["/clientes", "Clientes"],
    ["/clientes/nuevo", "Nuevo cliente"],
    ["/ajustes", "Ajustes"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Cargando…" })).toHaveCount(0);
    // Hydrated: buttons rendered disabled in the static shell are enabled again.
    await expect(page.getByRole("button", { name: "Nueva entrada" }).filter({ visible: true })).toBeEnabled();
    await expectNoSeriousViolations(page, path);
  }

  await page.goto("/horas");
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectNoSeriousViolations(page, "entry form");
});

test("login, not-found, report detail and approval page have no serious issues", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  await page.goto("/no-existe");
  await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
  await expectNoSeriousViolations(page, "not found");

  const id = `${testInfo.project.name} ${Date.now()}`;
  const client = `Cliente A11y ${id}`;
  const { reportUrl, reviewPath } = await sendReportFor(page, client, `A11Y-1 revisión ${id}`);
  await page.goto(reportUrl);
  await expect(page.getByText("Pendiente", { exact: true }).filter({ visible: true })).toBeVisible();
  await expectNoSeriousViolations(page, "report detail");

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const visitor = await context.newPage();
  await visitor.goto(reviewPath);
  await expect(visitor.getByRole("button", { name: "Aprobar", exact: true })).toBeVisible();
  await expectNoSeriousViolations(visitor, "approval page");
  await visitor.getByRole("button", { name: "Solicitar cambios" }).click();
  await expect(visitor.getByLabel("¿Qué hay que corregir?")).toBeVisible();
  await visitor.waitForTimeout(300); // let the toggle's colour transition finish
  await expectNoSeriousViolations(visitor, "changes form");
  await visitor.goto("/login");
  await expectNoSeriousViolations(visitor, "login");
  await context.close();

  await archiveClient(page, client);
});

test("the entry form works with the keyboard alone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Keyboard use is a desktop concern");
  const description = `Teclado ${Date.now()} KEY-1`;
  await page.goto("/horas");
  const open = page.getByRole("button", { name: "Nueva entrada" }).filter({ visible: true });
  await expect(open).toBeEnabled();
  await open.focus();
  await page.keyboard.press("Enter");
  const form = page.getByRole("dialog");
  await expect(form).toBeVisible();
  // Focus moves into the dialog.
  await expect.poll(() => form.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);

  await form.getByLabel("Cliente").selectOption({ label: "Acme Corp" });
  await form.getByRole("button", { name: "+30 min" }).focus();
  await page.keyboard.press("Enter");
  await expect(form.locator("output")).toHaveText("30 min");
  await form.getByLabel("Descripción").focus();
  await page.keyboard.type(description);
  // Tab reaches the save button; Enter saves.
  const save = form.getByRole("button", { name: "Guardar" });
  for (let i = 0; i < 15 && !(await save.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(form).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: description })).toContainText("30 min");

  // Escape closes the form without saving, and focus returns to the button that opened it.
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(form).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  await expect(open).toBeFocused();
});
