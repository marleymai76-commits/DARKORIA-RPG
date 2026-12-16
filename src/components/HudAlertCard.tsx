import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface HudAlertProps {
  id: string;
  title: string;
  description?: string;
  duration?: number; // padrão 8000ms (8 segundos)
  onClose: (id: string) => void;
}

export const HudAlertCard: React.FC<HudAlertProps> = ({
  id,
  title,
  description,
  duration = 8000,
  onClose,
}) => {
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const closingStartedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleClose = useCallback(() => {
    if (closingStartedRef.current) return;
    closingStartedRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      onCloseRef.current(id);
    }, 250);
  }, [id]);

  useEffect(() => {
    closingStartedRef.current = false;
    setIsClosing(false);
    const autoTimer = window.setTimeout(() => {
      handleClose();
    }, duration);
    return () => {
      window.clearTimeout(autoTimer);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [id, duration, handleClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative pointer-events-auto transition-all [transition-duration:250ms] ${
        isClosing ? 'opacity-0 -translate-x-2' : 'opacity-100 translate-x-0'
      } bg-black/80 border border-amber-500/40 rounded-lg p-2.5 pr-8 text-white shadow-lg`}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleClose();
        }}
        aria-label="Fechar aviso"
        className="absolute top-1.5 right-1.5 w-6 h-6 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/25 active:scale-90 text-xs font-bold text-gray-200 cursor-pointer"
      >
        ✕
      </button>
      <div className="text-xs font-bold text-amber-400">{title}</div>
      {description && (
        <div className="text-[11px] text-gray-200 mt-0.5 leading-snug">
          {description}
        </div>
      )}
    </div>
  );
};
