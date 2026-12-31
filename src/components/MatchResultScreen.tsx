import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Gem,
  Home,
  Package,
  RotateCcw,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Zap,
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
import { CampaignDifficulty, MatchResult } from '../types/game';
import { HeroAvatar } from './HeroAvatar';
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
  const essenceReward = result.expeditionSummary?.essenceReward ?? null;
  const discoveredEggDef = essenceReward ? null : result.expeditionSummary?.eggCollected
    ? DRAGON_EGG_MAP[result.expeditionSummary.eggId]
    : campaignSummary?.unlockedDragonEggId
      ? DRAGON_EGG_MAP[campaignSummary.unlockedDragonEggId]
      : null;

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-hidden bg-[#1B1729] text-slate-100 flex items-center justify-center p-3 sm:p-4">
      <div
        className={`w-full max-w-[920px] max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-[16px] border p-3 sm:p-4 shadow-2xl ${
          isVictory
            ? 'bg-[#2A2342] border-amber-500/45'
            : 'bg-[#150E16] border-red-500/40'
        }`}
      >
        {/* Status Header */}
        <div className="text-center">
          <div
            className={`w-11 h-11 sm:w-14 sm:h-14 rounded-xl mx-auto flex items-center justify-center border mb-2 sm:mb-3 ${
              isVictory
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : 'bg-red-900/25 border-red-500/50 text-red-400'
            }`}
          >
            {isVictory ? (
              <Crown className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : (
              <Skull className="w-6 h-6 sm:w-7 sm:h-7" />
            )}
          </div>

          <h1
            className={`font-display text-xl sm:text-3xl font-extrabold tracking-wider leading-tight ${
              isVictory ? 'text-amber-300' : 'text-red-400'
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

          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            {result.isSurvival
              ? `${hero.name} resistiu por ${formatDuration(result.durationPlayedSec)} e abateu ${result.kills} inimigos até a Onda ${result.survivalWaveReached ?? 1} em ${map.name}.`
              : result.victoryType === 'campaign_cleared' && campaignSummary
                ? `${hero.name} superou ${campaignSummary.stageName} (${campaignSummary.chapterTitle})!`
                : result.victoryType === 'boss_slain'
                  ? `${hero.name} derrotou ${boss.name}, ${boss.title}, em ${map.name}!`
                  : isVictory
                    ? `${hero.name} sobreviveu até o fim da caçada em ${map.name}.`
                    : `${hero.name} caiu em ${map.name}. Evolua seus equipamentos e tente novamente.`}
          </p>
        </div>

        {/* Narrative Campaign Summary */}
        {campaignSummary && (
          <div className="mt-3 sm:mt-4 rounded-xl sm:rounded-2xl border border-amber-400/40 bg-[#181229] p-3 sm:p-3.5 space-y-2 sm:space-y-2.5">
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

        {essenceReward && (
          <div className="mt-3 sm:mt-4 rounded-xl sm:rounded-2xl border border-purple-400/50 bg-[#19122B] p-3 sm:p-3.5 text-center">
            <div className="text-[11px] font-bold uppercase tracking-wider text-purple-300">Ovo já resgatado — Essência Ancestral</div>
            <div className="font-display text-base sm:text-lg font-bold text-amber-100 mt-0.5">✨ {essenceReward.name} ×{essenceReward.quantity} · {essenceReward.rarityLabel}</div>
            <p className="text-xs text-slate-300 mt-0.5">Guardada nos materiais de profissão. Junte essências deste dragão para forjar a armadura do elemento dele no Ferreiro.</p>
          </div>
        )}
        {/* Hero + Combat Breakdown */}
        <div className="mt-3 pt-3 sm:mt-4 sm:pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center gap-3 sm:gap-5">
          <HeroAvatar heroId={hero.id} size="lg" className="w-16 h-16 sm:w-20 sm:h-20 shrink-0" />
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 w-full text-center sm:text-left min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Skull className="w-3.5 h-3.5 text-red-400 shrink-0" />
                Abates
              </div>
              <div className="font-mono-num tabular-nums text-base sm:text-xl font-bold text-slate-50 mt-0.5">
                {result.kills}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                Nível
              </div>
              <div className="font-mono-num tabular-nums text-base sm:text-xl font-bold text-slate-50 mt-0.5">
                Nv.{result.levelReached}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Swords className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Dano Total
              </div>
              <div className="font-mono-num tabular-nums text-base sm:text-xl font-bold text-slate-50 mt-0.5">
                {result.damageDealt.toLocaleString('pt-BR')}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Timer className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                Tempo
              </div>
              <div className="font-mono-num tabular-nums text-base sm:text-xl font-bold text-slate-50 mt-0.5">
                {formatDuration(result.durationPlayedSec)}
              </div>
            </div>
          </div>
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
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-2 sm:gap-2.5">
            <div className="min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-amber-500/25 px-3 py-2.5 flex flex-col justify-center">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-400 min-w-0">
                <RewardArt kind="ouro" className="w-7 h-7" />
                <span className="truncate">Moedas</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-amber-200 mt-0.5">
                +{result.rewards.coins}
              </div>
            </div>

            <div className="min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-sky-500/25 px-3 py-2.5 flex flex-col justify-center">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-400 min-w-0">
                <RewardArt kind="cristal" className="w-7 h-7" />
                <span className="truncate">Cristais</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-sky-200 mt-0.5">
                +{result.rewards.crystals}
              </div>
            </div>

            <div className="min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-purple-500/25 px-3 py-2.5 flex flex-col justify-center">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-400 min-w-0">
                <RewardArt kind="pocao" className="w-7 h-7" />
                <span className="truncate">Essência Elem.</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-purple-200 mt-0.5">
                +{result.rewards.elementalEssence}
              </div>
            </div>

            <div className="min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-emerald-500/25 px-3 py-2.5 flex flex-col justify-center">
              <div className="text-[11px] sm:text-[12px] leading-tight text-slate-400 truncate">
                XP de {hero.name}
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-emerald-200 mt-0.5">
                +{result.rewards.heroXp}
              </div>
            </div>

            <div className="min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-orange-500/25 px-3 py-2.5 flex flex-col justify-center">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] leading-tight text-slate-400 min-w-0">
                <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span className="truncate">Incubação</span>
              </div>
              <div className="font-mono-num tabular-nums text-[clamp(1.05rem,3.5vw,1.35rem)] font-bold leading-tight text-orange-200 mt-0.5">
                +{result.rewards.incubationGain}
              </div>
            </div>

            <div className="min-w-0 min-h-[64px] rounded-xl bg-[#1A152B] border border-amber-500/20 px-3 py-2.5 flex flex-col justify-center">
              <div className="text-[11px] sm:text-[12px] leading-tight text-slate-400 truncate">
                {result.rewards.dragonXp > 0 ? 'XP do Dragão' : 'XP da Conta'}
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
        <div className="mt-3 sm:mt-4 flex flex-wrap items-stretch gap-[10px]">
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
                className="flex-1 min-w-[140px] min-h-[44px] sm:min-h-[46px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 hover:brightness-110 disabled:opacity-60 text-[#071510] font-display font-black text-[13px] sm:text-[14px] tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(16,185,129,0.38)] whitespace-nowrap"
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
            className="flex-1 min-w-[140px] min-h-[44px] sm:min-h-[46px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-[13px] sm:text-[14px] tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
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
            className="flex-1 min-w-[140px] min-h-[44px] sm:min-h-[46px] px-3.5 py-2 rounded-xl bg-[#3D355E] hover:bg-[#292145] border border-purple-500/35 text-slate-100 font-semibold text-[13px] sm:text-[14px] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Menu Principal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
