import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon, MonitorSmartphoneIcon } from "lucide-react";
import { getEnv } from "@/env";
import { getSettings } from "@/server/settings";
import { requireOwnerSession } from "@/server/session";
import { SettingsForm } from "./settings-form";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

/** Every IANA time zone the runtime knows, plus the current value if it's missing. */
function timeZoneOptions(current: string): string[] {
  const zones = new Set(Intl.supportedValuesOf("timeZone"));
  zones.add("UTC");
  zones.add(current);
  return [...zones].sort();
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<LoadingBlock className="h-96" />}>
        <SettingsContent />
      </Suspense>
      <Link
        href="/ajustes/dispositivos"
        className="flex items-center gap-4 rounded-lg border p-4 transition-colors hover:bg-muted"
      >
        <MonitorSmartphoneIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="flex-1">
          <span className="block font-medium">{t("devicesLink")}</span>
          <span className="block text-sm text-muted-foreground">{t("devicesLinkDescription")}</span>
        </span>
        <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </div>
  );
}

async function SettingsContent() {
  await requireOwnerSession();
  const [t, settings] = await Promise.all([getTranslations("settings"), getSettings()]);
  const { GMAIL_USER, OWNER_EMAIL } = getEnv();

  return (
    <div className="grid gap-8 md:grid-cols-[2fr_1fr]">
      <section className="space-y-4 rounded-lg border p-4 md:p-6">
        <h2 className="text-lg font-medium">{t("formTitle")}</h2>
        <SettingsForm
          initial={{
            ownerName: settings.ownerName,
            defaultIvaPercent: settings.defaultIvaPercent,
            reminderAfterDays: String(settings.reminderAfterDays),
            timezone: settings.timezone,
          }}
          timeZones={timeZoneOptions(settings.timezone)}
        />
      </section>
      <section className="space-y-4 rounded-lg border p-4 md:p-6">
        <h2 className="text-lg font-medium">{t("accountTitle")}</h2>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-muted-foreground">{t("senderEmail")}</dt>
            <dd className="font-medium break-all">{GMAIL_USER ?? t("senderEmailMissing")}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("ownerEmail")}</dt>
            <dd className="font-medium break-all">{OWNER_EMAIL}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">{t("readOnlyHint")}</p>
      </section>
    </div>
  );
}
