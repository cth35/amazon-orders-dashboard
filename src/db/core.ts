/**
 * Logique pure : schéma, import de l'archive Amazon et calculs de statistiques.
 * Aucune dépendance au DOM, donc testable sous Node.
 */
import type { Database, SqlValue } from "sql.js";
import JSZip from "jszip";
import Papa from "papaparse";

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL, asin TEXT, product_name TEXT, department TEXT, condition TEXT,
    status TEXT, website TEXT, payment_method TEXT, carrier TEXT, quantity INTEGER,
    unit_price REAL, subtotal REAL, tax REAL, shipping REAL, discounts REAL, total REAL,
    currency TEXT, is_gift INTEGER, order_date TEXT, order_ts TEXT, ship_date TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(order_date);
CREATE INDEX IF NOT EXISTS idx_orders_order ON orders(order_id);

CREATE TABLE IF NOT EXISTS returns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL, return_date TEXT, amount REAL, currency TEXT, reason TEXT,
    resolution TEXT, ship_option TEXT, tracking_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_returns_date ON returns(return_date);
CREATE INDEX IF NOT EXISTS idx_returns_order ON returns(order_id);

CREATE TABLE IF NOT EXISTS refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL, refund_date TEXT, creation_date TEXT, amount REAL,
    direct_debit_amount REAL, currency TEXT, disbursement_type TEXT, payment_status TEXT,
    reversal_reason TEXT, website TEXT
);
CREATE INDEX IF NOT EXISTS idx_refunds_date ON refunds(refund_date);

