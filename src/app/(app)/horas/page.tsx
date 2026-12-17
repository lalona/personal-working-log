import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { addDays, todayIn } from "@/domain/dates";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import { activeFilterCount, DEFAULT_RANGE_DAYS, parseEntryFilters } from "@/domain/entry-filters";
import { formatDate } from "@/domain/format";
import { listClients } from "@/server/clients";
import { countCopyableEntries, listEntries, recentDescriptions } from "@/server/entries";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { HoursFilters } from "./hours-filters";
import { HoursView } from "./hours-view";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("hours");
  return { title: t("title") };
}

export default async function HoursPage({ searchParams }: PageProps<"/horas">) {
  const t = await getTranslations("hours");
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<LoadingBlock className="h-60" />}>
        <HoursContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function HoursContent({ searchParams }: { searchParams: PageProps<"/horas">["searchParams"] }) {
  await requireOwnerSession();
  const [t, settings, active, archived, params] = await Promise.all([
    getTranslations("hours"),
    getSettings(),
    listClients({ archived: false }),
    listClients({ archived: true }),
    searchParams,
  ]);
  const today = todayIn(settings.timezone, new Date());
  const filters = parseEntryFilters(params, today);
  const [entries, suggestions, yesterdayCount] = await Promise.all([
    listEntries(filters),
    // Suggestions come from the last 30 days, whatever the filters.
    recentDescriptions(addDays(today, -(DEFAULT_RANGE_DAYS - 1))),
    countCopyableEntries(addDays(today, -1)),
  ]);

  const activeCount = activeFilterCount(filters, today);
  // Minutes are integers: a plain sum is exact.
  const totalMinutes = entries.reduce((sum, entry) => sum + entry.minutes, 0);
  const summary = t("rangeTotal", {
    from: formatDate(filters.from, "es"),
    to: formatDate(filters.to, "es"),
    count: entries.length,
    duration: formatDuration(totalMinutes),
    hours: toDecimalHours(totalMinutes),
  });

  return (
    <div className="space-y-6">
      {active.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <p>{t("noClients")}</p>
          <Link href="/clientes/nuevo" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("goToClients")}
          </Link>
        </div>
      )}
      <HoursFilters
        clients={[
          ...active.map(({ id, name }) => ({ id, name, archived: false })),
          ...archived.map(({ id, name }) => ({ id, name, archived: true })),
        ]}
        filters={filters}
        activeCount={activeCount}
      />
      <HoursView
        clients={active.map(({ id, name }) => ({ id, name }))}
        entries={entries}
        today={today}
        summary={summary}
        filtered={activeCount > 0}
        suggestions={suggestions}
        yesterdayCount={yesterdayCount}
      />
    </div>
  );
}
