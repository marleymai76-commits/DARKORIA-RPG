import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudDownload,
  Crown,
  Flame,
  Globe,
  LogIn,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import {
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
} from '../data/campaign';
import { DRAGON_EGG_MAP, getDragonEvolutionStage } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import { MAPS } from '../data/maps';
import { getEquippedTitle } from '../data/progression';
import { audioEngine } from '../services/audio';
import {
  adminDeleteLeaderboardEntry,
  adminDeleteWorldBossHistory,
  computeHunterPowerScore,
  createGuild,
  fetchGlobalLeaderboard,
  fetchGuildMembers,
  fetchPublicGuilds,
  fetchWorldBossHistory,
  joinGuild,
  leaveGuild,
  loadCloudProfile,
  getFirebaseAuthErrorMessage,
  signInWithGoogle,
  signOutUser,
  syncCloudProfile,
  updateGuildDescription,
} from '../services/firebase';
import { multiplayerService, RealtimeSnapshot } from '../services/multiplayer';
import { useIsAdminVerified } from '../hooks/useIsAdminVerified';
import { CampaignDifficulty, MapId, PlayerProfile } from '../types/game';
import {
  ActiveMultiplayerMatch,
  GuildDoc,
  GuildMemberDoc,
  LeaderboardEntryDoc,
  MultiplayerMode,
  WorldBossHistoryDoc,
} from '../types/multiplayer';
import { HeroAvatar } from './HeroAvatar';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface MultiplayerScreenProps {
  profile: PlayerProfile;
  firebaseUser: User | null;
  activeGuildId: string;
  activeGuildTag: string;
  pendingCampaignCoop?: { stageId: string; difficulty: CampaignDifficulty } | null;
  onClearPendingCampaignCoop?: () => void;
  onGuildChanged: (guildId: string, guildTag: string) => void;
  onApplyCloudProfile: (cloudData: Partial<PlayerProfile>) => void;
  onLaunchMultiplayerMatch: (match: ActiveMultiplayerMatch) => void;
  onBack: () => void;
  /** Aba aberta ao entrar (ex.: botão Ranking do lobby abre direto no ranking). */
  initialTab?: 'rooms' | 'world_boss' | 'guilds' | 'ranking' | 'chat';
}

type MpTab = 'rooms' | 'world_boss' | 'guilds' | 'ranking' | 'chat';

const MODE_LABELS: Record<MultiplayerMode, { label: string; desc: string; badge: string }> = {
  coop_dungeon: {
    label: 'Masmorra Co-op',
    desc: 'Até 4 caçadores lutam lado a lado em 3D',
    badge: 'CO-OP · 4P',
  },
  world_boss: {
    label: 'Chefe Mundial',
    desc: 'Raid global com HP compartilhado ao vivo',
    badge: 'RAID · 8P',
  },
  pvp_arena: {
    label: 'Arena PvP',
    desc: 'Duelo 1v1 em tempo real validado no servidor',
    badge: 'PVP · 1v1',
  },
};

