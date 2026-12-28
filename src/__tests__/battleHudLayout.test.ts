import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getMountHudLayout } from '../components/battleHudLayout';

const readSrc = (relPath: string): string =>
  readFileSync(resolve(process.cwd(), relPath), 'utf8');

const base = {
  portrait: true,
  mobilePortrait: true,
  compactLandscape: false,
  mounted: false,
  inFlight: false,
  locked: false,
  swapped: false,
};

describe('HUD de batalha nos dois sentidos (em pé e deitado)', () => {
  it('montado em pé: grade compacta no canto inferior, sem flutuar no meio da direita', () => {
    const layout = getMountHudLayout({ ...base, mounted: true });
    expect(layout.side).toBe('right');
    expect(layout.sideOffsetPx).toBeLessThanOrEqual(14);
    expect(layout.bottomOffsetPx).toBeLessThanOrEqual(20);
    // Nenhum botão some no chão: SALTO, VOAR, APEIA, habilidade, TURBO, ATQ
    for (const area of ['telemetry', 'salto', 'voar', 'apeia', 'skill', 'turbo', 'atq']) {
      expect(layout.areas).toContain(area);
    }
    // ATQ no canto do polegar (última linha, última coluna)
    expect(layout.areas.trim().endsWith('". . atq"')).toBe(true);
  });

  it('montado em pé voando: SUBIR, DESCER e POUSAR entram sem perder os outros', () => {
    const layout = getMountHudLayout({ ...base, mounted: true, inFlight: true });
    for (const area of ['subir', 'descer', 'pousar', 'apeia', 'skill', 'turbo', 'atq']) {
      expect(layout.areas).toContain(area);
    }
    expect(layout.bottomOffsetPx).toBeLessThanOrEqual(20);
  });

  it('montado deitado: uma fileira só encostada embaixo, centro livre', () => {
    const layout = getMountHudLayout({
      ...base,
      portrait: false,
      mobilePortrait: false,
      compactLandscape: true,
      mounted: true,
    });
    expect(layout.bottomOffsetPx).toBeLessThanOrEqual(18);
    expect(layout.areas.split('\n')).toHaveLength(2);
    expect(layout.areas).toContain('"salto voar skill turbo apeia atq"');
    const flight = getMountHudLayout({
      ...base,
      portrait: false,
      mobilePortrait: false,
      compactLandscape: true,
      mounted: true,
      inFlight: true,
    });
    expect(flight.areas).toContain('"subir descer pousar skill turbo apeia atq"');
  });

  it('a pé: MONTAR colado no arco (acima em pé, ao lado deitado), sempre alcançável', () => {
    const portrait = getMountHudLayout(base);
    // Arco em pé: topo a ~180px do fundo; MONTAR logo acima, sem vão grande
    expect(portrait.bottomOffsetPx).toBeGreaterThanOrEqual(182);
    expect(portrait.bottomOffsetPx).toBeLessThanOrEqual(196);
    expect(portrait.sideOffsetPx).toBeLessThanOrEqual(14);

    const landscape = getMountHudLayout({
      ...base,
      portrait: false,
      mobilePortrait: false,
      compactLandscape: true,
    });
    // Arco deitado compacto: borda a ~169px da lateral; MONTAR logo ao lado
    expect(landscape.sideOffsetPx).toBeGreaterThanOrEqual(170);
    expect(landscape.sideOffsetPx).toBeLessThanOrEqual(190);
    expect(landscape.bottomOffsetPx).toBeLessThanOrEqual(20);
  });

  it('selo NV.21 ocupa o mesmo lugar do MONTAR (não disputa com joystick/chat)', () => {
    const locked = getMountHudLayout({ ...base, locked: true });
    const unlocked = getMountHudLayout(base);
    expect(locked.side).toBe(unlocked.side);
    expect(locked.bottomOffsetPx).toBe(unlocked.bottomOffsetPx);
    expect(locked.areas).toBe('"apeia"');
  });

  it('lados invertidos espelham a grade: ATQ continua no canto do polegar', () => {
    const layout = getMountHudLayout({ ...base, mounted: true, swapped: true });
    expect(layout.side).toBe('left');
    expect(layout.areas.trim().endsWith('"atq . ."')).toBe(true);
  });

  it('painéis usam a grade nova e não voltam às âncoras antigas que amontoavam', () => {
    const panels = readSrc('src/components/GameplayHudPanels.tsx');
    expect(panels).toContain('getMountHudLayout');
    expect(panels).toContain('gridTemplateAreas: layout.areas');
    expect(panels).not.toContain('portraitUnlockedBottomBase');
    expect(panels).not.toContain('sideBase = lockedAboveJoystick');
    // Alvos de toque >= 44px no tamanho padrão (sem redução de escala)
    expect(panels).toContain('min-h-[44px]');
    expect(panels).toContain("const sizeClass = 'w-[52px] h-[52px]'");
    expect(panels).toContain('w-[72px] h-[72px]');
    expect(panels).toContain('isMobilePortrait ? 0.9');
    // Botões do personagem somem montado; dragão ataca montado (regra do dono)
    const gameplay = readSrc('src/components/GameplayScreen.tsx');
    expect(gameplay).toContain('{!hud.dragonMount?.mounted && (');
    expect(panels).toContain('Ataque do dragão montado');
  });

  it('"Como jogar" recolhido num botãozinho, sem ocupar o topo', () => {
    const panels = readSrc('src/components/GameplayHudPanels.tsx');
    expect(panels).toContain('Como jogar — abrir ajuda dos controles');
    expect(panels).toContain('tutorialOpen');
    expect(panels).toContain('<strong>Como jogar:</strong>');
    expect(panels).toContain('Recolher');
    expect(panels).not.toContain('max-w-[260px] rounded-lg border border-amber-400/50 bg-black/70');
  });
});
