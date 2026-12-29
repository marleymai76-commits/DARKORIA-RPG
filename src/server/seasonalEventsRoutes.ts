import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { isAdminEmail } from './adminAuth.ts';
import {
  mergeEntriesById,
  resolveIncomingSavedAt,
  type SnapshotRestoreMeta,
} from './snapshotMerge.ts';
import {
  DEFAULT_EVENT_DURATION_DAYS,
  SEASONAL_EVENTS_CATALOG,
  type SeasonalEventsServerState,
  activateSeasonalEvent,
  createInitialSeasonalEventsState,
  deactivateSeasonalEvent,
  normalizeSeasonalEventsState,
  renewSeasonalEvent,
  scheduleSeasonalEvent,
  tickSeasonalEvents,
  updateSeasonalEventConfig,
} from '../data/seasonalEventsCatalog.ts';
import {
  type ActiveSeasonalEventPayload,
  type SeasonalEventsBroadcastPayload,
  extractActiveSeasonalEventsFromState,
} from '../data/globalEventLocations.ts';

export type { SeasonalEventsBroadcastPayload };

const LEGACY_STORE_FILE_PATH = path.resolve(process.cwd(), '.data', 'seasonal-events.json');
function resolveDefaultStoreFilePath(): string {
  const dataDir = process.env.DARKORIA_DATA_DIR?.trim();
  if (dataDir) return path.resolve(dataDir, 'seasonal-events.json');
  return LEGACY_STORE_FILE_PATH;
}
const SAFE_UID_RE = /^[a-zA-Z0-9_\-:.]{2,128}$/;

