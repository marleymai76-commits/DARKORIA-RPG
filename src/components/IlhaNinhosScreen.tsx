import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Flame, MapPin, Sparkles, Sword, Zap } from 'lucide-react';
import type { PlayerProfile } from '../types/game';
import {
  collectIlhaIgnarAsh,
  completeIlhaIgnarExplore,
  completeIlhaIgnarMemory,
  depositIlhaIgnarEssence,
  getIlhaIgnarProgress,
  hasSeenIlhaIgnarOpening,
  ILHA_IGNAR_ENEMIES,
  ILHA_IGNAR_ENEMY_SEQUENCE,
  ILHA_IGNAR_MEMORY_LINES,
  ILHA_IGNAR_OPENING_LINES,
  ILHA_IGNAR_REWARD_MATERIAL_QTY,
  ilhaEnemyStats,
  ilhaHeroStats,
  markIlhaIgnarOpeningSeen,
  registerIlhaIgnarKill,
  type IlhaIgnarObjectiveId,
} from '../data/ilhaNinhos';
import { audioEngine } from '../services/audio';

interface IlhaNinhosScreenProps {
  profile: PlayerProfile;
  isAdmin: boolean;
  onUpdateProfile: (next: PlayerProfile) => void;
  onBack: () => void;
}

const NODES: Array<{
  id: IlhaIgnarObjectiveId;
  label: string;
  x: number;
  y: number;
}> = [
  { id: 'explorar', label: 'Encosta', x: 18, y: 68 },
  { id: 'lutar', label: 'Inimigos', x: 36, y: 46 },
  { id: 'coletar', label: 'Cinza', x: 54, y: 62 },
  { id: 'memoria', label: 'Ninho Vazio', x: 72, y: 38 },
  { id: 'depositar', label: 'Santuário', x: 88, y: 56 },
];

const ORDER: IlhaIgnarObjectiveId[] = [
  'explorar',
  'lutar',
  'coletar',
  'memoria',
  'depositar',
  'concluido',
];

/**
 * Ilha dos Cinco Ninhos Vazios — piloto da região do Ignar (admin-only).
 * Tela pintada leve: sem GLB novo, arte existente, animações desligadas
 * no preset eco (A25) sem rebaixar o gama alta.
 */
