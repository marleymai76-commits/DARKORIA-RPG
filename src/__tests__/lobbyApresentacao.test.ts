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
  it('pílulas skin/girar em faixas próprias, sem sobrepor progresso',()=>{
    const s=read('src/components/LobbySpinArtStage.tsx');
    const css=read('src/index.css');
    expect(s).toContain('lobby-skin-plaque');
    expect(s).toContain('lobby-skin-open');
    expect(s).toContain('lobby-spin-hint');
    expect(s).not.toContain('bottom-[17.5%]');
    expect(css).toContain('.lobby-spin-hint { bottom: calc(30.5dvh + 50px); }');
  });
  it('título com placa de contraste e funções mantidas',()=>{
    const m=read('src/components/MainMenu.tsx');
    expect(m).toContain('lobby-title-plaque');
    for(const t of ['Convide e ganhe','LobbyNextStepCard','lobby-progress-strip']) expect(m).toContain(t);
  });
});
