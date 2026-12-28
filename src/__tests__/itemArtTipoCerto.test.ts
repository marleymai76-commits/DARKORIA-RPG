import { describe, expect, it } from 'vitest';
import { resolveMotif } from '../components/ShopItemArtwork';
import { ITEM_TYPE_ART } from '../data/itemTypeArt';

/**
 * Foto do dono (2026-12-28): "Os nomes nao coresponde com os
 * produtos" — Adagas Gêmeas do Véu e Arco Élfico das Névoas
 * mostravam a mesma imagem de espada. Cada tipo tem arte própria.
 */
describe('arte do item corresponde ao nome', () => {
  const casos: Array<[string, string]> = [
    ['Adagas Gêmeas do Véu', 'daggers'],
    ['Arco Élfico das Névoas', 'bow'],
    ['Cajado Arcano de Morvan', 'staff'],
    ['Montante do Carrasco Abissal', 'greatsword'],
    ['Espada Longa do Crepúsculo', 'sword'],
    ['Escudo Baluarte de Darkoria', 'shield'],
    ['Égide do Soberano Ancestral', 'shield'],
    ['Capacete do Sentinela Sombrio', 'helm'],
    ['Elmo Rúnico de Obsidiana', 'helm'],
    ['Coroa Eterna de Azrak', 'helm'],
    ['Calças de Malha de Ferro', 'pants'],
    ['Grevas da Ventania Arcana', 'pants'],
    ['Botas do Passo Espectral', 'boots'],
    ['Luvas da Forja Carmesim', 'gauntlets'],
    ['Manto do Crepúsculo', 'cloak'],
    ['Pingente de Brasa Antiga', 'amulet'],
    ['Colar Coração Glacial', 'amulet'],
    ['Medalhão do Fluxo Arcano', 'amulet'],
    ['Anel da Lua Pálida', 'ring'],
    ['Olho de Malgrath', 'relic'],
    ['Chave de Masmorra Sombria', 'key'],
    ['Escama Antiga', 'scale'],
    ['Selo Raro do Eclipse Carmesim', 'seal'],
    ['Pedra de Encantamento Rúnico', 'stone'],
    ['Minério de Ferro Negro', 'stone'],
    ['Essência de Fogo (Ignar)', 'essence'],
    ['Erva Arcana', 'herb'],
    ['Couro de Monstro Abissal', 'leather'],
    ['Couraça de Obsidiana', 'chestplate'],
    ['Armadura Real de Eldoria', 'chestplate'],
    ['Poção de Vida', 'potion'],
  ];

  it.each(casos)('%s -> %s', (nome, motif) => {
    expect(resolveMotif('special', '', nome, '', undefined, '')).toBe(motif);
  });

  it('cada tipo novo tem arte pintada própria e distinta', () => {
    const artes = Object.values(ITEM_TYPE_ART);
    expect(artes.length).toBe(18);
    expect(new Set(artes).size).toBe(18);
    for (const arte of artes) expect(arte.startsWith('data:image/webp;base64,')).toBe(true);
  });
});

import { regionArtFor, REGION_ART } from '../data/regionArt';

describe('Diário de Exploração com arte de cada região', () => {
  it('cada região conhecida tem pintura própria', () => {
    const regioes = [
      'Bastilha de Darkoria', 'Floresta Amaldiçoada', 'Pântano de Noxar',
      'Ruínas Antigas', 'Terras Vulcânicas de Ignar', 'Picos de Glacius',
      'Santuário de Aetherion', 'Cristas de Kryonis', 'Abismo do Magma Vivo',
      'Cordilheira Titânica', 'Observatório Celeste', 'Pântano da Neblina Eterna',
      'Capital Ancestral — Aurelia', 'Fortalezas do Reino', 'Penhasco dos Mares Antigos',
      'Dunas de Solaris-Khan', 'Floresta Ancestral de Sylvanor', 'Coração do Poder',
      'Arquipélago Brumoso', 'Ruínas de Valenkor', 'Mata Inexplorada de Veridia',
      'Fenda do Eclipse Arcano', 'Santuário dos Anciões Alados',
    ];
    const artes = regioes.map(regionArtFor);
    expect(new Set(artes).size).toBe(regioes.length);
    expect(Object.keys(REGION_ART).length).toBe(27);
  });
});

import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('Santuário da Skin sem quadro flutuando', () => {
  it('herói e dragão lado a lado, nada sobreposto no canto', () => {
    const src = readFileSync(path.resolve('src/components/LobbySkinShowcase.tsx'), 'utf8');
    expect(src).not.toContain('absolute right-1 top-1');
    expect(src).toContain('lado a lado na mesma cena');
    expect(src).toContain('frameless');
  });
});

describe('lobby deitado do Claude', () => {
  it('herói 74-78%, sem faixa larga, JOGAR grande', () => {
    const css = readFileSync(path.resolve('src/index.css'), 'utf8');
    expect(css).toContain('.lobby-hero-stage');
    expect(css).toContain('bottom: 15% !important');
    expect(css).toContain('.lobby-progress-strip { display: none !important; }');
    expect(css).toContain('min-height: 62px !important');
  });
});
