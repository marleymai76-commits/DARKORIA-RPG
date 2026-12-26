/**
 * Efeitos elementais por raça de dragão — palco dos ovos (Santuário) e batalha.
 * Um único THREE.Points por dragão (1 draw call), sem textura externa:
 * sprite circular gerado em canvas. Presets: mobile_eco desliga (ou 12
 * partículas), balanced 60, high 140 + luz pontual elemental.
 *
 * Integração (após aprovação):
 *  - Palco: `const fx = new DragonElementalFx(species, preset)`;
 *    `stageGroup.add(fx.group)` ao lado do modelo; no loop `fx.update(dt)`;
 *    no rugido do ciclo sanctuary chamar `fx.burst()` (sopro curto).
 *  - Batalha: anexar `fx.group` ao nó do dragão; `fx.burst(1.6)` no breath.
 *  - Troca de preset/herói: `fx.dispose()` e recriar.
 */
import * as THREE from 'three';
import { dragonGlowParticleCount, isAetherion } from '../../data/aetherionPremium';

export type DragonSpecies = 'ignar' | 'glacius' | 'noxar' | 'sylvara' | 'aetherion';
export type FxPreset = 'mobile_eco' | 'balanced' | 'high' | 'auto';

interface FxConfig {
  colors: [number, number];
  motion: 'rise' | 'fall' | 'swirl' | 'drift' | 'orbit';
  size: number;
  speed: number;
  spread: number;   // raio ao redor do corpo
  height: number;   // altura da coluna de partículas
  light: number;    // cor da luz elemental (só high)
}

export const DRAGON_FX: Record<DragonSpecies, FxConfig> = {
  // brasas e fumaça subindo, brilho de magma
  ignar:     { colors: [0xff7a1a, 0xffc46b], motion: 'rise',  size: 0.055, speed: 0.55, spread: 1.15, height: 2.4, light: 0xff6a00 },
  // flocos e névoa fria caindo devagar
  glacius:   { colors: [0xbff1ff, 0xffffff], motion: 'fall',  size: 0.05,  speed: 0.28, spread: 1.25, height: 2.6, light: 0x7dd3fc },
  // fumaça roxa em redemoinho ao redor
  noxar:     { colors: [0xa855f7, 0xd8b4fe], motion: 'swirl', size: 0.085, speed: 0.5,  spread: 1.3,  height: 2.2, light: 0x9333ea },
  // folhas/pólen derivando e brilho verde
  sylvara:   { colors: [0xa3e635, 0xf9a8d4], motion: 'drift', size: 0.06,  speed: 0.35, spread: 1.35, height: 2.4, light: 0x65a30d },
  // partículas luminosas douradas em órbita ascendente
  aetherion: { colors: [0xffd34d, 0xfff3c4], motion: 'orbit', size: 0.05,  speed: 0.45, spread: 1.2,  height: 2.8, light: 0xf59e0b },
};

/** Partículas por preset (eco desliga; Aetherion brilha até no eco). */
export function dragonFxParticleCount(
  preset: FxPreset,
  species: DragonSpecies = 'ignar'
): number {
  return dragonGlowParticleCount(species, preset);
}

function spriteTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class DragonElementalFx {
  readonly group = new THREE.Group();
  private points: THREE.Points | null = null;
  private seeds: Float32Array = new Float32Array(0);
  private cfg: FxConfig;
  private burstT = 0;
  private time = Math.random() * 10;

  constructor(species: DragonSpecies, preset: FxPreset = 'auto') {
    this.cfg = DRAGON_FX[species];
    const count = dragonFxParticleCount(preset, species);
    if (count > 0) {
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      this.seeds = new Float32Array(count * 4);
      const cA = new THREE.Color(this.cfg.colors[0]);
      const cB = new THREE.Color(this.cfg.colors[1]);
      for (let i = 0; i < count; i++) {
        this.seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
        const c = cA.clone().lerp(cB, Math.random());
        col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: this.cfg.size, map: spriteTexture(), vertexColors: true,
        transparent: true, opacity: 0.85, depthWrite: false,
        blending: THREE.AdditiveBlending, sizeAttenuation: true,
      });
      this.points = new THREE.Points(geo, mat);
      this.points.frustumCulled = false;
      this.group.add(this.points);
      // Aetherion tem luz dourada própria no balanced/high; no eco o brilho
      // fica nas partículas/auréola, sem luz pontual extra em todo shader.
      if (preset === 'high' || (isAetherion(species) && preset !== 'mobile_eco')) {
        const light = new THREE.PointLight(
          this.cfg.light,
          isAetherion(species) ? 14 : 6,
          isAetherion(species) ? 9 : 6,
          1.8
        );
        light.position.set(0, 1.1, 0.6);
        this.group.add(light);
      }
      this.update(0);
    }
  }

  /** Sopro/rugido: acelera e expande as partículas por ~1s. */
  burst(strength = 1) { this.burstT = Math.max(this.burstT, strength); }

  update(dt: number) {
    if (!this.points) return;
    this.time += dt * (1 + this.burstT * 1.6);
    this.burstT = Math.max(0, this.burstT - dt * 0.9);
    const { motion, speed, spread, height } = this.cfg;
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const expand = 1 + this.burstT * 0.55;
    for (let i = 0; i < attr.count; i++) {
      const [s0, s1, s2, s3] = this.seeds.subarray(i * 4, i * 4 + 4);
      const cycle = (s1 + this.time * speed * (0.6 + s3 * 0.7) / height) % 1;
      const ang = s0 * Math.PI * 2 + (motion === 'swirl' || motion === 'orbit'
        ? this.time * (motion === 'swirl' ? 0.9 : 0.55) * (0.7 + s3 * 0.6) : 0);
      const rad = spread * (0.35 + s2 * 0.75) * expand;
      let x = Math.cos(ang) * rad;
      let z = Math.sin(ang) * rad * 0.8;
      let y = cycle * height;
      if (motion === 'fall') y = height - y;
      if (motion === 'drift') { x += Math.sin(this.time * 0.8 + s0 * 9) * 0.22; y = 0.3 + cycle * (height - 0.4); }
      if (motion === 'rise') x += Math.sin(this.time * 2.2 + s0 * 12) * 0.08 * cycle;
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
    const mat = this.points.material as THREE.PointsMaterial;
    mat.opacity = 0.75 + this.burstT * 0.25;
    mat.size = this.cfg.size * (1 + this.burstT * 0.7);
  }

  dispose() {
    this.points?.geometry.dispose();
    const mat = this.points?.material as THREE.PointsMaterial | undefined;
    mat?.map?.dispose();
    mat?.dispose();
    this.group.clear();
    this.points = null;
  }
}
