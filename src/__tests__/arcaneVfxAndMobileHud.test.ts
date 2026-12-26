import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSrc = (relPath: string): string =>
  readFileSync(resolve(process.cwd(), relPath), 'utf8');

describe('Arcane Spell VFX & Mobile Landscape HUD Polish', () => {
  it('keeps arcane rune circle textures open at the center with layered rings and soft falloff', () => {
    const materialsSrc = readSrc('src/game/three/materials.ts');
    const morvanSrc = readSrc('src/game/three/morvanAAA.ts');
    const vfxSrc = readSrc('src/game/three/vfx3d.ts');
    const transitionsSrc = readSrc('src/game/three/worldTransitions3d.ts');

    // Open center aperture (0 alpha inside center radius) so center character remains crisp
    expect(materialsSrc).toContain("arcBg.addColorStop(0, 'rgba(255,255,255,0)')");
    expect(morvanSrc).toContain("sGrad.addColorStop(0, 'rgba(192, 132, 252, 0)')");

    // Layered runic circles (halo + inner + outer) & Zero-GC branching lightning arc pool
    expect(vfxSrc).toContain('interface ArcaneLightningItem');
    expect(vfxSrc).toContain('createBranchingLightningGeo');
    expect(vfxSrc).toContain('spawnArcaneLightning');
    expect(vfxSrc).toContain('this.lightningPool');
    expect(vfxSrc).toContain('this.disposableTextures.forEach((t) => t.dispose())');

    // Open-world battle ring uses additive glowing radial ring instead of flat dark NormalBlending ring
    expect(transitionsSrc).toContain('blending: THREE.AdditiveBlending');
    expect(transitionsSrc).toContain('brTexture');
  });

  it('prevents top-right event indicator truncation in compact mobile landscape HUD', () => {
    const eventIndicatorSrc = readSrc('src/components/GlobalActiveEventsIndicator.tsx');
    const gameplayScreenSrc = readSrc('src/components/GameplayScreen.tsx');

    // Should not lock gameplay card to narrow 66px/74px width with text-ellipsis
    expect(eventIndicatorSrc).not.toContain('w-[66px]');
    expect(eventIndicatorSrc).not.toContain('w-[74px]');
    expect(eventIndicatorSrc).toContain('min-w-[82px]');
    expect(eventIndicatorSrc).toContain('min-w-[90px]');
    expect(gameplayScreenSrc).toContain("isCompactLandscape ? 'pr-[168px]'");
  });

  it('repositions projected overhead labels away from the top-left Hero/XP bar box', () => {
    const sceneSrc = readSrc('src/game/three/DarkoriaScene3D.ts');
    expect(sceneSrc).toContain('const avoidXpBarOverlap =');
    expect(sceneSrc).toContain('avoidXpBarOverlap(rawSx, rawSy');
    expect(sceneSrc).toContain('avoidXpBarOverlap(rawNx, rawNy');
    expect(sceneSrc).toContain('avoidXpBarOverlap(rawOx, rawOy');
    expect(sceneSrc).toContain('avoidXpBarOverlap(rawRx, rawRy');
  });

  it('provides safe bottom clearance for NV. 21 mount badge and dims passive standby buff chips', () => {
    const hudPanelsSrc = readSrc('src/components/GameplayHudPanels.tsx');

    expect(hudPanelsSrc).toContain('data-testid="mount-controls-cluster"');
    expect(hudPanelsSrc).toContain('bottomBase = isCompactLandscape ? 22 : 24');
    expect(hudPanelsSrc).toContain(
      '`max(20px, calc(${Math.max(16, bottomOffset)}px + env(safe-area-inset-bottom, 0px)))`'
    );

    // Passive companion/buff chips dim when on 0s / passive standby
    expect(hudPanelsSrc).toContain('companionShowsZero');
    expect(hudPanelsSrc).toContain('skAtZeroStandby');
    expect(hudPanelsSrc).toContain('opacity-50');
    expect(hudPanelsSrc).toContain('opacity-45');
  });

  it('refines mobile portrait event badge, mount clearance above joystick, and balanced right-side combat arc', () => {
    const eventIndicatorSrc = readSrc('src/components/GlobalActiveEventsIndicator.tsx');
    const gameplayScreenSrc = readSrc('src/components/GameplayScreen.tsx');
    const hudPanelsSrc = readSrc('src/components/GameplayHudPanels.tsx');
    const joystickSrc = readSrc('src/components/VirtualJoystick.tsx');

    // Sleek compact portrait INVASÃO badge with zero truncation
    expect(eventIndicatorSrc).toContain('sleekPortrait');
    expect(eventIndicatorSrc).toContain('min-w-[78px]');
    expect(gameplayScreenSrc).toContain('sleekPortrait={isMobilePortrait}');
    expect(gameplayScreenSrc).toContain('isMobilePortrait={isMobilePortrait}');

    // Safe-area left/right anchor for virtual joystick
    expect(joystickSrc).toContain('env(safe-area-inset-left, 0px)');

    // Mount badge lifted above bottom-left joystick when locked in portrait, while unlocked MONTAR/VOAR stays above right combat arc
    expect(hudPanelsSrc).toContain(
      '`max(148px, calc(${Math.max(140, portraitLockedBottomOffset)}px + env(safe-area-inset-bottom, 0px)))`'
    );
    expect(hudPanelsSrc).toContain(
      '`max(${portraitUnlockedBottomBase}px, calc(${Math.max(198, portraitUnlockedBottomOffset)}px + env(safe-area-inset-bottom, 0px)))`'
    );
    expect(gameplayScreenSrc).toContain('isPortrait={!isLandscape}');

    // Arco de combate atual: 2 habilidades visiveis (toque longo alterna 2/3)
    // em arco ao redor do ataque principal + esquiva a esquerda dele.
    expect(hudPanelsSrc).toContain('right: 92');
    expect(hudPanelsSrc).toContain('right: 34');
    expect(hudPanelsSrc).toContain("style={{ right: '86px', bottom: '6px' }}");
  });

  it('renders Aetherion with metallic gold scales, glowing wing-edge emissive map, and distinct stage growth scale', () => {
    const dragonsSrc = readSrc('src/game/three/dragonsAAA.ts');

    expect(dragonsSrc).toContain('primaryHex: 0xc28a14');
    expect(dragonsSrc).toContain('metalness: 0.86');
    expect(dragonsSrc).toContain('membraneEmissive');
    expect(dragonsSrc).toContain('emissiveMap: maps.membraneEmissive');
    expect(dragonsSrc).toContain('tier === 1 ? 0.56 : tier === 2 ? 0.78 : tier === 3 ? 1.45 : tier === 4 ? 1.72 : 2.0');
  });

  it('keeps battle center free: compact top, icon-only dragon skills, smaller translucent minimap/joystick', () => {
    const hudPanelsSrc = readSrc('src/components/GameplayHudPanels.tsx');
    const gameplayScreenSrc = readSrc('src/components/GameplayScreen.tsx');
    const joystickSrc = readSrc('src/components/VirtualJoystick.tsx');

    // Dragon skill chips show only dot + cooldown on mobile; name stays accessible
    expect(hudPanelsSrc).toContain('hidden sm:inline whitespace-nowrap');
    expect(hudPanelsSrc).toContain('aria-label={`${sk.name}');
    // Smaller action arc / primary button, still thumb-sized
    expect(hudPanelsSrc).toContain('w-[68px] h-[68px]');
    expect(hudPanelsSrc).toContain('isMobilePortrait ? 0.82');
    // Minimap smaller and translucent in portrait, combo discreet
    expect(gameplayScreenSrc).toContain('w-[56px] h-[56px] sm:w-[74px] sm:h-[74px]');
    expect(gameplayScreenSrc).toContain('opacity-85 sm:opacity-100');
    expect(gameplayScreenSrc).toContain('bg-[#0B0714]/55');
    // Joystick ring/knob smaller and lighter when idle; touch zone unchanged
    expect(joystickSrc).toContain('const RING_SIZE = 100');
    expect(joystickSrc).toContain('width: RING_SIZE');
    expect(joystickSrc).toContain('const MAX_RADIUS = 42');
    expect(joystickSrc).toContain('h-[54%]');
  });
});
