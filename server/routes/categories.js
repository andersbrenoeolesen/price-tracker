import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { run, get, all } from '../db/init.js';

const router = Router();

// Get all categories with their criteria
router.get('/', (req, res) => {
  const categories = all('SELECT * FROM categories ORDER BY name');
  const result = categories.map(cat => {
    const criteria = all('SELECT * FROM category_criteria WHERE category_id = ? ORDER BY display_order', [cat.id]);
    return { ...cat, criteria };
  });
  res.json(result);
});

// Get single category
router.get('/:id', (req, res) => {
  const category = get('SELECT * FROM categories WHERE id = ?', [req.params.id]);
  if (!category) {
    return res.status(404).json({ error: 'Category not found' });
  }
  const criteria = all('SELECT * FROM category_criteria WHERE category_id = ? ORDER BY display_order', [category.id]);
  res.json({ ...category, criteria });
});

// Create category with criteria
router.post('/', (req, res) => {
  const { name, criteria } = req.body;
  
  if (!name) {
    return res.status(400).json({ error: 'Name is required' });
  }

  const existing = get('SELECT id FROM categories WHERE name = ?', [name]);
  if (existing) {
    return res.status(400).json({ error: 'Category already exists' });
  }

  const id = uuidv4();
  run('INSERT INTO categories (id, name) VALUES (?, ?)', [id, name]);

  if (criteria && Array.isArray(criteria)) {
    criteria.forEach((c, index) => {
      const criteriaId = uuidv4();
      run(
        'INSERT INTO category_criteria (id, category_id, name, unit, display_order) VALUES (?, ?, ?, ?, ?)',
        [criteriaId, id, c.name, c.unit || null, index]
      );
    });
  }

  const category = get('SELECT * FROM categories WHERE id = ?', [id]);
  const categoryCriteria = all('SELECT * FROM category_criteria WHERE category_id = ? ORDER BY display_order', [id]);
  res.status(201).json({ ...category, criteria: categoryCriteria });
});

// Update category
router.put('/:id', (req, res) => {
  const { name, criteria } = req.body;
  const category = get('SELECT * FROM categories WHERE id = ?', [req.params.id]);
  
  if (!category) {
    return res.status(404).json({ error: 'Category not found' });
  }

  if (name) {
    run('UPDATE categories SET name = ? WHERE id = ?', [name, req.params.id]);
  }

  if (criteria && Array.isArray(criteria)) {
    // Delete existing criteria
    run('DELETE FROM category_criteria WHERE category_id = ?', [req.params.id]);
    
    // Insert new criteria
    criteria.forEach((c, index) => {
      const criteriaId = c.id || uuidv4();
      run(
        'INSERT INTO category_criteria (id, category_id, name, unit, display_order) VALUES (?, ?, ?, ?, ?)',
        [criteriaId, req.params.id, c.name, c.unit || null, index]
      );
    });
  }

  const updated = get('SELECT * FROM categories WHERE id = ?', [req.params.id]);
  const updatedCriteria = all('SELECT * FROM category_criteria WHERE category_id = ? ORDER BY display_order', [req.params.id]);
  res.json({ ...updated, criteria: updatedCriteria });
});

// Delete category
router.delete('/:id', (req, res) => {
  run('DELETE FROM product_criteria WHERE product_id IN (SELECT id FROM products WHERE category_id = ?)', [req.params.id]);
  run('UPDATE products SET category_id = NULL WHERE category_id = ?', [req.params.id]);
  run('DELETE FROM category_criteria WHERE category_id = ?', [req.params.id]);
  run('DELETE FROM categories WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// Get site sources
router.get('/sites/list', (req, res) => {
  const sites = all('SELECT * FROM site_sources ORDER BY name');
  res.json(sites);
});

export default router;
