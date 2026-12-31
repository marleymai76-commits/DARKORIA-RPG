import { useEffect, useMemo, useState } from 'react';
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
import {
  clampIlhaNodePosition,
  getIlhaCameraFrame,
  getIlhaEmbers,
  getIlhaQualityPreset,
  getIlhaSceneStyle,
  resolveIlhaQuality,
} from './ilhaNinhosCamera';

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
 * Cenário novo da região do Ignar (arte T3, sem asset pesado): céu azul/dourado,
 * vulcão violeta ao fundo, terraços verdes e de cinza clara, basalto
 * azulado com veios de lava viva e formações orgânicas — nada do chão
 * rachado roxo escuro da T1/T2. Só SVG/CSS; a arte do dragão/personagem
 * existente entra sem alteração por cima. Animações só fora do eco.
 */
function IlhaIgnarBackdrop({ eco }: { eco: boolean }) {
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <defs>
        <linearGradient id="ilha-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6fc3f2" />
          <stop offset="38%" stopColor="#a8dcf7" />
          <stop offset="72%" stopColor="#ffe0a0" />
          <stop offset="100%" stopColor="#ffb36b" />
        </linearGradient>
        <radialGradient id="ilha-sun-halo">
          <stop offset="0%" stopColor="#fff6d8" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffd98a" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ilha-volcano" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7d6f92" />
          <stop offset="55%" stopColor="#5c4f78" />
          <stop offset="100%" stopColor="#42365c" />
        </linearGradient>
        <linearGradient id="ilha-ash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d7e8bd" />
          <stop offset="100%" stopColor="#a9c98a" />
        </linearGradient>
        <linearGradient id="ilha-basalt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#44546b" />
          <stop offset="45%" stopColor="#314154" />
          <stop offset="100%" stopColor="#1e2c3d" />
        </linearGradient>
        <radialGradient id="ilha-nest-glow">
          <stop offset="0%" stopColor="#ffe9b0" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ff9a2e" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1440" height="900" fill="url(#ilha-sky)" />
      <circle cx="960" cy="185" r="230" fill="url(#ilha-sun-halo)" className={eco ? '' : 'ilha-sun-halo'} />
      <circle cx="960" cy="185" r="62" fill="#fff3cf" />
      {/* Nuvens macias */}
      <g fill="#fff1d6" opacity="0.55">
        <ellipse cx="300" cy="150" rx="190" ry="34" />
        <ellipse cx="420" cy="128" rx="130" ry="28" />
        <ellipse cx="1180" cy="320" rx="210" ry="30" />
        <ellipse cx="180" cy="330" rx="150" ry="24" />
      </g>

      {/* Vulcão ao fundo, com cratera acesa e fio de lava */}
      <path d="M210 610 C360 480 470 330 545 245 C580 208 655 208 692 248 C790 355 900 490 1030 610 L1030 660 L210 660 Z" fill="url(#ilha-volcano)" />
      <path d="M545 245 C500 360 420 490 320 610 L470 610 C540 490 585 370 600 255 Z" fill="#f2c184" opacity="0.28" />
      <ellipse cx="618" cy="238" rx="78" ry="19" fill="#314154" />
      <ellipse cx="618" cy="240" rx="46" ry="10" fill="#ff7a1a" className={eco ? '' : 'ilha-lava-glow'} />
      <path d="M618 252 C600 340 650 420 620 510 C605 555 630 590 618 625" fill="none" stroke="#ff5a00" strokeWidth="13" strokeLinecap="round" opacity="0.35" />
      <path d="M618 252 C600 340 650 420 620 510 C605 555 630 590 618 625" fill="none" stroke="#ffd23c" strokeWidth="4" strokeLinecap="round" className={eco ? '' : 'ilha-lava-glow'} />
      {/* Fumaça clara subindo da cratera */}
      <g fill="#ffe9cf" opacity="0.5">
        <ellipse cx="640" cy="185" rx="52" ry="20" />
        <ellipse cx="690" cy="150" rx="72" ry="24" />
        <ellipse cx="765" cy="118" rx="95" ry="26" />
      </g>

      {/* Cordilheira distante e terraços de cinza clara */}
      <path d="M0 600 C180 540 330 575 520 610 C760 655 980 560 1180 590 C1300 608 1380 590 1440 575 L1440 900 L0 900 Z" fill="#79a866" />
      <path d="M0 665 C220 610 430 650 660 680 C900 712 1130 640 1440 665 L1440 900 L0 900 Z" fill="url(#ilha-ash)" />
      <g fill="#f4dcb8" opacity="0.65">
        <ellipse cx="330" cy="700" rx="210" ry="30" transform="rotate(-4 330 700)" />
        <ellipse cx="1050" cy="715" rx="250" ry="34" transform="rotate(3 1050 715)" />
        <ellipse cx="700" cy="745" rx="180" ry="24" />
      </g>

      {/* Formações de basalto: torres orgânicas com borda iluminada */}
      <g fill="#47624f">
        <path d="M96 720 C110 600 128 520 152 455 C168 520 182 620 190 720 Z" />
        <path d="M168 730 C180 640 196 575 214 525 C230 585 240 660 246 730 Z" />
        <path d="M1230 735 C1242 615 1262 530 1288 465 C1306 535 1320 635 1328 735 Z" />
        <path d="M1308 740 C1318 660 1332 600 1348 555 C1362 615 1370 680 1374 740 Z" />
      </g>
      <g fill="none" stroke="#a8dcf7" strokeWidth="5" strokeLinecap="round" opacity="0.7">
        <path d="M152 460 C136 545 122 630 114 712" />
        <path d="M1288 470 C1270 555 1256 645 1248 727" />
      </g>
      {/* Arco natural de pedra à direita */}
      <path d="M1040 740 C1045 640 1095 575 1160 575 C1225 575 1268 645 1272 740 L1205 740 C1200 675 1185 640 1156 640 C1127 640 1112 678 1108 740 Z" fill="#44546b" />
      <path d="M1048 725 C1058 635 1102 582 1160 582" fill="none" stroke="#ffd98a" strokeWidth="6" strokeLinecap="round" opacity="0.75" />

      {/* Ninho vazio em destaque sobre o terraço, com brilho quente */}
      <circle cx="905" cy="632" r="105" fill="url(#ilha-nest-glow)" className={eco ? '' : 'ilha-lava-glow'} />
      <g>
        <path d="M828 640 C845 692 875 712 905 712 C938 712 968 690 982 640 C950 662 862 662 828 640 Z" fill="#314154" />
        <ellipse cx="905" cy="640" rx="78" ry="17" fill="#8a7a52" />
        <ellipse cx="905" cy="639" rx="54" ry="11" fill="#2b2f3a" />
        <g fill="none" stroke="#a08c5c" strokeWidth="6" strokeLinecap="round">
          <path d="M838 632 C870 618 940 618 972 632" />
          <path d="M850 652 C885 640 928 640 960 652" />
        </g>
        <g fill="#f0dfae">
          <ellipse cx="830" cy="648" rx="17" ry="12" />
          <ellipse cx="982" cy="648" rx="17" ry="12" />
          <ellipse cx="868" cy="662" rx="15" ry="10" />
          <ellipse cx="944" cy="662" rx="15" ry="10" />
        </g>
      </g>

      {/* Chão de basalto quente em primeiro plano, veios suaves de lava */}
      <path d="M0 770 C240 725 480 765 720 780 C980 796 1220 750 1440 775 L1440 900 L0 900 Z" fill="url(#ilha-basalt)" />
      <g fill="#d7e8bd" opacity="0.35">
        <ellipse cx="260" cy="820" rx="190" ry="22" transform="rotate(-3 260 820)" />
        <ellipse cx="1140" cy="835" rx="220" ry="24" transform="rotate(2 1140 835)" />
      </g>
      <g fill="none" strokeLinecap="round">
        <path d="M120 900 C300 845 430 855 590 820 C720 792 830 810 960 850 C1080 886 1220 875 1360 835" stroke="#ff5a00" strokeWidth="16" opacity="0.28" />
        <path d="M120 900 C300 845 430 855 590 820 C720 792 830 810 960 850 C1080 886 1220 875 1360 835" stroke="#ff9a2e" strokeWidth="5" className={eco ? '' : 'ilha-lava-glow'} />
        <path d="M590 820 C640 855 635 880 660 900 M960 850 C930 875 940 890 925 900" stroke="#ff9a2e" strokeWidth="4" opacity="0.85" />
      </g>
      <g fill="#ffd98a">
        <circle cx="420" cy="800" r="4" opacity="0.9" />
        <circle cx="760" cy="838" r="3" opacity="0.8" />
        <circle cx="1085" cy="812" r="4" opacity="0.9" />
        <circle cx="620" cy="872" r="3" opacity="0.7" />
      </g>
      {/* Silhuetas suaves nos cantos = profundidade sem escurecer a tela */}
      <path d="M0 900 L0 800 C90 835 150 865 210 900 Z" fill="#16283a" opacity="0.55" />
      <path d="M1440 900 L1440 795 C1350 832 1285 865 1225 900 Z" fill="#16283a" opacity="0.55" />
    </svg>
  );
}

