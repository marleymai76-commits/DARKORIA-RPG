import { describe, expect, it } from 'vitest';
import {
  AUTONOMOUS_ALTITUDE,
  autonomousBankAngle,
  autonomousHuntPosition,
  autonomousPatrolPosition,
  canDamageEnemy,
  isDragonOnlyEnemy,
  offscreenIndicator,
  pickDragonTarget,
  recallStep,
} from '../data/autonomousDragon';

const hero = { x: 0, y: 0 };
const dragon = { x: 50, y: 0 };

describe('dragão autônomo', () => {
  it('monstros do dragão são os voadores ou marcados; os do herói não', () => {
    expect(isDragonOnlyEnemy({ x: 0, y: 0, hp: 1, behavior: 'swoop' })).toBe(true);
    expect(isDragonOnlyEnemy({ x: 0, y: 0, hp: 1, behavior: 'chase', dragonOnly: true })).toBe(true);
    expect(isDragonOnlyEnemy({ x: 0, y: 0, hp: 1, behavior: 'chase' })).toBe(false);
    expect(isDragonOnlyEnemy({ x: 0, y: 0, hp: 1, behavior: 'boss' })).toBe(false);
  });

  it('caça o voador mais perto e ignora monstro do herói e morto', () => {
    const target = pickDragonTarget(
      [
        { x: 60, y: 0, hp: 10, behavior: 'chase' },
        { x: 400, y: 0, hp: 10, behavior: 'swoop' },
        { x: 200, y: 0, hp: 10, behavior: 'swoop' },
        { x: 100, y: 0, hp: 0, behavior: 'swoop' },
      ],
      dragon,
      hero
    );
    expect(target?.x).toBe(200);
  });

  it('não abandona o herói: alvo longe demais da coleira é ignorado', () => {
    expect(
      pickDragonTarget([{ x: 2000, y: 0, hp: 10, behavior: 'swoop' }], dragon, hero)
    ).toBeNull();
  });

  it('caçando paira alto sobre o alvo', () => {
    const pos = autonomousHuntPosition({ x: 300, y: 300 }, 1);
    expect(pos.altitude).toBe(AUTONOMOUS_ALTITUDE);
    expect(Math.hypot(pos.x - 300, pos.y - 300)).toBeCloseTo(270, 0);
  });

  it('sem alvo patrulha à frente e acima, longe do herói, sem girar colado', () => {
    for (const t of [0, 3, 7, 12, 20]) {
      const pos = autonomousPatrolPosition({ x: 0, y: 0, facingAngle: 0 }, t);
      expect(pos.x).toBeGreaterThan(60); // sempre à frente (facing +x)
      expect(Math.hypot(pos.x, pos.y)).toBeGreaterThan(210);
      expect(pos.altitude).toBe(AUTONOMOUS_ALTITUDE);
    }
    // Lento: em 1s anda pouco na elipse (antes volta em ~5s colado).
    const a = autonomousPatrolPosition({ x: 0, y: 0, facingAngle: 0 }, 0);
    const b = autonomousPatrolPosition({ x: 0, y: 0, facingAngle: 0 }, 1);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(80);
  });

  it('Montar: desce e retorna até chegar ao herói', () => {
    let d = { x: 600, y: 400, altitude: AUTONOMOUS_ALTITUDE };
    let arrived = false;
    for (let i = 0; i < 600 && !arrived; i++) {
      const step = recallStep(d, hero, 1 / 60);
      d = step;
      arrived = step.arrived;
    }
    expect(arrived).toBe(true);
    expect(d.x).toBe(0); expect(d.y).toBe(0); expect(d.altitude).toBe(0);
  });

  it('divisão de verdade: cada um mata os seus, montado pode os dois', () => {
    const doDragao = { x: 0, y: 0, hp: 10, behavior: 'swoop' };
    const doHeroi = { x: 0, y: 0, hp: 10, behavior: 'chase' };
    expect(canDamageEnemy('hero', doDragao)).toBe(false);
    expect(canDamageEnemy('dragon', doDragao)).toBe(true);
    expect(canDamageEnemy('dragon', doHeroi)).toBe(false);
    expect(canDamageEnemy('hero', doHeroi)).toBe(true);
    expect(canDamageEnemy('mounted', doDragao)).toBe(true);
    expect(canDamageEnemy('mounted', doHeroi)).toBe(true);
    expect(canDamageEnemy('other', doDragao)).toBe(false);
  });

  it('bank inclina na virada com teto e zera no reto', () => {
    expect(autonomousBankAngle(0, 0, 1 / 60)).toBe(0);
    expect(autonomousBankAngle(0, 0.1, 1 / 60)).toBeGreaterThan(0);
    expect(autonomousBankAngle(0, -0.1, 1 / 60)).toBeLessThan(0);
    expect(Math.abs(autonomousBankAngle(0, 3, 1 / 60))).toBeLessThanOrEqual(0.55);
    expect(autonomousBankAngle(0, 1, 0)).toBe(0);
  });

  it('indicador de borda só fora da tela, preso na margem', () => {
    expect(offscreenIndicator(200, 200, 400, 400)).toBeNull();
    const ind = offscreenIndicator(900, 200, 400, 400, 40);
    expect(ind).not.toBeNull();
    expect(ind!.x).toBeCloseTo(360, 0);
    expect(ind!.y).toBeCloseTo(200, 0);
    expect(ind!.angle).toBeCloseTo(0, 5);
  });
});
