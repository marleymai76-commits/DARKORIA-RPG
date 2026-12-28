import { useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Cloud,
  Crown,
  Database,
  Edit3,
  Flame,
  Gift,
  HardDrive,
  Lock,
  LogIn,
  LogOut,
  MailWarning,
  RefreshCw,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  User,
} from 'lucide-react';
import { getProfileLegacyBonus } from '../data/accountLegacy';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import {
  ACHIEVEMENTS,
  getAchievementProgress,
  getClaimableAchievementsCount,
  getEquippedTitle,
  getUnlockedTitleIds,
  PLAYER_TITLES,
  TITLE_MAP,
} from '../data/progression';
import { audioEngine } from '../services/audio';
import { resendVerificationEmail } from '../services/firebase';
import { useIsAdminVerified } from '../hooks/useIsAdminVerified';
import { getAccountXpForLevel } from '../services/storage';
import { DEFAULT_PREMIUM_PRODUCTS, RELIC_SETS } from '../data/premiumEconomy';
import {
  EquipmentItem,
  EquipmentSlot,
  HeroId,
  PlayerProfile,
  PremiumCategoryId,
  PremiumLoadoutPreset,
} from '../types/game';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';
import { HeroAvatar } from './HeroAvatar';
import { HunterEquipmentPanel } from './HunterEquipmentPanel';
import { HeroArtShowcase } from './HeroArtShowcase';
import { getEquippedHeroSkin } from '../data/skins';
import { ITEM_TYPE_ART } from '../data/itemTypeArt';
import { REWARD_ART } from '../data/rewardArt';


// O Relicário (ideia do Claude, 2026-12-28): conquista vira
// medalha-relíquia — pintura central, aro por tier (ferro, bronze,
// prata, ouro), selo de cera e fita na cor da categoria.
const RELICARIO_CATEGORIA: Record<string, { arte: string; fita: string }> = {
  combate: { arte: REWARD_ART.espada, fita: '#dc2626' },
  campanha: { arte: REWARD_ART.pergaminho, fita: '#7c3aed' },
  colecao: { arte: REWARD_ART.ovo, fita: '#059669' },
  forja: { arte: ITEM_TYPE_ART.manoplas, fita: '#ea580c' },
};
function aroDoTier(cristais: number): string {
  if (cristais >= 100) return 'linear-gradient(145deg,#fde68a,#b45309 55%,#f59e0b)';
  if (cristais >= 50) return 'linear-gradient(145deg,#f1f5f9,#64748b 55%,#cbd5e1)';
  if (cristais >= 30) return 'linear-gradient(145deg,#fdba74,#9a3412 55%,#c2703d)';
  return 'linear-gradient(145deg,#d4d4d8,#52525b 55%,#a1a1aa)';
}
function MedalhaRelicario({ categoria, cristais, ativa }: { categoria: string; cristais: number; ativa: boolean }) {
  const c = RELICARIO_CATEGORIA[categoria] ?? RELICARIO_CATEGORIA.campanha;
  return (
    <div className="relative shrink-0 w-[76px] flex flex-col items-center" aria-hidden>
      <div className="flex -mb-2 z-0">
        <span className="block w-3.5 h-7 -rotate-[18deg] rounded-b-sm" style={{ background: c.fita }} />
        <span className="block w-3.5 h-7 rotate-[18deg] rounded-b-sm -ml-1" style={{ background: c.fita, filter: 'brightness(0.75)' }} />
      </div>
      <div
        className={`relative z-10 w-16 h-16 rounded-full p-[3px] ${ativa ? '' : 'grayscale-[0.55] opacity-80'}`}
        style={{ background: aroDoTier(cristais), boxShadow: ativa ? '0 0 16px rgba(245,158,11,0.45)' : '0 4px 10px rgba(0,0,0,0.6)' }}
      >
        <img src={c.arte} alt="" draggable={false} className="w-full h-full rounded-full object-cover select-none" />
        <img src={ITEM_TYPE_ART.selo} alt="" draggable={false} className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full object-cover select-none" />
      </div>
    </div>
  );
}

