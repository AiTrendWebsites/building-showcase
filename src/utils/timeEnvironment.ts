import * as THREE from 'three';

export type TimePreset = 'morning' | 'afternoon' | 'evening' | 'night';

export interface TimePresetMeta {
  id: TimePreset;
  label: string;
  hour: number;
}

export const TIME_PRESETS: TimePresetMeta[] = [
  { id: 'morning', label: 'Morning', hour: 8.0 },
  { id: 'afternoon', label: 'Afternoon', hour: 14.0 },
  { id: 'evening', label: 'Evening', hour: 19.1 },
  { id: 'night', label: 'Night', hour: 22.0 },
];

export function getTimePresetFromHour(hour: number): TimePreset {
  if (hour < 11.2) return 'morning';
  if (hour < 16.5) return 'afternoon';
  if (hour < 20.2) return 'evening';
  return 'night';
}

interface EnvKeyframe {
  hour: number;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  cloudLit: string;
  cloudShadow: string;
  sunGlowColor: string;
  sunGlowUv: [number, number];
  sunGlowStrength: number;
  sunPos: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  fillColor: string;
  fillIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  envIntensity: number;
  fogColor: string;
  waterReflect: string;
  waterFallback: string;
  shimmerColor: string;
  shimmerOpacity: number;
  slabColor: string;
  travertineColor: string;
  slabMidColor: string;
  slabFarColor: string;
  podiumMidColor: string;
  lawnNearColor: string;
  lawnFarColor: string;
  dusk: number;
  interiorGlow: number;
  lobbyGlow: number;
  crownGlow: number;
  streetlampStrength: number;
  palmEmissive: number;
  bloomIntensity: number;
  exposure: number;
}

