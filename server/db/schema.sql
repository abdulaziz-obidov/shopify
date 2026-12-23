CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  shopify_id TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  handle TEXT NOT NULL,
  description TEXT DEFAULT '',
  price NUMERIC(12, 2) DEFAULT 0,
  image_url TEXT,
  numeric_variant_id TEXT,
  inventory_quantity INT DEFAULT 0,
  variants JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS variants JSONB DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  recommended_product_ids JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
  ON chat_messages (session_id, created_at DESC);
