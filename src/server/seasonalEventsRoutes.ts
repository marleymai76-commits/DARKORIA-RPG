import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  DEFAULT_EVENT_DURATION_DAYS,
  SEASONAL_EVENTS_CATALOG,
  type SeasonalEventsServerState,
  activateSeasonalEvent,
  createInitialSeasonalEventsState,
  deactivateSeasonalEvent,
  renewSeasonalEvent,
  scheduleSeasonalEvent,
  tickSeasonalEvents,
  updateSeasonalEventConfig,
} from '../data/seasonalEventsCatalog.ts';

const PRIMARY_ADMIN_EMAIL = 'marleymai76@gmail.com';
const STORE_FILE_PATH = path.resolve(process.cwd(), '.data', 'seasonal-events.json');

interface DecodedToken {
  uid: string;
  email?: string;
  admin?: boolean;
}

export function registerSeasonalEventsRoutes(
  app: Express,
  deps: { verifyFirebaseIdToken: (idToken: string) => Promise<DecodedToken | null> }
): void {
  function loadState(): SeasonalEventsServerState {
    try {
      if (fs.existsSync(STORE_FILE_PATH)) {
        const raw = fs.readFileSync(STORE_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as SeasonalEventsServerState;
        if (parsed && typeof parsed === 'object' && parsed.events) {
          const base = createInitialSeasonalEventsState();
          return tickSeasonalEvents({
            ...base,
            ...parsed,
            events: { ...base.events, ...parsed.events },
            history: Array.isArray(parsed.history) ? parsed.history : [],
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          });
        }
      }
    } catch {
      // Fallback cleanly to empty safe state
    }
    return createInitialSeasonalEventsState();
  }

  let state: SeasonalEventsServerState = loadState();

  function persistState(next: SeasonalEventsServerState): void {
    state = next;
    try {
      const dir = path.dirname(STORE_FILE_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(STORE_FILE_PATH, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only filesystems
    }
  }

  function syncTick(): void {
    const ticked = tickSeasonalEvents(state, Date.now());
    if (ticked !== state) {
      persistState(ticked);
    }
  }

  // Automatic server-side expiration & scheduling ticker (every 60s)
  const ticker = setInterval(syncTick, 60_000);
  if (typeof ticker.unref === 'function') ticker.unref();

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
    if (email !== PRIMARY_ADMIN_EMAIL && !decoded.admin) {
      res.status(403).json({ error: 'Acesso restrito a administradores autorizados.' });
      return null;
    }
    return decoded;
  }

  // Public read-only endpoint for Crônicas das Ameaças (only active events, server clock!)
  app.get('/api/seasonal-events/active', (_req: Request, res: Response) => {
    syncTick();
    const active = SEASONAL_EVENTS_CATALOG.filter((def) => state.events[def.id]?.status === 'active').map(
      (def) => ({
        ...def,
        runtime: state.events[def.id],
      })
    );
    res.json({ serverNowMs: Date.now(), activeEvents: active });
  });

  // Admin: full catalog + runtime + history + audit logs
  app.get('/api/admin/seasonal-events', async (req: Request, res: Response) => {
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
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    syncTick();
    const durationDays = Number(req.body?.durationDays) || DEFAULT_EVENT_DURATION_DAYS;
    const result = activateSeasonalEvent(
      state,
      String(req.params.eventId),
      admin.email || admin.uid,
      Date.now(),
      durationDays
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state);
    res.json({ ok: true, serverNowMs: Date.now(), state });
  });

  app.post('/api/admin/seasonal-events/:eventId/deactivate', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    syncTick();
    const result = deactivateSeasonalEvent(
      state,
      String(req.params.eventId),
      admin.email || admin.uid,
      Date.now(),
      typeof req.body?.reason === 'string' ? req.body.reason : undefined
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state);
    res.json({ ok: true, serverNowMs: Date.now(), state });
  });

  app.post('/api/admin/seasonal-events/:eventId/renew', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    syncTick();
    const extraDays = Number(req.body?.extraDays) || DEFAULT_EVENT_DURATION_DAYS;
    const result = renewSeasonalEvent(
      state,
      String(req.params.eventId),
      admin.email || admin.uid,
      Date.now(),
      extraDays
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state);
    res.json({ ok: true, serverNowMs: Date.now(), state });
  });

  app.post('/api/admin/seasonal-events/:eventId/schedule', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    syncTick();
    const startAtMs = Number(req.body?.startAtMs);
    const durationDays = Number(req.body?.durationDays) || DEFAULT_EVENT_DURATION_DAYS;
    const result = scheduleSeasonalEvent(
      state,
      String(req.params.eventId),
      admin.email || admin.uid,
      startAtMs,
      durationDays,
      Date.now()
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state);
    res.json({ ok: true, serverNowMs: Date.now(), state });
  });

  app.patch('/api/admin/seasonal-events/:eventId/config', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    syncTick();
    const result = updateSeasonalEventConfig(
      state,
      String(req.params.eventId),
      admin.email || admin.uid,
      {
        customDescription: req.body?.customDescription,
        durationDays: Number(req.body?.durationDays),
      },
      Date.now()
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    persistState(result.state);
    res.json({ ok: true, serverNowMs: Date.now(), state });
  });
}
