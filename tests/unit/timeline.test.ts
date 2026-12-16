import { describe, expect, it } from "vitest";
import { buildTimeline, type TimelineEmail, type TimelineRevision } from "@/domain/timeline";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 10, 12, minutes));

function revision(overrides: Partial<TimelineRevision> = {}): TimelineRevision {
  return {
    id: "r1",
    revision: 1,
    status: "sent",
    sentAt: at(0),
    firstOpenedAt: null,
    decidedAt: null,
    decisionByName: null,
    decisionComment: null,
    ...overrides,
  };
}

function email(
  kind: TimelineEmail["kind"],
  minutes: number,
  status: TimelineEmail["status"] = "sent",
  revisionId = "r1",
) {
  return { kind, status, createdAt: at(minutes), revisionId };
}

describe("buildTimeline", () => {
  it("lists send, opening, resends, reminders and decision in time order", () => {
    const events = buildTimeline(
      [revision({ status: "approved", firstOpenedAt: at(30), decidedAt: at(50), decisionByName: "Ana" })],
      [email("report", 0), email("reminder", 40), email("report", 20), email("reminder", 45, "failed")],
      null,
    );
    expect(events.map((e) => [e.kind, e.at.getUTCMinutes()])).toEqual([
      ["sent", 0],
      ["resent", 20],
      ["opened", 30],
      ["reminder", 40],
      ["approved", 50],
    ]);
    expect(events.at(-1)).toMatchObject({ by: "Ana" });
  });

  it("doesn't count a failed first email as a resend once the retry goes out", () => {
    const events = buildTimeline([revision()], [email("report", 0, "failed"), email("report", 5)], null);
    expect(events.map((e) => e.kind)).toEqual(["sent"]);
  });

  it("shows changes requested with the comment, and cancellation on the latest revision", () => {
    const events = buildTimeline(
      [
        revision({
          status: "changes_requested",
          decidedAt: at(10),
          decisionByName: "Ana",
          decisionComment: "Falta ACME-3",
        }),
        revision({ id: "r2", revision: 2, sentAt: at(20), status: "cancelled" }),
      ],
      [email("owner_decision", 11), email("magic_link", 12, "sent", null as unknown as string)],
      at(30),
    );
    expect(events).toEqual([
      { kind: "sent", at: at(0), revision: 1 },
      { kind: "changes_requested", at: at(10), revision: 1, by: "Ana", comment: "Falta ACME-3" },
      { kind: "sent", at: at(20), revision: 2 },
      { kind: "cancelled", at: at(30), revision: 2 },
    ]);
  });

  it("is empty without revisions", () => {
    expect(buildTimeline([], [], null)).toEqual([]);
  });
});
