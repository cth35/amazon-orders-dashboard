import { test } from "node:test";
import assert from "node:assert/strict";
import initSqlJs, { type Database } from "sql.js";
import JSZip from "jszip";
import { createSchema, importZip, returnsStats, summary, timeseries, dedupeRows, products, breakdown } from "./core";

const ORDER_COLUMNS = [
  "ASIN", "Billing Address", "Carrier Name & Tracking Number", "Currency", "Department", "Gift Message",
  "Gift Recipient Contact", "Gift Sender Name", "Item Serial Number", "Order Date", "Order ID", "Order Status",
  "Original Quantity", "Payment Method Type", "Product Condition", "Product Name", "Purchase Order Number",
  "Ship Date", "Shipment Item Subtotal", "Shipment Item Subtotal Tax", "Shipment Status", "Shipping Address",
  "Shipping Charge", "Total Amount", "Total Discounts", "Unit Price", "Unit Price Tax", "Website",
];
const RETURN_COLUMNS = [
  "Carrier Package ID", "Carrier Tracking ID", "Charge Status", "Contract Creation Date", "Contract ID",
  "Contract Unit ID", "Date of Return", "Gift Card", "Order ID", "Payment Method Service Type",
  "Replacement Order", "Retrocharge Resolution", "Return Amount", "Return Amount Currency",
  "Return Authorization ID", "Return Creation Date", "Return Reason", "Return Receivable Creation Reason",
  "Return Receivable Initiation Date", "Return Receivable State", "Return Receivable Tracking ID",
  "Return Resolution", "Return Ship Option",
];
const REFUND_COLUMNS = [
  "Creation Date", "Currency", "Direct Debit Refund Amount", "Disbursement Type", "Order ID",
  "Payment Status", "Quantity", "Refund Amount", "Refund Date", "Reversal Amount State",
  "Reversal Reason", "Reversal Status", "Website",
];

const line = (columns: string[], values: Record<string, string>) =>
  columns.map((c) => `"${(values[c] ?? "Not Available").replace(/"/g, '""')}"`).join(",");

const order = (v: Record<string, string>) =>
  line(ORDER_COLUMNS, {
    ASIN: "B0TEST0001", Currency: "EUR", Department: "Dept", "Original Quantity": "1",
    "Payment Method Type": "MasterCard - 0065", "Product Condition": "New", "Shipment Status": "Shipped",
    "Ship Date": "2026-10-07T10:00:00Z", "Shipping Charge": "0", "Shipment Item Subtotal Tax": "0",
    "Total Discounts": "0", "Unit Price Tax": "0", Website: "Amazon.fr", "Order Status": "Closed",
    ...v,
    "Shipment Item Subtotal": v["Total Amount"],
    "Unit Price": v["Total Amount"],
  });

const ret = (v: Record<string, string>) =>
  line(RETURN_COLUMNS, {
    "Return Creation Date": "2023-02-27T09:29:46Z", "Return Amount Currency": "EUR",
    "Return Ship Option": "LabelLess_LaposteDropOff", ...v,
  });

const refund = (v: Record<string, string>) =>
  line(REFUND_COLUMNS, {
    Currency: "EUR", "Direct Debit Refund Amount": "0", "Disbursement Type": "Refund",
    "Payment Status": "Completed", Quantity: "1", "Reversal Amount State": "Final",
    "Reversal Reason": "Customer return", "Reversal Status": "Completed", Website: "Amazon.fr", ...v,
  });

const header = (columns: string[]) => columns.map((c) => `"${c}"`).join(",");

async function buildZip(files: { orders: string[]; returns?: string[]; refunds?: string[] }) {
  const zip = new JSZip();
  zip.file("Your Amazon Orders/Order History.csv", [header(ORDER_COLUMNS), ...files.orders].join("\n"));
  zip.file("Your Returns & Refunds/Returns Status.csv", [header(RETURN_COLUMNS), ...(files.returns ?? [])].join("\n"));
  zip.file("Your Returns & Refunds/Refund Details.csv", [header(REFUND_COLUMNS), ...(files.refunds ?? [])].join("\n"));
  return zip.generateAsync({ type: "uint8array" });
}

async function freshDb(): Promise<Database> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  createSchema(db);
  return db;
}

