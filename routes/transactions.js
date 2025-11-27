const express = require('express');
const router = express.Router();
const db = require('../db/db');

function runQuery(query, params = []) {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

router.get('/', async (req, res) => {
  try {
    const { startDate, endDate, categoryId, type, sortBy = 'date', order = 'desc' } = req.query;
    const clauses = [];
    const params = [];

    if (startDate) {
      clauses.push('date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      clauses.push('date <= ?');
      params.push(endDate);
    }
    if (categoryId) {
      clauses.push('category_id = ?');
      params.push(categoryId);
    }
    if (type) {
      clauses.push('type = ?');
      params.push(type);
    }

    const validSort = ['date', 'amount', 'category'];
    const sortColumn = validSort.includes(sortBy) ? sortBy : 'date';
    const orderDir = order && order.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereClause = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const query = `SELECT t.*, c.name as category, c.color as categoryColor
                   FROM transactions t
                   LEFT JOIN categories c ON t.category_id = c.id
                   ${whereClause}
                   ORDER BY ${sortColumn === 'category' ? 'c.name' : 't.' + sortColumn} ${orderDir}`;

    const rows = await runQuery(query, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

router.post('/', (req, res) => {
  const { type, amount, category_id, date, description } = req.body;
  if (!type || !amount || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const stmt = `INSERT INTO transactions (type, amount, category_id, date, description) VALUES (?,?,?,?,?)`;
  db.run(stmt, [type, amount, category_id || null, date, description || ''], function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to add transaction' });
    }
    db.get(`SELECT t.*, c.name as category, c.color as categoryColor FROM transactions t LEFT JOIN categories c ON t.category_id = c.id WHERE t.id = ?`, [this.lastID], (err2, row) => {
      if (err2) return res.status(500).json({ error: 'Transaction saved but failed to fetch row' });
      res.status(201).json(row);
    });
  });
});

router.put('/:id', (req, res) => {
  const { type, amount, category_id, date, description } = req.body;
  const { id } = req.params;
  if (!type || !amount || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const stmt = `UPDATE transactions SET type=?, amount=?, category_id=?, date=?, description=? WHERE id=?`;
  db.run(stmt, [type, amount, category_id || null, date, description || '', id], function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to update transaction' });
    }
    db.get(`SELECT t.*, c.name as category, c.color as categoryColor FROM transactions t LEFT JOIN categories c ON t.category_id = c.id WHERE t.id = ?`, [id], (err2, row) => {
      if (err2) return res.status(500).json({ error: 'Transaction updated but failed to fetch row' });
      res.json(row);
    });
  });
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM transactions WHERE id = ?', [id], function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to delete transaction' });
    }
    res.json({ success: true });
  });
});

module.exports = router;
