import { expect, test, type Page } from "@playwright/test";
import { archiveClient, sendReportFor } from "./helpers/reports";

// The narrowest phone we support (375 px wide): entries, report detail and approval page
// fit without sideways scrolling, and their main actions stay on screen.

test.use({ viewport: { width: 375, height: 812 } });

async function expectNoHorizontalScroll(page: Page, label: string) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, `${label} is ${width}px wide`).toBeLessThanOrEqual(375);
}

test("entries, report detail and approval page fit 375 px", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Runs once, in the mobile project");
  test.slow();
  // Screenshots use `caret: "initial"`: hiding the caret injects a style that React, still
  // hydrating streamed content, would report as a mismatch.
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 300));
  });
  const id = Date.now();
  const client = `Cliente con un nombre bastante largo para un teléfono ${id}`;
  const description = `MOBILE-375 una descripción larga sin espacios: https://example.com/una/ruta/muy/larga/${id}`;
  const { reportUrl, reviewPath } = await sendReportFor(page, client, description);

  await page.goto("/horas");
  const row = page.getByRole("listitem").filter({ hasText: String(id) });
  await expect(row).toBeVisible();
  const newEntry = page.getByRole("button", { name: "Nueva entrada" }).filter({ visible: true });
  await expect(newEntry).toBeEnabled();
  await expectNoHorizontalScroll(page, "/horas");
  await page.screenshot({ path: testInfo.outputPath("horas.png"), fullPage: true, caret: "initial" });
  await newEntry.click();
  const save = page.getByRole("dialog").getByRole("button", { name: "Guardar" });
  await expect(save).toBeInViewport();
  await page.waitForTimeout(500); // the sheet's slide-in
  await expectNoHorizontalScroll(page, "entry form");
  await page.screenshot({ path: testInfo.outputPath("entry-form.png"), caret: "initial" });
  await page.keyboard.press("Escape");

  await page.goto(reportUrl);
  await expect(page.getByRole("button", { name: "Enviar recordatorio" })).toBeEnabled();
  await expectNoHorizontalScroll(page, "report detail");
  await page.screenshot({ path: testInfo.outputPath("report.png"), fullPage: true, caret: "initial" });

  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    storageState: { cookies: [], origins: [] },
  });
  const reviewer = await context.newPage();
  await reviewer.goto(reviewPath);
  await expect(reviewer.getByRole("button", { name: "Aprobar", exact: true })).toBeVisible();
  await expectNoHorizontalScroll(reviewer, "approval page");
  await reviewer.screenshot({ path: testInfo.outputPath("review.png"), fullPage: true, caret: "initial" });
  await context.close();

  await archiveClient(page, client);
  expect(consoleErrors).toEqual([]);
});
