import * as archiverNs from 'archiver';
import type { Archiver } from 'archiver';
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import type { RealtimeAdminSnapshot } from '../multiplayer/realtimeServer.ts';
import { hasAdminEmailsConfigured, isAdminEmail } from './adminAuth.ts';
import {
  isIncomingAuthoritative,
  mergeEntriesById,
  resolveIncomingSavedAt,
  stateFileSavedAt,
  type SnapshotRestoreMeta,
} from './snapshotMerge.ts';


export interface AdminAuditEntry {
  id: string;
  timestamp: string;
  adminEmail: string;
  adminUid: string;
  action: string;
  target: string;
  details: string;
}

export interface BannedPlayerRecord {
  playerId: string;
  reason: string;
  bannedBy: string;
  bannedAt: string;
}

export interface MutedPlayerRecord {
  playerId: string;
  untilMs: number;
  reason: string;
  mutedBy: string;
  mutedAt: string;
}

export interface UnlockGrantRecord {
  id: string;
  playerId: string;
  targetUid: string;
  heroId?: string;
  dragonId?: string;
  grantedBy: string;
  grantedAt: string;
  claimedAt?: string;
}

interface PersistedAdminState {
  auditLogs: AdminAuditEntry[];
  bannedPlayers: BannedPlayerRecord[];
  mutedPlayers: MutedPlayerRecord[];
  unlockGrants: UnlockGrantRecord[];
  /** Idade do estado p/ mescla de snapshot (A1); legado usa mtime. */
  savedAt?: number;
}

const UNLOCKABLE_HERO_IDS = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
const UNLOCKABLE_DRAGON_IDS = ['ignar', 'glacius', 'noxar', 'sylvara', 'aetherion'];

export interface AdminRouteDeps {
  projectRoot: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  verifyFirebaseIdToken: (
    idToken: string
  ) => Promise<{ uid: string; email?: string; emailVerified?: boolean } | null>;
  getRealtimeAdminSnapshot: () => RealtimeAdminSnapshot;
  broadcastAnnouncement: (
    text: string,
    adminEmail: string
  ) => { id: string; text: string; sentTo: number; timestamp: number };
  kickClient: (target: { clientId?: string; playerId?: string; reason?: string }) => number;
  deleteChatMessage: (messageId: string) => boolean;
  /** Chamado quando concessões mudam, para persistir no snapshot autoritativo (Postgres). */
  onUnlockGrantsChanged?: () => void;
  /** Registra o desbloqueio também no ledger autoritativo do servidor. */
  applyUnlockToLedger?: (params: { playerId: string; heroId?: string; dragonId?: string }) => void;
  setPlayerWalletBalances?: (params: {
    playerId: string;
    coins?: number;
    crystals?: number;
  }) => { coins: number; crystals: number } | null;
}

const MAX_AUDIT_LOGS = 500;
const SAFE_PLAYER_ID_RE = /^[a-zA-Z0-9_\-:.]{2,128}$/;

// Explicit allowlist for source code backup ZIP (never includes node_modules, .git, dist, .env*, or secret keys)
const BACKUP_ALLOWLIST: readonly string[] = [
  'src',
  'public',
  'server.ts',
  'firestore.rules',
  'firestore.indexes.json',
  'firebase-blueprint.json',
  'firebase-applet-config.json',
  'package.json',
  'bun.lock',
  'eslint.config.mjs',
  'index.html',
  'tsconfig.json',
  'vite.config.ts',
  'netlify.toml',
  'vercel.json',
  'metadata.json',
  'security_spec.md',
  '.env.example',
];

const EXCLUDED_NAMES: ReadonlySet<string> = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.data',
  '.darkoria_admin_state.json',
  '.darkoria_server_state.json',
  'darkoria-server-state.json',
  'darkoria-premium-economy.json',
  'play_billing_ledger.json',
  'seasonal-events.json',
  'referral-state.json',
  'session.secret',
]);