const KEYFRAMES: EnvKeyframe[] = [
  // === MORNING (8:00 AM — Rose-gold sunrise, soft pale azure sky, crisp cool mist) ===
  {
    hour: 8.0,
    skyZenith: '#386ca8',
    skyMid: '#7eaad4',
    skyHorizon: '#f2cab0',
    cloudLit: '#ffeede',
    cloudShadow: '#8ea2bc',
    sunGlowColor: '#ffd4a6',
    sunGlowUv: [0.22, 0.24],
    sunGlowStrength: 0.72,
    sunPos: [-32, 18, 28],
    sunColor: '#ffe0c0',
    sunIntensity: 1.55,
    fillColor: '#b8d4f0',
    fillIntensity: 0.56,
    ambientColor: '#f0e2da',
    ambientIntensity: 0.62,
    hemiSky: '#a8cbe8',
    hemiGround: '#594b42',
    hemiIntensity: 0.68,
    envIntensity: 0.94,
    fogColor: '#d8c9c2',
    waterReflect: '#8fa6bd',
    waterFallback: '#3d79a6',
    shimmerColor: '#ffdcb4',
    shimmerOpacity: 0.20,
    slabColor: '#f2ece6',
    travertineColor: '#e2d4c2',
    slabMidColor: '#ddd2c8',
    slabFarColor: '#c8c4c2',
    podiumMidColor: '#c4b8aa',
    lawnNearColor: '#365838',
    lawnFarColor: '#2e4a36',
    dusk: 0.16,
    interiorGlow: 0.22,
    lobbyGlow: 0.72,
    crownGlow: 0.65,
    streetlampStrength: 0.35,
    palmEmissive: 0.24,
    bloomIntensity: 0.22,
    exposure: 1.02,
  },
  // === AFTERNOON (2:00 PM — Bright sunlit coastal cerulean blue, crystal white slabs) ===
  {
    hour: 14.0,
    skyZenith: '#1e69b8',
    skyMid: '#4c9ce0',
    skyHorizon: '#c2def2',
    cloudLit: '#fcfdff',
    cloudShadow: '#9dbbd9',
    sunGlowColor: '#fff6e4',
    sunGlowUv: [0.56, 0.44],
    sunGlowStrength: 0.38,
    sunPos: [20, 42, 34],
    sunColor: '#fffaf0',
    sunIntensity: 1.95,
    fillColor: '#c4e0f8',
    fillIntensity: 0.62,
    ambientColor: '#e8f3ff',
    ambientIntensity: 0.72,
    hemiSky: '#98ccf5',
    hemiGround: '#325a82',
    hemiIntensity: 0.80,
    envIntensity: 1.08,
    fogColor: '#b8d9ef',
    waterReflect: '#80a8ca',
    waterFallback: '#1d74bc',
    shimmerColor: '#eef6ff',
    shimmerOpacity: 0.12,
    slabColor: '#f4f6f8',
    travertineColor: '#e2d9cb',
    slabMidColor: '#e2e6eb',
    slabFarColor: '#cad6e2',
    podiumMidColor: '#cac1b4',
    lawnNearColor: '#38623d',
    lawnFarColor: '#2e5138',
    dusk: 0.0,
    interiorGlow: 0.08,
    lobbyGlow: 0.50,
    crownGlow: 0.42,
    streetlampStrength: 0.05,
    palmEmissive: 0.28,
    bloomIntensity: 0.18,
    exposure: 1.04,
  },
  // === EVENING / BLUE HOUR (7:06 PM — Cobalt-cerulean twilight sky & glowing amber lobby matching reference) ===
  {
    hour: 19.1,
    skyZenith: '#0b3a82',
    skyMid: '#1557ad',
    skyHorizon: '#2974c4',
    cloudLit: '#4b86cf',
    cloudShadow: '#0d316d',
    sunGlowColor: '#5ea0ea',
    sunGlowUv: [0.56, 0.22],
    sunGlowStrength: 0.24,
    sunPos: [30, 18, 28],
    sunColor: '#a6ccfa',
    sunIntensity: 1.24,
    fillColor: '#4c88d1',
    fillIntensity: 0.48,
    ambientColor: '#9ab9e6',
    ambientIntensity: 0.46,
    hemiSky: '#2c6ec2',
    hemiGround: '#1a273c',
    hemiIntensity: 0.62,
    envIntensity: 0.80,
    fogColor: '#1e5ba6',
    waterReflect: '#5a97de',
    waterFallback: '#1d64b8',
    shimmerColor: '#ffc266',
    shimmerOpacity: 0.42,
    slabColor: '#dce6f2',
    travertineColor: '#d0c2ae',
    slabMidColor: '#90a4c2',
    slabFarColor: '#5c7ca8',
    podiumMidColor: '#7a7572',
    lawnNearColor: '#182f22',
    lawnFarColor: '#13251e',
    dusk: 0.68,
    interiorGlow: 0.68,
    lobbyGlow: 1.18,
    crownGlow: 1.28,
    streetlampStrength: 1.0,
    palmEmissive: 0.20,
    bloomIntensity: 0.44,
    exposure: 1.0,
  },
  // === NIGHT (10:00 PM — Deep velvet sapphire night, moonlit clouds & radiant amber city) ===
  {
    hour: 22.0,
    skyZenith: '#050c1f',
    skyMid: '#0b1c3a',
    skyHorizon: '#183054',
    cloudLit: '#4b638a',
    cloudShadow: '#0d1a33',
    sunGlowColor: '#8eb4e6',
    sunGlowUv: [0.30, 0.56],
    sunGlowStrength: 0.28,
    sunPos: [-18, 30, 26],
    sunColor: '#94b8ea',
    sunIntensity: 0.68,
    fillColor: '#3d5c8a',
    fillIntensity: 0.34,
    ambientColor: '#1d2d4a',
    ambientIntensity: 0.34,
    hemiSky: '#21365e',
    hemiGround: '#161b28',
    hemiIntensity: 0.42,
    envIntensity: 0.48,
    fogColor: '#11223d',
    waterReflect: '#45628c',
    waterFallback: '#0f2342',
    shimmerColor: '#ffbe6a',
    shimmerOpacity: 0.48,
    slabColor: '#b0b8c6',
    travertineColor: '#a69884',
    slabMidColor: '#5c6a80',
    slabFarColor: '#2d3b52',
    podiumMidColor: '#484546',
    lawnNearColor: '#162820',
    lawnFarColor: '#111f1b',
    dusk: 1.0,
    interiorGlow: 1.0,
    lobbyGlow: 1.15,
    crownGlow: 1.75,
    streetlampStrength: 1.35,
    palmEmissive: 0.14,
    bloomIntensity: 0.52,
    exposure: 0.96,
  },
];

