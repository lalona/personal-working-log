import { getRequestConfig } from "next-intl/server";
import messages from "@/messages/es.json" with { type: "json" };

/** The UI has a single locale, without locale routing. Emails pick `es` or `en` per client. */
export const UI_LOCALE = "es-MX";

/** Used until the owner's time zone is read from settings (Phase 4). */
export const DEFAULT_TIME_ZONE = "America/Denver";

export default getRequestConfig(() => ({
  locale: UI_LOCALE,
  messages,
  timeZone: DEFAULT_TIME_ZONE,
}));
