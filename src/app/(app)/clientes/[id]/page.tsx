import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ChevronLeftIcon } from "lucide-react";
import { z } from "zod";
import { getClient } from "@/server/clients";
import { requireOwnerSession } from "@/server/session";
import { updateClientAction } from "../actions";
import { ClientForm } from "../client-form";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("editTitle") };
}

export default async function EditClientPage({ params }: PageProps<"/clientes/[id]">) {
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
        <h1 className="text-2xl font-semibold tracking-tight">{t("editTitle")}</h1>
      </div>
      <Suspense fallback={<LoadingBlock className="h-96" />}>
        <EditClientForm params={params} />
      </Suspense>
    </section>
  );
}

async function EditClientForm({ params }: { params: PageProps<"/clientes/[id]">["params"] }) {
  await requireOwnerSession();
  const { id } = await params;
  const parsed = z.uuid().safeParse(id);
  const client = parsed.success ? await getClient(parsed.data) : null;
  if (!client) notFound();
  return (
    <ClientForm
      action={updateClientAction.bind(null, client.id)}
      initial={{
        name: client.name,
        reviewerName: client.reviewerName,
        reviewerEmail: client.reviewerEmail,
        rateUsd: client.rateUsd,
        ivaPercent: client.ivaPercent,
        emailLanguage: client.emailLanguage,
        jiraBaseUrl: client.jiraBaseUrl ?? "",
      }}
    />
  );
}