interface DecodedToken {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  admin?: boolean;
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return null;
  const v = val as Record<string, unknown>;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return String(v.stringValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('arrayValue' in v) {
    const arr = v.arrayValue as { values?: unknown[] } | undefined;
    return Array.isArray(arr?.values) ? arr.values.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const mp = v.mapValue as { fields?: Record<string, unknown> } | undefined;
    const out: Record<string, unknown> = {};
    if (mp?.fields && typeof mp.fields === 'object') {
      for (const [k, fv] of Object.entries(mp.fields)) {
        out[k] = decodeFirestoreValue(fv);
      }
    }
    return out;
  }
  return null;
}

export function registerSeasonalEventsRoutes(
  app: Express,
  deps: {
    verifyFirebaseIdToken: (idToken: string) => Promise<DecodedToken | null>;
    storeFilePath?: string;
    firebaseProjectId?: string;
    firestoreDatabaseId?: string;
    onSeasonalEventsChanged?: (payload: SeasonalEventsBroadcastPayload) => void;
  }
): {
  getActiveSnapshot: () => SeasonalEventsBroadcastPayload;
  runSyncTick: (nowMs?: number) => boolean;
  waitForReady: () => Promise<void>;
  dispose: () => void;
  getSnapshotState: () => unknown;
  restoreSnapshotState: (raw: unknown, meta?: SnapshotRestoreMeta) => void;
} {
  const storeFilePath = deps.storeFilePath ?? resolveDefaultStoreFilePath();
  const adminDocCache = new Map<string, { allowed: boolean; expiresAt: number }>();

  function readStateFromFile(targetPath: string): SeasonalEventsServerState | null {
    try {
      if (!fs.existsSync(targetPath)) return null;
      const raw = fs.readFileSync(targetPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SeasonalEventsServerState>;
      if (parsed && typeof parsed === 'object' && parsed.events) {
        return tickSeasonalEvents(normalizeSeasonalEventsState(parsed));
      }
    } catch {
      // Fallback cleanly if file is unreadable or corrupt
    }
    return null;
  }

  let loadedFromDisk = false;
  function loadState(): SeasonalEventsServerState {
    const primary = readStateFromFile(storeFilePath);
    if (primary) {
      loadedFromDisk = true;
      return primary;
    }
    if (!deps.storeFilePath && storeFilePath !== LEGACY_STORE_FILE_PATH) {
      const legacy = readStateFromFile(LEGACY_STORE_FILE_PATH);
      if (legacy) {
        loadedFromDisk = true;
        return legacy;
      }
    }
    return createInitialSeasonalEventsState();
  }

  let state: SeasonalEventsServerState = loadState();
  // Estado inicial sem arquivo (host reiniciou e perdeu o JSON): o
  // updatedAtMs dele é "agora", mas ele não sabe de nada — snapshot do
  // Postgres/Firestore manda. Já estado carregado do disco ou mutado
  // (ex.: admin desativou o evento) nunca é sobrescrito por snapshot
  // mais velho: evento desativado não ressuscita.
  let stateIsPristine = !loadedFromDisk;

  function writeDiskSnapshot(next: SeasonalEventsServerState): void {
    try {
      const dir = path.dirname(storeFilePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${storeFilePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, storeFilePath);
    } catch {
      // Non-fatal in read-only filesystems
    }
  }

  async function bootstrapFromFirestore(): Promise<void> {
    if (!deps.firebaseProjectId) return;
    const dbId = encodeURIComponent(deps.firestoreDatabaseId || '(default)');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(deps.firebaseProjectId)}/databases/${dbId}/documents/seasonalEvents/global`;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const rawDoc = (await res.json()) as { fields?: Record<string, unknown> };
      if (!rawDoc?.fields) return;
      const decoded = decodeFirestoreValue({ mapValue: { fields: rawDoc.fields } }) as Partial<SeasonalEventsServerState>;
      if (!decoded || typeof decoded !== 'object' || !decoded.events) return;
      const remoteUpdatedAt = typeof decoded.updatedAtMs === 'number' ? decoded.updatedAtMs : 0;
      if (remoteUpdatedAt > state.updatedAtMs || stateIsPristine) {
        const normalized = tickSeasonalEvents(normalizeSeasonalEventsState({
          ...decoded,
          auditLogs: state.auditLogs,
        }));
        state = normalized;
        stateIsPristine = false;
        writeDiskSnapshot(state);
        deps.onSeasonalEventsChanged?.(buildBroadcastPayload('snapshot', null, Date.now()));
      }
    } catch {
      // Firestore unavailable or unprovisioned during unit tests; keep safe state
    }
  }

  const readyPromise = bootstrapFromFirestore();

  function buildActiveEvents(nowMs = Date.now()): ActiveSeasonalEventPayload[] {
    return extractActiveSeasonalEventsFromState(state, SEASONAL_EVENTS_CATALOG, nowMs);
  }

  function buildBroadcastPayload(
    changeKind: SeasonalEventsBroadcastPayload['changeKind'],
    changedEventId: string | null,
    nowMs = Date.now()
  ): SeasonalEventsBroadcastPayload {
    return {
      serverNowMs: nowMs,
      updatedAtMs: state.updatedAtMs,
      activeEvents: buildActiveEvents(nowMs),
      changeKind,
      changedEventId,
    };
  }

  function persistState(
    next: SeasonalEventsServerState,
    broadcastKind?: SeasonalEventsBroadcastPayload['changeKind'],
    changedEventId: string | null = null,
    nowMs = Date.now()
  ): void {
    state = next;
    stateIsPristine = false;
    writeDiskSnapshot(state);
    if (broadcastKind) {
      deps.onSeasonalEventsChanged?.(buildBroadcastPayload(broadcastKind, changedEventId, nowMs));
    }
  }

  function syncTick(nowMs = Date.now()): boolean {
    const prev = state;
    const ticked = tickSeasonalEvents(state, nowMs);
    if (ticked !== prev) {
      const expiredDef = SEASONAL_EVENTS_CATALOG.find(
        (d) => prev.events[d.id]?.status === 'active' && ticked.events[d.id]?.status !== 'active'
      );
      const activatedDef = SEASONAL_EVENTS_CATALOG.find(
        (d) => prev.events[d.id]?.status !== 'active' && ticked.events[d.id]?.status === 'active'
      );
      const kind: SeasonalEventsBroadcastPayload['changeKind'] = activatedDef ? 'activated' : 'expired';
      const changedId = activatedDef?.id ?? expiredDef?.id ?? null;
      persistState(ticked, kind, changedId, nowMs);
      return true;
    }
    return false;
  }

  // Automatic server-side expiration & scheduling ticker (every 60s)
  const ticker = setInterval(() => {
    syncTick();
  }, 60_000);
  if (typeof ticker.unref === 'function') ticker.unref();

  async function checkFirestoreAdminDoc(uid: string, idToken: string): Promise<boolean> {
    if (!deps.firebaseProjectId || !SAFE_UID_RE.test(uid)) return false;
    const cached = adminDocCache.get(uid);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.allowed;
    }
    const dbId = encodeURIComponent(deps.firestoreDatabaseId || '(default)');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(deps.firebaseProjectId)}/databases/${dbId}/documents/admins/${encodeURIComponent(uid)}`;
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const allowed = res.status === 200;
      adminDocCache.set(uid, { allowed, expiresAt: Date.now() + 60_000 });
      return allowed;
    } catch {
      return false;
    }
  }

  async function requireAdmin(req: Request, res: Response): Promise<DecodedToken | null> {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Token de autenticação ausente.' });
      return null;
    }
    const decoded = await deps.verifyFirebaseIdToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'Sessão inválida ou expirada.' });
      return null;
    }
    const email = (decoded.email || '').toLowerCase();
    const isPrimary = isAdminEmail(email) && decoded.emailVerified === true;
    const isExplicitAdmin = Boolean(decoded.admin) || isPrimary || (await checkFirestoreAdminDoc(decoded.uid, token));
    if (!isExplicitAdmin) {
      res.status(403).json({ error: 'Acesso restrito a administradores autorizados.' });
      return null;
    }
    return decoded;
  }

  // Public read-only endpoint for Crônicas das Ameaças & global sync bootstrap (only active events, server clock!)
  app.get('/api/seasonal-events/active', async (_req: Request, res: Response) => {
    await readyPromise;
    syncTick();
    const nowMs = Date.now();
    res.json({
      serverNowMs: nowMs,
      updatedAtMs: state.updatedAtMs,
      activeEvents: buildActiveEvents(nowMs),
    });
  });

  // Public read-only endpoint for closed seasonal event occurrences history
  app.get('/api/seasonal-events/history', async (_req: Request, res: Response) => {
    await readyPromise;
    syncTick();
    res.json({
      serverNowMs: Date.now(),
      updatedAtMs: state.updatedAtMs,
      history: state.history.slice(0, 60),
    });
  });

  // Admin: full catalog + runtime + history + audit logs
  app.get('/api/admin/seasonal-events', async (req: Request, res: Response) => {
    await readyPromise;
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    syncTick();
    res.json({
      serverNowMs: Date.now(),
      catalog: SEASONAL_EVENTS_CATALOG,
      state,
    });
  });

  app.post('/api/admin/seasonal-events/:eventId/activate', async (req: Request, res: Response) => {
    await readyPromise;
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const nowMs = Date.now();
    syncTick(nowMs);
    const durationDays = Number(req.body?.durationDays) || DEFAULT_EVENT_DURATION_DAYS;
    const eventId = String(req.params.eventId);
    const result = activateSeasonalEvent(
      state,
      eventId,
      admin.email || admin.uid,
      nowMs,
      durationDays
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state, 'activated', eventId, nowMs);
    res.json({ ok: true, serverNowMs: nowMs, state });
  });

  app.post('/api/admin/seasonal-events/:eventId/deactivate', async (req: Request, res: Response) => {
    await readyPromise;
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const nowMs = Date.now();
    syncTick(nowMs);
    const eventId = String(req.params.eventId);
    const result = deactivateSeasonalEvent(
      state,
      eventId,
      admin.email || admin.uid,
      nowMs,
      typeof req.body?.reason === 'string' ? req.body.reason : undefined
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state, 'deactivated', eventId, nowMs);
    res.json({ ok: true, serverNowMs: nowMs, state });
  });

  app.post('/api/admin/seasonal-events/:eventId/renew', async (req: Request, res: Response) => {
    await readyPromise;
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const nowMs = Date.now();
    syncTick(nowMs);
    const extraDays = Number(req.body?.extraDays) || DEFAULT_EVENT_DURATION_DAYS;
    const eventId = String(req.params.eventId);
    const result = renewSeasonalEvent(
      state,
      eventId,
      admin.email || admin.uid,
      nowMs,
      extraDays
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state, 'renewed', eventId, nowMs);
    res.json({ ok: true, serverNowMs: nowMs, state });
  });

  app.post('/api/admin/seasonal-events/:eventId/schedule', async (req: Request, res: Response) => {
    await readyPromise;
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const nowMs = Date.now();
    syncTick(nowMs);
    const startAtMs = Number(req.body?.startAtMs);
    const durationDays = Number(req.body?.durationDays) || DEFAULT_EVENT_DURATION_DAYS;
    const result = scheduleSeasonalEvent(
      state,
      String(req.params.eventId),
      admin.email || admin.uid,
      startAtMs,
      durationDays,
      nowMs
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state, undefined, null, nowMs);
    res.json({ ok: true, serverNowMs: nowMs, state });
  });

  app.patch('/api/admin/seasonal-events/:eventId/config', async (req: Request, res: Response) => {
    await readyPromise;
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const nowMs = Date.now();
    syncTick(nowMs);
    const eventId = String(req.params.eventId);
    const result = updateSeasonalEventConfig(
      state,
      eventId,
      admin.email || admin.uid,
      {
        customDescription: req.body?.customDescription,
        durationDays: Number(req.body?.durationDays),
      },
      nowMs
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state, 'config_updated', eventId, nowMs);
    res.json({ ok: true, serverNowMs: nowMs, state });
  });

  return {
    getActiveSnapshot: () => {
      syncTick();
      return buildBroadcastPayload('snapshot', null, Date.now());
    },
    runSyncTick: syncTick,
    waitForReady: () => readyPromise,
    dispose: () => clearInterval(ticker),
    getSnapshotState: () => state,
    restoreSnapshotState: (raw, meta) => {
      if (!raw || typeof raw !== 'object') return;
      const incoming = raw as Partial<SeasonalEventsServerState>;
      if (!incoming.events) return;
      const incomingUpdatedAt =
        typeof incoming.updatedAtMs === 'number' && Number.isFinite(incoming.updatedAtMs)
          ? incoming.updatedAtMs
          : resolveIncomingSavedAt(raw, meta);
      // Só adota se for mais novo que o local, ou se o local é o estado
      // inicial vazio (host que reiniciou). "Tudo inativo" NÃO basta:
      // evento desativado pelo admin também fica tudo inativo, e um
      // snapshot velho ressuscitaria o evento.
      if (incomingUpdatedAt > state.updatedAtMs || stateIsPristine) {
        const mergedAudit = mergeEntriesById(
          state.auditLogs,
          Array.isArray(incoming.auditLogs) ? incoming.auditLogs : [],
          {
            cap: 250,
            keyOf: (entry) => String(entry?.id ?? ''),
            timeOf: (entry) => entry?.timestampMs ?? 0,
          }
        );
        state = tickSeasonalEvents(
          normalizeSeasonalEventsState({
            ...incoming,
            auditLogs: mergedAudit,
            updatedAtMs: incomingUpdatedAt || state.updatedAtMs,
          })
        );
        stateIsPristine = false;
        writeDiskSnapshot(state);
      }
    },
  };
}
