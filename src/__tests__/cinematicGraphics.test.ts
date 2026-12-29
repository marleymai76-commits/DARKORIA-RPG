import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeMotionBlurAmount,
  resolveCinematicProfile,
} from '../game/three/cinematicGraphics3d';
import type { MapId } from '../types/game';

const ALL_MAPS: MapId[] = [
  'cursed_forest',
  'abyssal_cavern',
  'eldoria_ruins',
  'deep_dungeon',
  'lost_volcano',
  'frozen_valley',
  'shadow_forest',
  'ancestral_forest',
  'celestial_temple',
];

describe('pacote gráfico cinematográfico', () => {
  it('modo eco (Galaxy A25) desliga o pesado e mantém só partícula mínima', () => {
    for (const mapId of ALL_MAPS) {
      const eco = resolveCinematicProfile('mobile_eco', mapId);
      expect(eco.eco).toBe(true);
      expect(eco.skyDome).toBe(false);
      expect(eco.environmentIbl).toBe(false);
      expect(eco.volumetricBeams).toBe(false);
      expect(eco.beamCount).toBe(0);
      expect(eco.finalGradePass).toBe(false);
      expect(eco.motionBlurMax).toBe(0);
      expect(eco.bloomStrength).toBe(0);
      expect(eco.particleCount).toBeLessThanOrEqual(90);
      const high = resolveCinematicProfile('high', mapId);
      expect(eco.groundWetness).toBeLessThan(high.groundWetness);
    }
  });

  it('partícula combina com a região: chuva, brasas, poeira, neve e pólen', () => {
    expect(resolveCinematicProfile('balanced', 'cursed_forest').particleKind).toBe('rain');
    expect(resolveCinematicProfile('balanced', 'shadow_forest').particleKind).toBe('rain');
    expect(resolveCinematicProfile('balanced', 'lost_volcano').particleKind).toBe('embers');
    expect(resolveCinematicProfile('balanced', 'deep_dungeon').particleKind).toBe('embers');
    expect(resolveCinematicProfile('balanced', 'eldoria_ruins').particleKind).toBe('dust');
    expect(resolveCinematicProfile('balanced', 'abyssal_cavern').particleKind).toBe('dust');
    expect(resolveCinematicProfile('balanced', 'frozen_valley').particleKind).toBe('snow');
    expect(resolveCinematicProfile('balanced', 'ancestral_forest').particleKind).toBe('pollen');
    expect(resolveCinematicProfile('balanced', 'celestial_temple').particleKind).toBe('pollen');
  });

  it('chão molhado onde chove e seco no vulcão', () => {
    expect(resolveCinematicProfile('high', 'cursed_forest').groundWetness).toBeGreaterThan(0.8);
    expect(resolveCinematicProfile('high', 'lost_volcano').groundWetness).toBeLessThan(0.2);
  });

  it('qualidade alta liga céu, feixes, bloom, grading e motion blur', () => {
    const high = resolveCinematicProfile('high', 'cursed_forest');
    expect(high.skyDome).toBe(true);
    expect(high.environmentIbl).toBe(true);
    expect(high.volumetricBeams).toBe(true);
    expect(high.beamCount).toBeGreaterThan(0);
    expect(high.bloomStrength).toBeGreaterThan(0);
    expect(high.bloomThreshold).toBeGreaterThan(0.8);
    expect(high.finalGradePass).toBe(true);
    expect(high.motionBlurMax).toBeGreaterThan(0);
    expect(high.motionBlurMax).toBeLessThanOrEqual(0.004);
    expect(high.bloomStrength).toBeLessThanOrEqual(0.2);
    expect(high.bloomRadius).toBeLessThanOrEqual(0.3);
    const balanced = resolveCinematicProfile('balanced', 'cursed_forest');
    expect(balanced.particleCount).toBeLessThan(high.particleCount);
    expect(balanced.beamCount).toBeLessThan(high.beamCount);
  });

  it('motion blur é zero parado, sobe correndo/voando e respeita o teto', () => {
    const high = resolveCinematicProfile('high', 'cursed_forest');
    expect(computeMotionBlurAmount(0, false, false, high)).toBe(0);
    expect(computeMotionBlurAmount(120, false, false, high)).toBe(0);
    expect(computeMotionBlurAmount(260, false, false, high)).toBe(0);
    const running = computeMotionBlurAmount(520, false, false, high);
    expect(running).toBeGreaterThan(0);
    expect(running).toBeLessThanOrEqual(high.motionBlurMax);
    // Voando parado/hover e montado no chão: nítido, zero borrão.
    expect(computeMotionBlurAmount(0, true, false, high)).toBe(0);
    expect(computeMotionBlurAmount(60, true, true, high)).toBe(0);
    const flying = computeMotionBlurAmount(420, true, false, high);
    const boosting = computeMotionBlurAmount(420, true, true, high);
    expect(flying).toBeGreaterThan(0);
    expect(boosting).toBeGreaterThan(flying);
    expect(boosting).toBeLessThanOrEqual(high.motionBlurMax);
    expect(computeMotionBlurAmount(Number.NaN, false, false, high)).toBe(0);
    const eco = resolveCinematicProfile('mobile_eco', 'cursed_forest');
    expect(computeMotionBlurAmount(999, true, true, eco)).toBe(0);
  });

  it('chão tem normal map de verdade e poça molhada com roughness baixa', () => {
    const materials = readFileSync(
      resolve(process.cwd(), 'src/game/three/materials.ts'),
      'utf8'
    );
    const environment = readFileSync(
      resolve(process.cwd(), 'src/game/three/environment3d.ts'),
      'utf8'
    );
    expect(materials).toContain('groundNormal');
    expect(materials).toContain('createNormalMapFromHeightCanvas');
    expect(materials).toContain('dkPuddle');
    expect(materials).toContain('roughnessFactor = mix(roughnessFactor, 0.06, dkPuddle)');
    expect(environment).toContain('normalMap: textures.groundNormal');
  });

  it('cena usa céu noturno, ambiente HDRI procedural e passe final', () => {
    const scene = readFileSync(
      resolve(process.cwd(), 'src/game/three/DarkoriaScene3D.ts'),
      'utf8'
    );
    expect(scene).toContain('buildNightSkyDome');
    expect(scene).toContain('buildNightEnvironmentScene');
    expect(scene).toContain('buildVolumetricBeams');
    expect(scene).toContain('buildAmbientParticles');
    expect(scene).toContain('buildCinematicFinalPass');
    expect(scene).not.toContain('RoomEnvironment');
  });
});
