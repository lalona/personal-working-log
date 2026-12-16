"use client";

import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import { EntryForm } from "./entry-form";
import type { DescriptionSuggestion } from "@/server/entries";
import type { ClientOption, EntryView } from "./types";

/** The entry form in a dialog on desktop and a bottom sheet on phones. */
export function EntryEditor({
  open,
  onOpenChange,
  onSaved,
  formKey,
  ...formProps
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  /** Changes on every opening, so the form starts fresh (and keeps its content while closing). */
  formKey: string;
  clients: ClientOption[];
  entry: EntryView | null;
  template: EntryView | null;
  suggestions: DescriptionSuggestion[];
  today: string;
}) {
  const t = useTranslations("hours.form");
  const desktop = useMediaQuery("(min-width: 768px)");
  const title = formProps.entry ? t("editTitle") : formProps.template ? t("duplicateTitle") : t("newTitle");
  const form = <EntryForm key={formKey} {...formProps} onSaved={onSaved} />;

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {form}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-xl">
        <SheetHeader className="pb-0">
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{form}</div>
      </SheetContent>
    </Sheet>
  );
}
