import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, emailLog, reportRevisions, reports, timeEntries } from "@/db/schema";
import { consoleOutbox } from "@/lib/mailer";
import { updateEntry } from "@/server/entries";
import { cancelReport } from "@/server/report-followup";
import { getSendPreview, sendReport, type SendFx } from "@/server/report-send";
import { createDraft, getReport } from "@/server/reports";
import { decideReview, getReviewState, markOpened, ReviewError } from "@/server/review";

const owner = vi.hoisted(() => ({ session: null as null | { userId: string; sessionId: string } }));
vi.mock("@/server/session", () => ({ getOwnerSession: vi.fn(async () => owner.session) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(
    async () => new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "user-agent": "TestBrowser/1.0" }),
  ),
}));
const { decideAction } = await import("@/app/r/[token]/actions");

const FX: SendFx = { rate: "18.4930", date: "2026-12-11", source: "banxico" };
let acmeId = "";

async function sentReport() {
  const [entry] = await db
    .insert(timeEntries)
    .values({ clientId: acmeId, workDate: "2026-12-01", minutes: 735, description: "ACME-1 trabajo" })
    .returning({ id: timeEntries.id });
  const reportId = await createDraft({ clientId: acmeId, entryIds: [entry!.id] });
  const { fingerprint } = await getSendPreview(reportId, FX);
  await sendReport({ reportId, fingerprint, fx: FX });
  const report = await getReport(reportId);
  return { reportId, entryId: entry!.id, token: report!.revision!.token, revisionId: report!.revision!.id };
}

const approve = { decision: "approved" as const, name: "Ana Revisora", comment: null };
const changes = { decision: "changes_requested" as const, name: "Ana Revisora", comment: "Falta ACME-2" };

async function expectReviewError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((error) => error instanceof ReviewError && error.code === code);
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(async () => {
  owner.session = null;
  consoleOutbox.length = 0;
  const [row] = await db
    .insert(clients)
    .values({
      name: "Acme Corp",
      reviewerName: "Ana",
      reviewerEmail: "ana@example.com",
      rateUsd: "40.00",
      ivaPercent: "16.00",
    })
    .returning({ id: clients.id });
  acmeId = row!.id;
});

describe("getReviewState", () => {
  it("is pending for a sent report, then decided", async () => {
    const { token } = await sentReport();
    expect(await getReviewState(token)).toMatchObject({
      kind: "pending",
      revision: { totalMxn: "10511.42" },
    });
    await decideReview({ token, input: approve, ip: null, userAgent: null });
    expect(await getReviewState(token)).toMatchObject({ kind: "decided", revision: { status: "approved" } });
  });

  it("is invalid for a malformed or unknown token, and for a cancelled report", async () => {
    expect(await getReviewState("vista-previa")).toEqual({ kind: "invalid" });
    expect(await getReviewState("A".repeat(43))).toEqual({ kind: "invalid" });
    const { reportId, token } = await sentReport();
    await cancelReport(reportId);
    expect(await getReviewState(token)).toEqual({ kind: "invalid" });
  });

  it("says an older revision was updated", async () => {
    const { reportId, token } = await sentReport();
    // A newer send (Phase 10 creates it; here the report just points past revision 1).
    await db.update(reports).set({ currentRevision: 2 }).where(eq(reports.id, reportId));
    expect(await getReviewState(token)).toEqual({ kind: "updated", language: "es" });
    await expectReviewError(decideReview({ token, input: approve, ip: null, userAgent: null }), "updated");
  });
});

describe("markOpened", () => {
  it("keeps the first visit's time", async () => {
    const { revisionId } = await sentReport();
    await markOpened(revisionId);
    const [first] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));
    expect(first?.firstOpenedAt).toBeInstanceOf(Date);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await markOpened(revisionId);
    const [second] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));
    expect(second?.firstOpenedAt).toEqual(first?.firstOpenedAt);
  });
});

