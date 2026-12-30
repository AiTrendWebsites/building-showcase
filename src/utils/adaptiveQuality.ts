import { useEffect, useState } from 'react';

export type QualityTier = 'high' | 'medium' | 'low';

export interface QualityProfile {
  tier: QualityTier;
  dpr: [number, number];
  shadowMapSize: number;
  enableReflector: boolean;
  reflectorRes: number;
  enableVolumetrics: boolean;
  enablePostFX: boolean;
  enableMotionBlur: boolean;
  multisampling: number;
  particleCount: number;
  reducedMotion: boolean;
  isMobile: boolean;
}

interface GpuProbeResult {
  renderer: string;
  isSoftware: boolean;
  isDiscrete: boolean;
  isWeakIntegrated: boolean;
}

let cachedGpuProbe: GpuProbeResult | null = null;

function probeGpu(): GpuProbeResult {
  if (cachedGpuProbe) return cachedGpuProbe;

  if (typeof document === 'undefined') {
    cachedGpuProbe = {
      renderer: 'ssr',
      isSoftware: false,
      isDiscrete: false,
      isWeakIntegrated: false,
    };
    return cachedGpuProbe;
  }

  let renderer = '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(
        dbg
          ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''
          : gl.getParameter(gl.RENDERER) || ''
      );
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    renderer = '';
  }

  const isSoftware =
    /swiftshader|llvmpipe|softpipe|software|mesa offscreen|basic render driver/i.test(
      renderer
    );
  const isDiscrete =
    !isSoftware &&
    /nvidia|geforce|rtx|gtx|quadro|radeon\s?(rx|pro|vii)|amd\s?radeon|arc\s?a\d|apple\s?m[1-9]\s?(pro|max|ultra)/i.test(
      renderer
    );
  const isWeakIntegrated =
    !isSoftware &&
    !isDiscrete &&
    /intel.*(hd|uhd)\s?[3-6]\d\d|mali-[gt]?[3-7]\d|adreno\s?[3-5]\d\d|powervr/i.test(
      renderer
    );

  cachedGpuProbe = { renderer, isSoftware, isDiscrete, isWeakIntegrated };
  return cachedGpuProbe;
}

function getReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

export function getQualityProfile(): QualityProfile {
  const isMobile = getIsMobile();
  const reducedMotion = getReducedMotion();

  if (typeof navigator === 'undefined') {
    return {
      tier: 'medium',
      dpr: [1, 1.5],
      shadowMapSize: 1024,
      enableReflector: true,
      reflectorRes: 512,
      enableVolumetrics: true,
      enablePostFX: true,
      enableMotionBlur: !reducedMotion,
      multisampling: 0,
      particleCount: 70,
      reducedMotion,
      isMobile,
    };
  }

  const cores = navigator.hardwareConcurrency || 4;
  const deviceMemory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  const lowMemory = deviceMemory !== undefined && deviceMemory <= 4;
  const highMemory = deviceMemory === undefined || deviceMemory >= 8;
  const gpu = probeGpu();

  // Software rasterizer (e.g. SwiftShader): keep all visual techniques enabled
  // at balanced resolution with zero MSAA FBO overhead for smooth frame pacing.
  if (gpu.isSoftware) {
    return {
      tier: 'medium',
      dpr: [1, 1.5],
      shadowMapSize: 1024,
      enableReflector: true,
      reflectorRes: isMobile ? 256 : 512,
      enableVolumetrics: true,
      enablePostFX: true,
      enableMotionBlur: false,
      multisampling: 0,
      particleCount: isMobile ? 40 : 64,
      reducedMotion,
      isMobile,
    };
  }

  if (isMobile) {
    const lowEndMobile = gpu.isWeakIntegrated || cores <= 4 || lowMemory;
    if (lowEndMobile) {
      return {
        tier: 'low',
        dpr: [1, 1.25],
        shadowMapSize: 512,
        enableReflector: false,
        reflectorRes: 256,
        enableVolumetrics: false,
        enablePostFX: true,
        enableMotionBlur: false,
        multisampling: 0,
        particleCount: 28,
        reducedMotion,
        isMobile: true,
      };
    }

    return {
      tier: 'medium',
      dpr: [1, 1.5],
      shadowMapSize: 1024,
      enableReflector: true,
      reflectorRes: 256,
      enableVolumetrics: true,
      enablePostFX: true,
      enableMotionBlur: false,
      multisampling: 0,
      particleCount: 44,
      reducedMotion,
      isMobile: true,
    };
  }

  // Reserve DPR 2.0 + MSAA + 2048 shadows strictly for confirmed discrete/pro GPUs
  if (gpu.isDiscrete) {
    return {
      tier: 'high',
      dpr: [1, 2],
      shadowMapSize: 2048,
      enableReflector: true,
      reflectorRes: 1024,
      enableVolumetrics: true,
      enablePostFX: true,
      enableMotionBlur: !reducedMotion,
      multisampling: 2,
      particleCount: 96,
      reducedMotion,
      isMobile: false,
    };
  }

  if (gpu.isWeakIntegrated || cores <= 2 || (deviceMemory !== undefined && deviceMemory <= 2)) {
    return {
      tier: 'low',
      dpr: [1, 1.25],
      shadowMapSize: 1024,
      enableReflector: false,
      reflectorRes: 256,
      enableVolumetrics: false,
      enablePostFX: true,
      enableMotionBlur: false,
      multisampling: 0,
      particleCount: 32,
      reducedMotion,
      isMobile: false,
    };
  }

  return {
    tier: 'medium',
    dpr: [1, 1.5],
    shadowMapSize: 1024,
    enableReflector: true,
    reflectorRes: 512,
    enableVolumetrics: true,
    enablePostFX: true,
    enableMotionBlur: !reducedMotion,
    multisampling: 0,
    particleCount: highMemory && cores >= 8 ? 76 : 64,
    reducedMotion,
    isMobile: false,
  };
}

function profilesEqual(a: QualityProfile, b: QualityProfile): boolean {
  return (
    a.tier === b.tier &&
    a.dpr[0] === b.dpr[0] &&
    a.dpr[1] === b.dpr[1] &&
    a.shadowMapSize === b.shadowMapSize &&
    a.enableReflector === b.enableReflector &&
    a.reflectorRes === b.reflectorRes &&
    a.enableVolumetrics === b.enableVolumetrics &&
    a.enablePostFX === b.enablePostFX &&
    a.enableMotionBlur === b.enableMotionBlur &&
    a.multisampling === b.multisampling &&
    a.particleCount === b.particleCount &&
    a.reducedMotion === b.reducedMotion &&
    a.isMobile === b.isMobile
  );
}

export function useQualityProfile(): QualityProfile {
  const [profile, setProfile] = useState<QualityProfile>(() =>
    getQualityProfile()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const sync = () => {
      const next = getQualityProfile();
      setProfile((prev) => (profilesEqual(prev, next) ? prev : next));
    };

    const mediaQuery = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

    let rafId = 0;
    const onResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(sync);
    };

    window.addEventListener('resize', onResize, { passive: true });
    if (mediaQuery) {
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', sync);
      } else {
        mediaQuery.addListener(sync);
      }
    }

    sync();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (mediaQuery) {
        if (mediaQuery.removeEventListener) {
          mediaQuery.removeEventListener('change', sync);
        } else {
          mediaQuery.removeListener(sync);
        }
      }
    };
  }, []);

  return profile;
}
