"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CopyIcon, CopyPlusIcon, LockIcon, MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { DescriptionText } from "@/components/description-text";
import { extractJiraKeys } from "@/domain/jira";
import {
  clearNewEntryRequest,
  getNewEntryRequest,
  getServerNewEntryRequest,
  subscribeNewEntryRequest,
} from "@/lib/new-entry-request";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { addDays } from "@/domain/dates";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import type { EntryStatus } from "@/domain/entry-status";
import { cn } from "@/lib/utils";
import type { DescriptionSuggestion } from "@/server/entries";
import { deleteEntryAction, duplicateYesterdayAction } from "./actions";
import { EntryEditor } from "./entry-editor";
import type { ClientOption, EntryView } from "./types";

const STATUS_STYLES: Record<EntryStatus, string> = {
  unsent: "bg-muted text-muted-foreground",
  pending: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  changes_requested: "bg-orange-100 text-orange-900",
};

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

function groupByDay(entries: EntryView[]): { date: string; entries: EntryView[]; minutes: number }[] {
  const days: { date: string; entries: EntryView[]; minutes: number }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.date === entry.workDate) {
      last.entries.push(entry);
      last.minutes += entry.minutes;
    } else {
      days.push({ date: entry.workDate, entries: [entry], minutes: entry.minutes });
    }
  }
  return days;
}