test("import puis statistiques de base", async () => {
  const db = await freshDb();
  const archive = await buildZip({
    orders: [
      order({ "Order ID": "403-0106566-8264304", "Order Date": "2015-01-07T12:30:03Z", "Total Amount": "10.5", "Product Name": "Carte mÃ©moire SDHC" }),
      order({ "Order ID": "404-0579204-4877145", "Order Date": "2020-06-14T18:25:27Z", "Total Amount": "19.3", "Product Name": "Mots croisés" }),
      order({ "Order ID": "404-1111111-1111111", "Order Date": "2020-07-01T10:00:00Z", "Total Amount": "50", "Order Status": "Cancelled", "Shipment Status": "Cancelled" }),
      order({ "Order ID": "405-0620839-7414754", "Order Date": "2021-04-03T14:05:00Z", "Total Amount": "42.09", "Unit Price": "35.08" }),
    ],
    returns: [ret({ "Order ID": "405-0620839-7414754", "Return Authorization ID": "A1", "Return Creation Date": "2021-04-10T09:32:07Z", "Return Reason": "Defective/Does not work properly", "Return Resolution": "Refund", "Return Amount": "42.09" })],
    refunds: [
      refund({ "Creation Date": "2019-10-26T10:19:00.984Z", "Order ID": "404-4623835-0139506", "Refund Amount": "26.41", "Refund Date": "2019-10-27T10:24:15.977Z" }),
      refund({ "Creation Date": "2021-04-10T09:40:00.000Z", "Order ID": "405-0620839-7414754", "Refund Amount": "42.09", "Refund Date": "2021-04-14T10:00:00.000Z" }),
    ],
  });

  const result = await importZip(archive, db);
  assert.deepEqual(result, { orders: 4, returns: 1, refunds: 2, warnings: [] });

  const s = summary(db);
  assert.equal(s.spent, 71.89);
  assert.equal(s.orders, 3);
  assert.equal(s.refunded, 68.5);
  assert.equal(s.returns_count, 2);
  assert.equal(s.return_rate_amount, Math.round((68.5 / 71.89) * 1000) / 10);

  const months = Object.fromEntries(timeseries(db, "month").map((p) => [p.period, p]));
  assert.equal(months["2015-01"].spent, 10.5);
  assert.equal(months["2021-04"].refunded, 42.09);
  assert.equal(months["2021-04"].returns, 1);

  db.close();
});

test("un remboursement = un retour, même avec les états dupliqués", async () => {
  const db = await freshDb();
  const reason = "Incompatible or not useful for intended purpose";
  const oid = "407-0198589-0475501";
  const archive = await buildZip({
    orders: [order({ "Order ID": oid, "Order Date": "2023-02-21T21:45:08Z", "Total Amount": "32.85", "Product Name": "Chaussons" })],
    returns: [
      ret({ "Order ID": oid, "Return Authorization ID": "DwflVJp1RRMA", "Carrier Tracking ID": "4288823763", "Return Reason": reason, "Return Resolution": "Refund", "Return Amount": "32.85", "Return Receivable State": "Closed" }),
      ret({ "Order ID": oid, "Return Authorization ID": "DwflVJp1RRMA", "Carrier Tracking ID": "4288823763", "Return Reason": reason, "Return Resolution": "Refund", "Return Amount": "32.85", "Return Receivable State": "Cancelled" }),
      ret({ "Order ID": oid, "Return Authorization ID": "Dzf2VTpcRRMA", "Carrier Tracking ID": "4288823316", "Return Reason": reason, "Return Resolution": "Refund", "Return Amount": "32.85", "Return Receivable State": "Closed" }),
      ret({ "Order ID": oid, "Return Authorization ID": "DwflVJp1RRMA", "Carrier Tracking ID": "4288823763", "Return Reason": "Item never arrived", "Return Resolution": "Exchange", "Return Amount": "No Refund", "Return Receivable State": "Closed" }),
    ],
    refunds: [refund({ "Creation Date": "2023-02-27T09:00:00.000Z", "Order ID": oid, "Refund Amount": "32.85", "Refund Date": "2023-03-01T16:39:03.313Z" })],
  });
  await importZip(archive, db);

  assert.equal(summary(db).returns_count, 1);
  const r = returnsStats(db);
  assert.deepEqual(r.totals, { count: 1, amount: 32.85 });
  assert.equal(r.by_reason[0].count, 1);
  assert.deepEqual(
    r.by_resolution.map((x) => x.resolution).sort(),
    ["Exchange", "Refund"],
  );
  db.close();
});

