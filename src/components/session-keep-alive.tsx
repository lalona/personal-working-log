"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";

/**
 * Calls /api/auth/get-session once per app load. Better Auth then renews the session and its
 * cookie (at most once a day), so each device stays signed in for 90 days from its last use.
 */
export function SessionKeepAlive() {
  useEffect(() => {
    void authClient.getSession();
  }, []);
  return null;
}
