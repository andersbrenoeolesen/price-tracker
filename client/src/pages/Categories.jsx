import { useState, useEffect } from 'react';
import { Plus, Trash2, Pencil, Check, X } from 'lucide-react';

const API = '/api/categories';

function CriteriaEditor({ criteria, onChange, onRemove }) {
  return (
    <div className="flex items-center gap-2 mt-2">
      <input
        type="text"
        value={criteria.name}
        onChange={(e) => onChange({ ...criteria, name: e.target.value })}
        placeholder="Criteria name (e.g., Weight, Protein per 100g)"
        className="flex-1 border rounded px-3 py-2"
      />
      <input
        type="text"
        value={criteria.unit || ''}
        onChange={(e) => onChange({ ...criteria, unit: e.target.value })}
        placeholder="Unit (g, kcal, etc.)"
        className="w-24 border rounded px-3 py-2"
      />
      <button onClick={onRemove} className="text-red-500 hover:text-red-700">
        <X size={20} />
      </button>
    </div>
  );
}

function CategoryCard({ category, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [criteria, setCriteria] = useState(category.criteria || []);

  const handleSave = async () => {
    await onUpdate(category.id, { name, criteria });
    setEditing(false);
  };

  const handleCancel = () => {
    setName(category.name);
    setCriteria(category.criteria || []);
    setEditing(false);
  };

  const addCriterion = () => {
    setCriteria([...criteria, { name: '', unit: '' }]);
  };

  const updateCriterion = (index, updated) => {
    const newCriteria = [...criteria];
    newCriteria[index] = updated;
    setCriteria(newCriteria);
  };

  const removeCriterion = (index) => {
    setCriteria(criteria.filter((_, i) => i !== index));
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border p-6">
      {editing ? (
        <div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="text-lg font-semibold text-gray-800 border rounded px-2 py-1 w-full mb-4"
          />
          
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Criteria for comparison
            </label>
            {criteria.map((c, index) => (
              <CriteriaEditor
                key={index}
                criteria={c}
                onChange={(updated) => updateCriterion(index, updated)}
                onRemove={() => removeCriterion(index)}
              />
            ))}
            <button
              onClick={addCriterion}
              className="mt-2 text-blue-500 hover:text-blue-700 flex items-center gap-1"
            >
              <Plus size={16} /> Add criteria
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleSave}
              className="flex-1 bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 flex items-center justify-center gap-2"
            >
              <Check size={18} /> Save
            </button>
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-lg flex items-center gap-2"
            >
              <X size={18} /> Cancel
            </button>
          </div>
        </div>
      ) : (
        <div>
          <div className="flex justify-between items-start mb-4">
            <h3 className="text-lg font-semibold text-gray-800">{category.name}</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setEditing(true)}
                className="text-gray-400 hover:text-gray-600"
              >
                <Pencil size={18} />
              </button>
              <button
                onClick={() => onDelete(category.id)}
                className="text-red-400 hover:text-red-600"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>

          {category.criteria && category.criteria.length > 0 ? (
            <div>
              <p className="text-sm text-gray-500 mb-2">Comparison criteria:</p>
              <div className="flex flex-wrap gap-2">
                {category.criteria.map((c) => (
                  <span
                    key={c.id}
                    className="bg-gray-100 px-2 py-1 rounded text-sm"
                  >
                    {c.name} {c.unit && `(${c.unit})`}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-400">No criteria defined</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCriteria, setNewCriteria] = useState([]);

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await fetch(API);
      const data = await res.json();
      setCategories(data);
    } catch (error) {
      console.error('Failed to fetch categories:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;

    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, criteria: newCriteria.filter(c => c.name) }),
      });
      const newCategory = await res.json();
      setCategories([...categories, newCategory]);
      setNewName('');
      setNewCriteria([]);
      setShowNew(false);
    } catch (error) {
      console.error('Failed to create category:', error);
    }
  };

  const handleUpdate = async (id, data) => {
    try {
      const res = await fetch(`${API}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const updated = await res.json();
      setCategories(categories.map(c => c.id === id ? updated : c));
    } catch (error) {
      console.error('Failed to update category:', error);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this category?')) return;

    try {
      await fetch(`${API}/${id}`, { method: 'DELETE' });
      setCategories(categories.filter(c => c.id !== id));
    } catch (error) {
      console.error('Failed to delete category:', error);
    }
  };

  const addCriterion = () => {
    setNewCriteria([...newCriteria, { name: '', unit: '' }]);
  };

  const updateCriterion = (index, updated) => {
    const newCriteriaCopy = [...newCriteria];
    newCriteriaCopy[index] = updated;
    setNewCriteria(newCriteriaCopy);
  };

  const removeCriterion = (index) => {
    setNewCriteria(newCriteria.filter((_, i) => i !== index));
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Product Categories</h2>
        <button
          onClick={() => setShowNew(true)}
          className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 flex items-center gap-2"
        >
          <Plus size={18} /> Add Category
        </button>
      </div>

      {showNew && (
        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">New Category</h3>
          
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Category name (e.g., Creatine, Protein Bars)"
            className="w-full border rounded px-3 py-2 mb-4"
          />

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Criteria for comparison
            </label>
            {newCriteria.map((c, index) => (
              <CriteriaEditor
                key={index}
                criteria={c}
                onChange={(updated) => updateCriterion(index, updated)}
                onRemove={() => removeCriterion(index)}
              />
            ))}
            <button
              onClick={addCriterion}
              className="mt-2 text-blue-500 hover:text-blue-700 flex items-center gap-1"
            >
              <Plus size={16} /> Add criteria
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleCreate}
              className="flex-1 bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600"
            >
              Create Category
            </button>
            <button
              onClick={() => {
                setShowNew(false);
                setNewName('');
                setNewCriteria([]);
              }}
              className="px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {categories.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg border">
          <p className="text-gray-500 mb-4">No categories yet</p>
          <p className="text-sm text-gray-400">
            Create categories like "Creatine" or "Protein Bars" to organize and compare products
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {categories.map(category => (
            <CategoryCard
              key={category.id}
              category={category}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
