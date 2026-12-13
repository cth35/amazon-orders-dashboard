import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { api } from "../lib/api";
import type { Breakdown } from "../lib/types";
import { useFilters } from "../lib/FilterContext";
import { Card, PageTitle } from "../components/Card";
import { ErrorState, LoadingState } from "../components/States";
import { PALETTE, tooltipProps } from "../lib/chart";
import { dateFr, eur, num } from "../lib/format";

type SortKey = "spent" | "purchases" | "avg_price";

const SORT_LABELS: Record<SortKey, string> = {
  spent: "Montant dépensé",
  purchases: "Nombre d'achats",
  avg_price: "Prix moyen payé",
};

const OTHERS = "__autres__";

function Donut({
  data,
  selected,
  onSelect,
}: {
  data: Breakdown[];
  selected?: string | null;
  onSelect?: (key: string | null) => void;
}) {
  if (data.length === 0) return <p className="text-xs text-paper-dim">Aucune donnée.</p>;

  const top = data.slice(0, 7);
  const rest = data.slice(7);
  const slices: Breakdown[] = rest.length
    ? [
        ...top,
        {
          key: OTHERS,
          name: "Autres",
          spent: rest.reduce((sum, d) => sum + d.spent, 0),
          items: rest.reduce((sum, d) => sum + d.items, 0),
        },
      ]
    : top;

  return (
    <div>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="spent"
              nameKey="name"
              innerRadius={50}
              outerRadius={76}
              paddingAngle={2}
              stroke="none"
            >
              {slices.map((d, i) => {
                const clickable = !!onSelect && d.key !== OTHERS;
                return (
                  <Cell
                    key={d.key}
                    fill={PALETTE[i % PALETTE.length]}
                    opacity={!selected || selected === d.key ? 1 : 0.3}
                    cursor={clickable ? "pointer" : "default"}
                    onClick={() => {
                      if (clickable) onSelect!(selected === d.key ? null : d.key);
                    }}
                  />
                );
              })}
            </Pie>
            <Tooltip {...tooltipProps} formatter={(v) => [eur(Number(v)), "Dépensé"]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 space-y-1.5 text-xs">
        {slices.map((d, i) => (
          <li
            key={d.key}
            className={`flex min-w-0 items-center justify-between gap-3 ${
              selected && selected !== d.key ? "opacity-40" : ""
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: PALETTE[i % PALETTE.length] }}
              />
              <span className="truncate text-paper-dim">{d.name}</span>
            </span>
            <span className="num shrink-0 whitespace-nowrap">{eur(d.spent)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Products() {
  const { range } = useFilters();
  const [sort, setSort] = useState<SortKey>("spent");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  const categories = useQuery({
    queryKey: ["breakdown", "department", range],
    queryFn: () => api.breakdown(range, "department"),
  });
  const conditions = useQuery({
    queryKey: ["breakdown", "condition", range],
    queryFn: () => api.breakdown(range, "condition"),
  });
  const products = useQuery({
    queryKey: ["products", range, sort, category],
    queryFn: () => api.products(range, sort, 500, category ?? undefined),
  });

  if (products.error) return <ErrorState error={products.error} />;
  if (!products.data) return <LoadingState />;

  const needle = query.trim().toLowerCase();
  const rows = needle
    ? products.data.filter((p) => p.name.toLowerCase().includes(needle))
    : products.data;
  const categoryName = categories.data?.find((c) => c.key === category)?.name;

  return (
    <div className="space-y-6">
      <PageTitle title="Produits" subtitle="Ce que vous achetez le plus, et ce que cela coûte." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card
          title="Produits achetés"
          subtitle={`${num(rows.length)} produit(s)${categoryName ? ` dans ${categoryName}` : ""}, triés par ${SORT_LABELS[sort].toLowerCase()}`}
        >
          <div className="mb-4 flex flex-nowrap items-center gap-2 overflow-x-auto">
              <input
                type="search"
                className="field w-36 shrink-0"
                placeholder="Rechercher"
                aria-label="Rechercher un produit"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                className="field shrink-0 whitespace-nowrap"
                aria-label="Catégorie"
                value={category ?? ""}
                onChange={(e) => setCategory(e.target.value || null)}
              >
                <option value="">Toutes les catégories</option>
                {(categories.data ?? []).map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                className="field shrink-0 whitespace-nowrap"
                aria-label="Trier par"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-ink-700">
                <th className="th">Produit</th>
                <th className="th text-right">Achats</th>
                <th className="th text-right">Unités</th>
                <th className="th text-right">Total</th>
                <th className="th text-right">Prix moyen payé</th>
                <th className="th text-right">Dernier achat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {rows.map((p) => (
                <tr key={p.key} className="hover:bg-ink-800/40">
                  <td className="td max-w-sm">
                    <div className="flex items-center gap-2">
                      <p className="truncate">{p.name}</p>
                      {p.refund_status !== "none" && (
                        <span
                          title={`Remboursé ${eur(p.refunded_amount)} sur ${eur(p.spent)}`}
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            p.refund_status === "full" ? "bg-rust/15 text-rust" : "bg-accent/15 text-accent"
                          }`}
                        >
                          {p.refund_status === "full" ? "Remboursé" : "Remboursé partiellement"}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-paper-dim">{p.department}</p>
                  </td>
                  <td className="td num text-right">{num(p.purchases)}</td>
                  <td className="td num text-right text-paper-dim">{num(p.units)}</td>
                  <td className="td num text-right text-base text-accent">{eur(p.spent)}</td>
                  <td className="td num text-right text-paper-dim">{eur(p.avg_price)}</td>
                  <td className="td whitespace-nowrap text-right text-paper-dim">{dateFr(p.last_order)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="space-y-5">
          <Card title="Catégories" subtitle="Cliquez sur une part pour filtrer">
            <Donut
              data={categories.data ?? []}
              selected={category}
              onSelect={(key) => setCategory(key)}
            />
          </Card>
          <Card title="États des produits">
            <Donut data={conditions.data ?? []} />
          </Card>
        </div>
      </div>
    </div>
  );
}
