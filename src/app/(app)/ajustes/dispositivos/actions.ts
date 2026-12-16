"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { signOutDevice, signOutOtherDevices } from "@/server/devices";
import { requireOwnerSession } from "@/server/session";

const sessionIdSchema = z.string().min(1).max(200);

/** Signs out one device. Signing out this device also clears its cookie and goes to /login. */
export async function signOutDeviceAction(formData: FormData): Promise<void> {
  const owner = await requireOwnerSession();
  const sessionId = sessionIdSchema.parse(formData.get("sessionId"));
  if (sessionId === owner.sessionId) {
    await auth.api.signOut({ headers: await headers() });
    redirect("/login");
  }
  await signOutDevice(owner.userId, sessionId);
  refresh();
}

export async function signOutOtherDevicesAction(): Promise<void> {
  const owner = await requireOwnerSession();
  await signOutOtherDevices(owner.userId, owner.sessionId);
  refresh();
}
