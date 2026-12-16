"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { DescriptionText } from "@/components/description-text";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import { QUICK_RANGES, quickRange, type DateRange } from "@/domain/reports";
import type { ReportEntry } from "@/server/reports";
import type { DraftFormState } from "./actions";

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function dayLabel(date: string): string {
  const label = dayFormat.format(new Date(`${date}T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function groupByDay(entries: ReportEntry[]): { date: string; entries: ReportEntry[] }[] {
  const days: { date: string; entries: ReportEntry[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.date === entry.workDate) last.entries.push(entry);
    else days.push({ date: entry.workDate, entries: [entry] });
  }
  return days;
}

/**
 * The entries of a report, as checkboxes. Quick ranges select every entry in the range,
 * and the owner can adjust by hand. Submits the ticked ids as `entryId` fields.
 */
export function EntryPicker({
  entries,
  initialSelected,
  jiraBaseUrl,
  today,
  action,
  hiddenFields,
  submitLabel,
  savedMessage,
}: {
  /** Oldest first. */
  entries: ReportEntry[];
  initialSelected: string[];
  jiraBaseUrl: string | null;
  today: string;
  action: (state: DraftFormState, formData: FormData) => Promise<DraftFormState>;
  hiddenFields: Record<string, string>;
  submitLabel: string;
  /** Toast after a save that stays on the page. */
  savedMessage?: string;
}) {
  const t = useTranslations("reports.picker");
  const tErrors = useTranslations("reports.errors");
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const [custom, setCustom] = useState<DateRange>({ from: "", to: "" });
  const [state, formAction, pending] = useActionState(action, {});

  const shown = useRef(state);
  useEffect(() => {
    if (shown.current === state) return;
    shown.current = state;
    if (state.savedAt && savedMessage) toast.success(savedMessage);
  }, [state, savedMessage]);

  const selectRange = (range: DateRange | null) => {
    setSelected(
      new Set(
        entries
          .filter((entry) => range === null || (entry.workDate >= range.from && entry.workDate <= range.to))
          .map((entry) => entry.id),
      ),
    );
  };
  const toggle = (id: string, checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const chosen = entries.filter((entry) => selected.has(entry.id));
  // Minutes are integers: a plain sum is exact.
  const minutes = chosen.reduce((sum, entry) => sum + entry.minutes, 0);
  const customValid = custom.from !== "" && custom.to !== "";

  return (
    <form action={formAction} className="space-y-4">
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">{t("quickSelect")}</legend>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => selectRange(null)}>
            {t("all")}
          </Button>
          {QUICK_RANGES.map((range) => (
            <Button
              key={range}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => selectRange(quickRange(range, today))}
            >
              {t(`ranges.${range}`)}
            </Button>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            {t("none")}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,10rem)_auto] sm:items-end">
          <Field>
            <FieldLabel htmlFor="picker-from">{t("from")}</FieldLabel>
            <Input
              id="picker-from"
              type="date"
              className="h-9"
              value={custom.from}
              onChange={(event) => setCustom((range) => ({ ...range, from: event.target.value }))}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="picker-to">{t("to")}</FieldLabel>
            <Input
              id="picker-to"
              type="date"
              className="h-9"
              value={custom.to}
              onChange={(event) => setCustom((range) => ({ ...range, to: event.target.value }))}
            />
          </Field>
          <Button
            type="button"
            variant="outline"
            className="col-span-2 sm:col-span-1"
            disabled={!customValid}
            onClick={() =>
              selectRange(custom.from <= custom.to ? custom : { from: custom.to, to: custom.from })
            }
          >
            {t("selectRange")}
          </Button>
        </div>
      </fieldset>

      {groupByDay(entries).map((day) => (
        <section key={day.date} aria-labelledby={`picker-day-${day.date}`} className="space-y-1">
          <h3 id={`picker-day-${day.date}`} className="border-b pb-1 text-sm font-medium">
            {dayLabel(day.date)}
          </h3>
          <ul className="divide-y">
            {day.entries.map((entry) => (
              <li key={entry.id}>
                <label className="flex cursor-pointer gap-3 py-3">
                  <input
                    type="checkbox"
                    name="entryId"
                    value={entry.id}
                    checked={selected.has(entry.id)}
                    onChange={(event) => toggle(entry.id, event.target.checked)}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap gap-x-2 text-sm">
                      <span className="font-semibold tabular-nums">{formatDuration(entry.minutes)}</span>
                      {entry.startTime && entry.endTime && (
                        <span className="text-muted-foreground tabular-nums">
                          {entry.startTime}–{entry.endTime}
                        </span>
                      )}
                    </span>
                    <DescriptionText text={entry.description} jiraBaseUrl={jiraBaseUrl} className="text-sm" />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur md:sticky md:bottom-4">
        <p className="text-sm tabular-nums" aria-live="polite">
          {t("selected", {
            count: chosen.length,
            duration: formatDuration(minutes),
            hours: toDecimalHours(minutes),
          })}
        </p>
        <Button type="submit" disabled={pending || chosen.length === 0}>
          {pending ? t("working") : submitLabel}
        </Button>
        {state.error && (
          <p role="alert" className="basis-full text-sm text-destructive">
            {tErrors(state.error)}
          </p>
        )}
      </div>
    </form>
  );
}