CREATE TABLE IF NOT EXISTS imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imported_at TEXT, orders_count INTEGER, returns_count INTEGER, refunds_count INTEGER,
    warnings TEXT
);
`;

export function createSchema(db: Database): void {
  db.exec(SCHEMA);
}

/** Vérifie qu'une base restaurée contient bien les tables attendues. */
export function checkBackup(db: Database): void {
  const found = all(db, "SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name);
  for (const table of ["orders", "returns", "refunds", "imports"]) {
    if (!found.includes(table)) throw new Error("Ce fichier n'est pas une sauvegarde de cette application.");
  }
}

// --- Nettoyage des valeurs -------------------------------------------------

const EMPTY = new Set(["", "Not Available", "Not Applicable", "N/A", "null"]);
const PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Corrige le double encodage UTF-8 lu en latin-1 (ex. « mÃ©moire » -> « mémoire »). */
export function fixMojibake(text: string): string {
  if (!/[ÃÂ]/.test(text)) return text;
  if ([...text].some((c) => c.charCodeAt(0) > 255)) return text;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(text, (c) => c.charCodeAt(0)),
    );
  } catch {
    return text;
  }
}

export function clean(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = fixMojibake(String(value).trim());
  return EMPTY.has(s) ? null : s;
}

export function toFloat(value: unknown): number | null {
  const c = clean(value);
  if (c === null) return null;
  const n = Number(c);
  return Number.isFinite(n) ? n : null;
}

export function toInt(value: unknown): number | null {
  const f = toFloat(value);
  return f === null ? null : Math.trunc(f);
}

export interface LocalDate {
  date: string; // YYYY-MM-DD, heure de Paris
  ts: string; // YYYY-MM-DDTHH:MM:SS, heure de Paris
}

/** Convertit une date ISO UTC d'Amazon en date et heure de Paris. */
export function parseLocal(value: unknown): LocalDate | null {
  const c = clean(value);
  if (!c) return null;
  const withZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(c) ? c : `${c}Z`;
  const d = new Date(withZone);
  if (Number.isNaN(d.getTime())) return null;
  const p: Record<string, string> = {};
  for (const part of PARIS.formatToParts(d)) p[part.type] = part.value;
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, ts: `${date}T${p.hour}:${p.minute}:${p.second}` };
}

// --- Transformation des lignes ---------------------------------------------

type CsvRow = Record<string, string>;

const ORDER_COLS = [
  "order_id", "asin", "product_name", "department", "condition", "status", "website",
  "payment_method", "carrier", "quantity", "unit_price", "subtotal", "tax", "shipping",
  "discounts", "total", "currency", "is_gift", "order_date", "order_ts", "ship_date",
];
const RETURN_COLS = ["order_id", "return_date", "amount", "currency", "reason", "resolution", "ship_option", "tracking_id"];
const REFUND_COLS = [
  "order_id", "refund_date", "creation_date", "amount", "direct_debit_amount", "currency",
  "disbursement_type", "payment_status", "reversal_reason", "website",
];

function parseOrder(r: CsvRow): SqlValue[] | null {
  const dt = parseLocal(r["Order Date"]);
  const orderId = clean(r["Order ID"]);
  if (!orderId || !dt) return null;
  const gift = clean(r["Gift Sender Name"]) || clean(r["Gift Message"]);
  return [
    orderId,
    clean(r["ASIN"]),
    clean(r["Product Name"]),
    clean(r["Department"]),
    clean(r["Product Condition"]),
    clean(r["Order Status"]),
    clean(r["Website"]),
    clean(r["Payment Method Type"]),
    clean(r["Carrier Name & Tracking Number"]),
    toInt(r["Original Quantity"]) || 1,
    toFloat(r["Unit Price"]),
    toFloat(r["Shipment Item Subtotal"]),
    toFloat(r["Shipment Item Subtotal Tax"]),
    toFloat(r["Shipping Charge"]),
    toFloat(r["Total Discounts"]),
    toFloat(r["Total Amount"]) || 0,
    clean(r["Currency"]),
    gift ? 1 : 0,
    dt.date,
    dt.ts,
    parseLocal(r["Ship Date"])?.date ?? null,
  ];
}

function parseReturn(r: CsvRow): SqlValue[] | null {
  const orderId = clean(r["Order ID"]);
  if (!orderId) return null;
  const dt = parseLocal(r["Return Creation Date"]) ?? parseLocal(r["Date of Return"]);
  return [
    orderId,
    dt?.date ?? null,
    toFloat(r["Return Amount"]),
    clean(r["Return Amount Currency"]),
    clean(r["Return Reason"]),
    clean(r["Return Resolution"]),
    clean(r["Return Ship Option"]),
    clean(r["Carrier Tracking ID"]),
  ];
}

function parseRefund(r: CsvRow): SqlValue[] | null {
  const orderId = clean(r["Order ID"]);
  if (!orderId) return null;
  return [
    orderId,
    parseLocal(r["Refund Date"])?.date ?? null,
    parseLocal(r["Creation Date"])?.date ?? null,
    toFloat(r["Refund Amount"]) || 0,
    toFloat(r["Direct Debit Refund Amount"]) || 0,
    clean(r["Currency"]),
    clean(r["Disbursement Type"]),
    clean(r["Payment Status"]),
    clean(r["Reversal Reason"]),
    clean(r["Website"]),
  ];
}

/** Supprime uniquement les lignes strictement identiques (export répété). */
export function dedupeRows(rows: CsvRow[]): { rows: CsvRow[]; removed: number } {
  const seen = new Set<string>();
  const unique: CsvRow[] = [];
  for (const row of rows) {
    const key = JSON.stringify(Object.entries(row).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  return { rows: unique, removed: rows.length - unique.length };
}

// --- Import ----------------------------------------------------------------

export interface ImportResult {
  orders: number;
  returns: number;
  refunds: number;
  warnings: string[];
}

async function readCsv(zip: JSZip, filename: string): Promise<CsvRow[] | null> {
  const entry = Object.values(zip.files).find((f) => !f.dir && f.name.split("/").pop() === filename);
  if (!entry) return null;
  let text = await entry.async("string");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const parsed = Papa.parse<CsvRow>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });
  return parsed.data;
}

function insertAll(db: Database, sql: string, rows: SqlValue[][]): void {
  const stmt = db.prepare(sql);
  try {
    for (const row of rows) stmt.run(row);
  } finally {
    stmt.free();
  }
}

const insertSql = (table: string, cols: string[]) =>
  `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;

