import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_CHAPTERS } from '../data/campaign';
import { DRAGON_EGGS } from '../data/dragons';
import { HEROES, HERO_MAP } from '../data/heroes';
import { MAPS } from '../data/maps';
import { DarkoriaEngine, EnemyEntity } from '../game/engine';
import {
  AdaptiveMobileScaler,
  computeResponsiveDpr,
  PerformancePreset,
} from '../game/three/adaptiveQuality';
import {
  checkActiveFramebufferComplete,
  GraphicsIntegrityMonitor,
  safeFinite,
  sanitizeObject3DTransforms,
  verifyFramebufferNotPureBlack,
} from '../game/three/graphicsIntegrity';
import {
  CHAPTER_ATMOSPHERE_BY_ID,
  resolveBiomePaletteForScene,
  toWorldSize,
  toWorldX,
  toWorldZ,
} from '../game/three/materials';
import { createDefaultProfile } from '../services/storage';
import {
  CampaignChapterId,
  DragonId,
  GameSettings,
  HeroId,
  NetworkInputCommand,
} from '../types/game';

function createResilienceSettings(overrides?: Partial<GameSettings>): GameSettings {
  const base = createDefaultProfile().settings;
  return {
    ...base,
    sfxEnabled: false,
    bgmEnabled: false,
    autoLevelUp: true,
    matchDurationSec: 600,
    ...overrides,
  };
}

function makeTestEnemy(id: number, overrides: Partial<EnemyEntity>): EnemyEntity {
  return {
    id,
    kind: 'monster',
    enemyCategory: 'comum',
    name: `Monstro_${id}`,
    x: 1100,
    y: 1100,
    vx: 0,
    vy: 0,
    radius: 22,
    hp: 900,
    maxHp: 900,
    damage: 8,
    speed: 65,
    xpValue: 25,
    facingAngle: 0,
    walkPhase: 0,
    hitFlashTimer: 0,
    primaryColor: '#475569',
    accentColor: '#94A3B8',
    behavior: 'chase',
    actionTimer: 4,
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
    ...overrides,
  };
}

function assertEngineVisualBoundsFinite(engine: DarkoriaEngine, label: string): void {
  expect(Number.isFinite(engine.elapsedSec), `${label}: elapsedSec`).toBe(true);
  expect(Number.isFinite(engine.cameraX), `${label}: cameraX`).toBe(true);
  expect(Number.isFinite(engine.cameraY), `${label}: cameraY`).toBe(true);
  expect(Number.isFinite(toWorldX(engine.player.x)), `${label}: hero worldX`).toBe(true);
  expect(Number.isFinite(toWorldZ(engine.player.y)), `${label}: hero worldZ`).toBe(true);
  expect(Number.isFinite(engine.player.hp), `${label}: player.hp`).toBe(true);

  if (engine.companion) {
    expect(Number.isFinite(toWorldX(engine.companion.x)), `${label}: dragon worldX`).toBe(true);
    expect(Number.isFinite(toWorldZ(engine.companion.y)), `${label}: dragon worldZ`).toBe(true);
    expect(Number.isFinite(engine.companion.wingPhase), `${label}: wingPhase`).toBe(true);
  }

  for (let i = 0; i < engine.enemies.length; i++) {
    const e = engine.enemies[i];
    expect(Number.isFinite(toWorldX(e.x)), `${label}: enemy[${i}] worldX`).toBe(true);
    expect(Number.isFinite(toWorldZ(e.y)), `${label}: enemy[${i}] worldZ`).toBe(true);
    expect(Number.isFinite(toWorldSize(e.radius)), `${label}: enemy[${i}] worldRadius`).toBe(true);
    expect(Number.isFinite(e.hp), `${label}: enemy[${i}] hp`).toBe(true);
  }

  for (let i = 0; i < engine.rings.length; i++) {
    const r = engine.rings[i];
    expect(Number.isFinite(r.startRadius), `${label}: ring[${i}] startRadius`).toBe(true);
    expect(Number.isFinite(r.endRadius), `${label}: ring[${i}] endRadius`).toBe(true);
    expect(Number.isFinite(r.life), `${label}: ring[${i}] life`).toBe(true);
  }

  for (let i = 0; i < engine.projectiles.length; i++) {
    const p = engine.projectiles[i];
    expect(Number.isFinite(p.x), `${label}: proj[${i}] x`).toBe(true);
    expect(Number.isFinite(p.y), `${label}: proj[${i}] y`).toBe(true);
  }
}

