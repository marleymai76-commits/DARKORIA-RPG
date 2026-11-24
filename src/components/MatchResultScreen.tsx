import {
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
import { DRAGON_EGG_MAP } from '../data/dragons';
import { BOSS_MAP } from '../data/enemies';
import { RARITY_META } from '../data/equipment';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import { ENEMY_CATEGORY_META } from '../data/villains';
import { audioEngine } from '../services/audio';
import { MatchResult } from '../types/game';
import { HeroAvatar } from './HeroAvatar';

interface MatchResultScreenProps {
  result: MatchResult;
  onPlayAgain: () => void;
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
  onGoToTreasures,
  onBackToMenu,
}: MatchResultScreenProps) {
  const hero = HERO_MAP[result.heroId];
  const map = MAP_LOOKUP[result.mapId];
  const boss = BOSS_MAP[result.bossId];

  const isVictory = result.victory;
  const discoveredEggDef = result.expeditionSummary?.eggCollected
    ? DRAGON_EGG_MAP[result.expeditionSummary.eggId]
    : null;

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div
        className={`w-full max-w-2xl rounded-2xl border p-6 sm:p-8 shadow-2xl ${
          isVictory
            ? 'bg-[#141022] border-amber-500/45'
            : 'bg-[#150E16] border-red-500/40'
        }`}
      >
        {/* Status Header */}
        <div className="text-center">
          <div
            className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border mb-4 ${
              isVictory
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : 'bg-red-900/25 border-red-500/50 text-red-400'
            }`}
          >
            {isVictory ? <Crown className="w-8 h-8" /> : <Skull className="w-8 h-8" />}
          </div>

          <h1
            className={`font-display text-3xl sm:text-4xl font-extrabold tracking-wider ${
              isVictory ? 'text-amber-300' : 'text-red-400'
            }`}
          >
            {result.isSurvival
              ? `SOBREVIVÊNCIA · ONDA ${result.survivalWaveReached ?? 1}`
              : result.victoryType === 'boss_slain'
                ? 'VITÓRIA SUPREMA'
                : isVictory
                  ? 'VITÓRIA NA CAÇADA'
                  : 'CAÇADOR DERROTADO'}
          </h1>

          <p className="text-sm text-slate-300 mt-1.5">
            {result.isSurvival
              ? `${hero.name} resistiu por ${formatDuration(result.durationPlayedSec)} e abateu ${result.kills} inimigos até a Onda ${result.survivalWaveReached ?? 1} em ${map.name}.`
              : result.victoryType === 'boss_slain'
                ? `${hero.name} derrotou ${boss.name}, ${boss.title}, em ${map.name}!`
                : isVictory
                  ? `${hero.name} sobreviveu até o fim da caçada em ${map.name}.`
                  : `${hero.name} caiu em ${map.name}. Evolua seus equipamentos e tente novamente.`}
          </p>
        </div>

        {/* Discovered Ancestral Egg Highlight */}
        {discoveredEggDef && (
          <div
            className="mt-5 rounded-2xl border p-4 flex flex-col sm:flex-row items-center gap-4 bg-[#19122B]"
            style={{ borderColor: `${discoveredEggDef.primaryColor}AA` }}
          >
            <img
              src={discoveredEggDef.imageUrl}
              alt={discoveredEggDef.eggName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-xl object-cover border shrink-0"
              style={{ borderColor: discoveredEggDef.glowColor }}
            />
            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Relíquia Ancestral Recuperada
              </div>
              <div className="font-display text-lg font-bold text-amber-100 mt-0.5">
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
              className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-display font-bold text-xs tracking-wider cursor-pointer whitespace-nowrap"
            >
              INCUBAR →
            </button>
          </div>
        )}

        {/* Hero + Combat Breakdown */}
        <div className="mt-6 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center gap-5">
          <HeroAvatar heroId={hero.id} size="lg" className="w-24 h-24" />
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-4 w-full text-center sm:text-left">
            <div>
              <div className="text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Skull className="w-3.5 h-3.5 text-red-400" />
                Abates
              </div>
              <div className="font-mono-num text-xl font-bold text-slate-50 mt-0.5">
                {result.kills}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                Nível
              </div>
              <div className="font-mono-num text-xl font-bold text-slate-50 mt-0.5">
                Nv.{result.levelReached}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Swords className="w-3.5 h-3.5 text-amber-400" />
                Dano Total
              </div>
              <div className="font-mono-num text-xl font-bold text-slate-50 mt-0.5">
                {result.damageDealt.toLocaleString('pt-BR')}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1">
                <Timer className="w-3.5 h-3.5 text-sky-400" />
                Tempo
              </div>
              <div className="font-mono-num text-xl font-bold text-slate-50 mt-0.5">
                {formatDuration(result.durationPlayedSec)}
              </div>
            </div>
          </div>
        </div>

        {/* Elites & Mini-Bosses Slain Badges */}
        {((result.elitesDefeated ?? 0) > 0 || (result.miniBossesDefeated ?? 0) > 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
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

        {/* Battle Loot Drops Showcase (Equipment & Rare Materials from Elites, Mini-Bosses & Bosses) */}
        {result.lootDrops && result.lootDrops.length > 0 && (
          <div className="mt-5 pt-5 border-t border-white/10">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-4 h-4 text-amber-400" />
                Saque de Batalha ({result.lootDrops.length})
              </h2>
              <span className="text-[11px] text-slate-400">
                Adicionados ao Inventário e Mochila
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {result.lootDrops.map((drop) => {
                const rarityMeta = RARITY_META[drop.rarity] ?? RARITY_META.comum;
                const catMeta = ENEMY_CATEGORY_META[drop.sourceCategory];
                return (
                  <div
                    key={drop.id}
                    className={`rounded-xl p-[1px] ${rarityMeta.frameClass}`}
                  >
                    <div className="rounded-[11px] bg-[#161126] px-3 py-2.5 flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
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
        <div className="mt-6 pt-5 border-t border-white/10">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
            Recompensas Recebidas
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#1A152B] border border-amber-500/25 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Coins className="w-4 h-4 text-amber-400" />
                Moedas
              </div>
              <div className="font-mono-num text-lg font-bold text-amber-200 mt-1">
                +{result.rewards.coins}
              </div>
            </div>

            <div className="rounded-xl bg-[#1A152B] border border-sky-500/25 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Gem className="w-4 h-4 text-sky-400" />
                Cristais
              </div>
              <div className="font-mono-num text-lg font-bold text-sky-200 mt-1">
                +{result.rewards.crystals}
              </div>
            </div>

            <div className="rounded-xl bg-[#1A152B] border border-purple-500/25 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Zap className="w-4 h-4 text-purple-400" />
                Essência Elem.
              </div>
              <div className="font-mono-num text-lg font-bold text-purple-200 mt-1">
                +{result.rewards.elementalEssence}
              </div>
            </div>

            <div className="rounded-xl bg-[#1A152B] border border-emerald-500/25 p-3">
              <div className="text-xs text-slate-400">XP de {hero.name}</div>
              <div className="font-mono-num text-lg font-bold text-emerald-200 mt-1">
                +{result.rewards.heroXp}
              </div>
            </div>

            <div className="rounded-xl bg-[#1A152B] border border-orange-500/25 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Flame className="w-4 h-4 text-orange-400" />
                Incubação
              </div>
              <div className="font-mono-num text-lg font-bold text-orange-200 mt-1">
                +{result.rewards.incubationGain}
              </div>
            </div>

            <div className="rounded-xl bg-[#1A152B] border border-amber-500/20 p-3">
              <div className="text-xs text-slate-400">
                {result.rewards.dragonXp > 0 ? 'XP do Dragão' : 'XP da Conta'}
              </div>
              <div className="font-mono-num text-lg font-bold text-amber-100 mt-1">
                +{result.rewards.dragonXp > 0 ? result.rewards.dragonXp : result.rewards.accountXp}
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-7 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onPlayAgain();
            }}
            className="flex-1 min-h-[50px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-sm tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isVictory ? 'JOGAR NOVAMENTE' : 'TENTAR NOVAMENTE'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onBackToMenu();
            }}
            className="flex-1 min-h-[50px] rounded-xl bg-[#1E1833] hover:bg-[#292145] border border-purple-500/35 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>Menu Principal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