function isExcludedRelativePath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/');
  const parts = normalized.split('/');
  const configuredDataDir = process.env.DARKORIA_DATA_DIR?.trim();
  const configuredDataBase = configuredDataDir ? path.basename(path.resolve(configuredDataDir)) : '';
  for (const part of parts) {
    if (!part) continue;
    if (EXCLUDED_NAMES.has(part)) return true;
    if (configuredDataBase && part === configuredDataBase) return true;
    if (part.startsWith('.env') && part !== '.env.example') return true;
    if (part.startsWith('.security_backup') || part === '.mode_fix_backup' || (part.startsWith('.world_') && part.endsWith('_backup'))) {
      return true;
    }
    const lower = part.toLowerCase();
    if (
      lower.endsWith('.pem') ||
      lower.endsWith('.key') ||
      lower.endsWith('.p12') ||
      lower.endsWith('.jks') ||
      lower.endsWith('.secret') ||
      lower.endsWith('.tmp')
    ) {
      return true;
    }
  }
  return false;
}

function sanitize(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  return clean.length > 0 ? clean : fallback;
}

function formatDateTag(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export function createAdminController(deps: AdminRouteDeps) {
  if (!hasAdminEmailsConfigured()) {
    console.warn(
      '[admin] DARKORIA_ADMIN_EMAILS nao configurada: nenhum e-mail e admin ' +
        '(apenas documento admins/{uid} no Firestore). Configure no host para usar o painel.'
    );
  }
  const stateFilePath = path.resolve(deps.projectRoot, '.darkoria_admin_state.json');
  const adminDocCache = new Map<string, { allowed: boolean; expiresAt: number }>();

  let state: PersistedAdminState = {
    auditLogs: [],
    bannedPlayers: [],
    mutedPlayers: [],
    unlockGrants: [],
  };

  // Idade do estado local p/ decidir a mescla no boot (A1). Arquivo
  // legado sem savedAt usa o mtime; sem arquivo, 0 (snapshot manda).
  let stateSavedAt = 0;
  try {
    if (fs.existsSync(stateFilePath)) {
      const raw = JSON.parse(fs.readFileSync(stateFilePath, 'utf8')) as Partial<PersistedAdminState>;
      // Auditoria é newest-first: o teto guarda os MAIS NOVOS.
      if (Array.isArray(raw.auditLogs)) state.auditLogs = raw.auditLogs.slice(0, MAX_AUDIT_LOGS);
      if (Array.isArray(raw.bannedPlayers)) state.bannedPlayers = raw.bannedPlayers;
      if (Array.isArray(raw.mutedPlayers)) state.mutedPlayers = raw.mutedPlayers;
      if (Array.isArray(raw.unlockGrants)) state.unlockGrants = raw.unlockGrants;
      stateSavedAt = stateFileSavedAt(stateFilePath, raw.savedAt);
      state.savedAt = stateSavedAt || undefined;
    }
  } catch {
    // Keep clean in-memory state if file is unreadable
  }

  function persistState(preserveSavedAt = false): void {
    if (!preserveSavedAt) {
      stateSavedAt = Date.now();
      state.savedAt = stateSavedAt;
    }
    // O JSON local é efêmero no host gratuito: avisa o servidor para
    // gravar as concessões no snapshot do Postgres também.
    deps.onUnlockGrantsChanged?.();
    try {
      const resolved = path.resolve(stateFilePath);
      if (!resolved.startsWith(deps.projectRoot + path.sep)) return;
      const tmpPath = `${resolved}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, resolved);
    } catch (err) {
      console.error(
        '[adminRoutes] Failed to persist admin state file:',
        err instanceof Error ? err.message : err
      );
    }
  }

  function recordAudit(
    admin: { uid: string; email: string },
    action: string,
    target: string,
    details: string
  ): AdminAuditEntry {
    const entry: AdminAuditEntry = {
      id: `log_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      adminEmail: sanitize(admin.email, 120, 'admin'),
      adminUid: sanitize(admin.uid, 128),
      action: sanitize(action, 80, 'UNKNOWN'),
      target: sanitize(target, 120, '-'),
      details: sanitize(details, 400, ''),
    };
    state.auditLogs.unshift(entry);
    if (state.auditLogs.length > MAX_AUDIT_LOGS) {
      state.auditLogs.length = MAX_AUDIT_LOGS;
    }
    persistState();
    return entry;
  }

  function isPlayerBanned(playerId: string): { banned: boolean; reason?: string } | null {
    const found = state.bannedPlayers.find((b) => b.playerId === playerId);
    return found ? { banned: true, reason: found.reason } : null;
  }

  function isPlayerMuted(playerId: string): { muted: boolean; untilMs?: number } | null {
    const now = Date.now();
    const found = state.mutedPlayers.find((m) => m.playerId === playerId);
    if (!found) return null;
    if (found.untilMs <= now) {
      state.mutedPlayers = state.mutedPlayers.filter((m) => m.playerId !== playerId);
      persistState();
      return null;
    }
    return { muted: true, untilMs: found.untilMs };
  }

  async function checkFirestoreAdminDoc(uid: string, idToken: string): Promise<boolean> {
    if (!SAFE_PLAYER_ID_RE.test(uid)) return false;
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

  async function authenticateAdmin(
    req: Request
  ): Promise<
    | { ok: true; admin: { uid: string; email: string } }
    | { ok: false; status: number; error: string; message: string }
  > {
    const dedicated = String(req.headers['x-darkoria-firebase-id-token'] || '').trim();
    const authHeader = String(req.headers.authorization || '');
    const token = dedicated || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
    if (!token) {
      return { ok: false, status: 401, error: 'missing_token', message: 'Token de administrador ausente.' };
    }

    const decoded = await deps.verifyFirebaseIdToken(token);
    if (!decoded || !decoded.emailVerified || !decoded.email) {
      return { ok: false, status: 403, error: 'forbidden', message: 'Acesso negado: conta não verificada.' };
    }

    const normalizedEmail = decoded.email.trim().toLowerCase();
    // Admin só por DARKORIA_ADMIN_EMAILS (sem env = ninguém por e-mail)
    // ou pelo documento admins/{uid} no Firestore.
    let authorized = isAdminEmail(normalizedEmail);
    if (!authorized) {
      authorized = await checkFirestoreAdminDoc(decoded.uid, token);
    }

    if (!authorized) {
      return {
        ok: false,
        status: 403,
        error: 'not_admin',
        message: 'Acesso restrito exclusivamente ao administrador.',
      };
    }

    return { ok: true, admin: { uid: decoded.uid, email: normalizedEmail } };
  }

  async function requireAdmin(
    req: Request,
    res: Response
  ): Promise<{ uid: string; email: string } | null> {
    const result = await authenticateAdmin(req);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, message: result.message });
      return null;
    }
    return result.admin;
  }

  /** True somente para admin verificado no servidor (sem expor e-mail). */
  async function isAdminRequest(req: Request): Promise<boolean> {
    const result = await authenticateAdmin(req);
    return result.ok;
  }

  /** Identidade do admin verificado (p/ auditoria de ação sensível). */
  async function getAdminIdentity(
    req: Request
  ): Promise<{ uid: string; email: string } | null> {
    const result = await authenticateAdmin(req);
    return result.ok ? result.admin : null;
  }

  function addDirectoryToArchive(archive: Archiver, absDir: string, relBase: string): void {
    const resolvedDir = path.resolve(absDir);
    if (!resolvedDir.startsWith(deps.projectRoot + path.sep)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const relPath = path.posix.join(relBase, entry.name);
      if (isExcludedRelativePath(relPath)) continue;
      const fullPath = path.resolve(resolvedDir, entry.name);
      if (!fullPath.startsWith(deps.projectRoot + path.sep)) continue;
      if (entry.isDirectory()) {
        addDirectoryToArchive(archive, fullPath, relPath);
      } else if (entry.isFile()) {
        archive.file(fullPath, { name: relPath });
      }
    }
  }

  function mountRoutes(app: Express): void {
    app.get('/api/admin/me', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      res.json({
        ok: true,
        admin,
        stats: deps.getRealtimeAdminSnapshot(),
        banCount: state.bannedPlayers.length,
        muteCount: state.mutedPlayers.filter((m) => m.untilMs > Date.now()).length,
        auditCount: state.auditLogs.length,
      });
    });

    app.get('/api/admin/backup/source', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const filename = `darkoria-full-source-${formatDateTag()}.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');

      const createArchiver =
        ((archiverNs as unknown as { default?: (fmt: string, opts?: Record<string, unknown>) => Archiver }).default) ??
        (archiverNs as unknown as (fmt: string, opts?: Record<string, unknown>) => Archiver);
      const archive = createArchiver('zip', { zlib: { level: 6 } });
      archive.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ ok: false, error: 'backup_failed' });
        } else {
          res.end();
        }
      });

      archive.pipe(res);

      for (const item of BACKUP_ALLOWLIST) {
        if (isExcludedRelativePath(item)) continue;
        const fullPath = path.resolve(deps.projectRoot, item);
        if (!fullPath.startsWith(deps.projectRoot + path.sep)) continue;
        if (!fs.existsSync(fullPath)) continue;
        const stat = fs.lstatSync(fullPath);
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          addDirectoryToArchive(archive, fullPath, item);
        } else if (stat.isFile()) {
          archive.file(fullPath, { name: item });
        }
      }

      recordAudit(admin, 'BACKUP_SOURCE_ZIP', filename, 'Backup geral do código-fonte exportado.');
      await archive.finalize();
    });

    app.get('/api/admin/server-snapshot', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const live = deps.getRealtimeAdminSnapshot();
      recordAudit(
        admin,
        'BACKUP_SERVER_SNAPSHOT',
        'server-state',
        `Snapshot do servidor exportado (${live.onlineCount} online, ${state.bannedPlayers.length} bans).`
      );
      res.json({
        ok: true,
        exportedAt: new Date().toISOString(),
        live,
        bannedPlayers: state.bannedPlayers,
        mutedPlayers: state.mutedPlayers.filter((m) => m.untilMs > Date.now()),
        auditLogs: state.auditLogs,
      });
    });

    app.get('/api/admin/live', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const now = Date.now();
      state.mutedPlayers = state.mutedPlayers.filter((m) => m.untilMs > now);
      res.json({
        ok: true,
        live: deps.getRealtimeAdminSnapshot(),
        bannedPlayers: state.bannedPlayers,
        mutedPlayers: state.mutedPlayers,
      });
    });

    app.post('/api/admin/announce', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const text = sanitize(req.body?.text, 260, '');
      if (!text) {
        res.status(400).json({ ok: false, error: 'empty_announcement', message: 'Digite uma mensagem para o anúncio.' });
        return;
      }

      const result = deps.broadcastAnnouncement(text, admin.email);
      recordAudit(admin, 'GLOBAL_ANNOUNCEMENT', `online:${result.sentTo}`, text);
      res.json({ ok: true, announcement: result });
    });

    app.post('/api/admin/moderate/kick', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const clientId = sanitize(req.body?.clientId, 80, '');
      const playerId = sanitize(req.body?.playerId, 80, '');
      const reason = sanitize(req.body?.reason, 140, 'Desconectado pela administração.');
      if (!clientId && !playerId) {
        res.status(400).json({ ok: false, error: 'missing_target' });
        return;
      }

      const kicked = deps.kickClient({ clientId: clientId || undefined, playerId: playerId || undefined, reason });
      recordAudit(admin, 'PLAYER_KICK', playerId || clientId, `${kicked} sessão(ões) desconectada(s). Motivo: ${reason}`);
      res.json({ ok: true, kicked });
    });

    app.post('/api/admin/moderate/mute', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const playerId = sanitize(req.body?.playerId, 80, '');
      if (!playerId || !SAFE_PLAYER_ID_RE.test(playerId)) {
        res.status(400).json({ ok: false, error: 'invalid_player_id' });
        return;
      }
      const unmute = Boolean(req.body?.unmute);
      if (unmute) {
        state.mutedPlayers = state.mutedPlayers.filter((m) => m.playerId !== playerId);
        persistState();
        recordAudit(admin, 'PLAYER_UNMUTE', playerId, 'Silenciamento removido.');
        res.json({ ok: true, muted: false });
        return;
      }
      const minutes = Math.max(1, Math.min(10080, Math.round(Number(req.body?.durationMinutes) || 30)));
      const reason = sanitize(req.body?.reason, 140, 'Conduta imprópria no chat.');
      const untilMs = Date.now() + minutes * 60_000;
      state.mutedPlayers = state.mutedPlayers.filter((m) => m.playerId !== playerId);
      state.mutedPlayers.push({
        playerId,
        untilMs,
        reason,
        mutedBy: admin.email,
        mutedAt: new Date().toISOString(),
      });
      persistState();
      recordAudit(admin, 'PLAYER_MUTE', playerId, `Silenciado por ${minutes} min. Motivo: ${reason}`);
      res.json({ ok: true, muted: true, untilMs });
    });

    app.post('/api/admin/moderate/ban', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const playerId = sanitize(req.body?.playerId, 80, '');
      if (!playerId || !SAFE_PLAYER_ID_RE.test(playerId)) {
        res.status(400).json({ ok: false, error: 'invalid_player_id' });
        return;
      }
      const unban = Boolean(req.body?.unban);
      if (unban) {
        state.bannedPlayers = state.bannedPlayers.filter((b) => b.playerId !== playerId);
        persistState();
        recordAudit(admin, 'PLAYER_UNBAN', playerId, 'Banimento removido.');
        res.json({ ok: true, banned: false });
        return;
      }
      const reason = sanitize(req.body?.reason, 140, 'Violação dos termos do jogo.');
      state.bannedPlayers = state.bannedPlayers.filter((b) => b.playerId !== playerId);
      state.bannedPlayers.push({
        playerId,
        reason,
        bannedBy: admin.email,
        bannedAt: new Date().toISOString(),
      });
      persistState();
      const kicked = deps.kickClient({ playerId, reason: `Conta banida: ${reason}` });
      recordAudit(admin, 'PLAYER_BAN', playerId, `Banido (${kicked} desconectado). Motivo: ${reason}`);
      res.json({ ok: true, banned: true, kicked });
    });

    app.post('/api/admin/moderate/chat-delete', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const messageId = sanitize(req.body?.messageId, 120, '');
      if (!messageId) {
        res.status(400).json({ ok: false, error: 'missing_message_id' });
        return;
      }
      const removed = deps.deleteChatMessage(messageId);
      if (removed) {
        recordAudit(admin, 'CHAT_DELETE', messageId, 'Mensagem removida do chat.');
      }
      res.json({ ok: true, removed });
    });

    app.post('/api/admin/audit', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const action = sanitize(req.body?.action, 80, 'ADMIN_ACTION');
      const target = sanitize(req.body?.target, 120, '-');
      const details = sanitize(req.body?.details, 400, '');
      const entry = recordAudit(admin, action, target, details);
      res.json({ ok: true, entry });
    });

    app.post('/api/admin/economy/sync-wallet', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const playerId = sanitize(req.body?.playerId, 128, '');
      if (!playerId || !SAFE_PLAYER_ID_RE.test(playerId)) {
        res.status(400).json({ ok: false, error: 'invalid_player_id' });
        return;
      }

      const rawCoins = req.body?.coins;
      const rawCrystals = req.body?.crystals;
      const coins =
        rawCoins !== undefined && Number.isFinite(Number(rawCoins))
          ? Math.max(0, Math.min(10_000_000, Math.round(Number(rawCoins))))
          : undefined;
      const crystals =
        rawCrystals !== undefined && Number.isFinite(Number(rawCrystals))
          ? Math.max(0, Math.min(1_000_000, Math.round(Number(rawCrystals))))
          : undefined;

      const updated = deps.setPlayerWalletBalances?.({ playerId, coins, crystals }) ?? null;
      if (!updated) {
        res.status(400).json({ ok: false, error: 'wallet_sync_unavailable' });
        return;
      }

      recordAudit(
        admin,
        'ADMIN_WALLET_SYNC',
        playerId,
        `coins=${updated.coins}, crystals=${updated.crystals}`
      );
      res.json({ ok: true, serverBalances: updated });
    });

    // Desbloquear herói/dragão: SOMENTE admin (verificado no servidor).
    // Registra a concessão; o jogador aplica ao entrar (o Firestore não
    // deixa o admin gravar direto no documento de outro jogador).
    app.post('/api/admin/unlock', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const playerId = sanitize(req.body?.playerId, 128, '');
      const targetUid = sanitize(req.body?.targetUid, 128, '');
      const heroId = sanitize(req.body?.heroId, 32, '');
      const dragonId = sanitize(req.body?.dragonId, 32, '');
      if (!playerId || !SAFE_PLAYER_ID_RE.test(playerId) || !targetUid || !SAFE_PLAYER_ID_RE.test(targetUid)) {
        res.status(400).json({ ok: false, error: 'invalid_player_id', message: 'Jogador inválido.' });
        return;
      }
      if (heroId && !UNLOCKABLE_HERO_IDS.includes(heroId)) {
        res.status(400).json({ ok: false, error: 'invalid_hero', message: 'Herói inválido.' });
        return;
      }
      if (dragonId && !UNLOCKABLE_DRAGON_IDS.includes(dragonId)) {
        res.status(400).json({ ok: false, error: 'invalid_dragon', message: 'Dragão inválido.' });
        return;
      }
      if (!heroId && !dragonId) {
        res.status(400).json({ ok: false, error: 'missing_unlock', message: 'Informe o herói ou o dragão.' });
        return;
      }
      const grant: UnlockGrantRecord = {
        id: `grant_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        playerId,
        targetUid,
        ...(heroId ? { heroId } : {}),
        ...(dragonId ? { dragonId } : {}),
        grantedBy: admin.email,
        grantedAt: new Date().toISOString(),
      };
      state.unlockGrants.push(grant);
      deps.applyUnlockToLedger?.({ playerId, heroId: heroId || undefined, dragonId: dragonId || undefined });
      persistState();
      recordAudit(admin, heroId ? 'PLAYER_UNLOCK_HERO' : 'PLAYER_UNLOCK_DRAGON', playerId, `Desbloqueou ${heroId || dragonId}.`);
      res.json({ ok: true, grant, message: 'Desbloqueio registrado pelo administrador.' });
    });

    // Jogador logado busca concessões feitas pelo admin para ele aplicar.
    app.get('/api/player/unlock-grants', async (req, res) => {
      const authHeader = String(req.headers.authorization || '');
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const decoded = token ? await deps.verifyFirebaseIdToken(token) : null;
      if (!decoded || !decoded.emailVerified) {
        res.status(401).json({ ok: false, error: 'unauthorized' });
        return;
      }
      const playerId = sanitize(String(req.query.playerId || ''), 128, '');
      if (!playerId || !SAFE_PLAYER_ID_RE.test(playerId)) {
        res.status(400).json({ ok: false, error: 'invalid_player_id' });
        return;
      }
      const grants = state.unlockGrants.filter((g) => g.playerId === playerId && g.targetUid === decoded.uid && !g.claimedAt);
      res.json({ ok: true, grants });
    });

    app.post('/api/player/unlock-grants/claim', async (req, res) => {
      const authHeader = String(req.headers.authorization || '');
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const decoded = token ? await deps.verifyFirebaseIdToken(token) : null;
      if (!decoded || !decoded.emailVerified) {
        res.status(401).json({ ok: false, error: 'unauthorized' });
        return;
      }
      const playerId = sanitize(req.body?.playerId, 128, '');
      const grantIds = Array.isArray(req.body?.grantIds) ? req.body.grantIds.map(String) : [];
      let claimed = 0;
      for (const grant of state.unlockGrants) {
        if (grant.playerId === playerId && grant.targetUid === decoded.uid && grantIds.includes(grant.id) && !grant.claimedAt) {
          grant.claimedAt = new Date().toISOString();
          claimed += 1;
        }
      }
      if (claimed > 0) persistState();
      res.json({ ok: true, claimed });
    });

    app.get('/api/admin/logs', async (req, res) => {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const limit = Math.max(1, Math.min(500, Math.round(Number(req.query.limit) || 150)));
      res.json({ ok: true, logs: state.auditLogs.slice(0, limit) });
    });
  }

  /** Concessões para o snapshot autoritativo (Postgres), sem o JSON efêmero. */
  function getUnlockGrantsSnapshot(): UnlockGrantRecord[] {
    return state.unlockGrants.map((g) => ({ ...g }));
  }

  /** Restaura concessões do snapshot, unindo por id (nunca apaga pendente). */
  function restoreUnlockGrants(grants: unknown): void {
    if (!Array.isArray(grants)) return;
    const byId = new Map(state.unlockGrants.map((g) => [g.id, g]));
    for (const raw of grants) {
      if (!raw || typeof raw !== 'object') continue;
      const g = raw as Partial<UnlockGrantRecord>;
      if (
        typeof g.id !== 'string' ||
        typeof g.playerId !== 'string' ||
        typeof g.targetUid !== 'string'
      ) {
        continue;
      }
      const existing = byId.get(g.id);
      if (existing) {
        if (!existing.claimedAt && typeof g.claimedAt === 'string') {
          existing.claimedAt = g.claimedAt;
        }
        continue;
      }
      const record: UnlockGrantRecord = {
        id: g.id.slice(0, 128),
        playerId: g.playerId.slice(0, 128),
        targetUid: g.targetUid.slice(0, 128),
        ...(typeof g.heroId === 'string' && UNLOCKABLE_HERO_IDS.includes(g.heroId)
          ? { heroId: g.heroId }
          : {}),
        ...(typeof g.dragonId === 'string' && UNLOCKABLE_DRAGON_IDS.includes(g.dragonId)
          ? { dragonId: g.dragonId }
          : {}),
        grantedBy: typeof g.grantedBy === 'string' ? g.grantedBy.slice(0, 120) : 'admin',
        grantedAt: typeof g.grantedAt === 'string' ? g.grantedAt : new Date().toISOString(),
        ...(typeof g.claimedAt === 'string' ? { claimedAt: g.claimedAt } : {}),
      };
      state.unlockGrants.push(record);
      byId.set(record.id, record);
    }
  }

  /** Bans/mutes/auditoria para o snapshot autoritativo (Postgres). */
  function getSnapshotState(): unknown {
    return {
      auditLogs: state.auditLogs,
      bannedPlayers: state.bannedPlayers,
      mutedPlayers: state.mutedPlayers,
      savedAt: stateSavedAt || undefined,
    };
  }

  /**
   * Mescla bans/mutes/auditoria por idade (A1): o lado mais novo manda
   * em ban/mute — inclusive na AUSÊNCIA, para unban/unmute propagar e
   * snapshot velho não ressuscitar banimento removido. Auditoria é
   * união por id mantendo os registros mais novos dentro do teto.
   */
  function restoreSnapshotState(raw: unknown, meta?: SnapshotRestoreMeta): void {
    if (!raw || typeof raw !== 'object') return;
    const incoming = raw as Partial<PersistedAdminState>;
    const incomingSavedAt = resolveIncomingSavedAt(raw, meta);
    const localHasData =
      state.bannedPlayers.length > 0 ||
      state.mutedPlayers.length > 0 ||
      state.auditLogs.length > 0;
    const authoritative = isIncomingAuthoritative(
      incomingSavedAt,
      stateSavedAt,
      localHasData
    );
    if (authoritative) {
      if (Array.isArray(incoming.bannedPlayers)) {
        const seen = new Set<string>();
        state.bannedPlayers = incoming.bannedPlayers.filter((b) => {
          if (!b || typeof b.playerId !== 'string' || seen.has(b.playerId)) return false;
          seen.add(b.playerId);
          return true;
        });
      }
      if (Array.isArray(incoming.mutedPlayers)) {
        const seen = new Set<string>();
        state.mutedPlayers = incoming.mutedPlayers.filter((m) => {
          if (!m || typeof m.playerId !== 'string' || seen.has(m.playerId)) return false;
          seen.add(m.playerId);
          return true;
        });
      }
    }
    // Lado velho: ban/mute dele NÃO entra (poderia ressuscitar unban).
    if (Array.isArray(incoming.auditLogs)) {
      state.auditLogs = mergeEntriesById(state.auditLogs, incoming.auditLogs, {
        cap: MAX_AUDIT_LOGS,
        keyOf: (a) => (a && typeof a.id === 'string' ? a.id : ''),
        timeOf: (a) => Date.parse(a?.timestamp ?? '') || 0,
      });
    }
    stateSavedAt = Math.max(stateSavedAt, incomingSavedAt);
    state.savedAt = stateSavedAt || undefined;
    persistState(true);
  }

  return {
    mountRoutes,
    isAdminRequest,
    getAdminIdentity,
    isPlayerBanned,
    isPlayerMuted,
    recordAudit,
    getUnlockGrantsSnapshot,
    restoreUnlockGrants,
    getSnapshotState,
    restoreSnapshotState,
  };
}
