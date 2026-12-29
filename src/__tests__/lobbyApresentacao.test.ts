import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('apresentação do lobby (foto 2026-12-29)',()=>{
  it('guia/baú compacto, sem detalhe empilhado no retrato',()=>{
    const c=read('src/components/LobbyNextStepCard.tsx');
    expect(c).toContain('min-h-[48px] w-[76px]');
    expect(c).toContain('hidden text-[11px]');
    expect(c).toContain('truncate font-display');
  });
  it('Ver skin na folha Mais, sem placa sobre o herói (Lobby C)',()=>{
    const m=read('src/components/MainMenu.tsx');
    const s=read('src/components/LobbySpinArtStage.tsx');
    expect(m).not.toContain('lobby-skin-plaque');
    expect(m).toContain("label: 'Ver skin'");
    expect(m).toContain('data-lobby-skin-showcase-open');
    expect(s).not.toContain('lobby-skin-plaque');
    expect(s).toContain('lobby-spin-hint');
  });
  it('rótulos do arco >= 10px e título dourado sem placa, nowrap',()=>{
    const m=read('src/components/MainMenu.tsx');
    const css=read('src/index.css');
    expect(css).toMatch(/\.throne-arc-label \{[^}]*font-size: 10px;/s);
    expect(m).toContain('throne-title font-display darkoria-ref-logo');
    expect(m).not.toContain('lobby-title-plaque');
    expect(css).toMatch(/\.throne-title \{[^}]*white-space: nowrap;/s);
  });
  it('paisagem: arco raso nos lados, cartão Mundo Aberto à esquerda, herói livre',()=>{
    const m=read('src/components/MainMenu.tsx');
    const css=read('src/index.css');
    expect(m).toContain('throne-world');
    expect(m).toContain('XP ${xpPct}%');
    const land=css.slice(css.indexOf('Paisagem: arco raso'));
    expect(land).toContain('justify-content: space-between');
    expect(land).toMatch(/\.throne-world \{[^}]*left: 12px;/s);
  });
  it('gama alta: preset high em 150% e flagship não cai no eco',()=>{
    const m=read('src/components/MainMenu.tsx');
    const st=read('src/components/SettingsModal.tsx');
    const cap=read('src/game/three/webglCapability.ts');
    expect(m).toContain('resolutionScale: 1.5');
    expect(st).toContain('resolutionScale: 1.5');
    expect(cap).toContain('isFlagshipGpu && cores >= 8');
    expect(cap).toContain('Mali-G68');
    const scene=read('src/game/three/DarkoriaScene3D.ts');
    expect(scene).toContain("(!this.isMobileDevice || quality === 'high')");
    expect(scene).toContain("(!this.isMobileDevice || this.quality === 'high')");
    expect(scene).toContain("this.isMobileDevice && this.quality !== 'high' ? 0.5 : 1.0");
  });
  it('funções mantidas no Trono: convite, guia do dia e JOGAR',()=>{
    const m=read('src/components/MainMenu.tsx');
    for(const t of ['Convide e ganhe','LobbyNextStepCard','throne-pill','handleStartPlay']) expect(m).toContain(t);
  });
});

describe('Lobby C · Trono de Guerra (escolha do dono 2026-12-29)',()=>{
  it('retrato: arco elíptico sobre o JOGAR, sem laterais nem dock',()=>{
    const m=read('src/components/MainMenu.tsx');
    const css=read('src/index.css');
    expect(css).toContain('--rx: min(41vw, 164px);');
    expect(css).toContain('--ry: 88px;');
    expect(m).not.toContain('hud-side-rail');
    expect(m).not.toContain('leftNavItems');
  });
  it('paisagem: arte inteira com preenchimento vivo e fade nas bordas',()=>{
    const css=read('src/index.css');
    const art=read('src/components/HomeLobbyArt.tsx');
    expect(art).toContain('lobby-art-fill');
    expect(art).toContain('showFill');
    expect(css).toContain('transform: scale(1.12);');
    expect(css).toContain('28.125dvh + 32px');
    expect(css).toContain("[data-lobby-eco='true'] .lobby-art-fill");
  });
  it('funções mantidas: Mais com todo o resto em até 2 toques',()=>{
    const m=read('src/components/MainMenu.tsx');
    for(const t of ['Convide e ganhe','Ver skin','LobbyNextStepCard','throne-more-grid','handleStartPlay']) expect(m).toContain(t);
  });
});
