/** What happened to a report, oldest first, for the report detail. */
export type TimelineEvent =
  | { kind: "sent"; at: Date; revision: number }
  | { kind: "resent"; at: Date; revision: number }
  | { kind: "opened"; at: Date; revision: number }
  | { kind: "reminder"; at: Date; revision: number }
  | { kind: "approved"; at: Date; revision: number; by: string | null }
  | { kind: "changes_requested"; at: Date; revision: number; by: string | null; comment: string | null }
  | { kind: "cancelled"; at: Date; revision: number };

export type TimelineRevision = {
  id: string;
  revision: number;
  status: "sent" | "approved" | "changes_requested" | "cancelled";
  sentAt: Date;
  firstOpenedAt: Date | null;
  decidedAt: Date | null;
  decisionByName: string | null;
  decisionComment: string | null;
};

export type TimelineEmail = {
  revisionId: string | null;
  kind: "magic_link" | "report" | "reminder" | "owner_decision";
  status: "sent" | "failed";
  createdAt: Date;
};

/**
 * Builds the timeline from the revisions and their emails. The first report email of a
 * revision is the send itself; later delivered ones are resends. Only delivered reminders
 * count. `cancelledAt` is when the report was cancelled, if it was (its latest revision).
 */
export function buildTimeline(
  revisions: readonly TimelineRevision[],
  emails: readonly TimelineEmail[],
  cancelledAt: Date | null,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const byId = new Map(revisions.map((revision) => [revision.id, revision]));

  for (const r of revisions) {
    events.push({ kind: "sent", at: r.sentAt, revision: r.revision });
    if (r.firstOpenedAt) events.push({ kind: "opened", at: r.firstOpenedAt, revision: r.revision });
    if (r.decidedAt && r.status === "approved") {
      events.push({ kind: "approved", at: r.decidedAt, revision: r.revision, by: r.decisionByName });
    }
    if (r.decidedAt && r.status === "changes_requested") {
      events.push({
        kind: "changes_requested",
        at: r.decidedAt,
        revision: r.revision,
        by: r.decisionByName,
        comment: r.decisionComment,
      });
    }
  }

  const seenReportEmail = new Set<string>();
  const delivered = emails
    .filter((email) => email.status === "sent" && email.revisionId && byId.has(email.revisionId))
    .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const email of delivered) {
    const revision = byId.get(email.revisionId!)!;
    if (email.kind === "reminder") {
      events.push({ kind: "reminder", at: email.createdAt, revision: revision.revision });
    } else if (email.kind === "report") {
      if (seenReportEmail.has(revision.id)) {
        events.push({ kind: "resent", at: email.createdAt, revision: revision.revision });
      }
      seenReportEmail.add(revision.id);
    }
  }

  const latest = revisions.reduce<TimelineRevision | null>(
    (max, r) => (max === null || r.revision > max.revision ? r : max),
    null,
  );
  if (cancelledAt && latest) events.push({ kind: "cancelled", at: cancelledAt, revision: latest.revision });

  // Stable: same-instant events keep the order above (sent before its first resend, etc.).
  return events.toSorted((a, b) => a.at.getTime() - b.at.getTime());
}
