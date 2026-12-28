import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  memoryLocalCache,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { normalizeBattlePassState } from '../data/battlePass';
import { DRAGON_EGGS } from '../data/dragons';
import { getEquippedTitle } from '../data/progression';
import {
  normalizeSeasonalEventsState,
  SEASONAL_EVENTS_CATALOG,
  type SeasonalEventAuditLog,
  type SeasonalEventOccurrence,
  type SeasonalEventRuntime,
  type SeasonalEventsServerState,
} from '../data/seasonalEventsCatalog';
import {
  GuildDoc,
  GuildMemberDoc,
  LeaderboardEntryDoc,
  WorldBossHistoryDoc,
} from '../types/multiplayer';
import { PlayerProfile } from '../types/game';
import { mergeProfileAchievements } from './profileMerge';
import {
  extractRemoteCoinBalance,
  extractRemoteDiamondBalance,
} from './currencySync';
import { getCombinedHeroCombatStats, normalizeEconomyState } from './storage';

import { getCanonicalAppUrl, OFFICIAL_APP_HOST } from '../config/appConfig';
import { apiUrl, isBackendConfigured } from '../config/apiConfig';

// No domínio oficial, o handler de autenticação é servido pelo próprio
// domínio (proxy /__/auth/* no vercel.json/netlify.toml). Com authDomain
// cross-domain (firebaseapp.com), o signInWithRedirect quebra no Chrome
// Android com armazenamento particionado ("falta do estado inicial").
// Nos demais domínios (localhost, AI Studio), mantém o authDomain padrão.
const isOfficialHost =
  typeof window !== 'undefined' &&
  window.location?.hostname?.toLowerCase() === OFFICIAL_APP_HOST;
const app = initializeApp(
  isOfficialHost ? { ...firebaseConfig, authDomain: OFFICIAL_APP_HOST } : firebaseConfig
);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

function createFirestoreInstance() {
  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (!isBrowser) {
    return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }
  try {
    const settings = {
      experimentalForceLongPolling: true,
      localCache: memoryLocalCache(),
    };
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const GOOGLE_DRIVE_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/drive.file',
];

// Strictly in-memory OAuth access token cache (never persisted to localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  if (code === 'unavailable') return true;
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('the operation could not be completed') ||
    msg.includes('network error')
  );
}

// Removed test/connection probe: firestore.rules denies /test/* by default.

export function computeHunterPowerScore(profile: PlayerProfile): number {
  const stats = getCombinedHeroCombatStats(profile, profile.selectedHeroId);
  const heroLevel = profile.heroLevels[profile.selectedHeroId] ?? 1;
  const dragonsAwakened = DRAGON_EGGS.filter(
    (d) => profile.campaign.dragons[d.id]?.unlocked
  ).length;
  const nightmarePoints = Math.max(
    0,
    Math.round(Number(profile.stats.nightmareRankingPoints) || 0)
  );
  const nightmareClears = Math.max(
    0,
    Math.round(Number(profile.stats.nightmareClears) || 0)
  );
  const raw =
    stats.maxHp * 1.15 +
    stats.damage * 14 +
    stats.attackSpeed * 120 +
    stats.critChance * 650 +
    stats.armor * 550 +
    heroLevel * 85 +
    profile.accountLevel * 60 +
    dragonsAwakened * 320 +
    profile.stats.bossesDefeated * 25 +
    nightmarePoints +
    nightmareClears * 120;
  return Math.max(100, Math.min(9999999, Math.round(raw)));
}

/**
 * Recursively strips undefined values so native Firestore maps serialize cleanly.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      // Preserve Firestore FieldValue sentinels (e.g. serverTimestamp), Timestamp, Date, etc.
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

// In-memory Firestore sync caches to avoid redundant reads/writes on every save tick
const knownUserDocs = new Set<string>();
const knownLbDocs = new Set<string>();
const knownUserGuildIds = new Map<string, string>();
const knownLbGuildTags = new Map<string, string>();
const lastSyncedUserFingerprint = new Map<string, string>();
const lastSyncedLbFingerprint = new Map<string, string>();
const lastUserSyncAt = new Map<string, number>();
const CLOUD_SYNC_THROTTLE_MS = 3 * 60 * 1000; // 3 minutes (Firebase Spark free-tier protection)
const PUBLIC_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes short-term read cache
const CACHE_KEY_LEADERBOARD = 'darkoria_cache_leaderboard_v1';
const CACHE_KEY_GUILDS = 'darkoria_cache_guilds_v1';
const CACHE_KEY_WB_HISTORY = 'darkoria_cache_wb_history_v1';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced';
let currentCloudSyncStatus: CloudSyncStatus = 'local';
const cloudSyncListeners = new Set<(status: CloudSyncStatus) => void>();

function setCloudSyncStatus(status: CloudSyncStatus): void {
  if (currentCloudSyncStatus === status) return;
  currentCloudSyncStatus = status;
  cloudSyncListeners.forEach((cb) => {
    try {
      cb(status);
    } catch {
      // ignore listener error
    }
  });
}

export function getCloudSyncStatus(): CloudSyncStatus {
  return currentCloudSyncStatus;
}

export function subscribeCloudSyncStatus(cb: (status: CloudSyncStatus) => void): () => void {
  cloudSyncListeners.add(cb);
  cb(currentCloudSyncStatus);
  return () => {
    cloudSyncListeners.delete(cb);
  };
}

function readLocalTtlCache<T>(key: string, maxAgeMs = PUBLIC_CACHE_TTL_MS): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: T };
    if (!parsed || typeof parsed.savedAt !== 'number' || !('data' in parsed)) return null;
    if (Date.now() - parsed.savedAt > maxAgeMs) return null;
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

function writeLocalTtlCache<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // ignore storage quota errors
  }
}

function clearLocalTtlCache(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function clearCloudSyncCaches(): void {
  knownUserDocs.clear();
  knownLbDocs.clear();
  knownUserGuildIds.clear();
  knownLbGuildTags.clear();
  lastSyncedUserFingerprint.clear();
  lastSyncedLbFingerprint.clear();
  lastUserSyncAt.clear();
  setCloudSyncStatus('local');
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  try {
    return onAuthStateChanged(
      auth,
      (user) => {
        if (!user) {
          cachedDriveAccessToken = null;
          clearCloudSyncCaches();
        }
        callback(user);
      },
      () => {
        // Fallback for sandboxed/third-party iframes (e.g. itch.io) where browser storage is blocked
        cachedDriveAccessToken = null;
        clearCloudSyncCaches();
        callback(null);
      }
    );
  } catch {
    cachedDriveAccessToken = null;
    clearCloudSyncCaches();
    callback(null);
    return () => {};
  }
}

function getAuthErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code ?? '')
    : '';
}

/**
 * Autenticação Google compatível com desktop, Android Chrome e PWA standalone.
 * - Tenta signInWithPopup primeiro em todos os casos (inclusive mobile e
 *   PWA standalone): o redirect cross-domain quebra com armazenamento
 *   particionado no Chrome Android.
 * - Só cai para signInWithRedirect se o pop-up for bloqueado ou não
 *   suportado; no domínio oficial o handler é same-domain (proxy
 *   /__/auth/*), então o redirect também funciona.
 * Retorna `null` quando um redirecionamento OAuth foi iniciado.
 */
