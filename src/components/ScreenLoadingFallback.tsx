import { Loader2 } from 'lucide-react';

/**
 * Fallback exibido enquanto o chunk de uma tela/modal lazy é baixado
 * (code-splitting por tela no App). Mantém o fundo escuro do jogo para
 * não piscar tela branca durante a navegação.
 */
export function ScreenLoadingFallback({ overlay = false }: { overlay?: boolean }) {
  return (
    <div
      className={
        overlay
          ? 'fixed inset-0 z-[120] flex items-center justify-center bg-black/70'
          : 'flex h-dvh w-full items-center justify-center bg-[#07080F]'
      }
      role="status"
      aria-label="Carregando"
    >
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-9 w-9 animate-spin text-amber-400" />
        <span className="font-display text-xs font-bold uppercase tracking-widest text-amber-100/80">
          Carregando...
        </span>
      </div>
    </div>
  );
}