/** Importe l'archive en remplaçant les données existantes (transaction). */
export async function importZip(data: ArrayBuffer | Uint8Array, db: Database): Promise<ImportResult> {
  const zip = await JSZip.loadAsync(data);
  const orderRows = await readCsv(zip, "Order History.csv");
  const returnRows = await readCsv(zip, "Returns Status.csv");
  const refundRows = await readCsv(zip, "Refund Details.csv");

  if (!orderRows) throw new Error("Le fichier 'Order History.csv' est introuvable dans l'archive.");

  const warnings: string[] = [];
  let returnsSource: CsvRow[] = [];
  if (returnRows) {
    const deduped = dedupeRows(returnRows);
    returnsSource = deduped.rows;
    if (deduped.removed) {
      warnings.push(`${deduped.removed} ligne(s) de retour identique(s) ignorée(s) (export répété).`);
    }
  } else {
    warnings.push("Returns Status.csv introuvable : aucun retour importé.");
  }
  if (!refundRows) warnings.push("Refund Details.csv introuvable : aucun remboursement importé.");

  const orders = orderRows.map(parseOrder).filter((r): r is SqlValue[] => r !== null);
  const skipped = orderRows.length - orders.length;
  if (skipped) warnings.push(`${skipped} ligne(s) de commande ignorée(s) (date ou identifiant invalide).`);

  const returns = returnsSource.map(parseReturn).filter((r): r is SqlValue[] => r !== null);
  const refunds = (refundRows ?? []).map(parseRefund).filter((r): r is SqlValue[] => r !== null);

  db.run("BEGIN");
  try {
    db.run("DELETE FROM orders");
    db.run("DELETE FROM returns");
    db.run("DELETE FROM refunds");
    insertAll(db, insertSql("orders", ORDER_COLS), orders);
    insertAll(db, insertSql("returns", RETURN_COLS), returns);
    insertAll(db, insertSql("refunds", REFUND_COLS), refunds);
    db.run(
      "INSERT INTO imports (imported_at, orders_count, returns_count, refunds_count, warnings) VALUES (?, ?, ?, ?, ?)",
      [new Date().toISOString(), orders.length, returns.length, refunds.length, warnings.join("\n")],
    );
    db.run("COMMIT");
  } catch (error) {
    db.run("ROLLBACK");
    throw error;
  }

  return { orders: orders.length, returns: returns.length, refunds: refunds.length, warnings };
}

// --- Helpers SQL -----------------------------------------------------------

type Row = Record<string, any>;

