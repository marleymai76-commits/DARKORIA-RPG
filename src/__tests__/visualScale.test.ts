import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('Escala visual geral (celular em pé e deitado)', () => {
  const css = readFileSync(path.resolve('src/index.css'), 'utf8');

  it('paisagem de altura curta reduz a fonte-raiz (modais/menus encolhem)', () => {
    expect(css).toContain('@media (orientation: landscape) and (max-height: 540px)');
    expect(css).toContain('clamp(11px, 2.9dvh, 13.5px)');
  });

  it('retrato estreito reduz um pouco sem perder leitura', () => {
    expect(css).toContain('@media (orientation: portrait) and (max-width: 480px)');
    expect(css).toContain('font-size: 14.5px');
  });

  it('cartão de modal tem teto de altura com rolagem interna', () => {
    expect(css).toContain('.darkoria-modal-card');
    expect(css).toContain('max-height: calc(100dvh - 1.5rem)');
    expect(css).toContain('overflow-y: auto');
  });

  it('modal de missão usa o cartão limitado e largura proporcional', () => {
    const src = readFileSync(path.resolve('src/components/GameplayScreen.tsx'), 'utf8');
    expect(src).toContain('darkoria-modal-card relative w-full max-w-[min(26rem,94vw)]');
  });
});
