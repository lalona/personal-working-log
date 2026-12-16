"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { ClockIcon, FileTextIcon, SettingsIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { NewEntryButton, NewEntryFab } from "./new-entry";

type NavKey = "hours" | "reports" | "clients" | "settings";
type Variant = "top" | "bottom";

const items: { href: string; key: NavKey; icon: LucideIcon }[] = [
  { href: "/horas", key: "hours", icon: ClockIcon },
  { href: "/reportes", key: "reports", icon: FileTextIcon },
  { href: "/clientes", key: "clients", icon: UsersIcon },
  { href: "/ajustes", key: "settings", icon: SettingsIcon },
];

const styles: Record<Variant, { link: string; active: string; icon: string }> = {
  top: {
    link: "flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
    active: "bg-muted font-medium text-foreground",
    icon: "size-4",
  },
  bottom: {
    link: "flex h-16 flex-col items-center justify-center gap-1 text-xs text-muted-foreground",
    active: "font-medium text-foreground",
    icon: "size-5",
  },
};

/** The four section links; `pathname` (null while unknown) marks the active one. */
function NavLinks({ variant, pathname }: { variant: Variant; pathname: string | null }) {
  const t = useTranslations("nav");
  const style = styles[variant];
  return items.map(({ href, key, icon: Icon }) => {
    const active = pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
    const link = (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(style.link, active && style.active)}
      >
        <Icon className={style.icon} aria-hidden />
        {t(key)}
      </Link>
    );
    return variant === "bottom" ? <li key={href}>{link}</li> : link;
  });
}

function CurrentNavLinks({ variant }: { variant: Variant }) {
  return <NavLinks variant={variant} pathname={usePathname()} />;
}

/**
 * The pathname is request data on dynamic routes (e.g. /clientes/[id]), so the links render
 * without a highlight in the static shell and the active one is marked once it's known.
 */
function Links({ variant }: { variant: Variant }) {
  return (
    <Suspense fallback={<NavLinks variant={variant} pathname={null} />}>
      <CurrentNavLinks variant={variant} />
    </Suspense>
  );
}

/** Top navigation, shown from the `md` breakpoint up. */
export function TopNav() {
  const t = useTranslations("nav");
  const tApp = useTranslations("app");
  return (
    <header className="sticky top-0 z-40 hidden border-b bg-background/95 backdrop-blur md:block">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-6">
        <Link href="/horas" className="font-semibold">
          {tApp("name")}
        </Link>
        <nav aria-label={t("label")} className="flex gap-1">
          <Links variant="top" />
        </nav>
        <NewEntryButton className="ml-auto" />
      </div>
    </header>
  );
}

/** Bottom tab bar, shown below the `md` breakpoint, with the floating "Nueva entrada". */
export function BottomNav() {
  const t = useTranslations("nav");
  return (
    <>
      <NewEntryFab />
      <nav
        aria-label={t("label")}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-4">
          <Links variant="bottom" />
        </ul>
      </nav>
    </>
  );
}