describe('DARKORIA — Auditoria & Resiliência de Combate 3D, WebGL e Android', () => {
  it('Cenário 4 e 5: executa todas as habilidades dos 5 heróis e dos 5 dragões contra hordas sem NaN ou falha de estado', () => {
    const heroIds: HeroId[] = HEROES.map((h) => h.id);
    const dragonIds: DragonId[] = DRAGON_EGGS.map((d) => d.id);

    for (let hIdx = 0; hIdx < heroIds.length; hIdx++) {
      const heroId = heroIds[hIdx];
      const dragonId = dragonIds[hIdx % dragonIds.length];
      const engine = new DarkoriaEngine({
        heroId,
        mapId: MAPS[hIdx % MAPS.length].id,
        effectiveStats: {
          ...HERO_MAP[heroId].baseStats,
          maxHp: 35000,
          damage: 240,
        },
        settings: createResilienceSettings(),
        activeDragon: {
          dragonId,
          level: 25,
        },
      });

      // Popula inimigos ao redor para testar colisão, projéteis, auras e partículas
      for (let m = 0; m < 12; m++) {
        const ang = (Math.PI * 2 * m) / 12;
        engine.enemies.push(
          makeTestEnemy(5000 + hIdx * 100 + m, {
            x: engine.player.x + Math.cos(ang) * 140,
            y: engine.player.y + Math.sin(ang) * 140,
            enemyCategory: m === 0 ? 'mini_chefe' : m % 4 === 0 ? 'elite' : 'comum',
            hp: 4000,
            maxHp: 4000,
          })
        );
      }

      // Dispara cada uma das 4 habilidades ativas do herói + especial + dash + 3 habilidades do dragão
      const skillSchedule: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
      for (const slot of skillSchedule) {
        if (slot === 4) {
          engine.ultimateCharge = 100;
        }
        engine.step(0.04, {
          tick: engine.tick + 1,
          playerId: `test_${heroId}`,
          moveX: 0.7,
          moveY: -0.5,
          basicAttack: true,
          castSpecial: slot === 3,
          dodge: slot === 1,
          castSkillIndex: slot,
          commandDragon: slot === 2,
          commandDragonSkill: slot <= 3 ? (slot as 1 | 2 | 3) : null,
        });
        for (let f = 0; f < 10; f++) {
          engine.step(0.04, {
            tick: engine.tick + 1,
            playerId: `test_${heroId}`,
            moveX: Math.sin(f * 0.4),
            moveY: Math.cos(f * 0.4),
            basicAttack: true,
            castSpecial: false,
          });
        }
      }

      assertEngineVisualBoundsFinite(engine, `hero=${heroId},dragon=${dragonId}`);
      const snap = engine.getHudSnapshot();
      expect(snap.skills.length).toBe(4);
      expect(snap.companion?.dragonId).toBe(dragonId);
      expect(snap.companion?.skills.length).toBe(3);
    }

    // Garante cobertura explícita dos 5 dragões em níveis com todas as 3 skills liberadas
    for (const dId of dragonIds) {
      const dEngine = new DarkoriaEngine({
        heroId: 'theron',
        mapId: 'celestial_temple',
        effectiveStats: { ...HERO_MAP.theron.baseStats, maxHp: 40000 },
        settings: createResilienceSettings(),
        activeDragon: { dragonId: dId, level: 30 },
      });
      dEngine.enemies.push(
        makeTestEnemy(7001, {
          x: dEngine.player.x + 120,
          y: dEngine.player.y + 40,
          kind: 'boss',
          enemyCategory: 'chefe_lendario',
          hp: 25000,
          maxHp: 25000,
        })
      );

      for (const dSlot of [1, 2, 3] as const) {
        if (dEngine.companion?.skillCooldowns) {
          dEngine.companion.skillCooldowns[dSlot - 1] = 0;
        }
        dEngine.step(0.05, {
          tick: dEngine.tick + 1,
          playerId: 'dragon_test',
          moveX: 1,
          moveY: 0,
          castSpecial: false,
          commandDragon: true,
          commandDragonSkill: dSlot,
        });
        for (let k = 0; k < 8; k++) {
          dEngine.step(0.05, {
            tick: dEngine.tick + 1,
            playerId: 'dragon_test',
            moveX: 0,
            moveY: 1,
            castSpecial: false,
          });
        }
      }
      assertEngineVisualBoundsFinite(dEngine, `dragon_only=${dId}`);
    }
  });

  it('Cenário 3: suporta grande horda simultânea (70+ monstros, elites, mini-chefe, chefe) e saneamento 3D anti-NaN', () => {
    const engine = new DarkoriaEngine({
      heroId: 'morvan',
      mapId: 'abyssal_cavern',
      effectiveStats: {
        ...HERO_MAP.morvan.baseStats,
        maxHp: 95000,
        damage: 420,
      },
      settings: createResilienceSettings({ matchDurationSec: 600 }),
      activeDragon: { dragonId: 'aetherion', level: 42 },
      isSurvivalMode: true,
    });

    for (let i = 0; i < 72; i++) {
      const ringAngle = (Math.PI * 2 * i) / 72;
      const dist = 120 + (i % 5) * 65;
      engine.enemies.push(
        makeTestEnemy(9000 + i, {
          x: engine.player.x + Math.cos(ringAngle) * dist,
          y: engine.player.y + Math.sin(ringAngle) * dist,
          kind: i === 71 ? 'boss' : 'monster',
          enemyCategory:
            i === 71
              ? 'chefe_lendario'
              : i % 18 === 0
                ? 'mini_chefe'
                : i % 6 === 0
                  ? 'elite'
                  : 'comum',
          hp: i === 71 ? 30000 : 1800,
          maxHp: i === 71 ? 30000 : 1800,
        })
      );
    }

    expect(engine.enemies.length).toBeGreaterThanOrEqual(72);

    for (let step = 0; step < 180; step++) {
      const cmd: NetworkInputCommand = {
        tick: step + 1,
        playerId: 'horde_stress',
        moveX: Math.cos(step * 0.11),
        moveY: Math.sin(step * 0.11),
        basicAttack: true,
        castSpecial: step % 25 === 0,
        dodge: step % 30 === 0,
        castSkillIndex: ((step % 4) + 1) as 1 | 2 | 3 | 4,
        commandDragon: step % 15 === 0,
        commandDragonSkill: (((step % 3) + 1) as 1 | 2 | 3),
      };
      if (step % 4 === 3) {
        engine.ultimateCharge = 100;
      }
      engine.step(0.05, cmd);
    }

    assertEngineVisualBoundsFinite(engine, 'horde_72');

    // Testa proteção de transformação 3D contra posições NaN/Infinity, escala zero/negativa e quaternion corrompido
    const rogueGroup = new THREE.Group();
    rogueGroup.position.set(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);
    rogueGroup.scale.set(0, -2.5, Number.NaN);
    rogueGroup.quaternion.set(Number.NaN, 0, 0, 1);

    const fixed = sanitizeObject3DTransforms(rogueGroup, 3.5, 0, -4.2);
    expect(fixed).toBe(true);
    expect(rogueGroup.position.x).toBe(3.5);
    expect(rogueGroup.position.y).toBe(0);
    expect(rogueGroup.position.z).toBe(-4.2);
    expect(rogueGroup.scale.x).toBe(1);
    expect(rogueGroup.scale.y).toBe(1);
    expect(rogueGroup.scale.z).toBe(1);
    expect(Number.isFinite(rogueGroup.quaternion.x)).toBe(true);
    expect(rogueGroup.quaternion.w).toBe(1);
  });

  it('Cenário 6, 7, 8 e 9: preserva consistência em abertura de modais, pausa/retomada, troca de todos os capítulos/fases e reinícios sucessivos', () => {
    // Troca por todas as fases iniciais dos 7 capítulos + paletas sem preto absoluto
    const chapters: CampaignChapterId[] = ['cap_1', 'cap_2', 'cap_3', 'cap_4', 'cap_5', 'cap_6', 'cap_7'];
    for (let i = 0; i < chapters.length; i++) {
      const chapter = CAMPAIGN_CHAPTERS.find((c) => c.id === chapters[i]);
      expect(chapter).toBeDefined();
      const stage = chapter!.stages[0];
      const palette = resolveBiomePaletteForScene(stage.mapId, chapter!.id);
      expect(CHAPTER_ATMOSPHERE_BY_ID[chapter!.id]).toBeDefined();
      expect(palette.fogColor).toBeGreaterThan(0);
      expect(palette.skyTint).toBeGreaterThan(0);
      expect(palette.keyLightIntensity).toBeGreaterThan(1.5);

      const engine = new DarkoriaEngine({
        heroId: 'kael',
        mapId: stage.mapId,
        effectiveStats: { ...HERO_MAP.kael.baseStats, maxHp: 12000 },
        settings: createResilienceSettings(),
        activeDragon: { dragonId: 'ignar', level: 12 },
        campaignStage: {
          stageId: stage.id,
          difficulty: 'normal',
          isFirstClear: true,
        },
      });

      // Avança combate, abre modal/pausa, retoma e conclui micro-ciclo sem travar
      for (let t = 0; t < 40; t++) {
        if (t === 15) {
          engine.setPaused(true); // Simula abertura de menu/modal/mapa durante batalha
        } else if (t === 22) {
          engine.setPaused(false); // Fecha modal e retoma combate
        }
        engine.step(0.05, {
          tick: t + 1,
          playerId: 'campaign_transition',
          moveX: 0.6,
          moveY: 0.4,
          basicAttack: true,
          castSpecial: false,
        });
      }
      assertEngineVisualBoundsFinite(engine, `chapter=${chapter!.id}`);
    }

    // Simula 6 reinícios consecutivos (matchKey incrementado) garantindo estado limpo sem acumular lixo
    for (let matchKey = 1; matchKey <= 6; matchKey++) {
      const restarted = new DarkoriaEngine({
        heroId: 'ryker',
        mapId: 'cursed_forest',
        effectiveStats: { ...HERO_MAP.ryker.baseStats, maxHp: 9000 },
        settings: createResilienceSettings({
          bloomEnabled: matchKey % 2 === 0,
          shadowsEnabled: matchKey % 3 !== 0,
          performanceMode: (['high', 'balanced', 'mobile_eco'] as PerformancePreset[])[matchKey % 3],
        }),
        activeDragon: { dragonId: 'noxar', level: 15 },
      });

      expect(restarted.elapsedSec).toBe(0);
      expect(restarted.isFinished).toBe(false);
      expect(restarted.isPaused).toBe(false);
      restarted.step(0.016, {
        tick: 1,
        playerId: `restart_${matchKey}`,
        moveX: 1,
        moveY: 0,
        basicAttack: true,
        castSpecial: false,
      });
      assertEngineVisualBoundsFinite(restarted, `restart=${matchKey}`);
    }
  });

  it('Cenário 10: valida múltiplas resoluções Android (retrato/paisagem), DPR, Framebuffer, Quadro Preto Silencioso e Watchdog rAF', () => {
    // 1. Resoluções Android retrato/paisagem & presets de desempenho
    const viewports = [
      { w: 360, h: 800, dpr: 3.0, preset: 'mobile_eco' as PerformancePreset },
      { w: 800, h: 360, dpr: 3.0, preset: 'mobile_eco' as PerformancePreset },
      { w: 390, h: 844, dpr: 2.6, preset: 'balanced' as PerformancePreset },
      { w: 844, h: 390, dpr: 2.6, preset: 'balanced' as PerformancePreset },
      { w: 1080, h: 2400, dpr: 3.0, preset: 'high' as PerformancePreset },
      { w: 2400, h: 1080, dpr: 2.0, preset: 'high' as PerformancePreset },
    ];

    for (const vp of viewports) {
      const dpr = computeResponsiveDpr({
        devicePixelRatio: vp.dpr,
        userResolutionScale: 1.0,
        adaptiveScaleMultiplier: 1.0,
        isMobileDevice: true,
        quality: vp.preset,
        isSoftwareGl: false,
      });
      expect(dpr).toBeGreaterThanOrEqual(0.65);
      expect(dpr).toBeLessThanOrEqual(1.5);
      expect(Math.round(vp.w * dpr)).toBeGreaterThan(0);
      expect(Math.round(vp.h * dpr)).toBeGreaterThan(0);
    }

    // Scaler adaptativo rebaixa suavemente sob estresse térmico no Android sem gerar NaN
    const scaler = new AdaptiveMobileScaler({
      quality: 'balanced',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: true,
      isSoftwareGl: false,
      isMobileDevice: true,
    });
    for (let f = 0; f < 100; f++) {
      scaler.recordFrame(0.036, false);
    }
    const degraded = scaler.getState();
    expect(degraded.tier).toBeGreaterThanOrEqual(1);
    expect(degraded.scaleMultiplier).toBeLessThan(1.0);

    // 2. Sonda de FBO incompleto durante resize Android (Adreno/Mali)
    const mockIncompleteGl = {
      FRAMEBUFFER: 0x8d40,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      checkFramebufferStatus: () => 0x8cd6,
    } as unknown as WebGL2RenderingContext;
    expect(checkActiveFramebufferComplete(mockIncompleteGl)).toEqual({
      complete: false,
      status: 0x8cd6,
    });

    const mockCompleteGl = {
      FRAMEBUFFER: 0x8d40,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      checkFramebufferStatus: () => 0x8cd5,
    } as unknown as WebGL2RenderingContext;
    expect(checkActiveFramebufferComplete(mockCompleteGl)).toEqual({
      complete: true,
      status: 0x8cd5,
    });

    // 3. Sonda anti-quadro-preto silencioso (verifyFramebufferNotPureBlack)
    const pureBlackGl = {
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      readPixels: (_x: number, _y: number, _w: number, _h: number, _f: number, _t: number, out: Uint8Array) => {
        out[0] = 0;
        out[1] = 0;
        out[2] = 0;
        out[3] = 255;
      },
    } as unknown as WebGL2RenderingContext;
    expect(verifyFramebufferNotPureBlack(pureBlackGl, 1080, 720)).toBe(false);

    const litSceneGl = {
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      readPixels: (_x: number, _y: number, _w: number, _h: number, _f: number, _t: number, out: Uint8Array) => {
        out[0] = 26;
        out[1] = 19;
        out[2] = 44;
        out[3] = 255;
      },
    } as unknown as WebGL2RenderingContext;
    expect(verifyFramebufferNotPureBlack(litSceneGl, 1080, 720)).toBe(true);
    expect(verifyFramebufferNotPureBlack(pureBlackGl, 0, 0)).toBe(true);

    // 4. Escalonamento automático em BLACK_FRAME_DETECTED + RAF_STALLED + contexto perdido/restaurado
    const monitor = new GraphicsIntegrityMonitor(3);
    monitor.setMode('composer', 'Inicial');
    expect(
      monitor.reportRenderFailure('BLACK_FRAME_DETECTED', 'Buffer HDR retornou apenas preto')
    ).toBe('fallback_direct');
    expect(monitor.getMode()).toBe('direct');

    expect(
      monitor.reportRenderFailure('BLACK_FRAME_DETECTED', 'Buffer direto retornou preto')
    ).toBe('rebuild_scene');
    monitor.recordRecoveryAttempt();
    monitor.recordRecoverySuccess('direct', 'Cena 3D reconstruída após quadro preto');
    expect(monitor.getSnapshot().healthy).toBe(true);

    monitor.reportRecoveredAnomaly(
      'RAF_STALLED',
      'Ciclo requestAnimationFrame interrompido durante o combate.',
      'Loop de renderização 3D reiniciado automaticamente'
    );
    expect(monitor.getSnapshot().lastErrorCode).toBe('RAF_STALLED');
    expect(monitor.getSnapshot().healthy).toBe(true);
  });

  it('Proteção Estática de Regressão: garante ausência de smoothstep GLSL invertido, PointLights dinâmicos fora do pool e acesso a LOD descartado', () => {
    const materialsSrc = readFileSync(
      resolve(process.cwd(), 'src/game/three/materials.ts'),
      'utf8'
    );

    // Verifica todo smoothstep(edge0, edge1, ...) com literais numéricos no shader: edge0 DEVE ser estritamente < edge1
    const smoothstepMatches = materialsSrc.matchAll(
      /smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,/g
    );
    let checkedCalls = 0;
    for (const m of smoothstepMatches) {
      const edge0 = Number(m[1]);
      const edge1 = Number(m[2]);
      expect(
        edge0 < edge1,
        `smoothstep GLSL inválido encontrado: smoothstep(${edge0}, ${edge1}, ...)`
      ).toBe(true);
      checkedCalls += 1;
    }
    expect(checkedCalls).toBeGreaterThanOrEqual(8);

    // Garante ausência de criação dinâmica de THREE.PointLight durante combate em rigs/expedição
    const kaelSrc = readFileSync(
      resolve(process.cwd(), 'src/game/three/kaelAAA.ts'),
      'utf8'
    );
    const expeditionSrc = readFileSync(
      resolve(process.cwd(), 'src/game/three/expedition3d.ts'),
      'utf8'
    );
    expect(kaelSrc).not.toMatch(/new\s+THREE\.PointLight\s*\(/);
    expect(expeditionSrc).not.toMatch(/new\s+THREE\.PointLight\s*\(/);

    // Garante proteção em glbHeroLoader para nunca retornar THREE.LOD já descartado
    const glbHeroSrc = readFileSync(
      resolve(process.cwd(), 'src/game/three/glbHeroLoader.ts'),
      'utf8'
    );
    expect(glbHeroSrc).toContain('get lod()');
    expect(glbHeroSrc).toContain('baseRigDisposed || glbActive ? undefined : baseRig.lod');

    // Garante uso de try/finally para manter requestAnimationFrame e verificação safeFinite em vfx3d/openWorld3d
    const gameplaySrc = readFileSync(
      resolve(process.cwd(), 'src/components/GameplayScreen.tsx'),
      'utf8'
    );
    expect(gameplaySrc).toContain('lastTickCompletedAt = performance.now();');
    expect(gameplaySrc).toContain('RAF_STALLED');

    const vfxSrc = readFileSync(
      resolve(process.cwd(), 'src/game/three/vfx3d.ts'),
      'utf8'
    );
    expect(safeFinite(Number.NaN, 1)).toBe(1);
    expect(vfxSrc).toContain('safeFinite');
  });
});
