// Dragão autônomo (aprovado 2026-12-30): desmontado, o dragão voa sozinho
// no alto caçando os monstros dele (voadores/swoop); o herói ataca os dele.
// Ao clicar Montar, o dragão desce de onde está, volta ao herói e monta.
// Sem save novo: estado vive só na entidade em memória.
export const AUTONOMOUS_ALTITUDE = 64;
export const AUTONOMOUS_HUNT_RADIUS = 700;
export const AUTONOMOUS_LEASH_RADIUS = 650;
export const AUTONOMOUS_ATTACK_RANGE = 430;

export interface AutonomousEnemyLike {
  x: number;
  y: number;
  hp: number;
  behavior?: string;
  dragonOnly?: boolean;
}

export function isDragonOnlyEnemy(e: AutonomousEnemyLike): boolean {
  return e.dragonOnly === true || e.behavior === 'swoop';
}

export function pickDragonTarget<T extends AutonomousEnemyLike>(
  enemies: readonly T[],
  dragon: { x: number; y: number },
  hero: { x: number; y: number }
): T | null {
  // Distância ao quadrado, sem sqrt por candidato (celular fraco).
  let best: T | null = null;
  let bestSq = AUTONOMOUS_HUNT_RADIUS * AUTONOMOUS_HUNT_RADIUS;
  const leashSq = AUTONOMOUS_LEASH_RADIUS * AUTONOMOUS_LEASH_RADIUS;
  for (const e of enemies) {
    if (e.hp <= 0 || !isDragonOnlyEnemy(e)) continue;
    const dx = e.x - dragon.x;
    const dy = e.y - dragon.y;
    const dSq = dx * dx + dy * dy;
    if (dSq >= bestSq) continue;
    const hx = e.x - hero.x;
    const hy = e.y - hero.y;
    if (hx * hx + hy * hy > leashSq) continue;
    bestSq = dSq;
    best = e;
  }
  return best;
}

/** Posição desejada caçando: paira sobre o alvo, alto, sem pousar nele. */
export function autonomousHuntPosition(
  target: { x: number; y: number },
  elapsedSec: number
): { x: number; y: number; altitude: number } {
  const a = elapsedSec * 0.9;
  return {
    x: target.x + Math.cos(a) * 150,
    y: target.y + Math.sin(a) * 150,
    altitude: AUTONOMOUS_ALTITUDE,
  };
}

/** Um passo da descida ao Montar: altitude e distância caem juntas até o herói. */
export function recallStep(
  dragon: { x: number; y: number; altitude: number },
  hero: { x: number; y: number },
  dt: number
): { x: number; y: number; altitude: number; arrived: boolean } {
  // Perto e baixo monta rápido como antes; alto/longe desce visível.
  const rate = Math.min(1, dt * (dragon.altitude < 2 ? 9 : 3.2));
  const x = dragon.x + (hero.x - dragon.x) * rate;
  const y = dragon.y + (hero.y - dragon.y) * rate;
  const altitude = Math.max(0, dragon.altitude * (1 - rate) - dt * 26);
  const arrived = Math.hypot(hero.x - x, hero.y - y) < 26 && altitude < 2;
  return { x: arrived ? hero.x : x, y: arrived ? hero.y : y, altitude: arrived ? 0 : altitude, arrived };
}

/** Quem causou o dano. 'mounted' = herói+dragão juntos (T2, sem divisão). */
export type DamageSource = 'hero' | 'dragon' | 'mounted' | 'other';

/**
 * Divisão do dono (2026-12-31), desmontado: monstro só do dragão só o
 * dragão mata (herói dano zero); monstro do herói só o herói mata (dragão
 * autônomo dano zero). Montado juntos, os dois podem. 'other' (reação,
 * reflexo, ambiente) segue a regra do herói: nunca mata monstro do dragão.
 */
export function canDamageEnemy(source: DamageSource, e: AutonomousEnemyLike): boolean {
  if (source === 'mounted') return true;
  const dragonOnly = isDragonOnlyEnemy(e);
  return dragonOnly ? source === 'dragon' : source !== 'dragon';
}

/** Inclinação (bank) do voo autônomo a partir da virada, com teto seguro. */
export function autonomousBankAngle(prevFacing: number, facing: number, dt: number): number {
  if (!(dt > 0)) return 0;
  let turn = facing - prevFacing;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const turnRate = turn / dt;
  return Math.max(-0.55, Math.min(0.55, turnRate * 0.22));
}

/**
 * Indicador de borda: projeta o ponto fora da tela para a margem segura,
 * apontando a direção. Dentro da tela retorna null (sem indicador).
 */
export function offscreenIndicator(
  sx: number,
  sy: number,
  width: number,
  height: number,
  margin = 34
): { x: number; y: number; angle: number } | null {
  if (sx >= margin && sx <= width - margin && sy >= margin && sy <= height - margin) {
    return null;
  }
  const cx = width / 2;
  const cy = height / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const scale = Math.min(
    dx !== 0 ? (cx - margin) / Math.abs(dx) : Infinity,
    dy !== 0 ? (cy - margin) / Math.abs(dy) : Infinity
  );
  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
    angle: Math.atan2(dy, dx),
  };
}
