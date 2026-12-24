-- =============================================================================
-- DARKORIA — Migração 002: estado autoritativo mínimo em PostgreSQL
-- Executada automaticamente na inicialização do servidor quando DATABASE_URL
-- existe (src/server/db/authoritativeStateStore.ts). Idempotente: pode rodar
-- quantas vezes for, inclusive manualmente no SQL Editor do Neon/Supabase.
-- Sem DATABASE_URL, nada disto roda e o servidor segue no JSON efêmero atual.
-- Guia passo a passo: docs/BANCO-DE-DADOS.md
-- =============================================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(64) PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fonte da verdade na reinicialização: snapshot completo do estado do
-- servidor (saldo/inventário/loja, resgates, evolução, campanha, ovos,
-- vínculos de identidade e chaves de idempotência).
CREATE TABLE IF NOT EXISTS darkoria_state_snapshot (
  id         VARCHAR(32) PRIMARY KEY CHECK (id = 'main'),
  state      JSONB NOT NULL,
  revision   BIGINT NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Espelho normalizado por jogador (saldo + mochila + estoque diário da loja),
-- para consulta/auditoria e futura migração relacional completa (schema 001).
CREATE TABLE IF NOT EXISTS darkoria_player_wallets (
  player_id             VARCHAR(128) PRIMARY KEY,
  coins                 BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0),
  crystals              BIGINT NOT NULL DEFAULT 0 CHECK (crystals >= 0),
  essences              BIGINT NOT NULL DEFAULT 0 CHECK (essences >= 0),
  fragments             BIGINT NOT NULL DEFAULT 0 CHECK (fragments >= 0),
  bag                   JSONB NOT NULL DEFAULT '{}'::jsonb,
  unlocked_recipes      JSONB NOT NULL DEFAULT '[]'::jsonb,
  daily_stock_date      VARCHAR(10) NOT NULL DEFAULT '',
  daily_stock_purchased JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_daily_reward_date VARCHAR(10) NULL,
  daily_reward_streak   INTEGER NOT NULL DEFAULT 0 CHECK (daily_reward_streak >= 0),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Anti-duplo-resgate / anti-dupla-compra: a PK rejeita chave repetida
-- mesmo depois de o servidor reiniciar.
CREATE TABLE IF NOT EXISTS darkoria_idempotency_keys (
  key_id     VARCHAR(160) PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_darkoria_idempotency_created
  ON darkoria_idempotency_keys (created_at);

INSERT INTO schema_migrations (version) VALUES ('002_authoritative_state')
ON CONFLICT (version) DO NOTHING;
