import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { PlusIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { formatUSD } from "@/domain/format";
import { listClients, type Client } from "@/server/clients";
import { requireOwnerSession } from "@/server/session";
import { setClientArchivedAction } from "./actions";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("title") };
}

export default async function ClientsPage() {
  const t = await getTranslations("clients");
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <Link href="/clientes/nuevo" className={buttonVariants()}>
          <PlusIcon aria-hidden />
          {t("new")}
        </Link>
      </div>
      <Suspense fallback={<LoadingBlock className="h-40" />}>
        <ClientLists />
      </Suspense>
    </section>
  );
}

async function ClientLists() {
  await requireOwnerSession();
  const [t, active, archived] = await Promise.all([
    getTranslations("clients"),
    listClients({ archived: false }),
    listClients({ archived: true }),
  ]);
  return (
    <Tabs defaultValue="active">
      <TabsList>
        <TabsTrigger value="active">
          {t("tabActive")} ({active.length})
        </TabsTrigger>
        <TabsTrigger value="archived">
          {t("tabArchived")} ({archived.length})
        </TabsTrigger>
      </TabsList>
      <TabsContent value="active">
        <ClientList clients={active} empty={t("emptyActive")} />
      </TabsContent>
      <TabsContent value="archived">
        <ClientList clients={archived} empty={t("emptyArchived")} />
      </TabsContent>
    </Tabs>
  );
}

async function ClientList({ clients, empty }: { clients: Client[]; empty: string }) {
  const t = await getTranslations("clients");
  if (clients.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="divide-y rounded-lg border">
      {clients.map((client) => (
        <li key={client.id} className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 basis-full space-y-1 sm:flex-1 sm:basis-0">
            <p className="font-medium">{client.name}</p>
            <p className="text-sm break-all text-muted-foreground">
              {client.reviewerName} · {client.reviewerEmail}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("summary", {
                rate: formatUSD(client.rateUsd).replace("USD ", ""),
                iva: client.ivaPercent.replace(/\.00$/, ""),
                language: t(`languages.${client.emailLanguage}`).toLowerCase(),
              })}
              {" · "}
              {client.jiraBaseUrl ? new URL(client.jiraBaseUrl).host : t("noJira")}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href={`/clientes/${client.id}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
              aria-label={`${t("edit")}: ${client.name}`}
            >
              {t("edit")}
            </Link>
            <form action={setClientArchivedAction}>
              <input type="hidden" name="clientId" value={client.id} />
              <input type="hidden" name="archived" value={client.archivedAt ? "false" : "true"} />
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                aria-label={`${client.archivedAt ? t("unarchive") : t("archive")}: ${client.name}`}
              >
                {client.archivedAt ? t("unarchive") : t("archive")}
              </Button>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}
