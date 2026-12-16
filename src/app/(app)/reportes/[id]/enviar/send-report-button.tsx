"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { SendIcon } from "lucide-react";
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
import { sendReportAction } from "../../actions";

/** "Enviar reporte", with a confirmation naming the reviewer and the total. */
export function SendReportButton({
  fields,
  reviewerName,
  reviewerEmail,
  total,
}: {
  /** reportId, fingerprint and the exchange rate shown in the preview. */
  fields: Record<string, string>;
  reviewerName: string;
  reviewerEmail: string;
  /** Formatted, e.g. "$10,511.42 MXN". */
  total: string;
}) {
  const t = useTranslations("reports.send");
  const tErrors = useTranslations("reports.errors");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(sendReportAction, {});
  // Open while the action state is the one it was opened with: a refused send returns a
  // new state, which closes the dialog so the refreshed amounts and the error show.
  const [openedWith, setOpenedWith] = useState<typeof state | null>(null);
  const open = openedWith === state;
  const setOpen = (next: boolean) => setOpenedWith(next ? state : null);

  return (
    <div className="space-y-2">
      <Button size="lg" onClick={() => setOpen(true)}>
        <SendIcon aria-hidden />
        {t("send")}
      </Button>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {tErrors(state.error)}
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md" showCloseButton={false}>
          <form action={formAction}>
            {Object.entries(fields).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <DialogHeader>
              <DialogTitle>{t("confirmTitle")}</DialogTitle>
              <DialogDescription>
                {t("confirmBody", { name: reviewerName, email: reviewerEmail, total })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-4">
              <DialogClose render={<Button type="button" variant="outline" />}>
                {tCommon("cancel")}
              </DialogClose>
              <Button type="submit" disabled={pending}>
                {pending ? t("sending") : t("confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
