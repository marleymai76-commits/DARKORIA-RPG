/** Lógica pura do PWA instalável (testável sem DOM completo). */

export function isIosDevice(userAgent: string, platform?: string, maxTouchPoints = 0): boolean {
  if (/iphone|ipad|ipod/i.test(userAgent)) return true;
  // iPad moderno se identifica como Mac com toque.
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

export function isStandaloneDisplay(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return matchMediaStandalone || navigatorStandalone === true;
}

/** Mostra o botão de instalar? Só fora do app já instalado. */
export function shouldOfferInstall(options: {
  standalone: boolean;
  hasInstallPrompt: boolean;
  isIos: boolean;
  dismissed: boolean;
}): boolean {
  if (options.standalone || options.dismissed) return false;
  return options.hasInstallPrompt || options.isIos;
}
