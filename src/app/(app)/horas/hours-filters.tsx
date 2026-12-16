"use client";

import { useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SlidersHorizontalIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { EntryFilters } from "@/domain/entry-filters";
import { ENTRY_STATUSES } from "@/domain/entry-status";
import { cn } from "@/lib/utils";

export type FilterClient = { id: string; name: string; archived: boolean };

const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/**
 * Client, date range and status filters. A GET form, so the filters live in the URL
 * (?client=&from=&to=&status=) and survive reloads and shared links.
 * On phones the panel folds behind a "Filtros" button.
 */
export function HoursFilters({
  clients,
  filters,
  activeCount,
}: {
  clients: FilterClient[];
  filters: EntryFilters;
  /** How many filters differ from the defaults. */
  activeCount: number;
}) {
  const t = useTranslations("hours.filters");
  const tStatus = useTranslations("hours.status");
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        className="md:hidden"
        aria-expanded={open}
        aria-controls="hours-filters"
        onClick={() => setOpen((value) => !value)}
      >
        <SlidersHorizontalIcon aria-hidden />
        {t("toggle")}
        {activeCount > 0 && (
          <span className="text-muted-foreground">· {t("activeCount", { count: activeCount })}</span>
        )}
      </Button>
      <Form
        id="hours-filters"
        action="/horas"
        aria-label={t("label")}
        // Remount after navigation so the fields show the filters in the URL.
        key={JSON.stringify(filters)}
        className={cn(
          "grid-cols-2 gap-3 rounded-lg border p-3 md:grid md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))_auto] md:items-end",
          open ? "grid" : "hidden",
        )}
      >
        <Field className="col-span-2 md:col-span-1">
          <FieldLabel htmlFor="filter-client">{t("client")}</FieldLabel>
          <select
            id="filter-client"
            name="client"
            defaultValue={filters.clientId ?? ""}
            className={selectClass}
          >
            <option value="">{t("allClients")}</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.archived ? t("archivedClient", { name: client.name }) : client.name}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="filter-from">{t("from")}</FieldLabel>
          <Input id="filter-from" name="from" type="date" className="h-9" defaultValue={filters.from} />
        </Field>
        <Field>
          <FieldLabel htmlFor="filter-to">{t("to")}</FieldLabel>
          <Input id="filter-to" name="to" type="date" className="h-9" defaultValue={filters.to} />
        </Field>
        <Field className="col-span-2 md:col-span-1">
          <FieldLabel htmlFor="filter-status">{t("status")}</FieldLabel>
          <select
            id="filter-status"
            name="status"
            defaultValue={filters.status ?? ""}
            className={selectClass}
          >
            <option value="">{t("allStatuses")}</option>
            {ENTRY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {tStatus(status)}
              </option>
            ))}
          </select>
        </Field>
        <div className="col-span-2 flex gap-2 md:col-span-1">
          <Button type="submit" className="flex-1 md:flex-none">
            {t("apply")}
          </Button>
          {activeCount > 0 && (
            <Link href="/horas" className={cn(buttonVariants({ variant: "ghost" }), "flex-1 md:flex-none")}>
              {t("clear")}
            </Link>
          )}
        </div>
      </Form>
    </div>
  );
}
