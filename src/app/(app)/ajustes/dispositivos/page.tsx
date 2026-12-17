import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronLeftIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { describeUserAgent } from "@/domain/user-agent";
import { listDevices } from "@/server/devices";
import { getSettings } from "@/server/settings";
import { requireOwnerSession } from "@/server/session";
import { signOutDeviceAction, signOutOtherDevicesAction } from "./actions";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("devices");
  return { title: t("title") };
}

export default async function DevicesPage() {
  const t = await getTranslations("devices");
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/ajustes"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeftIcon className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
      </div>
      {/* Reads the session, so it streams in on every request and navigation. */}
      <Suspense fallback={<LoadingBlock className="h-24" />}>
        <DeviceList />
      </Suspense>
    </section>
  );
}

async function DeviceList() {
  const owner = await requireOwnerSession();
  const [t, format, devices, settings] = await Promise.all([
    getTranslations("devices"),
    getFormatter(),
    listDevices(owner.userId, owner.sessionId),
    getSettings(),
  ]);
  const hasOthers = devices.some((device) => !device.isCurrent);

  return (
    <div className="space-y-6">
      <ul className="divide-y rounded-lg border">
        {devices.map((device) => {
          const { browser, os } = describeUserAgent(device.userAgent);
          const name = t("deviceName", {
            browser: browser ?? t("unknownBrowser"),
            os: os ?? t("unknownOs"),
          });
          return (
            <li key={device.sessionId} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {name}
                  {device.isCurrent && <Badge variant="secondary">{t("thisDevice")}</Badge>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("lastActive", {
                    date: format.dateTime(device.lastActiveAt, {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      timeZone: settings.timezone,
                    }),
                  })}
                </p>
              </div>
              <form action={signOutDeviceAction}>
                <input type="hidden" name="sessionId" value={device.sessionId} />
                <Button type="submit" variant="outline" size="sm">
                  {t("signOut")}
                </Button>
              </form>
            </li>
          );
        })}
      </ul>

      {hasOthers && (
        <form action={signOutOtherDevicesAction}>
          <Button type="submit" variant="destructive">
            {t("signOutOthers")}
          </Button>
        </form>
      )}
    </div>
  );
}