export function MultiplayerScreen({
  profile,
  firebaseUser,
  activeGuildId,
  activeGuildTag,
  pendingCampaignCoop = null,
  onClearPendingCampaignCoop,
  onGuildChanged,
  onApplyCloudProfile,
  onLaunchMultiplayerMatch,
  onBack,
  initialTab = 'rooms',
}: MultiplayerScreenProps) {
  const [tab, setTab] = useState<MpTab>(initialTab);
  const [rtSnap, setRtSnap] = useState<RealtimeSnapshot>(() => multiplayerService.getSnapshot());

  // Room creation state
  const [newRoomMode, setNewRoomMode] = useState<MultiplayerMode>('coop_dungeon');
  const [newRoomMap, setNewRoomMap] = useState<MapId>('eldoria_ruins');
  const [newRoomName, setNewRoomName] = useState('');
  const [coopCampaignStageId, setCoopCampaignStageId] = useState<string | null>(
    pendingCampaignCoop?.stageId ?? null
  );
  const [coopCampaignDifficulty, setCoopCampaignDifficulty] = useState<CampaignDifficulty>(
    pendingCampaignCoop?.difficulty ?? 'normal'
  );

  // Chat state
  const [globalChatInput, setGlobalChatInput] = useState('');
  const [roomChatInput, setRoomChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Firebase Cloud / Guilds / Leaderboard / World Boss History state
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDoc[]>([]);
  const [loadingLb, setLoadingLb] = useState(false);
  // Lixeira do ranking só aparece com a moderação ligada (admin);
  // jogador comum nunca vê botão de remover.
  const [showModeration, setShowModeration] = useState(false);
  const [guilds, setGuilds] = useState<GuildDoc[]>([]);
  const [loadingGuilds, setLoadingGuilds] = useState(false);
  const [selectedGuildMembers, setSelectedGuildMembers] = useState<GuildMemberDoc[]>([]);
  const [wbHistory, setWbHistory] = useState<WorldBossHistoryDoc[]>([]);

  // Guild creation / edit state
  const [guildNameInput, setGuildNameInput] = useState('');
  const [guildTagInput, setGuildTagInput] = useState('');
  const [guildDescInput, setGuildDescInput] = useState('');
  const [editDescInput, setEditDescInput] = useState('');
  const [guildBusy, setGuildBusy] = useState(false);

  const powerScore = useMemo(() => computeHunterPowerScore(profile), [profile]);
  const equippedTitle = useMemo(() => getEquippedTitle(profile), [profile]);
  const isAdmin = useIsAdminVerified(firebaseUser);
  const currentRoom = useMemo(
    () => rtSnap.rooms.find((r) => r.roomId === rtSnap.currentRoomId) ?? null,
    [rtSnap.rooms, rtSnap.currentRoomId]
  );
  const myGuild = useMemo(
    () => guilds.find((g) => g.guildId === activeGuildId) ?? null,
    [guilds, activeGuildId]
  );

  // Connect WebSocket with live hunter identity
  useEffect(() => {
    const activeDragonId = profile.campaign.activeDragonId;
    const activeDragonLevel = activeDragonId
      ? profile.campaign.dragons[activeDragonId]?.level ?? 1
      : 1;

    multiplayerService.connectRealtime({
      playerId: firebaseUser?.uid ?? profile.playerId,
      playerName: profile.playerName,
      heroId: profile.selectedHeroId,
      heroLevel: profile.heroLevels[profile.selectedHeroId] ?? 1,
      accountLevel: profile.accountLevel,
      powerScore,
      titleName: equippedTitle.name,
      dragonId: activeDragonId,
      dragonLevel: activeDragonLevel,
      guildTag: activeGuildTag,
    });

    const unsubSnap = multiplayerService.subscribe((snap) => {
      setRtSnap(snap);
    });

    const unsubMatch = multiplayerService.onMatchStarted((room) => {
      const myCid = multiplayerService.getSnapshot().clientId;
      onLaunchMultiplayerMatch({
        roomId: room.roomId,
        roomName: room.name,
        mode: room.mode,
        mapId: room.mapId,
        isHost: room.hostClientId === myCid,
        campaignStageId: room.campaignStageId ?? null,
        campaignDifficulty: room.campaignDifficulty ?? null,
      });
    });

    return () => {
      unsubSnap();
      unsubMatch();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    firebaseUser?.uid,
    profile.playerId,
    profile.playerName,
    profile.selectedHeroId,
    profile.accountLevel,
    powerScore,
    activeGuildTag,
    profile.campaign.activeDragonId,
    profile.campaign.activeDragonId
      ? profile.campaign.dragons[profile.campaign.activeDragonId]?.level ?? 1
      : 0,
  ]);

  useEffect(() => {
    if (pendingCampaignCoop && pendingCampaignCoop.stageId in CAMPAIGN_STAGE_MAP) {
      const stageDef = CAMPAIGN_STAGE_MAP[pendingCampaignCoop.stageId];
      setTab('rooms');
      setNewRoomMode('coop_dungeon');
      setNewRoomMap(stageDef.mapId);
      setCoopCampaignStageId(stageDef.id);
      setCoopCampaignDifficulty(pendingCampaignCoop.difficulty);
      setNewRoomName(`Co-op: ${stageDef.name}`.slice(0, 36));
    }
  }, [pendingCampaignCoop]);

  useEffect(() => {
    if (tab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [tab, rtSnap.globalChat.length]);

  const refreshLeaderboard = async () => {
    setLoadingLb(true);
    try {
      const rows = await fetchGlobalLeaderboard(50);
      setLeaderboard(rows);
    } catch {
      setCloudNotice('Não foi possível carregar o Ranking Global no momento.');
    } finally {
      setLoadingLb(false);
    }
  };

  const refreshGuilds = async () => {
    setLoadingGuilds(true);
    try {
      const list = await fetchPublicGuilds(40);
      setGuilds(list);
      if (activeGuildId) {
        const members = await fetchGuildMembers(activeGuildId);
        setSelectedGuildMembers(members);
      } else {
        setSelectedGuildMembers([]);
      }
    } catch {
      setCloudNotice('Não foi possível carregar as Guildas no momento.');
    } finally {
      setLoadingGuilds(false);
    }
  };

  const refreshWorldBossHistory = async () => {
    try {
      const rows = await fetchWorldBossHistory(12);
      setWbHistory(rows);
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    if (tab === 'ranking') void refreshLeaderboard();
    if (tab === 'guilds') void refreshGuilds();
    if (tab === 'world_boss') void refreshWorldBossHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, activeGuildId]);

  useEffect(() => {
    if (myGuild) {
      setEditDescInput(myGuild.description);
    }
  }, [myGuild]);

  const showTempNotice = (msg: string) => {
    setCloudNotice(msg);
    window.setTimeout(() => {
      setCloudNotice((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  const handleGoogleSignIn = async () => {
    audioEngine.playUiClick();
    setAuthBusy(true);
    try {
      const user = await signInWithGoogle();
      if (!user) {
        showTempNotice('Redirecionando para o login seguro do Google...');
        return;
      }
      const existing = await loadCloudProfile(user.uid);
      if (existing?.guildId) {
        const list = await fetchPublicGuilds(40);
        const found = list.find((g) => g.guildId === existing.guildId);
        onGuildChanged(existing.guildId, found?.tag ?? '');
      }
      await syncCloudProfile(user, profile, {
        guildId: existing?.guildId ?? activeGuildId,
        guildTag: activeGuildTag,
      });
      showTempNotice('Conta Google conectada e progresso sincronizado na nuvem!');
      if (tab === 'ranking') void refreshLeaderboard();
      if (tab === 'guilds') void refreshGuilds();
    } catch (err) {
      showTempNotice(getFirebaseAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualCloudSync = async () => {
    if (!firebaseUser) return;
    audioEngine.playUiClick();
    setAuthBusy(true);
    try {
      await syncCloudProfile(firebaseUser, profile, {
        guildId: activeGuildId,
        guildTag: activeGuildTag,
      });
      showTempNotice('Progresso salvo na nuvem e Ranking Global atualizado!');
      if (tab === 'ranking') void refreshLeaderboard();
    } catch {
      showTempNotice('Erro ao sincronizar perfil na nuvem.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRestoreFromCloud = async () => {
    if (!firebaseUser) return;
    audioEngine.playUiClick();
    setAuthBusy(true);
    try {
      const cloud = await loadCloudProfile(firebaseUser.uid);
      if (cloud?.profileData) {
        onApplyCloudProfile(cloud.profileData);
        showTempNotice('Save da nuvem restaurado neste dispositivo!');
      } else {
        showTempNotice('Nenhum save anterior encontrado na nuvem.');
      }
    } catch {
      showTempNotice('Erro ao baixar save da nuvem.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    audioEngine.playUiClick();
    setAuthBusy(true);
    try {
      await signOutUser();
      onGuildChanged('', '');
      showTempNotice('Sessão Google encerrada. Save local preservado.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateRoom = () => {
    audioEngine.playUiClick();
    multiplayerService.createRoom(
      newRoomMode,
      newRoomMap,
      newRoomName.trim() || undefined,
      newRoomMode === 'coop_dungeon' ? coopCampaignStageId : null,
      newRoomMode === 'coop_dungeon' && coopCampaignStageId ? coopCampaignDifficulty : null
    );
    setNewRoomName('');
    onClearPendingCampaignCoop?.();
  };

  const handleQuickJoinWorldBossRaid = () => {
    audioEngine.playUiClick();
    const existingWbRoom = rtSnap.rooms.find(
      (r) => r.mode === 'world_boss' && r.members.length < r.maxPlayers
    );
    if (existingWbRoom) {
      multiplayerService.joinRoom(existingWbRoom.roomId);
      setTab('rooms');
    } else {
      const wbMap: MapId = rtSnap.worldBoss?.mapId ?? 'eldoria_ruins';
      multiplayerService.createRoom(
        'world_boss',
        wbMap,
        `Raid: ${rtSnap.worldBoss?.name ?? 'Chefe Mundial'}`
      );
      setTab('rooms');
    }
  };

  const handleCreateGuildSubmit = async () => {
    if (!firebaseUser) {
      showTempNotice('Entre com sua conta Google para fundar uma guilda persistente.');
      return;
    }
    audioEngine.playUiClick();
    setGuildBusy(true);
    try {
      const created = await createGuild(firebaseUser, profile, {
        name: guildNameInput,
        tag: guildTagInput,
        description: guildDescInput || 'Caçadores unidos contra as trevas de Darkoria.',
      });
      onGuildChanged(created.guildId, created.tag);
      setGuildNameInput('');
      setGuildTagInput('');
      setGuildDescInput('');
      showTempNotice(`Guilda [${created.tag}] ${created.name} fundada com sucesso!`);
      await refreshGuilds();
    } catch (err) {
      showTempNotice(err instanceof Error ? err.message : 'Erro ao criar guilda.');
    } finally {
      setGuildBusy(false);
    }
  };

  const handleJoinGuild = async (guild: GuildDoc) => {
    if (!firebaseUser) {
      showTempNotice('Entre com sua conta Google para ingressar em uma guilda.');
      return;
    }
    if (activeGuildId) {
      showTempNotice('Saia da sua guilda atual antes de entrar em outra.');
      return;
    }
    audioEngine.playUiClick();
    setGuildBusy(true);
    try {
      await joinGuild(firebaseUser, profile, guild);
      onGuildChanged(guild.guildId, guild.tag);
      showTempNotice(`Você ingressou em [${guild.tag}] ${guild.name}!`);
      await refreshGuilds();
    } catch (err) {
      showTempNotice(err instanceof Error ? err.message : 'Não foi possível entrar na guilda.');
    } finally {
      setGuildBusy(false);
    }
  };

  const handleLeaveGuild = async (guild: GuildDoc) => {
    if (!firebaseUser) return;
    audioEngine.playUiClick();
    setGuildBusy(true);
    try {
      await leaveGuild(firebaseUser, profile, guild);
      onGuildChanged('', '');
      showTempNotice(
        guild.leaderUid === firebaseUser.uid
          ? `Guilda [${guild.tag}] dissolvida.`
          : `Você deixou a guilda [${guild.tag}].`
      );
      await refreshGuilds();
    } catch (err) {
      showTempNotice(err instanceof Error ? err.message : 'Erro ao sair da guilda.');
    } finally {
      setGuildBusy(false);
    }
  };

  const handleSaveGuildDescription = async () => {
    if (!myGuild || !firebaseUser || myGuild.leaderUid !== firebaseUser.uid) return;
    audioEngine.playUiClick();
    setGuildBusy(true);
    try {
      await updateGuildDescription(myGuild.guildId, editDescInput);
      showTempNotice('Descrição da guilda atualizada.');
      await refreshGuilds();
    } catch {
      showTempNotice('Erro ao atualizar descrição da guilda.');
    } finally {
      setGuildBusy(false);
    }
  };

  const myMemberInRoom = currentRoom?.members.find((m) => m.clientId === rtSnap.clientId) ?? null;

  return (
    <div className="min-h-dvh w-full bg-gradient-to-b from-[#241C3D] via-[#1B1530] to-[#141021] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 overflow-hidden border-b border-amber-400/35 bg-[#211A38]">
        <img src="/assets/images/lobby_kael.webp" alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[50%_18%] opacity-30 brightness-125 saturate-[1.1]" />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#211A38]/95 via-[#211A38]/78 to-[#2A2147]/88" aria-hidden="true" />
        <div className="relative max-w-6xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#181326] border border-purple-500/35 flex items-center justify-center text-slate-200 hover:border-amber-400 cursor-pointer"
              aria-label="Voltar ao Menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" />
                <h1 className="font-display text-lg sm:text-xl font-bold text-amber-100 tracking-wide">
                  MULTIPLAYER ONLINE
                </h1>
              </div>
              <p className="text-xs text-slate-300">
                {rtSnap.connected
                  ? `${rtSnap.onlineCount} caçador(es) conectado(s) · Poder ${powerScore.toLocaleString('pt-BR')}`
                  : rtSnap.reconnecting
                    ? 'Reconectando ao servidor em tempo real...'
                    : 'Conectando ao mundo compartilhado...'}
              </p>
            </div>
          </div>

          {/* Cloud Account Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {firebaseUser ? (
              <>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleManualCloudSync}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-400/45 text-emerald-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Salvar Nuvem</span>
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleRestoreFromCloud}
                  className="min-h-[38px] px-3 rounded-xl bg-[#2E2650] hover:bg-[#251E3D] border border-sky-400/40 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Carregar Nuvem</span>
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignOut}
                  className="min-h-[38px] px-3 rounded-xl bg-[#1B1324] hover:bg-red-950/60 border border-white/15 text-slate-300 hover:text-red-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  title={firebaseUser.email ?? 'Conta conectada'}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] text-xs sm:text-sm font-display font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>Entrar com Google (Nuvem & Ranking)</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Seções do multiplayer" className="relative max-w-6xl mx-auto px-3 sm:px-6 pb-3 grid grid-cols-5 gap-1.5 sm:gap-2">
          {(
            [
              { id: 'rooms', label: 'Salas & Grupos', short: 'Salas', icon: Swords },
              { id: 'world_boss', label: 'Chefe Mundial', short: 'Chefe', icon: Crown },
              { id: 'guilds', label: 'Guildas', short: 'Guildas', icon: Shield },
              { id: 'ranking', label: 'Ranking Global', short: 'Ranking', icon: Trophy },
              { id: 'chat', label: 'Chat Global', short: 'Chat', icon: MessageSquare },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setTab(item.id);
                }}
                aria-pressed={active}
                className={`min-h-[46px] px-1 sm:px-3.5 rounded-xl text-[11px] sm:text-sm font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-amber-400 text-[#241A05] border-amber-200 shadow-[0_6px_18px_rgba(245,197,66,0.35)]'
                    : 'bg-[#2C2349]/90 border-purple-300/30 text-slate-100 hover:border-amber-300/70 hover:bg-[#362B58]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">{item.short}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Alerts */}
      {(cloudNotice || rtSnap.lastError) && (
        <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 pt-3">
          <div className="rounded-xl border border-amber-400/45 bg-[#1B1429] px-4 py-2.5 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3">
            <span>{cloudNotice ?? rtSnap.lastError}</span>
            {cloudNotice && (
              <button
                type="button"
                onClick={() => setCloudNotice(null)}
                className="text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Fechar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <main
        key={tab}
        className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5"
      >
        {tab === 'ranking' ? (
          <PaintedMenuBanner image="/assets/images/lobby_theron.webp" title="Ranking Global de Caçadores" subtitle="Os caçadores mais fortes de Darkoria, em tempo real" accentColor="#F5C542" />
        ) : tab === 'guilds' ? (
          <PaintedMenuBanner image="/assets/images/lobby_morvan.webp" title="Guildas de Darkoria" subtitle="Junte-se a uma guilda e vença junto" accentColor="#A78BFA" />
        ) : tab === 'world_boss' ? (
          <PaintedMenuBanner image="/assets/images/lobby_kael.webp" title="Chefe Mundial" subtitle="Raid global com vida compartilhada ao vivo" accentColor="#FB7185" />
        ) : tab === 'chat' ? (
          <PaintedMenuBanner image="/assets/images/lobby_lunara.webp" title="Chat Global" subtitle="Converse com os caçadores de Darkoria" accentColor="#38BDF8" />
        ) : (
          <PaintedMenuBanner image="/assets/images/lobby_ryker.webp" title="Caçadores de Darkoria" subtitle="Guildas, raids e arena — jogue junto, vença junto" accentColor="#2DD4BF" />
        )}
        {/* TAB 1: ROOMS, CO-OP DUNGEONS & PVP ARENA */}
        {tab === 'rooms' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Active Room OR Create Room */}
            <section className="lg:col-span-5 space-y-4">
              {currentRoom ? (
                <div className="rounded-2xl border border-amber-400/45 bg-[#241D3E] p-4 sm:p-5 space-y-4 shadow-xl">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                        {MODE_LABELS[currentRoom.mode].badge}
                      </span>
                      <h2 className="font-display text-xl font-bold text-amber-100 mt-0.5">
                        {currentRoom.name}
                      </h2>
                      {currentRoom.campaignStageId &&
                        CAMPAIGN_STAGE_MAP[currentRoom.campaignStageId] && (
                          <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/45 text-[11px] font-semibold text-amber-200">
                            <span>
                              Campanha Co-op · {CAMPAIGN_STAGE_MAP[currentRoom.campaignStageId].name}
                            </span>
                            {currentRoom.campaignDifficulty && (
                              <span className="text-sky-300">
                                ({CAMPAIGN_DIFFICULTY_MAP[currentRoom.campaignDifficulty]?.label ?? 'Normal'})
                              </span>
                            )}
                          </div>
                        )}
                      <p className="text-xs text-slate-300 mt-0.5">
                        Mapa: {MAPS.find((m) => m.id === currentRoom.mapId)?.name ?? currentRoom.mapId} ·{' '}
                        {currentRoom.members.length}/{currentRoom.maxPlayers} jogadores ·{' '}
                        <span className={rtSnap.connected ? 'text-emerald-300' : 'text-amber-300'}>
                          {rtSnap.connected ? 'Servidor Autoritativo · Colyseus/WS' : 'Offline Local'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        multiplayerService.leaveRoom();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/40 text-red-100 text-xs font-semibold cursor-pointer"
                    >
                      Sair
                    </button>
                  </div>

                  {/* Room Members */}
                  <div className="space-y-2">
                    {currentRoom.members.map((m) => {
                      const dDef = m.dragonId ? DRAGON_EGG_MAP[m.dragonId] : null;
                      const dEvo = m.dragonId
                        ? getDragonEvolutionStage(m.dragonLevel || 1)
                        : null;
                      return (
                        <div
                          key={m.clientId}
                          className="rounded-xl bg-[#1A142C] border border-white/10 p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <HeroAvatar heroId={m.heroId} size="sm" className="rounded-lg shrink-0" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-100 truncate">
                                {m.playerName}{' '}
                                {m.isHost && (
                                  <span className="text-[10px] text-amber-300 font-bold ml-1">
                                    (LÍDER)
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-300">
                                {HERO_MAP[m.heroId].name} Nv.{m.heroLevel} · Poder{' '}
                                {m.powerScore.toLocaleString('pt-BR')}
                              </div>
                              {dDef && dEvo && (
                                <div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold">
                                  <span
                                    className="inline-block w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: dDef.glowColor }}
                                  />
                                  <span style={{ color: dDef.glowColor }}>
                                    {dDef.dragonName} Nv.{m.dragonLevel}
                                  </span>
                                  <span className="text-slate-300">· {dEvo.label}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              m.ready ? 'text-emerald-300' : 'text-slate-300'
                            }`}
                          >
                            {m.ready ? 'Pronto' : 'Aguardando'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Room Actions */}
                  <div className="flex flex-wrap gap-2">
                    {myMemberInRoom && !myMemberInRoom.isHost && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          multiplayerService.toggleReady(!myMemberInRoom.ready);
                        }}
                        className={`flex-1 min-h-[44px] rounded-xl font-display font-bold text-sm cursor-pointer border ${
                          myMemberInRoom.ready
                            ? 'bg-emerald-950/70 border-emerald-400 text-emerald-100'
                            : 'bg-[#1D1633] border-purple-400/45 text-slate-100'
                        }`}
                      >
                        {myMemberInRoom.ready ? 'Cancelar Pronto' : 'Marcar Pronto'}
                      </button>
                    )}

                    {myMemberInRoom?.isHost && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          multiplayerService.startRoomMatch();
                        }}
                        className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-red-700 via-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>INICIAR PARTIDA 3D</span>
                      </button>
                    )}
                  </div>

                  {/* Room Chat */}
                  <div className="rounded-xl border border-white/10 bg-[#1E1836] overflow-hidden">
                    <div className="px-3 py-2 border-b border-white/10 text-[11px] font-bold text-sky-300 uppercase tracking-wider">
                      Chat do Grupo
                    </div>
                    <div className="h-36 overflow-y-auto p-2.5 space-y-1.5 text-xs">
                      {rtSnap.roomChat.length === 0 ? (
                        <p className="text-slate-500">Combine a estratégia com o grupo...</p>
                      ) : (
                        rtSnap.roomChat.map((msg) => (
                          <div key={msg.id}>
                            <span className="font-bold text-amber-300">{msg.senderName}: </span>
                            <span className="text-slate-200 break-words">{msg.text}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!roomChatInput.trim()) return;
                        multiplayerService.sendChatMessage('room', roomChatInput);
                        setRoomChatInput('');
                      }}
                      className="p-2 border-t border-white/10 flex gap-2"
                    >
                      <input
                        type="text"
                        value={roomChatInput}
                        onChange={(e) => setRoomChatInput(e.target.value)}
                        maxLength={200}
                        placeholder="Mensagem para a sala..."
                        className="flex-1 min-w-0 rounded-lg bg-[#141022] border border-white/15 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#0B0812] font-bold text-xs cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-purple-500/35 bg-[#241D3E] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Plus className="w-5 h-5 text-amber-400" />
                    <h2 className="font-display text-lg font-bold text-amber-100">
                      Criar Nova Sala
                    </h2>
                  </div>

                  {/* Mode Selector */}
                  <div className="grid grid-cols-1 gap-2">
                    {(['coop_dungeon', 'world_boss', 'pvp_arena'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          setNewRoomMode(m);
                        }}
                        className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
                          newRoomMode === m
                            ? 'bg-amber-500/15 border-amber-400 text-amber-100'
                            : 'bg-[#2E2650] border-white/10 text-slate-300 hover:border-purple-400/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm">
                            {MODE_LABELS[m].label}
                          </span>
                          <span className="text-[10px] font-mono-num font-bold text-sky-300">
                            {MODE_LABELS[m].badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-0.5">{MODE_LABELS[m].desc}</p>
                      </button>
                    ))}
                  </div>

                  {/* Campaign Stage Co-op Banner (when launched from CampaignScreen) */}
                  {newRoomMode === 'coop_dungeon' &&
                    coopCampaignStageId &&
                    CAMPAIGN_STAGE_MAP[coopCampaignStageId] && (
                      <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-amber-200 truncate">
                            Missão de Campanha (Co-op 4P): {CAMPAIGN_STAGE_MAP[coopCampaignStageId].name}
                          </div>
                          <div className="text-[11px] text-slate-300">
                            Dificuldade: {CAMPAIGN_DIFFICULTY_MAP[coopCampaignDifficulty]?.label ?? 'Normal'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCoopCampaignStageId(null);
                            onClearPendingCampaignCoop?.();
                          }}
                          className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer shrink-0"
                        >
                          Limpar
                        </button>
                      </div>
                    )}

                  {/* Map Selector */}
                  {newRoomMode !== 'world_boss' && (
                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-300 font-semibold block">
                        Arena 3D
                      </label>
                      <select
                        value={newRoomMap}
                        onChange={(e) => {
                          setNewRoomMap(e.target.value as MapId);
                          setCoopCampaignStageId(null);
                        }}
                        className="w-full rounded-xl bg-[#1E1836] border border-white/15 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                      >
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.difficulty})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-300 font-semibold block">
                      Nome da Sala (opcional)
                    </label>
                    <input
                      type="text"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      maxLength={36}
                      placeholder="Ex: Caçadores de Eldoria"
                      className="w-full rounded-xl bg-[#1E1836] border border-white/15 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!rtSnap.connected}
                    onClick={handleCreateRoom}
                    className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer disabled:opacity-50"
                  >
                    CRIAR SALA MULTIPLAYER
                  </button>
                </div>
              )}
            </section>

            {/* Right: Open Rooms & Live World Presence */}
            <section className="lg:col-span-7 space-y-4">
              <div className="rounded-2xl border border-purple-500/30 bg-[#241D3E] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-100">
                    Salas Ativas ({rtSnap.rooms.length})
                  </h2>
                  <span className="text-xs text-slate-300">
                    Atualização automática em tempo real
                  </span>
                </div>

                {rtSnap.rooms.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 bg-[#1E1836] p-6 text-center text-sm text-slate-300">
                    Nenhuma sala aberta agora. Crie uma sala de Masmorra Co-op, Chefe Mundial ou
                    Arena PvP para convidar outros caçadores!
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {rtSnap.rooms.map((room) => {
                      const isMine = room.roomId === rtSnap.currentRoomId;
                      const full = room.members.length >= room.maxPlayers;
                      const mapName = MAPS.find((m) => m.id === room.mapId)?.name ?? room.mapId;
                      return (
                        <div
                          key={room.roomId}
                          className="rounded-xl bg-[#2E2650] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                                {MODE_LABELS[room.mode].badge}
                              </span>
                              <span className="text-[11px] text-amber-300 font-semibold">
                                {room.status === 'in_match' ? 'Em Combate' : 'No Lobby'}
                              </span>
                            </div>
                            <div className="font-display font-bold text-slate-100 mt-0.5">
                              {room.name}
                            </div>
                            <div className="text-xs text-slate-300">
                              Líder: {room.hostName} · {mapName} · {room.members.length}/
                              {room.maxPlayers} jogadores
                              {room.campaignStageId && CAMPAIGN_STAGE_MAP[room.campaignStageId]
                                ? ` · Campanha: ${CAMPAIGN_STAGE_MAP[room.campaignStageId].name}`
                                : ''}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isMine || full || (room.mode === 'pvp_arena' && room.status === 'in_match')}
                            onClick={() => {
                              audioEngine.playUiClick();
                              multiplayerService.joinRoom(room.roomId);
                            }}
                            className="min-h-[40px] px-4 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 text-xs font-bold cursor-pointer disabled:opacity-45"
                          >
                            {isMine ? 'Na Sala' : full ? 'Lotada' : 'Entrar'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Online Hunters in Shared World */}
              <div className="rounded-2xl border border-purple-500/30 bg-[#241D3E] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-400" />
                    <h3 className="font-display text-base font-bold text-slate-100">
                      Caçadores Conectados ({rtSnap.onlineCount})
                    </h3>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {rtSnap.onlinePlayers.map((p) => {
                    const pDragon = p.dragonId ? DRAGON_EGG_MAP[p.dragonId] : null;
                    const pEvo = p.dragonId
                      ? getDragonEvolutionStage(p.dragonLevel || 1)
                      : null;
                    return (
                      <div
                        key={p.clientId}
                        className="rounded-xl bg-[#2E2650] border border-white/10 p-2.5 flex items-center gap-2.5"
                      >
                        <HeroAvatar heroId={p.heroId} size="sm" className="rounded-lg shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {p.guildTag ? `[${p.guildTag}] ` : ''}
                            {p.playerName}
                          </div>
                          <div className="text-[11px] text-slate-300 truncate">
                            {HERO_MAP[p.heroId].name} Nv.{p.heroLevel} · Poder{' '}
                            {p.powerScore.toLocaleString('pt-BR')}
                          </div>
                          {pDragon && pEvo && (
                            <div className="text-[10px] font-semibold truncate mt-0.5" style={{ color: pDragon.glowColor }}>
                              Dragão: {pDragon.dragonName} Nv.{p.dragonLevel} ({pEvo.label})
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                          {p.status === 'in_match'
                            ? 'Batalha'
                            : p.status === 'in_room'
                              ? 'Sala'
                              : 'Online'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: GLOBAL WORLD BOSS RAID */}
        {tab === 'world_boss' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 rounded-2xl border border-fuchsia-500/45 bg-gradient-to-b from-[#1D0D29] to-[#110B1C] p-5 space-y-4 shadow-xl">
              {rtSnap.worldBoss ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">
                        CHEFE MUNDIAL GLOBAL · FASE {rtSnap.worldBoss.phase}
                      </span>
                      <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-100 mt-1">
                        {rtSnap.worldBoss.name}
                      </h2>
                      <p className="text-sm text-slate-300">
                        {rtSnap.worldBoss.title} · Região: {rtSnap.worldBoss.regionName}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-300">Status da Raid</div>
                      <div className="font-display font-bold text-sm text-amber-300">
                        {rtSnap.worldBoss.active ? 'ATIVO AGORA' : 'RENASCENDO...'}
                      </div>
                    </div>
                  </div>

                  {/* Authoritative Shared HP Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono-num">
                      <span className="text-slate-300">Vida Compartilhada no Servidor</span>
                      <span className="font-bold text-amber-200">
                        {rtSnap.worldBoss.hp.toLocaleString('pt-BR')} /{' '}
                        {rtSnap.worldBoss.maxHp.toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="h-4 w-full rounded-lg bg-[#08040C] border border-fuchsia-400/35 overflow-hidden">
                      <div
                        className="darkoria-shimmer-bar h-full bg-gradient-to-r from-fuchsia-700 via-rose-500 to-amber-400 transition-[width] duration-200"
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100,
                              (rtSnap.worldBoss.hp / Math.max(1, rtSnap.worldBoss.maxHp)) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Raid Launch Button */}
                  <button
                    type="button"
                    disabled={!rtSnap.connected}
                    onClick={handleQuickJoinWorldBossRaid}
                    className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-fuchsia-600 via-red-600 to-amber-500 hover:brightness-110 text-white font-display font-extrabold text-sm sm:text-base tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Flame className="w-5 h-5" />
                    <span>ENTRAR NA RAID DO CHEFE MUNDIAL</span>
                  </button>

                  {/* Live Damage Contributors */}
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <h3 className="font-display text-sm font-bold text-amber-200">
                      Maiores Contribuidores de Dano ({rtSnap.worldBoss.totalParticipants})
                    </h3>
                    {rtSnap.worldBoss.contributors.length === 0 ? (
                      <p className="text-xs text-slate-300">
                        Nenhum dano registrado ainda neste ciclo. Entre na Raid e seja o primeiro!
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {rtSnap.worldBoss.contributors.map((c, idx) => (
                          <div
                            key={c.playerId}
                            className="rounded-lg bg-[#161026] border border-white/10 px-3 py-2 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num font-bold text-amber-300 w-5">
                                #{idx + 1}
                              </span>
                              <HeroAvatar heroId={c.heroId} size="sm" className="w-6 h-6 rounded" />
                              <span className="font-semibold text-slate-100">{c.playerName}</span>
                            </div>
                            <span className="font-mono-num font-bold text-rose-300">
                              {c.damage.toLocaleString('pt-BR')} dano
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-300">Conectando ao Chefe Mundial...</p>
              )}
            </section>

            {/* Hall of Fame (Firestore worldBossHistory) */}
            <section className="lg:col-span-5 rounded-2xl border border-amber-500/30 bg-[#241D3E] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <h3 className="font-display text-base font-bold text-amber-100">
                    Hall da Fama das Raids
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshWorldBossHistory()}
                  className="text-xs text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Atualizar</span>
                </button>
              </div>

              {wbHistory.length === 0 ? (
                <p className="text-xs text-slate-300 leading-relaxed">
                  Quando um Chefe Mundial for abatido por caçadores autenticados, a vitória ficará
                  registrada permanentemente aqui.
                </p>
              ) : (
                <div className="space-y-2">
                  {wbHistory.map((h) => (
                    <div
                      key={h.entryId}
                      className="rounded-xl bg-[#2E2650] border border-white/10 p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-display font-bold text-amber-200">{h.bossName}</div>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playUiClick();
                              void adminDeleteWorldBossHistory(h.entryId)
                                .then(() => {
                                  setWbHistory((prev) =>
                                    prev.filter((item) => item.entryId !== h.entryId)
                                  );
                                  showTempNotice('Registro removido do Hall da Fama pelo Administrador.');
                                })
                                .catch(() =>
                                  showTempNotice('Não foi possível remover o registro.')
                                );
                            }}
                            className="p-1 rounded-md text-red-400 hover:text-red-300 hover:bg-red-950/50 cursor-pointer"
                            title="Remover registro (Admin)"
                            aria-label="Remover registro do Hall da Fama"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="text-slate-300">
                        MVP: <strong className="text-white">{h.topContributorName}</strong> ·{' '}
                        {h.participantCount} caçadores
                      </div>
                      <div className="text-[11px] text-slate-300 font-mono-num">
                        {h.regionName} · {h.totalDamage.toLocaleString('pt-BR')} dano total
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: PERSISTENT GUILDS (FIRESTORE) */}
        {tab === 'guilds' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: My Guild OR Create Guild */}
            <section className="lg:col-span-5 space-y-4">
              {myGuild ? (
                <div className="rounded-2xl border border-amber-400/45 bg-[#241D3E] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono-num font-bold text-amber-300">
                        [{myGuild.tag}]
                      </span>
                      <h2 className="font-display text-2xl font-bold text-amber-100">
                        {myGuild.name}
                      </h2>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Líder: {myGuild.leaderName} · {myGuild.memberCount}/50 membros · Poder{' '}
                        {myGuild.totalPower.toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={guildBusy}
                      onClick={() => void handleLeaveGuild(myGuild)}
                      className="px-3 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/40 text-red-100 text-xs font-semibold cursor-pointer"
                    >
                      {firebaseUser?.uid === myGuild.leaderUid ? 'Dissolver' : 'Sair'}
                    </button>
                  </div>

                  {firebaseUser?.uid === myGuild.leaderUid ? (
                    <div className="space-y-2">
                      <label className="text-xs text-slate-300 font-semibold block">
                        Manifesto da Guilda (Líder)
                      </label>
                      <textarea
                        value={editDescInput}
                        onChange={(e) => setEditDescInput(e.target.value)}
                        maxLength={180}
                        rows={2}
                        className="w-full rounded-xl bg-[#1E1836] border border-white/15 p-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={guildBusy}
                        onClick={() => void handleSaveGuildDescription()}
                        className="px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold cursor-pointer"
                      >
                        Salvar Manifesto
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300 leading-relaxed">{myGuild.description}</p>
                  )}

                  {/* Members Roster */}
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <h3 className="font-display text-sm font-bold text-slate-200">
                      Membros da Guilda ({selectedGuildMembers.length})
                    </h3>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
                      {selectedGuildMembers.map((m) => (
                        <div
                          key={m.uid}
                          className="rounded-lg bg-[#2E2650] border border-white/10 px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <HeroAvatar heroId={m.heroId} size="sm" className="w-7 h-7 rounded" />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 truncate">
                                {m.playerName}{' '}
                                {m.role === 'leader' && (
                                  <span className="text-[10px] text-amber-300">(Líder)</span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-300">
                                {HERO_MAP[m.heroId].name} · Conta Nv.{m.accountLevel}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-num font-bold text-sky-300">
                            {m.powerScore.toLocaleString('pt-BR')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-purple-500/35 bg-[#241D3E] p-5 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-amber-400" />
                    <h2 className="font-display text-lg font-bold text-amber-100">
                      Fundar Nova Guilda
                    </h2>
                  </div>
                  {!firebaseUser && (
                    <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                      Entre com sua conta Google no topo para fundar ou ingressar em uma guilda
                      persistente.
                    </p>
                  )}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-300 font-semibold">Nome da Guilda</label>
                    <input
                      type="text"
                      value={guildNameInput}
                      onChange={(e) => setGuildNameInput(e.target.value)}
                      maxLength={32}
                      placeholder="Ex: Ordem do Crepúsculo"
                      className="w-full rounded-xl bg-[#1E1836] border border-white/15 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-300 font-semibold">
                      Tag (2 a 5 letras/números)
                    </label>
                    <input
                      type="text"
                      value={guildTagInput}
                      onChange={(e) =>
                        setGuildTagInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      maxLength={5}
                      placeholder="Ex: DRK"
                      className="w-full rounded-xl bg-[#1E1836] border border-white/15 px-3 py-2 text-sm font-mono-num uppercase text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-300 font-semibold">Descrição</label>
                    <textarea
                      value={guildDescInput}
                      onChange={(e) => setGuildDescInput(e.target.value)}
                      maxLength={180}
                      rows={2}
                      placeholder="Objetivo da guilda, horários de raid..."
                      className="w-full rounded-xl bg-[#1E1836] border border-white/15 p-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!firebaseUser || guildBusy}
                    onClick={() => void handleCreateGuildSubmit()}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm cursor-pointer disabled:opacity-45"
                  >
                    FUNDAR GUILDA
                  </button>
                </div>
              )}
            </section>

            {/* Right: Public Guild Directory */}
            <section className="lg:col-span-7 rounded-2xl border border-purple-500/30 bg-[#241D3E] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-100">
                  Guildas de Darkoria ({guilds.length})
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshGuilds()}
                  className="text-xs text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingGuilds ? 'animate-spin' : ''}`} />
                  <span>Atualizar</span>
                </button>
              </div>

              {guilds.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#1E1836] p-6 text-center text-sm text-slate-300">
                  Nenhuma guilda fundada ainda. Seja o primeiro a fundar uma Ordem em Darkoria!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {guilds.map((g) => {
                    const isMember = g.guildId === activeGuildId;
                    return (
                      <div
                        key={g.guildId}
                        className="rounded-xl bg-[#2E2650] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-amber-300">
                              [{g.tag}]
                            </span>
                            <span className="font-display font-bold text-slate-100 truncate">
                              {g.name}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">
                            {g.description || 'Guilda ativa de Darkoria.'}
                          </p>
                          <div className="text-[11px] text-slate-300 mt-1 font-mono-num">
                            Líder: {g.leaderName} · {g.memberCount}/50 membros · Poder{' '}
                            {g.totalPower.toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isMember || Boolean(activeGuildId) || !firebaseUser || guildBusy}
                          onClick={() => void handleJoinGuild(g)}
                          className="min-h-[40px] px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-100 text-xs font-bold cursor-pointer disabled:opacity-45"
                        >
                          {isMember ? 'Sua Guilda' : 'Ingressar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: GLOBAL LEADERBOARD (FIRESTORE) */}
        {tab === 'ranking' && (
          <section className="rounded-2xl border border-amber-300/45 bg-gradient-to-b from-[#2E2650] to-[#241D3E] p-4 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-amber-100 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <span>Ranking Global de Caçadores</span>
                  {isAdmin && (
                    <span className="inline-flex items-center gap-1 text-xs font-sans font-bold text-emerald-300">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Modo Admin</span>
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Classificação persistente por Poder de Combate, Chefes Abatidos, Dragões Despertos e Modo Pesadelo
                </p>
                {(profile.stats.nightmareRankingPoints ?? 0) > 0 && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-950/60 border border-rose-400/45 text-[11px] font-bold text-rose-200">
                    <span>
                      Seu Bónus Pesadelo: +{(profile.stats.nightmareRankingPoints ?? 0).toLocaleString('pt-BR')} pts ({profile.stats.nightmareClears ?? 0} vitórias)
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {firebaseUser && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleManualCloudSync}
                    className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Atualizar Meu Ranking</span>
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    aria-pressed={showModeration}
                    onClick={() => setShowModeration((v) => !v)}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                      showModeration
                        ? 'bg-red-500/25 border-red-300/70 text-red-100'
                        : 'bg-[#2E2650] border-white/20 text-slate-200'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{showModeration ? 'Fechar moderação' : 'Moderação'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void refreshLeaderboard()}
                  className="min-h-[38px] px-3 rounded-xl bg-[#2E2650] border border-white/15 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLb ? 'animate-spin' : ''}`} />
                  <span>Recarregar</span>
                </button>
              </div>
            </div>

            {leaderboard.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#1E1836] p-8 text-center text-sm text-slate-300">
                Nenhum caçador registrado ainda no Ranking Global. Entre com sua conta Google para
                registrar seu Poder de Combate!
              </div>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((entry, idx) => {
                  const isMe = firebaseUser?.uid === entry.uid;
                  const rankColor =
                    idx === 0
                      ? 'text-amber-300'
                      : idx === 1
                        ? 'text-slate-200'
                        : idx === 2
                          ? 'text-orange-300'
                          : 'text-slate-300';
                  return (
                    <div
                      key={entry.uid}
                      className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-3 ${
                        idx === 0
                          ? 'bg-gradient-to-r from-amber-400/30 via-[#3A2F5C] to-[#2E2650] border-amber-300/80 shadow-[0_8px_24px_rgba(245,197,66,0.22)]'
                          : idx === 1
                            ? 'bg-gradient-to-r from-slate-300/20 via-[#342B57] to-[#2E2650] border-slate-200/50'
                            : idx === 2
                              ? 'bg-gradient-to-r from-orange-400/20 via-[#342B57] to-[#2E2650] border-orange-300/50'
                              : isMe
                                ? 'bg-amber-400/15 border-amber-300/70'
                                : 'bg-[#2E2650] border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`font-mono-num text-lg font-extrabold w-10 shrink-0 ${rankColor}`}>
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                        </span>
                        <HeroAvatar heroId={entry.heroId} size="md" className="rounded-xl shrink-0 ring-2 ring-amber-300/40" />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm text-slate-100 truncate">
                            {entry.guildTag ? `[${entry.guildTag}] ` : ''}
                            {entry.playerName}
                          </div>
                          <div className="text-[11px] text-amber-300/90 truncate">
                            {entry.titleName} · {HERO_MAP[entry.heroId].name} · Conta Nv.
                            {entry.accountLevel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs font-mono-num">
                        <div className="text-right">
                          <div className="text-[10px] text-slate-300">Poder</div>
                          <div className="font-extrabold text-amber-200">
                            {entry.powerScore.toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <div className="text-right hidden md:block">
                          <div className="text-[10px] text-slate-300">Survival</div>
                          <div className="font-bold text-orange-300">
                            {`${String(Math.floor((entry.bestSurvivalSec ?? 0) / 60)).padStart(2, '0')}:${String(Math.floor((entry.bestSurvivalSec ?? 0) % 60)).padStart(2, '0')}`}{' '}
                            <span className="text-[10px] text-slate-300">
                              ({entry.bestSurvivalKills ?? 0})
                            </span>
                          </div>
                        </div>
                        <div className="text-right hidden sm:block">
                          <div className="text-[10px] text-slate-300">Chefes</div>
                          <div className="font-bold text-rose-300">{entry.bossesDefeated}</div>
                        </div>
                        <div className="text-right hidden sm:block">
                          <div className="text-[10px] text-slate-300">Dragões</div>
                          <div className="font-bold text-purple-300">{entry.dragonCount}/5</div>
                        </div>
                        {isAdmin && showModeration && (
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playUiClick();
                              void adminDeleteLeaderboardEntry(entry.uid)
                                .then(() => {
                                  setLeaderboard((prev) =>
                                    prev.filter((item) => item.uid !== entry.uid)
                                  );
                                  showTempNotice(
                                    `Entrada de ${entry.playerName} removida do Ranking.`
                                  );
                                })
                                .catch(() =>
                                  showTempNotice('Não foi possível remover a entrada do Ranking.')
                                );
                            }}
                            className="p-1.5 rounded-lg bg-red-950/50 border border-red-500/35 text-red-300 hover:text-red-200 hover:bg-red-900/60 cursor-pointer"
                            title="Moderar / Remover do Ranking (Admin)"
                            aria-label={`Remover ${entry.playerName} do Ranking`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: GLOBAL REAL-TIME CHAT */}
        {tab === 'chat' && (
          <section className="rounded-2xl border border-sky-500/35 bg-[#241D3E] overflow-hidden flex flex-col h-[66vh] min-h-[420px]">
            <div className="px-4 py-3 border-b border-white/10 bg-[#2A2147] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <h2 className="font-display text-base font-bold text-slate-100">
                  Chat Global de Darkoria
                </h2>
              </div>
              <span className="text-xs text-emerald-300 font-mono-num">
                {rtSnap.onlineCount} online
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-sm">
              {rtSnap.globalChat.length === 0 ? (
                <p className="text-slate-300 text-xs text-center py-10">
                  O canal global está pronto. Cumprimente os caçadores ou recrute para sua sala!
                </p>
              ) : (
                rtSnap.globalChat.map((m) => {
                  const isSystem = m.senderClientId === 'system';
                  const timeStr = new Date(m.timestamp).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl px-3 py-2 border ${
                        isSystem
                          ? 'bg-amber-500/12 border-amber-400/45'
                          : 'bg-[#2E2650] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-0.5">
                        <span className="font-bold text-amber-300">
                          {m.guildTag ? `[${m.guildTag}] ` : ''}
                          {m.senderName}
                        </span>
                        <span className="font-mono-num text-[10px] text-slate-500">{timeStr}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 break-words">{m.text}</p>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!globalChatInput.trim()) return;
                multiplayerService.sendChatMessage('global', globalChatInput);
                setGlobalChatInput('');
              }}
              className="p-3 border-t border-white/10 bg-[#241D3E] flex gap-2"
            >
              <input
                type="text"
                value={globalChatInput}
                onChange={(e) => setGlobalChatInput(e.target.value)}
                maxLength={220}
                placeholder="Digite sua mensagem no chat global..."
                className="flex-1 min-w-0 rounded-xl bg-[#161126] border border-white/15 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={!rtSnap.connected}
                className="min-h-[44px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#070812] font-display font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-45"
              >
                <Send className="w-4 h-4" />
                <span>Enviar</span>
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