export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (cred?.accessToken) {
      cachedDriveAccessToken = cred.accessToken;
    }
    return result.user;
  } catch (err) {
    const code = getAuthErrorCode(err);
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

/**
 * Processa o retorno de um login iniciado via signInWithRedirect (mobile / PWA standalone).
 */
export async function resolveGoogleRedirectResult(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result) return null;
    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (cred?.accessToken) {
      cachedDriveAccessToken = cred.accessToken;
    }
    return result.user;
  } catch (err) {
    // Não engolir o erro: sem isso o retorno do Google falha em silêncio
    // (ex.: auth/unauthorized-domain) e a tela volta ao login em loop.
    throw err;
  }
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const driveProvider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    driveProvider.addScope(scope);
  }
  driveProvider.setCustomParameters({
    prompt: 'consent',
    include_granted_scopes: 'true',
  });
  const result = await signInWithPopup(auth, driveProvider);
  const cred = GoogleAuthProvider.credentialFromResult(result);
  const token = cred?.accessToken ?? '';
  if (!token) {
    throw new Error('Não foi possível obter o token de acesso do Google Drive.');
  }
  cachedDriveAccessToken = token;
  return { user: result.user, accessToken: token };
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  heroName: string
): Promise<User> {
  const cleanEmail = email.trim();
  const cleanName = heroName.trim().slice(0, 24) || 'Caçador';
  const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  try {
    await updateProfile(result.user, { displayName: cleanName });
  } catch {
    // Non-fatal profile name update
  }
  try {
    await sendEmailVerification(result.user);
  } catch {
    // Non-fatal if rate-limited or template unavailable
  }
  return result.user;
}

export async function resetPasswordWithEmail(email: string): Promise<void> {
  const cleanEmail = email.trim();
  const actionCodeSettings = {
    url: getCanonicalAppUrl(),
    handleCodeInApp: false,
  };
  await sendPasswordResetEmail(auth, cleanEmail, actionCodeSettings);
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export function getFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Senha incorreta ou e-mail não corresponde à conta.';
  }
  if (code === 'auth/user-not-found') {
    return 'Nenhuma conta encontrada com este e-mail.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'E-mail já cadastrado. Use a aba "Entrar" ou recupere sua senha.';
  }
  if (code === 'auth/invalid-email') {
    return 'Endereço de e-mail inválido. Verifique o formato digitado.';
  }
  if (code === 'auth/weak-password') {
    return 'A senha é muito fraca. Utilize pelo menos 6 caracteres.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  if (code === 'auth/unauthorized-domain') {
    const currentHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : OFFICIAL_APP_HOST;
    return 'Este endereço ainda não está liberado para login. Abra o jogo pelo link oficial ou jogue como convidado.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Login com Google cancelado.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela do Google. Permita pop-ups para continuar.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Este navegador não suporta pop-up de login. Redirecionando ou tente pelo Chrome/Safari.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Armazenamento do navegador bloqueado. Habilite cookies/dados do site para entrar com Google.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Login com e-mail e senha em breve. Use "Continuar com Google" ou jogue como convidado.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network')) {
    return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
  }
  if (code === 'auth/user-disabled') {
    return 'Esta conta foi desativada.';
  }
  return 'Não foi possível autenticar no momento. Verifique os dados e tente novamente.';
}

export async function signOutUser(): Promise<void> {
  cachedDriveAccessToken = null;
  clearCloudSyncCaches();
  await signOut(auth);
}

export interface CloudUserRecord {
  guildId: string;
  profileData: Partial<PlayerProfile> | null;
}

export interface CloudUserSnapshotPayload {
  uid: string;
  guildId: string;
  profileData: Partial<PlayerProfile> | null;
  diamonds: number | null;
  coins: number | null;
  accountLevel: number | null;
  fromCache: boolean;
}

function buildResolvedCloudProfileData(
  rawDoc: Record<string, unknown>
): Partial<PlayerProfile> | null {
  const base =
    rawDoc.profileData && typeof rawDoc.profileData === 'object'
      ? ({ ...(rawDoc.profileData as Partial<PlayerProfile>) } as Partial<PlayerProfile>)
      : null;

  const resolvedDiamonds = extractRemoteDiamondBalance(rawDoc);
  const resolvedCoins = extractRemoteCoinBalance(rawDoc);

  if (!base && resolvedDiamonds === null && resolvedCoins === null) {
    return null;
  }

  const next: Partial<PlayerProfile> = base ? { ...base } : {};
  if (resolvedDiamonds !== null) {
    next.crystals = resolvedDiamonds;
  }
  if (resolvedCoins !== null) {
    next.coins = resolvedCoins;
  }
  if (
    typeof rawDoc.accountLevel === 'number' &&
    Number.isFinite(rawDoc.accountLevel) &&
    next.accountLevel === undefined
  ) {
    next.accountLevel = Math.max(1, Math.min(999, Math.round(rawDoc.accountLevel)));
  }
  return next;
}

