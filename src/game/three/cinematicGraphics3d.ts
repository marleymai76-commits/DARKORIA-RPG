import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { MapId } from '../../types/game';
import type { BiomePalette3D, ResolvedScenePalette3D } from './materials';

/**
 * Pacote gráfico cinematográfico do DARKORIA (dark fantasy noturno).
 *
 * Técnicas adaptadas (não copiadas) de referências de renderização em tempo
 * real, reescritas para a cena isométrica do jogo e para o Galaxy A25:
 *  1. ruído procedural no chão      -> shader anti-tiling já existente
 *     (materials.applyAntiTilingGroundShader), agora com poças molhadas;
 *  2. normal map / relevo           -> groundNormal gerado do heightmap
 *     procedural (materials.createProceduralTexturePack);
 *  3. roughness                     -> mapa + shader: molhado brilha,
 *     fosco (musgo/terra) não;
 *  4. céu HDRI / ambiente noturno   -> cúpula de céu procedural (gradiente,
 *     lua, estrelas) + ambiente IBL tingido pelo bioma (PMREM);
 *  5. bloom nos brilhos             -> UnrealBloomPass já existente, com
 *     limiar/força calibrados por este perfil;
 *  6. reflexo no chão molhado       -> poças com roughness baixa + reflexo
 *     especular do céu/lua no shader do chão e brilho especular do IBL;
 *  7. partículas por região         -> chuva / brasas / poeira / neve / pólen
 *     conforme o mapa, num único THREE.Points reciclado ao redor do herói;
 *  8. luz volumétrica (feixes)      -> cones aditivos translúcidos inclinados
 *     (lua/clarões do bioma), sem custo de raymarching;
 *  9. motion blur leve              -> borrão direcional no passe final,
 *     proporcional à velocidade/voo, teto baixo para não enjoar;
 * 10. color grading cinematográfico-> passe final: sombras azuladas, altas
 *     luzes quentes, contraste suave, vinheta discreta.
 *
 * Modo eco (mobile_eco / Galaxy A25): nada de composer, céu vira cor sólida,
 * sem feixes, partículas reduzidas ao mínimo e sem reflexo extra — o jogo
 * continua leve e nenhum progresso/economia é tocado (só visual).
 */

export type CinematicQuality = 'high' | 'balanced' | 'mobile_eco';
export type AmbientParticleKind = 'rain' | 'embers' | 'dust' | 'snow' | 'pollen';

export interface CinematicProfile {
  quality: CinematicQuality;
  eco: boolean;
  /** Céu procedural (cúpula) ligado; no eco fica a cor sólida de fundo. */
  skyDome: boolean;
  /** Ambiente IBL (reflexos PBR) ligado; no eco sai para poupar a GPU. */
  environmentIbl: boolean;
  /** Feixes volumétricos falsos (cones aditivos). */
  volumetricBeams: boolean;
  beamCount: number;
  particleKind: AmbientParticleKind;
  particleCount: number;
  /** 0..1 — quanto o chão parece molhado (poças/reflexo). */
  groundWetness: number;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  /** Passe final de cor + motion blur (só com composer; eco não monta). */
  finalGradePass: boolean;
  /** Teto do motion blur (fração da tela); 0 desliga. */
  motionBlurMax: number;
  gradeStrength: number;
  vignetteStrength: number;
}

const PARTICLE_KIND_BY_MAP: Record<MapId, AmbientParticleKind> = {
  cursed_forest: 'rain',
  shadow_forest: 'rain',
  abyssal_cavern: 'dust',
  eldoria_ruins: 'dust',
  deep_dungeon: 'embers',
  lost_volcano: 'embers',
  frozen_valley: 'snow',
  ancestral_forest: 'pollen',
  celestial_temple: 'pollen',
};

/** Regiões onde o chão molhado faz sentido (chuva/neve derretendo/caverna). */
const WETNESS_BY_MAP: Record<MapId, number> = {
  cursed_forest: 0.9,
  shadow_forest: 0.85,
  abyssal_cavern: 0.8,
  eldoria_ruins: 0.45,
  deep_dungeon: 0.3,
  lost_volcano: 0.08,
  frozen_valley: 0.55,
  ancestral_forest: 0.4,
  celestial_temple: 0.35,
};

