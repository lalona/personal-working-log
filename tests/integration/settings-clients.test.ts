import { describe, expect, it } from "vitest";
import type { ClientInput } from "@/domain/forms";
import { createClient, getClient, listClients, setClientArchived, updateClient } from "@/server/clients";
import { getSettings, updateSettings } from "@/server/settings";

const input: ClientInput = {
  name: "Acme",
  reviewerName: "Ana",
  reviewerEmail: "ana@acme.example",
  rateUsd: "40.00",
  ivaPercent: "16.00",
  emailLanguage: "es",
  jiraBaseUrl: "https://acme.atlassian.net",
};

describe("settings", () => {
  it("creates the row with the defaults on first read", async () => {
    expect(await getSettings()).toMatchObject({
      id: 1,
      ownerName: "",
      defaultIvaPercent: "16.00",
      reminderAfterDays: 3,
      timezone: "America/Denver",
    });
  });

  it("saves changes, with or without an existing row", async () => {
    await updateSettings({
      ownerName: "Eduardo",
      defaultIvaPercent: "8.00",
      reminderAfterDays: 5,
      timezone: "America/Mexico_City",
    });
    await updateSettings({
      ownerName: "Eduardo R.",
      defaultIvaPercent: "8.00",
      reminderAfterDays: 5,
      timezone: "America/Mexico_City",
    });
    expect(await getSettings()).toMatchObject({
      ownerName: "Eduardo R.",
      defaultIvaPercent: "8.00",
      reminderAfterDays: 5,
      timezone: "America/Mexico_City",
    });
  });
});

describe("clients", () => {
  it("creates, reads and updates a client", async () => {
    const created = await createClient(input);
    expect(created).toMatchObject({ ...input, archivedAt: null });

    const updated = await updateClient(created.id, {
      ...input,
      rateUsd: "45.50",
      jiraBaseUrl: null,
      emailLanguage: "en",
    });
    expect(updated).toMatchObject({ rateUsd: "45.50", jiraBaseUrl: null, emailLanguage: "en" });
    expect((await getClient(created.id))?.rateUsd).toBe("45.50");
  });

  it("returns null for unknown clients", async () => {
    const missing = "00000000-0000-0000-0000-000000000000";
    expect(await getClient(missing)).toBeNull();
    expect(await updateClient(missing, input)).toBeNull();
    expect(await setClientArchived(missing, true)).toBeNull();
  });

  it("archives and unarchives, splitting the active and archived lists", async () => {
    const acme = await createClient(input);
    await createClient({ ...input, name: "Globex" });
    await createClient({ ...input, name: "Initech" });

    const archived = await setClientArchived(acme.id, true);
    expect(archived?.archivedAt).toBeInstanceOf(Date);
    expect((await listClients({ archived: false })).map((c) => c.name)).toEqual(["Globex", "Initech"]);
    expect((await listClients({ archived: true })).map((c) => c.name)).toEqual(["Acme"]);

    // Archiving twice keeps the original date.
    const again = await setClientArchived(acme.id, true);
    expect(again?.archivedAt?.getTime()).toBe(archived?.archivedAt?.getTime());

    await setClientArchived(acme.id, false);
    expect((await listClients({ archived: false })).map((c) => c.name)).toEqual([
      "Acme",
      "Globex",
      "Initech",
    ]);
    expect(await listClients({ archived: true })).toEqual([]);
  });
});
