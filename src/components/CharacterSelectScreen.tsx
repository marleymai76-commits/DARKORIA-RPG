import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Check,
  Coins,
  Gem,
  GitBranch,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { getHeroUpgradeCost, HERO_MAP, HEROES } from '../data/heroes';
import {
  formatBonusSummary,
  getHeroAvailableSkillPoints,
  getHeroSpentSkillPoints,
  getHeroTotalSkillPoints,
  HERO_SKILL_TREES,
  SKILL_BRANCH_LABELS,
} from '../data/progression';
import { audioEngine } from '../services/audio';
import { getCombinedHeroCombatStats } from '../services/storage';
import { HeroId, PlayerProfile, SkillTreeBranch } from '../types/game';
import { HeroAvatar } from './HeroAvatar';
import { LobbyHeroStage3D } from './LobbyHeroStage3D';

interface CharacterSelectScreenProps {
  profile: PlayerProfile;
  onSelectHero: (heroId: HeroId) => void;
  onUnlockHero: (heroId: HeroId, currency: 'coins' | 'crystals') => void;
  onUpgradeHero: (heroId: HeroId) => void;
  onAllocateSkillNode: (heroId: HeroId, nodeId: string) => void;
  onResetSkillTree: (heroId: HeroId) => void;
  onBack: () => void;
  onPlayNow: () => void;
}

const BRANCH_ORDER: SkillTreeBranch[] = ['ofensiva', 'sobrevivencia', 'maestria'];