export function all(db: Database, sql: string, params: SqlValue[] = []): Row[] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: Row[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

function one(db: Database, sql: string, params: SqlValue[] = []): Row {
  return all(db, sql, params)[0];
}

const PRODUCT_SORTS: readonly string[] = ["spent", "purchases", "avg_price"];
const ACTIVE = "LOWER(COALESCE(status, '')) NOT LIKE 'cancel%'";
const REFUND_ONLY = "disbursement_type = 'Refund'";
const REASON_LABELS: Record<string, string> = {
  "Defective/Does not work properly": "Article défectueux",
  "Incompatible or not useful for intended purpose": "Incompatible ou inutile pour l'usage prévu",
  "Ordered wrong style/size/color": "Mauvais modèle, taille ou couleur",
  "Unknown Reason": "Motif inconnu",
  "No longer needed/wanted": "Plus nécessaire ou plus souhaité",
  "Too small": "Trop petit",
  "Performance or quality not adequate": "Performance ou qualité insuffisante",
  "Quality not as expected": "Qualité inférieure à l'attendu",
  "Missing parts": "Pièces manquantes",
  "Arrived damaged": "Arrivé endommagé",
  "Damaged": "Endommagé",
  "Too large": "Trop grand",
  "Wrong item sent": "Mauvais article envoyé",
  "Item never arrived": "Article jamais reçu",
  "Not as described": "Non conforme à la description",
  "Arrived too late": "Arrivé trop tard",
  "Ordered wrong item": "Mauvais article commandé",
  "Item not needed": "Article non nécessaire",
  "Better price available": "Meilleur prix ailleurs",
  "Did not match description": "Ne correspond pas à la description",
  "Bought by mistake": "Achat par erreur",
  "Customer return": "Retour client",
};
const DEPARTMENT_LABELS: Record<string, string> = {
  "Personal Computers": "Informatique",
  "Health and Beauty": "Santé et beauté",
  "Beauty": "Beauté",
  "Books": "Livres",
  "Music": "Musique",
  "Electronics": "Électronique",
  "Home": "Maison",
  "Kitchen": "Cuisine",
  "Toys": "Jouets",
  "Sports": "Sports et loisirs",
  "Apparel": "Vêtements",
  "Shoes": "Chaussures",
  "Automotive": "Auto et moto",
  "Video Games": "Jeux vidéo",
  "Pet Products": "Animalerie",
  "Office Products": "Fournitures de bureau",
  "Tools": "Bricolage",
  "Garden": "Jardin",
  "Baby": "Bébé",
  "Luggage": "Bagages",
  "Software": "Logiciels",
  "Grocery": "Épicerie",
  "Industrial": "Industrie",
  "Toy": "Jouets",
  "Toys & Games": "Jeux et jouets",
  "Misc.": "Divers",
  "Miscellaneous": "Divers",
  "Misc": "Divers",
  "Lawn & Patio": "Jardin et terrasse",
  "Baby Product": "Bébé et puériculture",
  "Baby Products": "Bébé et puériculture",
  "Accessory": "Accessoires",
  "Video Game": "Jeux vidéo",
  "Office Product": "Fournitures de bureau",
  "Tools & Hardware": "Quincaillerie",
  "Watch": "Montres",
  "USB Flash Drive": "Clés USB",
  "Camera": "Appareils photo",
  "Pocket Book": "Livre de poche",
  "Mass Market Paperback": "Livre de poche",
  "Paperback": "Livre broché",
  "Hardcover": "Livre relié",
  "Wireless Phone Accessory": "Accessoires téléphone",
  "Wine": "Vins et spiritueux",
  "Sports Apparel": "Vêtements de sport",
  "Battery": "Piles et batteries",
  "Target": "Divers",
  "Electronic Components": "Composants électroniques",
  "Tools & Home Improvement": "Bricolage et maison",
  "Home Improvement": "Bricolage",
  "Ecard Gift Certificate": "Carte cadeau électronique",
  "Gift Card": "Carte cadeau",
  "Lawn & Garden": "Jardin",
  "Patio, Lawn & Garden": "Jardin et terrasse",
  "Musical Instruments": "Instruments de musique",
  "Camera & Photo": "Photo et caméra",
  "Sports & Outdoors": "Sports et plein air",
  "Health & Personal Care": "Santé et soins",
  "Beauty & Personal Care": "Beauté et soins",
  "Computers": "Informatique",
  "Watches": "Montres",
  "Jewelry": "Bijoux",
  "Clothing": "Vêtements",
  "Industrial & Scientific": "Industrie et science",
  "Arts, Crafts & Sewing": "Loisirs créatifs",
  "Movies & TV": "Films et séries",
  "Digital Music": "Musique numérique",
  "Kindle Store": "Kindle",
  "Appliances": "Gros électroménager",
  "Pet Supplies": "Animalerie",
  "Home & Kitchen": "Maison et cuisine",
};
const CONDITION_LABELS: Record<string, string> = {
  "New": "Neuf",
  "Used": "Occasion",
  "Used - Like New": "Occasion, comme neuf",
  "Used - Very Good": "Occasion, très bon état",
  "Used - Good": "Occasion, bon état",
  "Used - Acceptable": "Occasion, état acceptable",
  "Refurbished": "Reconditionné",
  "Collectible": "De collection",
};
const RESOLUTION_LABELS: Record<string, string> = {
  Refund: "Remboursement",
  Replacement: "Remplacement",
  Exchange: "Échange",
};

/** Un retour = une commande ayant au moins un remboursement « Refund ». */
const EFFECTIVE_CTE = `
WITH refunded AS (
    SELECT order_id,
           MIN(refund_date) AS refund_date,
           SUM(amount + direct_debit_amount) AS amount
    FROM refunds
    WHERE disbursement_type = 'Refund' AND refund_date IS NOT NULL
    GROUP BY order_id
),
effective AS (
    SELECT f.order_id, f.refund_date, f.amount,
           (SELECT MIN(r.return_date) FROM returns r WHERE r.order_id = f.order_id) AS return_date,
           (SELECT r.reason FROM returns r WHERE r.order_id = f.order_id
            ORDER BY (r.resolution = 'Refund') DESC, r.return_date LIMIT 1) AS reason,
           (SELECT r.resolution FROM returns r WHERE r.order_id = f.order_id
            ORDER BY (r.resolution = 'Refund') DESC, r.return_date LIMIT 1) AS resolution
    FROM refunded f
)`;

/** Nom de l'article rattaché à un retour (voir la version Python pour la logique détaillée). */
const PRODUCT_FOR_RETURN = `
CASE WHEN (SELECT COUNT(*) FROM orders o WHERE o.order_id = e.order_id) = 0 THEN NULL
ELSE COALESCE(
    (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(o.product_name) END
     FROM orders o WHERE o.order_id = e.order_id),
    (SELECT o.product_name FROM orders o
     WHERE o.order_id = e.order_id AND ABS(o.total - e.amount) < 0.01 LIMIT 1),
    'Plusieurs articles'
) END`;

function whereSql(conds: string[]): string {
  return conds.length ? `WHERE ${conds.join(" AND ")}` : "";
}

function range(column: string, start?: string, end?: string): { conds: string[]; params: SqlValue[] } {
  const conds: string[] = [];
  const params: SqlValue[] = [];
  if (start) {
    conds.push(`${column} >= ?`);
    params.push(start);
  }
  if (end) {
    conds.push(`${column} <= ?`);
    params.push(end);
  }
  return { conds, params };
}

function ordersFilter(start?: string, end?: string) {
  const r = range("order_date", start, end);
  return { where: whereSql([ACTIVE, ...r.conds]), params: r.params };
}

const round = (value: number | null | undefined, digits = 2): number | null =>
  value === null || value === undefined ? null : Math.round(value * 10 ** digits) / 10 ** digits;

const labelFor = (labels: Record<string, string>, value: string | null) =>
  value ? (labels[value] ?? value) : "Non précisé";

const diffDays = (start: string, end: string) =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);

