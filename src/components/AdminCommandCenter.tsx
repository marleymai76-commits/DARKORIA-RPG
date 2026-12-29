import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl } from '../config/apiConfig';
import type { User } from 'firebase/auth';
import {
  Archive,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Crown,
  Database,
  Download,
  Gem,
  Gift,
  Globe,
  HardDrive,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquare,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  VolumeX,
  Zap,
} from 'lucide-react';
import { DRAGON_EGGS } from '../data/dragons';
import { EQUIPMENT_CATALOG, instantiateEquipment } from '../data/equipment';
import { HEROES } from '../data/heroes';
import { MARKET_CATALOG } from '../data/market';
import {
  adminExportFirestoreSnapshot,
  adminFetchAllUsers,
  adminModerateGuildDescription,
  adminUpdateUserRecord,
  AdminUserListItem,
  checkIsAdminVerified,
  fetchPublicGuilds,
  getDriveAccessToken,
} from '../services/firebase';
import type { DragonId, HeroId, ItemRarity } from '../types/game';
import type { GuildDoc } from '../types/multiplayer';
import { AdminPlayBillingTab } from './AdminPlayBillingTab';
import { AdminSeasonalEventsTab } from './AdminSeasonalEventsTab';
import { AdminPremiumEconomyTab } from './AdminPremiumEconomyTab';
import { Admin3DStudioTab } from './Admin3DStudioTab';
import { AdminHeroChroniclesTab } from './AdminHeroChroniclesTab';

type AdminTab = 'backup' | 'players' | 'live' | 'play_billing' | 'seasonal_events' | 'premium_economy' | 'studio3d' | 'hero_chronicles' | 'logs';

interface AuditLogItem {
  id: string;
  timestamp: string;
  adminEmail: string;
  adminUid: string;
  action: string;
  target: string;
  details: string;
}

interface LivePlayerInfo {
  clientId: string;
  playerId: string;
  playerName: string;
  guildTag: string;
  heroId: HeroId;
  heroLevel: number;
  accountLevel: number;
  dragonId: DragonId | null;
  status: string;
  mapRoomKey: string | null;
  mapCoords: { x: number; y: number } | null;
}

interface LivePayload {
  onlineCount: number;
  roomCount: number;
  worldBossHp: number;
  players: LivePlayerInfo[];
  quadrants: Record<
    string,
    Array<{ clientId: string; playerId: string; playerName: string; guildTag: string; heroId: HeroId }>
  >;
  globalChat: Array<{ id: string; senderName: string; guildTag?: string; text: string; timestamp: number }>;
  worldChat: Array<{
    id: string;
    channel: 'local' | 'global' | 'guild';
    senderId: string;
    senderName: string;
    guildTag: string;
    text: string;
    timestamp: number;
    room: string | null;
  }>;
}

interface BanRecord {
  playerId: string;
  reason: string;
  bannedBy: string;
  bannedAt: string;
}

interface MuteRecord {
  playerId: string;
  untilMs: number;
  reason: string;
  mutedBy: string;
}

interface AdminCommandCenterProps {
  firebaseUser: User | null;
  onClose: () => void;
}

