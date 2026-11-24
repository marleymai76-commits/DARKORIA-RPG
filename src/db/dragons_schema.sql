-- =============================================================================
-- DARKORIA — O Legado dos Cinco Dragões (PostgreSQL Persistence Schema)
-- Arquitetura sem Firebase, preparada para Colyseus + PostgreSQL.
-- Propriedade estritamente isolada por player_id para evitar duplicação/trapaças.
-- =============================================================================

CREATE TABLE IF NOT EXISTS player_dragon_resources (
  player_id VARCHAR(64) PRIMARY KEY,
  elemental_essence INTEGER NOT NULL DEFAULT 0 CHECK (elemental_essence >= 0),
  ancestral_fragments INTEGER NOT NULL DEFAULT 0 CHECK (ancestral_fragments >= 0),
  active_dragon_id VARCHAR(24) NULL CHECK (
    active_dragon_id IS NULL OR active_dragon_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')
  ),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_dragon_eggs (
  player_id VARCHAR(64) NOT NULL,
  egg_id VARCHAR(24) NOT NULL CHECK (egg_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')),
  region_id VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'not_found' CHECK (status IN ('not_found', 'found', 'hatched')),
  clues_found SMALLINT[] NOT NULL DEFAULT '{}',
  dungeon_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_defeated BOOLEAN NOT NULL DEFAULT FALSE,
  incubation_progress INTEGER NOT NULL DEFAULT 0 CHECK (incubation_progress >= 0),
  incubation_required INTEGER NOT NULL CHECK (incubation_required > 0),
  is_incubating BOOLEAN NOT NULL DEFAULT FALSE,
  ownership_signature VARCHAR(64) NULL,
  found_at TIMESTAMPTZ NULL,
  hatched_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, egg_id)
);

CREATE TABLE IF NOT EXISTS player_egg_incubation_missions (
  player_id VARCHAR(64) NOT NULL,
  egg_id VARCHAR(24) NOT NULL,
  mission_id VARCHAR(64) NOT NULL,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('kills', 'matches', 'bosses')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  target INTEGER NOT NULL CHECK (target > 0),
  energy_reward INTEGER NOT NULL CHECK (energy_reward > 0),
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  claimed_at TIMESTAMPTZ NULL,
  PRIMARY KEY (player_id, egg_id, mission_id),
  FOREIGN KEY (player_id, egg_id) REFERENCES player_dragon_eggs (player_id, egg_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS player_dragons (
  player_id VARCHAR(64) NOT NULL,
  dragon_id VARCHAR(24) NOT NULL CHECK (dragon_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')),
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  level SMALLINT NOT NULL DEFAULT 1 CHECK (level >= 1 AND level <= 50),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  evolution_stage VARCHAR(16) NOT NULL DEFAULT 'filhote'
    CHECK (evolution_stage IN ('filhote', 'jovem', 'adulto', 'ancestral', 'lendario')),
  training_attack SMALLINT NOT NULL DEFAULT 0 CHECK (training_attack >= 0 AND training_attack <= 20),
  training_resistance SMALLINT NOT NULL DEFAULT 0 CHECK (training_resistance >= 0 AND training_resistance <= 20),
  training_speed SMALLINT NOT NULL DEFAULT 0 CHECK (training_speed >= 0 AND training_speed <= 20),
  training_elemental SMALLINT NOT NULL DEFAULT 0 CHECK (training_elemental >= 0 AND training_elemental <= 20),
  total_kills_assisted INTEGER NOT NULL DEFAULT 0 CHECK (total_kills_assisted >= 0),
  ownership_signature VARCHAR(64) NULL,
  hatched_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, dragon_id)
);

CREATE TABLE IF NOT EXISTS player_dragon_achievements (
  player_id VARCHAR(64) NOT NULL,
  achievement_id VARCHAR(64) NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (player_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS dragon_combat_audit_log (
  audit_id BIGSERIAL PRIMARY KEY,
  player_id VARCHAR(64) NOT NULL,
  dragon_id VARCHAR(24) NOT NULL CHECK (dragon_id IN ('ignar', 'glacius', 'noxar', 'sylvara', 'aetherion')),
  event_type VARCHAR(24) NOT NULL CHECK (event_type IN ('hatch', 'evolve', 'train', 'skill_cast')),
  dragon_level SMALLINT NOT NULL CHECK (dragon_level >= 1 AND dragon_level <= 50),
  detail_code VARCHAR(48) NOT NULL,
  signature VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dragon_eggs_owner ON player_dragon_eggs (player_id, status);
CREATE INDEX IF NOT EXISTS idx_dragons_owner_level ON player_dragons (player_id, level DESC);
CREATE INDEX IF NOT EXISTS idx_dragon_audit_owner ON dragon_combat_audit_log (player_id, created_at DESC);