export async function loadCloudProfile(uid: string): Promise<CloudUserRecord | null> {
  if (auth.currentUser?.uid === uid && !auth.currentUser.emailVerified) {
    return null;
  }
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const readCachedUserRecord = async (): Promise<CloudUserRecord | null> => {
    try {
      const cachedSnap = await getDocFromCache(userRef);
      if (!cachedSnap.exists()) return null;
      const cachedData = cachedSnap.data() as Record<string, unknown>;
      const cachedGuildId = typeof cachedData.guildId === 'string' ? cachedData.guildId : '';
      knownUserDocs.add(uid);
      knownUserGuildIds.set(uid, cachedGuildId);
      return {
        guildId: cachedGuildId,
        profileData: buildResolvedCloudProfileData(cachedData),
      };
    } catch {
      return null;
    }
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return readCachedUserRecord();
  }

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const guildId = typeof data.guildId === 'string' ? data.guildId : '';
    knownUserDocs.add(uid);
    knownUserGuildIds.set(uid, guildId);
    return {
      guildId,
      profileData: buildResolvedCloudProfileData(data),
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline/unavailable ao carregar perfil na nuvem; mantendo modo local.');
      return readCachedUserRecord();
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserCloudProfile(
  uid: string,
  onUpdate: (payload: CloudUserSnapshotPayload) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!uid) return () => {};
  if (auth.currentUser?.uid === uid && !auth.currentUser.emailVerified) {
    return () => {};
  }

  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) return;
      if (snap.metadata.hasPendingWrites) return;
      const data = snap.data() as Record<string, unknown>;
      const guildId = typeof data.guildId === 'string' ? data.guildId : '';
      knownUserDocs.add(uid);
      knownUserGuildIds.set(uid, guildId);

      const diamonds = extractRemoteDiamondBalance(data);
      const coins = extractRemoteCoinBalance(data);
      const rawLevel =
        typeof data.accountLevel === 'number'
          ? data.accountLevel
          : (data.profileData as Record<string, unknown> | undefined)?.accountLevel;
      const accountLevel =
        typeof rawLevel === 'number' && Number.isFinite(rawLevel)
          ? Math.max(1, Math.min(999, Math.round(rawLevel)))
          : null;

      onUpdate({
        uid,
        guildId,
        profileData: buildResolvedCloudProfileData(data),
        diamonds,
        coins,
        accountLevel,
        fromCache: snap.metadata.fromCache,
      });
    },
    (error) => {
      if (isFirestoreOfflineError(error)) {
        console.warn('Firestore offline em subscribeUserCloudProfile; aguardando reconexão.');
        onError?.(error);
        return;
      }
      onError?.(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

function isFirestoreNotFoundError(err: unknown): boolean {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = String((err as { code?: unknown }).code ?? '');
    if (code === 'not-found') return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('No document to update') || msg.includes('not-found');
}

function isMissingIndexError(err: unknown): boolean {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = String((err as { code?: unknown }).code ?? '');
    if (code === 'failed-precondition') return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('requires an index') || msg.includes('failed-precondition');
}

export async function syncCloudProfile(
  user: User,
  profile: PlayerProfile,
  options?: { guildId?: string; guildTag?: string; force?: boolean }
): Promise<void> {
  const uid = user.uid;
  const email = user.email || '';
  const activeUser = auth.currentUser;
  if (
    !uid ||
    !email ||
    !user.emailVerified ||
    !activeUser ||
    activeUser.uid !== uid ||
    !activeUser.emailVerified
  ) {
    setCloudSyncStatus('local');
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setCloudSyncStatus('local');
    throw new Error('Sem ligação à internet (offline).');
  }

  const powerScore = computeHunterPowerScore(profile);
  const playerName = (profile.playerName || user.displayName || 'Caçador').trim().slice(0, 40) || 'Caçador';
  const titleName = getEquippedTitle(profile).name.slice(0, 50);
  const dragonCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.dragons[d.id]?.unlocked
  ).length;

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  // 1. Private User Cloud Save (fingerprinted & throttled)
  try {
    let userExists = knownUserDocs.has(uid);
    if (!userExists) {
      const existingUser = await getDoc(userRef);
      userExists = existingUser.exists();
      if (userExists) {
        knownUserDocs.add(uid);
        const existingUserData = existingUser.data();
        const remoteGuildId =
          typeof existingUserData?.guildId === 'string' ? existingUserData.guildId : '';
        knownUserGuildIds.set(uid, remoteGuildId);
      }
    }

    const normalizedEco = normalizeEconomyState(profile.economy);
    const cleanProfileMap = stripUndefinedDeep({
      schemaVersion: profile.schemaVersion,
      playerId: profile.playerId,
      playerName,
      accountLevel: profile.accountLevel,
      accountXp: profile.accountXp,
      coins: profile.coins,
      crystals: profile.crystals,
      selectedHeroId: profile.selectedHeroId,
      selectedMapId: profile.selectedMapId,
      selectedGameMode: profile.selectedGameMode ?? 'darkoria_hunt',
      currentCoords: profile.currentCoords ?? { x: 0, y: 0 },
      unlockedZaaps: Array.isArray(profile.unlockedZaaps)
        ? profile.unlockedZaaps.slice(0, 49)
        : ['0,0'],
      discoveredMaps: Array.isArray(profile.discoveredMaps)
        ? profile.discoveredMaps.slice(0, 49)
        : ['0,0'],
      unlockedHeroes: profile.unlockedHeroes,
      heroLevels: profile.heroLevels,
      heroXp: profile.heroXp,
      skillTrees: profile.skillTrees,
      inventory: profile.inventory.slice(0, 80),
      equipped: profile.equipped,
      missions: profile.missions,
      lastMissionResetDate: profile.lastMissionResetDate,
      weeklyMissions: profile.weeklyMissions,
      lastWeeklyResetKey: profile.lastWeeklyResetKey,
      claimedAchievements: profile.claimedAchievements,
      equippedTitleId: profile.equippedTitleId,
      forgedAscensionsCount: profile.forgedAscensionsCount,
      stats: profile.stats,
      matchHistory: profile.matchHistory.slice(0, 15),
      settings: profile.settings,
      campaign: {
        ...profile.campaign,
        journal: profile.campaign.journal.slice(0, 40),
      },
      economy: {
        ...normalizedEco,
        marketHistory: normalizedEco.marketHistory.slice(0, 20),
        buybackBuffer: normalizedEco.buybackBuffer.slice(0, 8),
      },
      battlePass: normalizeBattlePassState(profile.battlePass),
      worldExploration: profile.worldExploration,
      season2: profile.season2,
      explorationJournal: profile.explorationJournal,
      dailyObjective: profile.dailyObjective,
      skins: profile.skins ?? null,
      portalCooldowns: profile.portalCooldowns ?? {},
      deliveredOrderIds: (() => {
        try {
          const raw = window.localStorage.getItem('darkoria_delivered_order_ids_v1');
          const parsed = raw ? JSON.parse(raw) : [];
          return Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === 'string').slice(-60)
            : [];
        } catch {
          return [];
        }
      })(),
    });

    const currentGuildId = (
      options?.guildId !== undefined
        ? options.guildId
        : knownUserGuildIds.get(uid) ?? ''
    ).slice(0, 64);
    const safeAccountLevel = Math.max(
      1,
      Math.min(999, Math.round(Number(profile.accountLevel) || 1))
    );

    const userFingerprint = JSON.stringify({
      playerName,
      accountLevel: safeAccountLevel,
      powerScore,
      guildId: currentGuildId,
      cleanProfileMap,
    });
    const userChanged = lastSyncedUserFingerprint.get(uid) !== userFingerprint;
    const elapsedSinceUserSync = Date.now() - (lastUserSyncAt.get(uid) ?? 0);
    const shouldWriteUser =
      !userExists ||
      (userChanged && (Boolean(options?.force) || elapsedSinceUserSync >= CLOUD_SYNC_THROTTLE_MS));

    if (shouldWriteUser) {
      if (userExists) {
        // Mescla monotônica com o que já está na nuvem: aparelho
        // atrasado nunca apaga conquista salva por outro aparelho/admin
        // (heróis, dragões, nível, campanha, exploração, skins, passe).
        try {
          const remoteSnap = await getDoc(userRef);
          const remoteProfile = remoteSnap.data()?.profileData as
            | Partial<PlayerProfile>
            | undefined;
          if (remoteProfile && typeof remoteProfile === 'object') {
            const merged = mergeProfileAchievements(
              cleanProfileMap as Partial<PlayerProfile>,
              remoteProfile
            ) as Record<string, unknown>;
            const target = cleanProfileMap as Record<string, unknown>;
            // Só chaves já existentes no mapa limpo (limite das regras).
            for (const key of Object.keys(target)) {
              if (merged[key] !== undefined) target[key] = merged[key];
            }
          }
        } catch {
          // Sem leitura remota, grava o local como antes.
        }
        try {
          await updateDoc(userRef, {
            playerName,
            accountLevel: safeAccountLevel,
            powerScore,
            guildId: currentGuildId,
            profileData: cleanProfileMap,
            updatedAt: serverTimestamp(),
          });
        } catch (updateErr) {
          if (isFirestoreNotFoundError(updateErr)) {
            await setDoc(userRef, {
              uid,
              playerName,
              email: email.slice(0, 160),
              accountLevel: safeAccountLevel,
              powerScore,
              guildId: currentGuildId,
              profileData: cleanProfileMap,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            throw updateErr;
          }
        }
      } else {
        await setDoc(userRef, {
          uid,
          playerName,
          email: email.slice(0, 160),
          accountLevel: safeAccountLevel,
          powerScore,
          guildId: currentGuildId,
          profileData: cleanProfileMap,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      knownUserDocs.add(uid);
      knownUserGuildIds.set(uid, currentGuildId);
      lastSyncedUserFingerprint.set(uid, userFingerprint);
      lastUserSyncAt.set(uid, Date.now());
      setCloudSyncStatus('synced');
    } else if (userExists) {
      setCloudSyncStatus('synced');
    }
  } catch (error) {
    setCloudSyncStatus('local');
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline/unavailable ao sincronizar perfil; save mantido localmente.');
      throw error instanceof Error ? error : new Error('Firestore offline');
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  // 2. Public Global Leaderboard Entry (zero PII, skipped when leaderboard stats unchanged)
  try {
    let lbExists = knownLbDocs.has(uid);
    if (!lbExists) {
      const existingLb = await getDoc(lbRef);
      lbExists = existingLb.exists();
      if (lbExists) {
        knownLbDocs.add(uid);
        const existingLbData = existingLb.data();
        const remoteTag =
          typeof existingLbData?.guildTag === 'string' ? existingLbData.guildTag : '';
        knownLbGuildTags.set(uid, remoteTag);
      }
    }

    const currentGuildTag = (
      options?.guildTag !== undefined
        ? options.guildTag
        : knownLbGuildTags.get(uid) ?? ''
    ).slice(0, 6);

    const safeHeroId = (
      ['kael', 'lunara', 'morvan', 'ryker', 'theron'].includes(profile.selectedHeroId)
        ? profile.selectedHeroId
        : 'kael'
    );
    const safeAccountLevel = Math.max(
      1,
      Math.min(999, Math.round(Number(profile.accountLevel) || 1))
    );
    const safePowerScore = Math.max(0, Math.min(10000000, Math.round(Number(powerScore) || 0)));
    const safeBossesDefeated = Math.max(
      0,
      Math.min(1000000, Math.round(Number(profile.stats.bossesDefeated) || 0))
    );
    const safeTotalKills = Math.max(
      0,
      Math.min(100000000, Math.round(Number(profile.stats.totalKills) || 0))
    );
    const safeDragonCount = Math.max(0, Math.min(5, Math.round(Number(dragonCount) || 0)));
    const bestSurvivalSec = Math.max(
      0,
      Math.min(10000000, Math.round(Number(profile.stats.bestSurvivalSec) || 0))
    );
    const bestSurvivalKills = Math.max(
      0,
      Math.min(100000000, Math.round(Number(profile.stats.bestSurvivalKills) || 0))
    );

    const lbFingerprint = JSON.stringify({
      playerName,
      titleName,
      heroId: safeHeroId,
      accountLevel: safeAccountLevel,
      powerScore: safePowerScore,
      bossesDefeated: safeBossesDefeated,
      totalKills: safeTotalKills,
      dragonCount: safeDragonCount,
      guildTag: currentGuildTag,
      bestSurvivalSec,
      bestSurvivalKills,
    });

    if (!lbExists || lastSyncedLbFingerprint.get(uid) !== lbFingerprint) {
      if (lbExists) {
        try {
          await updateDoc(lbRef, {
            playerName,
            titleName,
            heroId: safeHeroId,
            accountLevel: safeAccountLevel,
            powerScore: safePowerScore,
            bossesDefeated: safeBossesDefeated,
            totalKills: safeTotalKills,
            dragonCount: safeDragonCount,
            guildTag: currentGuildTag,
            bestSurvivalSec,
            bestSurvivalKills,
            updatedAt: serverTimestamp(),
          });
        } catch (updateErr) {
          if (isFirestoreNotFoundError(updateErr)) {
            await setDoc(lbRef, {
              uid,
              playerName,
              titleName,
              heroId: safeHeroId,
              accountLevel: safeAccountLevel,
              powerScore: safePowerScore,
              bossesDefeated: safeBossesDefeated,
              totalKills: safeTotalKills,
              dragonCount: safeDragonCount,
              guildTag: currentGuildTag,
              bestSurvivalSec,
              bestSurvivalKills,
              isPublic: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            throw updateErr;
          }
        }
      } else {
        await setDoc(lbRef, {
          uid,
          playerName,
          titleName,
          heroId: safeHeroId,
          accountLevel: safeAccountLevel,
          powerScore: safePowerScore,
          bossesDefeated: safeBossesDefeated,
          totalKills: safeTotalKills,
          dragonCount: safeDragonCount,
          guildTag: currentGuildTag,
          bestSurvivalSec,
          bestSurvivalKills,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      knownLbDocs.add(uid);
      knownLbGuildTags.set(uid, currentGuildTag);
      lastSyncedLbFingerprint.set(uid, lbFingerprint);
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline/unavailable ao sincronizar ranking; ignorado.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
  }
}

export async function fetchGlobalLeaderboard(
  maxRows = 50,
  forceRefresh = false
): Promise<LeaderboardEntryDoc[]> {
  if (!forceRefresh) {
    const cached = readLocalTtlCache<LeaderboardEntryDoc[]>(CACHE_KEY_LEADERBOARD);
    if (cached && cached.length > 0) {
      return cached.slice(0, maxRows);
    }
  }
  const path = 'leaderboard';
  const rowCap = Math.min(100, maxRows);
  try {
    let snap;
    try {
      const orderedQ = query(
        collection(db, path),
        where('isPublic', '==', true),
        orderBy('powerScore', 'desc'),
        limit(rowCap)
      );
      snap = await getDocs(orderedQ);
    } catch (indexErr) {
      if (!isMissingIndexError(indexErr)) throw indexErr;
      const fallbackQ = query(
        collection(db, path),
        where('isPublic', '==', true),
        limit(rowCap)
      );
      snap = await getDocs(fallbackQ);
    }
    const rows: LeaderboardEntryDoc[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      rows.push({
        uid: String(d.uid ?? docSnap.id),
        playerName: String(d.playerName ?? 'Caçador'),
        titleName: String(d.titleName ?? 'Caçador de Darkoria'),
        heroId: (d.heroId ?? 'kael') as LeaderboardEntryDoc['heroId'],
        accountLevel: Number(d.accountLevel ?? 1),
        powerScore: Number(d.powerScore ?? 0),
        bossesDefeated: Number(d.bossesDefeated ?? 0),
        totalKills: Number(d.totalKills ?? 0),
        dragonCount: Number(d.dragonCount ?? 0),
        guildTag: String(d.guildTag ?? ''),
        isPublic: Boolean(d.isPublic),
        bestSurvivalSec: Number(d.bestSurvivalSec ?? 0),
        bestSurvivalKills: Number(d.bestSurvivalKills ?? 0),
      });
    });
    rows.sort((a, b) => b.powerScore - a.powerScore || b.bossesDefeated - a.bossesDefeated);
    writeLocalTtlCache(CACHE_KEY_LEADERBOARD, rows);
    return rows.slice(0, maxRows);
  } catch (error) {
    const stale = readLocalTtlCache<LeaderboardEntryDoc[]>(CACHE_KEY_LEADERBOARD, 24 * 60 * 60 * 1000);
    if (stale) return stale.slice(0, maxRows);
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline ao carregar ranking global.');
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicGuilds(
  maxRows = 40,
  forceRefresh = false
): Promise<GuildDoc[]> {
  if (!forceRefresh) {
    const cached = readLocalTtlCache<GuildDoc[]>(CACHE_KEY_GUILDS);
    if (cached && cached.length > 0) {
      return cached.slice(0, maxRows);
    }
  }
  const path = 'guilds';
  const rowCap = Math.min(80, maxRows);
  try {
    let snap;
    try {
      const orderedQ = query(
        collection(db, path),
        where('isPublic', '==', true),
        orderBy('totalPower', 'desc'),
        limit(rowCap)
      );
      snap = await getDocs(orderedQ);
    } catch (indexErr) {
      if (!isMissingIndexError(indexErr)) throw indexErr;
      const fallbackQ = query(
        collection(db, path),
        where('isPublic', '==', true),
        limit(rowCap)
      );
      snap = await getDocs(fallbackQ);
    }
    const list: GuildDoc[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        guildId: String(d.guildId ?? docSnap.id),
        name: String(d.name ?? 'Guilda'),
        tag: String(d.tag ?? 'DRK'),
        description: String(d.description ?? ''),
        leaderUid: String(d.leaderUid ?? ''),
        leaderName: String(d.leaderName ?? 'Líder'),
        memberCount: Number(d.memberCount ?? 1),
        totalPower: Number(d.totalPower ?? 0),
        isPublic: Boolean(d.isPublic),
      });
    });
    list.sort((a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount);
    writeLocalTtlCache(CACHE_KEY_GUILDS, list);
    return list;
  } catch (error) {
    const stale = readLocalTtlCache<GuildDoc[]>(CACHE_KEY_GUILDS, 24 * 60 * 60 * 1000);
    if (stale) return stale.slice(0, maxRows);
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline ao carregar guildas públicas.');
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGuildMembers(guildId: string): Promise<GuildMemberDoc[]> {
  const path = `guilds/${guildId}/members`;
  try {
    const q = query(
      collection(db, 'guilds', guildId, 'members'),
      where('guildId', '==', guildId),
      limit(50)
    );
    const snap = await getDocs(q);
    const members: GuildMemberDoc[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      members.push({
        uid: String(d.uid ?? docSnap.id),
        guildId: String(d.guildId ?? guildId),
        playerName: String(d.playerName ?? 'Caçador'),
        heroId: (d.heroId ?? 'kael') as GuildMemberDoc['heroId'],
        role: d.role === 'leader' ? 'leader' : 'member',
        accountLevel: Number(d.accountLevel ?? 1),
        powerScore: Number(d.powerScore ?? 0),
      });
    });
    members.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'leader' ? -1 : 1;
      return b.powerScore - a.powerScore;
    });
    return members;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createGuild(
  user: User,
  profile: PlayerProfile,
  input: { name: string; tag: string; description: string }
): Promise<GuildDoc> {
  const cleanName = input.name.trim().slice(0, 32);
  const cleanTag = input.tag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const cleanDesc = input.description.trim().slice(0, 180);

  if (cleanName.length < 3 || cleanTag.length < 2) {
    throw new Error('Nome da guilda (mín. 3) e tag alfanumérica (2-5) são obrigatórios.');
  }

  const guildId = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const powerScore = computeHunterPowerScore(profile);
  const playerName = (profile.playerName || user.displayName || 'Caçador').trim().slice(0, 40) || 'Caçador';

  const guildRef = doc(db, 'guilds', guildId);
  const memberRef = doc(db, 'guilds', guildId, 'members', user.uid);

  try {
    const batch = writeBatch(db);
    batch.set(guildRef, {
      guildId,
      name: cleanName,
      tag: cleanTag,
      description: cleanDesc,
      leaderUid: user.uid,
      leaderName: playerName,
      memberCount: 1,
      totalPower: powerScore,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: user.uid,
      guildId,
      playerName,
      heroId: profile.selectedHeroId,
      role: 'leader',
      accountLevel: Math.max(1, Math.min(999, Math.round(profile.accountLevel))),
      powerScore,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `guilds/${guildId}`);
  }

  // Keep user & leaderboard guild reference synced immediately and invalidate guild cache
  clearLocalTtlCache(CACHE_KEY_GUILDS);
  await syncCloudProfile(user, profile, { guildId, guildTag: cleanTag, force: true });

  return {
    guildId,
    name: cleanName,
    tag: cleanTag,
    description: cleanDesc,
    leaderUid: user.uid,
    leaderName: playerName,
    memberCount: 1,
    totalPower: powerScore,
    isPublic: true,
  };
}

export async function joinGuild(
  user: User,
  profile: PlayerProfile,
  guild: GuildDoc
): Promise<void> {
  if (guild.memberCount >= 50) {
    throw new Error('Esta guilda atingiu o limite máximo de 50 caçadores.');
  }
  const powerScore = computeHunterPowerScore(profile);
  const playerName = (profile.playerName || user.displayName || 'Caçador').trim().slice(0, 40) || 'Caçador';
  const guildRef = doc(db, 'guilds', guild.guildId);
  const memberRef = doc(db, 'guilds', guild.guildId, 'members', user.uid);

  try {
    const freshSnap = await getDoc(guildRef);
    if (!freshSnap.exists()) {
      throw new Error('Guilda não encontrada.');
    }
    const fresh = freshSnap.data();
    const nextCount = Number(fresh.memberCount ?? 1) + 1;
    const nextPower = Math.min(500000000, Number(fresh.totalPower ?? 0) + powerScore);

    const batch = writeBatch(db);
    batch.set(memberRef, {
      uid: user.uid,
      guildId: guild.guildId,
      playerName,
      heroId: profile.selectedHeroId,
      role: 'member',
      accountLevel: Math.max(1, Math.min(999, Math.round(profile.accountLevel))),
      powerScore,
      joinedAt: serverTimestamp(),
    });
    batch.update(guildRef, {
      memberCount: nextCount,
      totalPower: nextPower,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guilds/${guild.guildId}`);
  }

  clearLocalTtlCache(CACHE_KEY_GUILDS);
  await syncCloudProfile(user, profile, { guildId: guild.guildId, guildTag: guild.tag, force: true });
}

export async function leaveGuild(
  user: User,
  profile: PlayerProfile,
  guild: GuildDoc
): Promise<void> {
  const guildRef = doc(db, 'guilds', guild.guildId);
  const memberRef = doc(db, 'guilds', guild.guildId, 'members', user.uid);
  const powerScore = computeHunterPowerScore(profile);

  try {
    const freshSnap = await getDoc(guildRef);
    if (!freshSnap.exists()) return;
    const fresh = freshSnap.data();
    const currentCount = Number(fresh.memberCount ?? 1);
    const currentPower = Number(fresh.totalPower ?? 0);

    const batch = writeBatch(db);
    if (guild.leaderUid === user.uid) {
      if (currentCount > 1) {
        throw new Error('O líder só pode dissolver a guilda quando for o último membro.');
      }
      batch.delete(memberRef);
      batch.delete(guildRef);
    } else {
      batch.delete(memberRef);
      batch.update(guildRef, {
        memberCount: Math.max(1, currentCount - 1),
        totalPower: Math.max(0, currentPower - powerScore),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guilds/${guild.guildId}`);
  }

  clearLocalTtlCache(CACHE_KEY_GUILDS);
  await syncCloudProfile(user, profile, { guildId: '', guildTag: '', force: true });
}

export async function updateGuildDescription(
  guildId: string,
  description: string
): Promise<void> {
  const path = `guilds/${guildId}`;
  try {
    await updateDoc(doc(db, 'guilds', guildId), {
      description: description.trim().slice(0, 180),
      updatedAt: serverTimestamp(),
    });
    clearLocalTtlCache(CACHE_KEY_GUILDS);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordWorldBossVictory(
  user: User,
  payload: {
    bossInstanceId: string;
    bossName: string;
    regionName: string;
    topContributorName: string;
    totalDamage: number;
    participantCount: number;
  }
): Promise<void> {
  if (!user.emailVerified) return;
  const entryId = `wb_${payload.bossInstanceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 50)}`;
  const path = `worldBossHistory/${entryId}`;
  try {
    const ref = doc(db, 'worldBossHistory', entryId);
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      entryId,
      bossName: payload.bossName.slice(0, 64),
      regionName: payload.regionName.slice(0, 64),
      reporterUid: user.uid,
      topContributorName: payload.topContributorName.slice(0, 40) || 'Caçador',
      totalDamage: Math.max(1, Math.min(1000000000, Math.round(payload.totalDamage))),
      participantCount: Math.max(1, Math.min(50, Math.round(payload.participantCount))),
      isPublic: true,
      defeatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchWorldBossHistory(
  maxRows = 15,
  forceRefresh = false
): Promise<WorldBossHistoryDoc[]> {
  if (!forceRefresh) {
    const cached = readLocalTtlCache<WorldBossHistoryDoc[]>(CACHE_KEY_WB_HISTORY);
    if (cached && cached.length > 0) {
      return cached.slice(0, maxRows);
    }
  }
  const path = 'worldBossHistory';
  const rowCap = Math.min(40, maxRows);
  try {
    let snap;
    try {
      const orderedQ = query(
        collection(db, path),
        where('isPublic', '==', true),
        orderBy('defeatedAt', 'desc'),
        limit(rowCap)
      );
      snap = await getDocs(orderedQ);
    } catch (indexErr) {
      if (!isMissingIndexError(indexErr)) throw indexErr;
      const fallbackQ = query(
        collection(db, path),
        where('isPublic', '==', true),
        limit(rowCap)
      );
      snap = await getDocs(fallbackQ);
    }
    const rows: WorldBossHistoryDoc[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.defeatedAt as Timestamp | undefined;
      rows.push({
        entryId: String(d.entryId ?? docSnap.id),
        bossName: String(d.bossName ?? 'Chefe Mundial'),
        regionName: String(d.regionName ?? 'Darkoria'),
        reporterUid: String(d.reporterUid ?? ''),
        topContributorName: String(d.topContributorName ?? 'Caçador'),
        totalDamage: Number(d.totalDamage ?? 0),
        participantCount: Number(d.participantCount ?? 1),
        isPublic: Boolean(d.isPublic),
        defeatedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      });
    });
    rows.sort((a, b) => b.defeatedAtMs - a.defeatedAtMs);
    writeLocalTtlCache(CACHE_KEY_WB_HISTORY, rows);
    return rows.slice(0, maxRows);
  } catch (error) {
    const stale = readLocalTtlCache<WorldBossHistoryDoc[]>(CACHE_KEY_WB_HISTORY, 24 * 60 * 60 * 1000);
    if (stale) return stale.slice(0, maxRows);
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline ao carregar histórico de chefes mundiais.');
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * @deprecated Admin não é decidido no cliente por e-mail hardcoded.
 * Use checkIsAdminVerified (servidor DARKORIA_ADMIN_EMAILS ou documento
 * admins/{uid}). Mantido retornando false para não conceder nada por
 * engano em chamadas antigas — fail closed.
 */
export function isAdminUser(_user: User | null): boolean {
  return false;
}

export async function adminDeleteLeaderboardEntry(uid: string): Promise<void> {
  const path = `leaderboard/${uid}`;
  try {
    await deleteDoc(doc(db, 'leaderboard', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminDeleteWorldBossHistory(entryId: string): Promise<void> {
  const path = `worldBossHistory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'worldBossHistory', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function checkIsAdminVerified(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) return false;
  // 1) Servidor é a autoridade: ele confere DARKORIA_ADMIN_EMAILS.
  if (isBackendConfigured()) {
    // O servidor gratuito dorme e pode levar ~1 min para acordar. Tenta de
    // novo só em falha de rede/timeout; resposta HTTP (ex.: 403) encerra.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        const idToken = await user.getIdToken();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(apiUrl('/api/admin/me'), {
            headers: { Authorization: `Bearer ${idToken}` },
            signal: controller.signal,
          });
          if (res.ok) return true;
          break;
        } finally {
          clearTimeout(timer);
        }
      } catch {
        if (attempt < 7) {
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
    }
  }
  // 2) Documento admins/{uid} criado manualmente no Firebase.
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface AdminUserListItem {
  uid: string;
  playerName: string;
  email: string;
  accountLevel: number;
  powerScore: number;
  guildId: string;
  profileData: Record<string, unknown>;
}

export async function adminFetchAllUsers(maxRows = 200): Promise<AdminUserListItem[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(Math.min(500, maxRows))));
    const items: AdminUserListItem[] = [];
    snap.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      items.push({
        uid: String(data.uid ?? d.id),
        playerName: String(data.playerName ?? 'Caçador'),
        email: String(data.email ?? ''),
        accountLevel: Number(data.accountLevel ?? 1),
        powerScore: Number(data.powerScore ?? 0),
        guildId: String(data.guildId ?? ''),
        profileData:
          data.profileData && typeof data.profileData === 'object'
            ? (data.profileData as Record<string, unknown>)
            : {},
      });
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserRecord(
  uid: string,
  payload: {
    playerName?: string;
    accountLevel?: number;
    powerScore?: number;
    profileData: Record<string, unknown>;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const updatePayload: Record<string, unknown> = {
      profileData: payload.profileData,
      updatedAt: serverTimestamp(),
    };
    if (typeof payload.playerName === 'string' && payload.playerName.trim()) {
      updatePayload.playerName = payload.playerName.trim().slice(0, 40);
    }
    if (typeof payload.accountLevel === 'number' && Number.isFinite(payload.accountLevel)) {
      updatePayload.accountLevel = Math.max(1, Math.min(999, Math.round(payload.accountLevel)));
    }
    if (typeof payload.powerScore === 'number' && Number.isFinite(payload.powerScore)) {
      updatePayload.powerScore = Math.max(0, Math.min(10000000, Math.round(payload.powerScore)));
    }
    await updateDoc(doc(db, 'users', uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminModerateGuildDescription(
  guildId: string,
  description: string
): Promise<void> {
  const path = `guilds/${guildId}`;
  try {
    await updateDoc(doc(db, 'guilds', guildId), {
      description: description.trim().slice(0, 180),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminExportFirestoreSnapshot(): Promise<{
  users: Array<Record<string, unknown>>;
  leaderboard: Array<Record<string, unknown>>;
  guilds: Array<Record<string, unknown>>;
  worldBossHistory: Array<Record<string, unknown>>;
}> {
  const [usersSnap, lbSnap, guildsSnap, wbSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(500))),
    getDocs(query(collection(db, 'leaderboard'), limit(500))),
    getDocs(query(collection(db, 'guilds'), limit(200))),
    getDocs(query(collection(db, 'worldBossHistory'), limit(200))),
  ]);
  const serializeDocs = (snap: typeof usersSnap) =>
    snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
  return {
    users: serializeDocs(usersSnap),
    leaderboard: serializeDocs(lbSnap),
    guilds: serializeDocs(guildsSnap),
    worldBossHistory: serializeDocs(wbSnap),
  };
}

function sanitizePublicActorLabel(raw: string | null | undefined): string {
  if (!raw) return 'Administrador';
  const trimmed = raw.trim();
  if (!trimmed) return 'Administrador';
  if (trimmed === 'SERVIDOR' || trimmed === 'PROGRAMAÇÃO MENSAL' || trimmed === 'sistema') {
    return trimmed;
  }
  return trimmed.includes('@') ? 'Administrador' : trimmed.slice(0, 40);
}

function buildPublicSeasonalEventsPayload(
  state: SeasonalEventsServerState,
  adminUid: string
) {
  const normalized = normalizeSeasonalEventsState(state);
  const cleanEvents: Record<string, SeasonalEventRuntime> = {};
  for (const def of SEASONAL_EVENTS_CATALOG) {
    const rt = normalized.events[def.id];
    if (!rt) continue;
    cleanEvents[def.id] = {
      ...rt,
      activatedBy: rt.activatedBy ? sanitizePublicActorLabel(rt.activatedBy) : null,
    };
  }
  const cleanHistory: SeasonalEventOccurrence[] = normalized.history.slice(0, 50).map((h) => ({
    ...h,
    activatedBy: sanitizePublicActorLabel(h.activatedBy),
    closedBy: sanitizePublicActorLabel(h.closedBy),
  }));
  return {
    ...stripUndefinedDeep({
      schemaVersion: 1,
      events: cleanEvents,
      history: cleanHistory,
      updatedAtMs: Math.max(0, Math.round(normalized.updatedAtMs || Date.now())),
      updatedByUid: adminUid,
    }),
    updatedAt: serverTimestamp(),
  };
}

export async function saveSeasonalEventsToFirestore(
  state: SeasonalEventsServerState,
  user: User
): Promise<void> {
  if (!user?.uid || !user.emailVerified) {
    throw new Error('Administrador não autenticado ou e-mail não verificado.');
  }
  const normalized = normalizeSeasonalEventsState(state);
  const publicPayload = buildPublicSeasonalEventsPayload(normalized, user.uid);
  try {
    await setDoc(doc(db, 'seasonalEvents', 'global'), publicPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seasonalEvents/global');
  }

  try {
    const auditLogs: SeasonalEventAuditLog[] = normalized.auditLogs.slice(0, 100);
    await setDoc(doc(db, 'seasonalEventsAudit', 'global'), {
      ...stripUndefinedDeep({
        schemaVersion: 1,
        auditLogs,
        updatedAtMs: Math.max(0, Math.round(normalized.updatedAtMs || Date.now())),
        updatedByUid: user.uid,
      }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seasonalEventsAudit/global');
  }
}

export async function fetchSeasonalEventsFromFirestore(): Promise<SeasonalEventsServerState | null> {
  const path = 'seasonalEvents/global';
  try {
    const snap = await getDoc(doc(db, 'seasonalEvents', 'global'));
    if (!snap.exists()) return null;
    const d = snap.data() as Partial<SeasonalEventsServerState>;
    return normalizeSeasonalEventsState(d);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline ao carregar eventos sazonais globais.');
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchSeasonalEventsAuditFromFirestore(): Promise<SeasonalEventAuditLog[]> {
  const path = 'seasonalEventsAudit/global';
  try {
    const snap = await getDoc(doc(db, 'seasonalEventsAudit', 'global'));
    if (!snap.exists()) return [];
    const d = snap.data() as { auditLogs?: unknown };
    return Array.isArray(d?.auditLogs) ? (d.auditLogs as SeasonalEventAuditLog[]) : [];
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeSeasonalEventsFromFirestore(
  onData: (state: SeasonalEventsServerState) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, 'seasonalEvents', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Partial<SeasonalEventsServerState>;
      onData(normalizeSeasonalEventsState(d));
    },
    (error) => {
      if (isFirestoreOfflineError(error)) {
        console.warn('Firestore offline em seasonalEvents/global listener:', error);
      } else {
        console.error('Firestore seasonalEvents/global listener error:', error);
      }
      onError?.(error);
    }
  );
}

