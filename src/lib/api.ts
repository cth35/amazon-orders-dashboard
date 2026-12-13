import type { Database } from "sql.js";
import { getDb, persist, replaceDb } from "../db/engine";
import * as stats from "../db/core";
import type {
  Breakdown,
  HeatCell,
  ImportResult,
  Meta,
  Product,
  ReturnsStats,
  SeriesPoint,
  Summary,
} from "./types";

export interface Range {
  start?: string;
  end?: string;
}

const withDb = async <T,>(fn: (db: Database) => T): Promise<T> => fn(await getDb());

export const api = {
  meta: (): Promise<Meta> => withDb((db) => stats.meta(db) as Meta),
  summary: (r: Range): Promise<Summary> => withDb((db) => stats.summary(db, r.start, r.end) as Summary),
  timeseries: (r: Range, granularity: "day" | "week" | "month" | "year"): Promise<SeriesPoint[]> =>
    withDb((db) => stats.timeseries(db, granularity, r.start, r.end) as SeriesPoint[]),
  returns: (r: Range): Promise<ReturnsStats> => withDb((db) => stats.returnsStats(db, r.start, r.end) as ReturnsStats),
  products: (r: Range, sort: "spent" | "purchases" | "avg_price", limit = 100, department?: string): Promise<Product[]> =>
    withDb((db) => stats.products(db, r.start, r.end, sort, limit, department) as Product[]),
  breakdown: (r: Range, by: "department" | "payment_method" | "condition" | "website"): Promise<Breakdown[]> =>
    withDb((db) => stats.breakdown(db, by, r.start, r.end) as Breakdown[]),
  heatmap: (r: Range): Promise<HeatCell[]> => withDb((db) => stats.heatmap(db, r.start, r.end) as HeatCell[]),

  importZip: async (file: File): Promise<ImportResult> => {
    const db = await getDb();
    const result = await stats.importZip(await file.arrayBuffer(), db);
    await persist(db);
    return result;
  },

  exportDb: async (): Promise<Uint8Array> => {
    const db = await getDb();
    return db.export();
  },

  restoreDb: async (file: File): Promise<void> => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const header = new TextDecoder().decode(bytes.slice(0, 15));
    if (header !== "SQLite format 3") throw new Error("Ce fichier n'est pas une base SQLite.");
    await replaceDb(bytes);
  },
};
