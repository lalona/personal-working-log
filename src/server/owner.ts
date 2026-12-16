import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { user } from "@/db/schema";

/**
 * Creates the owner's user for `email` if it doesn't exist yet. Sign-up is disabled, so
 * this is the only way a user is ever created. Returns the user's id.
 */
export async function ensureOwnerUser(email: string): Promise<{ id: string; created: boolean }> {
  const normalized = email.trim().toLowerCase();
  const [inserted] = await db
    .insert(user)
    .values({ id: randomUUID(), email: normalized, name: "", emailVerified: true })
    .onConflictDoNothing({ target: user.email })
    .returning({ id: user.id });
  if (inserted) return { id: inserted.id, created: true };

  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, normalized));
  if (!existing) throw new Error("Owner user could not be created");
  return { id: existing.id, created: false };
}
