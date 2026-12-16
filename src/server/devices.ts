import { and, desc, eq, gt, ne } from "drizzle-orm";
import { db } from "@/db/client";
import { session } from "@/db/schema";

export type Device = {
  sessionId: string;
  userAgent: string | null;
  lastActiveAt: Date;
  isCurrent: boolean;
};

/** The owner's signed-in devices (active sessions), most recently used first. */
export async function listDevices(userId: string, currentSessionId: string): Promise<Device[]> {
  const rows = await db
    .select({ id: session.id, userAgent: session.userAgent, updatedAt: session.updatedAt })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.updatedAt));
  return rows.map((row) => ({
    sessionId: row.id,
    userAgent: row.userAgent,
    lastActiveAt: row.updatedAt,
    isCurrent: row.id === currentSessionId,
  }));
}

/** Signs out one device. Only ever touches the given user's own sessions. */
export async function signOutDevice(userId: string, sessionId: string): Promise<void> {
  await db.delete(session).where(and(eq(session.id, sessionId), eq(session.userId, userId)));
}

/** Signs out every device except the current one. Returns how many were signed out. */
export async function signOutOtherDevices(userId: string, currentSessionId: string): Promise<number> {
  const deleted = await db
    .delete(session)
    .where(and(eq(session.userId, userId), ne(session.id, currentSessionId)))
    .returning({ id: session.id });
  return deleted.length;
}
