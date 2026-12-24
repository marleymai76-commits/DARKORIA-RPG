import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AUTHORITATIVE_STATE_MIGRATION_SQL,
  AUTHORITATIVE_STATE_MIGRATION_VERSION,
  extractIdempotencyKeys,
  extractWalletMirrorRows,
  getDatabasePersistenceStatus,
  loadAuthoritativeState,
  runDatabaseMigrations,
  scheduleAuthoritativeStateSave,
} from '../server/db/authoritativeStateStore';

const originalDatabaseUrl = process.env.DATABASE_URL;

afterEach(() => {
  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
});

describe('DARKORIA — Banco de dados + economia autoritativa mínima', () => {
  it('migração é idempotente e cria snapshot, carteiras e idempotência', () => {
    expect(AUTHORITATIVE_STATE_MIGRATION_VERSION).toBe('002_authoritative_state');
    expect(AUTHORITATIVE_STATE_MIGRATION_SQL).toContain(
      'CREATE TABLE IF NOT EXISTS darkoria_state_snapshot'
    );
    expect(AUTHORITATIVE_STATE_MIGRATION_SQL).toContain(
      'CREATE TABLE IF NOT EXISTS darkoria_player_wallets'
    );
    expect(AUTHORITATIVE_STATE_MIGRATION_SQL).toContain(
      'CREATE TABLE IF NOT EXISTS darkoria_idempotency_keys'
    );
    expect(AUTHORITATIVE_STATE_MIGRATION_SQL).toContain('CHECK (coins >= 0)');
    expect(AUTHORITATIVE_STATE_MIGRATION_SQL).toContain('CHECK (crystals >= 0)');

    const sqlFile = fs.readFileSync(
      path.resolve('src/db/migrations/002_authoritative_state.sql'),
      'utf8'
    );
    expect(sqlFile).toContain('darkoria_state_snapshot');
    expect(sqlFile).toContain('ON CONFLICT (version) DO NOTHING');
  });

  it('sem DATABASE_URL é no-op e mantém o fallback JSON atual', async () => {
    delete process.env.DATABASE_URL;
    const status = await runDatabaseMigrations();
    expect(status.configured).toBe(false);
    expect(status.migrated).toBe(false);
    expect(getDatabasePersistenceStatus().configured).toBe(false);
    await expect(loadAuthoritativeState()).resolves.toBeNull();
    // Não lança nem tenta conectar.
    expect(() => scheduleAuthoritativeStateSave({ version: 1 })).not.toThrow();
  });

  it('extrai espelho de carteiras sanitizado do snapshot (saldo/inventário/loja)', () => {
    const rows = extractWalletMirrorRows({
      economyLedger: {
        player_1: {
          coins: 1234.9,
          crystals: -5,
          essences: 10,
          fragments: 2,
          bag: { pot_health: 3, mat_dark_ore: 0, lixo: 'x' },
          unlockedRecipes: ['recipe_a', 42],
          dailyStockDate: '2026-12-24',
          dailyStockPurchased: { pot_health: 2 },
          lastDailyRewardDate: '2026-12-24',
          dailyRewardStreak: 3,
        },
        quebrado: null,
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      playerId: 'player_1',
      coins: 1234,
      crystals: 0,
      essences: 10,
      fragments: 2,
      bag: { pot_health: 3 },
      unlockedRecipes: ['recipe_a'],
      dailyStockDate: '2026-12-24',
      dailyStockPurchased: { pot_health: 2 },
      lastDailyRewardDate: '2026-12-24',
      dailyRewardStreak: 3,
    });
    expect(extractWalletMirrorRows(null)).toEqual([]);
    expect(extractWalletMirrorRows({})).toEqual([]);
  });

  it('extrai só chaves de idempotência válidas (anti-duplo-resgate)', () => {
    expect(
      extractIdempotencyKeys({
        idempotencyKeys: ['chave-valida-1', 'curta', 123, 'outra-chave-valida'],
      })
    ).toEqual(['chave-valida-1', 'outra-chave-valida']);
    expect(extractIdempotencyKeys(null)).toEqual([]);
  });

  it('servidor liga migrações/snapshot na inicialização e no persist', () => {
    const server = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    expect(server).toContain('runDatabaseMigrations');
    expect(server).toContain('loadAuthoritativeState');
    expect(server).toContain('scheduleAuthoritativeStateSave');
    expect(server).toContain('flushAuthoritativeStateSave');
    expect(server).toContain('applyServerStateSnapshot');
    // Preço continua decidido pelo servidor a partir do catálogo.
    expect(server).toContain('const totalCost = item.price * qty');
    expect(server).toContain("error: 'insufficient_funds'");
    expect(server).toContain("error: 'duplicate_transaction'");
  });

  it('documenta o passo manual sem pedir segredo no chat', () => {
    const doc = fs.readFileSync(path.resolve('docs/BANCO-DE-DADOS.md'), 'utf8');
    expect(doc).toContain('DATABASE_URL');
    expect(doc).toContain('Neon');
    expect(doc).toContain('Supabase');
    expect(doc).toContain('Render');
    expect(doc).toContain('Nunca cole no chat');
  });
});
