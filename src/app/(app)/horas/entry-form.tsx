"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MinusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, minutesBetween, roundToQuarter } from "@/domain/duration";
import type { EntryField } from "@/domain/forms";
import { extractJiraKeys } from "@/domain/jira";
import { applyKeySuggestion, jiraKeysFrom, suggestDescriptions, suggestJiraKeys } from "@/domain/suggestions";
import { cn } from "@/lib/utils";
import type { DescriptionSuggestion } from "@/server/entries";
import { saveEntryAction, type EntryFormState } from "./actions";
import type { ClientOption, EntryView } from "./types";

const LAST_CLIENT_KEY = "pwl:last-client-id";
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type Mode = "duration" | "range";

/**
 * The client to preselect: the edited entry's; else the duplicated entry's, if still
 * active; else the last one used, if still active; else the first.
 */
function initialClientId(
  clients: ClientOption[],
  entry: EntryView | null,
  template: EntryView | null,
): string {
  if (entry) return entry.clientId;
  if (template && clients.some((client) => client.id === template.clientId)) return template.clientId;
  const last = typeof window === "undefined" ? null : window.localStorage.getItem(LAST_CLIENT_KEY);
  return clients.find((client) => client.id === last)?.id ?? clients[0]?.id ?? "";
}

/** Exact and rounded minutes for a start/end pair, or null while incomplete or invalid. */
function rangeMinutes(start: string, end: string): { exact: number; rounded: number } | null {
  if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end) || end <= start) return null;
  const exact = minutesBetween(start, end);
  return { exact, rounded: roundToQuarter(exact) };
}