function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function formatDateTag(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export const AdminCommandCenter: React.FC<AdminCommandCenterProps> = ({ firebaseUser, onClose }) => {
  const [authState, setAuthState] = useState<'checking' | 'authorized' | 'denied'>('checking');
  const [tab, setTab] = useState<AdminTab>('backup');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Players tab state
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [editCoins, setEditCoins] = useState('');
  const [editCrystals, setEditCrystals] = useState('');
  const [editLevel, setEditLevel] = useState('');
  const [editXp, setEditXp] = useState('');
  const [giftCategory, setGiftCategory] = useState<'equipment' | 'material' | 'egg'>('equipment');
  const [giftItemId, setGiftItemId] = useState(EQUIPMENT_CATALOG[0]?.templateId ?? '');
  const [giftRarity, setGiftRarity] = useState<ItemRarity>('lendario');
  const [giftLevel, setGiftLevel] = useState('1');
  const [giftQty, setGiftQty] = useState('1');
  const [giftMessage, setGiftMessage] = useState('Compensação oficial da Administração de Darkoria.');

  // Live & Moderation tab state
  const [liveData, setLiveData] = useState<LivePayload | null>(null);
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [mutes, setMutes] = useState<MuteRecord[]>([]);
  const [guilds, setGuilds] = useState<GuildDoc[]>([]);
  const [announcementText, setAnnouncementText] = useState('');
  const [modReason, setModReason] = useState('Conduta inadequada');
  const [guestResetPlayerId, setGuestResetPlayerId] = useState('');

  // Logs tab state
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const getBearerHeader = useCallback(async (): Promise<Record<string, string>> => {
    if (!firebaseUser) throw new Error('Sessão administrativa ausente.');
    const token = await firebaseUser.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }, [firebaseUser]);

  const sendAudit = useCallback(
    async (action: string, target: string, details: string) => {
      try {
        const authHdr = await getBearerHeader();
        await fetch(apiUrl('/api/admin/audit'), {
          method: 'POST',
          headers: { ...authHdr, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, target, details }),
        });
      } catch {
        // Non-blocking audit call
      }
    },
    [getBearerHeader]
  );

  // Strict authorization gate on mount — immediately redirect unauthorized users back to menu
  useEffect(() => {
    let active = true;
    void (async () => {
      const ok = await checkIsAdminVerified(firebaseUser);
      if (!active) return;
      if (!ok) {
        setAuthState('denied');
        onClose();
        return;
      }
      try {
        const authHdr = await getBearerHeader();
        const res = await fetch(apiUrl('/api/admin/me'), { headers: authHdr });
        if (!active) return;
        if (!res.ok) {
          setAuthState('denied');
          onClose();
          return;
        }
        setAuthState('authorized');
      } catch {
        if (!active) return;
        setAuthState('denied');
        onClose();
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser, getBearerHeader, onClose]);

  const loadPlayers = useCallback(async () => {
    setBusy(true);
    try {
      const list = await adminFetchAllUsers(250);
      setUsers(list);
    } catch {
      showToast('err', 'Falha ao carregar lista de jogadores no Firestore.');
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  const loadLive = useCallback(async () => {
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const [liveRes, guildList] = await Promise.all([
        fetch(apiUrl('/api/admin/live'), { headers: authHdr }),
        fetchPublicGuilds(40).catch(() => [] as GuildDoc[]),
      ]);
      if (liveRes.ok) {
        const json = (await liveRes.json()) as {
          live: LivePayload;
          bannedPlayers: BanRecord[];
          mutedPlayers: MuteRecord[];
        };
        setLiveData(json.live);
        setBans(json.bannedPlayers ?? []);
        setMutes(json.mutedPlayers ?? []);
      }
      setGuilds(guildList);
    } catch {
      showToast('err', 'Falha ao carregar estado ao vivo.');
    } finally {
      setBusy(false);
    }
  }, [getBearerHeader, showToast]);

  const loadLogs = useCallback(async () => {
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const res = await fetch(apiUrl('/api/admin/logs?limit=200'), { headers: authHdr });
      if (res.ok) {
        const json = (await res.json()) as { logs: AuditLogItem[] };
        setLogs(json.logs ?? []);
      }
    } catch {
      showToast('err', 'Falha ao carregar logs de auditoria.');
    } finally {
      setBusy(false);
    }
  }, [getBearerHeader, showToast]);

  useEffect(() => {
    if (authState !== 'authorized') return;
    if (tab === 'players' && users.length === 0) void loadPlayers();
    if (tab === 'live') void loadLive();
    if (tab === 'logs') void loadLogs();
  }, [authState, tab, users.length, loadPlayers, loadLive, loadLogs]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUid) ?? null,
    [users, selectedUid]
  );

  useEffect(() => {
    if (!selectedUser) return;
    const p = selectedUser.profileData as Record<string, unknown>;
    const eco = (p.economy as Record<string, unknown>) ?? {};
    setEditCoins(String(p.coins ?? eco.coins ?? 0));
    setEditCrystals(String(p.crystals ?? p.diamonds ?? p.gems ?? eco.crystals ?? 0));
    setEditLevel(String(selectedUser.accountLevel ?? p.accountLevel ?? 1));
    setEditXp(String(p.accountXp ?? 0));
  }, [selectedUser]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const pid = String(u.profileData.playerId ?? '').toLowerCase();
      return (
        u.playerName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        pid.includes(q)
      );
    });
  }, [users, searchQuery]);

  // --- Backup Handlers ---
  const handleDownloadSourceZip = async (uploadToDrive: boolean) => {
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const res = await fetch(apiUrl('/api/admin/backup/source'), { headers: authHdr });
      if (!res.ok) throw new Error('Falha ao gerar backup ZIP.');
      const blob = await res.blob();
      const filename = `darkoria-full-source-${formatDateTag()}.zip`;

      if (uploadToDrive) {
        const driveToken = getDriveAccessToken();
        if (!driveToken) {
          triggerDownloadBlob(blob, filename);
          showToast('ok', `Google Drive não conectado — download local iniciado: ${filename}`);
          return;
        }
        const meta = JSON.stringify({ name: filename, mimeType: 'application/zip' });
        const form = new FormData();
        form.append('metadata', new Blob([meta], { type: 'application/json' }));
        form.append('file', blob);
        const upRes = await fetch(
          'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${driveToken}` },
            body: form,
          }
        );
        if (!upRes.ok) throw new Error('Erro no envio para o Google Drive.');
        showToast('ok', `Backup enviado para o Google Drive: ${filename}`);
      } else {
        triggerDownloadBlob(blob, filename);
        showToast('ok', `Backup do código-fonte baixado: ${filename}`);
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Erro ao exportar backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadDbSnapshot = async () => {
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const [firestoreSnap, serverRes] = await Promise.all([
        adminExportFirestoreSnapshot(),
        fetch(apiUrl('/api/admin/server-snapshot'), { headers: authHdr }),
      ]);
      const serverJson = serverRes.ok ? await serverRes.json() : { error: 'unavailable' };
      const consolidated = {
        exportedAt: new Date().toISOString(),
        exportedBy: firebaseUser?.email ?? 'admin',
        firestore: firestoreSnap,
        server: serverJson,
      };
      const filename = `darkoria-db-snapshot-${formatDateTag()}.json`;
      const blob = new Blob([JSON.stringify(consolidated, null, 2)], { type: 'application/json' });
      triggerDownloadBlob(blob, filename);
      await sendAudit(
        'BACKUP_DB_SNAPSHOT',
        filename,
        `Users: ${firestoreSnap.users.length}, Leaderboard: ${firestoreSnap.leaderboard.length}, Guilds: ${firestoreSnap.guilds.length}, WorldBoss: ${firestoreSnap.worldBossHistory.length}`
      );
      showToast('ok', `Snapshot completo salvo: ${filename}`);
    } catch {
      showToast('err', 'Falha ao gerar snapshot do banco de dados.');
    } finally {
      setBusy(false);
    }
  };

  // --- Player Support Handlers ---
  const handleSavePlayerEconomy = async () => {
    if (!selectedUser) return;
    setBusy(true);
    try {
      const coins = Math.max(0, Math.round(Number(editCoins) || 0));
      const crystals = Math.max(0, Math.round(Number(editCrystals) || 0));
      const accountLevel = Math.max(1, Math.min(999, Math.round(Number(editLevel) || 1)));
      const accountXp = Math.max(0, Math.round(Number(editXp) || 0));

      const prevProfile = { ...selectedUser.profileData };
      const prevEco = ((prevProfile.economy as Record<string, unknown>) ?? {});
      const nextProfile: Record<string, unknown> = {
        ...prevProfile,
        accountLevel,
        accountXp,
        coins,
        crystals,
        economy: { ...prevEco, coins, crystals },
      };

      await adminUpdateUserRecord(selectedUser.uid, {
        accountLevel,
        profileData: nextProfile,
      });

      const targetPlayerId =
        typeof prevProfile.playerId === 'string' ? prevProfile.playerId.trim() : '';
      if (targetPlayerId) {
        try {
          const authHdr = await getBearerHeader();
          await fetch(apiUrl('/api/admin/economy/sync-wallet'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHdr },
            body: JSON.stringify({ playerId: targetPlayerId, coins, crystals }),
          });
        } catch {
          // Non-fatal if Express endpoint is offline in static preview
        }
      }

      await sendAudit(
        'PLAYER_EDIT_ACCOUNT',
        selectedUser.uid,
        `${selectedUser.playerName}: coins=${coins}, crystals=${crystals}, lvl=${accountLevel}, xp=${accountXp}`
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === selectedUser.uid ? { ...u, accountLevel, profileData: nextProfile } : u
        )
      );
      showToast('ok', `Conta de ${selectedUser.playerName} atualizada.`);
    } catch {
      showToast('err', 'Falha ao atualizar conta do jogador.');
    } finally {
      setBusy(false);
    }
  };

  // Desbloqueio passa pelo servidor (só admin, verificado lá). O Firestore
  // não deixa gravar direto no documento de outro jogador, então a
  // concessão fica registrada e o jogador aplica ao entrar.
  const requestUnlock = async (payload: { heroId?: HeroId; dragonId?: DragonId }) => {
    const targetPlayerId =
      typeof selectedUser?.profileData.playerId === 'string'
        ? selectedUser.profileData.playerId.trim()
        : '';
    if (!targetPlayerId || !selectedUser) {
      throw new Error('Este jogador ainda não tem perfil salvo para desbloquear.');
    }
    const authHdr = await getBearerHeader();
    const res = await fetch(apiUrl('/api/admin/unlock'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHdr },
      body: JSON.stringify({ playerId: targetPlayerId, targetUid: selectedUser.uid, ...payload }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
    if (!res.ok || !data.ok) {
      throw new Error(data.message || 'O servidor recusou o desbloqueio.');
    }
  };

  const handleUnlockHero = async (heroId: HeroId) => {
    if (!selectedUser) return;
    setBusy(true);
    try {
      const prevProfile = { ...selectedUser.profileData };
      const unlocked = Array.isArray(prevProfile.unlockedHeroes)
        ? [...(prevProfile.unlockedHeroes as string[])]
        : ['kael'];
      if (!unlocked.includes(heroId)) unlocked.push(heroId);
      const nextProfile = { ...prevProfile, unlockedHeroes: unlocked };
      await requestUnlock({ heroId });
      // Melhor esforço: gravar também no Firestore quando as regras deixam.
      await adminUpdateUserRecord(selectedUser.uid, { profileData: nextProfile }).catch(() => undefined);
      setUsers((prev) =>
        prev.map((u) => (u.uid === selectedUser.uid ? { ...u, profileData: nextProfile } : u))
      );
      showToast('ok', `Herói ${heroId} desbloqueado para ${selectedUser.playerName}. Vale ao entrar no jogo.`);
    } catch (error) {
      showToast('err', error instanceof Error ? error.message : 'Erro ao desbloquear herói.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockDragon = async (dragonId: DragonId) => {
    if (!selectedUser) return;
    setBusy(true);
    try {
      const prevProfile = { ...selectedUser.profileData };
      const campaign = ((prevProfile.campaign as Record<string, unknown>) ?? {});
      const dragons = ((campaign.dragons as Record<string, Record<string, unknown>>) ?? {});
      dragons[dragonId] = {
        ...(dragons[dragonId] ?? {}),
        dragonId,
        unlocked: true,
        level: Math.max(1, Number(dragons[dragonId]?.level ?? 1)),
        xp: Number(dragons[dragonId]?.xp ?? 0),
        totalKillsAssisted: Number(dragons[dragonId]?.totalKillsAssisted ?? 0),
        hatchedAt: Number(dragons[dragonId]?.hatchedAt ?? Date.now()),
      };
      const nextProfile = {
        ...prevProfile,
        campaign: { ...campaign, dragons },
      };
      await requestUnlock({ dragonId });
      await adminUpdateUserRecord(selectedUser.uid, { profileData: nextProfile }).catch(() => undefined);
      setUsers((prev) =>
        prev.map((u) => (u.uid === selectedUser.uid ? { ...u, profileData: nextProfile } : u))
      );
      showToast('ok', `Dragão ${dragonId} desbloqueado para ${selectedUser.playerName}. Vale ao entrar no jogo.`);
    } catch (error) {
      showToast('err', error instanceof Error ? error.message : 'Erro ao desbloquear dragão.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnstuckPlayer = async () => {
    if (!selectedUser) return;
    setBusy(true);
    try {
      const nextProfile = {
        ...selectedUser.profileData,
        currentCoords: { x: 0, y: 0 },
      };
      await adminUpdateUserRecord(selectedUser.uid, { profileData: nextProfile });
      await sendAudit(
        'PLAYER_UNSTUCK',
        selectedUser.uid,
        `${selectedUser.playerName} resetado para Bastilha de Darkoria [0, 0].`
      );
      setUsers((prev) =>
        prev.map((u) => (u.uid === selectedUser.uid ? { ...u, profileData: nextProfile } : u))
      );
      showToast('ok', `${selectedUser.playerName} foi enviado para [0, 0] (Bastilha de Darkoria).`);
    } catch {
      showToast('err', 'Falha ao destravar jogador.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendGift = async () => {
    if (!selectedUser) return;
    setBusy(true);
    try {
      const prevProfile = { ...selectedUser.profileData };
      const qty = Math.max(1, Math.min(999, Math.round(Number(giftQty) || 1)));
      const lvl = Math.max(1, Math.min(60, Math.round(Number(giftLevel) || 1)));
      let detail = '';

      const nextProfile: Record<string, unknown> = { ...prevProfile };

      if (giftCategory === 'equipment') {
        const template =
          EQUIPMENT_CATALOG.find((e) => e.templateId === giftItemId) ?? EQUIPMENT_CATALOG[0];
        const eq = instantiateEquipment({ ...template, rarity: giftRarity }, lvl);
        const inv = Array.isArray(prevProfile.inventory)
          ? [...(prevProfile.inventory as unknown[])]
          : [];
        inv.unshift(eq);
        nextProfile.inventory = inv;
        detail = `Equipamento ${eq.name} (${giftRarity}, Nv.${lvl})`;
      } else if (giftCategory === 'material') {
        const mat = MARKET_CATALOG.find((m) => m.id === giftItemId) ?? MARKET_CATALOG[0];
        const prevEco = ((prevProfile.economy as Record<string, unknown>) ?? {});
        const prevMats = ((prevEco.materials as Record<string, number>) ?? {});
        nextProfile.economy = {
          ...prevEco,
          materials: { ...prevMats, [mat.id]: (prevMats[mat.id] ?? 0) + qty },
        };
        detail = `${qty}x ${mat.name}`;
      } else {
        const egg = DRAGON_EGGS.find((e) => e.id === giftItemId) ?? DRAGON_EGGS[0];
        const campaign = ((prevProfile.campaign as Record<string, unknown>) ?? {});
        const dragons = ((campaign.dragons as Record<string, Record<string, unknown>>) ?? {});
        dragons[egg.id] = {
          ...(dragons[egg.id] ?? {}),
          id: egg.id,
          discovered: true,
          hatched: false,
          level: Math.max(1, Number(dragons[egg.id]?.level ?? 1)),
        };
        nextProfile.campaign = { ...campaign, dragons };
        detail = `${egg.eggName}`;
      }

      const inbox = Array.isArray(prevProfile.adminRewards)
        ? [...(prevProfile.adminRewards as unknown[])]
        : [];
      inbox.unshift({
        id: `rew_${Date.now().toString(36)}`,
        message: giftMessage.trim().slice(0, 200),
        item: detail,
        createdAt: new Date().toISOString(),
      });
      nextProfile.adminRewards = inbox.slice(0, 20);

      await adminUpdateUserRecord(selectedUser.uid, { profileData: nextProfile });
      await sendAudit(
        'PLAYER_SEND_GIFT',
        selectedUser.uid,
        `${selectedUser.playerName} recebeu ${detail}. Msg: ${giftMessage.trim()}`
      );
      setUsers((prev) =>
        prev.map((u) => (u.uid === selectedUser.uid ? { ...u, profileData: nextProfile } : u))
      );
      showToast('ok', `Recompensa enviada para ${selectedUser.playerName}: ${detail}`);
    } catch {
      showToast('err', 'Falha ao injetar recompensa no inventário.');
    } finally {
      setBusy(false);
    }
  };

  // --- Live Moderation Handlers ---
  const handleSendAnnouncement = async () => {
    const clean = announcementText.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const res = await fetch(apiUrl('/api/admin/announce'), {
        method: 'POST',
        headers: { ...authHdr, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean }),
      });
      if (!res.ok) throw new Error('Falha ao enviar anúncio.');
      const json = (await res.json()) as { announcement?: { sentTo: number } };
      setAnnouncementText('');
      showToast('ok', `Anúncio global enviado para ${json.announcement?.sentTo ?? 0} jogador(es).`);
    } catch {
      showToast('err', 'Erro ao transmitir anúncio global.');
    } finally {
      setBusy(false);
    }
  };

  const handleModerate = async (
    endpoint:
      | '/api/admin/moderate/kick'
      | '/api/admin/moderate/mute'
      | '/api/admin/moderate/ban'
      | '/api/admin/guest-credential/reset',
    body: Record<string, unknown>,
    okMsg: string
  ) => {
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { ...authHdr, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Ação falhou.');
      showToast('ok', okMsg);
      await loadLive();
    } catch {
      showToast('err', 'Erro ao aplicar ação de moderação.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChat = async (messageId: string) => {
    setBusy(true);
    try {
      const authHdr = await getBearerHeader();
      const res = await fetch(apiUrl('/api/admin/moderate/chat-delete'), {
        method: 'POST',
        headers: { ...authHdr, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId }),
      });
      if (!res.ok) throw new Error();
      showToast('ok', 'Mensagem removida do chat.');
      await loadLive();
    } catch {
      showToast('err', 'Falha ao excluir mensagem.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearGuildDesc = async (guild: GuildDoc) => {
    setBusy(true);
    try {
      await adminModerateGuildDescription(guild.guildId, 'Descrição moderada pela Administração.');
      await sendAudit('GUILD_MODERATE_DESC', guild.guildId, `Descrição da guilda [${guild.tag}] ${guild.name} moderada.`);
      showToast('ok', `Descrição de [${guild.tag}] moderada.`);
      await loadLive();
    } catch {
      showToast('err', 'Erro ao moderar descrição da guilda.');
    } finally {
      setBusy(false);
    }
  };

  if (authState === 'checking') {
    return (
      <div className="fixed inset-0 z-50 bg-[#07050c] flex items-center justify-center text-amber-200">
        <Loader2 className="w-6 h-6 animate-spin mr-2" />
        <span className="text-sm font-semibold">Verificando credenciais administrativas...</span>
      </div>
    );
  }

  if (authState !== 'authorized') return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#06040b] text-zinc-100 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="shrink-0 px-3 sm:px-6 py-3 border-b border-amber-500/35 bg-gradient-to-r from-[#12081f] via-[#1a0d2e] to-[#12081f] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-black/50 border border-amber-500/35 text-amber-200 hover:bg-amber-500/20 cursor-pointer shrink-0"
            aria-label="Voltar ao menu"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <Crown className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-extrabold tracking-wide text-amber-200 truncate">
              Super Admin Command Center
            </h1>
            <p className="text-[10px] text-purple-200/80 flex items-center gap-1 truncate">
              <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
              {firebaseUser?.email}
            </p>
          </div>
        </div>
        {busy && <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />}
      </header>

      {/* Tabs */}
      <nav className="shrink-0 flex items-center gap-1 px-2 sm:px-6 py-2 border-b border-purple-900/60 bg-[#0d0816] overflow-x-auto no-scrollbar">
        {([
          { id: 'backup', label: 'Backup Geral', icon: Archive },
          { id: 'players', label: 'Jogadores & Suporte', icon: Users },
          { id: 'live', label: 'Mundo Ao Vivo & Chat', icon: Globe },
          { id: 'play_billing', label: 'Play Billing', icon: ShieldAlert },
          { id: 'seasonal_events', label: 'Eventos Sazonais', icon: ScrollText },
          { id: 'premium_economy', label: 'Economia Premium', icon: Gem },
          { id: 'studio3d', label: '3D Studio', icon: Crown },
          { id: 'hero_chronicles', label: 'Crônicas dos Heróis', icon: ScrollText },
          { id: 'logs', label: 'Logs', icon: ScrollText },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                active
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                  : 'bg-black/35 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {statusMsg && (
        <div
          className={`shrink-0 mx-3 sm:mx-6 mt-2 px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200'
              : 'bg-rose-950/90 border-rose-400/60 text-rose-200'
          }`}
        >
          {statusMsg.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span className="break-words">{statusMsg.text}</span>
        </div>
      )}

      {/* Body */}
      <main className="flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="max-w-5xl mx-auto flex flex-col gap-4">
          {tab === 'play_billing' && <AdminPlayBillingTab firebaseUser={firebaseUser} />}
          {tab === 'seasonal_events' && <AdminSeasonalEventsTab firebaseUser={firebaseUser} />}
          {tab === 'premium_economy' && <AdminPremiumEconomyTab onShowToast={showToast} />}
          {tab === 'studio3d' && <Admin3DStudioTab />}
          {tab === 'hero_chronicles' && <AdminHeroChroniclesTab />}
          {/* TAB 1: BACKUP GERAL */}
          {tab === 'backup' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-amber-500/35 bg-[#120b1f] p-4 flex flex-col gap-3">
                <div className="flex items-center gap-2 text-amber-200">
                  <Archive className="w-5 h-5 text-amber-400" />
                  <h2 className="font-display text-sm font-bold">
                    Backup Geral do Código-Fonte (.zip)
                  </h2>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Empacota automaticamente <code className="text-amber-300">src/</code>,{' '}
                  <code className="text-amber-300">server.ts</code>,{' '}
                  <code className="text-amber-300">firestore.rules</code>,{' '}
                  <code className="text-amber-300">package.json</code>,{' '}
                  <code className="text-amber-300">index.html</code> e configurações (ignorando{' '}
                  <code className="text-zinc-400">node_modules</code>,{' '}
                  <code className="text-zinc-400">.git</code> e chaves privadas).
                </p>
                <div className="flex flex-wrap gap-2 mt-auto">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownloadSourceZip(false)}
                    className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-xs font-bold text-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar .zip
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownloadSourceZip(true)}
                    className="px-3.5 py-2 rounded-lg bg-purple-700 hover:bg-purple-600 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    Enviar p/ Google Drive
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-purple-500/40 bg-[#120b1f] p-4 flex flex-col gap-3">
                <div className="flex items-center gap-2 text-purple-200">
                  <Database className="w-5 h-5 text-purple-400" />
                  <h2 className="font-display text-sm font-bold">
                    Snapshot Completo do Banco de Dados
                  </h2>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Gera um JSON consolidado contendo <code className="text-purple-300">/users</code>,{' '}
                  <code className="text-purple-300">/leaderboard</code>,{' '}
                  <code className="text-purple-300">/guilds</code>,{' '}
                  <code className="text-purple-300">/worldBossHistory</code> e o estado atual do
                  servidor WebSocket para restauração de emergência.
                </p>
                <div className="mt-auto">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownloadDbSnapshot()}
                    className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Snapshot (.json)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: JOGADORES & SUPORTE */}
          {tab === 'players' && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por playerName, playerId (hunter_...), uid ou e-mail..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#110c1c] border border-purple-700/50 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loadPlayers()}
                  className="p-2 rounded-lg bg-[#160f26] border border-amber-500/35 text-amber-200 cursor-pointer"
                  aria-label="Atualizar jogadores"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                {/* Player List */}
                <div className="lg:col-span-2 rounded-xl border border-purple-800/50 bg-[#100a1b] max-h-[420px] overflow-y-auto divide-y divide-zinc-800/70">
                  {filteredUsers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-zinc-500">
                      Nenhum jogador encontrado.
                    </div>
                  ) : (
                    filteredUsers.map((u) => {
                      const active = u.uid === selectedUid;
                      const coords = u.profileData.currentCoords as { x?: number; y?: number } | undefined;
                      return (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => setSelectedUid(u.uid)}
                          className={`w-full text-left p-3 transition cursor-pointer ${
                            active ? 'bg-amber-500/15' : 'hover:bg-purple-900/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-amber-100 truncate">
                              {u.playerName}
                            </span>
                            <span className="text-[10px] font-mono text-sky-300 shrink-0">
                              Nv.{u.accountLevel}
                            </span>
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">{u.email}</div>
                          <div className="text-[9px] font-mono text-zinc-500 mt-0.5 flex justify-between">
                            <span className="truncate">{u.uid}</span>
                            {coords && (
                              <span>
                                [{coords.x ?? 0},{coords.y ?? 0}]
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Selected Player Editor */}
                <div className="lg:col-span-3 flex flex-col gap-3">
                  {!selectedUser ? (
                    <div className="rounded-xl border border-zinc-800 bg-[#100a1b] p-6 text-center text-xs text-zinc-500">
                      Selecione um jogador à esquerda para editar conta, enviar recompensas ou
                      destravar posição.
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl border border-amber-500/35 bg-[#120b1f] p-4 flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-sm font-bold text-amber-200">
                              {selectedUser.playerName}
                            </h3>
                            <p className="text-[10px] text-zinc-400 font-mono">
                              UID: {selectedUser.uid} · {selectedUser.email}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUnstuckPlayer()}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            Destravar [0,0]
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                            Moedas
                            <input
                              type="number"
                              value={editCoins}
                              onChange={(e) => setEditCoins(e.target.value)}
                              className="px-2 py-1.5 rounded bg-black/50 border border-zinc-700 text-xs text-amber-200"
                            />
                          </label>
                          <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                            Cristais
                            <input
                              type="number"
                              value={editCrystals}
                              onChange={(e) => setEditCrystals(e.target.value)}
                              className="px-2 py-1.5 rounded bg-black/50 border border-zinc-700 text-xs text-sky-200"
                            />
                          </label>
                          <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                            Nível Conta
                            <input
                              type="number"
                              value={editLevel}
                              onChange={(e) => setEditLevel(e.target.value)}
                              className="px-2 py-1.5 rounded bg-black/50 border border-zinc-700 text-xs text-zinc-100"
                            />
                          </label>
                          <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                            XP Conta
                            <input
                              type="number"
                              value={editXp}
                              onChange={(e) => setEditXp(e.target.value)}
                              className="px-2 py-1.5 rounded bg-black/50 border border-zinc-700 text-xs text-zinc-100"
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSavePlayerEconomy()}
                          className="self-start px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-black cursor-pointer"
                        >
                          Salvar Conta
                        </button>

                        <div className="border-t border-zinc-800 pt-2 flex flex-col gap-2">
                          <div className="text-[10px] font-bold uppercase text-purple-300">
                            Desbloquear Heróis
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {HEROES.map((h) => (
                              <button
                                key={h.id}
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUnlockHero(h.id)}
                                className="px-2 py-1 rounded bg-purple-950/80 border border-purple-500/40 text-[10px] font-semibold text-purple-100 hover:bg-purple-800 cursor-pointer"
                              >
                                + {h.name}
                              </button>
                            ))}
                          </div>
                          <div className="text-[10px] font-bold uppercase text-amber-300 mt-1">
                            Desbloquear Dragões
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {DRAGON_EGGS.map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUnlockDragon(d.id)}
                                className="px-2 py-1 rounded bg-amber-950/70 border border-amber-500/40 text-[10px] font-semibold text-amber-100 hover:bg-amber-800 cursor-pointer"
                              >
                                + {d.dragonName}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Send Gift / Compensation */}
                      <div className="rounded-xl border border-emerald-500/35 bg-[#0f1715] p-4 flex flex-col gap-2.5">
                        <div className="flex items-center gap-1.5 text-emerald-300 text-xs font-bold">
                          <Gift className="w-4 h-4" />
                          Enviar Item / Recompensa
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={giftCategory}
                            onChange={(e) => {
                              const next = e.target.value as 'equipment' | 'material' | 'egg';
                              setGiftCategory(next);
                              if (next === 'equipment') setGiftItemId(EQUIPMENT_CATALOG[0]?.templateId ?? '');
                              if (next === 'material') setGiftItemId(MARKET_CATALOG[0]?.id ?? '');
                              if (next === 'egg') setGiftItemId(DRAGON_EGGS[0]?.id ?? '');
                            }}
                            className="px-2 py-1.5 rounded bg-black/60 border border-zinc-700 text-xs"
                          >
                            <option value="equipment">Equipamento / Relíquia</option>
                            <option value="material">Material de Forja / Loja</option>
                            <option value="egg">Ovo de Dragão</option>
                          </select>
                          <select
                            value={giftItemId}
                            onChange={(e) => setGiftItemId(e.target.value)}
                            className="px-2 py-1.5 rounded bg-black/60 border border-zinc-700 text-xs"
                          >
                            {giftCategory === 'equipment' &&
                              EQUIPMENT_CATALOG.map((eq) => (
                                <option key={eq.templateId} value={eq.templateId}>
                                  {eq.name}
                                </option>
                              ))}
                            {giftCategory === 'material' &&
                              MARKET_CATALOG.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                            {giftCategory === 'egg' &&
                              DRAGON_EGGS.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.eggName}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            value={giftRarity}
                            onChange={(e) => setGiftRarity(e.target.value as ItemRarity)}
                            className="px-2 py-1.5 rounded bg-black/60 border border-zinc-700 text-xs"
                          >
                            <option value="comum">Comum</option>
                            <option value="incomum">Incomum</option>
                            <option value="raro">Raro</option>
                            <option value="epico">Épico</option>
                            <option value="lendario">Lendário</option>
                            <option value="mitico">Mítico</option>
                            <option value="ancestral">Ancestral</option>
                          </select>
                          <input
                            type="number"
                            value={giftLevel}
                            onChange={(e) => setGiftLevel(e.target.value)}
                            placeholder="Nível"
                            className="px-2 py-1.5 rounded bg-black/60 border border-zinc-700 text-xs"
                          />
                          <input
                            type="number"
                            value={giftQty}
                            onChange={(e) => setGiftQty(e.target.value)}
                            placeholder="Qtd"
                            className="px-2 py-1.5 rounded bg-black/60 border border-zinc-700 text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          value={giftMessage}
                          onChange={(e) => setGiftMessage(e.target.value)}
                          placeholder="Mensagem de compensação..."
                          className="px-2.5 py-1.5 rounded bg-black/60 border border-zinc-700 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSendGift()}
                          className="self-start px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
                        >
                          Injetar Recompensa
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MUNDO AO VIVO & CHAT */}
          {tab === 'live' && (
            <div className="flex flex-col gap-4">
              {/* Global Announcement */}
              <div className="rounded-xl border border-amber-500/50 bg-[#1a1008] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                  <Megaphone className="w-4 h-4" />
                  Anúncio Global em Tempo Real (Banner Dourado)
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={announcementText}
                    maxLength={260}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder="Ex: Manutenção rápida em 10 minutos! Salvem seu progresso."
                    className="flex-1 px-3 py-2 rounded-lg bg-black/60 border border-amber-500/40 text-xs text-amber-100"
                  />
                  <button
                    type="button"
                    disabled={busy || !announcementText.trim()}
                    onClick={() => void handleSendAnnouncement()}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-bold text-black cursor-pointer shrink-0"
                  >
                    Transmitir
                  </button>
                </div>
              </div>

              {/* Reason input */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={modReason}
                  onChange={(e) => setModReason(e.target.value)}
                  placeholder="Motivo para Kick/Mute/Ban..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#110c1c] border border-zinc-700 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void loadLive()}
                  className="p-2 rounded-lg bg-[#160f26] border border-amber-500/35 text-amber-200 cursor-pointer"
                  aria-label="Atualizar mundo ao vivo"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              {/* Recuperação de convidado (C2): reset só pelo admin */}
              <div className="rounded-xl border border-amber-700/50 bg-[#171008] p-4 flex flex-col gap-2">
                <h3 className="text-xs font-bold text-amber-200">
                  Resetar credencial de convidado
                </h3>
                <p className="text-[11px] leading-relaxed text-zinc-400">
                  Para jogador convidado travado com &quot;credencial não confere&quot;.
                  Apaga só a credencial registrada; progresso e saldo ficam intactos.
                  Depois do reset, ele entra de novo como convidado no aparelho dele.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={guestResetPlayerId}
                    maxLength={128}
                    onChange={(e) => setGuestResetPlayerId(e.target.value)}
                    placeholder="playerId do jogador (ex.: hunter_...)"
                    className="flex-1 px-3 py-2 rounded-lg bg-black/60 border border-amber-500/40 text-xs font-mono text-amber-100"
                  />
                  <button
                    type="button"
                    disabled={busy || !guestResetPlayerId.trim()}
                    onClick={() =>
                      void handleModerate(
                        '/api/admin/guest-credential/reset',
                        { playerId: guestResetPlayerId.trim() },
                        `Credencial de convidado resetada: ${guestResetPlayerId.trim()}`
                      ).then(() => setGuestResetPlayerId(''))
                    }
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-bold text-black cursor-pointer shrink-0"
                  >
                    Resetar credencial
                  </button>
                </div>
              </div>

              {/* Online players by quadrant */}
              <div className="rounded-xl border border-purple-700/45 bg-[#100a1b] p-4">
                <h3 className="text-xs font-bold text-purple-200 mb-2 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  Jogadores Online ({liveData?.onlineCount ?? 0})
                </h3>
                {!liveData || liveData.players.length === 0 ? (
                  <p className="text-xs text-zinc-500">Nenhum jogador autenticado online no momento.</p>
                ) : (
                  <div className="divide-y divide-zinc-800/70">
                    {liveData.players.map((p) => (
                      <div
                        key={p.clientId}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-amber-100">
                            {p.guildTag ? `[${p.guildTag}] ` : ''}
                            {p.playerName}
                          </span>{' '}
                          <span className="text-[10px] text-zinc-400 font-mono">
                            ({p.playerId}) · {p.mapRoomKey ?? 'lobby'} · {p.heroId} Nv.{p.heroLevel}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerate(
                                '/api/admin/moderate/mute',
                                { playerId: p.playerId, durationMinutes: 30, reason: modReason },
                                `${p.playerName} silenciado por 30 min.`
                              )
                            }
                            className="px-2 py-1 rounded bg-amber-900/70 text-amber-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <VolumeX className="w-3 h-3" /> Mute
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerate(
                                '/api/admin/moderate/kick',
                                { clientId: p.clientId, reason: modReason },
                                `${p.playerName} desconectado.`
                              )
                            }
                            className="px-2 py-1 rounded bg-orange-900/70 text-orange-200 text-[10px] font-bold cursor-pointer"
                          >
                            Kick
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerate(
                                '/api/admin/moderate/ban',
                                { playerId: p.playerId, reason: modReason },
                                `${p.playerName} banido.`
                              )
                            }
                            className="px-2 py-1 rounded bg-rose-900/80 text-rose-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3 h-3" /> Ban
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Bans / Mutes */}
              {(bans.length > 0 || mutes.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-rose-800/50 bg-[#140910] p-3">
                    <h4 className="text-[11px] font-bold text-rose-300 mb-1.5">
                      Banimentos Ativos ({bans.length})
                    </h4>
                    {bans.map((b) => (
                      <div key={b.playerId} className="flex items-center justify-between gap-2 text-[10px] py-1">
                        <span className="truncate font-mono">{b.playerId}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleModerate(
                              '/api/admin/moderate/ban',
                              { playerId: b.playerId, unban: true },
                              `Banimento removido: ${b.playerId}`
                            )
                          }
                          className="px-2 py-0.5 rounded bg-emerald-800 text-emerald-100 font-bold cursor-pointer"
                        >
                          Desbanir
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-amber-800/50 bg-[#141008] p-3">
                    <h4 className="text-[11px] font-bold text-amber-300 mb-1.5">
                      Silenciados ({mutes.length})
                    </h4>
                    {mutes.map((m) => (
                      <div key={m.playerId} className="flex items-center justify-between gap-2 text-[10px] py-1">
                        <span className="truncate font-mono">{m.playerId}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleModerate(
                              '/api/admin/moderate/mute',
                              { playerId: m.playerId, unmute: true },
                              `Silenciamento removido: ${m.playerId}`
                            )
                          }
                          className="px-2 py-0.5 rounded bg-emerald-800 text-emerald-100 font-bold cursor-pointer"
                        >
                          Desmutar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat Moderation */}
              <div className="rounded-xl border border-zinc-800 bg-[#100a1b] p-4">
                <h3 className="text-xs font-bold text-sky-300 mb-2 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Moderação de Chat Recente
                </h3>
                <div className="max-h-[200px] overflow-y-auto divide-y divide-zinc-800/70">
                  {[...(liveData?.worldChat ?? []), ...(liveData?.globalChat ?? [])]
                    .slice(-40)
                    .reverse()
                    .map((m) => (
                      <div key={m.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0 break-words">
                          <span className="font-bold text-amber-300">{m.senderName}:</span>{' '}
                          <span className="text-zinc-200">{m.text}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteChat(m.id)}
                          className="p-1 text-rose-400 hover:text-rose-200 cursor-pointer shrink-0"
                          aria-label="Excluir mensagem"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              </div>

              {/* Guild Description Moderation */}
              {guilds.length > 0 && (
                <div className="rounded-xl border border-zinc-800 bg-[#100a1b] p-4">
                  <h3 className="text-xs font-bold text-amber-200 mb-2">Moderação de Guildas</h3>
                  <div className="divide-y divide-zinc-800/70">
                    {guilds.slice(0, 20).map((g) => (
                      <div key={g.guildId} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <div className="font-bold text-amber-100">
                            [{g.tag}] {g.name}
                          </div>
                          <div className="text-zinc-400 break-words">{g.description || '—'}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleClearGuildDesc(g)}
                          className="px-2 py-1 rounded bg-rose-900/70 text-rose-200 text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          Limpar Desc.
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: LOGS DE AUDITORIA */}
          {tab === 'logs' && (
            <div className="rounded-xl border border-purple-700/45 bg-[#100a1b] p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <ScrollText className="w-4 h-4 text-amber-400" />
                  Registro de Auditoria ({logs.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void loadLogs()}
                  className="p-1.5 rounded bg-black/50 border border-amber-500/35 text-amber-200 cursor-pointer"
                  aria-label="Atualizar logs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              {logs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">
                  Nenhuma ação administrativa registrada ainda.
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/70 max-h-[520px] overflow-y-auto">
                  {logs.map((l) => (
                    <div key={l.id} className="py-2 text-[11px] flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-amber-300">{l.action}</span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {new Date(l.timestamp).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <div className="text-zinc-200 break-words">{l.details}</div>
                      <div className="text-[10px] text-zinc-500 font-mono">
                        Alvo: {l.target} · Por: {l.adminEmail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
