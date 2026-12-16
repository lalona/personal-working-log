import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { clients } from "@/db/schema";
import type { ClientInput } from "@/domain/forms";

export type Client = typeof clients.$inferSelect;

/** Active clients (shown in the entry form) or archived ones, by name. */
export async function listClients({ archived }: { archived: boolean }): Promise<Client[]> {
  return db
    .select()
    .from(clients)
    .where(archived ? isNotNull(clients.archivedAt) : isNull(clients.archivedAt))
    .orderBy(asc(clients.name));
}

export async function getClient(id: string): Promise<Client | null> {
  const [row] = await db.select().from(clients).where(eq(clients.id, id));
  return row ?? null;
}

export async function createClient(input: ClientInput): Promise<Client> {
  const [row] = await db.insert(clients).values(input).returning();
  if (!row) throw new Error("Client could not be created");
  return row;
}

/**
 * Updates a client's details. Reports already sent keep their own snapshot of the rate,
 * IVA and reviewer (report_revisions), so they never change.
 */
export async function updateClient(id: string, input: ClientInput): Promise<Client | null> {
  const [row] = await db.update(clients).set(input).where(eq(clients.id, id)).returning();
  return row ?? null;
}

/** Archived clients disappear from the entry form but keep all their history. */
export async function setClientArchived(id: string, archived: boolean): Promise<Client | null> {
  const [row] = await db
    .update(clients)
    .set({ archivedAt: archived ? new Date() : null })
    .where(and(eq(clients.id, id), archived ? isNull(clients.archivedAt) : isNotNull(clients.archivedAt)))
    .returning();
  return row ?? (await getClient(id));
}
