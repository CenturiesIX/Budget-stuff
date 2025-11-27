const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const dbPath = path.join(__dirname, 'clearmint.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT CHECK(type IN ('income','expense')) NOT NULL,
    amount REAL NOT NULL,
    category_id INTEGER,
    date TEXT NOT NULL,
    description TEXT,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    currency TEXT NOT NULL DEFAULT '$',
    animationsEnabled INTEGER NOT NULL DEFAULT 1
  )`);

  db.get('SELECT COUNT(*) as count FROM settings WHERE id = 1', (err, row) => {
    if (err) return console.error('Settings init error', err);
    if (!row || row.count === 0) {
      db.run('INSERT INTO settings (id, currency, animationsEnabled) VALUES (1, "$", 1)');
    }
  });

  db.get('SELECT COUNT(*) as count FROM categories', (err, row) => {
    if (err) return console.error('Category init error', err);
    if (row.count === 0) {
      const defaults = [
        ['General', '#6fbf73'],
        ['Food', '#81c784'],
        ['Transport', '#aed581'],
        ['Utilities', '#dce775'],
        ['Entertainment', '#a5d6a7']
      ];
      const stmt = db.prepare('INSERT INTO categories (name, color) VALUES (?,?)');
      defaults.forEach(([name, color]) => stmt.run(name, color));
      stmt.finalize();
    }
  });
});

module.exports = db;
