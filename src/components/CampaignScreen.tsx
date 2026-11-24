import { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  Lock,
  Map as MapIcon,
  Play,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import { CAMPAIGN_LORE, DRAGON_EGGS } from '../data/dragons';
import { BOSS_MAP } from '../data/enemies';
import { MAP_LOOKUP } from '../data/maps';
import { audioEngine } from '../services/audio';
import { CampaignRegionId, PlayerProfile, ScreenId } from '../types/game';

interface CampaignScreenProps {
  profile: PlayerProfile;
  onStartRegionExpedition: (regionId: CampaignRegionId) => void;
  onClaimFiveDragonsMastery: () => void;
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}

export function CampaignScreen({
  profile,
  onStartRegionExpedition,
  onClaimFiveDragonsMastery,
  onNavigate,
  onBack,
}: CampaignScreenProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const foundCount = DRAGON_EGGS.filter(
    (def) => profile.campaign.eggs[def.id].status !== 'not_found'
  ).length;
  const hatchedCount = DRAGON_EGGS.filter(
    (def) => profile.campaign.eggs[def.id].status === 'hatched'
  ).length;
  const sealStrengthPct = Math.max(12, Math.min(100, 12 + foundCount * 12 + hatchedCount * 5.6));

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-bold text-amber-200 truncate">
                {CAMPAIGN_LORE.title}
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Campanha Narrativa · {foundCount}/5 Ovos Recuperados · {hatchedCount}/5 Dragões Despertos
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onNavigate('world_map');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-amber-500/30 text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-4 h-4" />
              <span>Mapa do Mundo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onNavigate('treasures');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Tesouros Ancestrais</span>
            </button>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Azrak Threat & Lore Banner */}
        <section className="relative rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#191128] via-[#120D1E] to-[#1D0C17] p-5 sm:p-6 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-rose-300 uppercase">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{CAMPAIGN_LORE.antagonist}</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100 mt-1.5">
                {CAMPAIGN_LORE.subtitle}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed mt-2">
                {CAMPAIGN_LORE.prologue}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onNavigate('world_map');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-4 h-4" />
                  <span>ABRIR MAPA DO MUNDO</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onNavigate('dragons');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1D1631] hover:bg-[#281F42] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Flame className="w-4 h-4 text-orange-400" />
                  <span>Meus Dragões ({hatchedCount}/5)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onNavigate('journal');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1D1631] hover:bg-[#281F42] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-sky-400" />
                  <span>Diário de Aventuras</span>
                </button>
              </div>
            </div>

            {/* Seal Integrity Status */}
            <div className="lg:col-span-4 rounded-xl bg-[#0D0916]/90 border border-amber-500/25 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-semibold uppercase tracking-wider">
                  Selo Dimensional
                </span>
                <span className="font-mono-num font-bold text-amber-300">
                  {foundCount}/5 Ovos
                </span>
              </div>

              <div className="h-3 w-full rounded-md bg-black/75 border border-amber-500/20 overflow-hidden">
                <div
                  className="darkoria-shimmer-bar h-full bg-gradient-to-r from-rose-600 via-amber-500 to-emerald-400 transition-[width] duration-300"
                  style={{ width: `${sealStrengthPct}%` }}
                />
              </div>

              <div className="text-xs text-slate-300 leading-relaxed">
                {hatchedCount === 5
                  ? 'Os cinco dragões ancestrais despertaram! O selo dimensional de Azrak foi restaurado.'
                  : foundCount === 5
                    ? 'Todos os 5 ovos foram recuperados! Choque-os na Câmara de Incubação para despertar os guardiões.'
                    : 'Explore cada região, decifre 3 pistas ocultas, abra a masmorra secreta e derrote o guardião do ovo.'}
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-slate-400">Essência Elemental</span>
                <span className="font-mono-num font-bold text-purple-300">
                  {profile.campaign.elementalEssence.toLocaleString('pt-BR')}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Marco de Conclusão da Fase 1: Mestre dos Cinco Dragões */}
        <section className="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-[#1D132B] via-[#26162E] to-[#2C1A12] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Marco da Fase 1 · Mestre dos Cinco Dragões ({hatchedCount}/5)</span>
            </div>
            <h3 className="font-display text-base sm:text-lg font-bold text-amber-100">
              Título “Senhor dos Cinco Dragões” + 10% em Todos os Atributos
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Desperte os 5 dragões lendários para reivindicar o título exclusivo e o bônus permanente de +10% em Dano, Vida, Armadura, Crítico, Vel. Ataque e Movimento até a Fase 2.
            </p>
          </div>
          <div className="shrink-0">
            {profile.campaign.fiveDragonsMasteryClaimed ? (
              <div className="px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Ativo: Senhor dos Cinco Dragões · +10% Atributos</span>
              </div>
            ) : hatchedCount === 5 ? (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playChestOpen();
                  onClaimFiveDragonsMastery();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider cursor-pointer whitespace-nowrap"
              >
                RESGATAR TÍTULO &amp; +10% ATRIBUTOS
              </button>
            ) : (
              <div className="px-4 py-2.5 rounded-xl bg-black/35 border border-amber-500/20 text-amber-200/75 text-xs font-semibold flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                <span>Desperte {5 - hatchedCount} dragão(ões)</span>
              </div>
            )}
          </div>
        </section>

        {/* How Exploration Works */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
            <div className="font-display font-bold text-amber-300">1. Desvende as 3 Pistas</div>
            <p className="text-slate-300 mt-1 leading-relaxed">
              Os ovos nunca aparecem de imediato. Siga a bússola arcana para coletar 3 estelas rúnicas espalhadas pela região.
            </p>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
            <div className="font-display font-bold text-amber-300">2. Masmorra Secreta & Guardião</div>
            <p className="text-slate-300 mt-1 leading-relaxed">
              Com as 3 pistas, o santuário oculto é revelado. Entre no altar e vença o Guardião para manifestar o ovo elemental.
            </p>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
            <div className="font-display font-bold text-amber-300">3. Incube e Desperte o Dragão</div>
            <p className="text-slate-300 mt-1 leading-relaxed">
              Aqueça o ovo em Tesouros Ancestrais com batalhas reais e Essência Elemental para lutar ao lado do seu dragão 3D.
            </p>
          </div>
        </section>

        {/* 5 Campaign Chapters / Regions */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-bold text-amber-100">
              Os Cinco Capítulos Elementais
            </h2>
            <span className="text-xs text-slate-400">
              Ordem livre de exploração
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {DRAGON_EGGS.map((def, idx) => {
              const egg = profile.campaign.eggs[def.id];
              const mapDef = MAP_LOOKUP[def.regionId];
              const bossDef = BOSS_MAP[def.exclusiveBossId];
              const statusLabel =
                egg.status === 'hatched'
                  ? 'Chocado · Dragão Desperto'
                  : egg.status === 'found'
                    ? 'Ovo Encontrado'
                    : 'Não Encontrado';

              return (
                <article
                  key={def.id}
                  className="rounded-2xl bg-[#120F1D] border border-purple-500/25 hover:border-amber-400/50 transition-colors overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="h-1 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${def.primaryColor}, ${def.secondaryColor})`,
                      }}
                    />
                    <div className="p-4 flex gap-3.5 items-start">
                      <div
                        className="w-20 h-20 rounded-xl overflow-hidden border shrink-0 bg-[#0A0812] flex items-center justify-center relative"
                        style={{ borderColor: `${def.primaryColor}88` }}
                      >
                        {!failedImages[def.id] ? (
                          <img
                            src={def.imageUrl}
                            alt={def.eggName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [def.id]: true }))
                            }
                            className={`w-full h-full object-cover ${
                              egg.status === 'not_found' ? 'opacity-60 saturate-50' : ''
                            }`}
                          />
                        ) : (
                          <Sparkles className="w-8 h-8" style={{ color: def.primaryColor }} />
                        )}
                        {egg.status === 'not_found' && (
                          <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <Lock className="w-5 h-5 text-amber-200/90" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Capítulo {idx + 1} · {def.elementLabel}
                        </div>
                        <h3 className="font-display text-base font-bold text-slate-50 truncate mt-0.5">
                          {def.regionName}
                        </h3>
                        <div
                          className="text-xs font-semibold mt-0.5"
                          style={{ color: def.glowColor }}
                        >
                          {def.eggName}
                        </div>
                        <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                          {egg.status !== 'not_found' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span
                            className={
                              egg.status === 'hatched'
                                ? 'text-emerald-300 font-semibold'
                                : egg.status === 'found'
                                  ? 'text-amber-300 font-semibold'
                                  : 'text-slate-300'
                            }
                          >
                            {statusLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-3 space-y-2 text-xs">
                      <p className="text-slate-300 leading-relaxed line-clamp-2">
                        {mapDef.description}
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                        <div>
                          <span className="text-slate-400 block text-[11px]">Pistas</span>
                          <span className="font-mono-num font-bold text-amber-200">
                            {egg.status !== 'not_found' ? 3 : egg.cluesFound.length}/3
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Chefe Exclusivo</span>
                          <span className="font-semibold text-rose-300 flex items-center gap-1 truncate">
                            <Swords className="w-3 h-3 shrink-0" />
                            {bossDef.name}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-400">
                        Masmorra Secreta:{' '}
                        <strong className="text-slate-200">{def.secretDungeonName}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 pt-2 border-t border-white/10 bg-[#0E0B18]">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onStartRegionExpedition(def.regionId);
                      }}
                      className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {egg.status === 'not_found' ? 'EXPLORAR REGIÃO' : 'REVISITAR REGIÃO'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
