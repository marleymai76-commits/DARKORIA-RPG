export type ResolvedGraphicsTier = 'high' | 'balanced' | 'mobile_eco';
export type GraphicsSettingMode = 'auto' | ResolvedGraphicsTier;

export interface DeviceHardwareProfile {
  tier: ResolvedGraphicsTier;
  isSoftwareGl: boolean;
  isMobile: boolean;
  isLowEndMobile: boolean;
  rendererName: string;
  cores: number;
  deviceMemoryGb: number;
  screenPixels: number;
  maxRecommendedDpr: number;
  vfxBudgetScale: number;
}

let cachedHardwareProfile: DeviceHardwareProfile | null = null;

/**
 * GPUs móveis de entrada que não sustentam bloom/AA na batalha (ex.: Mali-G68
 * do Galaxy A25). No preset 'auto' elas resolvem para 'mobile_eco'.
 */
export function isWeakMobileGpu(rendererName: string): boolean {
  return /Mali-(4\d\d|T\d\d\d|G3\d|G51|G52|G57|G6[678])|Adreno\s*\(TM\)?\s*(3\d\d|4\d\d|50\d|51\d|530|610|612|613|615|616|619)|PowerVR|IMG |Vivante|VideoCore|Tegra/i.test(
    rendererName || ''
  );
}

function probeDeviceHardware(): DeviceHardwareProfile {
  if (cachedHardwareProfile) {
    return cachedHardwareProfile;
  }

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const win = typeof window !== 'undefined' ? window : undefined;

  const cores = Math.max(1, Number((nav as { hardwareConcurrency?: number } | undefined)?.hardwareConcurrency) || 4);
  const rawMemory = Number((nav as { deviceMemory?: number } | undefined)?.deviceMemory);
  const ua = nav?.userAgent || '';
  const isTouch =
    Boolean(win?.matchMedia?.('(pointer: coarse)').matches) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isAndroid = /Android/i.test(ua);

  const screenW = win?.screen?.width || win?.innerWidth || 1280;
  const screenH = win?.screen?.height || win?.innerHeight || 720;
  const dpr = win?.devicePixelRatio || 1;
  const screenPixels = Math.round(screenW * screenH * Math.min(2, Math.max(1, dpr)));
  const isMobile = isTouch || Math.min(screenW, screenH) <= 920;

  // deviceMemory returns 0.25..8 on Chromium/Android WebView; assume 3 GB if hidden on mobile
  const deviceMemoryGb = Number.isFinite(rawMemory) && rawMemory > 0 ? rawMemory : isMobile ? 3 : 8;

  let rendererName = '';
  let isSoftwareGl = false;

  if (typeof document !== 'undefined') {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl =
        (probeCanvas.getContext('webgl2', {
          failIfMajorPerformanceCaveat: false,
        }) as WebGL2RenderingContext | null) ||
        (probeCanvas.getContext('webgl', {
          failIfMajorPerformanceCaveat: false,
        }) as WebGLRenderingContext | null);

      if (!gl) {
        isSoftwareGl = true;
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        rendererName = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(
          rendererName
        );
      }
    } catch {
      isSoftwareGl = true;
    }
  }

  // Mali-G66/G67/G68 (Ex.: Galaxy A25, Exynos 1280) e Adreno 613/619 são GPUs de
  // entrada: com bloom + AA + muitas luzes a batalha fica lenta, então no 'auto'
  // elas caem no preset econômico (o jogador pode subir manualmente nas opções).
  const isWeakGpu = isSoftwareGl || isWeakMobileGpu(rendererName);
  const isMidGpu =
    !isWeakGpu &&
    /Mali-G(6[0-5]|7[1-8])|Adreno\s*\(TM\)?\s*(618|620|630|640|642|650|660)|Apple A1[0-4]/i.test(
      rendererName
    );
  const isFlagshipGpu =
    !isSoftwareGl &&
    !isWeakGpu &&
    /Adreno\s*\(TM\)?\s*(7\d\d|8\d\d)|Immortalis|Mali-G7(1[05]|2\d)|Apple M|RTX|GTX|Radeon|ARC /i.test(
      rendererName
    );

  let tier: ResolvedGraphicsTier;
  if (isFlagshipGpu && cores >= 8 && !isSoftwareGl) {
    // Gama alta (ex.: S25 Ultra/Adreno 8xx): high mesmo se o navegador
    // esconder deviceMemory — a suposição de 3 GB derrubava o aparelho
    // forte para o modo leve. GPU fraca (A25) continua no eco abaixo.
    tier = 'high';
  } else if (isSoftwareGl || isWeakGpu || (isMobile && (deviceMemoryGb <= 3 || cores <= 4))) {
    tier = 'mobile_eco';
  } else if (isMobile) {
    // Mid-range Android phones (4GB–6GB RAM or mid GPUs) default to Medium; flagship Androids to Balanced/High
    if (isFlagshipGpu && deviceMemoryGb >= 6 && cores >= 8 && !isAndroid) {
      tier = 'high';
    } else if (isFlagshipGpu && deviceMemoryGb >= 8 && cores >= 8) {
      tier = 'high';
    } else if (deviceMemoryGb <= 4 || isMidGpu) {
      tier = 'balanced';
    } else {
      tier = 'balanced';
    }
  } else {
    tier = cores >= 4 && deviceMemoryGb >= 4 && !isWeakGpu ? 'high' : 'balanced';
  }

  const isLowEndMobile = isMobile && tier === 'mobile_eco';
  const maxRecommendedDpr =
    tier === 'mobile_eco' ? 0.8 : tier === 'balanced' ? (isMobile ? 1.1 : 1.25) : isMobile ? 1.35 : 2.0;
  const vfxBudgetScale = tier === 'mobile_eco' ? 0.3 : tier === 'balanced' ? 0.7 : 1.0;

  cachedHardwareProfile = {
    tier,
    isSoftwareGl,
    isMobile,
    isLowEndMobile,
    rendererName,
    cores,
    deviceMemoryGb,
    screenPixels,
    maxRecommendedDpr,
    vfxBudgetScale,
  };
  return cachedHardwareProfile;
}

/**
 * Probes WebGL hardware capability once per browser session and caches the result,
 * avoiding extra throwaway WebGL context allocations on screen/modal mounts.
 */
export function isSoftwareWebGL(): boolean {
  return probeDeviceHardware().isSoftwareGl;
}

export function detectDeviceHardwareTier(): DeviceHardwareProfile {
  return probeDeviceHardware();
}

/** Eco efetivo: manual ou 'auto' em aparelho fraco (vale p/ motor/HUD, não só cena 3D). */
export function isEcoPerformanceMode(mode: GraphicsSettingMode | undefined | null): boolean {
  return resolvePerformancePreset(mode) === 'mobile_eco';
}

export function resolvePerformancePreset(
  mode: GraphicsSettingMode | undefined | null
): ResolvedGraphicsTier {
  if (mode === 'mobile_eco' || mode === 'balanced' || mode === 'high') {
    return mode;
  }
  return probeDeviceHardware().tier;
}
