import { expect, test } from "@playwright/test";

// The login email, end to end: the form sends it through the Mailer, Mailpit receives it,
// and its link signs in. Runs only with MAIL_TRANSPORT=mailpit, so it never reaches a real
// inbox, and once (desktop): it creates a session for the owner.

const MAILPIT = "http://127.0.0.1:8025/api/v1";

function loadEnv(): Record<string, string | undefined> {
  try {
    process.loadEnvFile(".env");
  } catch {
    // CI sets the variables directly.
  }
  return process.env;
}

type MailpitSummary = { ID: string; Created: string };

test.describe("login email through Mailpit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("arrives in Mailpit with a working link", async ({ page, browser }, testInfo) => {
    const env = loadEnv();
    test.skip(env.MAIL_TRANSPORT !== "mailpit", "Needs MAIL_TRANSPORT=mailpit");
    test.skip(testInfo.project.name !== "desktop", "Runs once, in the desktop project");
    const ownerEmail = env.OWNER_EMAIL!;
    const requestedAt = Date.now();

    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(ownerEmail);
    await page.getByRole("button", { name: "Enviarme un enlace" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(/Te enviamos un enlace a tu correo/);

    // The newest login email to the owner, sent after the request.
    const query = encodeURIComponent(
      `to:"${ownerEmail}" subject:"Tu enlace para entrar al registro de horas"`,
    );
    let id = "";
    await expect
      .poll(async () => {
        const { messages } = (await (await fetch(`${MAILPIT}/search?query=${query}`)).json()) as {
          messages: MailpitSummary[];
        };
        id = messages.find((message) => Date.parse(message.Created) >= requestedAt - 1_000)?.ID ?? "";
        return id;
      })
      .not.toBe("");
    const message = (await (await fetch(`${MAILPIT}/message/${id}`)).json()) as {
      HTML: string;
      Text: string;
    };
    expect(message.HTML).toContain("Entrar");
    const link = message.Text.match(/https?:\/\/\S+/)?.[0];
    expect(link).toMatch(/\/api\/auth\/magic-link\/verify\?token=/);

    // The link signs in, in a fresh browser.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const fresh = await context.newPage();
    await fresh.goto(link!);
    await expect(fresh).toHaveURL(/\/horas$/);
    await expect(fresh.getByRole("heading", { level: 1, name: "Horas" })).toBeVisible();
    await context.close();
  });
});