export function resolveCinematicProfile(
  quality: CinematicQuality,
  mapId: MapId
): CinematicProfile {
  const particleKind = PARTICLE_KIND_BY_MAP[mapId] ?? 'dust';
  const wetness = WETNESS_BY_MAP[mapId] ?? 0.4;
  if (quality === 'mobile_eco') {
    return {
      quality,
      eco: true,
      skyDome: false,
      environmentIbl: false,
      volumetricBeams: false,
      beamCount: 0,
      particleKind,
      particleCount: 90,
      groundWetness: wetness * 0.35,
      bloomStrength: 0,
      bloomRadius: 0,
      bloomThreshold: 1,
      finalGradePass: false,
      motionBlurMax: 0,
      gradeStrength: 0,
      vignetteStrength: 0,
    };
  }
  const high = quality === 'high';
  return {
    quality,
    eco: false,
    skyDome: true,
    environmentIbl: true,
    volumetricBeams: true,
    beamCount: high ? 5 : 3,
    particleKind,
    particleCount: high ? 900 : 520,
    groundWetness: wetness,
    bloomStrength: high ? 0.18 : 0.15,
    bloomRadius: 0.25,
    bloomThreshold: 0.92,
    finalGradePass: true,
    motionBlurMax: high ? 0.0035 : 0.0025,
    gradeStrength: 1,
    vignetteStrength: 0.32,
  };
}

/**
 * Intensidade do motion blur a partir da velocidade do herói (unidades do
 * motor/s) e do voo montado. Parado ou andando devagar = 0; correndo/voando
 * sobe suave até o teto do perfil. Nunca passa do teto (leve, sem enjoo).
 */
export function computeMotionBlurAmount(
  speedUnitsPerSec: number,
  flying: boolean,
  boosting: boolean,
  profile: CinematicProfile
): number {
  if (profile.motionBlurMax <= 0) return 0;
  const speed = Number.isFinite(speedUnitsPerSec) ? Math.abs(speedUnitsPerSec) : 0;
  // Nitidez primeiro (foto do dono em 2026-12-28): parado, andando,
  // lutando ou montado no chão = zero borrão. Só movimento bem rápido
  // (corrida forte / voo veloz) ganha um toque leve e rápido.
  const runFactor = THREE.MathUtils.clamp((speed - 260) / 320, 0, 1);
  const flightSpeedFactor = THREE.MathUtils.clamp((speed - 90) / 260, 0, 1);
  const flightFactor = flying ? (boosting ? 1 : 0.55) * flightSpeedFactor : 0;
  const factor = Math.max(runFactor, flightFactor);
  return profile.motionBlurMax * factor * factor;
}

type PaletteLike = BiomePalette3D | ResolvedScenePalette3D;

function paletteAccent(palette: PaletteLike): THREE.Color {
  return new THREE.Color(palette.accentNum);
}

/**
 * Cena mínima para o PMREM: céu noturno tingido pelo bioma com uma "lua"
 * brilhante e um clarão quente no horizonte. É o nosso HDRI procedural —
 * alimenta scene.environment (reflexos em armadura, armas e chão molhado).
 */
export function buildNightEnvironmentScene(palette: PaletteLike): THREE.Scene {
  const scene = new THREE.Scene();
  const skyTop = new THREE.Color(palette.fogColor).lerp(new THREE.Color(0x1b2447), 0.55);
  const horizon = new THREE.Color(palette.skyTint).multiplyScalar(0.55);
  const ground = new THREE.Color(palette.groundTint).multiplyScalar(0.7);

  const domeGeo = new THREE.SphereGeometry(50, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: skyTop },
      uHorizon: { value: horizon },
      uGround: { value: ground },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      void main() {
        float h = clamp(vDir.y, -1.0, 1.0);
        vec3 col = h >= 0.0
          ? mix(uHorizon, uTop, pow(h, 0.55))
          : mix(uHorizon, uGround, pow(-h, 0.7));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(domeGeo, domeMat));

  // Lua: disco HDR para o reflexo especular "esticar" no chão molhado.
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.75, 3.1) })
  );
  moon.position.set(-18, 26, -30);
  scene.add(moon);

  // Clarão do bioma no horizonte (fogueira distante / portal / lava).
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(5, 16, 12),
    new THREE.MeshBasicMaterial({
      color: paletteAccent(palette).multiplyScalar(1.5),
    })
  );
  glow.position.set(26, 4, -34);
  scene.add(glow);

  return scene;
}

