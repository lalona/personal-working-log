import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import type { SettingsInput } from "@/domain/forms";

export type Settings = typeof settings.$inferSelect;

/** The single settings row, created with its defaults the first time it's read. */
export async function getSettings(): Promise<Settings> {
  const [existing] = await db.select().from(settings).where(eq(settings.id, 1));
  if (existing) return existing;
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing({ target: settings.id });
  const [created] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!created) throw new Error("Settings row could not be created");
  return created;
}

export async function updateSettings(input: SettingsInput): Promise<Settings> {
  const [row] = await db
    .insert(settings)
    .values({ id: 1, ...input })
    .onConflictDoUpdate({ target: settings.id, set: { ...input, updatedAt: new Date() } })
    .returning();
  if (!row) throw new Error("Settings could not be saved");
  return row;
}
