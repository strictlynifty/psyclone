/**
 * Compute kernel registry — **P5-03**.
 * Every entry lists a WebGL2 fragment fallback path (C7).
 */

export interface ComputeKernelDesc {
  readonly id: string;
  readonly wgslPath: string;
  readonly webgl2FragPath: string;
  /** Desktop-only if no viable fragment fallback (must explain when disabled). */
  readonly desktopOnly: boolean;
  readonly disabledReason?: string;
}

export const COMPUTE_KERNELS: readonly ComputeKernelDesc[] = [
  {
    id: 'gaussian',
    wgslPath: 'shaders/compute/gaussian.wgsl',
    webgl2FragPath: 'shaders/compute/gaussian.frag.glsl',
    desktopOnly: false,
  },
];

/** Prefer WebGPU compute when available; else fragment fallback; never silent no-op. */
export function selectKernelPath(
  kernelId: string,
  webgpuCompute: boolean,
): { mode: 'compute' | 'fragment' | 'disabled'; path: string; reason?: string } {
  const k = COMPUTE_KERNELS.find((x) => x.id === kernelId);
  if (!k) {
    return { mode: 'disabled', path: '', reason: `unknown kernel ${kernelId}` };
  }
  if (webgpuCompute) {
    return { mode: 'compute', path: k.wgslPath };
  }
  if (k.desktopOnly) {
    return {
      mode: 'disabled',
      path: '',
      reason: k.disabledReason ?? 'compute-only path disabled without WebGPU',
    };
  }
  return { mode: 'fragment', path: k.webgl2FragPath };
}