export function EntryForm({
  clients,
  entry,
  template = null,
  suggestions,
  today,
  onSaved,
}: {
  clients: ClientOption[];
  /** The entry to edit, or null for a new one. */
  entry: EntryView | null;
  /** For a new entry: an entry to copy everything from but the date ("Duplicar"). */
  template?: EntryView | null;
  /** Recent descriptions of every client; the form uses the selected client's. */
  suggestions: DescriptionSuggestion[];
  today: string;
  onSaved: () => void;
}) {
  const t = useTranslations("hours");
  const tErrors = useTranslations("formErrors");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(saveEntryAction, {} as EntryFormState);

  // The entry being edited may belong to a client archived since; keep it in the list.
  const options =
    entry && !clients.some((client) => client.id === entry.clientId)
      ? [...clients, { id: entry.clientId, name: entry.clientName }]
      : clients;

  // Everything but the date and the client comes from the edited or duplicated entry.
  const source = entry ?? template;
  const [clientId, setClientId] = useState(() => initialClientId(options, entry, template));
  const [workDate, setWorkDate] = useState(entry?.workDate ?? today);
  const [mode, setMode] = useState<Mode>(source?.startTime ? "range" : "duration");
  const [minutes, setMinutes] = useState(source && !source.startTime ? source.minutes : 0);
  const [startTime, setStartTime] = useState(source?.startTime ?? "");
  const [endTime, setEndTime] = useState(source?.endTime ?? "");
  const [description, setDescription] = useState(source?.description ?? "");

  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const pickSuggestion = (text: string) => {
    setDescription(text);
    // Back to the textarea to keep typing. Focus now, not in a later frame, which could
    // move the caret after the next keystroke; the new value leaves the caret at its end.
    descriptionRef.current?.focus();
  };

  const history = useMemo(
    () => suggestions.filter((item) => item.clientId === clientId).map((item) => item.description),
    [suggestions, clientId],
  );
  const knownKeys = useMemo(() => jiraKeysFrom(history), [history]);

  useEffect(() => {
    if (!state.savedAt) return;
    window.localStorage.setItem(LAST_CLIENT_KEY, clientId);
    onSaved();
    // Only when a save completes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.savedAt]);

  const errors: Partial<Record<EntryField, string>> = {};
  for (const [field, key] of Object.entries(state.fieldErrors ?? {})) {
    if (key) errors[field as EntryField] = tErrors(key);
  }
  const range = rangeMinutes(startTime, endTime);
  const jiraKeys = extractJiraKeys(description);
  const keySuggestions = suggestJiraKeys(knownKeys, description);
  const descriptionSuggestions = suggestDescriptions(history, description);
  const canSave =
    !pending &&
    clientId !== "" &&
    description.trim() !== "" &&
    (mode === "duration" ? minutes >= 15 : range !== null);

  return (
    <form action={action} className="space-y-5" noValidate>
      {entry && <input type="hidden" name="entryId" value={entry.id} />}
      {/* A disabled select isn't submitted. */}
      {entry?.inReport && <input type="hidden" name="clientId" value={clientId} />}
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="minutes" value={mode === "duration" ? String(minutes) : ""} />

      {state.error && (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {t(`errors.${state.error}`)}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field data-invalid={errors.clientId ? true : undefined}>
          <FieldLabel htmlFor="clientId">{t("form.client")}</FieldLabel>
          <select
            id="clientId"
            name="clientId"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            disabled={entry?.inReport}
            className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            {options.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
          {errors.clientId && <FieldError>{errors.clientId}</FieldError>}
        </Field>
        <Field data-invalid={errors.workDate ? true : undefined}>
          <FieldLabel htmlFor="workDate">{t("form.date")}</FieldLabel>
          <Input
            id="workDate"
            name="workDate"
            type="date"
            className="h-9"
            value={workDate}
            onChange={(event) => setWorkDate(event.target.value)}
            required
          />
          {errors.workDate && <FieldError>{errors.workDate}</FieldError>}
        </Field>
      </div>

      <div
        role="radiogroup"
        aria-label={t("form.mode")}
        className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      >
        {(["duration", "range"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              "h-8 rounded-md text-sm font-medium text-muted-foreground",
              mode === value && "bg-background text-foreground shadow-sm",
            )}
          >
            {value === "duration" ? t("form.modeDuration") : t("form.modeRange")}
          </button>
        ))}
      </div>

      {mode === "duration" ? (
        <div className="space-y-3">
          <p className="text-center">
            <span className="sr-only">{t("form.total")}: </span>
            <output aria-live="polite" className="text-4xl font-semibold tabular-nums">
              {formatDuration(minutes)}
            </output>
          </p>
          <div className="grid grid-cols-4 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              aria-label={t("form.remove15")}
              disabled={minutes < 15}
              onClick={() => setMinutes((value) => Math.max(0, value - 15))}
            >
              <MinusIcon aria-hidden />
            </Button>
            {([15, 30, 60] as const).map((step) => (
              <Button
                key={step}
                type="button"
                variant="secondary"
                className="h-11 text-base"
                disabled={minutes + step > 24 * 60}
                onClick={() => setMinutes((value) => value + step)}
              >
                {t(step === 15 ? "form.add15" : step === 30 ? "form.add30" : "form.add60")}
              </Button>
            ))}
          </div>
          {errors.minutes && <FieldError className="text-center">{errors.minutes}</FieldError>}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field data-invalid={errors.startTime ? true : undefined}>
              <FieldLabel htmlFor="startTime">{t("form.start")}</FieldLabel>
              <Input
                id="startTime"
                name="startTime"
                type="time"
                className="h-9"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
              {errors.startTime && <FieldError>{errors.startTime}</FieldError>}
            </Field>
            <Field data-invalid={errors.endTime ? true : undefined}>
              <FieldLabel htmlFor="endTime">{t("form.end")}</FieldLabel>
              <Input
                id="endTime"
                name="endTime"
                type="time"
                className="h-9"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
              />
              {errors.endTime && <FieldError>{errors.endTime}</FieldError>}
            </Field>
          </div>
          <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
            {range &&
              t("form.preview", {
                exact: formatDuration(range.exact),
                rounded: formatDuration(range.rounded),
              })}
          </p>
        </div>
      )}

      <Field data-invalid={errors.description ? true : undefined}>
        <FieldLabel htmlFor="description">{t("form.description")}</FieldLabel>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={2000}
          placeholder={t("form.descriptionPlaceholder")}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          ref={descriptionRef}
          autoComplete="off"
        />
        {errors.description && <FieldError>{errors.description}</FieldError>}
        {(keySuggestions.length > 0 || descriptionSuggestions.length > 0) && (
          <div role="group" aria-labelledby="description-suggestions" className="space-y-1.5">
            <p id="description-suggestions" className="text-xs text-muted-foreground">
              {t("form.suggestions")}
            </p>
            {keySuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {keySuggestions.map((key) => (
                  <Button
                    key={key}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => pickSuggestion(applyKeySuggestion(description, key))}
                  >
                    {key}
                  </Button>
                ))}
              </div>
            )}
            {descriptionSuggestions.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {descriptionSuggestions.map((suggestion) => (
                  <li key={suggestion}>
                    <button
                      type="button"
                      className="block w-full truncate px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                      onClick={() => pickSuggestion(suggestion)}
                    >
                      {suggestion}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {jiraKeys.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label={t("form.jiraKeys")}>
            {jiraKeys.map((key) => (
              <Badge key={key} variant="secondary">
                {key}
              </Badge>
            ))}
          </div>
        )}
      </Field>

      <Button type="submit" className="h-11 w-full text-base" disabled={!canSave}>
        {pending ? tCommon("saving") : tCommon("save")}
      </Button>
    </form>
  );
}
