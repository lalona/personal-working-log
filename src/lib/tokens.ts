import { randomBytes } from "node:crypto";

/** A secret, unguessable token for approval links: 32 random bytes, base64url (43 characters). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}
