import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { FieldValue, serverTimestamp } from 'firebase/firestore';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import {
  DAY_MS,
  MAX_CONCURRENT_SEASONAL_EVENTS,
  SEASONAL_EVENTS_CATALOG,
  activateSeasonalEvent,
  createInitialSeasonalEventsState,
} from '../data/seasonalEventsCatalog.ts';
import {
  type ActiveSeasonalEventPayload,
  SEASONAL_ELEMENT_THEMES,
  type SeasonalEventsBroadcastPayload,
  buildLocationsForSeasonalEvent,
  clusterMapMarkers,
  computeActiveSeasonalEventModifiers,
  evaluateEventThreatScopeForLocation,
  formatCompactBadgeCountdown,
  getCompassBearingForCoords,
  getMarkerCategoryForEvent,
  getRegionalEventGuidance,
  getSeasonalEventPresentation,
  prioritizeEventsForLocation,
} from '../data/globalEventLocations.ts';
import { HERO_MAP } from '../data/heroes.ts';
import { DarkoriaEngine } from '../game/engine.ts';
import { createDefaultProfile } from '../services/storage.ts';
import { attachRealtimeMultiplayerServer } from '../multiplayer/realtimeServer.ts';
import { registerSeasonalEventsRoutes } from '../server/seasonalEventsRoutes.ts';
import { stripUndefinedDeep } from '../services/firebase.ts';
import {
  evaluateWorldAlertCandidate,
  globalSeasonalEventsSync,
} from '../services/globalEventsSync.ts';

interface WsClientHelper {
  ws: WebSocket;
  messages: Array<Record<string, unknown>>;
  nextMessageOfType: (type: string, timeoutMs?: number) => Promise<Record<string, unknown>>;
  close: () => Promise<void>;
}

function connectWsClient(url: string): Promise<WsClientHelper> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages: Array<Record<string, unknown>> = [];
    const waiters: Array<{
      type: string;
      resolve: (msg: Record<string, unknown>) => void;
      reject: (err: Error) => void;
      timer: NodeJS.Timeout;
    }> = [];

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
        const msgType = typeof parsed.type === 'string' ? parsed.type : '';
        const waiterIdx = waiters.findIndex((w) => w.type === msgType);
        if (waiterIdx >= 0) {
          const [waiter] = waiters.splice(waiterIdx, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(parsed);
        } else {
          messages.push(parsed);
        }
      } catch {
        // ignore malformed frames in test helper
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        messages,
        nextMessageOfType: (type: string, timeoutMs = 4000) => {
          const existingIdx = messages.findIndex((m) => m.type === type);
          if (existingIdx >= 0) {
            const [found] = messages.splice(existingIdx, 1);
            return Promise.resolve(found);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              const idx = waiters.findIndex((w) => w.resolve === res);
              if (idx >= 0) waiters.splice(idx, 1);
              rej(new Error(`Timeout waiting for WS message "${type}"`));
            }, timeoutMs);
            waiters.push({ type, resolve: res, reject: rej, timer });
          });
        },
        close: () =>
          new Promise<void>((res) => {
            if (ws.readyState === WebSocket.CLOSED) {
              res();
              return;
            }
            ws.once('close', () => res());
            ws.close();
          }),
      });
    });

    ws.once('error', (err) => reject(err));
  });
}

