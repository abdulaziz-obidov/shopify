import React from 'react';
import { CheckCircle2, ExternalLink, PlayCircle, Sparkles } from 'lucide-react';

const LOOM_SHARE_URL =
  'https://www.loom.com/share/fa25dfe31f7a4b09ba6033dcfd8616ed';
const LOOM_EMBED_URL =
  'https://www.loom.com/embed/fa25dfe31f7a4b09ba6033dcfd8616ed';

const HIGHLIGHTS = [
  'Live Shopify 2026 Admin GraphQL catalog & inventory sync',
  '1-click native Shopify /cart/add.js checkout directly inside chat',
  'Zero theme CSS conflicts (Shadow DOM) — installs with 1 line of code',
];

export default function DemoShowcase() {
  return (
    <section className="card showcase-card" aria-label="Product demo showcase">
      <div className="showcase-grid">
        <div className="showcase-copy">
          <span className="showcase-badge">
            <Sparkles size={13} />
            LIVE SHOPIFY 2026 DEMO
          </span>
          <h2 className="showcase-title">
            24/7 AI Shopping Concierge for Shopify Stores
          </h2>
          <p className="showcase-desc">
            Turn store visitors into buyers. Aura AI answers natural product
            questions using your real-time Shopify inventory and adds
            recommended items straight to the customer&apos;s cart.
          </p>

          <ul className="showcase-list">
            {HIGHLIGHTS.map((item) => (
              <li key={item}>
                <CheckCircle2 size={16} className="showcase-check" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="showcase-actions">
            <a
              href={LOOM_SHARE_URL}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <PlayCircle size={16} />
              Watch 47s Demo on Loom
            </a>
            <a
              href="mailto:abdulazizobidov03@gmail.com?subject=Aura%20AI%20Shopify%20Assistant%20Setup"
              className="btn"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={15} />
              Get This For Your Store
            </a>
          </div>
        </div>

        <div className="showcase-video-wrap">
          <iframe
            src={LOOM_EMBED_URL}
            title="Aura AI — 24/7 Shopify AI Shopping Assistant Demo"
            frameBorder="0"
            allowFullScreen
            className="showcase-iframe"
          />
        </div>
      </div>
    </section>
  );
}
