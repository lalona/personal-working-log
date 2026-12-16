import { expect, test, type Page } from "@playwright/test";

// Uses the seeded clients (pnpm db:seed). Each project works on its own past day,
// outside the default 30-day range, and deletes its entries at the end.
const DAYS: Record<string, string> = { desktop: "2025-03-10", mobile: "2025-03-11" };

async function addEntry(page: Page, client: string, date: string, step: string, description: string) {
  await page.getByRole("button", { name: "Nueva entrada" }).click();
  await page.getByRole("dialog").getByLabel("Cliente").selectOption({ label: client });
  await page.getByLabel("Fecha").fill(date);
  await page.getByRole("button", { name: step }).click();
  await page.getByLabel("Descripción").fill(description);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Deletes every entry listed on the page (an earlier failed run may have left some). */
async function deleteListed(page: Page) {
  // The list streams in: wait for it before counting.
  await expect(page.getByRole("button", { name: "Nueva entrada" })).toBeVisible();
  const rows = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Acciones de la entrada" }) });
  while ((await rows.count()) > 0) {
    const count = await rows.count();
    await rows.first().getByRole("button", { name: "Acciones de la entrada" }).click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(rows).toHaveCount(count - 1);
  }
}

/** The filters fold behind a button on phones. */
async function filtersForm(page: Page) {
  const form = page.getByRole("form", { name: "Filtros" });
  await expect(page.getByRole("button", { name: "Nueva entrada" })).toBeVisible();
  if (!(await form.isVisible())) await page.getByRole("button", { name: /^Filtros/ }).click();
  await expect(form).toBeVisible();
  return form;
}

test("filter by client, range and status, kept in the URL", async ({ page }, testInfo) => {
  const day = DAYS[testInfo.project.name]!;
  const [year, month, dayOfMonth] = day.split("-");
  const shown = `${dayOfMonth}/${month}/${year}`;
  const globex = `E2E filtro Globex ${Date.now()}`;
  const acme = `E2E filtro Acme ${Date.now()}`;

  // A one-day range, set through the URL.
  await page.goto(`/horas?from=${day}&to=${day}`);
  await expect(page.getByText(`${shown} – ${shown}`)).toBeVisible();
  await deleteListed(page);
  await addEntry(page, "Globex", day, "+1 h", globex);
  await addEntry(page, "Acme Corp", day, "+15 min", acme);
  await expect(
    page.getByText(`${shown} – ${shown} · 2 entradas · Total 1 h 15 min (1.25\u00a0h)`),
  ).toBeVisible();

  // Client filter.
  let form = await filtersForm(page);
  await expect(form.getByLabel("Desde")).toHaveValue(day);
  await form.getByLabel("Cliente").selectOption({ label: "Globex" });
  await form.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/client=[0-9a-f-]{36}/);
  await expect(page.getByText(`${shown} – ${shown} · 1 entrada · Total 1 h (1.00\u00a0h)`)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: globex })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: acme })).toHaveCount(0);

  // Status filter on top; the filters survive a reload.
  form = await filtersForm(page);
  await form.getByLabel("Estado").selectOption({ label: "Pendiente" });
  await form.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/status=pending/);
  await expect(page.getByText("No hay entradas con estos filtros.")).toBeVisible();
  await page.reload();
  form = await filtersForm(page);
  await expect(form.getByLabel("Estado")).toHaveValue("pending");
  await expect(form.getByLabel("Cliente")).not.toHaveValue("");

  // Clearing goes back to the default range.
  await form.getByRole("link", { name: "Quitar filtros" }).click();
  await expect(page).toHaveURL(/\/horas$/);
  await expect(page.getByRole("listitem").filter({ hasText: globex })).toHaveCount(0);

  // Clean up.
  await page.goto(`/horas?from=${day}&to=${day}`);
  await deleteListed(page);
  await expect(page.getByText(`${shown} – ${shown} · sin entradas`)).toBeVisible();
});
