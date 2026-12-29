import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Flame,
  Home,
  Package,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { RewardArt } from './RewardArt';
import {
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
} from '../data/campaign';
import { DRAGON_EGG_MAP } from '../data/dragons';
import { BOSS_MAP } from '../data/enemies';
import { RARITY_META } from '../data/equipment';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import { ENEMY_CATEGORY_META } from '../data/villains';
import { audioEngine } from '../services/audio';
import { CampaignDifficulty, HeroId, MatchResult } from '../types/game';

/** Cena pintada oficial do herói (mesma arte do lobby, já em cache). */
const HERO_SCENE_ART: Record<HeroId, string> = {
  kael: '/assets/images/lobby_kael.webp',
  lunara: '/assets/images/lobby_lunara.webp',
  morvan: '/assets/images/lobby_morvan.webp',
  ryker: '/assets/images/lobby_ryker.webp',
  theron: '/assets/images/lobby_theron.webp',
};
import { ShopItemArtwork } from './ShopItemArtwork';

interface MatchResultScreenProps {
  result: MatchResult;
  onPlayAgain: () => void;
  onNextCampaignStage?: (stageId: string, difficulty: CampaignDifficulty) => void;
  onGoToTreasures: () => void;
  onBackToMenu: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function MatchResultScreen({
  result,
  onPlayAgain,
  onNextCampaignStage,
  onGoToTreasures,
  onBackToMenu,
}: MatchResultScreenProps) {
  const hero = HERO_MAP[result.heroId];
  const map = MAP_LOOKUP[result.mapId];
  const boss = BOSS_MAP[result.bossId];

  const [isContinuing, setIsContinuing] = useState(false);

  const isVictory = result.victory;
  const campaignSummary = result.campaignSummary ?? null;
  const nextStageDef =
    isVictory && campaignSummary?.objectiveCompleted && campaignSummary.unlockedNextStageId
      ? CAMPAIGN_STAGE_MAP[campaignSummary.unlockedNextStageId] ?? null
      : null;
  const nextChapterDef = nextStageDef
    ? CAMPAIGN_CHAPTER_MAP[nextStageDef.chapterId] ?? null
    : null;
  const diffMeta = campaignSummary
    ? CAMPAIGN_DIFFICULTY_MAP[campaignSummary.difficulty]
    : null;
  const discoveredEggDef = result.expeditionSummary?.eggCollected
    ? DRAGON_EGG_MAP[result.expeditionSummary.eggId]
    : campaignSummary?.unlockedDragonEggId
      ? DRAGON_EGG_MAP[campaignSummary.unlockedDragonEggId]
      : null;

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-hidden bg-[#241B33] text-slate-100 flex items-center justify-center p-2 sm:p-4">
      <div
        className={`w-full max-w-[920px] max-h-[96dvh] overflow-y-auto overflow-x-hidden rounded-[18px] border shadow-2xl ${
          isVictory
            ? 'bg-[#2E2447] border-amber-400/60'
            : 'bg-[#2A1E33] border-red-400/50'
        }`}
      >
        {/* Cena pintada do herói com o resultado sobreposto */}
        <div className="relative h-[36dvh] min-h-[230px] max-h-[330px] [@media(orientation:landscape)_and_(max-height:540px)]:h-[52dvh] [@media(orientation:landscape)_and_(max-height:540px)]:min-h-[190px] overflow-hidden">
          <img
            src={HERO_SCENE_ART[hero.id]}
            alt={`${hero.name} em cena pintada`}
            decoding="async"
            draggable={false}
            className={`absolute inset-0 h-full w-full object-cover object-[center_18%] select-none ${
              isVictory ? 'brightness-110 saturate-110' : 'brightness-[0.92] saturate-[0.85]'
            }`}
          />
          <div
            aria-hidden="true"
            className={`absolute inset-0 ${
              isVictory
                ? 'bg-gradient-to-t from-[#2E2447] via-transparent to-amber-500/10'
                : 'bg-gradient-to-t from-[#2A1E33] via-transparent to-red-900/25'
            }`}
          />
          <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
            <span className="inline-block rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              {campaignSummary ? `${campaignSummary.chapterTitle} · ` : ''}{map.name}
            </span>
            <h1
              className={`font-display text-[32px] sm:text-4xl font-extrabold tracking-wide leading-none mt-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] ${
                isVictory ? 'text-amber-300' : 'text-red-300'
              }`}
            >
              {result.isSurvival
                ? `SOBREVIVÊNCIA · ONDA ${result.survivalWaveReached ?? 1}`
                : result.victoryType === 'campaign_cleared'
                  ? 'FASE CONCLUÍDA!'
                  : result.victoryType === 'boss_slain'
                    ? 'VITÓRIA SUPREMA'
                    : isVictory
                      ? 'VITÓRIA NA CAÇADA'
                      : 'CAÇADOR DERROTADO'}
            </h1>
            <p className="text-[13px] sm:text-sm text-slate-100 mt-1.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
              {result.isSurvival
                ? `${hero.name} resistiu por ${formatDuration(result.durationPlayedSec)} e abateu ${result.kills} inimigos até a Onda ${result.survivalWaveReached ?? 1} em ${map.name}.`
                : result.victoryType === 'campaign_cleared' && campaignSummary
                  ? `${hero.name} superou ${campaignSummary.stageName} (${campaignSummary.chapterTitle})!`
                  : result.victoryType === 'boss_slain'
                    ? `${hero.name} derrotou ${boss.name}, ${boss.title}, em ${map.name}!`
                    : isVictory
                      ? `${hero.name} sobreviveu até o fim da caçada em ${map.name}.`
                      : `${hero.name} caiu em ${map.name}. A lenda continua — fortaleça-se e tente de novo.`}
            </p>
          </div>
        </div>

        <div className="px-3 pb-3 sm:px-4 sm:pb-4">
        {/* Narrative Campaign Summary */}
        {campaignSummary && (
          <div className="mt-3 sm:mt-4 rounded-xl sm:rounded-2xl border border-amber-400/40 bg-black/25 p-3 sm:p-3.5 space-y-2 sm:space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  {campaignSummary.chapterTitle}
                </div>
                <div className="font-display text-sm sm:text-base font-bold text-amber-100">
                  {campaignSummary.stageName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {diffMeta && (
                  <span
                    className="px-2.5 py-0.5 rounded-lg border text-[11px] font-bold uppercase"
                    style={{
                      borderColor: `${diffMeta.accentColor}88`,
                      color: diffMeta.accentColor,
                      backgroundColor: 'rgba(10, 8, 18, 0.8)',
                    }}
                  >
                    {diffMeta.label}
                  </span>
                )}
                {campaignSummary.isFirstClear && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-bold text-emerald-200">
                    1ª Conclusão
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-300">Objetivo Principal</span>
                <span
                  className={`font-bold flex items-center gap-1 ${
                    campaignSummary.objectiveCompleted ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {campaignSummary.objectiveCompleted ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Concluído
                    </>
                  ) : (
                    'Incompleto'
                  )}
                </span>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-300">Missão Secundária</span>
                <span
                  className={`font-bold ${
                    campaignSummary.sideQuestCompleted ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  {campaignSummary.sideQuestCompleted ? '+15% Bônus Ativo' : 'Opcional'}
                </span>
              </div>
            </div>

            {campaignSummary.materialsCollected.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-400 font-semibold mr-1">Materiais de Forja:</span>
                {campaignSummary.materialsCollected.map((mat) => (
                  <span
                    key={mat.itemId}
                    className="px-2 py-0.5 rounded-md bg-purple-950/75 border border-purple-400/35 text-purple-200 font-semibold"
                  >
                    {mat.name} ×{mat.quantity}
                  </span>
                ))}
              </div>
            )}

            {campaignSummary.nightmareRankingBonus && campaignSummary.nightmareRankingBonus > 0 && (
              <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-rose-950/65 to-amber-950/55 px-3 py-2 text-xs font-bold text-amber-100 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Modo Pesadelo Concluído! +{campaignSummary.nightmareRankingBonus} Pontos no Ranking Global
                  </span>
                </span>
                {campaignSummary.nightmareEquipmentRewarded && (
                  <span className="text-[11px] text-teal-200 font-semibold">
                    Saque Mítico / Ancestral Garantido
                  </span>
                )}
              </div>
            )}

            {campaignSummary.unlockedNightmare && (
              <div className="rounded-xl border border-rose-400/60 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-100 flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  AZRAK FOI DERROTADO! Dificuldade PESADELO desbloqueada para toda a Campanha!
                </span>
              </div>
            )}
          </div>
        )}

        {/* Discovered Ancestral Egg Highlight */}
        {discoveredEggDef && (
          <div
            className="mt-3 sm:mt-4 rounded-xl sm:rounded-2xl border p-3 sm:p-3.5 flex flex-col sm:flex-row items-center gap-3 bg-[#19122B]"
            style={{ borderColor: `${discoveredEggDef.primaryColor}AA` }}
          >
            <img
              src={discoveredEggDef.imageUrl}
              alt={discoveredEggDef.eggName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover object-center border shadow-[0_6px_18px_rgba(0,0,0,0.6)] shrink-0"
              style={{ borderColor: discoveredEggDef.glowColor }}
            />
            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Relíquia Ancestral Recuperada
              </div>
              <div className="font-display text-base sm:text-lg font-bold text-amber-100 mt-0.5">
                {discoveredEggDef.eggName}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Armazenado em Tesouros Ancestrais e registrado no Diário de Aventuras.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onGoToTreasures();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-display font-bold text-xs tracking-wider cursor-pointer whitespace-nowrap"
            >
              INCUBAR →
            </button>
          </div>
        )}

        {/* Estatísticas em faixa única, sem ícones */}
        <div className="mt-3 grid grid-cols-4 divide-x divide-white/10 rounded-2xl border border-white/10 bg-black/25 py-2.5 text-center">
          {[
            { label: 'Abates', value: String(result.kills) },
            { label: 'Nível', value: `Nv.${result.levelReached}` },
            { label: 'Dano', value: result.damageDealt.toLocaleString('pt-BR') },
            { label: 'Tempo', value: formatDuration(result.durationPlayedSec) },
          ].map((stat) => (
            <div key={stat.label} className="min-w-0 px-1">
              <div className="font-mono-num tabular-nums text-lg sm:text-2xl font-extrabold text-slate-50 leading-tight truncate">
                {stat.value}
              </div>
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        {/* Elites & Mini-Bosses Slain Badges */}
        {((result.elitesDefeated ?? 0) > 0 || (result.miniBossesDefeated ?? 0) > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {(result.elitesDefeated ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-400/40 text-xs font-semibold text-sky-200">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                {result.elitesDefeated} {result.elitesDefeated === 1 ? 'Elite Abatido' : 'Elites Abatidos'}
              </span>
            )}
            {(result.miniBossesDefeated ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-400/45 text-xs font-semibold text-amber-200">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                {result.miniBossesDefeated} {result.miniBossesDefeated === 1 ? 'Mini-Chefe Derrotado' : 'Mini-Chefes Derrotados'}
              </span>
            )}
            {result.bossLootVerified && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-400/40 text-xs font-semibold text-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Saque Validado pelo Servidor
              </span>
            )}
          </div>
        )}

        {/* Battle Loot Drops Showcase */}
        {result.lootDrops && result.lootDrops.length > 0 && (
          <div className="mt-3 pt-3 sm:mt-4 sm:pt-4 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h2 className="text-[11px] sm:text-xs font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-4 h-4 text-amber-400" />
                Saque de Batalha ({result.lootDrops.length})
              </h2>
              <span className="text-[11px] text-slate-400">
                Adicionados ao Inventário e Mochila
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 sm:max-h-52 overflow-y-auto pr-1">
              {result.lootDrops.map((drop) => {
                const rarityMeta = RARITY_META[drop.rarity] ?? RARITY_META.comum;
                const catMeta = ENEMY_CATEGORY_META[drop.sourceCategory];
                return (
                  <div
                    key={drop.id}
                    className={`rounded-xl p-[1px] ${rarityMeta.frameClass}`}
                  >
                    <div className="rounded-[11px] bg-[#161126] px-2.5 py-2 flex items-center gap-2.5">
                      <ShopItemArtwork
                        id={`loot_${drop.id}`}
                        name={drop.name}
                        category={drop.kind === 'equipment' ? 'weapons' : 'materials'}
                        rarity={drop.rarity}
                        size="xs"
                        className="shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-display font-bold uppercase tracking-wider ${rarityMeta.textClass}`}
                          >
                            {rarityMeta.label}
                          </span>
                          <span className="text-[10px] text-slate-500">·</span>
                          <span className="text-[10px] text-slate-400 truncate">
                            {drop.kind === 'equipment' ? 'Equipamento' : 'Material'}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-100 truncate mt-0.5">
                          {drop.name}
                          {drop.quantity > 1 ? ` ×${drop.quantity}` : ''}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          Fonte:{' '}
                          <span style={{ color: catMeta?.color ?? '#FBBF24' }}>
                            {drop.sourceName}
                          </span>
                        </div>
                      </div>
                      <span
                        className="shrink-0 w-2.5 h-2.5 rounded-full"
                        style={{
                          backgroundColor: rarityMeta.color,
                          boxShadow: `0 0 8px ${rarityMeta.color}`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Rewards Earned */}
        <div className="mt-3 pt-3 sm:mt-4 sm:pt-4 border-t border-white/10">
          <h2 className="text-[11px] sm:text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 sm:mb-2.5">
            Recompensas Recebidas
          </h2>
          <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2 sm:gap-2.5">
            <div className={`min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-amber-500/25 px-2.5 py-2.5 flex-col justify-center ${result.rewards.coins > 0 ? 'flex' : 'hidden'}`}>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-300 min-w-0">
                <RewardArt kind="ouro" className="w-7 h-7" />
                <span className="truncate">Moedas</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-amber-200 mt-0.5">
                +{result.rewards.coins}
              </div>
            </div>

            <div className={`min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-sky-500/25 px-2.5 py-2.5 flex-col justify-center ${result.rewards.crystals > 0 ? 'flex' : 'hidden'}`}>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-300 min-w-0">
                <RewardArt kind="cristal" className="w-7 h-7" />
                <span className="truncate">Cristais</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-sky-200 mt-0.5">
                +{result.rewards.crystals}
              </div>
            </div>

            <div className={`min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-purple-500/25 px-2.5 py-2.5 flex-col justify-center ${result.rewards.elementalEssence > 0 ? 'flex' : 'hidden'}`}>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-300 min-w-0">
                <RewardArt kind="pocao" className="w-7 h-7" />
                <span className="truncate">Essência Elem.</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-purple-200 mt-0.5">
                +{result.rewards.elementalEssence}
              </div>
            </div>

            <div className={`min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-emerald-500/25 px-2.5 py-2.5 flex-col justify-center ${result.rewards.heroXp > 0 ? 'flex' : 'hidden'}`}>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-300 min-w-0">
                <RewardArt kind="pergaminho" className="w-7 h-7" />
                <span className="truncate">XP de {hero.name}</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-emerald-200 mt-0.5">
                +{result.rewards.heroXp}
              </div>
            </div>

            <div className={`min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-orange-500/25 px-2.5 py-2.5 flex-col justify-center ${result.rewards.incubationGain > 0 ? 'flex' : 'hidden'}`}>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-300 min-w-0">
                <RewardArt kind="ovo" className="w-7 h-7" />
                <span className="truncate">Incubação</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-orange-200 mt-0.5">
                +{result.rewards.incubationGain}
              </div>
            </div>

            <div className={`min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-amber-500/20 px-2.5 py-2.5 flex-col justify-center ${(result.rewards.dragonXp > 0 ? result.rewards.dragonXp : result.rewards.accountXp) > 0 ? 'flex' : 'hidden'}`}>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-300 min-w-0">
                <RewardArt kind={result.rewards.dragonXp > 0 ? 'ovo' : 'pergaminho'} className="w-7 h-7" />
                <span className="truncate">{result.rewards.dragonXp > 0 ? 'XP do Dragão' : 'XP da Conta'}</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-amber-100 mt-0.5">
                +{result.rewards.dragonXp > 0 ? result.rewards.dragonXp : result.rewards.accountXp}
              </div>
            </div>
          </div>
        </div>

        {/* Post-Stage Progression Guidance */}
        {isVictory && campaignSummary?.objectiveCompleted && nextStageDef ? (
          <div className="mt-3 sm:mt-4 rounded-xl border border-emerald-400/50 bg-emerald-950/35 px-3 py-2.5 text-xs text-emerald-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold uppercase tracking-wider text-emerald-300">
                Próxima Fase Liberada:{' '}
              </span>
              <span className="font-semibold text-white">
                {nextChapterDef ? `${nextChapterDef.title} · ` : ''}
                {nextStageDef.name}
              </span>
            </div>
            <span className="text-[11px] text-emerald-200/85">
              Clique em CONTINUE para avançar automaticamente.
            </span>
          </div>
        ) : isVictory && campaignSummary?.objectiveCompleted && !nextStageDef ? (
          <div className="mt-3 sm:mt-4 rounded-xl border border-amber-400/50 bg-amber-950/35 px-3 py-2.5 text-xs text-amber-100 leading-relaxed">
            <strong className="text-amber-300">Jornada Final Concluída!</strong> Você superou a
            última fase da campanha. Use <strong>JOGAR NOVAMENTE</strong> para buscar novos recordes
            ou volte ao <strong>Menu Principal</strong> para explorar o Modo Pesadelo e Baús de Endgame.
          </div>
        ) : !isVictory ? (
          <div className="mt-3 sm:mt-4 rounded-xl border border-red-400/40 bg-red-950/30 px-3 py-2.5 text-xs text-red-100 leading-relaxed">
            <strong className="text-red-300">Fase não concluída.</strong> Fortaleça seus
            equipamentos no Inventário, ative um Dragão companheiro e clique em{' '}
            <strong>TENTAR NOVAMENTE</strong> ou retorne ao <strong>Menu Principal</strong>.
          </div>
        ) : null}

        {/* Action Buttons */}
        <div className="sticky bottom-0 z-10 -mx-3 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 sm:-mx-4 sm:px-4 mt-3 grid grid-cols-2 gap-2.5 bg-gradient-to-t from-[#241B33] via-[#241B33]/95 to-transparent">
          {isVictory &&
            campaignSummary?.objectiveCompleted &&
            nextStageDef &&
            onNextCampaignStage && (
              <button
                type="button"
                disabled={isContinuing}
                onClick={() => {
                  if (isContinuing) return;
                  setIsContinuing(true);
                  audioEngine.playEpicStart();
                  onNextCampaignStage(nextStageDef.id, campaignSummary.difficulty);
                }}
                className="col-span-2 min-h-[52px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 hover:brightness-110 disabled:opacity-60 text-[#071510] font-display font-black text-[13px] sm:text-[14px] tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(16,185,129,0.38)] whitespace-nowrap"
              >
                <span>CONTINUE</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onPlayAgain();
            }}
            className="min-h-[52px] px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-[13px] sm:text-[14px] tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{isVictory ? 'JOGAR NOVAMENTE' : 'TENTAR NOVAMENTE'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onBackToMenu();
            }}
            className="min-h-[52px] px-3 py-2 rounded-xl bg-[#3D355E] hover:bg-[#292145] border border-purple-500/35 text-slate-100 font-semibold text-[13px] sm:text-[14px] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Menu Principal</span>
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