export interface TimeEnvironmentState {
  preset: TimePreset;
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  cloudLit: THREE.Color;
  cloudShadow: THREE.Color;
  sunGlowColor: THREE.Color;
  sunGlowUv: [number, number];
  sunGlowStrength: number;
  sunPos: [number, number, number];
  sunColor: THREE.Color;
  sunIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  envIntensity: number;
  fogColor: THREE.Color;
  waterReflect: THREE.Color;
  waterFallback: THREE.Color;
  shimmerColor: THREE.Color;
  shimmerOpacity: number;
  slabColor: THREE.Color;
  travertineColor: THREE.Color;
  slabMidColor: THREE.Color;
  slabFarColor: THREE.Color;
  podiumMidColor: THREE.Color;
  lawnNearColor: THREE.Color;
  lawnFarColor: THREE.Color;
  dusk: number;
  interiorGlow: number;
  lobbyGlow: number;
  crownGlow: number;
  streetlampStrength: number;
  palmEmissive: number;
  bloomIntensity: number;
  exposure: number;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(a: string, b: string, t: number): THREE.Color {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

/** Smoothly sample the complete lighting environment for any hour (6.0–23.0). */
export function evaluateTimeEnvironment(hour: number): TimeEnvironmentState {
  const h = Math.max(6, Math.min(23, hour));
  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];
  let t = 0;

  if (h <= KEYFRAMES[0].hour) {
    k0 = k1 = KEYFRAMES[0];
    t = 0;
  } else if (h >= KEYFRAMES[KEYFRAMES.length - 1].hour) {
    k0 = k1 = KEYFRAMES[KEYFRAMES.length - 1];
    t = 0;
  } else {
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        const raw = (h - k0.hour) / (k1.hour - k0.hour);
        t = raw * raw * (3 - 2 * raw); // smoothstep easing across periods
        break;
      }
    }
  }

  return {
    preset: getTimePresetFromHour(h),
    skyZenith: lerpHex(k0.skyZenith, k1.skyZenith, t),
    skyMid: lerpHex(k0.skyMid, k1.skyMid, t),
    skyHorizon: lerpHex(k0.skyHorizon, k1.skyHorizon, t),
    cloudLit: lerpHex(k0.cloudLit, k1.cloudLit, t),
    cloudShadow: lerpHex(k0.cloudShadow, k1.cloudShadow, t),
    sunGlowColor: lerpHex(k0.sunGlowColor, k1.sunGlowColor, t),
    sunGlowUv: [
      lerpNum(k0.sunGlowUv[0], k1.sunGlowUv[0], t),
      lerpNum(k0.sunGlowUv[1], k1.sunGlowUv[1], t),
    ],
    sunGlowStrength: lerpNum(k0.sunGlowStrength, k1.sunGlowStrength, t),
    sunPos: [
      lerpNum(k0.sunPos[0], k1.sunPos[0], t),
      lerpNum(k0.sunPos[1], k1.sunPos[1], t),
      lerpNum(k0.sunPos[2], k1.sunPos[2], t),
    ],
    sunColor: lerpHex(k0.sunColor, k1.sunColor, t),
    sunIntensity: lerpNum(k0.sunIntensity, k1.sunIntensity, t),
    fillColor: lerpHex(k0.fillColor, k1.fillColor, t),
    fillIntensity: lerpNum(k0.fillIntensity, k1.fillIntensity, t),
    ambientColor: lerpHex(k0.ambientColor, k1.ambientColor, t),
    ambientIntensity: lerpNum(k0.ambientIntensity, k1.ambientIntensity, t),
    hemiSky: lerpHex(k0.hemiSky, k1.hemiSky, t),
    hemiGround: lerpHex(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity: lerpNum(k0.hemiIntensity, k1.hemiIntensity, t),
    envIntensity: lerpNum(k0.envIntensity, k1.envIntensity, t),
    fogColor: lerpHex(k0.fogColor, k1.fogColor, t),
    waterReflect: lerpHex(k0.waterReflect, k1.waterReflect, t),
    waterFallback: lerpHex(k0.waterFallback, k1.waterFallback, t),
    shimmerColor: lerpHex(k0.shimmerColor, k1.shimmerColor, t),
    shimmerOpacity: lerpNum(k0.shimmerOpacity, k1.shimmerOpacity, t),
    slabColor: lerpHex(k0.slabColor, k1.slabColor, t),
    travertineColor: lerpHex(k0.travertineColor, k1.travertineColor, t),
    slabMidColor: lerpHex(k0.slabMidColor, k1.slabMidColor, t),
    slabFarColor: lerpHex(k0.slabFarColor, k1.slabFarColor, t),
    podiumMidColor: lerpHex(k0.podiumMidColor, k1.podiumMidColor, t),
    lawnNearColor: lerpHex(k0.lawnNearColor, k1.lawnNearColor, t),
    lawnFarColor: lerpHex(k0.lawnFarColor, k1.lawnFarColor, t),
    dusk: lerpNum(k0.dusk, k1.dusk, t),
    interiorGlow: lerpNum(k0.interiorGlow, k1.interiorGlow, t),
    lobbyGlow: lerpNum(k0.lobbyGlow, k1.lobbyGlow, t),
    crownGlow: lerpNum(k0.crownGlow, k1.crownGlow, t),
    streetlampStrength: lerpNum(k0.streetlampStrength, k1.streetlampStrength, t),
    palmEmissive: lerpNum(k0.palmEmissive, k1.palmEmissive, t),
    bloomIntensity: lerpNum(k0.bloomIntensity, k1.bloomIntensity, t),
    exposure: lerpNum(k0.exposure, k1.exposure, t),
  };
}
