const express = require('express');
const router = express.Router();
const db = require('../db/db');

router.get('/', (req, res) => {
  db.get('SELECT * FROM settings WHERE id = 1', [], (err, row) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch settings' });
    res.json(row);
  });
});

router.put('/', (req, res) => {
  const { currency, animationsEnabled } = req.body;
  db.run('UPDATE settings SET currency = ?, animationsEnabled = ? WHERE id = 1', [currency, animationsEnabled ? 1 : 0], function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to update settings' });
    }
    db.get('SELECT * FROM settings WHERE id = 1', [], (err2, row) => {
      if (err2) return res.status(500).json({ error: 'Settings updated but fetch failed' });
      res.json(row);
    });
  });
});

router.get('/backup', (req, res) => {
  db.all('SELECT * FROM categories', [], (err, categories) => {
    if (err) return res.status(500).json({ error: 'Failed to backup categories' });
    db.all('SELECT * FROM transactions', [], (err2, transactions) => {
      if (err2) return res.status(500).json({ error: 'Failed to backup transactions' });
      db.get('SELECT * FROM settings WHERE id = 1', [], (err3, settings) => {
        if (err3) return res.status(500).json({ error: 'Failed to backup settings' });
        res.json({ categories, transactions, settings });
      });
    });
  });
});

router.post('/import', (req, res) => {
  const { categories = [], transactions = [], settings } = req.body;
  db.serialize(() => {
    db.run('DELETE FROM transactions');
    db.run('DELETE FROM categories');
    const catStmt = db.prepare('INSERT INTO categories (id, name, color) VALUES (?,?,?)');
    categories.forEach(cat => {
      catStmt.run(cat.id, cat.name, cat.color);
    });
    catStmt.finalize();

    const txStmt = db.prepare('INSERT INTO transactions (id, type, amount, category_id, date, description) VALUES (?,?,?,?,?,?)');
    transactions.forEach(tx => {
      txStmt.run(tx.id, tx.type, tx.amount, tx.category_id, tx.date, tx.description);
    });
    txStmt.finalize();

    if (settings) {
      db.run('UPDATE settings SET currency = ?, animationsEnabled = ? WHERE id = 1', [settings.currency || '$', settings.animationsEnabled ? 1 : 0]);
    }
    res.json({ success: true });
  });
});

router.post('/reset', (req, res) => {
  db.serialize(() => {
    db.run('DELETE FROM transactions');
    db.run('DELETE FROM categories');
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
    db.run('UPDATE settings SET currency = "$", animationsEnabled = 1 WHERE id = 1');
    res.json({ success: true });
  });
});

module.exports = router;
