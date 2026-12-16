import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { clients, reportRevisions, reports, settings, timeEntries } from "@/db/schema";

/** Expects the query to fail on the named database constraint. */
async function expectConstraint(query: PromiseLike<unknown>, constraint: string): Promise<void> {
  let error: unknown;
  try {
    await query;
  } catch (caught) {
    error = caught;
  }
  expect(error, `expected a violation of ${constraint}`).toBeDefined();
  const pgError = ((error as { cause?: unknown }).cause ?? error) as { constraint_name?: string };
  expect(pgError.constraint_name).toBe(constraint);
}

const clientValues = {
  name: "Acme",
  reviewerName: "Ana",
  reviewerEmail: "ana@acme.example",
  rateUsd: "40.00",
  ivaPercent: "16.00",
};

async function createClient(overrides: Partial<typeof clients.$inferInsert> = {}) {
  const [client] = await db
    .insert(clients)
    .values({ ...clientValues, ...overrides })
    .returning();
  if (!client) throw new Error("no client");
  return client;
}

function entry(clientId: string, overrides: Partial<typeof timeEntries.$inferInsert> = {}) {
  return { clientId, workDate: "2026-12-11", minutes: 15, description: "ABC-1 trabajo", ...overrides };
}

describe("time_entries.minutes", () => {
  it.each([10, 20, 0, -15, 7])("rejects %i minutes at the database level", async (minutes) => {
    const client = await createClient();
    await expectConstraint(
      db.insert(timeEntries).values(entry(client.id, { minutes })),
      "time_entries_minutes_quarter",
    );
  });

  it.each([15, 30, 75, 480])("accepts %i minutes", async (minutes) => {
    const client = await createClient();
    const [row] = await db.insert(timeEntries).values(entry(client.id, { minutes })).returning();
    expect(row?.minutes).toBe(minutes);
  });
});

describe("time_entries", () => {
  it("stores work_date as a plain calendar date", async () => {
    const client = await createClient();
    const [row] = await db
      .insert(timeEntries)
      .values(entry(client.id, { workDate: "2026-12-31" }))
      .returning();
    expect(row?.workDate).toBe("2026-12-31");
  });

  it("rejects a blank description", async () => {
    const client = await createClient();
    await expectConstraint(
      db.insert(timeEntries).values(entry(client.id, { description: "  \n " })),
      "time_entries_description_not_blank",
    );
  });

  it("needs both start and end time, with end after start", async () => {
    const client = await createClient();
    await expectConstraint(
      db.insert(timeEntries).values(entry(client.id, { startTime: "09:00" })),
      "time_entries_start_end_pair",
    );
    await expectConstraint(
      db.insert(timeEntries).values(entry(client.id, { startTime: "10:00", endTime: "09:00" })),
      "time_entries_start_end_pair",
    );
    const [row] = await db
      .insert(timeEntries)
      .values(entry(client.id, { minutes: 75, startTime: "09:00", endTime: "10:08" }))
      .returning();
    expect(row?.startTime).toBe("09:00:00");
  });

  it("can't reference a missing client", async () => {
    await expectConstraint(
      db.insert(timeEntries).values(entry("00000000-0000-0000-0000-000000000000")),
      "time_entries_client_id_clients_id_fk",
    );
  });
});

describe("clients", () => {
  it.each(["0", "-1"])("rejects rate %s", async (rateUsd) => {
    await expectConstraint(db.insert(clients).values({ ...clientValues, rateUsd }), "clients_rate_positive");
  });

  it.each(["-0.01", "100.01"])("rejects IVA %s", async (ivaPercent) => {
    await expectConstraint(db.insert(clients).values({ ...clientValues, ivaPercent }), "clients_iva_range");
  });

  it.each(["http://acme.atlassian.net", "https://acme.atlassian.net/", "acme.atlassian.net", "https://"])(
    "rejects the Jira URL %j",
    async (jiraBaseUrl) => {
      await expectConstraint(
        db.insert(clients).values({ ...clientValues, jiraBaseUrl }),
        "clients_jira_base_url_format",
      );
    },
  );

  it("keeps money exact as strings, with its scale", async () => {
    const client = await createClient({
      rateUsd: "35.5",
      ivaPercent: "0",
      jiraBaseUrl: "https://x.atlassian.net",
    });
    expect(client.rateUsd).toBe("35.50");
    expect(client.ivaPercent).toBe("0.00");
    expect(client.emailLanguage).toBe("es");
  });
});

describe("settings", () => {
  it("has defaults and allows only one row", async () => {
    const [row] = await db.insert(settings).values({}).returning();
    expect(row).toMatchObject({
      id: 1,
      defaultIvaPercent: "16.00",
      reminderAfterDays: 3,
      timezone: "America/Denver",
    });
    await expectConstraint(db.insert(settings).values({ id: 2 }), "settings_single_row");
  });
});

describe("report_revisions", () => {
  async function createRevision(reportId: string, revision: number, token: string) {
    return db.insert(reportRevisions).values({
      reportId,
      revision,
      token,
      clientName: "Acme",
      reviewerName: "Ana",
      reviewerEmail: "ana@acme.example",
      emailLanguage: "es",
      rateUsd: "40.00",
      ivaPercent: "16.00",
      fxRate: "18.4930",
      fxDate: "2026-12-11",
      fxSource: "banxico",
      totalMinutes: 735,
      subtotalUsd: "490.00",
      subtotalMxn: "9061.57",
      ivaMxn: "1449.85",
      totalMxn: "10511.42",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-11",
    });
  }

  it("keeps the FX rate's 4 decimals and enforces unique tokens and revision numbers", async () => {
    const client = await createClient();
    const [report] = await db.insert(reports).values({ clientId: client.id }).returning();
    if (!report) throw new Error("no report");
    expect(report).toMatchObject({ status: "draft", currentRevision: 0 });

    await createRevision(report.id, 1, "token-a");
    const [stored] = await db.select().from(reportRevisions);
    expect(stored).toMatchObject({
      fxRate: "18.4930",
      totalMxn: "10511.42",
      status: "sent",
      remindersSent: 0,
    });

    await expectConstraint(createRevision(report.id, 2, "token-a"), "report_revisions_token_unique");
    await expectConstraint(
      createRevision(report.id, 1, "token-b"),
      "report_revisions_report_id_revision_unique",
    );
  });
});