describe("decideReview", () => {
  it("approves: saves the signature, updates the report and emails the owner", async () => {
    const { reportId, token, revisionId, entryId } = await sentReport();
    consoleOutbox.length = 0;
    await decideReview({ token, input: approve, ip: "203.0.113.7", userAgent: "TestBrowser/1.0" });

    const [revision] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));
    expect(revision).toMatchObject({
      status: "approved",
      decisionByName: "Ana Revisora",
      decisionComment: null,
      decisionIp: "203.0.113.7",
      decisionUserAgent: "TestBrowser/1.0",
      decidedAt: expect.any(Date),
    });
    expect((await getReport(reportId))?.status).toBe("approved");

    expect(consoleOutbox).toHaveLength(1);
    expect(consoleOutbox[0]).toMatchObject({ to: "owner@example.com" });
    expect(consoleOutbox[0]!.text).toContain("Ana Revisora");
    expect(consoleOutbox[0]!.text).toContain(`http://localhost:3000/reportes/${reportId}`);
    const logs = await db.select().from(emailLog).where(eq(emailLog.kind, "owner_decision"));
    expect(logs).toEqual([expect.objectContaining({ revisionId, status: "sent" })]);

    // Approved entries stay locked.
    await expect(
      updateEntry(entryId, {
        clientId: acmeId,
        workDate: "2026-12-01",
        minutes: 60,
        startTime: null,
        endTime: null,
        description: "x",
      }),
    ).rejects.toMatchObject({ code: "locked" });
  });

  it("requests changes with the comment; the entries become editable", async () => {
    const { reportId, token, entryId } = await sentReport();
    await decideReview({ token, input: changes, ip: null, userAgent: null });
    expect(await getReport(reportId)).toMatchObject({
      status: "changes_requested",
      revision: { status: "changes_requested", decisionComment: "Falta ACME-2" },
    });
    expect(consoleOutbox.at(-1)!.text).toContain("Falta ACME-2");
    await updateEntry(entryId, {
      clientId: acmeId,
      workDate: "2026-12-01",
      minutes: 60,
      startTime: null,
      endTime: null,
      description: "x",
    });
  });

  it("records a single decision when submitted twice at once", async () => {
    const { token } = await sentReport();
    consoleOutbox.length = 0;
    const results = await Promise.allSettled([
      decideReview({ token, input: approve, ip: null, userAgent: null }),
      decideReview({ token, input: changes, ip: null, userAgent: null }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "alreadyDecided" });
    expect(consoleOutbox).toHaveLength(1);
  });

  it("refuses after a decision, after a cancel, and for unknown tokens", async () => {
    const first = await sentReport();
    await decideReview({ token: first.token, input: approve, ip: null, userAgent: null });
    await expectReviewError(
      decideReview({ token: first.token, input: changes, ip: null, userAgent: null }),
      "alreadyDecided",
    );

    const second = await sentReport();
    await cancelReport(second.reportId);
    await expectReviewError(
      decideReview({ token: second.token, input: approve, ip: null, userAgent: null }),
      "invalid",
    );
    await expectReviewError(
      decideReview({ token: "B".repeat(43), input: approve, ip: null, userAgent: null }),
      "invalid",
    );
  });
});

describe("decideAction", () => {
  it("records the decision with the IP and user agent of the request", async () => {
    const { token, revisionId } = await sentReport();
    expect(await decideAction({}, form({ token, decision: "approved", name: "  Ana  Revisora " }))).toEqual(
      {},
    );
    const [revision] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));
    expect(revision).toMatchObject({
      decisionByName: "Ana Revisora",
      decisionIp: "203.0.113.7",
      decisionUserAgent: "TestBrowser/1.0",
    });
    expect(await decideAction({}, form({ token, decision: "approved", name: "Ana Revisora" }))).toEqual({
      error: "alreadyDecided",
    });
  });

  it("returns field errors, and refuses the owner", async () => {
    const { token } = await sentReport();
    expect(
      await decideAction({}, form({ token, decision: "changes_requested", name: "A", comment: "" })),
    ).toEqual({
      fieldErrors: { name: "nameRequired", comment: "commentRequired" },
    });
    expect(await decideAction({}, form({ token, decision: "maybe", name: "Ana Revisora" }))).toEqual({
      error: "invalid",
    });

    owner.session = { userId: "owner", sessionId: "s" };
    expect(await decideAction({}, form({ token, decision: "approved", name: "Ana Revisora" }))).toEqual({
      error: "ownerPreview",
    });
    expect((await getReviewState(token)).kind).toBe("pending");
  });
});
