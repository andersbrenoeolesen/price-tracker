import initSqlJs from 'sql.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dbPath = join(__dirname, '..', '..', 'data', 'price_tracker.db');

let db = null;

export async function initDb() {
  const SQL = await initSqlJs();
  
  if (existsSync(dbPath)) {
    const buffer = readFileSync(dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      title TEXT,
      current_price REAL,
      target_price REAL,
      currency TEXT DEFAULT 'DKK',
      category TEXT,
      category_id TEXT,
      search_name TEXT,
      last_checked TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL,
      price REAL NOT NULL,
      checked_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS category_criteria (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT,
      display_order INTEGER DEFAULT 0,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS product_criteria (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      criteria_id TEXT NOT NULL,
      value REAL,
      auto_extracted INTEGER DEFAULT 0,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (criteria_id) REFERENCES category_criteria(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS site_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL,
      search_path TEXT,
      enabled INTEGER DEFAULT 1
    )
  `);

  const existing = db.exec("SELECT COUNT(*) as count FROM settings");
  if (existing.length === 0 || existing[0].values[0][0] === 0) {
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('email_enabled', 'false')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('smtp_host', '')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('smtp_port', '587')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('smtp_user', '')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('smtp_pass', '')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('smtp_from', '')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('notify_email', '')`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('check_interval_minutes', '60')`);
  }

  const existingSites = db.exec("SELECT COUNT(*) as count FROM site_sources");
  if (existingSites.length === 0 || existingSites[0].values[0][0] === 0) {
    db.run(`INSERT OR IGNORE INTO site_sources (id, name, base_url, search_path, enabled) VALUES ('bulk', 'Bulk', 'https://www.bulk.com/dk', '/search?q={query}', 1)`);
    db.run(`INSERT OR IGNORE INTO site_sources (id, name, base_url, search_path, enabled) VALUES ('fitnessnord', 'FitnessNord', 'https://www.fitnessnord.com', '/catalogsearch/result/?q={query}', 1)`);
    db.run(`INSERT OR IGNORE INTO site_sources (id, name, base_url, search_path, enabled) VALUES ('bodylab', 'Bodylab', 'https://www.bodylab.dk', '/shop/cms-search.html?Keyword={query}', 1)`);
    db.run(`INSERT OR IGNORE INTO site_sources (id, name, base_url, search_path, enabled) VALUES ('mmsport', 'MMSport', 'https://www.mmsport.dk', '/search?q={query}', 0)`);
    db.run(`INSERT OR IGNORE INTO site_sources (id, name, base_url, search_path, enabled) VALUES ('proteinfabrikken', 'Proteinfabrikken', 'https://www.proteinfabrikken.dk', '/search?q={query}', 0)`);
  }

  saveDb();
  return db;
}

export function saveDb() {
  if (db) {
    const data = db.export();
    const buffer = Buffer.from(data);
    writeFileSync(dbPath, buffer);
  }
}

export function getDb() {
  return db;
}

export function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

export function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return null;
}

export function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

export default { initDb, saveDb, getDb, run, get, all };
