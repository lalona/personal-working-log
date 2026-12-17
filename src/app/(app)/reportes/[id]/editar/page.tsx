import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { UUID_PATTERN } from "@/domain/entry-filters";
import { cn } from "@/lib/utils";
import { getReport } from "@/server/reports";
import { requireOwnerSession } from "@/server/session";
import { EditEntries } from "../edit-entries";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports.detail");
  return { title: t("editTitle") };
}

/** "Editar y reenviar": choose the entries of a report the reviewer sent back. */
export default function EditReportPage({ params }: PageProps<"/reportes/[id]/editar">) {
  return (
    <Suspense fallback={<LoadingBlock className="h-60" />}>
      <EditContent params={params} />
    </Suspense>
  );
}

async function EditContent({ params }: { params: PageProps<"/reportes/[id]/editar">["params"] }) {
  await requireOwnerSession();
  const [{ id }, t] = await Promise.all([params, getTranslations("reports.send")]);
  const report = UUID_PATTERN.test(id) ? await getReport(id.toLowerCase()) : null;
  if (!report) notFound();
  // Drafts are edited on their own page; other reports can't change.
  if (report.status !== "changes_requested") redirect(`/reportes/${report.id}`);
  return (
    <section className="space-y-6">
      <Link
        href={`/reportes/${report.id}`}
        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2")}
      >
        <ArrowLeftIcon aria-hidden />
        {t("backToDraft")}
      </Link>
      <EditEntries report={report} mode="resend" />
    </section>
  );
}
