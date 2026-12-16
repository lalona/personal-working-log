import { Suspense, type ReactNode } from "react";
import { BottomNav, TopNav } from "@/components/app-nav";
import { SessionKeepAlive } from "@/components/session-keep-alive";
import { requireOwnerSession } from "@/server/session";

/** Renders the page only for the owner; anyone else is sent to /login. */
async function OwnerOnly({ children }: { children: ReactNode }) {
  await requireOwnerSession();
  return (
    <>
      {children}
      <SessionKeepAlive />
    </>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <TopNav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-24 md:px-6 md:pb-10">
        {/* The navigation is static; the session check streams in behind this boundary. */}
        <Suspense>
          <OwnerOnly>{children}</OwnerOnly>
        </Suspense>
      </main>
      <BottomNav />
    </>
  );
}
