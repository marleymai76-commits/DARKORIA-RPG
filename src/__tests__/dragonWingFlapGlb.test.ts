import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dragonGlbWingFlap } from '../game/three/glbDragonLoader';

describe('batida de asa do dragão GLB', () => {
  it('visível em todo estado, mais ampla no Aetherion', () => {
    for (const state of ['idle', 'walk', 'fly', 'glide', 'sanctuary'] as const) {
      const normal = dragonGlbWingFlap('ignar', state);
      const premium = dragonGlbWingFlap('aetherion', state);
      expect(normal.amplitude).toBeGreaterThanOrEqual(0.2);
      expect(normal.speed).toBeGreaterThan(1.5);
      expect(premium.amplitude).toBeGreaterThan(normal.amplitude);
    }
    // Parado no chão não pode ser o giro invisível do clip (~13° em 3,8s).
    expect(dragonGlbWingFlap('aetherion', 'idle').amplitude).toBeGreaterThan(0.5);
  });

  it('loader aplica a batida nos ossos da asa depois do mixer', () => {
    const src = readFileSync('src/game/three/glbDragonLoader.ts', 'utf8');
    expect(src).toContain('wingL1.rotateZ(main)');
    expect(src).toContain('wingR1.rotateZ(-main)');
    expect(src.indexOf('mixer.update(safeDt)')).toBeLessThan(
      src.indexOf('wingL1.rotateZ(main)')
    );
  });

  it('montado esconde botões do herói e dragão ataca', () => {
    const screen = readFileSync('src/components/GameplayScreen.tsx', 'utf8');
    expect(screen).toContain('{!hud.dragonMount?.mounted && (');
    expect(screen).toContain('onTriggerMountAttack={handleTriggerMountAttack}');
    const engine = readFileSync('src/game/engine.ts', 'utf8');
    expect(engine).toContain('triggerMountedBasicAttack');
    expect(engine).toContain('input.mountAttack');
  });
});
