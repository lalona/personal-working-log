import { getTranslations } from "next-intl/server";
import { formatDate, formatFx, formatMXN, formatPercent, formatUSD } from "@/domain/format";
import type { Totals } from "@/domain/money";

/** The amounts, step by step as in requirements §4.5: hours → USD → MXN → IVA → total. */
export async function TotalsBreakdown({
  totals,
  rateUsd,
  ivaPercent,
  fx,
}: {
  totals: Totals;
  rateUsd: string;
  ivaPercent: string;
  fx: { rate: string; date: string; source: "banxico" | "manual" };
}) {
  const t = await getTranslations("reports.breakdown");
  const date = formatDate(fx.date, "es");
  const rows: [string, string][] = [
    [t("hours"), `${totals.hours} h`],
    [t("rate"), formatUSD(rateUsd)],
    [t("subtotalUsd"), formatUSD(totals.subtotalUsd)],
    [fx.source === "manual" ? t("fxManual", { date }) : t("fx", { date }), formatFx(fx.rate)],
    [t("subtotalMxn"), formatMXN(totals.subtotalMxn)],
    [t("iva", { percent: formatPercent(ivaPercent) }), formatMXN(totals.ivaMxn)],
  ];
  return (
    <dl className="divide-y rounded-lg border text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 px-4 py-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right tabular-nums">{value}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 px-4 py-3 text-base font-semibold">
        <dt>{t("total")}</dt>
        <dd className="text-right tabular-nums">{formatMXN(totals.totalMxn)}</dd>
      </div>
    </dl>
  );
}
