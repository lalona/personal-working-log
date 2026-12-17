import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { todayIn } from "@/domain/dates";
import { formatDuration } from "@/domain/duration";
import { UUID_PATTERN } from "@/domain/entry-filters";
import { cn } from "@/lib/utils";
import { listClientsWithUnsent, listUnsentEntries, type ClientUnsentSummary } from "@/server/reports";
import { getClient } from "@/server/clients";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { createDraftAction } from "../actions";
import { EntryPicker } from "../entry-picker";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports.newReport");
  return { title: t("title") };
}

export default async function NewReportPage({ searchParams }: PageProps<"/reportes/nuevo">) {
  const t = await getTranslations("reports.newReport");
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <Link href="/reportes" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2")}>
          <ArrowLeftIcon aria-hidden />
          {t("back")}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      </div>
      <Suspense fallback={<LoadingBlock className="h-40" />}>
        <NewReportContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function NewReportContent({
  searchParams,
}: {
  searchParams: PageProps<"/reportes/nuevo">["searchParams"];
}) {
  await requireOwnerSession();
  const params = await searchParams;
  const raw = Array.isArray(params.client) ? params.client[0] : params.client;
  const client = raw && UUID_PATTERN.test(raw) ? await getClient(raw.toLowerCase()) : null;
  if (!client || client.archivedAt) return <ClientChoice />;

  const [t, settings, entries] = await Promise.all([
    getTranslations("reports.newReport"),
    getSettings(),
    listUnsentEntries(client.id),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium">{client.name}</h2>
        <Link href="/reportes/nuevo" className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("changeClient")}
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          {t("noUnsent")}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("pickEntries")}</p>
          <EntryPicker
            entries={entries}
            initialSelected={entries.map((entry) => entry.id)}
            jiraBaseUrl={client.jiraBaseUrl}
            today={todayIn(settings.timezone, new Date())}
            action={createDraftAction}
            hiddenFields={{ clientId: client.id }}
            submitLabel={t("create")}
          />
        </>
      )}
    </div>
  );
}

async function ClientChoice() {
  const [t, all] = await Promise.all([getTranslations("reports.newReport"), listClientsWithUnsent()]);
  // Clients with work to send first; each group stays in name order (the sort is stable).
  const clients = all.toSorted((a, b) => Number(b.entryCount > 0) - Number(a.entryCount > 0));
  if (clients.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-4 text-sm">
        <p>{t("noClients")}</p>
        <Link href="/clientes/nuevo" className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("goToClients")}
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-medium">{t("pickClient")}</h2>
      <ul className="divide-y rounded-lg border">
        {clients.map((client) => (
          <li key={client.id}>
            <ClientLink
              client={client}
              label={
                client.entryCount === 0
                  ? t("nothingUnsent")
                  : t("unsent", { count: client.entryCount, duration: formatDuration(client.minutes) })
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ClientLink({ client, label }: { client: ClientUnsentSummary; label: string }) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{client.name}</span>
        <span className="block text-sm text-muted-foreground tabular-nums">{label}</span>
      </span>
      {client.entryCount > 0 && <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />}
    </>
  );
  if (client.entryCount === 0) {
    return <div className="flex items-center gap-3 p-4 text-muted-foreground">{content}</div>;
  }
  return (
    <Link
      href={`/reportes/nuevo?client=${client.id}`}
      className="flex items-center gap-3 p-4 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
    >
      {content}
    </Link>
  );
}