/**
 * Terreno pintado dentro do mapa da região (mesma arte, em miniatura):
 * o Ninho Vazio ganha halo e tigela de pedra/ramos em volta do marcador.
 * Posições dos nós e caminho não mudam — só o chão sob eles.
 */
function IlhaIgnarMapTerrain({ eco }: { eco: boolean }) {
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <defs>
        <linearGradient id="ilha-map-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6fc3f2" />
          <stop offset="60%" stopColor="#c4e9fb" />
          <stop offset="100%" stopColor="#ffcf87" />
        </linearGradient>
        <radialGradient id="ilha-map-glow">
          <stop offset="0%" stopColor="#ffe9b0" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ff9a2e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill="url(#ilha-map-sky)" />
      <circle cx="90" cy="14" r="16" fill="url(#ilha-map-glow)" />
      <circle cx="90" cy="14" r="5" fill="#fff3cf" />
      {/* Vulcão distante à esquerda */}
      <path d="M-6 62 C8 44 16 30 22 20 C25 15 33 15 36 20 C44 32 52 48 62 62 Z" fill="#6a5d85" />
      <ellipse cx="29" cy="19" rx="6" ry="1.8" fill="#ff7a1a" className={eco ? '' : 'ilha-lava-glow'} />
      <path d="M29 21 C27 34 31 44 29 56" fill="none" stroke="#ff9a2e" strokeWidth="1.4" strokeLinecap="round" />
      {/* Terraços de cinza clara + chão de basalto quente */}
      <path d="M0 64 C20 56 42 62 62 66 C80 69 92 64 100 62 L100 100 L0 100 Z" fill="#b9d9a8" />
      <path d="M0 80 C24 73 48 79 72 81 C86 82 95 79 100 78 L100 100 L0 100 Z" fill="#2e5c4b" />
      <ellipse cx="30" cy="74" rx="17" ry="3" fill="#f4dcb8" opacity="0.7" />
      <ellipse cx="84" cy="73" rx="13" ry="2.6" fill="#f4dcb8" opacity="0.6" />
      <path d="M4 96 C26 87 44 90 62 86 C78 82 90 86 98 82" fill="none" stroke="#ff9a2e" strokeWidth="1.6" strokeLinecap="round" className={eco ? '' : 'ilha-lava-glow'} />
      {/* Torres de basalto orgânicas */}
      <path d="M6 84 C7 70 9 60 11 53 C13 61 14 72 15 84 Z" fill="#44546b" />
      <path d="M94 84 C95 72 96 64 98 58 C99.5 65 100 74 100 84 Z" fill="#44546b" />
      {/* Ninho Vazio em destaque (marcador 'memoria' em 72,38) */}
      <circle cx="72" cy="40" r="17" fill="url(#ilha-map-glow)" className={eco ? '' : 'ilha-lava-glow'} />
      <path d="M59 44 C62 54 67 58 72 58 C77 58 82 54 85 44 C79 48 65 48 59 44 Z" fill="#314154" />
      <ellipse cx="72" cy="44" rx="13" ry="3" fill="#8a7a52" />
      <ellipse cx="72" cy="43.6" rx="8.5" ry="2" fill="#2b2f3a" />
      <path d="M61 42 C67 39 77 39 83 42" fill="none" stroke="#a08c5c" strokeWidth="1.3" strokeLinecap="round" />
      <g fill="#f0dfae">
        <ellipse cx="59" cy="47" rx="2.6" ry="1.9" />
        <ellipse cx="85" cy="47" rx="2.6" ry="1.9" />
        <ellipse cx="65" cy="51" rx="2.3" ry="1.6" />
        <ellipse cx="79" cy="51" rx="2.3" ry="1.6" />
      </g>
    </svg>
  );
}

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
  // Câmera/qualidade (Agente 2): enquadramento por orientação e preset
  // por aparelho — S25 Ultra alto, A25 eco, sem rebaixar dragão/herói.
  const [viewport, setViewport] = useState(() =>
    typeof window === 'undefined'
      ? { w: 390, h: 844 }
      : { w: window.innerWidth, h: window.innerHeight }
  );
  useEffect(() => {
    const onResize = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  const quality = resolveIlhaQuality({
    performanceMode: profile.settings.performanceMode,
    prefersReducedMotion:
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    hardwareConcurrency:
      typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : null,
    deviceMemoryGb:
      typeof navigator !== 'undefined'
        ? ((navigator as { deviceMemory?: number }).deviceMemory ?? null)
        : null,
  });
  const preset = getIlhaQualityPreset(quality.tier, quality.motion);
  const frame = getIlhaCameraFrame(viewport.w, viewport.h, quality.tier);
  const paisagem = frame.orientation === 'paisagem';
  const eco = quality.tier === 'eco' || quality.motion === 'reduzido';

  const [openingStep, setOpeningStep] = useState<number | null>(
    hasSeenIlhaIgnarOpening(profile) ? null : 0
  );
  const [memoryStep, setMemoryStep] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);
  // Expedição repetível pós-conclusão (epílogo da T2): só estado local,
  // sem tocar save/economia nem duplicar a recompensa única.
  const [expedition, setExpedition] = useState<null | {
    step: IlhaIgnarObjectiveId;
    kills: number;
    collected: number;
    enemyHp: number | null;
    heroHp: number;
    cooldown: number;
    log: string | null;
  }>(null);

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
      <div className="relative min-h-dvh overflow-hidden bg-[#9fd4f2] text-[#173a4d] flex items-center justify-center p-6">
        <IlhaIgnarBackdrop eco />
        <div className="relative max-w-sm text-center space-y-4 rounded-3xl border border-amber-100/70 bg-[#fff3dd]/85 p-6 shadow-xl backdrop-blur">
          <Flame className="w-10 h-10 mx-auto text-amber-400" />
          <h1 className="font-display text-xl font-bold text-[#17506e]">
            Ilha dos Cinco Ninhos Vazios
          </h1>
          <p className="text-sm text-[#2e5c4b]">
            Em construção. O piloto da região do Ignar está em teste e abre
            em breve para todos os caçadores.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-5 text-sm rounded-xl bg-amber-500 text-[#173a4d] font-display font-bold cursor-pointer"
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

  // --- Expedição jogável repetível (epílogo pós-Azrak) ---
  const EXPEDITION_KILLS = 4;
  const expeditionEnemyDef =
    ILHA_IGNAR_ENEMIES[(expedition?.kills ?? 0) % ILHA_IGNAR_ENEMIES.length];
  const expeditionEnemy = ilhaEnemyStats(expeditionEnemyDef, profile.accountLevel);
  const expeditionDragonOnly = (expedition?.kills ?? 0) % 2 === 1;
  const startExpedition = () =>
    setExpedition({ step: 'explorar', kills: 0, collected: 0, enemyHp: null, heroHp: hero.maxHp, cooldown: 0, log: null });
  const expeditionAttack = (by: 'heroi' | 'dragao', skill = false) => {
    if (!expedition || expedition.step !== 'lutar') return;
    if (expeditionDragonOnly && by === 'heroi') {
      setExpedition({ ...expedition, log: 'SÓ O DRAGÃO! Seu golpe não fere este monstro — deixe o dragão caçar.' });
      return;
    }
    if (!expeditionDragonOnly && by === 'dragao') {
      setExpedition({ ...expedition, log: 'SÓ O HERÓI! O dragão sobrevoa, mas este monstro é seu.' });
      return;
    }
    const damage = by === 'dragao' ? Math.round(hero.damage * 1.2) : skill ? hero.skillDamage : hero.damage;
    const hp = Math.max(0, (expedition.enemyHp ?? expeditionEnemy.maxHp) - damage);
    const cooldown = skill ? 3 : Math.max(0, expedition.cooldown - 1);
    if (hp <= 0) {
      const kills = expedition.kills + 1;
      setExpedition({
        ...expedition, kills, enemyHp: null, cooldown,
        heroHp: Math.min(hero.maxHp, expedition.heroHp + Math.round(hero.maxHp * 0.25)),
        step: kills >= EXPEDITION_KILLS ? 'coletar' : 'lutar',
        log: `${expeditionEnemyDef.name} derrotado! (${kills}/${EXPEDITION_KILLS})`,
      });
      return;
    }
    if (expeditionDragonOnly) {
      setExpedition({ ...expedition, enemyHp: hp, cooldown, log: `Dragão causou ${damage}. O monstro persegue o dragão, não você.` });
      return;
    }
    const heroHp = expedition.heroHp - expeditionEnemy.damage;
    if (heroHp <= 0) {
      setExpedition({ ...expedition, enemyHp: null, heroHp: hero.maxHp, cooldown, log: 'Você recuou para respirar. Abates da expedição continuam.' });
      return;
    }
    setExpedition({ ...expedition, enemyHp: hp, heroHp, cooldown, log: `Você causou ${damage}. ${expeditionEnemyDef.name} revidou com ${expeditionEnemy.damage}.` });
  };

  return (
    <div
      className={`relative min-h-dvh bg-[#9fd4f2] text-slate-100 ${paisagem ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden'}`}
      data-ilha="ilha-ninhos-ignar-piloto"
    >
      <div className="absolute inset-0" style={getIlhaSceneStyle(frame)} aria-hidden>
        <IlhaIgnarBackdrop eco={eco} />
      </div>
      {/* Véu quente só nas bordas: profundidade sem escurecer a tela */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-[#1e2c3d]/15" />
      <div className="ilha-ash-grain pointer-events-none absolute inset-0" aria-hidden />
      {preset.maxParticles > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          {getIlhaEmbers(preset).map((ember, i) => (
            <span
              key={i}
              className="ilha-ember absolute rounded-full bg-amber-300/80"
              style={{
                left: `${ember.leftPct}%`,
                bottom: '-2%',
                width: ember.sizePx,
                height: ember.sizePx,
                animationDelay: `${ember.delayS}s`,
                animationDuration: `${ember.durationS}s`,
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
        @keyframes ilha-lava-glow { 0%,100% { opacity: .65; } 50% { opacity: 1; } }
        .ilha-lava-glow { animation: ilha-lava-glow 3.2s ease-in-out infinite; }
        @keyframes ilha-sun-halo { 0%,100% { opacity: .8; } 50% { opacity: 1; } }
        .ilha-sun-halo { animation: ilha-sun-halo 6s ease-in-out infinite; }
        .ilha-ash-grain { opacity: .16; mix-blend-mode: overlay; background-image: radial-gradient(rgba(255,243,207,.9) 1px, transparent 1.4px), radial-gradient(rgba(64,36,22,.8) 1px, transparent 1.4px); background-size: 26px 26px, 34px 34px; background-position: 0 0, 13px 17px; }
      `}</style>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-4 sm:px-6">
        <header className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-amber-100/80 bg-[#fff3dd]/80 text-[#17506e] shadow cursor-pointer"
          >
            <ArrowLeft className="mx-auto w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-3xl font-bold text-[#173a4d] drop-shadow-[0_1px_0_rgba(255,243,207,.8)]">
              Ilha dos Cinco Ninhos Vazios
            </h1>
            <p className="text-xs sm:text-sm font-medium text-[#2e5c4b]">
              Região do Ignar · piloto em teste · 8–12 min
            </p>
          </div>
          <img
            src="/assets/images/dragon_ignar_portrait_1795603070292.webp"
            alt="Ignar"
            className="ml-auto h-16 w-16 sm:h-24 sm:w-24 rounded-2xl border border-amber-100/90 object-cover shadow-[0_10px_35px_rgba(124,58,20,.45)]"
          />
        </header>

        <section className={`mt-3 rounded-2xl border border-sky-100/40 bg-[#14384e]/55 shadow-[0_18px_45px_rgba(64,36,22,.35)] px-4 py-3 ${preset.backdropBlurPx > 0 ? 'backdrop-blur' : ''}`}>
          <p className="text-[11px] font-display font-bold uppercase tracking-widest text-amber-300">
            Objetivo
          </p>
          <p className="font-display text-base sm:text-xl font-bold text-white">
            {expedition ? 'Expedição repetível: explore, lute, colete e estabilize a ilha.' : progress.objectiveText}
          </p>
          {notice && <p className="mt-1 text-sm text-amber-200">{notice}</p>}
        </section>

        {/* Mapa da região: caminho, "?" no atual, ✓ no feito */}
        <section
          className={`relative mt-3 overflow-hidden rounded-2xl ${paisagem ? 'h-32' : 'h-56 sm:h-64'} border border-amber-100/60 shadow-[0_18px_45px_rgba(64,36,22,.35)]`}
          aria-label="Mapa da região do Ignar"
        >
          <IlhaIgnarMapTerrain eco={eco} />
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polyline
              points={NODES.map((n) => `${n.x},${n.y}`).join(' ')}
              fill="none"
              stroke="rgba(124,58,20,.65)"
              strokeWidth="0.7"
              strokeDasharray="2 2"
            />
          </svg>
          {NODES.map((node) => {
            const displayObjective = expedition ? expedition.step : progress.objective;
            const done = !expedition && ORDER.indexOf(node.id) < ORDER.indexOf(progress.objective);
            const current = node.id === displayObjective;
            return (
              <div
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                style={(() => { const pos = clampIlhaNodePosition(node.x, node.y, frame.orientation); return { left: `${pos.x}%`, top: `${pos.y}%` }; })()}
              >
                <div
                  className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 font-display font-bold ${
                    done
                      ? 'border-emerald-300 bg-emerald-500/80 text-white'
                      : current
                        ? `border-amber-100 bg-amber-500 text-[#173a4d] shadow-[0_0_24px_rgba(255,179,92,.9)] ${eco ? '' : 'ilha-pulse'}`
                        : 'border-amber-100/70 bg-[#14384e]/55 text-amber-100'
                  }`}
                >
                  {done ? <Check className="w-5 h-5" /> : current ? '?' : <MapPin className="w-4 h-4" />}
                </div>
                <p className="mt-1 inline-block rounded-full bg-[#14384e]/65 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-amber-50">
                  {node.label}
                </p>
              </div>
            );
          })}
        </section>

        <section className={`mt-3 rounded-2xl border border-sky-100/40 bg-[#14384e]/55 shadow-[0_18px_45px_rgba(64,36,22,.35)] p-3 ${preset.backdropBlurPx > 0 ? 'backdrop-blur' : ''}`}>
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
                className="mx-auto block min-h-[44px] w-[190px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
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
                className="mx-auto block min-h-[44px] w-[190px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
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
                className="mx-auto block min-h-[44px] w-[190px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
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
                  className="h-16 w-16 rounded-xl border border-red-400/50 object-cover"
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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => attack(false)}
                  className="min-h-[44px] rounded-xl bg-orange-600 px-3 font-display text-sm font-bold text-white cursor-pointer"
                >
                  <Sword className="mr-2 inline w-5 h-5" /> Atacar
                </button>
                <button
                  type="button"
                  disabled={skillCooldown > 0}
                  onClick={() => attack(true)}
                  className="min-h-[44px] rounded-xl bg-amber-500 px-3 font-display text-sm font-bold text-[#173a4d] disabled:opacity-40 cursor-pointer"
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
                className="mx-auto block min-h-[44px] w-[190px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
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
                className="mx-auto block min-h-[44px] w-[190px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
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
                className="mx-auto block min-h-[44px] w-[190px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
              >
                Depositar a Essência no Santuário
              </button>
            </div>
          ) : expedition ? (
            <div className="space-y-3">
              <p className="text-xs font-display font-bold uppercase tracking-widest text-orange-300">
                Epílogo da Temporada 2 · Expedição à Ilha
              </p>
              <p className="text-sm text-slate-200">
                Azrak recuou, mas a rachadura no selo ainda ecoa. Volte à
                região do Ignar, explore, lute ao lado do seu dragão e
                estabilize a ilha de novo. Recompensa única já recebida não
                se duplica.
              </p>
              {expedition.log && <p className="text-sm text-amber-200">{expedition.log}</p>}
              {expedition.step === 'explorar' && (
                <button type="button" onClick={() => setExpedition({ ...expedition, step: 'lutar', log: 'Monstros da rachadura surgiram na encosta!' })}
                  className="mx-auto block min-h-[48px] w-[220px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer">
                  Explorar a encosta (?)
                </button>
              )}
              {expedition.step === 'lutar' && (
                <div className="space-y-3">
                  <p className="font-display font-bold">
                    {expeditionEnemyDef.name} · nível {expeditionEnemy.level}{' '}
                    <span className={expeditionDragonOnly ? 'text-purple-300' : 'text-amber-300'}>
                      {expeditionDragonOnly ? '◆ SÓ O DRAGÃO' : '◆ SÓ O HERÓI'}
                    </span>
                  </p>
                  <div className="h-3 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full bg-red-500 transition-all" style={{ width: `${((expedition.enemyHp ?? expeditionEnemy.maxHp) / expeditionEnemy.maxHp) * 100}%` }} />
                  </div>
                  <p className="text-xs text-slate-300">
                    Inimigo {expedition.enemyHp ?? expeditionEnemy.maxHp}/{expeditionEnemy.maxHp} · Sua vida {expedition.heroHp}/{hero.maxHp} · abates {expedition.kills}/4
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={() => expeditionAttack('heroi')} className="min-h-[48px] rounded-xl bg-orange-600 px-2 font-display text-sm font-bold text-white cursor-pointer">Atacar</button>
                    <button type="button" disabled={expedition.cooldown > 0} onClick={() => expeditionAttack('heroi', true)} className="min-h-[48px] rounded-xl bg-amber-500 px-2 font-display text-sm font-bold text-[#173a4d] disabled:opacity-40 cursor-pointer">
                      {expedition.cooldown > 0 ? `Habilidade (${expedition.cooldown})` : 'Habilidade'}
                    </button>
                    <button type="button" onClick={() => expeditionAttack('dragao')} className="min-h-[48px] rounded-xl bg-purple-600 px-2 font-display text-sm font-bold text-white cursor-pointer">Dragão ataca</button>
                  </div>
                </div>
              )}
              {expedition.step === 'coletar' && (
                <div className="space-y-3">
                  <div className="flex gap-2">{Array.from({ length: 5 }).map((_, i) => (
                    <span key={i} className={`h-4 flex-1 rounded-full ${i < expedition.collected ? 'bg-orange-500' : 'bg-white/15'}`} />))}
                  </div>
                  <button type="button" onClick={() => {
                      const collected = expedition.collected + 1;
                      setExpedition({ ...expedition, collected, step: collected >= 5 ? 'memoria' : 'coletar', log: collected >= 5 ? 'Cinza da expedição reunida. Vá ao Ninho Vazio.' : null });
                    }}
                    className="mx-auto block min-h-[48px] w-[240px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer">
                    Coletar cinza da expedição ({expedition.collected}/5)
                  </button>
                </div>
              )}
              {expedition.step === 'memoria' && (
                <button type="button" onClick={() => setExpedition({ ...expedition, step: 'depositar', log: 'A memória do Ninho acendeu uma essência temporária.' })}
                  className="mx-auto block min-h-[48px] w-[220px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer">
                  Ir ao Ninho Vazio
                </button>
              )}
              {expedition.step === 'depositar' && (
                <button type="button" onClick={() => setExpedition({ ...expedition, step: 'concluido', log: null })}
                  className="mx-auto block min-h-[48px] w-[260px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer">
                  Estabilizar no Santuário
                </button>
              )}
              {expedition.step === 'concluido' && (
                <div className="space-y-3 text-center">
                  <p className="font-display text-xl font-bold">Ilha estabilizada de novo!</p>
                  <p className="text-sm text-slate-300">Expedição concluída. Você pode repetir quando quiser — progresso e recompensa única seguem intactos.</p>
                  <button type="button" onClick={startExpedition} className="mx-auto block min-h-[48px] w-[220px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer">
                    Explorar região do Ignar de novo
                  </button>
                </div>
              )}
              <button type="button" onClick={onBack} className="mx-auto block min-h-[44px] px-4 font-display text-sm font-bold text-amber-100 cursor-pointer">
                Voltar ao Diário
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
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={startExpedition}
                  className="min-h-[48px] rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
                >
                  Explorar região do Ignar
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[48px] rounded-xl border border-amber-100/60 px-5 font-display text-sm font-bold text-amber-100 cursor-pointer"
                >
                  Voltar ao Diário
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {rewardOpen && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/60 bg-[#102f45] p-6 text-center shadow-[0_0_50px_rgba(249,115,22,.35)]">
            <img
              src="/assets/images/dragon_ignar_portrait_1795603070292.webp"
              alt="Ignar — Cinza Viva"
              className="mx-auto h-32 w-32 rounded-2xl border border-orange-400/60 object-cover"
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
              className="mx-auto mt-5 block min-h-[44px] w-[170px] max-w-full rounded-xl bg-amber-500 px-5 font-display text-sm font-bold text-[#173a4d] cursor-pointer"
            >
              Receber
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
