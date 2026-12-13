/**
 * Stockage navigateur : la base SQLite (sql.js) vit en mémoire et est sauvegardée
 * dans IndexedDB après chaque import. Rien ne quitte l'appareil.
 */
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { checkBackup, createSchema } from "./core";

const DB_NAME = "amazon-stats";
const STORE = "sqlite";
const KEY = "main";

let sqlPromise: Promise<SqlJsStatic> | null = null;
const sqlReady = () => (sqlPromise ??= initSqlJs({ locateFile: () => wasmUrl }));

let dbPromise: Promise<Database> | null = null;

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet(): Promise<Uint8Array | null> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const req = idb.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve((req.result as Uint8Array | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(bytes: Uint8Array): Promise<void> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(bytes, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Renvoie la base de l'appareil, en la chargeant depuis IndexedDB si elle existe. */
export function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await sqlReady();
      const saved = await idbGet();
      const db = saved ? new SQL.Database(saved) : new SQL.Database();
      createSchema(db);
      return db;
    })();
  }
  return dbPromise;
}

/** Sauvegarde l'état actuel de la base dans IndexedDB. */
export async function persist(db: Database): Promise<void> {
  await idbPut(db.export());
}

/** Remplace la base par une sauvegarde (fichier .sqlite exporté précédemment). */
export async function replaceDb(bytes: Uint8Array): Promise<void> {
  const SQL = await sqlReady();
  const db = new SQL.Database(bytes);
  try {
    checkBackup(db);
  } catch (error) {
    db.close();
    throw error;
  }
  createSchema(db);
  const previous = dbPromise;
  dbPromise = Promise.resolve(db);
  (await previous)?.close();
  await persist(db);
}
