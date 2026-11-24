import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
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
  GuildDoc,
  GuildMemberDoc,
  LeaderboardEntryDoc,
  WorldBossHistoryDoc,
} from '../types/multiplayer';
import { PlayerProfile } from '../types/game';
import { getCombinedHeroCombatStats, normalizeEconomyState } from './storage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function computeHunterPowerScore(profile: PlayerProfile): number {
  const stats = getCombinedHeroCombatStats(profile, profile.selectedHeroId);
  const heroLevel = profile.heroLevels[profile.selectedHeroId] ?? 1;
  const dragonsAwakened = DRAGON_EGGS.filter(
    (d) => profile.campaign.dragons[d.id]?.unlocked
  ).length;
  const raw =
    stats.maxHp * 1.15 +
    stats.damage * 14 +
    stats.attackSpeed * 120 +
    stats.critChance * 650 +
    stats.armor * 550 +
    heroLevel * 85 +
    profile.accountLevel * 60 +
    dragonsAwakened * 320 +
    profile.stats.bossesDefeated * 25;
  return Math.max(100, Math.min(9999999, Math.round(raw)));
}

/**
 * Recursively strips undefined values so native Firestore maps serialize cleanly.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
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

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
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
  await sendPasswordResetEmail(auth, cleanEmail);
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
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Login com Google cancelado.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela do Google. Permita pop-ups para continuar.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'O provedor E-mail/Senha ainda não foi ativado no Firebase Console. Use "Continuar com Google" ou habilite Email/Password em Authentication > Sign-in method.';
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
  await signOut(auth);
}

export interface CloudUserRecord {
  guildId: string;
  profileData: Partial<PlayerProfile> | null;
}

export async function loadCloudProfile(uid: string): Promise<CloudUserRecord | null> {
  if (auth.currentUser?.uid === uid && !auth.currentUser.emailVerified) {
    return null;
  }
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      guildId: typeof data.guildId === 'string' ? data.guildId : '',
      profileData:
        data.profileData && typeof data.profileData === 'object'
          ? (data.profileData as Partial<PlayerProfile>)
          : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncCloudProfile(
  user: User,
  profile: PlayerProfile,
  options?: { guildId?: string; guildTag?: string }
): Promise<void> {
  const uid = user.uid;
  const email = user.email || '';
  if (!uid || !email || !user.emailVerified) return;

  const powerScore = computeHunterPowerScore(profile);
  const playerName = (profile.playerName || user.displayName || 'Caçador').trim().slice(0, 40) || 'Caçador';
  const titleName = getEquippedTitle(profile).name.slice(0, 50);
  const dragonCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.dragons[d.id]?.unlocked
  ).length;

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  // 1. Private User Cloud Save
  try {
    const existingUser = await getDoc(userRef);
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
    });

    const currentGuildId =
      options?.guildId !== undefined
        ? options.guildId
        : existingUser.exists() && typeof existingUser.data().guildId === 'string'
          ? existingUser.data().guildId
          : '';

    if (existingUser.exists()) {
      await updateDoc(userRef, {
        playerName,
        accountLevel: Math.max(1, Math.min(999, Math.round(profile.accountLevel))),
        powerScore,
        guildId: currentGuildId.slice(0, 64),
        profileData: cleanProfileMap,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid,
        playerName,
        email: email.slice(0, 160),
        accountLevel: Math.max(1, Math.min(999, Math.round(profile.accountLevel))),
        powerScore,
        guildId: currentGuildId.slice(0, 64),
        profileData: cleanProfileMap,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  // 2. Public Global Leaderboard Entry (zero PII)
  try {
    const existingLb = await getDoc(lbRef);
    const currentGuildTag = (
      options?.guildTag !== undefined
        ? options.guildTag
        : existingLb.exists() && typeof existingLb.data().guildTag === 'string'
          ? existingLb.data().guildTag
          : ''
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

    if (existingLb.exists()) {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
  }
}

export async function fetchGlobalLeaderboard(maxRows = 50): Promise<LeaderboardEntryDoc[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      limit(Math.min(100, maxRows))
    );
    const snap = await getDocs(q);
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
    return rows.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicGuilds(maxRows = 40): Promise<GuildDoc[]> {
  const path = 'guilds';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      limit(Math.min(80, maxRows))
    );
    const snap = await getDocs(q);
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
    return list;
  } catch (error) {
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

  // Keep user & leaderboard guild reference synced
  await syncCloudProfile(user, profile, { guildId, guildTag: cleanTag });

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

  await syncCloudProfile(user, profile, { guildId: guild.guildId, guildTag: guild.tag });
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

  await syncCloudProfile(user, profile, { guildId: '', guildTag: '' });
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

export async function fetchWorldBossHistory(maxRows = 15): Promise<WorldBossHistoryDoc[]> {
  const path = 'worldBossHistory';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      limit(Math.min(40, maxRows))
    );
    const snap = await getDocs(q);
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
    return rows.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export const ADMIN_EMAIL = 'marleymai76@gmail.com';

export function isAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL;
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
