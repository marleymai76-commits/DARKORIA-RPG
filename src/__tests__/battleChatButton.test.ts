import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Regressão (2026-12-25): o ícone de mensagem ficava quase embaixo do
// joystick e não respondia ao toque. A zona de toque do joystick cobre
// metade da tela (w-1/2, h-[54%]) com z-40; o chat estava em z-30, então
// o joystick capturava o toque antes do botão.
describe('Botão de chat na batalha (acima do joystick)', () => {
  const gameplay = readFileSync(path.resolve('src/components/GameplayScreen.tsx'), 'utf8');
  const joystick = readFileSync(path.resolve('src/components/VirtualJoystick.tsx'), 'utf8');
  const chat = readFileSync(path.resolve('src/components/FloatingWorldChat.tsx'), 'utf8');

  it('chat fica numa camada acima da zona de toque do joystick', () => {
    expect(joystick).toContain('fixed bottom-0 w-1/2 h-[54%] z-40');
    const chatWrapper = gameplay.slice(gameplay.indexOf('Chat flutuante acima do joystick'));
    expect(chatWrapper).toContain('pointer-events-none fixed z-[90]');
    expect(chatWrapper).not.toContain('fixed z-30');
  });

  it('chat fica longe do anel do joystick em pé e deitado', () => {
    // Anel: centro a 72px da base, raio 50px -> topo a 122px da base.
    // Retrato 210px (acima também do selo de montaria, topo ~192px) e
    // paisagem compacta 156px deixam folga visível nos dois casos.
    expect(gameplay).toContain("'max(210px, calc(210px + env(safe-area-inset-bottom, 0px)))'");
    expect(gameplay).toContain("'max(156px, calc(156px + env(safe-area-inset-bottom, 0px)))'");
  });

  it('chat acompanha o lado do joystick quando os lados estão invertidos', () => {
    expect(gameplay).toContain('profile.settings.swapControlSides');
    expect(gameplay).toContain("right: 'max(12px, calc(12px + env(safe-area-inset-right, 0px)))'");
  });

  it('botão tem alvo de toque de 44px, nome visível e não vaza o toque', () => {
    expect(chat).toContain('min-w-11 h-11');
    expect(chat).toContain('>Chat</span>');
    expect(chat).toContain('onPointerDown={(e) => e.stopPropagation()}');
    expect(chat).toContain('onClick={() => setExpanded(true)}');
    expect(chat).toContain('onClick={() => setExpanded(false)}');
  });
});
