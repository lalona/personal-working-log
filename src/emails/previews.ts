import { magicLinkEmail } from "./magic-link-email";
import { ownerDecisionEmail } from "./owner-decision-email";
import { reminderEmail } from "./reminder-email";
import type { RenderedEmail } from "./render";
import { reportEmail } from "./report-email";
import {
  sampleMagicLinkEmail,
  sampleOwnerDecisionEmail,
  sampleReminderEmail,
  sampleReportEmail,
} from "./samples";

/** Every template with sample data, for the development preview at /dev/emails. */
export const EMAIL_PREVIEWS = {
  "report-es": () => reportEmail(sampleReportEmail("es")),
  "report-en": () => reportEmail(sampleReportEmail("en")),
  "reminder-es": () => reminderEmail(sampleReminderEmail("es")),
  "reminder-en": () => reminderEmail(sampleReminderEmail("en")),
  "owner-decision-changes": () => ownerDecisionEmail(sampleOwnerDecisionEmail("changes_requested")),
  "owner-decision-approved": () => ownerDecisionEmail(sampleOwnerDecisionEmail("approved")),
  "magic-link": () => magicLinkEmail(sampleMagicLinkEmail()),
} satisfies Record<string, () => Promise<RenderedEmail>>;

export type EmailPreviewName = keyof typeof EMAIL_PREVIEWS;

export function isEmailPreviewName(name: string): name is EmailPreviewName {
  return Object.hasOwn(EMAIL_PREVIEWS, name);
}
