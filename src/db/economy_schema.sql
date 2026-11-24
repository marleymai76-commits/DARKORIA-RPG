-- =============================================================================
-- DARKORIA — EXPANSÃO DO MERCADO, ECONOMIA E FORJA
-- Schema PostgreSQL pronto para produção (Sem Firebase, compatível com Colyseus)
-- =============================================================================

CREATE TABLE IF NOT EXISTS player_wallets (
  player_id            VARCHAR(48) PRIMARY KEY,
  coins                BIGINT NOT NULL DEFAULT 300 CHECK (coins >= 0),
  crystals             BIGINT NOT NULL DEFAULT 25 CHECK (crystals >= 0),
  elemental_essence    BIGINT NOT NULL DEFAULT 0 CHECK (elemental_essence >= 0),
  ancestral_fragments  BIGINT NOT NULL DEFAULT 2 CHECK (ancestral_fragments >= 0),
  max_equipment_slots  SMALLINT NOT NULL DEFAULT 60 CHECK (max_equipment_slots BETWEEN 20 AND 200),
  daily_reward_streak  SMALLINT NOT NULL DEFAULT 0 CHECK (daily_reward_streak BETWEEN 0 AND 7),
  last_daily_reward_on DATE NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_bag_items (
  player_id   VARCHAR(48) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  item_id     VARCHAR(64) NOT NULL,
  quantity    INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, item_id)
);

CREATE TABLE IF NOT EXISTS player_equipment_items (
  instance_id       VARCHAR(64) PRIMARY KEY,
  player_id         VARCHAR(48) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  template_id       VARCHAR(64) NOT NULL,
  slot              VARCHAR(16) NOT NULL CHECK (slot IN ('weapon', 'armor', 'relic')),
  sub_type          VARCHAR(32) NOT NULL DEFAULT 'sword',
  rarity            VARCHAR(16) NOT NULL CHECK (rarity IN ('comum', 'incomum', 'raro', 'epico', 'lendario', 'mitico', 'ancestral')),
  item_level        SMALLINT NOT NULL DEFAULT 1 CHECK (item_level >= 1),
  is_equipped       BOOLEAN NOT NULL DEFAULT FALSE,
  is_quest_unique   BOOLEAN NOT NULL DEFAULT FALSE,
  enchant_element   VARCHAR(16) NULL CHECK (enchant_element IN ('fogo', 'gelo', 'sombras', 'natureza', 'luz', 'arcano', 'vampirico')),
  enchant_tier      SMALLINT NOT NULL DEFAULT 0 CHECK (enchant_tier BETWEEN 0 AND 5),
  bonuses_json      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_equipment_owner
  ON player_equipment_items (player_id, is_equipped);

CREATE TABLE IF NOT EXISTS player_unlocked_recipes (
  player_id    VARCHAR(48) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  recipe_id    VARCHAR(64) NOT NULL,
  unlocked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, recipe_id)
);

CREATE TABLE IF NOT EXISTS player_daily_stock_usage (
  player_id      VARCHAR(48) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  usage_date     DATE NOT NULL,
  market_item_id VARCHAR(64) NOT NULL,
  qty_purchased  INTEGER NOT NULL DEFAULT 0 CHECK (qty_purchased >= 0),
  PRIMARY KEY (player_id, usage_date, market_item_id)
);

CREATE TABLE IF NOT EXISTS player_buyback_buffer (
  buyback_id          VARCHAR(64) PRIMARY KEY,
  player_id           VARCHAR(48) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  kind                VARCHAR(16) NOT NULL CHECK (kind IN ('equipment', 'bag')),
  item_name           VARCHAR(128) NOT NULL,
  rarity              VARCHAR(16) NOT NULL,
  quantity            INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  buyback_price_coins BIGINT NOT NULL CHECK (buyback_price_coins >= 0),
  payload_json        JSONB NOT NULL,
  sold_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_buyback_owner_recent
  ON player_buyback_buffer (player_id, sold_at DESC);

CREATE TABLE IF NOT EXISTS market_transactions (
  tx_id             VARCHAR(64) PRIMARY KEY,
  idempotency_key   VARCHAR(96) NOT NULL UNIQUE,
  player_id         VARCHAR(48) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  tx_kind           VARCHAR(16) NOT NULL CHECK (tx_kind IN ('buy', 'sell', 'buyback', 'craft', 'upgrade', 'enchant', 'combine', 'daily')),
  item_id           VARCHAR(64) NOT NULL,
  item_name         VARCHAR(128) NOT NULL,
  rarity            VARCHAR(16) NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity >= 1),
  currency          VARCHAR(16) NOT NULL CHECK (currency IN ('coins', 'crystals')),
  total_amount      BIGINT NOT NULL CHECK (total_amount >= 0),
  hmac_signature    VARCHAR(64) NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_market_tx_player_time
  ON market_transactions (player_id, created_at DESC);

-- =============================================================================
-- Nota de Arquitetura (Comércio P2P / Casa de Leilões Futura):
-- Nenhuma troca direta entre jogadores é simulada no cliente.
-- Quando o cluster PostgreSQL + Colyseus for provisionado, adicionar:
--   - player_trade_escrow (escrow atômico com lock de linha SELECT ... FOR UPDATE)
--   - auction_house_listings (ordens verificadas por assinatura e taxa anti-inflação)
-- =============================================================================
