import express from 'express';
import cors from 'cors';
import { initDb } from './db/init.js';
import productsRouter from './routes/products.js';
import settingsRouter from './routes/settings.js';
import categoriesRouter from './routes/categories.js';
import 'dotenv/config';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

await initDb();

app.use('/api/products', productsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/categories', categoriesRouter);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
