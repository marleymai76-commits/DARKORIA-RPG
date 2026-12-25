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
