import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { PlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { todayIn } from "@/domain/dates";
import { toDecimalHours } from "@/domain/duration";
import { REPORT_STATUSES } from "@/domain/entry-status";
import { formatDate, formatMXN } from "@/domain/format";
import { parseReportFilters, type ReportFilters } from "@/domain/reports";
import { cn } from "@/lib/utils";
import { listClients } from "@/server/clients";
import { listReports, type ReportListItem } from "@/server/reports";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { REPORT_STATUS_STYLES, selectClass } from "./report-status";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports");
  return { title: t("title") };
}

export default async function ReportsPage({ searchParams }: PageProps<"/reportes">) {
  const t = await getTranslations("reports");
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <Link href="/reportes/nuevo" className={buttonVariants()}>
          <PlusIcon aria-hidden />
          {t("new")}
        </Link>
      </div>
      <Suspense fallback={<LoadingBlock className="h-40" />}>
        <ReportsContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function ReportsContent({ searchParams }: { searchParams: PageProps<"/reportes">["searchParams"] }) {
  await requireOwnerSession();
  const [t, settings, active, archived, params] = await Promise.all([
    getTranslations("reports"),
    getSettings(),
    listClients({ archived: false }),
    listClients({ archived: true }),
    searchParams,
  ]);
  const filters = parseReportFilters(params);
  const items = await listReports(filters);
  const filtered = filters.status !== null || filters.clientId !== null;
  const dateOf = (at: Date) => formatDate(todayIn(settings.timezone, at), "es");

  return (
    <div className="space-y-4">
      <ReportFiltersForm
        filters={filters}
        clients={[
          ...active.map(({ id, name }) => ({ id, name })),
          ...archived.map(({ id, name }) => ({ id, name: t("filters.archivedClient", { name }) })),
        ]}
      />
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          {filtered ? t("emptyFiltered") : t("empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => (
            <ReportRow key={item.id} item={item} dateOf={dateOf} />
          ))}
        </ul>
      )}
    </div>
  );
}

async function ReportFiltersForm({
  filters,
  clients,
}: {
  filters: ReportFilters;
  clients: { id: string; name: string }[];
}) {
  const t = await getTranslations("reports");
  const filtered = filters.status !== null || filters.clientId !== null;
  return (
    <Form
      id="report-filters"
      action="/reportes"
      aria-label={t("filters.label")}
      key={JSON.stringify(filters)}
      className="grid grid-cols-2 gap-3 rounded-lg border p-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-end"
    >
      <Field className="col-span-2 md:col-span-1">
        <FieldLabel htmlFor="report-filter-client">{t("filters.client")}</FieldLabel>
        <select
          id="report-filter-client"
          name="client"
          defaultValue={filters.clientId ?? ""}
          className={selectClass}
        >
          <option value="">{t("filters.allClients")}</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </Field>
      <Field className="col-span-2 md:col-span-1">
        <FieldLabel htmlFor="report-filter-status">{t("filters.status")}</FieldLabel>
        <select
          id="report-filter-status"
          name="status"
          defaultValue={filters.status ?? ""}
          className={selectClass}
        >
          <option value="">{t("filters.allStatuses")}</option>
          {REPORT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`status.${status}`)}
            </option>
          ))}
        </select>
      </Field>
      <div className="col-span-2 flex gap-2 md:col-span-1">
        <Button type="submit" className="flex-1 md:flex-none">
          {t("filters.apply")}
        </Button>
        {filtered && (
          <Link href="/reportes" className={cn(buttonVariants({ variant: "ghost" }), "flex-1 md:flex-none")}>
            {t("filters.clear")}
          </Link>
        )}
      </div>
    </Form>
  );
}

async function ReportRow({ item, dateOf }: { item: ReportListItem; dateOf: (at: Date) => string }) {
  const t = await getTranslations("reports");
  const period =
    item.periodStart && item.periodEnd
      ? t("list.period", { from: formatDate(item.periodStart, "es"), to: formatDate(item.periodEnd, "es") })
      : t("list.noEntries");
  return (
    <li>
      <Link
        href={`/reportes/${item.id}`}
        className="flex flex-col gap-1 p-4 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{item.clientName}</span>
          <Badge className={cn("border-transparent", REPORT_STATUS_STYLES[item.status])}>
            {t(`status.${item.status}`)}
          </Badge>
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {period} · {t("list.hours", { hours: toDecimalHours(item.totalMinutes) })} ·{" "}
          {item.totalMxn ? formatMXN(item.totalMxn) : t("list.noTotal")}
        </span>
        {(item.sentAt || item.decidedAt) && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {item.sentAt && t("list.sentOn", { date: dateOf(item.sentAt) })}
            {item.sentAt && item.decidedAt && " · "}
            {item.decidedAt && t("list.decidedOn", { date: dateOf(item.decidedAt) })}
          </span>
        )}
      </Link>
    </li>
  );
}
