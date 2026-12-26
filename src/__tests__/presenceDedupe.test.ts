import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  dedupePresenceByPlayer,
  dedupedOnlineCount,
} from '../multiplayer/presence';

// Regressão (foto do dono, 2026-12-26): a tela Multiplayer Online mostrava
// "2 caçadores conectados" e listava o mesmo JMR duas vezes — a mesma conta
// com duas conexões (aba/aparelho ou sessão antiga) contava em dobro.
describe('DARKORIA — presença online sem duplicar a mesma conta', () => {
  it('mantém uma entrada por conta, a mais recente', () => {
    const deduped = dedupePresenceByPlayer([
      { playerId: 'jmr', clientId: 'c_old', powerScore: 8000, lastSeenAt: 1000 },
      { playerId: 'jmr', clientId: 'c_new', powerScore: 18796, lastSeenAt: 2000 },
      { playerId: 'outro', clientId: 'c_other', powerScore: 500, lastSeenAt: 1500 },
    ]);
    expect(deduped).toHaveLength(2);
    const jmr = deduped.find((p) => p.playerId === 'jmr');
    expect(jmr?.clientId).toBe('c_new');
    expect(jmr?.powerScore).toBe(18796);
  });

  it('sessão antiga que chega depois na lista não vence a mais recente', () => {
    const deduped = dedupePresenceByPlayer([
      { playerId: 'jmr', clientId: 'c_new', lastSeenAt: 5000 },
      { playerId: 'jmr', clientId: 'c_zombie', lastSeenAt: 1000 },
    ]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].clientId).toBe('c_new');
  });

  it('contador acompanha a deduplicação sem perder total de lista cortada', () => {
    // Foto do dono: servidor dizia 2, lista tinha o mesmo jogador 2 vezes.
    expect(dedupedOnlineCount(2, 2, 1)).toBe(1);
    // Lista cortada em 60 com 1 duplicado removido: total real continua.
    expect(dedupedOnlineCount(120, 60, 59)).toBe(119);
    expect(dedupedOnlineCount(3, 3, 3)).toBe(3);
  });

  it('servidor deduplica presença, contador e snapshot admin por conta', () => {
    const server = fs.readFileSync(
      path.resolve(__dirname, '../multiplayer/realtimeServer.ts'),
      'utf8'
    );
    expect(server).toContain('function dedupedOnlineClients()');
    expect(server).toContain('dedupePresenceByPlayer(');
    // Sessão zumbi sem sinal de vida não entra na presença.
    expect(server).toContain('now - c.lastSeenAt <= 45000');
    expect(server).toContain('for (const c of dedupedOnlineClients())');
    expect(server).toContain('onlineCount: serializePresence().onlineCount');
  });

  it('cliente deduplica a lista recebida no welcome e no presence_update', () => {
    const client = fs.readFileSync(
      path.resolve(__dirname, '../services/multiplayer.ts'),
      'utf8'
    );
    expect(client).toContain('dedupePresenceByPlayer(rawPresencePlayers)');
    expect(client).toContain('dedupePresenceByPlayer(rawPlayers)');
    expect(client).toContain('dedupedOnlineCount(');
  });
});
