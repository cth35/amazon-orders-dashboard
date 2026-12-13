const eurFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const eurAxisFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const numberFormatter = new Intl.NumberFormat("fr-FR");

/** Montant au centime près, pour les tableaux, KPI et infobulles. */
export const eur = (value: number | null | undefined) =>
  value == null ? "—" : eurFormatter.format(value);

/** Montant sans décimales, réservé aux axes des graphiques. */
export const eurAxis = (value: number) => eurAxisFormatter.format(value);

export const num = (value: number | null | undefined) =>
  value == null ? "—" : numberFormatter.format(value);

export const pct = (value: number | null | undefined) =>
  value == null ? "—" : `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

export const days = (value: number | null | undefined) =>
  value == null ? "—" : `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j`;

export const dateFr = (iso?: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR") : "—";

export function periodLabel(period: string, granularity: "day" | "week" | "month" | "year") {
  if (granularity === "month") {
    const [y, m] = period.split("-");
    return new Date(Number(y), Number(m) - 1).toLocaleDateString("fr-FR", {
      month: "short",
      year: "2-digit",
    });
  }
  if (granularity === "day") return dateFr(period);
  return period;
}

export const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
