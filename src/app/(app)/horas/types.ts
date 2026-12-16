import type { EntryListItem } from "@/server/entries";

/** An active client, as the entry form needs it. */
export type ClientOption = { id: string; name: string };

/** An entry as the /horas page shows and edits it. */
export type EntryView = EntryListItem;
