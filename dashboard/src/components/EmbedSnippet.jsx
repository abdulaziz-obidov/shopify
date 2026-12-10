import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { API_BASE_URL } from '../api.js';

export default function EmbedSnippet() {
  const [apiUrl, setApiUrl] = useState(API_BASE_URL);
  const [copied, setCopied] = useState(false);

  const normalizedUrl = (apiUrl || 'http://localhost:4000')
    .trim()
    .replace(/\/+$/, '');
  const snippet = `<script src="${normalizedUrl}/widget.js" data-api-url="${normalizedUrl}" defer="defer"></script>`;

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
            Backend Public URL (use your HTTPS deployment or ngrok/Cloudflare tunnel URL for live stores)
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