export interface CinematicSkyHandle {
  group: THREE.Group;
  update: (elapsedSec: number, focusX: number, focusZ: number) => void;
  dispose: () => void;
}

/**
 * Cúpula de céu noturno visível nas bordas do mapa: gradiente do bioma,
 * estrelas cintilando e lua com halo. Segue o herói (sem parallax falso).
 */
export function buildNightSkyDome(palette: PaletteLike): CinematicSkyHandle {
  const group = new THREE.Group();
  group.name = 'darkoria-night-sky';
  const top = new THREE.Color(palette.fogColor).lerp(new THREE.Color(0x141c3d), 0.6);
  const horizon = new THREE.Color(palette.skyTint).multiplyScalar(0.5);
  const accent = paletteAccent(palette);

  const uniforms = {
    uTop: { value: top },
    uHorizon: { value: horizon },
    uAccent: { value: accent },
    uTime: { value: 0 },
  };
  const domeGeo = new THREE.SphereGeometry(118, 32, 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uAccent;
      uniform float uTime;
      float dkHash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
      }
      void main() {
        float h = clamp(vDir.y, -0.12, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(max(h, 0.0), 0.5));
        // Aurora/clarão sutil do bioma perto do horizonte
        float band = smoothstep(0.02, 0.22, h) * (1.0 - smoothstep(0.22, 0.55, h));
        col += uAccent * band * 0.10 * (0.75 + 0.25 * sin(uTime * 0.35 + vDir.x * 4.0));
        // Estrelas: células na direção, só acima do horizonte
        vec3 cell = floor(vDir * 90.0);
        float star = step(0.9975, dkHash(cell));
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + dkHash(cell + 7.0) * 40.0);
        col += vec3(0.85, 0.9, 1.0) * star * twinkle * smoothstep(0.08, 0.35, h) * 0.8;
        // Lua com halo (mesma direção da luz do ambiente)
        vec3 moonDir = normalize(vec3(-0.42, 0.62, -0.66));
        float md = dot(normalize(vDir), moonDir);
        float disc = smoothstep(0.9993, 0.9997, md);
        float halo = pow(max(md, 0.0), 90.0) * 0.35 + pow(max(md, 0.0), 8.0) * 0.06;
        col += vec3(0.92, 0.96, 1.05) * disc * 1.6 + vec3(0.55, 0.65, 0.9) * halo;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  return {
    group,
    update: (elapsedSec, focusX, focusZ) => {
      uniforms.uTime.value = Number.isFinite(elapsedSec) ? elapsedSec : 0;
      group.position.set(focusX, 0, focusZ);
    },
    dispose: () => {
      domeGeo.dispose();
      domeMat.dispose();
    },
  };
}

export interface AmbientParticlesHandle {
  points: THREE.Points;
  setActiveCount: (count: number) => void;
  update: (elapsedSec: number, dt: number, focusX: number, focusZ: number) => void;
  dispose: () => void;
}

const PARTICLE_STYLE: Record<
  AmbientParticleKind,
  { color: number; size: number; opacity: number; fall: number; sway: number; additive: boolean }
> = {
  rain: { color: 0x9db8e8, size: 0.09, opacity: 0.5, fall: -7.5, sway: 0.6, additive: false },
  embers: { color: 0xff9a3c, size: 0.11, opacity: 0.85, fall: 0.85, sway: 1.1, additive: true },
  dust: { color: 0xcbbfa5, size: 0.08, opacity: 0.4, fall: -0.22, sway: 0.8, additive: false },
  snow: { color: 0xe8f2ff, size: 0.12, opacity: 0.8, fall: -0.9, sway: 1.2, additive: false },
  pollen: { color: 0xa7e8b0, size: 0.1, opacity: 0.65, fall: -0.3, sway: 1.4, additive: true },
};

/**
 * Partículas ambientes da região num único BufferGeometry reciclado numa
 * caixa ao redor do herói (wrap), sem alocar nada por quadro.
 */
