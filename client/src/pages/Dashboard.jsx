import { useState, useEffect } from 'react';
import { RefreshCw, Trash2, ExternalLink, TrendingDown, TrendingUp, Minus, Pencil, Check, X } from 'lucide-react';

const API = '/api/products';

function formatDate(dateStr) {
  if (!dateStr) return 'Never';
  const date = new Date(dateStr);
  return date.toLocaleString('da-DK');
}

function PriceStatus({ current, target, currency }) {
  if (!current || !target) return <Minus className="text-gray-400" size={20} />;
  if (current <= target) return <TrendingDown className="text-green-500" size={20} />;
  return <TrendingUp className="text-red-500" size={20} />;
}

function ProductCard({ product, onRefresh, onDelete, onUpdateTarget }) {
  const [refreshing, setRefreshing] = useState(false);
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetValue, setTargetValue] = useState(product.target_price || '');

  const handleRefresh = async () => {
    setRefreshing(true);
    await onRefresh(product.id);
    setRefreshing(false);
  };

  const handleSaveTarget = async () => {
    const value = parseFloat(targetValue);
    if (isNaN(value) || value <= 0) return;
    await onUpdateTarget(product.id, value);
    setEditingTarget(false);
  };

  const handleCancelEdit = () => {
    setTargetValue(product.target_price || '');
    setEditingTarget(false);
  };

  const priceDiff = product.target_price && product.current_price
    ? product.target_price - product.current_price
    : null;

  return (
    <div className="bg-white rounded-lg shadow-sm border p-6">
      <div className="flex justify-between items-start mb-4">
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold text-gray-800 truncate pr-4">
            {product.title || 'Loading...'}
          </h3>
          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-blue-500 hover:text-blue-700 flex items-center gap-1 mt-1"
          >
            View Product <ExternalLink size={14} />
          </a>
        </div>
        <PriceStatus
          current={product.current_price}
          target={product.target_price}
          currency={product.currency}
        />
      </div>

      <div className="grid grid-cols-3 gap-4 mb-4">
        <div>
          <p className="text-sm text-gray-500">Current</p>
          <p className="text-xl font-bold text-gray-800">
            {product.current_price ? `${product.current_price} ${product.currency}` : '-'}
          </p>
        </div>
        <div>
          <p className="text-sm text-gray-500">Target</p>
          {editingTarget ? (
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                className="w-20 text-xl font-bold text-blue-600 border rounded px-1"
                autoFocus
              />
              <button onClick={handleSaveTarget} className="text-green-500 hover:text-green-700">
                <Check size={18} />
              </button>
              <button onClick={handleCancelEdit} className="text-red-500 hover:text-red-700">
                <X size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <p className="text-xl font-bold text-blue-600">
                {product.target_price ? `${product.target_price} ${product.currency}` : '-'}
              </p>
              <button onClick={() => setEditingTarget(true)} className="text-gray-400 hover:text-gray-600">
                <Pencil size={16} />
              </button>
            </div>
          )}
        </div>
        <div>
          <p className="text-sm text-gray-500">Difference</p>
          <p className={`text-xl font-bold ${priceDiff !== null && priceDiff >= 0 ? 'text-green-500' : 'text-gray-800'}`}>
            {priceDiff !== null ? `${priceDiff >= 0 ? '' : '+'}${priceDiff} ${product.currency}` : '-'}
          </p>
        </div>
      </div>

      <div className="flex justify-between items-center text-sm text-gray-500 mb-4">
        <span>Last checked: {formatDate(product.last_checked)}</span>
        {product.category && (
          <span className="bg-gray-100 px-2 py-1 rounded">{product.category}</span>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex-1 flex items-center justify-center gap-2 bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 disabled:opacity-50"
        >
          <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
          {refreshing ? 'Checking...' : 'Check Price'}
        </button>
        <button
          onClick={() => onDelete(product.id)}
          className="px-4 py-2 text-red-500 hover:bg-red-50 rounded-lg"
        >
          <Trash2 size={18} />
        </button>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchProducts = async () => {
    try {
      const res = await fetch(API);
      const data = await res.json();
      setProducts(data);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleRefresh = async (id) => {
    try {
      const res = await fetch(`${API}/${id}/check`, { method: 'POST' });
      const updated = await res.json();
      setProducts(products.map(p => p.id === id ? updated : p));
    } catch (error) {
      console.error('Failed to check price:', error);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
      await fetch(`${API}/${id}`, { method: 'DELETE' });
      setProducts(products.filter(p => p.id !== id));
    } catch (error) {
      console.error('Failed to delete product:', error);
    }
  };

  const handleUpdateTarget = async (id, targetPrice) => {
    try {
      const res = await fetch(`${API}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_price: targetPrice }),
      });
      const updated = await res.json();
      setProducts(products.map(p => p.id === id ? updated : p));
    } catch (error) {
      console.error('Failed to update target price:', error);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-800 mb-6">Tracked Products</h2>
      
      {products.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg border">
          <p className="text-gray-500 mb-4">No products tracked yet</p>
          <a href="/add" className="text-blue-500 hover:text-blue-700">
            Add your first product →
          </a>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {products.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onRefresh={handleRefresh}
              onDelete={handleDelete}
              onUpdateTarget={handleUpdateTarget}
            />
          ))}
        </div>
      )}
    </div>
  );
}
