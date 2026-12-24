import { describe, expect, it } from 'vitest';
import { isIosDevice, isStandaloneDisplay, shouldOfferInstall } from '../components/pwaInstall';

describe('PWA instalável', () => {
  it('detecta iPhone/iPad pelo user agent', () => {
    expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Linux; Android 14)')).toBe(false);
  });

  it('detecta iPad moderno disfarçado de Mac com toque', () => {
    expect(isIosDevice('Mozilla/5.0 (Macintosh)', 'MacIntel', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Macintosh)', 'MacIntel', 0)).toBe(false);
  });

  it('reconhece app já instalado (standalone)', () => {
    expect(isStandaloneDisplay(true)).toBe(true);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(false, false)).toBe(false);
  });

  it('oferece instalar só quando faz sentido', () => {
    const base = { standalone: false, hasInstallPrompt: true, isIos: false, dismissed: false };
    expect(shouldOfferInstall(base)).toBe(true);
    expect(shouldOfferInstall({ ...base, standalone: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, dismissed: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, hasInstallPrompt: false })).toBe(false);
    expect(
      shouldOfferInstall({ standalone: false, hasInstallPrompt: false, isIos: true, dismissed: false })
    ).toBe(true);
  });
});