export function buildAmbientParticles(
  profile: CinematicProfile,
  palette: PaletteLike,
  capacity = profile.particleCount
): AmbientParticlesHandle {
  const style = PARTICLE_STYLE[profile.particleKind];
  const count = Math.max(0, Math.floor(capacity));
  let activeCount = Math.min(count, Math.max(0, Math.floor(profile.particleCount)));
  const box = 34; // metros ao redor do herói
  const height = 13;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  let s = 1234567;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * box;
    positions[i * 3 + 1] = rand() * height;
    positions[i * 3 + 2] = (rand() - 0.5) * box;
    seeds[i] = rand() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const color = new THREE.Color(style.color);
  if (profile.particleKind === 'pollen' || profile.particleKind === 'dust') {
    color.lerp(paletteAccent(palette), 0.35);
  }
  const mat = new THREE.PointsMaterial({
    color,
    size: style.size,
    transparent: true,
    opacity: style.opacity,
    depthWrite: false,
    blending: style.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.name = `darkoria-ambient-${profile.particleKind}`;
  points.frustumCulled = false;
  points.renderOrder = 6;
  geo.setDrawRange(0, activeCount);

  return {
    setActiveCount: (next: number) => {
      activeCount = Math.min(count, Math.max(0, Math.floor(Number.isFinite(next) ? next : 0)));
      geo.setDrawRange(0, activeCount);
    },
    points,
    update: (elapsedSec, dt, focusX, focusZ) => {
      const step = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
      const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;
      if (step > 0) {
        for (let i = 0; i < activeCount; i++) {
          const ix = i * 3;
          positions[ix + 1] += style.fall * step;
          positions[ix] += Math.sin(t * 0.9 + seeds[i]) * style.sway * step;
          positions[ix + 2] += Math.cos(t * 0.7 + seeds[i] * 1.3) * style.sway * 0.6 * step;
          if (positions[ix + 1] < 0.05) positions[ix + 1] += height;
          if (positions[ix + 1] > height) positions[ix + 1] -= height;
          if (positions[ix] > box / 2) positions[ix] -= box;
          if (positions[ix] < -box / 2) positions[ix] += box;
          if (positions[ix + 2] > box / 2) positions[ix + 2] -= box;
          if (positions[ix + 2] < -box / 2) positions[ix + 2] += box;
        }
        geo.attributes.position.needsUpdate = true;
      }
      points.position.set(focusX, 0, focusZ);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface VolumetricBeamsHandle {
  group: THREE.Group;
  update: (elapsedSec: number, focusX: number, focusZ: number) => void;
  dispose: () => void;
}

/**
 * Feixes de luz volumétrica falsos: cones aditivos bem translúcidos,
 * inclinados como luz da lua atravessando a copa/ruína, com fade nas bordas
 * (fresnel) e respiração lenta. Custo: poucos draws, nenhum raymarching.
 */
export function buildVolumetricBeams(
  profile: CinematicProfile,
  palette: PaletteLike
): VolumetricBeamsHandle {
  const group = new THREE.Group();
  group.name = 'darkoria-volumetric-beams';
  const beamColor = new THREE.Color(0xbdd2ff).lerp(paletteAccent(palette), 0.3);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.ShaderMaterial[] = [];
  const offsets: Array<[number, number, number]> = [
    [-9, -7, 0.32],
    [8, -11, 0.26],
    [-13, 4, 0.38],
    [12, 6, 0.3],
    [0, -16, 0.24],
  ];
  const count = Math.min(profile.beamCount, offsets.length);
  for (let i = 0; i < count; i++) {
    const geo = new THREE.ConeGeometry(2.6 + i * 0.35, 17, 20, 1, true);
    geos.push(geo);
    const uniforms = {
      uColor: { value: beamColor },
      uTime: { value: 0 },
      uPhase: { value: i * 1.7 },
      uStrength: { value: 0.16 },
    };
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewW;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewW = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewW;
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uPhase;
        uniform float uStrength;
        void main() {
          float vertical = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          float facing = abs(dot(normalize(vNormalW), normalize(vViewW)));
          float edge = pow(facing, 1.6);
          float breathe = 0.8 + 0.2 * sin(uTime * 0.45 + uPhase);
          float a = vertical * edge * uStrength * breathe;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    const [ox, oz, tilt] = offsets[i];
    mesh.position.set(ox, 8.2, oz);
    mesh.rotation.z = tilt;
    mesh.rotation.x = -tilt * 0.45;
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return {
    group,
    update: (elapsedSec, focusX, focusZ) => {
      const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;
      for (const mat of mats) mat.uniforms.uTime.value = t;
      group.position.set(focusX, 0, focusZ);
    },
    dispose: () => {
      for (const geo of geos) geo.dispose();
      for (const mat of mats) mat.dispose();
    },
  };
}

export interface CinematicFinalPassHandle {
  pass: ShaderPass;
  setMotion: (amount: number, dirX: number, dirY: number) => void;
  dispose: () => void;
}

/**
 * Passe final único (depois do bloom, antes do OutputPass):
 *  - motion blur direcional leve (amostras ao longo da direção do movimento);
 *  - color grading cinematográfico dark fantasy: sombras puxadas para o
 *    azul/roxo do bioma, altas luzes quentes, contraste em S suave e
 *    saturação contida — sem lavar o HUD (HUD é 2D, fora do composer).
 */
export function buildCinematicFinalPass(
  profile: CinematicProfile,
  palette: PaletteLike
): CinematicFinalPassHandle {
  const shadowTint = new THREE.Color(palette.fogColor)
    .lerp(new THREE.Color(0x2a3566), 0.55)
    .multiplyScalar(0.5);
  const shader = {
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      uMotionAmount: { value: 0 },
      uMotionDir: { value: new THREE.Vector2(1, 0) },
      uGradeStrength: { value: profile.gradeStrength },
      uVignette: { value: profile.vignetteStrength },
      uShadowTint: { value: shadowTint },
      uHighlightTint: { value: new THREE.Color(1.04, 0.99, 0.9) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float uMotionAmount;
      uniform vec2 uMotionDir;
      uniform float uGradeStrength;
      uniform float uVignette;
      uniform vec3 uShadowTint;
      uniform vec3 uHighlightTint;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        // Motion blur bem leve: centro dominante (a luta fica nítida),
        // amostras curtas só ao longo do movimento rápido.
        if (uMotionAmount > 0.0004) {
          vec2 stepUv = uMotionDir * uMotionAmount;
          vec3 acc = col * 4.0;
          acc += texture2D(tDiffuse, vUv + stepUv * 0.45).rgb;
          acc += texture2D(tDiffuse, vUv - stepUv * 0.45).rgb;
          acc += texture2D(tDiffuse, vUv + stepUv * 0.9).rgb;
          acc += texture2D(tDiffuse, vUv - stepUv * 0.9).rgb;
          col = acc / 8.0;
        }
        // Color grading cinematográfico (antes do tone mapping do OutputPass)
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 graded = col;
        // Sombras azuladas do bioma, altas luzes quentes
        graded += uShadowTint * (1.0 - smoothstep(0.0, 0.55, luma)) * 0.35;
        graded *= mix(vec3(1.0), uHighlightTint, smoothstep(0.45, 1.4, luma));
        // Contraste em S suave
        graded = mix(graded, graded * graded * (3.0 - 2.0 * clamp(graded, 0.0, 1.6)) * 1.12, 0.28);
        // Saturação contida (dark fantasy, sem neon)
        float gLuma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
        graded = mix(vec3(gLuma), graded, 1.07);
        col = mix(col, graded, uGradeStrength);
        // Vinheta discreta
        float dist = distance(vUv, vec2(0.5));
        col *= 1.0 - uVignette * smoothstep(0.42, 0.86, dist);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
  const pass = new ShaderPass(shader);
  return {
    pass,
    setMotion: (amount, dirX, dirY) => {
      const uniforms = pass.uniforms as typeof shader.uniforms;
      uniforms.uMotionAmount.value = Number.isFinite(amount)
        ? THREE.MathUtils.clamp(amount, 0, 0.006)
        : 0;
      const len = Math.hypot(dirX, dirY);
      if (len > 0.001 && Number.isFinite(len)) {
        uniforms.uMotionDir.value.set(dirX / len, dirY / len);
      }
    },
    dispose: () => {
      pass.dispose();
    },
  };
}
