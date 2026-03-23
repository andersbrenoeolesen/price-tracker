import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, Trash2, ExternalLink, Pencil, Check, X, ArrowUpDown, Loader2 } from 'lucide-react';

const API = '/api/products';
const CATEGORIES_API = '/api/categories';

function formatDate(dateStr) {
  if (!dateStr) return 'Never';
  const date = new Date(dateStr);
  return date.toLocaleString('da-DK');
}

function ProductRow({ product, criteria, onRefresh, onDelete, onUpdateCriteria }) {
  const [refreshing, setRefreshing] = useState(false);
  const [editingCriteria, setEditingCriteria] = useState(false);
  const [criteriaValues, setCriteriaValues] = useState({});

  useEffect(() => {
    const values = {};
    if (product.criteria) {
      product.criteria.forEach(pc => {
        values[pc.criteria_id] = pc.value;
      });
    }
    setCriteriaValues(values);
  }, [product]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await onRefresh(product.id);
    setRefreshing(false);
  };

  const handleSaveCriteria = async () => {
    const criteriaArray = Object.entries(criteriaValues).map(([id, value]) => ({
      criteria_id: id,
      value: parseFloat(value) || 0,
      auto_extracted: false,
    }));
    await onUpdateCriteria(product.id, criteriaArray);
    setEditingCriteria(false);
  };

  return (
    <tr className="border-b hover:bg-gray-50">
      <td className="px-4 py-3">
        <div>
          <p className="font-medium text-gray-800 truncate max-w-xs" title={product.title}>
            {product.title || 'Loading...'}
          </p>
          <p className="text-sm text-gray-500">{product.source || 'Direct'}</p>
        </div>
      </td>
      <td className="px-4 py-3">
        <p className="font-bold text-gray-800">
          {product.current_price ? `${product.current_price} ${product.currency}` : '-'}
        </p>
      </td>
      {criteria.map(criterion => {
        const pc = product.criteria?.find(p => p.criteria_id === criterion.id);
        return (
          <td key={criterion.id} className="px-4 py-3">
            {editingCriteria ? (
              <input
                type="number"
                step="0.01"
                value={criteriaValues[criterion.id] || ''}
                onChange={(e) => setCriteriaValues({
                  ...criteriaValues,
                  [criterion.id]: e.target.value,
                })}
                className="w-20 border rounded px-2 py-1 text-sm"
                placeholder={criterion.unit}
              />
            ) : (
              <span className={pc?.auto_extracted ? 'text-green-600' : ''}>
                {pc ? `${pc.value}${criterion.unit ? ' ' + criterion.unit : ''}` : '-'}
              </span>
            )}
          </td>
        );
      })}
      <td className="px-4 py-3">
        <span className="text-sm text-gray-500">{formatDate(product.last_checked)}</span>
      </td>
      <td className="px-4 py-3">
        <div className="flex gap-1">
          {editingCriteria ? (
            <>
              <button
                onClick={handleSaveCriteria}
                className="p-1 text-green-500 hover:text-green-700"
                title="Save"
              >
                <Check size={16} />
              </button>
              <button
                onClick={() => setEditingCriteria(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
                title="Cancel"
              >
                <X size={16} />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setEditingCriteria(true)}
                className="p-1 text-gray-400 hover:text-gray-600"
                title="Edit criteria"
              >
                <Pencil size={16} />
              </button>
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="p-1 text-blue-500 hover:text-blue-700 disabled:opacity-50"
                title="Refresh price"
              >
                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
              </button>
              <a
                href={product.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1 text-gray-400 hover:text-gray-600"
                title="View product"
              >
                <ExternalLink size={16} />
              </a>
              <button
                onClick={() => onDelete(product.id)}
                className="p-1 text-red-400 hover:text-red-600"
                title="Delete"
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function Comparison() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || '');
  const [sortBy, setSortBy] = useState('price');
  const [sortOrder, setSortOrder] = useState('asc');

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [selectedCategory]);

  const fetchCategories = async () => {
    try {
      const res = await fetch(CATEGORIES_API);
      const data = await res.json();
      setCategories(data);
    } catch (error) {
      console.error('Failed to fetch categories:', error);
    }
  };

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const url = selectedCategory
        ? `${API}?category_id=${selectedCategory}`
        : API;
      const res = await fetch(url);
      const data = await res.json();
      
      const productsWithCriteria = await Promise.all(
        data.map(async (product) => {
          try {
            const criteriaRes = await fetch(`${API}/${product.id}/criteria`);
            const criteria = await criteriaRes.json();
            return { ...product, criteria };
          } catch {
            return { ...product, criteria: [] };
          }
        })
      );
      
      setProducts(productsWithCriteria);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshAll = async () => {
    if (!selectedCategory) return;
    
    // Get the search term from the first product in this category
    const searchTerm = products[0]?.search_name;
    if (!searchTerm) {
      alert('No search term found for this category');
      return;
    }

    setRefreshing(true);
    try {
      const res = await fetch(`${API}/refresh-comparison`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category_id: selectedCategory,
          search_term: searchTerm,
        }),
      });
      
      if (res.ok) {
        await fetchProducts();
      }
    } catch (error) {
      console.error('Failed to refresh comparison:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleRefresh = async (id) => {
    try {
      const res = await fetch(`${API}/${id}/check`, { method: 'POST' });
      const updated = await res.json();
      setProducts(products.map(p => p.id === id ? { ...p, ...updated } : p));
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

  const handleUpdateCriteria = async (productId, criteriaArray) => {
    try {
      const res = await fetch(`${API}/${productId}/criteria`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ criteria: criteriaArray }),
      });
      const updatedCriteria = await res.json();
      setProducts(products.map(p =>
        p.id === productId ? { ...p, criteria: updatedCriteria } : p
      ));
    } catch (error) {
      console.error('Failed to update criteria:', error);
    }
  };

  const handleCategoryChange = (categoryId) => {
    setSelectedCategory(categoryId);
    if (categoryId) {
      setSearchParams({ category: categoryId });
    } else {
      setSearchParams({});
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const selectedCategoryData = categories.find(c => c.id === selectedCategory);
  const criteria = selectedCategoryData?.criteria || [];

  const sortedProducts = [...products].sort((a, b) => {
    let aVal, bVal;
    
    if (sortBy === 'price') {
      aVal = a.current_price || 0;
      bVal = b.current_price || 0;
    } else if (sortBy === 'name') {
      aVal = a.title || '';
      bVal = b.title || '';
      return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    } else {
      const criterion = criteria.find(c => c.id === sortBy);
      if (criterion) {
        aVal = a.criteria?.find(pc => pc.criteria_id === criterion.id)?.value || 0;
        bVal = b.criteria?.find(pc => pc.criteria_id === criterion.id)?.value || 0;
      } else {
        return 0;
      }
    }

    return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
  });

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Compare Products</h2>
        <div className="flex gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            <option value="">All Categories</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          {selectedCategory && (
            <button
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50 flex items-center gap-2"
            >
              {refreshing ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <RefreshCw size={18} />
              )}
              Refresh & Find Cheaper
            </button>
          )}
        </div>
      </div>

      {products.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg border">
          <p className="text-gray-500 mb-4">
            {selectedCategory
              ? 'No products in this category yet'
              : 'No products tracked yet'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">
                    <button
                      onClick={() => handleSort('name')}
                      className="flex items-center gap-1 hover:text-gray-800"
                    >
                      Product <ArrowUpDown size={14} />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">
                    <button
                      onClick={() => handleSort('price')}
                      className="flex items-center gap-1 hover:text-gray-800"
                    >
                      Price <ArrowUpDown size={14} />
                    </button>
                  </th>
                  {criteria.map(criterion => (
                    <th key={criterion.id} className="px-4 py-3 text-left text-sm font-medium text-gray-600">
                      <button
                        onClick={() => handleSort(criterion.id)}
                        className="flex items-center gap-1 hover:text-gray-800"
                      >
                        {criterion.name} {criterion.unit && `(${criterion.unit})`}
                        <ArrowUpDown size={14} />
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">
                    Last Checked
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedProducts.map(product => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    criteria={criteria}
                    onRefresh={handleRefresh}
                    onDelete={handleDelete}
                    onUpdateCriteria={handleUpdateCriteria}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedCategory && criteria.length > 0 && (
        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <h3 className="font-medium text-blue-800 mb-2">
            Comparing by: {criteria.map(c => c.name).join(', ')}
          </h3>
          <p className="text-sm text-blue-600">
            Click "Refresh & Find Cheaper" to search for new products and keep only the cheapest 3.
          </p>
        </div>
      )}
    </div>
  );
}