// --- Statistiques ----------------------------------------------------------

export function meta(db: Database) {
  const row = one(
    db,
    "SELECT MIN(order_date) AS first_date, MAX(order_date) AS last_date, COUNT(*) AS items_rows FROM orders",
  );
  const years = all(db, "SELECT DISTINCT substr(order_date, 1, 4) AS y FROM orders ORDER BY 1 DESC").map(
    (r) => r.y as string,
  );
  const last = all(
    db,
    "SELECT imported_at, orders_count, returns_count, refunds_count, warnings FROM imports ORDER BY id DESC LIMIT 1",
  )[0];
  return { ...row, years, last_import: last ?? null };
}

function effectiveTotals(db: Database, start?: string, end?: string): { count: number; amount: number } {
  const r = range("refund_date", start, end);
  const row = one(
    db,
    `${EFFECTIVE_CTE} SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM effective ${whereSql(r.conds)}`,
    r.params,
  );
  return { count: row.n, amount: row.amount || 0 };
}

export function summary(db: Database, start?: string, end?: string) {
  const f = ordersFilter(start, end);
  const row = one(
    db,
    `SELECT COALESCE(SUM(total), 0) AS spent, COUNT(DISTINCT order_id) AS orders,
            COALESCE(SUM(quantity), 0) AS items, MIN(order_date) AS first_date,
            MAX(order_date) AS last_date,
            AVG(julianday(ship_date) - julianday(order_date)) AS avg_ship_days
     FROM orders ${f.where}`,
    f.params,
  );
  const spent: number = row.spent || 0;
  const orders: number = row.orders || 0;
  const s: string | null = start ?? row.first_date;
  const e: string | null = end ?? row.last_date;
  const days = s && e ? diffDays(s, e) + 1 : 0;
  const ret = effectiveTotals(db, start, end);
  const per = (divisor: number) => (days ? round(spent / (days / divisor)) : 0);

  return {
    spent: round(spent),
    orders,
    items: row.items,
    avg_basket: orders ? round(spent / orders) : 0,
    period: { start: s, end: e, days },
    per_day: per(1),
    per_week: per(7),
    per_month: per(30.44),
    per_year: per(365.25),
    avg_ship_days: round(row.avg_ship_days, 1),
    refunded: round(ret.amount),
    refund_count: ret.count,
    net_spent: round(spent - ret.amount),
    returns_count: ret.count,
    returns_amount: round(ret.amount),
    return_rate_orders: orders ? round((ret.count / orders) * 100, 1) : 0,
    return_rate_amount: spent ? round((ret.amount / spent) * 100, 1) : 0,
  };
}

