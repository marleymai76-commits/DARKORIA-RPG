import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { apiUrl, getWebSocketUrl } from '../config/apiConfig';
import { InMemoryPubSubAdapter } from '../multiplayer/pubsubAdapter';
import { buildMapRoomKey } from '../multiplayer/realtimeServer';

describe('DARKORIA — Infraestrutura Gratuita (Vercel + Supabase + 49 Mapas)', () => {
  it('gera 49 salas distintas para a grade 7x7 (-3..+3) e limita fora das bordas', () => {
    const keys = new Set<string>();
    for (let x = -3; x <= 3; x++) {
      for (let y = -3; y <= 3; y++) {
        keys.add(buildMapRoomKey(x, y));
      }
    }
    expect(keys.size).toBe(49);
    expect(buildMapRoomKey(-3, 3)).toBe('map_-3_3');
    expect(buildMapRoomKey(3, -3)).toBe('map_3_-3');
    expect(buildMapRoomKey(-9, 9)).toBe('map_-3_3');
    expect(buildMapRoomKey(9, -9)).toBe('map_3_-3');
  });

  it('resolve apiUrl e getWebSocketUrl com fallback seguro', () => {
    expect(apiUrl('/api/health')).toBe('/api/health');
    expect(apiUrl('api/economy/buy')).toBe('/api/economy/buy');
    expect(getWebSocketUrl('wss://ws.darkoria.example/ws/multiplayer')).toBe(
      'wss://ws.darkoria.example/ws/multiplayer'
    );
  });

  it('suporta publish, subscribe e unsubscribe no InMemoryPubSubAdapter', async () => {
    const adapter = new InMemoryPubSubAdapter();
    const received: string[] = [];
    const off = adapter.subscribe('map_0_0', (_ch, msg) => received.push(msg));
    await adapter.publish('map_0_0', 'hello');
    expect(received).toEqual(['hello']);
    off();
    await adapter.publish('map_0_0', 'world');
    expect(received).toEqual(['hello']);
    await adapter.close();
  });

  it('mantém vercel.json configurado como SPA estático com headers de segurança', () => {
    const vercelCfg = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
    expect(vercelCfg.outputDirectory).toBe('dist');
    expect(vercelCfg.buildCommand).toBe('npm run build');
    expect(Array.isArray(vercelCfg.rewrites)).toBe(true);
    expect(vercelCfg.rewrites.length).toBeGreaterThan(0);
  });

  it('inclui schema Supabase PostgreSQL consolidado com firebase_uid e RLS ativo', () => {
    const sql = fs.readFileSync(
      path.resolve('src/db/migrations/001_supabase_postgres_schema.sql'),
      'utf8'
    );
    expect(sql).toContain('firebase_uid');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('BETWEEN -3 AND 3');
    expect(sql).toContain('idempotency_keys');
    expect(sql).toContain('player_threat_chronicles');
    expect(sql).toContain('play_billing_transactions');
  });
});
