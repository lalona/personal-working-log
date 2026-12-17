import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Placeholder while a page's data streams in. Screen readers hear "Cargando…" once,
 * instead of an empty, silent box.
 */
export function LoadingBlock({ className }: { className?: string }) {
  const t = useTranslations("pageStatus");
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("animate-pulse rounded-lg border bg-muted/40", className)}
    >
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}