export type Granularity = "day" | "week" | "month" | "year";

function periodExpr(column: string, g: Granularity): string {
  return {
    day: column,
    week: `strftime('%Y-W%W', ${column})`,
    month: `substr(${column}, 1, 7)`,
    year: `substr(${column}, 1, 4)`,
  }[g];
}

export function timeseries(db: Database, granularity: Granularity, start?: string, end?: string) {
  const series = new Map<string, Row>();
  const slot = (period: string): Row => {
    let d = series.get(period);
    if (!d) {
      d = { period, spent: 0, orders: 0, returns: 0, refunded: 0 };
      series.set(period, d);
    }
    return d;
  };

  const f = ordersFilter(start, end);
  for (const r of all(
    db,
    `SELECT ${periodExpr("order_date", granularity)} AS period, SUM(total) AS spent,
            COUNT(DISTINCT order_id) AS orders FROM orders ${f.where} GROUP BY period`,
    f.params,
  )) {
    const d = slot(r.period);
    d.spent = round(r.spent || 0);
    d.orders = r.orders;
  }

  const rf = range("refund_date", start, end);
  for (const r of all(
    db,
    `${EFFECTIVE_CTE} SELECT ${periodExpr("refund_date", granularity)} AS period,
            COUNT(*) AS n, SUM(amount) AS amount FROM effective ${whereSql(rf.conds)} GROUP BY period`,
    rf.params,
  )) {
    const d = slot(r.period);
    d.returns = r.n;
    d.refunded = round(r.amount || 0);
  }

  return [...series.values()].sort((a, b) => (a.period < b.period ? -1 : a.period > b.period ? 1 : 0));
}

export function returnsStats(db: Database, start?: string, end?: string) {
  const r = range("refund_date", start, end);
  const w = whereSql(r.conds);

  const totals = one(
    db,
    `${EFFECTIVE_CTE} SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM effective ${w}`,
    r.params,
  );

  const byReason = all(
    db,
    `${EFFECTIVE_CTE}
     SELECT COALESCE(reason, 'Non précisé') AS reason, COUNT(*) AS count, ROUND(SUM(amount), 2) AS amount
     FROM effective ${w} GROUP BY 1 ORDER BY count DESC, amount DESC`,
    r.params,
  ).map((x): Row => ({ ...x, label: labelFor(REASON_LABELS, x.reason) }));

  // Demandes telles qu'Amazon les liste, échanges compris (doublons exacts retirés)
  const rc = range("return_date", start, end);
  const byResolution = all(
    db,
    `SELECT COALESCE(resolution, 'Non précisé') AS resolution, COUNT(*) AS count,
            ROUND(SUM(amount), 2) AS amount
     FROM returns ${whereSql([...rc.conds, "return_date IS NOT NULL"])}
     GROUP BY 1 ORDER BY count DESC`,
    rc.params,
  ).map((x): Row => ({ ...x, label: labelFor(RESOLUTION_LABELS, x.resolution) }));

  const delay = one(
    db,
    `${EFFECTIVE_CTE}
     SELECT AVG(julianday(e.return_date) - julianday(o.first_date)) AS days
     FROM effective e
     JOIN (SELECT order_id, MIN(order_date) AS first_date FROM orders GROUP BY order_id) o
       ON o.order_id = e.order_id ${w}`,
    r.params,
  );

  const rr = range("refund_date", start, end);
  const refundDelay = one(
    db,
    `SELECT AVG(julianday(refund_date) - julianday(creation_date)) AS days FROM refunds
     ${whereSql([REFUND_ONLY, "refund_date IS NOT NULL", "creation_date IS NOT NULL", ...rr.conds])}`,
    rr.params,
  );

  const recent = all(
    db,
    `${EFFECTIVE_CTE}
     SELECT e.order_id, COALESCE(e.return_date, e.refund_date) AS return_date, e.amount,
            (SELECT f.currency FROM refunds f WHERE f.order_id = e.order_id LIMIT 1) AS currency,
            e.reason, e.resolution, (${PRODUCT_FOR_RETURN}) AS product
     FROM effective e ${w} ORDER BY e.refund_date DESC LIMIT 200`,
    r.params,
  ).map((x): Row => ({
    ...x,
    reason_label: labelFor(REASON_LABELS, x.reason),
    resolution_label: labelFor(RESOLUTION_LABELS, x.resolution),
  }));

  return {
    totals: { count: totals.count, amount: round(totals.amount) },
    by_reason: byReason,
    by_resolution: byResolution,
    avg_return_delay_days: round(delay.days, 1),
    avg_refund_delay_days: round(refundDelay.days, 1),
    recent,
  };
}

