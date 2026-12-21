-- =============================================================================
-- DARKORIA — Supabase PostgreSQL Free Authoritative Schema (Migration 001)
-- Consolidates src/db/economy_schema.sql + src/db/dragons_schema.sql + full
-- MMORPG persistence (accounts, 49 maps, progression, campaigns, premium economy,
-- orders, Google Play Billing, seasonal events, threat chronicles, moderation).
--
-- Identity model: Firebase Authentication UID is the immutable external key.
-- No passwords are stored in PostgreSQL.
-- Direct PostgREST client access is locked down via RLS deny-all policies.
-- Only the standalone Node.js + Express backend writes via DATABASE_URL.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Migration & Batch Tracking
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(64) PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS migration_batches (
  batch_id       VARCHAR(64) PRIMARY KEY,
  source_name    VARCHAR(128) NOT NULL,
  checksum_sha256 VARCHAR(64) NULL,
  status         VARCHAR(24) NOT NULL CHECK (status IN ('dry_run', 'applied', 'rolled_back', 'failed')),
  summary_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. Player Accounts (Linked to Firebase Auth UID)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_accounts (
  player_id       VARCHAR(128) PRIMARY KEY,
  firebase_uid    VARCHAR(128) UNIQUE NULL,
  auth_provider   VARCHAR(32) NOT NULL DEFAULT 'guest' CHECK (auth_provider IN ('firebase', 'google', 'email', 'guest')),
  email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
  display_name    VARCHAR(48) NOT NULL DEFAULT 'Caçador',
  account_level   INTEGER NOT NULL DEFAULT 1 CHECK (account_level >= 1),
  account_xp      BIGINT NOT NULL DEFAULT 0 CHECK (account_xp >= 0),
  power_score     INTEGER NOT NULL DEFAULT 500 CHECK (power_score >= 0),
  selected_hero_id VARCHAR(32) NOT NULL DEFAULT 'kael',
  equipped_title_id VARCHAR(64) NULL,
  is_banned       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_accounts_firebase_uid
  ON player_accounts (firebase_uid)
  WHERE firebase_uid IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. Authoritative Wallets, Bag, Equipment & Market Ledger (from economy_schema.sql)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_wallets (
  player_id            VARCHAR(128) PRIMARY KEY REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  coins                BIGINT NOT NULL DEFAULT 300 CHECK (coins >= 0),
  crystals             BIGINT NOT NULL DEFAULT 25 CHECK (crystals >= 0),
  diamonds             BIGINT NOT NULL DEFAULT 0 CHECK (diamonds >= 0),
  elemental_essence    BIGINT NOT NULL DEFAULT 0 CHECK (elemental_essence >= 0),
  ancestral_fragments  BIGINT NOT NULL DEFAULT 2 CHECK (ancestral_fragments >= 0),
  max_equipment_slots  SMALLINT NOT NULL DEFAULT 60 CHECK (max_equipment_slots BETWEEN 20 AND 240),
  daily_reward_streak  SMALLINT NOT NULL DEFAULT 0 CHECK (daily_reward_streak BETWEEN 0 AND 7),
  last_daily_reward_on DATE NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_bag_items (
  player_id   VARCHAR(128) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  item_id     VARCHAR(64) NOT NULL,
  quantity    INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, item_id)
);

CREATE TABLE IF NOT EXISTS player_equipment_items (
  instance_id       VARCHAR(96) PRIMARY KEY,
  player_id         VARCHAR(128) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  template_id       VARCHAR(64) NOT NULL,
  item_name         VARCHAR(128) NOT NULL DEFAULT '',
  slot              VARCHAR(16) NOT NULL CHECK (slot IN ('weapon', 'armor', 'relic')),
  sub_type          VARCHAR(32) NOT NULL DEFAULT 'sword',
  rarity            VARCHAR(16) NOT NULL CHECK (rarity IN ('comum', 'incomum', 'raro', 'epico', 'lendario', 'mitico', 'ancestral')),
  item_level        SMALLINT NOT NULL DEFAULT 1 CHECK (item_level >= 1 AND item_level <= 50),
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
  player_id    VARCHAR(128) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  recipe_id    VARCHAR(64) NOT NULL,
  unlocked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, recipe_id)
);

CREATE TABLE IF NOT EXISTS player_daily_stock_usage (
  player_id      VARCHAR(128) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  usage_date     DATE NOT NULL,
  market_item_id VARCHAR(64) NOT NULL,
  qty_purchased  INTEGER NOT NULL DEFAULT 0 CHECK (qty_purchased >= 0),
  PRIMARY KEY (player_id, usage_date, market_item_id)
);

CREATE TABLE IF NOT EXISTS player_buyback_buffer (
  buyback_id          VARCHAR(96) PRIMARY KEY,
  player_id           VARCHAR(128) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  kind                VARCHAR(16) NOT NULL CHECK (kind IN ('equipment', 'bag')),
  item_name           VARCHAR(128) NOT NULL,
  rarity              VARCHAR(16) NOT NULL,
  quantity            INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  buyback_price_coins BIGINT NOT NULL CHECK (buyback_price_coins >= 0),
  payload_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
  sold_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_buyback_owner_recent
  ON player_buyback_buffer (player_id, sold_at DESC);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key_id       VARCHAR(160) PRIMARY KEY,
  player_id    VARCHAR(128) NULL REFERENCES player_accounts(player_id) ON DELETE SET NULL,
  scope        VARCHAR(48) NOT NULL DEFAULT 'general',
  response_json JSONB NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at   TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

CREATE INDEX IF NOT EXISTS idx_idempotency_expires
  ON idempotency_keys (expires_at);

CREATE TABLE IF NOT EXISTS market_transactions (
  tx_id             VARCHAR(96) PRIMARY KEY,
  idempotency_key   VARCHAR(160) NOT NULL UNIQUE,
  player_id         VARCHAR(128) NOT NULL REFERENCES player_wallets(player_id) ON DELETE CASCADE,
  tx_kind           VARCHAR(24) NOT NULL CHECK (tx_kind IN (
    'buy', 'sell', 'buyback', 'craft', 'upgrade', 'enchant', 'combine',
    'daily', 'ascend', 'dismantle', 'chest', 'exchange', 'bag_use',
    'reward', 'admin_adjust', 'refund'
  )),
  item_id           VARCHAR(96) NOT NULL,
  item_name         VARCHAR(128) NOT NULL,
  rarity            VARCHAR(16) NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity >= 1),
  currency          VARCHAR(16) NOT NULL CHECK (currency IN ('coins', 'crystals', 'diamonds')),
  total_amount      BIGINT NOT NULL CHECK (total_amount >= 0),
  hmac_signature    VARCHAR(128) NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_market_tx_player_time
  ON market_transactions (player_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. Five Legendary Dragons & Eggs (from dragons_schema.sql)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_dragon_eggs (
  player_id            VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  egg_id               VARCHAR(24) NOT NULL CHECK (egg_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')),
  region_id            VARCHAR(32) NOT NULL DEFAULT '',
  status               VARCHAR(16) NOT NULL DEFAULT 'not_found' CHECK (status IN ('not_found', 'found', 'hatched')),
  clues_found          SMALLINT[] NOT NULL DEFAULT '{}',
  dungeon_unlocked     BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_defeated    BOOLEAN NOT NULL DEFAULT FALSE,
  incubation_progress  INTEGER NOT NULL DEFAULT 0 CHECK (incubation_progress >= 0),
  incubation_required  INTEGER NOT NULL CHECK (incubation_required > 0),
  is_incubating        BOOLEAN NOT NULL DEFAULT FALSE,
  ownership_signature  VARCHAR(128) NULL,
  found_at             TIMESTAMPTZ NULL,
  hatched_at           TIMESTAMPTZ NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, egg_id)
);

CREATE TABLE IF NOT EXISTS player_egg_incubation_missions (
  player_id      VARCHAR(128) NOT NULL,
  egg_id         VARCHAR(24) NOT NULL,
  mission_id     VARCHAR(64) NOT NULL,
  kind           VARCHAR(16) NOT NULL CHECK (kind IN ('kills', 'matches', 'bosses')),
  progress       INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  target         INTEGER NOT NULL CHECK (target > 0),
  energy_reward  INTEGER NOT NULL CHECK (energy_reward > 0),
  claimed        BOOLEAN NOT NULL DEFAULT FALSE,
  claimed_at     TIMESTAMPTZ NULL,
  PRIMARY KEY (player_id, egg_id, mission_id),
  FOREIGN KEY (player_id, egg_id) REFERENCES player_dragon_eggs (player_id, egg_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS player_dragons (
  player_id            VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  dragon_id            VARCHAR(24) NOT NULL CHECK (dragon_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')),
  unlocked             BOOLEAN NOT NULL DEFAULT FALSE,
  level                SMALLINT NOT NULL DEFAULT 1 CHECK (level >= 1 AND level <= 50),
  xp                   INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  evolution_stage      VARCHAR(16) NOT NULL DEFAULT 'filhote'
    CHECK (evolution_stage IN ('filhote', 'jovem', 'adulto', 'ancestral', 'lendario')),
  training_attack      SMALLINT NOT NULL DEFAULT 0 CHECK (training_attack >= 0 AND training_attack <= 20),
  training_resistance  SMALLINT NOT NULL DEFAULT 0 CHECK (training_resistance >= 0 AND training_resistance <= 20),
  training_speed       SMALLINT NOT NULL DEFAULT 0 CHECK (training_speed >= 0 AND training_speed <= 20),
  training_elemental   SMALLINT NOT NULL DEFAULT 0 CHECK (training_elemental >= 0 AND training_elemental <= 20),
  total_kills_assisted INTEGER NOT NULL DEFAULT 0 CHECK (total_kills_assisted >= 0),
  ownership_signature  VARCHAR(128) NULL,
  hatched_at           TIMESTAMPTZ NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, dragon_id)
);

CREATE TABLE IF NOT EXISTS player_dragon_achievements (
  player_id       VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  achievement_id  VARCHAR(64) NOT NULL,
  unlocked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed         BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (player_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS dragon_combat_audit_log (
  audit_id      BIGSERIAL PRIMARY KEY,
  player_id     VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  dragon_id     VARCHAR(24) NOT NULL CHECK (dragon_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')),
  event_type    VARCHAR(24) NOT NULL CHECK (event_type IN ('hatch', 'evolve', 'train', 'skill_cast')),
  dragon_level  SMALLINT NOT NULL CHECK (dragon_level >= 1 AND dragon_level <= 50),
  detail_code   VARCHAR(64) NOT NULL,
  signature     VARCHAR(128) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dragon_audit_owner
  ON dragon_combat_audit_log (player_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. Characters, 49-Map World Progress, Missions, Achievements & Battle Pass
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_heroes (
  player_id        VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  hero_id          VARCHAR(32) NOT NULL,
  unlocked         BOOLEAN NOT NULL DEFAULT FALSE,
  hero_level       SMALLINT NOT NULL DEFAULT 1 CHECK (hero_level >= 1),
  hero_xp          INTEGER NOT NULL DEFAULT 0 CHECK (hero_xp >= 0),
  skill_tree_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, hero_id)
);

CREATE TABLE IF NOT EXISTS player_world_progress (
  player_id        VARCHAR(128) PRIMARY KEY REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  coord_x          SMALLINT NOT NULL DEFAULT 0 CHECK (coord_x BETWEEN -3 AND 3),
  coord_y          SMALLINT NOT NULL DEFAULT 0 CHECK (coord_y BETWEEN -3 AND 3),
  selected_map_id  VARCHAR(64) NOT NULL DEFAULT 'cursed_forest',
  selected_mode    VARCHAR(32) NOT NULL DEFAULT 'darkoria_hunt',
  active_dragon_id VARCHAR(24) NULL CHECK (
    active_dragon_id IS NULL OR active_dragon_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')
  ),
  -- Full 7x7 (49 maps) support with zero truncation
  discovered_maps  TEXT[] NOT NULL DEFAULT ARRAY['0,0'],
  unlocked_zaaps   TEXT[] NOT NULL DEFAULT ARRAY['0,0'],
  stats_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_campaign_progress (
  player_id           VARCHAR(128) PRIMARY KEY REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  completed_stages    TEXT[] NOT NULL DEFAULT '{}',
  claimed_chapters    TEXT[] NOT NULL DEFAULT '{}',
  nightmare_unlocked  BOOLEAN NOT NULL DEFAULT FALSE,
  season2_unlocked    BOOLEAN NOT NULL DEFAULT FALSE,
  journal_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_progression_claims (
  player_id    VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  claim_type   VARCHAR(32) NOT NULL,
  claim_key    VARCHAR(128) NOT NULL,
  period_key   VARCHAR(32) NOT NULL DEFAULT 'lifetime',
  claimed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, claim_type, claim_key, period_key)
);

CREATE TABLE IF NOT EXISTS player_battle_pass (
  player_id          VARCHAR(128) PRIMARY KEY REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  season_id          VARCHAR(64) NOT NULL DEFAULT 'season_1',
  bp_level           SMALLINT NOT NULL DEFAULT 1 CHECK (bp_level >= 1),
  bp_xp              INTEGER NOT NULL DEFAULT 0 CHECK (bp_xp >= 0),
  bp_bonus_level     SMALLINT NOT NULL DEFAULT 0 CHECK (bp_bonus_level >= 0),
  premium_unlocked   BOOLEAN NOT NULL DEFAULT FALSE,
  claimed_tiers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_match_history (
  match_id         VARCHAR(96) PRIMARY KEY,
  player_id        VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  map_id           VARCHAR(64) NOT NULL,
  victory          BOOLEAN NOT NULL,
  boss_defeated    BOOLEAN NOT NULL DEFAULT FALSE,
  kills            INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
  duration_sec     INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  rewards_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_match_history_player
  ON player_match_history (player_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. Premium Economy, Store Orders & Google Play Billing
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS premium_catalog_products (
  product_id    VARCHAR(96) PRIMARY KEY,
  payload_json  JSONB NOT NULL,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS premium_timed_offers (
  offer_id      VARCHAR(96) PRIMARY KEY,
  payload_json  JSONB NOT NULL,
  ends_at       TIMESTAMPTZ NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS premium_packs (
  pack_id       VARCHAR(96) PRIMARY KEY,
  payload_json  JSONB NOT NULL,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS premium_player_state (
  player_id    VARCHAR(128) PRIMARY KEY REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  state_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS premium_diamond_ledger (
  entry_id        VARCHAR(96) PRIMARY KEY,
  player_id       VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  tx_type         VARCHAR(24) NOT NULL CHECK (tx_type IN ('earn', 'spend', 'grant', 'refund', 'adjust')),
  origin          VARCHAR(64) NOT NULL,
  amount          BIGINT NOT NULL,
  balance_before  BIGINT NOT NULL CHECK (balance_before >= 0),
  balance_after   BIGINT NOT NULL CHECK (balance_after >= 0),
  status          VARCHAR(24) NOT NULL DEFAULT 'confirmed',
  item_id         VARCHAR(96) NULL,
  item_name       VARCHAR(128) NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_diamond_ledger_player
  ON premium_diamond_ledger (player_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_orders (
  order_id         VARCHAR(128) PRIMARY KEY,
  player_id        VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  firebase_uid     VARCHAR(128) NULL,
  product_id       VARCHAR(96) NOT NULL,
  category         VARCHAR(48) NOT NULL,
  currency         VARCHAR(16) NOT NULL,
  amount_cents     BIGINT NOT NULL CHECK (amount_cents >= 0),
  provider         VARCHAR(32) NOT NULL,
  external_ref     VARCHAR(160) NULL,
  status           VARCHAR(24) NOT NULL CHECK (status IN ('pending', 'paid', 'delivered', 'refunded', 'cancelled')),
  rewards_granted  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS play_billing_transactions (
  tx_id             VARCHAR(128) PRIMARY KEY,
  purchase_token    TEXT NOT NULL UNIQUE,
  order_id          VARCHAR(128) NULL,
  player_id         VARCHAR(128) NOT NULL REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  product_id        VARCHAR(96) NOT NULL,
  package_name      VARCHAR(160) NOT NULL,
  status            VARCHAR(24) NOT NULL CHECK (status IN ('verified', 'acknowledged', 'consumed', 'delivered', 'refunded', 'rejected')),
  delivered         BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged      BOOLEAN NOT NULL DEFAULT FALSE,
  raw_metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monetization_receipt_refs (
  receipt_hash  VARCHAR(128) PRIMARY KEY,
  provider      VARCHAR(32) NOT NULL,
  player_id     VARCHAR(128) NULL REFERENCES player_accounts(player_id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. Seasonal Events, History, Threat Chronicles & World Boss Checkpoints
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seasonal_events (
  event_id      VARCHAR(64) PRIMARY KEY,
  runtime_json  JSONB NOT NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seasonal_event_history (
  occurrence_id  VARCHAR(96) PRIMARY KEY,
  event_id       VARCHAR(64) NOT NULL,
  payload_json   JSONB NOT NULL,
  recorded_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seasonal_event_audit (
  audit_id      VARCHAR(96) PRIMARY KEY,
  event_id      VARCHAR(64) NULL,
  actor_uid     VARCHAR(128) NULL,
  action        VARCHAR(64) NOT NULL,
  payload_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_threat_chronicles (
  player_id    VARCHAR(128) PRIMARY KEY REFERENCES player_accounts(player_id) ON DELETE CASCADE,
  state_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_boss_state (
  boss_id      VARCHAR(64) PRIMARY KEY,
  hp           BIGINT NOT NULL CHECK (hp >= 0),
  max_hp       BIGINT NOT NULL CHECK (max_hp > 0),
  respawn_at   TIMESTAMPTZ NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 8. Administration, Moderation & Audit Logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_bans (
  player_id   VARCHAR(128) PRIMARY KEY,
  reason      VARCHAR(280) NOT NULL DEFAULT '',
  banned_by   VARCHAR(128) NOT NULL,
  banned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_mutes (
  player_id   VARCHAR(128) PRIMARY KEY,
  until_at    TIMESTAMPTZ NOT NULL,
  reason      VARCHAR(280) NOT NULL DEFAULT '',
  muted_by    VARCHAR(128) NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  log_id       VARCHAR(96) PRIMARY KEY,
  admin_uid    VARCHAR(128) NOT NULL,
  admin_label  VARCHAR(120) NOT NULL DEFAULT 'Administrador',
  action       VARCHAR(80) NOT NULL,
  target       VARCHAR(160) NOT NULL DEFAULT '-',
  details      VARCHAR(500) NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_time
  ON admin_audit_logs (created_at DESC);

-- -----------------------------------------------------------------------------
-- 9. Supabase RLS Lock-Down (Backend-only authoritative access)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'schema_migrations', 'migration_batches', 'player_accounts', 'player_wallets',
    'player_bag_items', 'player_equipment_items', 'player_unlocked_recipes',
    'player_daily_stock_usage', 'player_buyback_buffer', 'idempotency_keys',
    'market_transactions', 'player_dragon_eggs', 'player_egg_incubation_missions',
    'player_dragons', 'player_dragon_achievements', 'dragon_combat_audit_log',
    'player_heroes', 'player_world_progress', 'player_campaign_progress',
    'player_progression_claims', 'player_battle_pass', 'player_match_history',
    'premium_catalog_products', 'premium_timed_offers', 'premium_packs',
    'premium_player_state', 'premium_diamond_ledger', 'payment_orders',
    'play_billing_transactions', 'monetization_receipt_refs', 'seasonal_events',
    'seasonal_event_history', 'seasonal_event_audit', 'player_threat_chronicles',
    'world_boss_state', 'admin_bans', 'admin_mutes', 'admin_audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

INSERT INTO schema_migrations (version)
VALUES ('001_supabase_postgres_schema')
ON CONFLICT (version) DO NOTHING;

COMMIT;
