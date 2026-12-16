"use client";

import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import { EntryForm } from "./entry-form";
import type { ClientOption, EntryView } from "./types";

/** The entry form in a dialog on desktop and a bottom sheet on phones. */
export function EntryEditor({
  open,
  onOpenChange,
  onSaved,
  ...formProps
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  clients: ClientOption[];
  entry: EntryView | null;
  today: string;
}) {
  const t = useTranslations("hours.form");
  const desktop = useMediaQuery("(min-width: 768px)");
  const title = formProps.entry ? t("editTitle") : t("newTitle");
  // A new key per opening resets the form state.
  const form = <EntryForm key={formProps.entry?.id ?? "new"} {...formProps} onSaved={onSaved} />;

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {open && form}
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
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{open && form}</div>
      </SheetContent>
    </Sheet>
  );
}
