let cachedSoftwareWebGL: boolean | null = null;

/**
 * Probes WebGL hardware capability once per browser session and caches the result,
 * avoiding extra throwaway WebGL context allocations on screen/modal mounts.
 */
export function isSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) {
    return cachedSoftwareWebGL;
  }
  if (typeof document === 'undefined') {
    cachedSoftwareWebGL = false;
    return cachedSoftwareWebGL;
  }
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
      cachedSoftwareWebGL = true;
      return cachedSoftwareWebGL;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererInfo = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareWebGL = /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(
      rendererInfo
    );
    return cachedSoftwareWebGL;
  } catch {
    cachedSoftwareWebGL = true;
    return cachedSoftwareWebGL;
  }
}
