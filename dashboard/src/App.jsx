import React, { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  MessageSquare,
  Package,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { getAnalytics, getProducts, syncProducts } from './api.js';
import ConversationsLog from './components/ConversationsLog.jsx';
import DemoShowcase from './components/DemoShowcase.jsx';
import EmbedSnippet from './components/EmbedSnippet.jsx';
import KpiCards from './components/KpiCards.jsx';
import ProductsTable from './components/ProductsTable.jsx';
import WidgetSimulator from './components/WidgetSimulator.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [analytics, setAnalytics] = useState({
    totalProducts: 0,
    totalSessions: 0,
    totalMessages: 0,
    recentMessages: [],
  });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [productsRes, analyticsRes] = await Promise.all([
        getProducts(),
        getAnalytics(),
      ]);
      setProducts(productsRes.products || []);
      setAnalytics(analyticsRes);
    } catch (error) {
      setBanner({
        type: 'error',
        text: `Failed to connect to backend: ${error.message}`,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSync() {
    setSyncing(true);
    setBanner(null);
    try {
      const result = await syncProducts();
      setProducts(result.products || []);
      const analyticsRes = await getAnalytics();
      setAnalytics(analyticsRes);
      setBanner({
        type: 'success',
        text: `Synced ${result.syncedCount} product(s) from Shopify into PostgreSQL.`,
      });
    } catch (error) {
      setBanner({
        type: 'error',
        text: `Shopify sync failed: ${error.message}`,
      });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">
            <Sparkles size={22} />
          </div>
          <div>
            <h1>Aura AI Shopping Assistant</h1>
            <p>Shopify 2026 Catalog Sync, Google Gemini Concierge &amp; Storefront Widget</p>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            onClick={loadData}
            disabled={loading || syncing}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSync}
            disabled={syncing}
          >
            <RefreshCw size={16} className={syncing ? 'spin' : ''} />
            {syncing ? 'Syncing Products...' : 'Sync Shopify Products'}
          </button>
        </div>
      </header>

      {banner && (
        <div className={`status-banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button
            type="button"
            className="btn"
            style={{ height: 28, padding: '0 10px', fontSize: '12px' }}
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <DemoShowcase />

      <KpiCards analytics={analytics} />

      <div className="workspace-grid">
        <div className="panel-main">
          <div className="tabs-bar">
            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'products'}
                className={`tab-btn ${activeTab === 'products' ? 'active' : ''}`}
                onClick={() => setActiveTab('products')}
              >
                <Package size={15} />
                Products ({products.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'conversations'}
                className={`tab-btn ${activeTab === 'conversations' ? 'active' : ''}`}
                onClick={() => setActiveTab('conversations')}
              >
                <MessageSquare size={15} />
                Conversations ({analytics.totalMessages ?? 0})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'embed'}
                className={`tab-btn ${activeTab === 'embed' ? 'active' : ''}`}
                onClick={() => setActiveTab('embed')}
              >
                <Code2 size={15} />
                Embed Widget
              </button>
            </div>
          </div>

          {activeTab === 'products' && (
            <ProductsTable products={products} loading={loading} />
          )}
          {activeTab === 'conversations' && (
            <ConversationsLog
              messages={analytics.recentMessages || []}
              loading={loading}
            />
          )}
          {activeTab === 'embed' && <EmbedSnippet />}
        </div>

        <WidgetSimulator onAfterMessage={loadData} />
      </div>
    </div>
  );
}
