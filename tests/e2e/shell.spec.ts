import { expect, test } from "@playwright/test";

const sections = [
  { path: "/horas", label: "Horas" },
  { path: "/reportes", label: "Reportes" },
  { path: "/clientes", label: "Clientes" },
  { path: "/ajustes", label: "Ajustes" },
];

test("the root redirects to /horas", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/horas$/);
  await expect(page.getByRole("heading", { level: 1, name: "Horas" })).toBeVisible();
});

test("the Spanish navigation reaches every section", async ({ page }) => {
  await page.goto("/horas");
  const nav = page.getByRole("navigation", { name: "Navegación principal" }).filter({ visible: true });
  await expect(nav).toHaveCount(1);
  for (const { path, label } of sections) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  }
});