interface ProfileScreenProps {
  profile: PlayerProfile;
  firebaseUser: FirebaseUser | null;
  onUpdateName: (name: string) => void;
  onClaimAchievement: (achievementId: string) => void;
  onEquipTitle: (titleId: string) => void;
  onEquipItem?: (item: EquipmentItem, targetSlot: EquipmentSlot) => void;
  onUnequipSlot?: (slot: EquipmentSlot) => void;
  onOpenLogin: () => void;
  onOpenGoogleDrive?: () => void;
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  onEquipCosmetic?: (
    slot:
      | 'hero_skin'
      | 'weapon_skin'
      | 'armor_skin'
      | 'mount'
      | 'skill_vfx'
      | 'entrance_effect'
      | 'emote'
      | 'collection_aura',
    cosmeticId: string | null,
    heroId?: HeroId
  ) => Promise<void> | void;
  onSaveLoadoutPreset?: (slotIndex: number, name: string) => Promise<void> | void;
  onApplyLoadoutPreset?: (preset: PremiumLoadoutPreset) => void;
  onSignOut: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onBack: () => void;
}

export function ProfileScreen({
  profile,
  firebaseUser,
  onUpdateName,
  onClaimAchievement,
  onEquipTitle,
  onEquipItem,
  onUnequipSlot,
  onOpenLogin,
  onOpenGoogleDrive,
  onOpenDiamondMarket,
  onEquipCosmetic,
  onSaveLoadoutPreset,
  onApplyLoadoutPreset,
  onSignOut,
  onRefreshVerification,
  onBack,
}: ProfileScreenProps) {
  const [editing, setEditing] = useState(false);
  const isAdmin = useIsAdminVerified(firebaseUser);
  const [draftName, setDraftName] = useState(profile.playerName);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [previewHeroId, setPreviewHeroId] = useState<HeroId>(profile.selectedHeroId);

  const activeHero = HERO_MAP[previewHeroId] ?? HERO_MAP[profile.selectedHeroId];
  const activeHeroLevel = profile.heroLevels[activeHero.id] ?? 1;
  const activeDragonId = profile.campaign?.activeDragonId ?? null;
  const activeDragonState = activeDragonId ? profile.campaign?.dragons?.[activeDragonId] : null;
  const showDragonId = activeDragonState?.unlocked ? activeDragonId : null;

  const xpNeeded = getAccountXpForLevel(profile.accountLevel);
  const winRate =
    profile.stats.matchesPlayed > 0
      ? Math.round((profile.stats.matchesWon / profile.stats.matchesPlayed) * 100)
      : 0;

  const equippedTitle = getEquippedTitle(profile);
  const unlockedTitleIds = new Set(getUnlockedTitleIds(profile));
  const claimedAchievementIds = new Set(profile.claimedAchievements ?? []);
  const claimableAchievements = getClaimableAchievementsCount(profile);
  const legacyBonus = getProfileLegacyBonus(profile);

  const saveName = () => {
    const clean = draftName.trim();
    if (clean.length >= 2) {
      onUpdateName(clean.slice(0, 24));
    } else {
      setDraftName(profile.playerName);
    }
    setEditing(false);
  };

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-purple-500/20 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onBack();
            }}
            className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/50 cursor-pointer"
            aria-label="Voltar ao menu"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
              Perfil do Caçador
            </h1>
            <p className="text-xs text-slate-400">
              Títulos equipáveis, conquistas de Darkoria, estatísticas e histórico
            </p>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Vitrine em arte pintada (mesma do lobby) */}
        <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#161026] via-[#0d0917] to-[#08060e] overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.65)]">
          {/* Arte com giro 360° por arrasto */}
          <div className="relative w-full h-[390px] sm:h-[440px]">
            <HeroArtShowcase heroId={activeHero.id} activeDragonId={showDragonId} skinFilter={getEquippedHeroSkin(profile, activeHero.id)?.artFilter} />
          </div>

          {/* Identity Strip & Quick Hero Switcher */}
          <div className="border-t border-amber-400/20 bg-[#0d0a16]/95 px-4 sm:px-6 py-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  {editing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftName}
                        maxLength={24}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveName();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#09080E] border border-amber-400/60 text-sm text-white focus:outline-none"
                        aria-label="Nome do jogador"
                      />
                      <button
                        type="button"
                        onClick={saveName}
                        className="min-h-[36px] px-3 rounded-lg bg-amber-500 text-[#0B0812] text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        Salvar
                      </button>
                    </div>
                  ) : (
                    <>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-50">
                        {profile.playerName}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(profile.playerName);
                          setEditing(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                        aria-label="Editar nome"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold" style={{ color: equippedTitle.color }}>
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    {equippedTitle.name}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-300 font-semibold">
                    {activeHero.name} Nv. {activeHeroLevel}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-amber-300" />
                    Conta Nv. {profile.accountLevel}
                  </span>
                </div>
              </div>

              <div className="w-full sm:w-56">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>XP da Conta</span>
                  <span className="font-mono-num">
                    {profile.accountXp} / {xpNeeded}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-black/75 overflow-hidden border border-white/10">
                  <div
                    className="darkoria-shimmer-bar h-full bg-gradient-to-r from-purple-500 via-sky-400 to-amber-400"
                    style={{
                      width: `${Math.min(100, (profile.accountXp / Math.max(1, xpNeeded)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Troca de herói da vitrine */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1">
              {profile.unlockedHeroes.map((hid) => {
                const h = HERO_MAP[hid];
                if (!h) return null;
                const isActive = activeHero.id === hid;
                return (
                  <button
                    key={hid}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setPreviewHeroId(hid);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? 'border-amber-300/80 bg-amber-500/20 text-amber-100'
                        : 'border-white/10 bg-black/35 text-slate-300 hover:border-amber-400/40'
                    }`}
                  >
                    {h.name}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Real Attributes & Equipment Manager */}
        {onEquipItem && onUnequipSlot && (
          <HunterEquipmentPanel
            profile={profile}
            heroId={activeHero.id}
            onEquipItem={onEquipItem}
            onUnequipSlot={onUnequipSlot}
          />
        )}

        {/* Aparência Astral, Relíquias & Loadouts Salvos */}
        {(() => {
          const pe = profile.premiumEconomy;
          const unlockedPresets = pe?.unlockedLoadoutPresets ?? 2;
          const presets = pe?.loadoutPresets ?? [];
          const ownedCosmeticSet = new Set(pe?.ownedProductIds ?? []);
          const eq = pe?.equippedCosmetics;
          const activeAuraSet = RELIC_SETS.find((s) =>
            s.milestones.some((m) => m.unlockAuraId && m.unlockAuraId === eq?.collectionAuraId)
          );
          const mountDef = DEFAULT_PREMIUM_PRODUCTS.find((p) => p.id === eq?.mountId);
          const emoteDef = DEFAULT_PREMIUM_PRODUCTS.find((p) => p.id === eq?.emoteId);
          const ownedEmotes = DEFAULT_PREMIUM_PRODUCTS.filter(
            (p) => p.utilityType === 'emote' && ownedCosmeticSet.has(p.id)
          );

          return (
            <section className="rounded-2xl bg-[#120F1D] border border-sky-500/30 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-sky-200 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-400" />
                    <span>Identidade Astral, Montaria &amp; Loadouts Rápidos</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Relíquias, emotes, montarias visuais e predefinições de equipamento salvas
                  </p>
                </div>
                {onOpenDiamondMarket && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onOpenDiamondMarket('reliquias');
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-xs font-bold text-sky-200 cursor-pointer"
                  >
                    Loja de Cristais →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#0D0A16] border border-white/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    Montaria Visual
                  </div>
                  <div className="font-semibold text-amber-200 mt-1">
                    {mountDef ? mountDef.name : 'Nenhuma equipada'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D0A16] border border-white/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    Aura de Relíquia
                  </div>
                  <div className="font-semibold text-purple-200 mt-1">
                    {activeAuraSet
                      ? `${activeAuraSet.name}`
                      : `${pe?.ownedRelicIds?.length ?? 0} relíquia(s) coletada(s)`}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D0A16] border border-white/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    Emote Especial
                  </div>
                  <div className="font-semibold text-sky-200 mt-1">
                    {emoteDef
                      ? emoteDef.name
                      : ownedEmotes.length > 0
                        ? 'Disponível para equipar'
                        : 'Nenhum desbloqueado'}
                  </div>
                  {ownedEmotes.length > 0 && onEquipCosmetic && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ownedEmotes.map((em) => (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick();
                            void onEquipCosmetic('emote', eq?.emoteId === em.id ? null : em.id);
                          }}
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                            eq?.emoteId === em.id
                              ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                              : 'bg-black/40 border-white/15 text-slate-300'
                          }`}
                        >
                          {em.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Loadout Presets */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-200">
                    Predefinições de Loadout ({presets.length}/{unlockedPresets} slots liberados)
                  </span>
                  {unlockedPresets < 5 && onOpenDiamondMarket && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onOpenDiamondMarket('vitrine', 'conveniencia');
                      }}
                      className="text-sky-300 hover:text-sky-200 font-semibold cursor-pointer"
                    >
                      + Desbloquear slot extra →
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {Array.from({ length: unlockedPresets }, (_, idx) => {
                    const preset = presets[idx] ?? null;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#0D0A16] border border-purple-500/25 p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100 truncate">
                            {preset ? preset.name : `Slot de Loadout #${idx + 1}`}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {preset
                              ? `${Object.values(preset.equipped).filter(Boolean).length}/6 equipamentos`
                              : 'Vazio — salve seu conjunto atual'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {preset && onApplyLoadoutPreset && (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                onApplyLoadoutPreset(preset);
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold cursor-pointer"
                            >
                              Usar
                            </button>
                          )}
                          {onSaveLoadoutPreset && (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                void onSaveLoadoutPreset(
                                  idx,
                                  `${activeHero.name} #${idx + 1}`
                                );
                              }}
                              className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
                            >
                              Salvar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}

        {/* Cloud Account Binding / Status */}
        <section className="rounded-2xl bg-[#120F1D] border border-amber-400/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {firebaseUser ? (
            <>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-100">
                  {firebaseUser.emailVerified ? (
                    <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <MailWarning className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    {firebaseUser.emailVerified
                      ? isAdmin
                        ? 'Conta Administradora · Cloud Save Ativo'
                        : 'Conta Vinculada · Cloud Save Ativo'
                      : 'Conta Conectada · Aguardando Confirmação de E-mail'}
                  </span>
                </div>
                {isAdmin && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Privilégio de Administrador Oficial ativo no Firestore</span>
                  </div>
                )}
                <p className="text-xs text-slate-300">
                  {firebaseUser.email || firebaseUser.displayName || 'Usuário Firebase'} —{' '}
                  {firebaseUser.emailVerified
                    ? 'Seu progresso, dragões, equipamentos e Passe de Batalha estão protegidos na nuvem.'
                    : 'Clique no link enviado ao seu e-mail para habilitar a sincronização na nuvem e o Ranking Global.'}
                </p>
                {accountNotice && (
                  <p className="text-xs text-emerald-300 font-medium">{accountNotice}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!firebaseUser.emailVerified && (
                  <>
                    <button
                      type="button"
                      disabled={accountBusy}
                      onClick={() => {
                        audioEngine.playUiClick();
                        setAccountBusy(true);
                        setAccountNotice(null);
                        void onRefreshVerification()
                          .then((ok) =>
                            setAccountNotice(
                              ok
                                ? 'E-mail verificado! Cloud Save e Ranking Global ativados.'
                                : 'Ainda não confirmado. Verifique sua caixa de entrada.'
                            )
                          )
                          .finally(() => setAccountBusy(false));
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Já verifiquei</span>
                    </button>
                    <button
                      type="button"
                      disabled={accountBusy}
                      onClick={() => {
                        audioEngine.playUiClick();
                        setAccountBusy(true);
                        void resendVerificationEmail(firebaseUser)
                          .then(() => setAccountNotice('E-mail de confirmação reenviado!'))
                          .catch(() =>
                            setAccountNotice('Aguarde alguns instantes antes de reenviar.')
                          )
                          .finally(() => setAccountBusy(false));
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Reenviar link
                    </button>
                  </>
                )}
                {onOpenGoogleDrive && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onOpenGoogleDrive();
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-sky-950/70 hover:bg-sky-900/75 border border-sky-400/45 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5 text-sky-300" />
                    <span>Google Drive</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={() => {
                    audioEngine.playUiClick();
                    setAccountBusy(true);
                    void onSignOut().finally(() => setAccountBusy(false));
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#1A132B] hover:bg-[#241A3B] border border-purple-400/35 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-300" />
                  <span>Trocar Conta</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                  <Database className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Sessão de Convidado (Save Apenas Local)</span>
                </div>
                <p className="text-xs text-slate-300">
                  Vincule uma conta Google ou E-mail a qualquer momento sem perder seus dragões, equipamentos ou Passe de Batalha, e libere o Ranking Global.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenGoogleDrive && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onOpenGoogleDrive();
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-950/75 hover:bg-sky-900/80 border border-sky-400/45 text-sky-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <HardDrive className="w-4 h-4 text-sky-300" />
                    <span>Google Drive</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenLogin();
                  }}
                  className="darkoria-btn-press min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-[#0B0812] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_18px_rgba(245,158,11,0.28)]"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Vincular Conta / Login</span>
                </button>
              </div>
            </>
          )}
        </section>

        {/* Lifetime Stats */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/20 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Trophy className="w-4 h-4 text-amber-400" />
              Vitórias / Partidas
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-50 mt-1.5">
              {profile.stats.matchesWon}/{profile.stats.matchesPlayed}
            </div>
            <div className="text-xs text-emerald-400 mt-0.5 font-mono-num">
              {winRate}% taxa de vitória
            </div>
          </div>

          <div className="rounded-xl bg-[#120F1D] border border-purple-500/20 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Skull className="w-4 h-4 text-red-400" />
              Monstros Abatidos
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-50 mt-1.5">
              {profile.stats.totalKills.toLocaleString('pt-BR')}
            </div>
          </div>

          <div className="rounded-xl bg-[#120F1D] border border-purple-500/20 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Crown className="w-4 h-4 text-purple-400" />
              Chefes Derrotados
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-50 mt-1.5">
              {profile.stats.bossesDefeated}
            </div>
          </div>

          <div className="rounded-xl bg-[#120F1D] border border-purple-500/20 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Swords className="w-4 h-4 text-sky-400" />
              Dano Acumulado
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-50 mt-1.5">
              {profile.stats.totalDamageDealt.toLocaleString('pt-BR')}
            </div>
          </div>

          <div className="rounded-xl bg-[#120F1D] border border-orange-500/30 p-4 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-xs text-orange-300">
              <Flame className="w-4 h-4 text-orange-400" />
              Recorde Survival
            </div>
            <div className="font-mono-num text-xl font-bold text-amber-200 mt-1.5">
              {`${String(Math.floor((profile.stats.bestSurvivalSec ?? 0) / 60)).padStart(2, '0')}:${String(Math.floor((profile.stats.bestSurvivalSec ?? 0) % 60)).padStart(2, '0')}`}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
              {profile.stats.bestSurvivalKills ?? 0} abates máx.
            </div>
          </div>
        </section>

        {/* Account Legacy Bonus */}
        <section className="rounded-2xl bg-[#120F1D] border border-amber-500/25 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-amber-200">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Legado da Conta · Progresso Global</span>
            </div>
            <span className="text-xs text-slate-400 font-mono-num">
              {legacyBonus.totalHeroLevels} Nv. Heróis · {legacyBonus.totalDragonLevels} Nv. Dragões
            </span>
          </div>
          <p className="text-xs text-slate-300">
            A cada 5 níveis somados de heróis, toda a conta ganha +2% de Dano e Vida Máxima. A cada 5 níveis somados de dragões, ganha +3% de Essência e +2% de Ouro nas partidas.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#0D0A16] border border-red-500/25 px-3 py-2">
              <div className="text-slate-400">Dano Global</div>
              <div className="font-mono-num font-bold text-red-300 mt-0.5">
                +{Math.round(legacyBonus.globalDamagePct * 100)}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0A16] border border-emerald-500/25 px-3 py-2">
              <div className="text-slate-400">Vida Máxima</div>
              <div className="font-mono-num font-bold text-emerald-300 mt-0.5">
                +{Math.round(legacyBonus.globalMaxHpPct * 100)}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0A16] border border-purple-500/25 px-3 py-2">
              <div className="text-slate-400">Essência Elemental</div>
              <div className="font-mono-num font-bold text-purple-300 mt-0.5">
                +{Math.round(legacyBonus.globalEssenceGainPct * 100)}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0A16] border border-amber-500/25 px-3 py-2">
              <div className="text-slate-400">Ouro em Batalha</div>
              <div className="font-mono-num font-bold text-amber-300 mt-0.5">
                +{Math.round(legacyBonus.globalCoinsGainPct * 100)}%
              </div>
            </div>
          </div>
        </section>

        {/* Equipable Titles */}
        <section className="rounded-2xl bg-[#120F1D] border border-purple-500/25 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <h3 className="font-display text-base font-bold text-amber-200">
                Títulos Equipáveis
              </h3>
            </div>
            <span className="text-xs font-mono-num text-slate-400">
              {unlockedTitleIds.size}/{PLAYER_TITLES.length} desbloqueados
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PLAYER_TITLES.map((title) => {
              const isUnlocked = unlockedTitleIds.has(title.id);
              const isEquipped = equippedTitle.id === title.id;
              return (
                <button
                  key={title.id}
                  type="button"
                  disabled={!isUnlocked || isEquipped}
                  onClick={() => {
                    if (!isUnlocked || isEquipped) return;
                    audioEngine.playUiClick();
                    onEquipTitle(title.id);
                  }}
                  className={`rounded-xl p-3.5 border text-left transition-colors ${
                    isEquipped
                      ? 'bg-[#1F1836] border-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.18)]'
                      : isUnlocked
                        ? 'bg-[#171228] border-purple-500/30 hover:border-amber-400/60 cursor-pointer'
                        : 'bg-[#0E0B17] border-white/10 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <img src={ITEM_TYPE_ART.selo} alt="" draggable={false} className={`w-8 h-8 rounded-full object-cover shrink-0 select-none ${isUnlocked ? '' : 'grayscale opacity-50'}`} />
                      <span
                        className="font-display text-sm font-bold tracking-wide"
                        style={{ color: isUnlocked ? title.color : '#94A3B8', textShadow: isUnlocked ? '0 1px 0 rgba(0,0,0,0.9), 0 -1px 0 rgba(255,255,255,0.14)' : undefined }}
                      >
                        {title.name}
                      </span>
                    </span>
                    {isEquipped ? (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-amber-300 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Equipado
                      </span>
                    ) : isUnlocked ? (
                      <span className="text-[11px] text-sky-300 font-semibold shrink-0">
                        Equipar
                      </span>
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-snug">{title.description}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Achievements */}
        <section className="rounded-2xl bg-[#120F1D] border border-purple-500/25 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="font-display text-base font-bold text-amber-200">
                Conquistas de Darkoria · O Relicário
              </h3>
            </div>
            <span className="text-xs font-mono-num text-amber-300">
              {claimableAchievements > 0
                ? `${claimableAchievements} pronta(s) para resgatar`
                : `${claimedAchievementIds.size}/${ACHIEVEMENTS.length} concluídas`}
            </span>
          </div>

          <div className="space-y-3">
            {ACHIEVEMENTS.map((ach) => {
              const progress = Math.min(ach.target, getAchievementProgress(profile, ach));
              const pct = Math.min(100, (progress / Math.max(1, ach.target)) * 100);
              const claimed = claimedAchievementIds.has(ach.id);
              const ready = !claimed && progress >= ach.target;
              const unlockedTitle = ach.unlockTitleId ? TITLE_MAP[ach.unlockTitleId] : null;

              return (
                <div
                  key={ach.id}
                  className={`rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                    ready
                      ? 'bg-[#1D1631] border-amber-400/75'
                      : 'bg-[#161224] border-purple-500/20'
                  }`}
                >
                  <MedalhaRelicario categoria={ach.category} cristais={ach.rewardCrystals} ativa={claimed || ready} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-sm sm:text-base font-bold text-slate-100">
                        {ach.title}
                      </h4>
                      <span className="font-mono-num text-xs font-semibold text-slate-300 shrink-0">
                        {progress}/{ach.target}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">{ach.description}</p>

                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-black/65 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          claimed
                            ? 'bg-emerald-500'
                            : ready
                              ? 'bg-amber-400'
                              : 'bg-purple-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="flex items-center gap-1 text-amber-300 font-mono-num">
                        <img src={REWARD_ART.ouro} alt="" className="w-5 h-5 rounded object-cover" /> +{ach.rewardCoins} ouro
                      </span>
                      <span className="flex items-center gap-1 text-sky-300 font-mono-num">
                        <img src={REWARD_ART.cristal} alt="" className="w-5 h-5 rounded object-cover" /> +{ach.rewardCrystals} cristais
                      </span>
                      {unlockedTitle && (
                        <span
                          className="font-semibold"
                          style={{ color: unlockedTitle.color }}
                        >
                          Título: {unlockedTitle.name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {claimed ? (
                      <div className="min-h-[40px] px-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Resgatada</span>
                      </div>
                    ) : ready ? (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playChestOpen();
                          onClaimAchievement(ach.id);
                        }}
                        className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Gift className="w-4 h-4" />
                        <span>Resgatar</span>
                      </button>
                    ) : (
                      <div className="min-h-[40px] px-3.5 rounded-xl bg-[#110D1B] border border-white/10 text-slate-400 text-xs font-medium flex items-center justify-center whitespace-nowrap">
                        Em progresso
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Match History */}
        <section className="rounded-2xl bg-[#120F1D] border border-purple-500/20 p-5">
          <h3 className="font-display text-base font-bold text-amber-200 mb-3">
            Histórico Recente de Partidas
          </h3>
          {profile.matchHistory.length === 0 ? (
            <p className="text-sm text-slate-400">
              Nenhuma partida concluída ainda. Inicie uma caçada em Darkoria Hunt para registrar seu histórico.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {profile.matchHistory.map((m) => {
                const hero = HERO_MAP[m.heroId];
                const map = MAP_LOOKUP[m.mapId];
                return (
                  <div
                    key={m.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <HeroAvatar heroId={m.heroId} size="sm" />
                      <div>
                        <div className="font-semibold text-slate-100">
                          {hero.name} · {map.name}
                        </div>
                        <div className="text-xs text-slate-400 font-mono-num">
                          {m.kills} abates · Nv.{m.levelReached} ·{' '}
                          {m.bossDefeated ? 'Chefe derrotado' : `${m.durationPlayedSec}s`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`text-xs font-bold ${
                          m.victory ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {m.victory ? 'VITÓRIA' : 'DERROTA'}
                      </div>
                      <div className="text-xs text-amber-300 font-mono-num">
                        +{m.coinsEarned} ouro · +{m.crystalsEarned} cristais
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Persistence Architecture Note */}
        <section className="rounded-xl bg-[#100D19] border border-white/10 p-4 flex items-start gap-3 text-xs text-slate-400">
          <Database className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-slate-200">
              {firebaseUser && firebaseUser.emailVerified
                ? 'Sincronização Automática em Nuvem Ativa:'
                : 'Armazenamento Local Ativo:'}
            </strong>{' '}
            {firebaseUser && firebaseUser.emailVerified
              ? 'Seu progresso é salvo automaticamente neste dispositivo e sincronizado com o Firestore em tempo real.'
              : 'Seu progresso está salvo neste navegador. Vincule uma conta verificada para habilitar backup automático na nuvem e Ranking Global.'}
          </div>
        </section>
      </main>
    </div>
  );
}