/** « full » si le remboursement couvre le total, « partial » sinon (avoir, remboursement partiel). */
function refundStatus(refunded: number, spent: number): "none" | "partial" | "full" {
  if (refunded <= 0.005) return "none";
  return refunded >= spent - 0.01 ? "full" : "partial";
}

export function products(
  db: Database,
  start?: string,
  end?: string,
  sort: "spent" | "purchases" | "avg_price" = "spent",
  limit = 20,
  department?: string,
) {
  const safeSort = PRODUCT_SORTS.includes(sort) ? sort : "spent";
  const conds = [ACTIVE, ...range("order_date", start, end).conds];
  const params: SqlValue[] = [...range("order_date", start, end).params];
  if (department) {
    conds.push("COALESCE(department, 'Non renseigné') = ?");
    params.push(department);
  }
  const rows = all(
    db,
    `${EFFECTIVE_CTE}
     SELECT COALESCE(asin, product_name) AS key,
            MAX(product_name) AS name,
            MAX(department) AS department,
            COUNT(*) AS purchases,
            SUM(quantity) AS units,
            ROUND(SUM(total), 2) AS spent,
            ROUND(SUM(total) / SUM(quantity), 2) AS avg_price,
            MAX(order_date) AS last_order,
            COALESCE(SUM((
                SELECT COALESCE(SUM(e.amount), 0) FROM effective e
                WHERE e.order_id = orders.order_id
                  AND ((SELECT COUNT(*) FROM orders o2 WHERE o2.order_id = orders.order_id) = 1
                       OR ABS(orders.total - e.amount) < 0.01)
            )), 0) AS refunded_amount
     FROM orders ${whereSql(conds)}
     GROUP BY 1 ORDER BY ${safeSort} DESC LIMIT ?`,
    [...params, limit],
  );
  return rows.map((d): Row => ({
    ...d,
    name: d.name ?? d.key,
    department: d.department ? (DEPARTMENT_LABELS[d.department] ?? d.department) : "Non renseigné",
    refunded_amount: round(Number(d.refunded_amount) || 0),
    refund_status: refundStatus(Number(d.refunded_amount) || 0, Number(d.spent) || 0),
  }));
}

export function breakdown(db: Database, by: "department" | "payment_method" | "condition" | "website", start?: string, end?: string) {
  const f = ordersFilter(start, end);
  const labels = by === "department" ? DEPARTMENT_LABELS : by === "condition" ? CONDITION_LABELS : {};
  const rows = all(
    db,
    `SELECT COALESCE(${by}, 'Non renseigné') AS key, ROUND(SUM(total), 2) AS spent, COUNT(*) AS items
     FROM orders ${f.where} GROUP BY 1 ORDER BY spent DESC`,
    f.params,
  ).map((r): Row => ({ key: r.key, name: labels[r.key] ?? r.key, spent: r.spent, items: r.items }));

  if (by !== "condition") return rows;
  // Plusieurs valeurs brutes peuvent porter le même libellé : on additionne
  const merged = new Map<string, Row>();
  for (const r of rows) {
    const m = merged.get(r.name);
    if (m) {
      m.spent = round(m.spent + r.spent);
      m.items += r.items;
    } else {
      merged.set(r.name, { ...r });
    }
  }
  return [...merged.values()].sort((a, b) => b.spent - a.spent);
}

export function heatmap(db: Database, start?: string, end?: string) {
  const f = ordersFilter(start, end);
  return all(
    db,
    `SELECT CAST(strftime('%w', order_ts) AS INTEGER) AS weekday,
            CAST(strftime('%H', order_ts) AS INTEGER) AS hour,
            COUNT(DISTINCT order_id) AS orders
     FROM orders ${f.where} GROUP BY 1, 2`,
    f.params,
  );
}
