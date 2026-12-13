import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../lib/api";
import { useFilters } from "../lib/FilterContext";
import { Card, PageTitle } from "../components/Card";
import { Ledger } from "../components/Ledger";
import { ErrorState, LoadingState } from "../components/States";
import { C, axisProps, tooltipProps } from "../lib/chart";
import { dateFr, days, eur, eurAxis, num, pct, periodLabel } from "../lib/format";

export default function Returns() {
  const { range } = useFilters();

  const returns = useQuery({ queryKey: ["returns", range], queryFn: () => api.returns(range) });
  const summary = useQuery({ queryKey: ["summary", range], queryFn: () => api.summary(range) });
  const monthly = useQuery({
    queryKey: ["series", "month", range],
    queryFn: () => api.timeseries(range, "month"),
  });

  if (returns.error) return <ErrorState error={returns.error} />;
  if (!returns.data || !summary.data) return <LoadingState />;

  const r = returns.data;
  const s = summary.data;
  const maxResolution = Math.max(1, ...r.by_resolution.map((x) => x.count));

  return (
    <div className="space-y-6">
      <PageTitle
        title="Retours et remboursements"
        subtitle="Ce qui revient, pour quels motifs, et combien de temps prennent les remboursements."
      />

      <Ledger
        cols={5}
        items={[
          { label: "Retours", value: num(r.totals.count), hint: `Pour ${eur(r.totals.amount)} au total` },
          { label: "Taux de retour", value: pct(s.return_rate_amount), tone: "text-rust", hint: `En montant. ${pct(s.return_rate_orders)} des commandes` },
          { label: "Remboursé", value: eur(s.refunded), tone: "text-sage", hint: `${num(s.refund_count)} remboursement(s)` },
          { label: "Délai de retour", value: days(r.avg_return_delay_days), hint: "Entre la commande et le retour" },
          { label: "Délai de remboursement", value: days(r.avg_refund_delay_days), hint: "Entre la demande et le versement" },
        ]}
      />

      <Card title="Remboursements par mois" subtitle="Un remboursement correspond à un retour">
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly.data ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} strokeOpacity={0.3} vertical={false} />
              <XAxis
                dataKey="period"
                tickFormatter={(v) => periodLabel(String(v), "month")}
                minTickGap={24}
                {...axisProps}
              />
              <YAxis tickFormatter={(v) => eurAxis(Number(v))} width={72} {...axisProps} />
              <Tooltip
                {...tooltipProps}
                labelFormatter={(v) => periodLabel(String(v), "month")}
                formatter={(v) => [eur(Number(v)), "Remboursé"]}
              />
              <Bar dataKey="refunded" fill={C.sage} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Motifs de retour" subtitle="Nombre de retours par motif">
          {r.by_reason.length === 0 ? (
            <p className="text-sm text-paper-dim">Aucun retour sur cette période.</p>
          ) : (
            <div style={{ height: r.by_reason.length * 34 + 24 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={r.by_reason} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} strokeOpacity={0.3} horizontal={false} />
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis type="category" dataKey="label" width={230} interval={0} {...axisProps} />
                  <Tooltip {...tooltipProps} formatter={(v) => [num(Number(v)), "Retours"]} />
                  <Bar dataKey="count" fill={C.rust} radius={[0, 3, 3, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Demandes par résolution" subtitle="Toutes les demandes, échanges compris">
          {r.by_resolution.length === 0 ? (
            <p className="text-sm text-paper-dim">Aucune donnée.</p>
          ) : (
            <ul className="space-y-5">
              {r.by_resolution.map((x) => (
                <li key={x.resolution}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-paper">{x.label}</span>
                    <span className="num text-2xl">{num(x.count)}</span>
                  </div>
                  <div className="mt-2 h-1 rounded-full bg-ink-700">
                    <div
                      className="h-1 rounded-full bg-sage"
                      style={{ width: `${(x.count / maxResolution) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Derniers retours" subtitle="Les 200 plus récents">
        <div>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-ink-700">
                <th className="th">Date</th>
                <th className="th">Produit</th>
                <th className="th">Motif</th>
                <th className="th">Résolution</th>
                <th className="th text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {r.recent.map((x, i) => (
                <tr key={`${x.order_id}-${i}`} className="hover:bg-ink-800/40">
                  <td className="td whitespace-nowrap text-paper-dim">{dateFr(x.return_date)}</td>
                  <td className="td max-w-xs truncate">{x.product ?? x.order_id}</td>
                  <td className="td text-paper-dim">{x.reason_label}</td>
                  <td className="td text-paper-dim">{x.resolution_label}</td>
                  <td className="td num text-right text-base">{eur(x.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
