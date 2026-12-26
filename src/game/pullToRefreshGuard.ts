/**
 * Trava o gesto "descer o dedo para atualizar a página" (pull-to-refresh)
 * que recarregava o jogo e jogava o jogador na tela de login.
 *
 * Só bloqueia o arrasto para baixo quando nenhum ancestral rolável pode
 * consumir o gesto (menu já rolado continua rolando normalmente) e nunca
 * interfere em joystick/botões, que já usam touch-action: none.
 */
export function shouldBlockPullToRefresh(
  startY: number,
  currentY: number,
  target: EventTarget | null
): boolean {
  // Só interessa arrastar para baixo (puxar a página).
  if (currentY - startY <= 0) return false;
  let node: HTMLElement | null =
    typeof HTMLElement !== 'undefined' && target instanceof HTMLElement
      ? target
      : null;
  while (node && typeof document !== 'undefined' && node !== document.body) {
    if (node.dataset?.allowPull === 'true') return false;
    const style = window.getComputedStyle(node);
    const scrollable =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight;
    // Menu rolável e já rolado: o gesto rola o conteúdo, não atualiza.
    if (scrollable && node.scrollTop > 0) return false;
    node = node.parentElement;
  }
  return true;
}

export function installPullToRefreshGuard(): () => void {
  let startY: number | null = null;

  const onTouchStart = (event: TouchEvent) => {
    startY = event.touches[0]?.clientY ?? null;
  };
  const onTouchMove = (event: TouchEvent) => {
    if (startY === null) return;
    const currentY = event.touches[0]?.clientY;
    if (currentY === undefined) return;
    if (shouldBlockPullToRefresh(startY, currentY, event.target)) {
      event.preventDefault();
    }
  };
  const onTouchEnd = () => {
    startY = null;
  };

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchEnd);
  };
}
