import React, { useMemo, useState } from 'react';
import { Package } from 'lucide-react';

function formatPrice(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Number(value) || 0);
}

export default function ProductsTable({ products, loading }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title?.toLowerCase().includes(q) ||
        p.handle?.toLowerCase().includes(q) ||
        String(p.numeric_variant_id || '').includes(q)
    );
  }, [products, query]);

  return (
    <div className="card section-card">
      <div className="section-header">
        <div>
          <h2 className="section-title">Synced Shopify Catalog</h2>
          <p className="section-sub">
            Products cached in PostgreSQL with numeric variant IDs for instant Ajax cart additions.
          </p>
        </div>
        <input
          type="search"
          className="search-input"
          placeholder="Search products..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="empty-state">Loading synced products...</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          {products.length === 0
            ? 'No products synced yet. Click "Sync Shopify Products" above to import your catalog.'
            : 'No products match your search.'}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Price</th>
                <th>Variant ID</th>
                <th>Inventory</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((product) => {
                const stock = Number(product.inventory_quantity ?? 0);
                return (
                  <tr key={product.shopify_id}>
                    <td>
                      <div className="product-cell">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.title}
                            className="product-thumb"
                          />
                        ) : (
                          <div className="product-thumb-empty">
                            <Package size={16} />
                          </div>
                        )}
                        <div>
                          <div className="product-name">{product.title}</div>
                          <div className="product-handle">
                            /{product.handle}
                            {Array.isArray(product.variants) &&
                            product.variants.length > 1
                              ? ` · ${product.variants.length} variants`
                              : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{formatPrice(product.price)}</td>
                    <td className="mono">{product.numeric_variant_id || '—'}</td>
                    <td>
                      <span className={`pill ${stock > 0 ? 'in' : 'out'}`}>
                        {stock > 0 ? `${stock} in stock` : 'Out of stock'}
                      </span>
                    </td>
                    <td className="product-handle">
                      {product.updated_at
                        ? new Date(product.updated_at).toLocaleString()
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
