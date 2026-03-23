import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { run, get, all } from '../db/init.js';
import { scrapePrice } from '../services/scraper.js';
import { checkAndNotify } from '../services/notifier.js';
import { searchAndScrape } from '../services/searcher.js';

const router = Router();

router.get('/', (req, res) => {
  const { category_id } = req.query;
  let query = 'SELECT * FROM products';
  const params = [];
  
  if (category_id) {
    query += ' WHERE category_id = ?';
    params.push(category_id);
  }
  
  query += ' ORDER BY created_at DESC';
  const products = all(query, params);
  res.json(products);
});

// Search for products across multiple sites
router.post('/search', async (req, res) => {
  const { search_term, category_id } = req.body;
  
  if (!search_term) {
    return res.status(400).json({ error: 'Search term is required' });
  }

  try {
    const results = await searchAndScrape(search_term, category_id);
    res.json(results);
  } catch (error) {
    console.error('Search failed:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Refresh comparison - re-search and keep cheapest 3
router.post('/refresh-comparison', async (req, res) => {
  const { category_id, search_term } = req.body;
  
  if (!category_id || !search_term) {
    return res.status(400).json({ error: 'Category ID and search term are required' });
  }

  try {
    // Get current products in this category
    const currentProducts = all('SELECT * FROM products WHERE category_id = ? AND search_name = ?', [category_id, search_term]);
    
    // Search for new results
    const newResults = await searchAndScrape(search_term, category_id);
    
    // Combine and sort by price
    const allProducts = [
      ...currentProducts.map(p => ({ ...p, existing: true })),
      ...newResults.map(r => ({ ...r, existing: false })),
    ];
    
    // Remove duplicates by URL
    const uniqueProducts = [];
    const seenUrls = new Set();
    for (const p of allProducts) {
      if (!seenUrls.has(p.url)) {
        seenUrls.add(p.url);
        uniqueProducts.push(p);
      }
    }
    
    // Sort by price, cheapest first
    uniqueProducts.sort((a, b) => (a.price || a.current_price || Infinity) - (b.price || b.current_price || Infinity));
    
    // Keep cheapest 3
    const cheapestThree = uniqueProducts.slice(0, 3);
    
    // Delete products not in cheapest 3
    for (const p of currentProducts) {
      if (!cheapestThree.some(c => c.url === p.url)) {
        run('DELETE FROM price_history WHERE product_id = ?', [p.id]);
        run('DELETE FROM product_criteria WHERE product_id = ?', [p.id]);
        run('DELETE FROM products WHERE id = ?', [p.id]);
      }
    }
    
    // Add new products from cheapest 3
    for (const p of cheapestThree) {
      if (!p.existing) {
        const id = uuidv4();
        const now = new Date().toISOString();
        run(
          `INSERT INTO products (id, url, title, current_price, currency, category_id, search_name, last_checked, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, p.url, p.title, p.price, p.currency || 'DKK', category_id, search_term, now, now]
        );
        if (p.price) {
          run(`INSERT INTO price_history (product_id, price, checked_at) VALUES (?, ?, ?)`, [id, p.price, now]);
        }
      } else {
        // Update existing product price
        const now = new Date().toISOString();
        run(`UPDATE products SET current_price = ?, last_checked = ? WHERE id = ?`, [p.price || p.current_price, now, p.id]);
        if (p.price) {
          run(`INSERT INTO price_history (product_id, price, checked_at) VALUES (?, ?, ?)`, [p.id, p.price, now]);
        }
      }
    }
    
    // Return updated products
    const updatedProducts = all('SELECT * FROM products WHERE category_id = ? AND search_name = ? ORDER BY current_price ASC', [category_id, search_term]);
    res.json(updatedProducts);
  } catch (error) {
    console.error('Refresh comparison failed:', error);
    res.status(500).json({ error: 'Refresh failed' });
  }
});

router.post('/', async (req, res) => {
  const { url, target_price, category, category_id, search_name } = req.body;
  
  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    const { title, price, currency } = await scrapePrice(url);
    const id = uuidv4();
    const now = new Date().toISOString();
    
    run(
      `INSERT INTO products (id, url, title, current_price, target_price, currency, category, category_id, search_name, last_checked, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, url, title, price, target_price || null, currency || 'DKK', category || null, category_id || null, search_name || title, now, now]
    );

    if (price) {
      run(`INSERT INTO price_history (product_id, price, checked_at) VALUES (?, ?, ?)`, [id, price, now]);
    }

    const product = get('SELECT * FROM products WHERE id = ?', [id]);
    res.status(201).json(product);
  } catch (error) {
    console.error('Failed to add product:', error);
    res.status(500).json({ error: 'Failed to fetch product info' });
  }
});

router.delete('/:id', (req, res) => {
  run('DELETE FROM price_history WHERE product_id = ?', [req.params.id]);
  run('DELETE FROM products WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

router.put('/:id', (req, res) => {
  const { target_price, category, category_id, title } = req.body;
  const updates = [];
  const values = [];

  if (target_price !== undefined) {
    updates.push('target_price = ?');
    values.push(target_price);
  }
  if (category !== undefined) {
    updates.push('category = ?');
    values.push(category);
  }
  if (category_id !== undefined) {
    updates.push('category_id = ?');
    values.push(category_id);
  }
  if (title !== undefined) {
    updates.push('title = ?');
    values.push(title);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'No fields to update' });
  }

  values.push(req.params.id);
  run(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`, values);
  
  const product = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  res.json(product);
});

router.post('/:id/check', async (req, res) => {
  const product = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }

  try {
    const { price } = await scrapePrice(product.url);
    
    if (price) {
      const now = new Date().toISOString();
      run(`UPDATE products SET current_price = ?, last_checked = ? WHERE id = ?`, [price, now, req.params.id]);
      run(`INSERT INTO price_history (product_id, price, checked_at) VALUES (?, ?, ?)`, [req.params.id, price, now]);

      await checkAndNotify(product, price);
    }

    const updated = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (error) {
    console.error('Price check failed:', error);
    res.status(500).json({ error: 'Failed to check price' });
  }
});

router.get('/:id/history', (req, res) => {
  const history = all(
    `SELECT * FROM price_history WHERE product_id = ? ORDER BY checked_at DESC LIMIT 100`,
    [req.params.id]
  );
  res.json(history);
});

// Get product criteria
router.get('/:id/criteria', (req, res) => {
  const criteria = all(
    `SELECT pc.*, cc.name as criteria_name, cc.unit 
     FROM product_criteria pc 
     JOIN category_criteria cc ON pc.criteria_id = cc.id 
     WHERE pc.product_id = ? 
     ORDER BY cc.display_order`,
    [req.params.id]
  );
  res.json(criteria);
});

// Set product criteria
router.put('/:id/criteria', (req, res) => {
  const { criteria } = req.body;
  
  if (!criteria || !Array.isArray(criteria)) {
    return res.status(400).json({ error: 'Criteria array is required' });
  }

  // Delete existing criteria for this product
  run('DELETE FROM product_criteria WHERE product_id = ?', [req.params.id]);

  // Insert new criteria
  for (const c of criteria) {
    run(
      'INSERT INTO product_criteria (id, product_id, criteria_id, value, auto_extracted) VALUES (?, ?, ?, ?, ?)',
      [uuidv4(), req.params.id, c.criteria_id, c.value, c.auto_extracted ? 1 : 0]
    );
  }

  const updatedCriteria = all(
    `SELECT pc.*, cc.name as criteria_name, cc.unit 
     FROM product_criteria pc 
     JOIN category_criteria cc ON pc.criteria_id = cc.id 
     WHERE pc.product_id = ? 
     ORDER BY cc.display_order`,
    [req.params.id]
  );
  res.json(updatedCriteria);
});

export default router;
