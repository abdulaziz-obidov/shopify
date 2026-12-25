import React, { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  Lock,
  LogOut,
  MessageSquare,
  Package,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  getAnalytics,
  getAuthStatus,
  getProducts,
  getStoredAdminKey,
  setStoredAdminKey,
  syncProducts,
} from './api.js';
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
  const [authProtected, setAuthProtected] = useState(false);
  const [keyConfigured, setKeyConfigured] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState(() => getStoredAdminKey());
  const [authError, setAuthError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const authStatus = await getAuthStatus().catch(() => ({ protected: false }));
      setAuthProtected(Boolean(authStatus.protected));
      setKeyConfigured(authStatus.configured !== false);

      const [productsRes, analyticsRes] = await Promise.all([
        getProducts(),
        getAnalytics(),
      ]);
      setProducts(productsRes.products || []);
      setAnalytics(analyticsRes);
      setNeedsAuth(false);
      setAuthError('');
    } catch (error) {
      if (error.status === 401) {
        setNeedsAuth(true);
        setAuthProtected(true);
        setAuthError(
          getStoredAdminKey() ? 'Invalid admin API key. Please try again.' : ''
        );
      } else {
        setBanner({
          type: 'error',
          text: `Failed to connect to backend: ${error.message}`,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleAdminSignIn(e) {
    e.preventDefault();
    const key = adminKeyInput.trim();
    if (!key) return;
    setStoredAdminKey(key);
    setAuthError('');
    await loadData();
  }

  function handleSignOut() {
    setStoredAdminKey('');
    setAdminKeyInput('');
    setProducts([]);
    setAnalytics({
      totalProducts: 0,
      totalSessions: 0,
      totalMessages: 0,
      recentMessages: [],
    });
    setNeedsAuth(true);
  }

  async function handleSync() {
    setSyncing(true);
    setBanner(null);
    try {
      const result = await syncProducts();
      setProducts(result.products || []);
      const analyticsRes = await getAnalytics();
      setAnalytics(analyticsRes);
      const removedNote =
        result.deletedCount > 0
          ? ` Removed ${result.deletedCount} item(s) no longer on sale.`
          : '';
      const skippedNote =
        result.skippedCount > 0
          ? ` Skipped ${result.skippedCount} draft, archived or unpublished item(s).`
          : '';
      setBanner({
        type: 'success',
        text: `Synced ${result.syncedCount} product(s) from Shopify into PostgreSQL.${removedNote}${skippedNote}`,
      });
    } catch (error) {
      if (error.status === 401) {
        setNeedsAuth(true);
      } else {
        setBanner({
          type: 'error',
          text: `Shopify sync failed: ${error.message}`,
        });
      }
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
          {authProtected && !needsAuth && (
            <button type="button" className="btn" onClick={handleSignOut}>
              <LogOut size={15} />
              Sign Out
            </button>
          )}
          {!needsAuth && (
            <>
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
            </>
          )}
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

      {needsAuth ? (
        <div className="workspace-grid">
          <div className="panel-main">
            <div className="card section-card" style={{ width: '100%' }}>
              <div className="brand-group" style={{ marginBottom: 14 }}>
                <div className="kpi-icon">
                  <Lock size={19} />
                </div>
                <div>
                  <h2 className="section-title">Merchant Admin Sign-In</h2>
                  <p className="section-sub">
                    Enter your server&apos;s <code>ADMIN_API_KEY</code> to unlock catalog sync and analytics.
                    The live AI Widget Simulator on the right remains open for testing.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleAdminSignIn}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <input
                  type="password"
                  className="search-input"
                  style={{ width: '100%', height: 40 }}
                  value={adminKeyInput}
                  onChange={(e) => setAdminKeyInput(e.target.value)}
                  placeholder="Enter ADMIN_API_KEY..."
                  autoFocus
                />
                {!keyConfigured && (
                  <div style={{ fontSize: 12.5, color: 'var(--red)' }}>
                    ADMIN_API_KEY is not set on the server. Add it to the server&apos;s environment
                    variables and restart to unlock the dashboard.
                  </div>
                )}
                {keyConfigured && authError && (
                  <div style={{ fontSize: 12.5, color: 'var(--red)' }}>{authError}</div>
                )}
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!adminKeyInput.trim() || loading}
                >
                  Unlock Dashboard
                </button>
              </form>
            </div>
          </div>

          <WidgetSimulator />
        </div>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
