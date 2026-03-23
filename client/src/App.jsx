import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import AddProduct from './pages/AddProduct';
import Categories from './pages/Categories';
import Comparison from './pages/Comparison';
import Settings from './pages/Settings';
import { Package, Plus, Settings as SettingsIcon, FolderTree, BarChart2 } from 'lucide-react';

function NavLink({ to, icon: Icon, children }) {
  const location = useLocation();
  const isActive = location.pathname === to;
  
  return (
    <Link
      to={to}
      className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
        isActive
          ? 'bg-blue-500 text-white'
          : 'text-gray-600 hover:bg-gray-100'
      }`}
    >
      <Icon size={20} />
      {children}
    </Link>
  );
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen">
        <nav className="bg-white shadow-sm border-b">
          <div className="max-w-6xl mx-auto px-4 py-4">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold text-gray-800">Price Tracker</h1>
              <div className="flex gap-2">
                <NavLink to="/" icon={Package}>Dashboard</NavLink>
                <NavLink to="/add" icon={Plus}>Add Product</NavLink>
                <NavLink to="/categories" icon={FolderTree}>Categories</NavLink>
                <NavLink to="/compare" icon={BarChart2}>Compare</NavLink>
                <NavLink to="/settings" icon={SettingsIcon}>Settings</NavLink>
              </div>
            </div>
          </div>
        </nav>
        
        <main className="max-w-6xl mx-auto px-4 py-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/add" element={<AddProduct />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/compare" element={<Comparison />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
