import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { API_BASE_URL } from '../api.js';

const DEFAULT_BRAND_NAME = 'Aura AI Concierge';
const DEFAULT_ACCENT = '#e2c07d';

export default function EmbedSnippet() {
  const [apiUrl, setApiUrl] = useState(API_BASE_URL);
  const [brandName, setBrandName] = useState(DEFAULT_BRAND_NAME);
  const [accentColor, setAccentColor] = useState(DEFAULT_ACCENT);
  const [currency, setCurrency] = useState('');
  const [copied, setCopied] = useState(false);

  const normalizedUrl = (apiUrl || 'http://localhost:4000')
    .trim()
    .replace(/\/+$/, '');
  const cleanBrand = brandName.trim();
  const cleanAccent = accentColor.trim();
  const cleanCurrency = currency.trim().toUpperCase();

  const attrs = [
    `src="${normalizedUrl}/widget.js"`,
    `data-api-url="${normalizedUrl}"`,
  ];
  if (cleanBrand && cleanBrand !== DEFAULT_BRAND_NAME) {
    attrs.push(`data-brand-name="${cleanBrand.replace(/"/g, '&quot;')}"`);
  }
  if (
    /^#[0-9a-fA-F]{3,8}$/.test(cleanAccent) &&
    cleanAccent.toLowerCase() !== DEFAULT_ACCENT
  ) {
    attrs.push(`data-accent-color="${cleanAccent}"`);
  }
  if (/^[A-Z]{3}$/.test(cleanCurrency)) {
    attrs.push(`data-currency="${cleanCurrency}"`);
  }
  attrs.push('defer="defer"');

  const snippet = `<script ${attrs.join(' ')}></script>`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="card section-card">
      <div className="section-header">
        <div>
          <h2 className="section-title">Shopify Storefront Embed</h2>
          <p className="section-sub">
            Paste this 1-line script right before <code>&lt;/body&gt;</code> in your Shopify theme&apos;s{' '}
            <code>layout/theme.liquid</code>.
          </p>
        </div>
      </div>

      <div className="embed-box">
        <div>
          <label
            htmlFor="aura-api-url"
            style={{
              display: 'block',
              fontSize: '12px',
              color: 'var(--text-muted)',
              marginBottom: '6px',
            }}
          >
            Backend Public URL (use your HTTPS deployment URL for live stores)
          </label>
          <input
            id="aura-api-url"
            type="url"
            className="search-input"
            style={{ width: '100%' }}
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="https://your-api-domain.com"
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) 170px 130px',
            gap: '12px',
          }}
        >
          <div>
            <label
              htmlFor="aura-brand-name"
              style={{
                display: 'block',
                fontSize: '12px',
                color: 'var(--text-muted)',
                marginBottom: '6px',
              }}
            >
              Widget Brand Name
            </label>
            <input
              id="aura-brand-name"
              type="text"
              className="search-input"
              style={{ width: '100%' }}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Aura AI Concierge"
            />
          </div>

          <div>
            <label
              htmlFor="aura-accent-color"
              style={{
                display: 'block',
                fontSize: '12px',
                color: 'var(--text-muted)',
                marginBottom: '6px',
              }}
            >
              Accent Color
            </label>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                type="color"
                aria-label="Pick accent color"
                value={
                  /^#[0-9a-fA-F]{6}$/.test(cleanAccent)
                    ? cleanAccent
                    : DEFAULT_ACCENT
                }
                onChange={(e) => setAccentColor(e.target.value)}
                style={{
                  width: 38,
                  height: 36,
                  padding: 2,
                  borderRadius: 8,
                  border: '1px solid var(--border-strong)',
                  background: 'transparent',
                  cursor: 'pointer',
                }}
              />
              <input
                id="aura-accent-color"
                type="text"
                className="search-input mono"
                style={{ width: '100%' }}
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                placeholder="#e2c07d"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="aura-currency"
              style={{
                display: 'block',
                fontSize: '12px',
                color: 'var(--text-muted)',
                marginBottom: '6px',
              }}
            >
              Currency
            </label>
            <input
              id="aura-currency"
              type="text"
              maxLength={3}
              className="search-input mono"
              style={{ width: '100%', textTransform: 'uppercase' }}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              placeholder="Auto (USD)"
            />
          </div>
        </div>

        <div className="code-row">
          <div className="code-snippet">{snippet}</div>
          <button type="button" className="btn btn-primary" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied \u2713' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
}
