import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HERO_MAP } from '../data/heroes';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile } from '../services/storage';
import { DragonId, GameSettings, NetworkInputCommand } from '../types/game';

const ALL_DRAGON_IDS: DragonId[] = ['ignar', 'glacius', 'sylvara', 'noxar', 'aetherion'];

function settings(): GameSettings {
  return { ...createDefaultProfile().settings, sfxEnabled: false, bgmEnabled: false };
}

function input(overrides?: Partial<NetworkInputCommand>): NetworkInputCommand {
  return { tick: 1, playerId: 'breath_test', moveX: 0, moveY: 0, castSpecial: false, ...overrides };
}

function dummy(engine: DarkoriaEngine, dx: number, dy: number, id = 901) {
  return {
    id,
    kind: 'monster' as const,
    name: 'Dummy',
    x: engine.player.x + dx,
    y: engine.player.y + dy,
    vx: 0,
    vy: 0,
    radius: 18,
    hp: 100000,
    maxHp: 100000,
    damage: 0,
    speed: 0,
    xpValue: 10,
    facingAngle: 0,
    walkPhase: 0,
    hitFlashTimer: 0,
    primaryColor: '#fff',
    accentColor: '#fff',
    behavior: 'chase' as const,
    actionTimer: 0,
    secondaryTimer: 0,
    chargeVx: 0,
    chargeVy: 0,
    chargeTimer: 0,
    bossAttackIndex: 0,
    slowTimer: 0,
    poisonTimer: 0,
    poisonDps: 0,
    poisonTickAccum: 0,
    burnTimer: 0,
    burnDps: 0,
    burnTickAccum: 0,
    noxMarked: false,
  };
}

function makeEngine(dragonId: DragonId, level = 30): DarkoriaEngine {
  const engine = new DarkoriaEngine({
    heroId: 'kael',
    mapId: 'cursed_forest',
    effectiveStats: { ...HERO_MAP.kael.baseStats },
    settings: settings(),
    activeDragon: { dragonId, level },
  });
  engine.obstacles = [];
  return engine;
}

function mountAndSettle(engine: DarkoriaEngine): void {
  engine.step(0.016, input({ toggleMount: true }));
  for (let i = 0; i < 16; i++) {
    if (engine.pendingLevelUpChoices?.length) {
      engine.selectEvolution(engine.pendingLevelUpChoices[0].id);
    }
    engine.step(0.02, input({ tick: i + 2 }));
  }
  if (engine.pendingLevelUpChoices?.length) {
    engine.selectEvolution(engine.pendingLevelUpChoices[0].id);
  }
}

describe('Sopro do dragão — montado, voando e acompanhando', () => {
  it('montado no chão: ATQ cospe leque pela boca, cone causa dano e aplica efeito da raça', () => {
    for (const dragonId of ALL_DRAGON_IDS) {
      const engine = makeEngine(dragonId);
      const foe = dummy(engine, 170, 0);
      engine.enemies = [foe];
      mountAndSettle(engine);
      expect(engine.isPlayerMounted()).toBe(true);

      // Isola o alvo: sem monstros gerados roubando a mira do sopro.
      foe.x = engine.player.x + 170;
      foe.y = engine.player.y;
      engine.enemies = [foe];
      engine.companion!.attackTimer = 99;
      const hpBefore = foe.hp;
      engine.step(0.016, input({ mountAttack: true }));

      // Leque de projéteis do sopro saindo da boca
      expect(engine.projectiles.length).toBeGreaterThanOrEqual(7);
      // Cone de dano atingiu o inimigo à frente
      expect(foe.hp).toBeLessThan(hpBefore);
      // Animação de sopro ativa (fogo visual no modelo)
      expect(engine.companion!.skillAnimTimer).toBeGreaterThan(0);
      // Efeito da raça
      if (dragonId === 'ignar') expect(foe.burnTimer).toBeGreaterThan(0);
      if (dragonId === 'glacius') expect(foe.slowTimer).toBeGreaterThan(0);
      if (dragonId === 'sylvara') expect(foe.poisonTimer).toBeGreaterThan(0);
      if (dragonId === 'noxar') expect(foe.noxMarked).toBe(true);
    }
  });

  it('montado voando: ATQ vira para o inimigo e cospe nele, segurando repete', () => {
    const engine = makeEngine('ignar', 34);
    mountAndSettle(engine);
    engine.step(0.016, input({ mountTakeoff: true }));
    for (let i = 0; i < 35; i++) {
      engine.step(0.02, input({ tick: i + 2, moveX: 1, altitudeDelta: 1 }));
    }
    expect(engine.isPlayerAirborneMounted()).toBe(true);

    // Inimigo atrás do voo: a mira assistida vira o dragão para ele.
    const foe = dummy(engine, -190, 40);
    engine.enemies = [foe];
    const hpBefore = foe.hp;
    engine.step(0.016, input({ mountAttack: true }));
    expect(engine.projectiles.length).toBeGreaterThanOrEqual(7);
    expect(foe.hp).toBeLessThan(hpBefore);

    // Segurando o ATQ, o sopro repete após o cooldown.
    const hpAfterFirst = foe.hp;
    for (let i = 0; i < 40; i++) {
      engine.step(0.02, input({ tick: i + 40, mountAttack: true }));
    }
    expect(foe.hp).toBeLessThan(hpAfterFirst);
  });

  it('acompanhando: ataque automático é sopro em leque no monstro só do dragão', () => {
    for (const dragonId of ALL_DRAGON_IDS) {
      const engine = makeEngine(dragonId, 18);
      const foe = dummy(engine, 200, 0);
      // Divisão 2026-12-31: desmontado o dragão só ataca os monstros dele.
      (foe as { behavior: string }).behavior = 'swoop';
      engine.enemies = [foe];
      engine.companion!.attackTimer = 0;
      // Mexendo para não pausar o combate automático por inatividade.
      engine.step(0.016, input({ moveX: 0.4 }));

      expect(engine.projectiles.length).toBeGreaterThanOrEqual(7);
      expect(engine.companion!.skillAnimTimer).toBeGreaterThan(0);
      if (dragonId === 'ignar') expect(foe.burnTimer).toBeGreaterThan(0);
      if (dragonId === 'glacius') expect(foe.slowTimer).toBeGreaterThan(0);
      if (dragonId === 'sylvara') expect(foe.poisonTimer).toBeGreaterThan(0);
      if (dragonId === 'noxar') expect(foe.noxMarked).toBe(true);
    }
  });

  it('botão MONTAR visível com dragão adulto, acima dos outros botões', () => {
    const engine = makeEngine('ignar', 30);
    const hud = engine.getHudSnapshot();
    expect(hud.dragonMount).not.toBeNull();
    expect(hud.dragonMount!.unlocked).toBe(true);
    expect(hud.dragonMount!.mounted).toBe(false);

    const panels = readFileSync('src/components/GameplayHudPanels.tsx', 'utf8');
    expect(panels).toContain('data-testid="mount-button"');
    expect(panels).toContain('z-[95]');
    const screen = readFileSync('src/components/GameplayScreen.tsx', 'utf8');
    expect(screen).toContain('{hud.dragonMount && (');
  });
});
