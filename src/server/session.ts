import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, isOwnerEmail } from "@/lib/auth";

export type OwnerSession = { userId: string; sessionId: string };

/**
 * The owner's session for this request, or null. Never refreshes the session: Server
 * Components can't set cookies, so refreshing happens in /api/auth/get-session, which
 * the app calls from the browser (see SessionKeepAlive).
 */
export async function getOwnerSession(): Promise<OwnerSession | null> {
  const result = await auth.api.getSession({
    headers: await headers(),
    query: { disableRefresh: true },
  });
  if (!result || !isOwnerEmail(result.user.email)) return null;
  return { userId: result.user.id, sessionId: result.session.id };
}

/** Use at the top of every owner page and server action. Redirects to /login when signed out. */
export async function requireOwnerSession(): Promise<OwnerSession> {
  const session = await getOwnerSession();
  if (!session) redirect("/login");
  return session;
}
