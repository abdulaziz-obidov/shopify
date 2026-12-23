import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, Send, Sparkles } from 'lucide-react';
import { sendChatMessage } from '../api.js';

const STARTER_CHIPS = [
  'Show top products',
  "What's in stock?",
  'Help me choose a gift',
];

function createSessionId() {
  return `sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatPrice(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Number(value) || 0);
}

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi! I'm Aura AI. Test your Shopify shopping assistant right here using your synced catalog.",
  products: [],
};

export default function WidgetSimulator({ onAfterMessage }) {
  const [sessionId, setSessionId] = useState(() => createSessionId());
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [addedIds, setAddedIds] = useState({});
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState({});
  const [cartToast, setCartToast] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  function handleReset() {
    setSessionId(createSessionId());
    setMessages([WELCOME_MESSAGE]);
    setCartToast('');
  }

  async function handleSend(textOverride) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    setInput('');
    setSending(true);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', content: text, products: [] },
    ]);

    try {
      const data = await sendChatMessage({ sessionId, message: text });
      if (data.sessionId) setSessionId(data.sessionId);

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          products: data.products || [],
        },
      ]);
      onAfterMessage?.();
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: `Error: ${error.message}`,
          products: [],
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSimulateAddToCart(product, variantOverride) {
    const key = product.shopify_id;
    const variantId =
      Number(variantOverride?.numeric_id ?? product.numeric_variant_id) || 0;
    const label =
      variantOverride?.title && variantOverride.title !== 'Default Title'
        ? ` (${variantOverride.title})`
        : '';
    setAddedIds((prev) => ({ ...prev, [key]: true }));
    setCartToast(
      `Simulated POST /cart/add.js -> { id: ${variantId}, quantity: 1 }${label}`
    );
    setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [key]: false }));
    }, 2000);
  }

  return (
    <aside className="card sim-card" aria-label="Live Widget Simulator">
      <div className="sim-header">
        <div className="brand-group" style={{ gap: '10px' }}>
          <div className="brand-mark" style={{ width: 34, height: 34, borderRadius: 10 }}>
            <Sparkles size={17} />
          </div>
          <div>
            <div style={{ fontSize: '14.5px', fontWeight: 650 }}>
              Live Widget Simulator
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
              Session: <span className="mono">{sessionId.slice(0, 14)}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn"
          style={{ height: 32, padding: '0 10px', fontSize: '12px' }}
          onClick={handleReset}
          title="Reset test session"
        >
          <RotateCcw size={14} />
          Reset
        </button>
      </div>

      <div className="sim-messages">
        {messages.map((msg) => (
          <React.Fragment key={msg.id}>
            <div className={`sim-bubble ${msg.role}`}>{msg.content}</div>
            {msg.products?.length > 0 && (
              <div className="sim-products">
                {msg.products.map((product) => {
                  const isAdded = Boolean(addedIds[product.shopify_id]);
                  const variants = Array.isArray(product.variants)
                    ? product.variants
                    : [];
                  const hasMultiple = variants.length > 1;
                  const pickedIndex =
                    selectedVariantByProduct[product.shopify_id] ??
                    Math.max(
                      0,
                      variants.findIndex(
                        (v) => Number(v.inventory_quantity ?? 0) > 0
                      )
                    );
                  const activeVariant = hasMultiple
                    ? variants[pickedIndex] || variants[0]
                    : null;
                  const displayPrice =
                    activeVariant?.price ?? product.price;
                  const stock = Number(
                    activeVariant?.inventory_quantity ??
                      product.inventory_quantity ??
                      0
                  );
                  return (
                    <div key={product.shopify_id} className="sim-product-card">
                      {product.image_url ? (
                        <img src={product.image_url} alt={product.title} />
                      ) : null}
                      <div className="sim-product-body">
                        <div className="sim-product-title">{product.title}</div>
                        <div className="sim-product-price">
                          {formatPrice(displayPrice)}
                        </div>
                        {hasMultiple && (
                          <select
                            className="search-input"
                            style={{ width: '100%', height: 28, fontSize: '11.5px', padding: '0 6px' }}
                            value={pickedIndex}
                            onChange={(e) =>
                              setSelectedVariantByProduct((prev) => ({
                                ...prev,
                                [product.shopify_id]: Number(e.target.value),
                              }))
                            }
                          >
                            {variants.map((v, idx) => (
                              <option key={v.numeric_id || idx} value={idx}>
                                {v.title} — {formatPrice(v.price)}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="sim-card-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{
                              height: 30,
                              padding: '0 10px',
                              fontSize: '11.5px',
                              flex: 1,
                              borderRadius: 8,
                            }}
                            disabled={stock <= 0}
                            onClick={() =>
                              handleSimulateAddToCart(product, activeVariant)
                            }
                          >
                            {isAdded ? (
                              <>
                                <Check size={13} /> Added
                              </>
                            ) : stock > 0 ? (
                              'Add to Cart'
                            ) : (
                              'Sold Out'
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </React.Fragment>
        ))}

        {messages.length === 1 && (
          <div className="sim-chips">
            {STARTER_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                className="sim-chip"
                onClick={() => handleSend(chip)}
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {sending && (
          <div className="sim-bubble assistant" style={{ color: 'var(--text-muted)' }}>
            Aura AI is thinking...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {cartToast && <div className="sim-toast">{cartToast}</div>}

      <form
        className="sim-form"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <input
          type="text"
          className="sim-input"
          placeholder="Test a customer question..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: 42, padding: 0 }}
          disabled={sending || !input.trim()}
          aria-label="Send message"
        >
          <Send size={16} />
        </button>
      </form>
    </aside>
  );
}
