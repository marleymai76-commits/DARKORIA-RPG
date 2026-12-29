import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  INTRO_SCENES,
  INTRO_SEEN_STORAGE_KEY,
  INTRO_TOTAL_DURATION_MS,
  introImageUrls,
  shouldAutoShowIntro,
} from '../data/introCinematic';

describe('DARKORIA abertura cinematográfica', () => {
  it('dura entre 30 e 45 segundos, com legenda em toda cena', () => {
    expect(INTRO_TOTAL_DURATION_MS).toBeGreaterThanOrEqual(30_000);
    expect(INTRO_TOTAL_DURATION_MS).toBeLessThanOrEqual(45_000);
    for (const scene of INTRO_SCENES) {
      expect(scene.caption.trim().length).toBeGreaterThan(10);
      expect(scene.durationMs).toBeGreaterThan(0);
    }
  });

  it('conta a história: mundo, dragões, Azrak, heróis e final com título', () => {
    const captions = INTRO_SCENES.map((scene) => scene.caption).join(' ');
    expect(captions).toContain('Darkoria');
    expect(captions).toContain('Azrak');
    expect(captions).toContain('Kael');
    expect(captions).toContain('Lunara');
    expect(INTRO_SCENES[INTRO_SCENES.length - 1].kind).toBe('finale');
    const dragons = INTRO_SCENES.find((scene) => scene.kind === 'dragons');
    expect(dragons?.images).toHaveLength(5);
    const heroes = INTRO_SCENES.find((scene) => scene.kind === 'heroes');
    expect(heroes?.images).toHaveLength(5);
  });

  it('usa só artes oficiais já publicadas em /assets/images', () => {
    for (const url of introImageUrls()) {
      expect(url.startsWith('/assets/images/')).toBe(true);
      expect(url.endsWith('.webp')).toBe(true);
    }
  });

  it('aparece sozinha só na primeira entrada do jogador novo', () => {
    expect(shouldAutoShowIntro({ accountLevel: 1, matchesPlayed: 0 }, false)).toBe(true);
    expect(shouldAutoShowIntro({ accountLevel: 1, matchesPlayed: 0 }, true)).toBe(false);
    expect(shouldAutoShowIntro({ accountLevel: 150, matchesPlayed: 40 }, false)).toBe(false);
    expect(shouldAutoShowIntro({ accountLevel: 1, matchesPlayed: 3 }, false)).toBe(false);
    expect(INTRO_SEEN_STORAGE_KEY).toBe('darkoria_intro_seen_v1');
  });
});

describe('DARKORIA abertura — dicas de movimento sem prender o jogador', () => {
  const component = readFileSync(
    path.resolve('src/components/IntroCinematic.tsx'),
    'utf8'
  );
  const css = readFileSync(path.resolve('src/index.css'), 'utf8');

  it('não toca em dados, login nem progresso e mantém o Pular', () => {
    expect(component).not.toContain('localStorage');
    expect(component).toContain('aria-label="Pular abertura"');
    expect(component).toContain('onClick={finish}');
  });

  it('grain e camadas novas nunca bloqueiam o toque', () => {
    expect(component).toContain('darkoria-intro-grain pointer-events-none');
    expect(component).toContain("performanceMode === 'high' &&");
  });

  it('split text preserva a legenda e a acessibilidade', () => {
    expect(component).toContain("scene.caption.split(' ')");
    expect(component).toContain('aria-label={scene.caption}');
    for (const scene of INTRO_SCENES) {
      expect(scene.caption.split(' ').join(' ')).toBe(scene.caption);
    }
  });

  it('toda animação da abertura existe e respeita reduced-motion', () => {
    for (const name of [
      'darkoria-intro-wipe',
      'darkoria-intro-word',
      'darkoria-intro-glitch',
      'darkoria-intro-grain',
      'darkoria-intro-title',
      'darkoria-intro-zoom-out',
    ]) {
      expect(css).toContain(`@keyframes ${name}`);
    }
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const cls of [
      '.darkoria-intro-scene',
      '.darkoria-intro-word',
      '.darkoria-intro-title',
      '.darkoria-intro-subtitle',
      '.darkoria-intro-grain',
    ]) {
      expect(reduced).toContain(cls);
    }
    // Sem blur na abertura: imagem nítida, como o dono pediu.
    const introCss = css.slice(
      css.indexOf('Abertura cinematográfica'),
      css.indexOf('Santuário do Eclipse')
    );
    expect(introCss).not.toContain('blur(');
  });
});


describe('DARKORIA abertura — narração no lugar da música', () => {
  const component = readFileSync(
    path.resolve('src/components/IntroCinematic.tsx'),
    'utf8'
  );

  it('não toca trilha procedural durante a abertura', () => {
    expect(component).toContain('audioEngine.setBgmTrack(null)');
    expect(component).not.toContain('setBgmTrack(scene.track)');
    expect(component).not.toContain('playAmbientDragonEcho');
  });

  it('narra a legenda da cena e para ao pular/sair', () => {
    expect(component).toContain('readAloud(');
    expect(component).toContain('scene.caption');
    expect(component).toContain('stopReadingAloud()');
    expect(component).toContain("aria-label={narrationOn ? 'Desligar narração' : 'Ligar narração'}");
  });

  it('movimento em camadas sem vídeo pesado nem bloqueio de toque', () => {
    expect(component).toContain('darkoria-intro-fog pointer-events-none');
    expect(component).toContain('darkoria-intro-light pointer-events-none');
    expect(component).not.toContain('<video');
  });
});
