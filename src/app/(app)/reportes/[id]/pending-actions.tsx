"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { BellIcon, MailIcon, XCircleIcon } from "lucide-react";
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
import { cancelReportAction, resendReportEmailAction, sendReminderAction } from "../actions";

/** For a pending report: resend the email, send a reminder, or cancel (with confirmation). */
export function PendingActions({ reportId }: { reportId: string }) {
  const t = useTranslations("reports.detail");
  const tErrors = useTranslations("reports.errors");
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  const followUp = (run: typeof resendReportEmailAction, done: string) => {
    startTransition(async () => {
      const result = await run(reportId);
      if (result.error) toast.error(tErrors(result.error));
      else if (result.sent) toast.success(done);
      else toast.error(t("sendFailed"));
    });
  };

  const cancel = () => {
    startTransition(async () => {
      const result = await cancelReportAction(reportId);
      setConfirming(false);
      if (result.error) toast.error(tErrors(result.error));
      else toast.success(t("cancelled"));
    });
  };

  return (
    <div role="group" aria-label={t("actions")} className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => followUp(resendReportEmailAction, t("resent"))}
      >
        <MailIcon aria-hidden />
        {t("resend")}
      </Button>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => followUp(sendReminderAction, t("reminded"))}
      >
        <BellIcon aria-hidden />
        {t("remind")}
      </Button>
      <Button variant="ghost" disabled={pending} onClick={() => setConfirming(true)}>
        <XCircleIcon aria-hidden />
        {t("cancel")}
      </Button>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-sm" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("cancelTitle")}</DialogTitle>
            <DialogDescription>{t("cancelBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("cancelKeep")}</DialogClose>
            <Button variant="destructive" onClick={cancel} disabled={pending}>
              {t("cancelConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
