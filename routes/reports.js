const express = require('express');
const router = express.Router();
const db = require('../db/db');

function getMonthlyData(year) {
  return new Promise((resolve, reject) => {
    const data = Array.from({ length: 12 }, () => ({ income: 0, expense: 0 }));
    db.all(`SELECT strftime('%m', date) as month, type, SUM(amount) as total
            FROM transactions
            WHERE strftime('%Y', date) = ?
            GROUP BY month, type`, [year], (err, rows) => {
      if (err) return reject(err);
      rows.forEach(r => {
        const idx = parseInt(r.month, 10) - 1;
        if (r.type === 'income') data[idx].income = r.total;
        else data[idx].expense = r.total;
      });
      resolve(data);
    });
  });
}

router.get('/monthly', async (req, res) => {
  const year = req.query.year || new Date().getFullYear().toString();
  try {
    const data = await getMonthlyData(year);
    const summary = data.map((m, idx) => ({
      month: idx + 1,
      income: m.income,
      expense: m.expense,
      net: m.income - m.expense
    }));
    res.json({ year, summary });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to compute monthly report' });
  }
});

router.get('/yearly', (req, res) => {
  db.all(`SELECT strftime('%Y', date) as year,
                 SUM(CASE WHEN type='income' THEN amount ELSE 0 END) as income,
                 SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) as expense
          FROM transactions
          GROUP BY year
          ORDER BY year ASC`, [], (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to compute yearly report' });
    }
    const summary = rows.map(r => ({ year: r.year, income: r.income, expense: r.expense, net: r.income - r.expense }));
    res.json({ summary });
  });
});

module.exports = router;