describe('DARKORIA Global Seasonal Events Sync & Visual Indicators', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  async function createTestServer() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-events-test-'));
    const storeFilePath = path.join(tmpDir, 'seasonal-events.json');

    const app = express();
    app.use(express.json());
    const httpServer = http.createServer(app);

    let seasonalHandle: ReturnType<typeof registerSeasonalEventsRoutes> | null = null;

    const realtime = attachRealtimeMultiplayerServer(httpServer, {
      getSeasonalEventsSnapshot: () =>
        seasonalHandle
          ? seasonalHandle.getActiveSnapshot()
          : {
              serverNowMs: Date.now(),
              activeEvents: [],
              changeKind: 'snapshot',
              changedEventId: null,
            },
    });

    seasonalHandle = registerSeasonalEventsRoutes(app, {
      verifyFirebaseIdToken: async (token) => {
        if (token === 'admin-token') {
          return { uid: 'admin_1', email: 'admin-teste@darkoria.example', admin: true };
        }
        return null;
      },
      storeFilePath,
      onSeasonalEventsChanged: (payload) => {
        realtime.broadcastSeasonalEvents(payload);
      },
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });

    const address = httpServer.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind ephemeral test port');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const wsUrl = `ws://127.0.0.1:${address.port}/ws/multiplayer`;

    cleanups.push(async () => {
      seasonalHandle?.dispose();
      realtime.close();
      await new Promise<void>((res) => httpServer.close(() => res()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    return { baseUrl, wsUrl, seasonalHandle };
  }

  it('syncs admin activation to multiple players in different maps, handles late-joiners/reconnects, clustering, limit, deactivation, and expiration', async () => {
    const { baseUrl, wsUrl, seasonalHandle } = await createTestServer();

    const playerA = await connectWsClient(wsUrl);
    const playerB = await connectWsClient(wsUrl);
    cleanups.push(() => playerA.close(), () => playerB.close());

    // Authenticate Player A & Player B
    playerA.ws.send(
      JSON.stringify({
        type: 'auth',
        playerId: 'player_alpha_01',
        playerName: 'Kael',
        heroId: 'kael',
      })
    );
    const welcomeA = await playerA.nextMessageOfType('welcome');
    expect((welcomeA.seasonalEvents as SeasonalEventsBroadcastPayload).activeEvents).toEqual([]);

    playerB.ws.send(
      JSON.stringify({
        type: 'auth',
        playerId: 'player_bravo_02',
        playerName: 'Lunara',
        heroId: 'lunara',
      })
    );
    const welcomeB = await playerB.nextMessageOfType('welcome');
    expect((welcomeB.seasonalEvents as SeasonalEventsBroadcastPayload).activeEvents).toEqual([]);

    // Place Player A at (0,0) and Player B at (-2,1)
    playerA.ws.send(JSON.stringify({ type: 'join_map', x: 0, y: 0 }));
    playerB.ws.send(JSON.stringify({ type: 'join_map', x: -2, y: 1 }));
    await playerA.nextMessageOfType('map_players_snapshot');
    await playerB.nextMessageOfType('map_players_snapshot');

    // 1. Admin activates Invasão das Chamas -> both players immediately receive WS broadcast
    const act1 = await fetch(`${baseUrl}/api/admin/seasonal-events/invasao_das_chamas/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ durationDays: 30 }),
    });
    expect(act1.status).toBe(200);

    const [updA1, updB1] = await Promise.all([
      playerA.nextMessageOfType('seasonal_events_update'),
      playerB.nextMessageOfType('seasonal_events_update'),
    ]);

    const activeA1 = updA1.activeEvents as ActiveSeasonalEventPayload[];
    const activeB1 = updB1.activeEvents as ActiveSeasonalEventPayload[];
    expect(activeA1).toHaveLength(1);
    expect(activeB1).toHaveLength(1);
    expect(activeA1[0].id).toBe('invasao_das_chamas');
    expect(activeB1[0].id).toBe('invasao_das_chamas');
    expect(buildLocationsForSeasonalEvent(activeA1[0]).length).toBeGreaterThan(0);

    // 2. One-time world alert deduplication across map transition & reconnect
    const occ1 = activeA1[0].runtime.currentOccurrenceId!;
    expect(occ1).toBeTruthy();

    const playerASeen = new Set<string>();
    const firstAlert = evaluateWorldAlertCandidate(
      activeA1,
      playerASeen,
      updA1.serverNowMs as number
    );
    expect(firstAlert?.id).toBe('invasao_das_chamas');

    // Mark seen, then Player A transitions to map (1,0) -> alert must NOT repeat
    playerASeen.add(occ1);
    playerA.ws.send(JSON.stringify({ type: 'join_map', x: 1, y: 0 }));
    await playerA.nextMessageOfType('map_players_snapshot');
    expect(
      evaluateWorldAlertCandidate(activeA1, playerASeen, updA1.serverNowMs as number)
    ).toBeNull();

    // 3. Late-joiner Player C receives active event automatically inside welcome
    const playerC = await connectWsClient(wsUrl);
    cleanups.push(() => playerC.close());
    playerC.ws.send(
      JSON.stringify({
        type: 'auth',
        playerId: 'player_charlie_03',
        playerName: 'Morvan',
        heroId: 'morvan',
      })
    );
    const welcomeC = await playerC.nextMessageOfType('welcome');
    const cPayload = welcomeC.seasonalEvents as SeasonalEventsBroadcastPayload;
    expect(cPayload.activeEvents).toHaveLength(1);
    expect(cPayload.activeEvents[0].id).toBe('invasao_das_chamas');

    // Player B disconnects & reconnects -> recovers active event without repeating seen alert
    const playerBSeen = new Set<string>([occ1]);
    await playerB.close();
    const playerBReconnected = await connectWsClient(wsUrl);
    cleanups.push(() => playerBReconnected.close());
    playerBReconnected.ws.send(
      JSON.stringify({
        type: 'auth',
        playerId: 'player_bravo_02',
        playerName: 'Lunara',
        heroId: 'lunara',
      })
    );
    const welcomeB2 = await playerBReconnected.nextMessageOfType('welcome');
    const b2Payload = welcomeB2.seasonalEvents as SeasonalEventsBroadcastPayload;
    expect(b2Payload.activeEvents).toHaveLength(1);
    expect(
      evaluateWorldAlertCandidate(b2Payload.activeEvents, playerBSeen, b2Payload.serverNowMs)
    ).toBeNull();

    // 4. Simultaneous events (up to MAX_CONCURRENT_SEASONAL_EVENTS = 4) & tile clustering on 0,0
    for (const evId of ['torneio_dos_campeoes', 'festival_dos_reinos', 'despertar_dos_dragoes']) {
      const res = await fetch(`${baseUrl}/api/admin/seasonal-events/${evId}/activate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({ durationDays: 30 }),
      });
      expect(res.status).toBe(200);
      await Promise.all([
        playerA.nextMessageOfType('seasonal_events_update'),
        playerBReconnected.nextMessageOfType('seasonal_events_update'),
        playerC.nextMessageOfType('seasonal_events_update'),
      ]);
    }

    // 5th concurrent activation must be blocked by MAX_CONCURRENT_SEASONAL_EVENTS (4)
    const overflowRes = await fetch(`${baseUrl}/api/admin/seasonal-events/a_grande_nevasca/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ durationDays: 30 }),
    });
    expect(overflowRes.status).toBe(400);
    const overflowBody = (await overflowRes.json()) as { error: string };
    expect(overflowBody.error).toContain(String(MAX_CONCURRENT_SEASONAL_EVENTS));

    // Verify clustering at (0,0): torneio_dos_campeoes, festival_dos_reinos, despertar_dos_dragoes all include 0,0
    const activeSnapshot = seasonalHandle.getActiveSnapshot();
    expect(activeSnapshot.activeEvents).toHaveLength(MAX_CONCURRENT_SEASONAL_EVENTS);
    const clusters = clusterMapMarkers(activeSnapshot.activeEvents);
    const centerCluster = clusters.get('0,0');
    expect(centerCluster).toBeDefined();
    expect(centerCluster!.events.map((e) => e.id).sort()).toEqual([
      'despertar_dos_dragoes',
      'festival_dos_reinos',
      'torneio_dos_campeoes',
    ]);

    // 5. Manual deactivation removes active event globally and preserves history
    const deactRes = await fetch(
      `${baseUrl}/api/admin/seasonal-events/torneio_dos_campeoes/deactivate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({ reason: 'Fim do ciclo competitivo' }),
      }
    );
    expect(deactRes.status).toBe(200);
    const [afterDeactA, afterDeactB, afterDeactC] = await Promise.all([
      playerA.nextMessageOfType('seasonal_events_update'),
      playerBReconnected.nextMessageOfType('seasonal_events_update'),
      playerC.nextMessageOfType('seasonal_events_update'),
    ]);
    expect((afterDeactA.activeEvents as ActiveSeasonalEventPayload[]).length).toBe(3);
    expect((afterDeactB.activeEvents as ActiveSeasonalEventPayload[]).length).toBe(3);
    expect(
      (afterDeactC.activeEvents as ActiveSeasonalEventPayload[]).some(
        (e) => e.id === 'torneio_dos_campeoes'
      )
    ).toBe(false);

    // 6. Automatic expiration after 30 days clears all remaining events and records history
    const expiredChanged = seasonalHandle.runSyncTick(Date.now() + 31 * DAY_MS);
    expect(expiredChanged).toBe(true);
    const [afterExpireA, afterExpireB] = await Promise.all([
      playerA.nextMessageOfType('seasonal_events_update'),
      playerBReconnected.nextMessageOfType('seasonal_events_update'),
    ]);
    expect((afterExpireA.activeEvents as ActiveSeasonalEventPayload[])).toEqual([]);
    expect((afterExpireB.activeEvents as ActiveSeasonalEventPayload[])).toEqual([]);

    const histRes = await fetch(`${baseUrl}/api/seasonal-events/history`);
    expect(histRes.status).toBe(200);
    const histBody = (await histRes.json()) as {
      history: Array<{ eventId: string; closureReason: string }>;
    };
    expect(histBody.history.length).toBe(4);
    expect(
      histBody.history.find((h) => h.eventId === 'torneio_dos_campeoes')?.closureReason
    ).toBe('DESATIVAÇÃO MANUAL');
    expect(
      histBody.history.find((h) => h.eventId === 'invasao_das_chamas')?.closureReason
    ).toBe('EXPIRAÇÃO AUTOMÁTICA');
  });

  it('assigns valid 7x7 map coordinates and unique thematic marker categories to all 12 seasonal events', () => {
    const categories = new Set<string>();
    for (const def of SEASONAL_EVENTS_CATALOG) {
      const cat = getMarkerCategoryForEvent(def.id);
      categories.add(cat);
      const locs = buildLocationsForSeasonalEvent({ ...def, runtime: { status: 'active' } });
      expect(locs.length).toBeGreaterThan(0);
      for (const loc of locs) {
        expect(loc.coords.x).toBeGreaterThanOrEqual(-3);
        expect(loc.coords.x).toBeLessThanOrEqual(3);
        expect(loc.coords.y).toBeGreaterThanOrEqual(-3);
        expect(loc.coords.y).toBeLessThanOrEqual(3);
      }
    }
    expect(categories.size).toBe(12);
  });

  it('computes non-spoiling regional guidance and compass bearing only inside affected regions/sectors', () => {
    const flamesDef = SEASONAL_EVENTS_CATALOG.find((e) => e.id === 'invasao_das_chamas')!;
    const activeFlames: ActiveSeasonalEventPayload = {
      ...flamesDef,
      runtime: {
        eventId: flamesDef.id,
        status: 'active',
        customDescription: flamesDef.description,
        durationDays: 30,
        startedAtMs: 1000,
        endsAtMs: 1000 + 30 * DAY_MS,
        scheduledStartAtMs: null,
        scheduledEndAtMs: null,
        currentOccurrenceId: 'occ_flames_1',
        activatedBy: 'admin',
        activationCount: 1,
      },
    };

    // Unrelated map & biome (0,0 darkoria_bastion) -> no regional local guidance clutter
    expect(getRegionalEventGuidance([activeFlames], { x: 0, y: 0 }, 'bastilha_hub')).toEqual([]);

    // Inside volcanic biome but adjacent to event sector (-2,0 -> nearest -1,0 is 1 sector East)
    const nearby = getRegionalEventGuidance([activeFlames], { x: -2, y: 0 }, 'ignar_volcanic');
    expect(nearby).toHaveLength(1);
    expect(nearby[0].inCurrentSector).toBe(false);
    expect(nearby[0].targetLocation.coordsKey).toBe('-1,0');
    expect(nearby[0].sectorDistance).toBe(1);
    expect(nearby[0].compassLabel).toBe('L');

    // Directly inside active sector (-1,0) -> marked AQUI
    const inside = getRegionalEventGuidance([activeFlames], { x: -1, y: 0 }, 'ignar_volcanic');
    expect(inside).toHaveLength(1);
    expect(inside[0].inCurrentSector).toBe(true);
    expect(inside[0].compassLabel).toBe('AQUI');
    expect(inside[0].sectorDistance).toBe(0);

    // Compass bearing North (+y) and East (+x)
    expect(getCompassBearingForCoords({ x: 0, y: 0 }, { x: 0, y: 2 }).compassLabel).toBe('N');
    expect(getCompassBearingForCoords({ x: 0, y: 0 }, { x: 2, y: 0 }).compassLabel).toBe('L');
  });

  it('recognizes Fenda das Cinzas Eternas (2,-3) as local threat for Invasao das Chamas and prioritizes local events above global ones', () => {
    const now = Date.now();
    let state = createInitialSeasonalEventsState(now);
    state = activateSeasonalEvent(
      state,
      'festival_dos_reinos',
      'admin',
      now,
      30
    ).state;
    state = activateSeasonalEvent(
      state,
      'invasao_das_chamas',
      'admin',
      now - 1000,
      30
    ).state;

    const festival = {
      ...SEASONAL_EVENTS_CATALOG.find((e) => e.id === 'festival_dos_reinos')!,
      runtime: state.events.festival_dos_reinos,
    };
    const flames = {
      ...SEASONAL_EVENTS_CATALOG.find((e) => e.id === 'invasao_das_chamas')!,
      runtime: state.events.invasao_das_chamas,
    };

    // Fenda das Cinzas Eternas [2,-3] must be marked as local threat even if Festival started more recently
    const scopeAtFenda = evaluateEventThreatScopeForLocation(
      flames,
      { x: 2, y: -3 },
      'ignar_volcanic'
    );
    expect(scopeAtFenda.scope).toBe('local');
    expect(scopeAtFenda.compassLabel).toBe('AQUI');
    expect(scopeAtFenda.targetLocation?.coordsKey).toBe('2,-3');
    expect(scopeAtFenda.targetLocation?.mapName).toBe('Fenda das Cinzas Eternas');

    const prioritizedAtFenda = prioritizeEventsForLocation(
      [festival, flames],
      { x: 2, y: -3 },
      'ignar_volcanic'
    );
    expect(prioritizedAtFenda[0].event.id).toBe('invasao_das_chamas');
    expect(prioritizedAtFenda[0].scope).toBe('local');

    // Map cluster includes 2,-3 so WorldMapModal shows the event at Fenda das Cinzas Eternas
    const clusters = clusterMapMarkers([flames]);
    expect(clusters.get('2,-3')?.primaryEvent.id).toBe('invasao_das_chamas');

    // Outside volcanic biome (e.g. Bastilha 0,0), Invasao das Chamas remains visible as global event
    const scopeAtHub = evaluateEventThreatScopeForLocation(
      flames,
      { x: 0, y: 0 },
      'bastilha_hub'
    );
    expect(scopeAtHub.scope).toBe('global');
    expect(scopeAtHub.targetLocation).not.toBeNull();
  });

  it('bootstraps active seasonal events from Firestore on cold start and rejects stale empty snapshots', async () => {
    const now = Date.now();
    const seeded = activateSeasonalEvent(
      createInitialSeasonalEventsState(now),
      'invasao_das_chamas',
      'admin-teste@darkoria.example',
      now,
      30
    ).state;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('firestore.googleapis.com')) {
        const flamesRt = seeded.events.invasao_das_chamas;
        return new Response(
          JSON.stringify({
            fields: {
              updatedAtMs: { integerValue: String(seeded.updatedAtMs) },
              events: {
                mapValue: {
                  fields: {
                    invasao_das_chamas: {
                      mapValue: {
                        fields: {
                          eventId: { stringValue: 'invasao_das_chamas' },
                          status: { stringValue: 'active' },
                          customDescription: { stringValue: flamesRt.customDescription },
                          durationDays: { integerValue: '30' },
                          startedAtMs: { integerValue: String(flamesRt.startedAtMs) },
                          endsAtMs: { integerValue: String(flamesRt.endsAtMs) },
                          scheduledStartAtMs: { nullValue: null },
                          scheduledEndAtMs: { nullValue: null },
                          currentOccurrenceId: { stringValue: flamesRt.currentOccurrenceId },
                          activatedBy: { stringValue: 'Administrador' },
                          activationCount: { integerValue: '1' },
                        },
                      },
                    },
                  },
                },
              },
              history: { arrayValue: {} },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-firestore-boot-'));
    const storeFilePath = path.join(tmpDir, 'seasonal-events.json');
    const app = express();
    app.use(express.json());
    const httpServer = http.createServer(app);

    const seasonalHandle = registerSeasonalEventsRoutes(app, {
      verifyFirebaseIdToken: async () => null,
      storeFilePath,
      firebaseProjectId: 'darkoria-test-proj',
      firestoreDatabaseId: '(default)',
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid port');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    cleanups.push(async () => {
      globalThis.fetch = originalFetch;
      seasonalHandle.dispose();
      await new Promise<void>((res) => httpServer.close(() => res()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    // Cold-start server has no disk file yet, but GET /api/seasonal-events/active awaits Firestore bootstrap
    const activeRes = await originalFetch(`${baseUrl}/api/seasonal-events/active`);
    expect(activeRes.status).toBe(200);
    const activeBody = (await activeRes.json()) as {
      activeEvents: ActiveSeasonalEventPayload[];
      updatedAtMs: number;
    };
    expect(activeBody.activeEvents).toHaveLength(1);
    expect(activeBody.activeEvents[0].id).toBe('invasao_das_chamas');

    // Client sync store applies newer Firestore state and refuses stale empty snapshot
    globalSeasonalEventsSync.applyStateSnapshot(seeded, now + 500, 'snapshot', null);
    expect(globalSeasonalEventsSync.getState().activeEvents.map((e) => e.id)).toEqual([
      'invasao_das_chamas',
    ]);

    const staleEmpty = createInitialSeasonalEventsState(now - 50_000);
    globalSeasonalEventsSync.applyStateSnapshot(staleEmpty, now, 'snapshot', null);
    expect(globalSeasonalEventsSync.getState().activeEvents.map((e) => e.id)).toEqual([
      'invasao_das_chamas',
    ]);
  });

  it('formats live compact badge countdown cleanly across minutes, hours, days, and FIM', () => {
    const base = 1_000_000;
    expect(formatCompactBadgeCountdown(base + (23 * 60 + 57) * 1000, base)).toBe('23:57');
    expect(formatCompactBadgeCountdown(base + (3 * 3600 + 5 * 60 + 9) * 1000, base)).toBe('03:05:09');
    expect(formatCompactBadgeCountdown(base + (29 * 86400 + 4 * 3600) * 1000, base)).toBe('29d 04h');
    expect(formatCompactBadgeCountdown(base - 1000, base)).toBe('FIM');
    expect(formatCompactBadgeCountdown(null, base)).toBe('ATIVO');
  });

  it('preserves Firestore FieldValue serverTimestamp instances inside stripUndefinedDeep', () => {
    const sentinel = serverTimestamp();
    const cleaned = stripUndefinedDeep({
      schemaVersion: 1,
      nested: { keep: 'ok', drop: undefined },
      updatedAt: sentinel,
    });
    expect(cleaned.updatedAt).toBe(sentinel);
    expect(cleaned.updatedAt instanceof FieldValue).toBe(true);
    expect('drop' in cleaned.nested).toBe(false);
    expect(cleaned.nested.keep).toBe('ok');
  });

  it('maps all 12 seasonal events to the 5 Darkoria elemental themes with HUD tags and CTA labels', () => {
    const validThemes = new Set(['fire', 'ice', 'shadow', 'nature', 'aether']);
    expect(SEASONAL_EVENTS_CATALOG).toHaveLength(12);
    for (const ev of SEASONAL_EVENTS_CATALOG) {
      const pres = getSeasonalEventPresentation(ev.id);
      expect(validThemes.has(pres.themeId)).toBe(true);
      expect(pres.tokens).toEqual(SEASONAL_ELEMENT_THEMES[pres.themeId]);
      expect(pres.tokens.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pres.hudTag.trim().length).toBeGreaterThan(0);
      expect(pres.actionLabel.trim().length).toBeGreaterThan(0);
    }

    const fallback = getSeasonalEventPresentation('unknown_event');
    expect(fallback.themeId).toBe('aether');
    expect(fallback.hudTag).toBe('EVENTO');
  });

  it('converts active seasonal events into capped gameplay modifiers and applies them to DarkoriaEngine', () => {
    const baseState = createInitialSeasonalEventsState(1_000);
    const active = activateSeasonalEvent(baseState, 'invasao_das_chamas', 'admin@darkoria.app', 1_000);
    const def = SEASONAL_EVENTS_CATALOG.find((e) => e.id === 'invasao_das_chamas')!;
    const payload: ActiveSeasonalEventPayload = {
      ...def,
      runtime: active.state.events.invasao_das_chamas,
    };

    const localMods = computeActiveSeasonalEventModifiers([payload], { x: -1, y: 0 }, 'ignar_volcanic');
    expect(localMods.xpMultiplier).toBe(1.25);
    expect(localMods.goldMultiplier).toBe(1.2);
    expect(localMods.localEventIds).toContain('invasao_das_chamas');

    const globalMods = computeActiveSeasonalEventModifiers([payload], { x: 0, y: 0 }, 'bastilha_hub');
    expect(globalMods.xpMultiplier).toBe(1.05);
    expect(globalMods.goldMultiplier).toBe(1.05);
    expect(globalMods.localEventIds).toHaveLength(0);

    const profile = createDefaultProfile();
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: { ...profile.settings, sfxEnabled: false, bgmEnabled: false },
    });
    engine.setActiveSeasonalEventModifiers(localMods);
    expect(engine.getSeasonalEventModifiers().xpMultiplier).toBe(1.25);
    expect(engine.worldNotice).toContain('Invasão das Chamas');
  });
});
