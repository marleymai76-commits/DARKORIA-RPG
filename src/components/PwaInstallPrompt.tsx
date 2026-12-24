import { useEffect, useRef, useState } from 'react';
import { isIosDevice, isStandaloneDisplay, shouldOfferInstall } from './pwaInstall';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED_KEY = 'darkoria_install_dismissed';

/**
 * Botão discreto "Instalar o jogo" + aviso de versão nova.
 *
 * - Android/Chrome: usa o beforeinstallprompt (instalação de verdade).
 * - iOS/Safari: mostra a instrução manual (Compartilhar → Adicionar à
 *   Tela de Início), pois o iOS não oferece prompt programático.
 * - Some quando já está rodando como app instalado ou se o jogador
 *   dispensar (lembra a escolha).
 * - Também registra o service worker e avisa quando há versão nova,
 *   com botão para atualizar na hora (sem prender cache velho).
 */
export function PwaInstallPrompt() {
  const deferredPrompt = useRef<BeforeInstallPromptEvent | null>(null);
  const waitingWorker = useRef<ServiceWorker | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const standalone =
    typeof window !== 'undefined' &&
    isStandaloneDisplay(
      window.matchMedia?.('(display-mode: standalone)').matches ?? false,
      (window.navigator as Navigator & { standalone?: boolean }).standalone
    );
  const ios =
    typeof window !== 'undefined' &&
    isIosDevice(
      window.navigator.userAgent,
      window.navigator.platform,
      window.navigator.maxTouchPoints
    );

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      deferredPrompt.current = event as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      deferredPrompt.current = null;
      setCanInstall(false);
      setShowIosHelp(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    // Só em produção: em dev o SW atrapalharia o hot-reload.
    if (!import.meta.env.PROD) return;

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorker.current = registration.waiting;
          setUpdateReady(true);
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              waitingWorker.current = registration.waiting ?? installing;
              setUpdateReady(true);
            }
          });
        });
        // Procura versão nova ao voltar para o app.
        const onVisible = () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', onVisible);
      })
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange
      );
    };
  }, []);

  const offerInstall = shouldOfferInstall({
    standalone,
    hasInstallPrompt: canInstall,
    isIos: ios,
    dismissed,
  });

  if (!offerInstall && !updateReady) return null;

  const dismiss = () => {
    setDismissed(true);
    setShowIosHelp(false);
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // sem armazenamento: só esconde nesta sessão
    }
  };

  const install = async () => {
    if (deferredPrompt.current) {
      await deferredPrompt.current.prompt();
      const choice = await deferredPrompt.current.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') {
        deferredPrompt.current = null;
        setCanInstall(false);
      }
      return;
    }
    setShowIosHelp((value) => !value);
  };

  const applyUpdate = () => {
    waitingWorker.current?.postMessage({ type: 'SKIP_WAITING' });
    // Se o controllerchange não disparar, recarrega mesmo assim.
    window.setTimeout(() => window.location.reload(), 1500);
  };

  return (
    <div
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
        zIndex: 90,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        width: 'min(92vw, 360px)',
        pointerEvents: 'none',
      }}
    >
      {updateReady && (
        <button
          type="button"
          onClick={applyUpdate}
          style={{
            pointerEvents: 'auto',
            border: '1px solid rgba(245,158,11,0.55)',
            background: 'rgba(18,14,30,0.95)',
            color: '#fde68a',
            borderRadius: 999,
            padding: '10px 18px',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
          }}
        >
          Nova versão disponível — tocar para atualizar
        </button>
      )}
      {offerInstall && (
        <div
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(18,14,30,0.92)',
            border: '1px solid rgba(245,158,11,0.4)',
            borderRadius: 999,
            padding: '6px 6px 6px 16px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
          }}
        >
          <span style={{ color: '#f3efea', fontSize: 13, whiteSpace: 'nowrap' }}>
            Instalar o jogo no celular
          </span>
          <button
            type="button"
            onClick={install}
            style={{
              border: 0,
              borderRadius: 999,
              background: 'linear-gradient(90deg,#f59e0b,#fbbf24)',
              color: '#09080e',
              fontWeight: 800,
              fontSize: 13,
              padding: '8px 16px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Instalar
          </button>
          <button
            type="button"
            aria-label="Dispensar"
            onClick={dismiss}
            style={{
              border: 0,
              background: 'transparent',
              color: '#cbd5e1',
              fontSize: 16,
              padding: '4px 8px',
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>
      )}
      {showIosHelp && (
        <p
          style={{
            pointerEvents: 'auto',
            margin: 0,
            background: 'rgba(18,14,30,0.95)',
            border: '1px solid rgba(245,158,11,0.4)',
            borderRadius: 12,
            color: '#f3efea',
            fontSize: 13,
            lineHeight: 1.5,
            padding: '10px 14px',
            textAlign: 'center',
          }}
        >
          No iPhone: toque em <strong>Compartilhar</strong> e depois em{' '}
          <strong>Adicionar à Tela de Início</strong>. O DARKORIA vira um app
          na sua tela inicial.
        </p>
      )}
    </div>
  );
}
