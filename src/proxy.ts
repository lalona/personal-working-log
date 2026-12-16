import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check: no session cookie means straight to /login, before anything renders.
 * It only looks at the cookie; the owner pages and server actions check the session itself
 * (src/server/session.ts).
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except the public routes (/login, /r/*, /api/auth/*, /api/cron/*),
    // Next.js internals and files with an extension (favicon.ico, images…).
    "/((?!login|r/|api/auth/|api/cron/|_next/|.*\\..*).*)",
  ],
};
