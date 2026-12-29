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
  it('skin/Ver skin no fluxo do rodapé, sem sobrepor baú/ABRIR (foto v82)',()=>{
    const m=read('src/components/MainMenu.tsx');
    const s=read('src/components/LobbySpinArtStage.tsx');
    const css=read('src/index.css');
    expect(m).toContain('lobby-skin-plaque');
    expect(m).toContain('lobby-skin-open');
    expect(m.indexOf('lobby-skin-plaque')).toBeLessThan(m.indexOf('<LobbyNextStepCard'));
    expect(s).not.toContain('lobby-skin-plaque');
    expect(s).toContain('lobby-spin-hint');
    expect(css).not.toContain('30.5dvh');
    expect(css).toContain('.lobby-spin-hint { bottom: 43dvh; }');
  });
  it('rótulos laterais cabem no botão e título com contraste',()=>{
    const m=read('src/components/MainMenu.tsx');
    const css=read('src/index.css');
    expect(css).toContain('width: 68px');
    expect(m).toContain('text-[8.5px]');
    expect(css).toContain('.lobby-title-plaque .darkoria-ref-logo');
  });
  it('paisagem: cartão à esquerda, laterais compactas, herói livre',()=>{
    const m=read('src/components/MainMenu.tsx');
    const css=read('src/index.css');
    expect(m).toContain('lobby-footer-top');
    expect(m).toContain('XP {xpPct}%');
    expect(m).not.toContain('Conta {xpPct}%');
    expect(css).toContain('.lobby-footer-top > div { width: min(47vw, 540px)');
    expect(css).toContain('width: 68px !important');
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
  it('título com placa de contraste e funções mantidas',()=>{
    const m=read('src/components/MainMenu.tsx');
    expect(m).toContain('lobby-title-plaque');
    for(const t of ['Convide e ganhe','LobbyNextStepCard','lobby-progress-strip']) expect(m).toContain(t);
  });
});