test("le retour est rattaché à l'article dont le total correspond au remboursement", async () => {
  const db = await freshDb();
  const bjorg = "BJORG - Boisson Végétale Amande Vanille Bio - 6 x 1 L";
  const cap = "Under Armour Lockup Adj Casquette avec fermeture réglable";
  const multi = "407-5028143-0688359";
  const unmatched = "407-1111111-1111111";
  const single = "407-2222222-2222222";
  const archive = await buildZip({
    orders: [
      order({ "Order ID": multi, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "10.34", "Product Name": bjorg }),
      order({ "Order ID": multi, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "13.25", "Product Name": cap }),
      order({ "Order ID": unmatched, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "10.34", "Product Name": bjorg }),
      order({ "Order ID": unmatched, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "13.25", "Product Name": cap }),
      order({ "Order ID": single, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "10.34", "Product Name": bjorg }),
    ],
    returns: [
      ret({ "Order ID": multi, "Return Authorization ID": "A1", "Return Reason": "Too small", "Return Resolution": "Refund", "Return Amount": "13.25" }),
      ret({ "Order ID": unmatched, "Return Authorization ID": "A2", "Return Reason": "Too small", "Return Resolution": "Refund", "Return Amount": "5.00" }),
      ret({ "Order ID": single, "Return Authorization ID": "A3", "Return Reason": "Too small", "Return Resolution": "Refund", "Return Amount": "10.34" }),
    ],
    refunds: [
      refund({ "Order ID": multi, "Refund Amount": "13.25", "Refund Date": "2026-10-27T10:00:00.000Z" }),
      refund({ "Order ID": unmatched, "Refund Amount": "5.00", "Refund Date": "2026-10-27T10:00:00.000Z" }),
      refund({ "Order ID": single, "Refund Amount": "10.34", "Refund Date": "2026-10-27T10:00:00.000Z" }),
    ],
  });
  await importZip(archive, db);

  const byOrder = Object.fromEntries(returnsStats(db).recent.map((x) => [x.order_id, x.product]));
  assert.equal(byOrder[multi], cap);
  assert.equal(byOrder[unmatched], "Plusieurs articles");
  assert.equal(byOrder[single], bjorg);

  // Produits : la requête s'exécute, avec indicateur de remboursement et filtre par rayon
  const list = products(db, undefined, undefined, "spent", 50);
  assert.ok(list.length > 0 && typeof list[0].refund_status === "string");
  assert.equal(products(db, undefined, undefined, "spent", 50, "Dept").length, list.length);
  assert.equal(products(db, undefined, undefined, "spent", 50, "Inconnu").length, 0);
  assert.ok(breakdown(db, "condition").every((c) => c.name));
  db.close();
});

test("le dédoublonnage ne retire que les lignes strictement identiques", () => {
  const a = { "Return Authorization ID": "A1", "Carrier Tracking ID": "T1" };
  const b = { "Return Authorization ID": "B2", "Carrier Tracking ID": "T2" };
  const conflict = { "Return Authorization ID": "A1", "Carrier Tracking ID": "T9" };
  const { rows, removed } = dedupeRows([a, b, { ...a }, { ...a }, conflict]);
  assert.equal(removed, 2);
  assert.deepEqual(rows, [a, b, conflict]);
});

test("les dates UTC sont converties en heure de Paris", async () => {
  const db = await freshDb();
  const archive = await buildZip({
    // 23:30 UTC le 6 octobre = 01:30 le 7 octobre à Paris (heure d'été)
    orders: [order({ "Order ID": "400-0000000-0000001", "Order Date": "2026-10-06T23:30:00Z", "Total Amount": "5" })],
  });
  await importZip(archive, db);
  const rows = timeseries(db, "day");
  assert.equal(rows[0].period, "2026-10-07");
  db.close();
});

test("un remboursement partiel (avoir) n'est pas signalé comme remboursé en totalité", async () => {
  const db = await freshDb();
  const partialOrder = "408-3333333-3333333";
  const fullOrder = "408-4444444-4444444";
  const archive = await buildZip({
    orders: [
      order({ "Order ID": partialOrder, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "40", "Product Name": "Article avoir" }),
      order({ "Order ID": fullOrder, "Order Date": "2026-10-06T10:00:00Z", "Total Amount": "25", "Product Name": "Article remboursé", ASIN: "B0FULL0002" }),
    ],
    returns: [
      ret({ "Order ID": partialOrder, "Return Authorization ID": "P1", "Return Reason": "Not as described", "Return Resolution": "Refund", "Return Amount": "15" }),
      ret({ "Order ID": fullOrder, "Return Authorization ID": "P2", "Return Reason": "Too small", "Return Resolution": "Refund", "Return Amount": "25" }),
    ],
    refunds: [
      refund({ "Order ID": partialOrder, "Refund Amount": "15", "Refund Date": "2026-10-27T10:00:00.000Z" }),
      refund({ "Order ID": fullOrder, "Refund Amount": "25", "Refund Date": "2026-10-27T10:00:00.000Z" }),
    ],
  });
  await importZip(archive, db);

  const list = products(db, undefined, undefined, "spent", 10);
  const partial = list.find((p) => p.key === "B0TEST0001");
  const full = list.find((p) => p.key === "B0FULL0002");
  assert.ok(partial && full);
  assert.equal(partial.refund_status, "partial");
  assert.equal(partial.refunded_amount, 15);
  assert.equal(full.refund_status, "full");
  db.close();
});
