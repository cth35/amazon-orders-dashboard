import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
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
import { Heatmap } from "../components/Heatmap";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { C, axisProps, tooltipProps } from "../lib/chart";
import { dateFr, eur, eurAxis, num, periodLabel } from "../lib/format";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-paper-dim">{label}</dt>
      <dd className="num mt-0.5 text-lg text-paper">{value}</dd>
    </div>
  );
}

export default function Dashboard() {
  const { range } = useFilters();

  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta });
  const summary = useQuery({ queryKey: ["summary", range], queryFn: () => api.summary(range) });
  const monthly = useQuery({
    queryKey: ["series", "month", range],
    queryFn: () => api.timeseries(range, "month"),
  });
  const yearly = useQuery({
    queryKey: ["series", "year", range],
    queryFn: () => api.timeseries(range, "year"),
  });
  const departments = useQuery({
    queryKey: ["breakdown", "department", range],
    queryFn: () => api.breakdown(range, "department"),
  });
  const heat = useQuery({ queryKey: ["heatmap", range], queryFn: () => api.heatmap(range) });

  if (meta.data?.items_rows === 0) return <EmptyState />;
  if (summary.error) return <ErrorState error={summary.error} />;
  if (!summary.data) return <LoadingState />;

  const s = summary.data;
  const periodText =
    s.period.start && s.period.end
      ? `Du ${dateFr(s.period.start)} au ${dateFr(s.period.end)}, soit ${num(s.period.days)} jours.`
      : "Aucune commande sur cette période.";

  return (
    <div className="space-y-6">
      <PageTitle title="Vue d'ensemble" subtitle={periodText} />

      <section className="grid gap-5 md:grid-cols-[1.3fr_1fr] md:items-end">
        <div>
          <p className="text-sm text-paper-dim">Total dépensé</p>
          <p className="num mt-1 text-4xl leading-none text-accent md:text-5xl">{eur(s.spent)}</p>
          <p className="mt-4 text-sm text-paper-dim">
            Articles, taxes et livraison inclus. Les commandes annulées sont exclues.
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-6 border-l border-ink-700 pl-6">
          <Stat label="Commandes" value={num(s.orders)} />
          <Stat label="Articles" value={num(s.items)} />
          <Stat label="Panier moyen" value={eur(s.avg_basket)} />
        </dl>
      </section>

      <Ledger
        items={[
          { label: "Dépense par jour", value: eur(s.per_day) },
          { label: "Dépense par semaine", value: eur(s.per_week) },
          { label: "Dépense par mois", value: eur(s.per_month) },
          { label: "Dépense par année", value: eur(s.per_year) },
        ]}
      />

      <Card
        title="Dépenses par mois"
        subtitle="Montant payé chaque mois, avec les remboursements reçus en regard"
      >
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly.data ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gradSpent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.accent} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={C.accent} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradRefund" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.sage} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={C.sage} stopOpacity={0} />
                </linearGradient>
              </defs>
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
                formatter={(v, name) => [eur(Number(v)), name === "spent" ? "Dépensé" : "Remboursé"]}
              />
              <Area type="monotone" dataKey="spent" stroke={C.accent} strokeWidth={2} fill="url(#gradSpent)" />
              <Area type="monotone" dataKey="refunded" stroke={C.sage} strokeWidth={1.5} fill="url(#gradRefund)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Ledger
        cols={5}
        items={[
          { label: "Remboursé", value: eur(s.refunded), tone: "text-sage", hint: `${num(s.refund_count)} remboursement(s)` },
          { label: "Dépense nette", value: eur(s.net_spent), tone: "text-accent", hint: "Dépensé moins remboursé" },
          {
            label: "Taux de retour, montant",
            value: `${s.return_rate_amount.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`,
            tone: "text-rust",
            hint: `${num(s.returns_count)} retour(s), en montant`,
          },
          {
            label: "Taux de retour, commandes",
            value: `${s.return_rate_orders.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`,
            tone: "text-rust",
            hint: `${num(s.returns_count)} commande(s) sur ${num(s.orders)}`,
          },
          {
            label: "Délai de livraison",
            value: s.avg_ship_days == null ? "—" : `${s.avg_ship_days.toLocaleString("fr-FR")} j`,
            tone: "text-slate",
            hint: "Entre la commande et l'expédition",
          },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-2">
        <Card title="Dépenses par année" subtitle="Total payé sur chaque année">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearly.data ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} strokeOpacity={0.3} vertical={false} />
                <XAxis dataKey="period" {...axisProps} />
                <YAxis tickFormatter={(v) => eurAxis(Number(v))} width={72} {...axisProps} />
                <Tooltip {...tooltipProps} formatter={(v) => [eur(Number(v)), "Dépensé"]} />
                <Bar dataKey="spent" fill={C.accent} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Par rayon" subtitle="Les huit rayons les plus dépensés">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(departments.data ?? []).slice(0, 8)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid stroke={C.grid} strokeOpacity={0.3} horizontal={false} />
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={150} interval={0} {...axisProps} />
                <Tooltip {...tooltipProps} formatter={(v) => [eur(Number(v)), "Dépensé"]} />
                <Bar dataKey="spent" fill={C.sage} radius={[0, 3, 3, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Moments d'achat" subtitle="Commandes par jour de la semaine et par heure, heure de Paris">
        <Heatmap data={heat.data ?? []} />
      </Card>
    </div>
  );
}
