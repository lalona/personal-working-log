"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { RotateCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { retryReportEmailAction } from "../actions";

/** "Reintentar envío": the same email and link, sent again. */
export function RetryEmailButton({ reportId }: { reportId: string }) {
  const t = useTranslations("reports.detail");
  const tErrors = useTranslations("reports.errors");
  const [pending, startTransition] = useTransition();

  const retry = () => {
    startTransition(async () => {
      const result = await retryReportEmailAction(reportId);
      if (result.error) toast.error(tErrors(result.error));
      else if (result.sent) toast.success(t("retried"));
      else toast.error(t("retryFailed"));
    });
  };

  return (
    <Button variant="outline" onClick={retry} disabled={pending} className="bg-background">
      <RotateCwIcon aria-hidden />
      {pending ? t("retrying") : t("retry")}
    </Button>
  );
}