export function IlhaNinhosScreen({
  profile,
  isAdmin,
  onUpdateProfile,
  onBack,
}: IlhaNinhosScreenProps) {
  const progress = getIlhaIgnarProgress(profile);
  const eco =
    profile.settings.performanceMode === 'mobile_eco' ||
    (typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const [openingStep, setOpeningStep] = useState<number | null>(
    hasSeenIlhaIgnarOpening(profile) ? null : 0
  );
  const [memoryStep, setMemoryStep] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);

  const hero = useMemo(
    () => ilhaHeroStats(profile.accountLevel),
    [profile.accountLevel]
  );
  const [heroHp, setHeroHp] = useState(hero.maxHp);
  const [enemyHp, setEnemyHp] = useState<number | null>(null);
  const [skillCooldown, setSkillCooldown] = useState(0);
  const [battleLog, setBattleLog] = useState<string | null>(null);

  const enemyDef =
    ILHA_IGNAR_ENEMIES.find(
      (e) => e.id === ILHA_IGNAR_ENEMY_SEQUENCE[progress.kills]
    ) ?? ILHA_IGNAR_ENEMIES[0];
  const enemy = ilhaEnemyStats(enemyDef, profile.accountLevel);
  const currentEnemyHp = enemyHp ?? enemy.maxHp;

  if (!isAdmin) {
    return (
      <div className="min-h-dvh bg-[#0B0812] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-sm text-center space-y-4">
          <Flame className="w-10 h-10 mx-auto text-amber-400" />
          <h1 className="font-display text-xl font-bold text-amber-200">
            Ilha dos Cinco Ninhos Vazios
          </h1>
          <p className="text-sm text-slate-400">
            Em construção. O piloto da região do Ignar está em teste e abre
            em breve para todos os caçadores.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[48px] px-6 rounded-xl bg-amber-500 text-[#0B0812] font-display font-bold cursor-pointer"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  const act = (next: PlayerProfile) => {
    audioEngine.playUiClick();
    onUpdateProfile(next);
  };

  const attack = (skill: boolean) => {
    if (progress.objective !== 'lutar') return;
    const damage = skill ? hero.skillDamage : hero.damage;
    const nextEnemyHp = Math.max(0, currentEnemyHp - damage);
    if (skill) setSkillCooldown(3);
    else if (skillCooldown > 0) setSkillCooldown(skillCooldown - 1);
    if (nextEnemyHp <= 0) {
      act(registerIlhaIgnarKill(profile));
      setEnemyHp(null);
      setHeroHp(Math.min(hero.maxHp, heroHp + Math.round(hero.maxHp * 0.25)));
      setBattleLog(`${enemyDef.name} derrotado!`);
      return;
    }
    setEnemyHp(nextEnemyHp);
    const nextHeroHp = heroHp - enemy.damage;
    if (nextHeroHp <= 0) {
      setHeroHp(hero.maxHp);
      setEnemyHp(null);
      setBattleLog(
        'Você recuou para respirar. Seus abates continuam salvos — tente de novo.'
      );
      return;
    }
    setHeroHp(nextHeroHp);
    setBattleLog(
      `Você causou ${damage}. ${enemyDef.name} revidou com ${enemy.damage}.`
    );
  };

  const collect = () => {
    const result = collectIlhaIgnarAsh(profile);
    if (!result.ok) {
      setNotice(result.reason ?? 'Não deu para coletar agora.');
      return;
    }
    setNotice(null);
    act(result.profile);
  };

  const deposit = () => {
    const result = depositIlhaIgnarEssence(profile);
    act(result.profile);
    if (result.granted) setRewardOpen(true);
    else setNotice('Essência já depositada. A rachadura do fogo está fechada.');
  };

  return (
    <div
      className="relative min-h-dvh overflow-hidden bg-[#0B0812] text-slate-100"
      data-ilha="ilha-ninhos-ignar-piloto"
    >
      <img
        src="/assets/images/lobby_kael_landscape.webp"
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-45"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0B0812]/70 via-transparent to-[#0B0812]/90" />
      {!eco && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          {Array.from({ length: 14 }).map((_, i) => (
            <span
              key={i}
              className="ilha-ember absolute rounded-full bg-orange-400/70"
              style={{
                left: `${(i * 71) % 100}%`,
                bottom: '-2%',
                width: 3 + (i % 3),
                height: 3 + (i % 3),
                animationDelay: `${(i % 7) * 0.9}s`,
              }}
            />
          ))}
        </div>
      )}
      <style>{`
        @keyframes ilha-ember-rise { from { transform: translateY(0); opacity: .9; } to { transform: translateY(-105dvh) translateX(4vw); opacity: 0; } }
        .ilha-ember { animation: ilha-ember-rise 7s linear infinite; }
        @keyframes ilha-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.18); } }
        .ilha-pulse { animation: ilha-pulse 1.4s ease-in-out infinite; }
      `}</style>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-4 sm:px-6">
        <header className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="min-h-[48px] min-w-[48px] rounded-xl border border-amber-400/40 bg-black/50 text-amber-200 cursor-pointer"
          >
            <ArrowLeft className="mx-auto w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-3xl font-bold text-[#ffd98a] drop-shadow">
              Ilha dos Cinco Ninhos Vazios
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Região do Ignar · piloto em teste · 8–12 min
            </p>
          </div>
          <img
            src="/assets/images/dragon_ignar_portrait_1795603070292.webp"
            alt="Ignar"
            className="ml-auto h-16 w-16 sm:h-24 sm:w-24 rounded-2xl border border-orange-400/50 object-cover shadow-[0_0_30px_rgba(249,115,22,.45)]"
          />
        </header>

        <section className="mt-4 rounded-2xl border border-amber-400/50 bg-black/65 px-4 py-3 backdrop-blur">
          <p className="text-[11px] font-display font-bold uppercase tracking-widest text-amber-300">
            Objetivo
          </p>
          <p className="font-display text-base sm:text-xl font-bold text-white">
            {progress.objectiveText}
          </p>
          {notice && <p className="mt-1 text-sm text-amber-200">{notice}</p>}
        </section>

        {/* Mapa da região: caminho, "?" no atual, ✓ no feito */}
        <section
          className="relative mt-4 h-44 sm:h-56 rounded-2xl border border-white/15 bg-black/45 backdrop-blur"
          aria-label="Mapa da região do Ignar"
        >
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polyline
              points={NODES.map((n) => `${n.x},${n.y}`).join(' ')}
              fill="none"
              stroke="rgba(255,217,138,.55)"
              strokeWidth="0.7"
              strokeDasharray="2 2"
            />
          </svg>
          {NODES.map((node) => {
            const done = ORDER.indexOf(node.id) < ORDER.indexOf(progress.objective);
            const current = node.id === progress.objective;
            return (
              <div
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
              >
                <div
                  className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 font-display font-bold ${
                    done
                      ? 'border-emerald-300 bg-emerald-500/80 text-white'
                      : current
                        ? `border-amber-200 bg-amber-500 text-[#0B0812] ${eco ? '' : 'ilha-pulse'}`
                        : 'border-white/30 bg-black/60 text-slate-300'
                  }`}
                >
                  {done ? <Check className="w-5 h-5" /> : current ? '?' : <MapPin className="w-4 h-4" />}
                </div>
                <p className="mt-1 text-[10px] sm:text-xs font-bold text-white drop-shadow">
                  {node.label}
                </p>
              </div>
            );
          })}
        </section>

        <section className="mt-4 flex-1 rounded-2xl border border-white/15 bg-black/65 p-4 backdrop-blur">
          {openingStep !== null ? (
            <div className="space-y-4">
              <p className="text-xs font-display font-bold uppercase tracking-widest text-orange-300">
                {ILHA_IGNAR_OPENING_LINES[openingStep].speaker}
              </p>
              <p className="font-display text-lg sm:text-2xl font-bold leading-snug">
                {ILHA_IGNAR_OPENING_LINES[openingStep].text}
              </p>
              <button
                type="button"
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display text-base font-bold text-[#0B0812] cursor-pointer"
                onClick={() => {
                  if (openingStep + 1 < ILHA_IGNAR_OPENING_LINES.length) {
                    setOpeningStep(openingStep + 1);
                  } else {
                    setOpeningStep(null);
                    act(markIlhaIgnarOpeningSeen(profile));
                  }
                }}
              >
                Continuar
              </button>
            </div>
          ) : memoryStep !== null ? (
            <div className="space-y-4">
              <p className="text-xs font-display font-bold uppercase tracking-widest text-orange-300">
                Memória do Ninho Vazio
              </p>
              <p className="font-display text-lg sm:text-2xl font-bold leading-snug">
                {ILHA_IGNAR_MEMORY_LINES[memoryStep]}
              </p>
              <button
                type="button"
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display text-base font-bold text-[#0B0812] cursor-pointer"
                onClick={() => {
                  if (memoryStep + 1 < ILHA_IGNAR_MEMORY_LINES.length) {
                    setMemoryStep(memoryStep + 1);
                  } else {
                    setMemoryStep(null);
                    act(completeIlhaIgnarMemory(profile));
                    setNotice('Você recebeu: Essência do Ignar.');
                  }
                }}
              >
                Continuar
              </button>
            </div>
          ) : progress.objective === 'explorar' ? (
            <div className="space-y-3">
              <p className="text-sm sm:text-base text-slate-200">
                A encosta do vulcão guarda cinza que brilha sozinha. Chegue
                perto do ponto marcado e veja o que a ilha está escondendo.
              </p>
              <button
                type="button"
                onClick={() => act(completeIlhaIgnarExplore(profile))}
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display font-bold text-[#0B0812] cursor-pointer"
              >
                Explorar o ponto (?)
              </button>
            </div>
          ) : progress.objective === 'lutar' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/images/dragon_ignar_portrait_1795603070292.webp"
                  alt=""
                  className="h-16 w-16 rounded-xl border border-red-400/50 object-cover brightness-75 hue-rotate-[-18deg]"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">
                    {enemyDef.name} · nível {enemy.level}
                  </p>
                  <p className="text-xs text-slate-300">{enemyDef.description}</p>
                  <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full bg-red-500 transition-all"
                      style={{ width: `${(currentEnemyHp / enemy.maxHp) * 100}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-300">
                    Vida do inimigo: {currentEnemyHp}/{enemy.maxHp}
                  </p>
                </div>
              </div>
              <div>
                <div className="h-3 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${(heroHp / hero.maxHp) * 100}%` }}
                  />
                </div>
                <p className="text-xs text-slate-300">
                  Sua vida: {heroHp}/{hero.maxHp} · abates {progress.kills}/6
                </p>
              </div>
              {battleLog && <p className="text-sm text-amber-200">{battleLog}</p>}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => attack(false)}
                  className="min-h-[52px] rounded-xl bg-orange-600 px-4 font-display font-bold text-white cursor-pointer"
                >
                  <Sword className="mr-2 inline w-5 h-5" /> Atacar
                </button>
                <button
                  type="button"
                  disabled={skillCooldown > 0}
                  onClick={() => attack(true)}
                  className="min-h-[52px] rounded-xl bg-amber-500 px-4 font-display font-bold text-[#0B0812] disabled:opacity-40 cursor-pointer"
                >
                  <Zap className="mr-2 inline w-5 h-5" />
                  {skillCooldown > 0 ? `Habilidade (${skillCooldown})` : 'Habilidade'}
                </button>
              </div>
            </div>
          ) : progress.objective === 'coletar' ? (
            <div className="space-y-3">
              <p className="text-sm sm:text-base text-slate-200">
                Pontos de cinza brilham perto da lava. Colete com calma:
                conta nas suas coletas do dia e vira material para fabricar
                e vender no mercado entre jogadores.
              </p>
              <div className="flex gap-2" aria-label={`Coletado ${progress.collected} de 5`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-4 flex-1 rounded-full ${i < progress.collected ? 'bg-orange-500' : 'bg-white/15'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={collect}
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display font-bold text-[#0B0812] cursor-pointer"
              >
                Coletar cinza vulcânica ({progress.collected}/5)
              </button>
            </div>
          ) : progress.objective === 'memoria' ? (
            <div className="space-y-3">
              <p className="text-sm sm:text-base text-slate-200">
                O Ninho Vazio do Ignar está no alto da encosta. Ignar já
                sente o lugar antes de você chegar.
              </p>
              <button
                type="button"
                onClick={() => setMemoryStep(0)}
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display font-bold text-[#0B0812] cursor-pointer"
              >
                Ir ao Ninho Vazio
              </button>
            </div>
          ) : progress.objective === 'depositar' ? (
            <div className="space-y-3">
              <p className="text-sm sm:text-base text-slate-200">
                <Sparkles className="mr-2 inline w-5 h-5 text-amber-300" />
                A Essência do Ignar pulsa na sua mão. O Santuário, no centro
                da ilha, espera para fechar a rachadura do fogo.
              </p>
              <button
                type="button"
                onClick={deposit}
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display font-bold text-[#0B0812] cursor-pointer"
              >
                Depositar a Essência no Santuário
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <Flame className="mx-auto w-12 h-12 text-orange-400" />
              <p className="font-display text-xl font-bold">
                Rachadura do fogo fechada!
              </p>
              <p className="text-sm text-slate-300">
                Título Guardião da Cinza, skin Ignar — Cinza Viva e{' '}
                {ILHA_IGNAR_REWARD_MATERIAL_QTY}x Cinza Vulcânica já são
                seus. As outras quatro regiões vêm depois do piloto aprovado.
              </p>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[52px] w-full rounded-xl bg-amber-500 px-6 font-display font-bold text-[#0B0812] cursor-pointer"
              >
                Voltar ao Diário
              </button>
            </div>
          )}
        </section>
      </div>

      {rewardOpen && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/60 bg-[#151024] p-6 text-center shadow-[0_0_50px_rgba(249,115,22,.35)]">
            <img
              src="/assets/images/dragon_ignar_portrait_1795603070292.webp"
              alt="Ignar — Cinza Viva"
              className="mx-auto h-32 w-32 rounded-2xl border border-orange-400/60 object-cover grayscale-[.35] contrast-125"
            />
            <h2 className="mt-4 font-display text-2xl font-bold text-[#ffd98a]">
              Guardião da Cinza
            </h2>
            <ul className="mt-3 space-y-1 text-sm text-slate-200">
              <li>Título novo: Guardião da Cinza</li>
              <li>Skin visual: Ignar — Cinza Viva</li>
              <li>{ILHA_IGNAR_REWARD_MATERIAL_QTY}x Cinza Vulcânica</li>
            </ul>
            <button
              type="button"
              onClick={() => setRewardOpen(false)}
              className="mt-5 min-h-[52px] w-full rounded-xl bg-amber-500 font-display font-bold text-[#0B0812] cursor-pointer"
            >
              Receber
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
