import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon, MonitorSmartphoneIcon } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  return (
    <div className="space-y-6">
      <PagePlaceholder section="settings" />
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
