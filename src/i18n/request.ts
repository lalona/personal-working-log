import { getRequestConfig } from "next-intl/server";
import messages from "@/messages/es.json" with { type: "json" };

/** The UI has a single locale, without locale routing. Emails pick `es` or `en` per client. */
export const UI_LOCALE = "es-MX";

/**
 * next-intl's default time zone. Code that formats a moment in time (not a calendar date)
 * passes the owner's time zone from settings explicitly; reading the database here would make
 * every page dynamic.
 */
export const DEFAULT_TIME_ZONE = "America/Denver";

export default getRequestConfig(() => ({
  locale: UI_LOCALE,
  messages,
  timeZone: DEFAULT_TIME_ZONE,
}));
