(() => {
  if (window.__AURA_SHOPIFY_WIDGET__) return;
  window.__AURA_SHOPIFY_WIDGET__ = true;

  const currentScript =
    document.currentScript ||
    document.querySelector('script[data-api-url]') ||
    document.querySelector('script[src*="widget.js"]');

  const scriptOrigin = (() => {
    try {
      return currentScript?.src ? new URL(currentScript.src).origin : '';
    } catch {
      return '';
    }
  })();

  const rawApiUrl =
    currentScript?.getAttribute('data-api-url') ||
    scriptOrigin ||
    'http://localhost:4000';
  const API_BASE_URL = rawApiUrl.trim().replace(/\/+$/, '');
  const BRAND_NAME =
    (currentScript?.getAttribute('data-brand-name') || '').trim() ||
    'Aura AI Concierge';
  const rawAccent = (
    currentScript?.getAttribute('data-accent-color') || ''
  ).trim();
  const ACCENT_COLOR = /^#[0-9a-fA-F]{3,8}$/.test(rawAccent)
    ? rawAccent
    : '#e2c07d';
  const rawCurrency = (
    currentScript?.getAttribute('data-currency') ||
    window.Shopify?.currency?.active ||
    'USD'
  )
    .trim()
    .toUpperCase();
  const CURRENCY = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : 'USD';
  const SESSION_STORAGE_KEY = 'aura_ai_widget_session';

  const STARTER_PROMPTS = [
    'Show top products',
    "What's in stock?",
    'Help me choose a gift',
  ];

  function createSessionId() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }
    return `aura_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function getSessionId() {
    try {
      let id = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!id) {
        id = createSessionId();
        window.localStorage.setItem(SESSION_STORAGE_KEY, id);
      }
      return id;
    } catch {
      return createSessionId();
    }
  }

  function resetSessionId() {
    const id = createSessionId();
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, id);
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    return id;
  }

  function formatPrice(value) {
    const num = Number(value);
    const safeNum = Number.isFinite(num) ? num : 0;
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: CURRENCY,
      }).format(safeNum);
    } catch {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(safeNum);
    }
  }

  const STYLES = `
    :host {
      all: initial;
      display: block !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
      color: #f4f5f7;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .aura-root {
      position: fixed;
      right: 22px;
      bottom: 72px;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 14px;
      pointer-events: none;
    }

    .aura-panel {
      width: 390px;
      max-width: calc(100vw - 28px);
      height: 600px;
      max-height: calc(100vh - 104px);
      display: flex;
      flex-direction: column;
      border-radius: 22px;
      background: rgba(13, 16, 23, 0.92);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow:
        0 24px 64px rgba(0, 0, 0, 0.55),
        0 0 0 1px rgba(212, 175, 112, 0.12) inset;
      overflow: hidden;
      opacity: 0;
      transform: translateY(16px) scale(0.96);
      transform-origin: bottom right;
      pointer-events: none;
      transition: opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1),
                  transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .aura-panel.open {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
    }

    .aura-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 15px 16px;
      background: linear-gradient(
        135deg,
        rgba(255, 255, 255, 0.06),
        rgba(212, 175, 112, 0.06)
      );
      border-bottom: 1px solid rgba(255, 255, 255, 0.09);
    }

    .aura-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .aura-avatar {
      width: 34px;
      height: 34px;
      border-radius: 11px;
      background: linear-gradient(135deg, #e2c07d 0%, #9b87f5 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #0d1017;
      box-shadow: 0 4px 14px rgba(226, 192, 125, 0.28);
      flex-shrink: 0;
    }

    .aura-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .aura-title {
      font-size: 14px;
      font-weight: 650;
      letter-spacing: -0.01em;
      color: #f8fafc;
      margin: 0;
    }

    .aura-status {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: #9ca3af;
    }

    .aura-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: #34d399;
      box-shadow: 0 0 8px rgba(52, 211, 153, 0.75);
      animation: auraPulse 2.2s infinite ease-in-out;
    }

    .aura-header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .aura-icon-btn {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.04);
      color: #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
    }

    .aura-icon-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: #ffffff;
      border-color: rgba(255, 255, 255, 0.2);
    }

    .aura-messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      scroll-behavior: smooth;
    }

    .aura-messages::-webkit-scrollbar {
      width: 5px;
    }
    .aura-messages::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.14);
      border-radius: 999px;
    }

    .aura-msg-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
      animation: auraFadeUp 0.22s ease;
    }

    .aura-msg {
      max-width: 86%;
      padding: 11px 14px;
      border-radius: 16px;
      font-size: 13.5px;
      line-height: 1.48;
      word-wrap: break-word;
      white-space: pre-wrap;
    }

    .aura-msg.user {
      align-self: flex-end;
      background: linear-gradient(135deg, var(--aura-accent, #e2c07d) 0%, color-mix(in srgb, var(--aura-accent, #e2c07d) 82%, #000) 100%);
      color: #0b0e14;
      font-weight: 500;
      border-bottom-right-radius: 5px;
    }

    .aura-msg.assistant {
      align-self: flex-start;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.09);
      color: #e5e7eb;
      border-bottom-left-radius: 5px;
    }

    .aura-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-top: 2px;
    }

    .aura-chip {
      padding: 7px 12px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--aura-accent, #e2c07d) 36%, transparent);
      background: color-mix(in srgb, var(--aura-accent, #e2c07d) 10%, transparent);
      color: color-mix(in srgb, var(--aura-accent, #e2c07d) 70%, #fff);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.16s ease;
    }

    .aura-chip:hover {
      background: color-mix(in srgb, var(--aura-accent, #e2c07d) 22%, transparent);
      border-color: color-mix(in srgb, var(--aura-accent, #e2c07d) 60%, transparent);
      transform: translateY(-1px);
    }

    .aura-products-rail {
      display: flex;
      gap: 10px;
      overflow-x: auto;
      padding: 2px 2px 6px;
      scroll-snap-type: x mandatory;
    }

    .aura-products-rail::-webkit-scrollbar {
      height: 4px;
    }
    .aura-products-rail::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.14);
      border-radius: 999px;
    }

    .aura-product-card {
      flex: 0 0 210px;
      scroll-snap-align: start;
      border-radius: 15px;
      background: rgba(255, 255, 255, 0.045);
      border: 1px solid rgba(255, 255, 255, 0.1);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: border-color 0.16s ease, transform 0.16s ease;
    }

    .aura-product-card:hover {
      border-color: rgba(226, 192, 125, 0.4);
      transform: translateY(-2px);
    }

    .aura-product-img-wrap {
      width: 100%;
      height: 126px;
      background: rgba(255, 255, 255, 0.03);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      position: relative;
    }

    .aura-product-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .aura-product-placeholder {
      font-size: 11px;
      color: #6b7280;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .aura-product-body {
      padding: 10px 11px 11px;
      display: flex;
      flex-direction: column;
      gap: 7px;
      flex: 1;
    }

    .aura-product-title {
      font-size: 12.5px;
      font-weight: 600;
      color: #f8fafc;
      line-height: 1.3;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      min-height: 32px;
    }

    .aura-product-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .aura-product-price {
      font-size: 13px;
      font-weight: 650;
      color: var(--aura-accent, #e2c07d);
    }

    .aura-stock-pill {
      font-size: 10px;
      padding: 2px 7px;
      border-radius: 999px;
      font-weight: 500;
    }

    .aura-stock-pill.in {
      background: rgba(52, 211, 153, 0.12);
      color: #6ee7b7;
      border: 1px solid rgba(52, 211, 153, 0.24);
    }

    .aura-stock-pill.out {
      background: rgba(248, 113, 113, 0.12);
      color: #fca5a5;
      border: 1px solid rgba(248, 113, 113, 0.24);
    }

    .aura-card-actions {
      display: flex;
      gap: 6px;
      margin-top: auto;
      padding-top: 2px;
    }

    .aura-variant-select {
      width: 100%;
      height: 30px;
      padding: 0 8px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(13, 16, 23, 0.92);
      color: #f3f4f6;
      font-size: 11.5px;
      font-family: inherit;
      outline: none;
      cursor: pointer;
    }

    .aura-variant-select:focus {
      border-color: color-mix(in srgb, var(--aura-accent, #e2c07d) 65%, transparent);
    }

    .aura-btn-view {
      padding: 7px 10px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.04);
      color: #e5e7eb;
      font-size: 11.5px;
      font-weight: 500;
      text-decoration: none;
      text-align: center;
      transition: background 0.15s ease;
    }

    .aura-btn-view:hover {
      background: rgba(255, 255, 255, 0.11);
    }

    .aura-btn-cart {
      flex: 1;
      padding: 7px 10px;
      border-radius: 9px;
      border: none;
      background: linear-gradient(135deg, var(--aura-accent, #e2c07d) 0%, color-mix(in srgb, var(--aura-accent, #e2c07d) 82%, #000) 100%);
      color: #0b0e14;
      font-size: 11.5px;
      font-weight: 650;
      cursor: pointer;
      transition: filter 0.15s ease, transform 0.12s ease;
    }

    .aura-btn-cart:hover:not(:disabled) {
      filter: brightness(1.06);
    }

    .aura-btn-cart:active:not(:disabled) {
      transform: scale(0.98);
    }

    .aura-btn-cart.added {
      background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
      color: #06281e;
    }

    .aura-btn-cart:disabled {
      opacity: 0.65;
      cursor: default;
    }

    .aura-typing {
      align-self: flex-start;
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 11px 14px;
      border-radius: 16px;
      border-bottom-left-radius: 5px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.09);
    }

    .aura-typing span {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: #e2c07d;
      opacity: 0.4;
      animation: auraBounce 1.2s infinite ease-in-out;
    }

    .aura-typing span:nth-child(2) { animation-delay: 0.15s; }
    .aura-typing span:nth-child(3) { animation-delay: 0.3s; }

    .aura-form {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      background: rgba(255, 255, 255, 0.03);
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .aura-input {
      flex: 1;
      height: 40px;
      padding: 0 13px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.05);
      color: #f8fafc;
      font-size: 13.5px;
      font-family: inherit;
      outline: none;
      transition: border-color 0.16s ease, background 0.16s ease;
    }

    .aura-input::placeholder {
      color: #6b7280;
    }

    .aura-input:focus {
      border-color: rgba(226, 192, 125, 0.55);
      background: rgba(255, 255, 255, 0.075);
    }

    .aura-send-btn {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      border: none;
      background: linear-gradient(135deg, var(--aura-accent, #e2c07d) 0%, color-mix(in srgb, var(--aura-accent, #e2c07d) 82%, #000) 100%);
      color: #0b0e14;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }

    .aura-send-btn:hover:not(:disabled) {
      transform: translateY(-1px);
    }

    .aura-send-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .aura-cart-bar {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 14px;
      background: rgba(52, 211, 153, 0.12);
      border-top: 1px solid rgba(52, 211, 153, 0.28);
      font-size: 12.5px;
      color: #a7f3d0;
    }

    .aura-cart-bar.visible {
      display: flex;
    }

    .aura-cart-link {
      color: #06281e;
      background: #34d399;
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 11.5px;
      font-weight: 650;
      text-decoration: none;
      white-space: nowrap;
    }

    .aura-cart-link:hover {
      filter: brightness(1.06);
    }

    .aura-launcher {
      width: 58px;
      height: 58px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--aura-accent, #e2c07d) 50%, transparent);
      background: linear-gradient(135deg, #161b26 0%, #0b0e14 100%);
      color: var(--aura-accent, #e2c07d);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      pointer-events: auto;
      box-shadow:
        0 14px 36px rgba(0, 0, 0, 0.45),
        0 0 0 1px rgba(255, 255, 255, 0.08) inset;
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1),
                  box-shadow 0.2s ease,
                  border-color 0.2s ease;
    }

    .aura-launcher:hover {
      transform: translateY(-2px) scale(1.04);
      border-color: rgba(226, 192, 125, 0.8);
      box-shadow:
        0 18px 42px rgba(0, 0, 0, 0.55),
        0 0 22px rgba(226, 192, 125, 0.2);
    }

    @keyframes auraPulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.55; transform: scale(0.88); }
    }

    @keyframes auraBounce {
      0%, 80%, 100% { transform: translateY(0); opacity: 0.35; }
      40% { transform: translateY(-4px); opacity: 1; }
    }

    @keyframes auraFadeUp {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (max-width: 480px) {
      .aura-root {
        right: 14px;
        bottom: 68px;
      }
      .aura-panel {
        width: calc(100vw - 24px);
        height: calc(100vh - 150px);
      }
    }
  `;

  function svgEl(pathD, size = 18) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathD);
    svg.appendChild(path);
    return svg;
  }

  function mountWidget() {
    if (!document.body) return;

    const host = document.createElement('div');
    host.id = 'aura-ai-shopping-assistant';
    // Override Shopify Dawn's `div:empty { display: none; }` since Shadow DOM children don't satisfy `:empty`.
    host.style.cssText =
      'display: block !important; position: fixed !important; right: 0 !important; bottom: 0 !important; z-index: 2147483647 !important; pointer-events: none !important;';
    host.style.setProperty('--aura-accent', ACCENT_COLOR);
    const shadow = host.attachShadow({ mode: 'open' });

    const styleTag = document.createElement('style');
    styleTag.textContent = STYLES;
    shadow.appendChild(styleTag);

    const root = document.createElement('div');
    root.className = 'aura-root';

    const panel = document.createElement('section');
    panel.className = 'aura-panel';
    panel.setAttribute('aria-label', 'Aura AI Shopping Assistant');

    // Header
    const header = document.createElement('header');
    header.className = 'aura-header';

    const brand = document.createElement('div');
    brand.className = 'aura-brand';

    const avatar = document.createElement('div');
    avatar.className = 'aura-avatar';
    avatar.appendChild(
      svgEl(
        'M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z',
        18
      )
    );

    const titleWrap = document.createElement('div');
    titleWrap.className = 'aura-title-wrap';
    const title = document.createElement('h2');
    title.className = 'aura-title';
    title.textContent = BRAND_NAME;
    const status = document.createElement('div');
    status.className = 'aura-status';
    const dot = document.createElement('span');
    dot.className = 'aura-dot';
    const statusText = document.createElement('span');
    statusText.textContent = 'Online • Personal Shopper';
    status.append(dot, statusText);
    titleWrap.append(title, status);
    brand.append(avatar, titleWrap);

    const headerActions = document.createElement('div');
    headerActions.className = 'aura-header-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'aura-icon-btn';
    resetBtn.title = 'New conversation';
    resetBtn.setAttribute('aria-label', 'New conversation');
    resetBtn.appendChild(
      svgEl('M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', 15)
    );

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'aura-icon-btn';
    closeBtn.title = 'Close assistant';
    closeBtn.setAttribute('aria-label', 'Close assistant');
    closeBtn.appendChild(svgEl('M18 6L6 18M6 6l12 12', 15));

    headerActions.append(resetBtn, closeBtn);
    header.append(brand, headerActions);

    // Messages area
    const messagesEl = document.createElement('div');
    messagesEl.className = 'aura-messages';

    // Cart bar (shown after Add to Cart)
    const cartBar = document.createElement('div');
    cartBar.className = 'aura-cart-bar';
    const cartBarText = document.createElement('span');
    cartBarText.textContent = 'Added to your cart!';
    const viewCartLink = document.createElement('a');
    viewCartLink.className = 'aura-cart-link';
    viewCartLink.href = '/cart';
    viewCartLink.textContent = 'View Cart \u2192';
    cartBar.append(cartBarText, viewCartLink);

    // Form
    const form = document.createElement('form');
    form.className = 'aura-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'aura-input';
    input.placeholder = 'Ask about products, stock, or gifts...';
    input.setAttribute('aria-label', 'Message Aura AI');

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'aura-send-btn';
    sendBtn.setAttribute('aria-label', 'Send message');
    sendBtn.appendChild(svgEl('M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z', 16));

    form.append(input, sendBtn);
    panel.append(header, messagesEl, cartBar, form);

    // Floating launcher
    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'aura-launcher';
    launcher.setAttribute('aria-label', 'Open Aura AI Shopping Assistant');
    const chatIcon = svgEl(
      'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
      24
    );
    const closeLauncherIcon = svgEl('M18 6L6 18M6 6l12 12', 22);
    launcher.appendChild(chatIcon);

    root.append(panel, launcher);
    shadow.appendChild(root);
    document.body.appendChild(host);

    let isOpen = false;
    let isLoading = false;
    let sessionId = getSessionId();
    let cartBarTimer = null;

    async function refreshShopifyCartBadge() {
      try {
        const res = await fetch('/cart.js', { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const cart = await res.json();
        const count = Number(cart?.item_count ?? 0);

        const selectors = [
          '#cart-icon-bubble .cart-count-bubble span[aria-hidden="true"]',
          '.cart-count-bubble span:first-child',
          '[data-cart-count]',
        ];
        selectors.forEach((selector) => {
          document.querySelectorAll(selector).forEach((el) => {
            el.textContent = String(count);
          });
        });

        const iconBubble = document.getElementById('cart-icon-bubble');
        if (iconBubble && count > 0 && !iconBubble.querySelector('.cart-count-bubble')) {
          const badge = document.createElement('div');
          badge.className = 'cart-count-bubble';
          const span = document.createElement('span');
          span.setAttribute('aria-hidden', 'true');
          span.textContent = String(count);
          badge.appendChild(span);
          iconBubble.appendChild(badge);
        }
      } catch {
        // Ignore if running outside Shopify storefront
      }
    }

    function showCartBar(productTitle) {
      cartBarText.textContent = `Added "${productTitle}" to cart`;
      cartBar.classList.add('visible');
      if (cartBarTimer) clearTimeout(cartBarTimer);
      cartBarTimer = setTimeout(() => {
        cartBar.classList.remove('visible');
      }, 6000);
    }

    function scrollToBottom() {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function setOpen(nextOpen) {
      isOpen = nextOpen;
      panel.classList.toggle('open', isOpen);
      launcher.replaceChildren(isOpen ? closeLauncherIcon : chatIcon);
      if (isOpen) {
        setTimeout(() => input.focus(), 180);
      }
    }

    function buildProductCard(product) {
      const card = document.createElement('article');
      card.className = 'aura-product-card';

      const imgWrap = document.createElement('div');
      imgWrap.className = 'aura-product-img-wrap';
      if (product.image_url) {
        const img = document.createElement('img');
        img.className = 'aura-product-img';
        img.src = product.image_url;
        img.alt = product.title || 'Product';
        img.loading = 'lazy';
        imgWrap.appendChild(img);
      } else {
        const placeholder = document.createElement('span');
        placeholder.className = 'aura-product-placeholder';
        placeholder.textContent = 'No Image';
        imgWrap.appendChild(placeholder);
      }

      const body = document.createElement('div');
      body.className = 'aura-product-body';

      const productTitle = document.createElement('div');
      productTitle.className = 'aura-product-title';
      productTitle.textContent = product.title || 'Untitled Product';

      const variants = Array.isArray(product.variants) ? product.variants : [];
      const hasSelectableVariants =
        variants.length > 1 ||
        (variants.length === 1 &&
          variants[0].title &&
          variants[0].title !== 'Default Title');

      let selectedVariant =
        variants.find((v) => Number(v.inventory_quantity ?? 0) > 0) ||
        variants[0] || {
          numeric_id: product.numeric_variant_id,
          price: product.price,
          inventory_quantity: product.inventory_quantity,
          title: 'Default Title',
        };

      const meta = document.createElement('div');
      meta.className = 'aura-product-meta';

      const price = document.createElement('span');
      price.className = 'aura-product-price';

      const stockPill = document.createElement('span');

      meta.append(price, stockPill);

      const actions = document.createElement('div');
      actions.className = 'aura-card-actions';

      const viewLink = document.createElement('a');
      viewLink.className = 'aura-btn-view';
      viewLink.href = `/products/${encodeURIComponent(product.handle || '')}`;
      viewLink.textContent = 'View';

      const cartBtn = document.createElement('button');
      cartBtn.type = 'button';
      cartBtn.className = 'aura-btn-cart';

      function syncSelectedVariantUI() {
        const stockCount = Number(selectedVariant.inventory_quantity ?? 0);
        const variantId = Number(selectedVariant.numeric_id);
        const canAdd =
          Number.isFinite(variantId) && variantId > 0 && stockCount > 0;

        price.textContent = formatPrice(selectedVariant.price ?? product.price);
        stockPill.className = `aura-stock-pill ${stockCount > 0 ? 'in' : 'out'}`;
        stockPill.textContent =
          stockCount > 0 ? `${stockCount} in stock` : 'Out of stock';
        cartBtn.textContent = stockCount > 0 ? 'Add to Cart' : 'Sold Out';
        cartBtn.disabled = !canAdd;
      }

      syncSelectedVariantUI();

      let variantSelect = null;
      if (hasSelectableVariants) {
        variantSelect = document.createElement('select');
        variantSelect.className = 'aura-variant-select';
        variantSelect.setAttribute('aria-label', `Select option for ${product.title || 'product'}`);
        variants.forEach((variant, idx) => {
          const opt = document.createElement('option');
          opt.value = String(idx);
          const vStock = Number(variant.inventory_quantity ?? 0);
          opt.textContent = `${variant.title} — ${formatPrice(variant.price)}${
            vStock > 0 ? '' : ' (Sold out)'
          }`;
          if (variant === selectedVariant) opt.selected = true;
          variantSelect.appendChild(opt);
        });
        variantSelect.addEventListener('change', () => {
          const picked = variants[Number(variantSelect.value)];
          if (picked) {
            selectedVariant = picked;
            syncSelectedVariantUI();
          }
        });
      }

      cartBtn.addEventListener('click', async () => {
        const variantId = Number(selectedVariant.numeric_id);
        const stockCount = Number(selectedVariant.inventory_quantity ?? 0);
        if (!Number.isFinite(variantId) || variantId <= 0 || stockCount <= 0) {
          return;
        }
        cartBtn.disabled = true;
        cartBtn.textContent = 'Adding...';

        try {
          const response = await fetch('/cart/add.js', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: variantId,
              quantity: 1,
            }),
          });

          if (!response.ok) {
            throw new Error(`Cart error (${response.status})`);
          }

          cartBtn.classList.add('added');
          cartBtn.textContent = 'Added \u2713';
          document.dispatchEvent(new CustomEvent('cart:updated'));
          refreshShopifyCartBadge();
          const label =
            hasSelectableVariants && selectedVariant.title
              ? `${product.title || 'Item'} (${selectedVariant.title})`
              : product.title || 'Item';
          showCartBar(label);

          setTimeout(() => {
            cartBtn.classList.remove('added');
            syncSelectedVariantUI();
          }, 2000);
        } catch {
          cartBtn.textContent = 'Retry';
          cartBtn.disabled = false;
        }
      });

      actions.append(viewLink, cartBtn);
      body.append(productTitle, meta);
      if (variantSelect) body.appendChild(variantSelect);
      body.appendChild(actions);
      card.append(imgWrap, body);
      return card;
    }

    function appendMessage(role, text, products = []) {
      const group = document.createElement('div');
      group.className = 'aura-msg-group';

      const bubble = document.createElement('div');
      bubble.className = `aura-msg ${role}`;
      bubble.textContent = text;
      group.appendChild(bubble);

      if (role === 'assistant' && Array.isArray(products) && products.length > 0) {
        const rail = document.createElement('div');
        rail.className = 'aura-products-rail';
        products.forEach((product) => {
          rail.appendChild(buildProductCard(product));
        });
        group.appendChild(rail);
      }

      messagesEl.appendChild(group);
      scrollToBottom();
    }

    function renderWelcome() {
      messagesEl.replaceChildren();
      const group = document.createElement('div');
      group.className = 'aura-msg-group';

      const bubble = document.createElement('div');
      bubble.className = 'aura-msg assistant';
      bubble.textContent =
        "Welcome! I'm Aura, your personal shopping assistant. Ask me anything about our collection or pick a quick prompt below.";

      const chips = document.createElement('div');
      chips.className = 'aura-chips';

      STARTER_PROMPTS.forEach((promptText) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'aura-chip';
        chip.textContent = promptText;
        chip.addEventListener('click', () => sendMessage(promptText));
        chips.appendChild(chip);
      });

      group.append(bubble, chips);
      messagesEl.appendChild(group);
      scrollToBottom();
    }

    function showTyping() {
      const typing = document.createElement('div');
      typing.className = 'aura-typing';
      typing.append(
        document.createElement('span'),
        document.createElement('span'),
        document.createElement('span')
      );
      messagesEl.appendChild(typing);
      scrollToBottom();
      return typing;
    }

    async function sendMessage(rawText) {
      const text = String(rawText || '').trim();
      if (!text || isLoading) return;

      isLoading = true;
      sendBtn.disabled = true;
      input.value = '';
      appendMessage('user', text);
      const typingEl = showTyping();

      try {
        const response = await fetch(`${API_BASE_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, message: text }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `Request failed (${response.status})`);
        }

        if (data.sessionId) {
          sessionId = data.sessionId;
        }

        typingEl.remove();
        appendMessage('assistant', data.reply || 'Here are my recommendations:', data.products || []);
      } catch (error) {
        typingEl.remove();
        appendMessage(
          'assistant',
          `Sorry, I couldn't reach the assistant server (${error.message}).`
        );
      } finally {
        isLoading = false;
        sendBtn.disabled = false;
        input.focus();
      }
    }

    launcher.addEventListener('click', () => setOpen(!isOpen));
    closeBtn.addEventListener('click', () => setOpen(false));
    resetBtn.addEventListener('click', () => {
      sessionId = resetSessionId();
      renderWelcome();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      sendMessage(input.value);
    });

    renderWelcome();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountWidget);
  } else {
    mountWidget();
  }
})();
