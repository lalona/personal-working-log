"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { requestNewEntry } from "@/lib/new-entry-request";
import { cn } from "@/lib/utils";

/** Asks for the new entry form, going to /horas first when elsewhere. */
function useOpenNewEntry() {
  const router = useRouter();
  return () => {
    requestNewEntry();
    if (window.location.pathname !== "/horas") router.push("/horas");
  };
}

/** True when a key press is typing, not a shortcut. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** "Nueva entrada" in the desktop top bar, with the `n` shortcut on every owner page. */
export function NewEntryButton({ className }: { className?: string }) {
  const t = useTranslations("hours");
  const openNewEntry = useOpenNewEntry();
  // Rendered in the static shell: disabled until it can respond, so no click is lost.
  const hydrated = useHydrated();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "n" && event.key !== "N") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return;
      if (isTyping(event.target)) return;
      // Not while a dialog, sheet or menu is open.
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      event.preventDefault();
      openNewEntry();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <Button
      size="sm"
      className={className}
      onClick={openNewEntry}
      disabled={!hydrated}
      aria-keyshortcuts="n"
      title={t("newShortcut")}
    >
      <PlusIcon aria-hidden />
      {t("new")}
      <kbd className="ml-1 rounded border border-primary-foreground/30 px-1 font-sans text-[0.7rem] leading-4 opacity-80">
        N
      </kbd>
    </Button>
  );
}

/** Floating "+" above the bottom tab bar, on phones. */
export function NewEntryFab({ className }: { className?: string }) {
  const t = useTranslations("hours");
  const openNewEntry = useOpenNewEntry();
  const hydrated = useHydrated();
  return (
    <Button
      aria-label={t("new")}
      onClick={openNewEntry}
      disabled={!hydrated}
      className={cn(
        "fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg md:hidden [&_svg:not([class*='size-'])]:size-6",
        className,
      )}
    >
      <PlusIcon aria-hidden />
    </Button>
  );
}
