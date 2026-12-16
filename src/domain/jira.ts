/** A Jira key such as `ABC-123`: project key, hyphen, number without a leading zero. */
const JIRA_KEY_PATTERN = /\b[A-Z][A-Z0-9_]+-[1-9]\d*\b/g;

/** Unique Jira keys in `text`, in order of first appearance. */
export function extractJiraKeys(text: string): string[] {
  return [...new Set(text.match(JIRA_KEY_PATTERN) ?? [])];
}

export type Segment = { type: "text"; value: string } | { type: "jira"; key: string; url?: string };

/**
 * Splits text into plain-text and Jira-key segments. The UI and the emails render these
 * segments as elements, so user text is never turned into HTML.
 * A key gets a `url` only when `jiraBaseUrl` is an https URL.
 */
export function toSegments(text: string, jiraBaseUrl?: string | null): Segment[] {
  const base =
    jiraBaseUrl && /^https:\/\/[^\s/]+/i.test(jiraBaseUrl) ? jiraBaseUrl.replace(/\/+$/, "") : null;
  const segments: Segment[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(JIRA_KEY_PATTERN)) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    const key = match[0];
    segments.push(base ? { type: "jira", key, url: `${base}/browse/${key}` } : { type: "jira", key });
    lastIndex = match.index + key.length;
  }
  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }
  return segments;
}

export type TicketMinutes = {
  /** `null` groups the entries without a Jira key (shown as "Sin ticket"). */
  key: string | null;
  minutes: number;
};

/**
 * Hours per ticket (I1, Q20). An entry with N keys splits its minutes evenly between them,
 * in whole minutes: any leftover minutes go one each to the first keys, so the result always
 * adds up to the total (15 min over 2 keys → 8 + 7). Entries without keys go under `null`.
 * Sorted by minutes descending; ties keep first-appearance order.
 */
export function minutesPerTicket(items: { minutes: number; description: string }[]): TicketMinutes[] {
  const totals = new Map<string | null, number>();
  const add = (key: string | null, minutes: number) => totals.set(key, (totals.get(key) ?? 0) + minutes);

  for (const { minutes, description } of items) {
    if (!Number.isInteger(minutes) || minutes < 0) {
      throw new RangeError(`minutes must be a non-negative integer, got ${minutes}`);
    }
    const keys = extractJiraKeys(description);
    if (keys.length === 0) {
      add(null, minutes);
      continue;
    }
    const share = Math.floor(minutes / keys.length);
    const leftover = minutes % keys.length;
    keys.forEach((key, index) => add(key, share + (index < leftover ? 1 : 0)));
  }

  return [...totals.entries()]
    .map(([key, minutes]) => ({ key, minutes }))
    .sort((a, b) => b.minutes - a.minutes);
}
