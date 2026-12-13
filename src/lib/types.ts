export interface Meta {
  first_date: string | null;
  last_date: string | null;
  items_rows: number;
  years: string[];
  last_import: {
    imported_at: string;
    orders_count: number;
    returns_count: number;
    refunds_count: number;
    warnings: string | null;
  } | null;
}

export interface Summary {
  spent: number;
  orders: number;
  items: number;
  avg_basket: number;
  period: { start: string | null; end: string | null; days: number };
  per_day: number;
  per_week: number;
  per_month: number;
  per_year: number;
  avg_ship_days: number | null;
  refunded: number;
  refund_count: number;
  net_spent: number;
  returns_count: number;
  returns_amount: number;
  return_rate_orders: number;
  return_rate_amount: number;
}

export interface SeriesPoint {
  period: string;
  spent: number;
  orders: number;
  returns: number;
  refunded: number;
}

export interface ReasonStat {
  reason: string;
  label: string;
  count: number;
  amount: number;
}

export interface ResolutionStat {
  resolution: string;
  label: string;
  count: number;
  amount: number;
}

export interface RecentReturn {
  order_id: string;
  return_date: string;
  amount: number | null;
  currency: string | null;
  reason: string | null;
  resolution: string | null;
  product: string | null;
  reason_label: string;
  resolution_label: string;
}

export interface ReturnsStats {
  totals: { count: number; amount: number };
  by_reason: ReasonStat[];
  by_resolution: ResolutionStat[];
  avg_return_delay_days: number | null;
  avg_refund_delay_days: number | null;
  recent: RecentReturn[];
}

export interface Product {
  key: string;
  name: string;
  department: string;
  purchases: number;
  refunded_amount: number;
  refund_status: "none" | "partial" | "full";
  units: number;
  spent: number;
  avg_price: number | null;
  avg_paid: number | null;
  last_order: string;
}

export interface Breakdown {
  key: string;
  name: string;
  spent: number;
  items: number;
}

export interface HeatCell {
  weekday: number;
  hour: number;
  orders: number;
}

export interface ImportResult {
  orders: number;
  returns: number;
  refunds: number;
  warnings: string[];
}