export function HoursView({
  clients,
  entries,
  today,
  summary,
  filtered,
  suggestions,
  yesterdayCount,
}: {
  clients: ClientOption[];
  entries: EntryView[];
  today: string;
  suggestions: DescriptionSuggestion[];
  /** Entries dated yesterday that "Duplicar ayer" would copy. */
  yesterdayCount: number;
  /** The range and its total, e.g. "01/12/2026 – 16/12/2026 · 3 entradas · Total 2 h (2.00 h)". */
  summary: string;
  /** True when the URL has filters: changes the empty message. */
  filtered: boolean;
}) {
  const t = useTranslations("hours");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<EntryView | null>(null);
  const [template, setTemplate] = useState<EntryView | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [deleting, setDeleting] = useState<EntryView | null>(null);
  const [duplicatingYesterday, setDuplicatingYesterday] = useState(false);

  const yesterday = addDays(today, -1);
  const dayLabel = (date: string) => {
    if (date === today) return t("today");
    if (date === yesterday) return t("yesterday");
    const label = dayFormat.format(new Date(`${date}T00:00:00Z`));
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  /** Opens the form: to edit `entry`, to copy `copyFrom` as a new entry, or blank. */
  const openEditor = (entry: EntryView | null, copyFrom: EntryView | null = null) => {
    clearNewEntryRequest();
    setEditing(entry);
    setTemplate(copyFrom);
    setFormKey((key) => key + 1);
    setEditorOpen(true);
  };

  // "Nueva entrada" from the top bar, the floating button or the `n` shortcut, possibly
  // asked before this list loaded. While pending, it wins over the list's own editor.
  const requestId = useSyncExternalStore(
    subscribeNewEntryRequest,
    getNewEntryRequest,
    getServerNewEntryRequest,
  );
  const requested = requestId !== null;
  const closeEditor = () => {
    clearNewEntryRequest();
    setEditorOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {summary}
        </p>
        {yesterdayCount > 0 && (
          <Button variant="outline" onClick={() => setDuplicatingYesterday(true)}>
            <CopyPlusIcon aria-hidden />
            {t("duplicateYesterday", { count: yesterdayCount })}
          </Button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {filtered ? t("emptyFiltered") : t("empty")}
        </p>
      ) : (
        groupByDay(entries).map((day) => (
          <section key={day.date} aria-labelledby={`day-${day.date}`} className="space-y-2">
            <div className="flex items-baseline justify-between gap-3 border-b pb-1">
              <h2 id={`day-${day.date}`} className="font-medium">
                {dayLabel(day.date)}
              </h2>
              <p className="text-sm text-muted-foreground tabular-nums">
                {t("dayTotal", { duration: formatDuration(day.minutes), hours: toDecimalHours(day.minutes) })}
              </p>
            </div>
            <ul className="divide-y">
              {day.entries.map((entry) => (
                <li key={entry.id} className="flex gap-3 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="font-semibold tabular-nums">{formatDuration(entry.minutes)}</span>
                      {entry.startTime && entry.endTime && (
                        <span className="text-muted-foreground tabular-nums">
                          {entry.startTime}–{entry.endTime}
                        </span>
                      )}
                      <span className="text-muted-foreground">·</span>
                      <span className="font-medium">{entry.clientName}</span>
                      <Badge className={cn("border-transparent", STATUS_STYLES[entry.status])}>
                        {t(`status.${entry.status}`)}
                      </Badge>
                      {!entry.editable && (
                        <span className="text-muted-foreground" title={t("locked")}>
                          <LockIcon className="size-3.5" aria-hidden />
                          <span className="sr-only">{t("locked")}</span>
                        </span>
                      )}
                    </div>
                    <DescriptionText
                      text={entry.description}
                      jiraBaseUrl={entry.jiraBaseUrl}
                      className="text-sm"
                    />
                    <EntryTickets description={entry.description} label={t("entryTickets")} />
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button variant="ghost" size="icon" aria-label={t("entryActions")} />}
                    >
                      <MoreHorizontalIcon aria-hidden />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem onClick={() => openEditor(null, entry)}>
                        <CopyIcon aria-hidden />
                        {t("duplicate")}
                      </DropdownMenuItem>
                      {entry.editable && (
                        <>
                          <DropdownMenuItem onClick={() => openEditor(entry)}>
                            <PencilIcon aria-hidden />
                            {t("edit")}
                          </DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(entry)}>
                            <Trash2Icon aria-hidden />
                            {t("delete")}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <EntryEditor
        open={requested || editorOpen}
        onOpenChange={(open) => !open && closeEditor()}
        onSaved={() => {
          closeEditor();
          toast.success(t("saved"));
        }}
        formKey={requested ? `request-${requestId}` : `local-${formKey}`}
        clients={clients}
        entry={requested ? null : editing}
        template={requested ? null : template}
        suggestions={suggestions}
        today={today}
      />
      <DeleteEntryDialog entry={deleting} onClose={() => setDeleting(null)} />
      <DuplicateYesterdayDialog
        open={duplicatingYesterday}
        count={yesterdayCount}
        onClose={() => setDuplicatingYesterday(false)}
      />
    </div>
  );
}

function DeleteEntryDialog({ entry, onClose }: { entry: EntryView | null; onClose: () => void }) {
  const t = useTranslations("hours");
  const tCommon = useTranslations("common");
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    if (!entry) return;
    startTransition(async () => {
      const result = await deleteEntryAction(entry.id);
      if (result.error) {
        toast.error(t(`errors.${result.error}`));
      } else {
        toast.success(t("deleted"));
      }
      onClose();
    });
  };

  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("deleteTitle")}</DialogTitle>
          <DialogDescription>{t("deleteBody")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{tCommon("cancel")}</DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {t("delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DuplicateYesterdayDialog({
  open,
  count,
  onClose,
}: {
  open: boolean;
  count: number;
  onClose: () => void;
}) {
  const t = useTranslations("hours");
  const tCommon = useTranslations("common");
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    startTransition(async () => {
      const result = await duplicateYesterdayAction();
      if (result.count > 0) toast.success(t("duplicatedYesterday", { count: result.count }));
      else toast.info(t("nothingYesterday"));
      onClose();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("duplicateYesterdayTitle")}</DialogTitle>
          <DialogDescription>{t("duplicateYesterdayBody", { count })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{tCommon("cancel")}</DialogClose>
          <Button onClick={confirm} disabled={pending}>
            {t("duplicate")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The tickets an entry mentions (requirements §4.3), as chips under its description. */
function EntryTickets({ description, label }: { description: string; label: string }) {
  const keys = extractJiraKeys(description);
  if (keys.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={label}>
      {keys.map((key) => (
        <li key={key}>
          <Badge variant="secondary">{key}</Badge>
        </li>
      ))}
    </ul>
  );
}
