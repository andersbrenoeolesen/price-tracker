import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Loader2, Search, ExternalLink, Check } from 'lucide-react';

const API = '/api/products';
const CATEGORIES_API = '/api/categories';

export default function AddProduct() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await fetch(CATEGORIES_API);
      const data = await res.json();
      setCategories(data);
    } catch (error) {
      console.error('Failed to fetch categories:', error);
    }
  };

  const handleSearch = async () => {
    if (!searchTerm.trim()) {
      setError('Please enter a search term');
      return;
    }

    setSearching(true);
    setError('');
    setSearchResults([]);

    try {
      const res = await fetch(`${API}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          search_term: searchTerm.trim(),
          category_id: categoryId || null,
        }),
      });

      if (!res.ok) {
        throw new Error('Search failed');
      }

      const results = await res.json();
      
      // Sort by price and auto-select cheapest 3
      const sortedResults = [...results].sort((a, b) => (a.price || Infinity) - (b.price || Infinity));
      const cheapestThree = sortedResults.slice(0, 3);
      
      setSearchResults(sortedResults);
      setSelectedProducts(cheapestThree);
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const toggleProductSelection = (product) => {
    const isSelected = selectedProducts.some(p => p.url === product.url);
    if (isSelected) {
      setSelectedProducts(selectedProducts.filter(p => p.url !== product.url));
    } else {
      setSelectedProducts([...selectedProducts, product]);
    }
  };

  const handleAddSelected = async () => {
    if (selectedProducts.length === 0) {
      setError('Please select at least one product');
      return;
    }

    setLoading(true);
    setError('');

    try {
      for (const product of selectedProducts) {
        await fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: product.url,
            target_price: targetPrice ? parseFloat(targetPrice) : null,
            category_id: categoryId || null,
            search_name: searchTerm,
          }),
        });
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedCategory = categories.find(c => c.id === categoryId);

  return (
    <div className="max-w-4xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">Search & Compare Products</h2>

      <div className="bg-white rounded-lg shadow-sm border p-6">
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Category *
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            <option value="">Select category first</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          {selectedCategory && selectedCategory.criteria?.length > 0 && (
            <p className="text-sm text-gray-500 mt-1">
              Will compare: {selectedCategory.criteria.map(c => c.name).join(', ')}
            </p>
          )}
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Search Term *
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="e.g., creatine monohydrate, protein bar"
              className="flex-1 px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <button
              onClick={handleSearch}
              disabled={searching || !categoryId}
              className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 flex items-center gap-2"
            >
              {searching ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <Search size={20} />
              )}
              Search
            </button>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            We'll search across multiple Danish fitness sites and auto-select the cheapest 3
          </p>
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Target Price (optional)
          </label>
          <input
            type="number"
            step="0.01"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            placeholder="299.00"
            className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-600 rounded-lg">
            {error}
          </div>
        )}

        {/* Search Results */}
        {searchResults.length > 0 && (
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              Found {searchResults.length} products (cheapest 3 auto-selected)
            </h3>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {searchResults.map((product, index) => {
                const isSelected = selectedProducts.some(p => p.url === product.url);
                const isTopThree = index < 3;
                return (
                  <div
                    key={index}
                    onClick={() => toggleProductSelection(product)}
                    className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50'
                        : isTopThree
                        ? 'border-green-300 bg-green-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          {isSelected && <Check size={18} className="text-blue-500" />}
                          <h4 className="font-medium text-gray-800">{product.title}</h4>
                          {isTopThree && (
                            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">
                              Top 3
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-500 mt-1">{product.source}</p>
                        <a
                          href={product.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-sm text-blue-500 hover:text-blue-700 flex items-center gap-1 mt-1"
                        >
                          View <ExternalLink size={12} />
                        </a>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-gray-800">
                          {product.price ? `${product.price} ${product.currency}` : 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedProducts.length > 0 && (
              <button
                onClick={handleAddSelected}
                disabled={loading}
                className="w-full mt-4 flex items-center justify-center gap-2 bg-green-500 text-white py-3 rounded-lg hover:bg-green-600 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    Adding products...
                  </>
                ) : (
                  <>
                    <Package size={20} />
                    Add {selectedProducts.length} Selected Product{selectedProducts.length > 1 ? 's' : ''}
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
