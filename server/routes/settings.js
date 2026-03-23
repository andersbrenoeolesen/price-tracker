import { Router } from 'express';
import { run, all } from '../db/init.js';

const router = Router();

router.get('/', (req, res) => {
  const rows = all('SELECT * FROM settings');
  const settings = {};
  rows.forEach(row => {
    settings[row.key] = row.value;
  });
  res.json(settings);
});

router.put('/', (req, res) => {
  if (Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'No settings to update' });
  }

  for (const [key, value] of Object.entries(req.body)) {
    run(
      `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value]
    );
  }

  const rows = all('SELECT * FROM settings');
  const settings = {};
  rows.forEach(row => {
    settings[row.key] = row.value;
  });
  res.json(settings);
});

export default router;
