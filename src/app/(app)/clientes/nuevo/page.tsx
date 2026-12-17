import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ChevronLeftIcon } from "lucide-react";
import { getSettings } from "@/server/settings";
import { requireOwnerSession } from "@/server/session";
import { createClientAction } from "../actions";
import { ClientForm } from "../client-form";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("newTitle") };
}

export default async function NewClientPage() {
  const t = await getTranslations("clients");
  return (
    <section className="max-w-2xl space-y-6">
      <div className="space-y-2">
        <Link
          href="/clientes"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeftIcon className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{t("newTitle")}</h1>
      </div>
      <Suspense fallback={<LoadingBlock className="h-96" />}>
        <NewClientForm />
      </Suspense>
    </section>
  );
}

async function NewClientForm() {
  await requireOwnerSession();
  const settings = await getSettings();
  return (
    <ClientForm
      action={createClientAction}
      initial={{
        name: "",
        reviewerName: "",
        reviewerEmail: "",
        rateUsd: "",
        // New clients start with the default IVA from Ajustes.
        ivaPercent: settings.defaultIvaPercent,
        emailLanguage: "es",
        jiraBaseUrl: "",
      }}
    />
  );
}
