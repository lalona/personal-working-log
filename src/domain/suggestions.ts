import { extractJiraKeys } from "./jira";

/** Lowercase, without accents and with single spaces, for matching ("Revisión" ~ "revision"). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Past descriptions that contain what's typed so far (2+ characters), most recent first,
 * with those that start with it ahead of the rest. Leaves out an exact match.
 */
export function suggestDescriptions(history: readonly string[], text: string, limit = 4): string[] {
  const query = normalizeForSearch(text);
  if (query.length < 2) return [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const description of new Set(history)) {
    const candidate = normalizeForSearch(description);
    if (candidate === query) continue;
    if (candidate.startsWith(query)) starts.push(description);
    else if (candidate.includes(query)) contains.push(description);
  }
  return [...starts, ...contains].slice(0, limit);
}

/** The Jira keys mentioned in `descriptions`, without repeats, in the order given. */
export function jiraKeysFrom(descriptions: readonly string[]): string[] {
  return [...new Set(descriptions.flatMap((description) => extractJiraKeys(description)))];
}

// A Jira key being typed: project letters, then optionally "-" and digits ("AB", "ABC-", "ABC-12").
const PARTIAL_KEY = /(?:^|\s)([A-Za-z][A-Za-z0-9_]*(?:-\d*)?)$/;

/**
 * Known Jira keys that complete the word at the end of the text, e.g. "ABC-1" →
 * "ABC-12", "ABC-123". Needs 2+ characters; case is ignored.
 */
export function suggestJiraKeys(keys: readonly string[], text: string, limit = 5): string[] {
  const word = PARTIAL_KEY.exec(text)?.[1];
  if (!word || word.length < 2) return [];
  const prefix = word.toUpperCase();
  return keys.filter((key) => key.startsWith(prefix) && key !== prefix).slice(0, limit);
}

/** Replaces the word at the end of the text with `key`, followed by a space. */
export function applyKeySuggestion(text: string, key: string): string {
  const match = PARTIAL_KEY.exec(text);
  if (!match?.[1]) return `${text}${key} `;
  return `${text.slice(0, text.length - match[1].length)}${key} `;
}
