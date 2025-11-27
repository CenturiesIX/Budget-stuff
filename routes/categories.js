const express = require('express');
const router = express.Router();
const db = require('../db/db');

router.get('/', (req, res) => {
  db.all('SELECT * FROM categories ORDER BY name ASC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch categories' });
    res.json(rows);
  });
});

router.post('/', (req, res) => {
  const { name, color } = req.body;
  if (!name || !color) return res.status(400).json({ error: 'Name and color are required' });
  db.run('INSERT INTO categories (name, color) VALUES (?,?)', [name, color], function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to create category' });
    }
    res.status(201).json({ id: this.lastID, name, color });
  });
});

router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { name, color } = req.body;
  db.run('UPDATE categories SET name=?, color=? WHERE id=?', [name, color, id], function (err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to update category' });
    }
    res.json({ id, name, color });
  });
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const { reassignTo } = req.query;
  db.get('SELECT COUNT(*) as count FROM transactions WHERE category_id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: 'Failed to verify category usage' });
    const usage = row.count;
    if (usage > 0 && !reassignTo) {
      return res.status(400).json({ error: 'Category in use. Provide reassignTo to move transactions.' });
    }
    const proceed = () => {
      db.run('DELETE FROM categories WHERE id=?', [id], function (err2) {
        if (err2) {
          console.error(err2);
          return res.status(500).json({ error: 'Failed to delete category' });
        }
        res.json({ success: true });
      });
    };

    if (usage > 0 && reassignTo) {
      db.run('UPDATE transactions SET category_id = ? WHERE category_id = ?', [reassignTo, id], function (updateErr) {
        if (updateErr) {
          console.error(updateErr);
          return res.status(500).json({ error: 'Failed to reassign transactions' });
        }
        proceed();
      });
    } else {
      proceed();
    }
  });
});

module.exports = router;
