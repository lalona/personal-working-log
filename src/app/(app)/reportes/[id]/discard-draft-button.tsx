"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Trash2Icon } from "lucide-react";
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
import { discardDraftAction } from "../actions";

/** "Descartar borrador", with a confirmation. The entries go back to unsent. */
export function DiscardDraftButton({ reportId }: { reportId: string }) {
  const t = useTranslations("reports.draft");
  const tErrors = useTranslations("reports.errors");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const discard = () => {
    startTransition(async () => {
      // On success the action redirects to /reportes.
      const result = await discardDraftAction(reportId);
      if (result?.error) {
        toast.error(tErrors(result.error));
        setOpen(false);
      }
    });
  };

  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Trash2Icon aria-hidden />
        {t("discard")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("discardTitle")}</DialogTitle>
            <DialogDescription>{t("discardBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{tCommon("cancel")}</DialogClose>
            <Button variant="destructive" onClick={discard} disabled={pending}>
              {t("discardConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