export function CharacterSelectScreen({
  profile,
  onSelectHero,
  onUnlockHero,
  onUpgradeHero,
  onAllocateSkillNode,
  onResetSkillTree,
  onBack,
  onPlayNow,
}: CharacterSelectScreenProps) {
  const [inspectId, setInspectId] = useState<HeroId>(profile.selectedHeroId);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'talents'>('overview');

  const inspected = HERO_MAP[inspectId];
  const isUnlocked = profile.unlockedHeroes.includes(inspectId);
  const isSelected = profile.selectedHeroId === inspectId;
  const heroLevel = profile.heroLevels[inspectId] ?? 1;
  const stats = getCombinedHeroCombatStats(profile, inspectId);
  const upgradeCost = getHeroUpgradeCost(heroLevel);

  const skillNodes = HERO_SKILL_TREES[inspectId];
  const heroTreeRanks = profile.skillTrees?.[inspectId] ?? {};
  const totalSkillPts = getHeroTotalSkillPoints(heroLevel);
  const spentSkillPts = getHeroSpentSkillPoints(profile, inspectId);
  const availableSkillPts = getHeroAvailableSkillPoints(profile, inspectId);

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-purple-500/20 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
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
                Heróis de Darkoria
              </h1>
              <p className="text-xs text-slate-400">
                Evolua níveis, domine talentos individuais e monte sua equipe lendária
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-sm shrink-0">
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-200">
              <Coins className="w-4 h-4 text-amber-400" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-sky-200">
              <Gem className="w-4 h-4 text-sky-400" />
              {profile.crystals.toLocaleString('pt-BR')}
            </span>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 5 Heroes Roster */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 content-start">
          {HEROES.map((hero) => {
            const unlocked = profile.unlockedHeroes.includes(hero.id);
            const active = inspectId === hero.id;
            const equipped = profile.selectedHeroId === hero.id;
            const lvl = profile.heroLevels[hero.id] ?? 1;
            const availPts = unlocked ? getHeroAvailableSkillPoints(profile, hero.id) : 0;

            return (
              <button
                key={hero.id}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setInspectId(hero.id);
                }}
                className={`w-full text-left rounded-xl p-3 border transition-colors flex items-center gap-3.5 cursor-pointer ${
                  active
                    ? 'bg-[#1D1631] border-amber-400/75'
                    : 'bg-[#131020] border-purple-500/20 hover:border-purple-400/50'
                }`}
              >
                <div className="relative">
                  <HeroAvatar
                    heroId={hero.id}
                    size="md"
                    className={!unlocked ? 'opacity-60 grayscale-[45%]' : ''}
                  />
                  {!unlocked && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 rounded-xl">
                      <Lock className="w-5 h-5 text-amber-300" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-base text-slate-50">
                      {hero.name}
                    </span>
                    {equipped ? (
                      <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap">
                        Selecionado
                      </span>
                    ) : unlocked ? (
                      <span className="font-mono-num text-xs text-amber-300 whitespace-nowrap">
                        Nv.{lvl}
                      </span>
                    ) : (
                      <span className="font-mono-num text-xs text-slate-400 whitespace-nowrap">
                        {hero.unlockCostCoins} ouro
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-slate-400 truncate">
                      {hero.role} · {hero.title}
                    </span>
                    {availPts > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 whitespace-nowrap">
                        +{availPts} pt{availPts > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Detailed Hero Inspector */}
        <section className="lg:col-span-7 bg-[#120F1D] border border-purple-500/25 rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-stretch">
              <div className="w-full h-72 sm:w-60 sm:h-auto sm:min-h-[280px] shrink-0">
                <LobbyHeroStage3D
                  heroId={inspected.id}
                  accentColor={inspected.accentColor}
                  activeDragonId={profile.campaign.activeDragonId}
                  showActionControls
                />
              </div>
              <div className="flex-1 text-center sm:text-left flex flex-col justify-between">
                <div>
                  <div className="text-xs text-amber-300 font-medium">
                    {inspected.role} · {inspected.title} · Nível {heroLevel}
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-50 mt-1">
                    {inspected.name}
                  </h2>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    {inspected.description}
                  </p>
                </div>

                {/* Inspector Mode Switch: Attributes & Skills vs. Skill Tree */}
                <div className="mt-4 flex items-center gap-1.5 p-1 bg-[#0B0814] border border-purple-500/25 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setInspectorTab('overview');
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      inspectorTab === 'overview'
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>Atributos e Skills</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setInspectorTab('talents');
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      inspectorTab === 'talents'
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Árvore de Talentos</span>
                    {isUnlocked && availableSkillPts > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          inspectorTab === 'talents'
                            ? 'bg-[#0B0812] text-amber-300'
                            : 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                        }`}
                      >
                        {availableSkillPts}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {inspectorTab === 'overview' ? (
              <>
                {/* Stats Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-6 border-t border-white/10">
                  <StatRow
                    label="Vida Máxima"
                    value={String(stats.maxHp)}
                    pct={(stats.maxHp / 280) * 100}
                    color="bg-emerald-500"
                  />
                  <StatRow
                    label="Dano Base"
                    value={String(stats.damage)}
                    pct={(stats.damage / 60) * 100}
                    color="bg-red-500"
                  />
                  <StatRow
                    label="Velocidade de Ataque"
                    value={`${stats.attackSpeed}/s`}
                    pct={(stats.attackSpeed / 2.8) * 100}
                    color="bg-amber-400"
                  />
                  <StatRow
                    label="Velocidade de Movimento"
                    value={String(stats.moveSpeed)}
                    pct={(stats.moveSpeed / 310) * 100}
                    color="bg-sky-400"
                  />
                  <StatRow
                    label="Armadura"
                    value={`${Math.round(stats.armor * 100)}%`}
                    pct={(stats.armor / 0.55) * 100}
                    color="bg-slate-300"
                  />
                  <StatRow
                    label="Chance de Crítico"
                    value={`${Math.round(stats.critChance * 100)}%`}
                    pct={stats.critChance * 120}
                    color="bg-rose-400"
                  />
                </div>

                {/* 4 Combat Skills Grid */}
                <div className="mt-6 pt-5 border-t border-white/10">
                  <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold mb-3">
                    <Sparkles className="w-4 h-4" />
                    <span>Habilidades de Combate (3 Ativas + Suprema)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {inspected.skills.map((sk) => (
                      <div
                        key={sk.id}
                        className="rounded-xl bg-[#181326] border border-purple-500/20 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-display text-xs font-bold"
                            style={{ color: sk.color }}
                          >
                            {sk.slot === 'ultimate' ? 'SUPREMA' : `SKILL ${sk.slot}`} · {sk.name}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-400">
                            {sk.cooldown}s
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {sk.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              /* Skill Tree Panel */
              <div className="mt-6 pt-5 border-t border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#181326] border border-amber-500/25 rounded-xl px-4 py-3">
                  <div>
                    <div className="text-xs text-slate-400">
                      Pontos de Talento ({inspected.name} Nv.{heroLevel})
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono-num text-base font-bold text-amber-300">
                        {availableSkillPts} disponíveis
                      </span>
                      <span className="text-xs text-slate-400 font-mono-num">
                        ({spentSkillPts}/{totalSkillPts} investidos · +1 pt por nível do herói)
                      </span>
                    </div>
                  </div>
                  {isUnlocked && spentSkillPts > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onResetSkillTree(inspected.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#241B3A] hover:bg-[#2F234B] border border-purple-400/35 text-xs text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                      <span>Redefinir Grátis</span>
                    </button>
                  )}
                </div>

                {!isUnlocked && (
                  <div className="rounded-xl bg-amber-950/25 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Desbloqueie {inspected.name} para investir pontos em sua árvore de talentos.</span>
                  </div>
                )}

                <div className="space-y-4">
                  {BRANCH_ORDER.map((branch) => {
                    const branchMeta = SKILL_BRANCH_LABELS[branch];
                    const nodes = skillNodes.filter((n) => n.branch === branch);
                    return (
                      <div key={branch}>
                        <div className={`text-xs font-display font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5 ${branchMeta.color}`}>
                          {branch === 'sobrevivencia' ? (
                            <Shield className="w-3.5 h-3.5" />
                          ) : branch === 'ofensiva' ? (
                            <Swords className="w-3.5 h-3.5" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>Ramo {branchMeta.label}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {nodes.map((node) => {
                            const rank = heroTreeRanks[node.id] ?? 0;
                            const isMaxed = rank >= node.maxRank;
                            const canUpgrade = isUnlocked && !isMaxed && availableSkillPts > 0;
                            const perRankLines = formatBonusSummary(node.bonusesPerRank, 1);
                            const currentLines =
                              rank > 0 ? formatBonusSummary(node.bonusesPerRank, rank) : [];

                            return (
                              <div
                                key={node.id}
                                className={`rounded-xl p-3.5 border flex flex-col justify-between gap-2.5 transition-colors ${
                                  rank > 0
                                    ? `bg-[#1B1530] ${branchMeta.border}`
                                    : 'bg-[#141022] border-purple-500/20'
                                }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-display text-sm font-bold text-slate-50">
                                      {node.name}
                                    </span>
                                    <span className="font-mono-num text-xs font-bold text-amber-300">
                                      {rank}/{node.maxRank}
                                    </span>
                                  </div>

                                  {/* Rank pips */}
                                  <div className="flex items-center gap-1 mt-1.5">
                                    {Array.from({ length: node.maxRank }).map((_, idx) => (
                                      <span
                                        key={idx}
                                        className={`h-1.5 flex-1 rounded-full ${
                                          idx < rank ? 'bg-amber-400' : 'bg-white/10'
                                        }`}
                                      />
                                    ))}
                                  </div>

                                  <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                                    {node.description}
                                  </p>
                                  <div className="text-[11px] text-emerald-300 font-semibold mt-1.5">
                                    {rank > 0
                                      ? `Ativo: ${currentLines.join(' · ')}`
                                      : `Por nível: ${perRankLines.join(' · ')}`}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canUpgrade}
                                  onClick={() => {
                                    audioEngine.playUiClick();
                                    onAllocateSkillNode(inspected.id, node.id);
                                  }}
                                  className={`w-full min-h-[34px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                                    isMaxed
                                      ? 'bg-emerald-950/60 border border-emerald-500/35 text-emerald-300 cursor-default'
                                      : canUpgrade
                                        ? 'bg-amber-500 hover:bg-amber-400 text-[#0B0812] cursor-pointer'
                                        : 'bg-[#1C1630] border border-white/10 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {isMaxed ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Nível Máximo</span>
                                    </>
                                  ) : (
                                    <>
                                      <ArrowUpCircle className="w-3.5 h-3.5" />
                                      <span>
                                        Investir 1 Ponto ({perRankLines.join(', ')})
                                      </span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Actions Footer */}
          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row gap-3">
            {isUnlocked ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onUpgradeHero(inspected.id);
                  }}
                  disabled={profile.coins < upgradeCost}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1C1630] hover:bg-[#271F42] disabled:opacity-45 border border-purple-500/40 text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-4 h-4 text-amber-400" />
                  <span>
                    Evoluir Nv.{heroLevel + 1} ({upgradeCost} ouro)
                  </span>
                </button>

                {!isSelected ? (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onSelectHero(inspected.id);
                    }}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" />
                    <span>Selecionar {inspected.name}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onPlayNow();
                    }}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-red-700 via-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-sm tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>CAÇAR COM {inspected.name}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={profile.coins < inspected.unlockCostCoins}
                  onClick={() => {
                    audioEngine.playChestOpen();
                    onUnlockHero(inspected.id, 'coins');
                  }}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Coins className="w-4 h-4" />
                  <span>Desbloquear ({inspected.unlockCostCoins} ouro)</span>
                </button>
                <button
                  type="button"
                  disabled={profile.crystals < inspected.unlockCostCrystals}
                  onClick={() => {
                    audioEngine.playChestOpen();
                    onUnlockHero(inspected.id, 'crystals');
                  }}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Gem className="w-4 h-4" />
                  <span>Desbloquear ({inspected.unlockCostCrystals} cristais)</span>
                </button>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function StatRow({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: number;
  color: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-num font-bold text-slate-100">{value}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-black/65 overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}
