import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DRAGON_FX,
  dragonFxParticleCount,
} from '../game/three/dragonElementalFx';

describe('DARKORIA — efeitos elementais por raça de dragão (V5)', () => {
  it('cobre os 5 dragões com movimento próprio de cada raça', () => {
    expect(Object.keys(DRAGON_FX).sort()).toEqual([
      'aetherion',
      'glacius',
      'ignar',
      'noxar',
      'sylvara',
    ]);
    expect(DRAGON_FX.ignar.motion).toBe('rise'); // brasas subindo
    expect(DRAGON_FX.glacius.motion).toBe('fall'); // flocos caindo
    expect(DRAGON_FX.noxar.motion).toBe('swirl'); // sombra em redemoinho
    expect(DRAGON_FX.sylvara.motion).toBe('drift'); // pólen derivando
    expect(DRAGON_FX.aetherion.motion).toBe('orbit'); // luz em órbita
  });

  it('respeita o preset gráfico: eco desliga, balanced 60, high 140', () => {
    expect(dragonFxParticleCount('mobile_eco')).toBe(0);
    expect(dragonFxParticleCount('balanced')).toBe(60);
    expect(dragonFxParticleCount('high')).toBe(140);
    expect(dragonFxParticleCount('auto')).toBe(60);
  });

  it('está ligado no palco dos ovos e na batalha, sem trocar o palco', () => {
    const root = path.resolve(__dirname, '..', '..');
    const stage = fs.readFileSync(
      path.join(root, 'src/components/DragonStage3D.tsx'),
      'utf8'
    );
    const battle = fs.readFileSync(
      path.join(root, 'src/game/three/DarkoriaScene3D.ts'),
      'utf8'
    );
    expect(stage).toContain('new DragonElementalFx(');
    expect(stage).toContain('elementalFx?.burst(');
    expect(stage).toContain('elementalFx?.update(dt)');
    expect(battle).toContain('new DragonElementalFx(');
    expect(battle).toContain('companionFx?.burst(1.6)');
    expect(battle).toContain('companionFx?.update(simDt)');
  });
});
