"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClockIcon, FileTextIcon, SettingsIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type NavKey = "hours" | "reports" | "clients" | "settings";

const items: { href: string; key: NavKey; icon: LucideIcon }[] = [
  { href: "/horas", key: "hours", icon: ClockIcon },
  { href: "/reportes", key: "reports", icon: FileTextIcon },
  { href: "/clientes", key: "clients", icon: UsersIcon },
  { href: "/ajustes", key: "settings", icon: SettingsIcon },
];

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Top navigation, shown from the `md` breakpoint up. */
export function TopNav() {
  const t = useTranslations("nav");
  const tApp = useTranslations("app");
  const isActive = useIsActive();
  return (
    <header className="sticky top-0 z-40 hidden border-b bg-background/95 backdrop-blur md:block">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-6">
        <Link href="/horas" className="font-semibold">
          {tApp("name")}
        </Link>
        <nav aria-label={t("label")} className="flex gap-1">
          {items.map(({ href, key, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                isActive(href) && "bg-muted font-medium text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(key)}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

/** Bottom tab bar, shown below the `md` breakpoint. */
export function BottomNav() {
  const t = useTranslations("nav");
  const isActive = useIsActive();
  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map(({ href, key, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-1 text-xs text-muted-foreground",
                isActive(href) && "font-medium text-foreground",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
