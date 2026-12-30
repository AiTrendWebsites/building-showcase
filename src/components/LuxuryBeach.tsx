import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TimeEnvironmentState } from '../utils/timeEnvironment';
import {
  createPalmCrownGeometry,
  createPalmTrunkGeometry,
  createPlanterShrubGeometry,
  getTreeTextureBundle,
} from '../utils/photorealisticTrees';
import { useQualityProfile } from '../utils/adaptiveQuality';

const NOOP_RAYCAST = () => null;

function seededRand(seed: number): () => number {
  let s = Math.floor(seed * 7919) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Organic curving Dubai Harbour shoreline depth Z for any X across the beachfront. */
export function getBeachShoreZ(x: number): number {
  return 22.8 + Math.sin(x * 0.068 + 0.4) * 2.1 + Math.cos(x * 0.145 - 0.6) * 1.15;
}

/** Smooth vertical sand elevation Y sloping from the boardwalk (z=6.15) into the shallow bay. */
export function getBeachHeight(x: number, z: number): number {
  const shoreZ = getBeachShoreZ(x);
  const backZ = 6.0;
  const t = (z - backZ) / (shoreZ - backZ);
  if (t <= 0) return 0.40;
  // Gentle soft dune crest right along the flanks near the promenade, rolling smoothly down to y=0 at shore
  const flankMound = Math.min(1, Math.max(0, (Math.abs(x) - 5.5) / 10.0)) * Math.exp(-Math.pow((t - 0.16) * 4.5, 2)) * 0.24;
  const slope = 0.40 * Math.pow(Math.max(0, 1 - t), 1.32);
  const underwater = t > 1 ? -(t - 1) * 0.42 : 0;
  return slope + flankMound + underwater + Math.sin(x * 0.22 + z * 0.35) * 0.025 * Math.max(0, 1 - Math.abs(t - 0.4));
}

function hash2PeriodicInt(ix: number, iy: number, px: number, py: number, seed: number): number {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u: number, v: number, px: number, py: number, seed: number): number {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2PeriodicInt(x0, y0, px, py, seed);
  const n10 = hash2PeriodicInt(x0 + 1, y0, px, py, seed);
  const n01 = hash2PeriodicInt(x0, y0 + 1, px, py, seed);
  const n11 = hash2PeriodicInt(x0 + 1, y0 + 1, px, py, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function buildSandTextures(): { albedo: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);
  const cData = colImg.data;

  const height = new Float32Array(size * size);
  const rand = seededRand(3089);

  // 1. Seamless sinuous asymmetrical wind-blown ripple heightfield + micro coral/quartz grain
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Low-frequency organic drift & wind-direction bend (zero uniform horizontal stripes!)
      const warpA = (periodicNoise(u, v, 4, 4, 101) - 0.5) * 2.1;
      const warpB = (periodicNoise(u, v, 8, 8, 211) - 0.5) * 0.85;
      const crossFade = periodicNoise(u + 0.37, v + 0.19, 6, 4, 307);

      // Asymmetrical wind-blown ripple profile (gentle windward rise, sharper leeward slip-face)
      const phaseA = (v * 18.0 + u * 1.0 + warpA * 0.42 + warpB * 0.25) * twoPi;
      const rippleA =
        Math.sin(phaseA) * 0.62 +
        Math.sin(phaseA * 2.0 - 0.58) * 0.24 +
        Math.sin(phaseA * 3.0 - 1.1) * 0.07;

      // Bifurcating secondary ripple family blending organically across wind pockets
      const phaseB = (v * 20.0 - u * 1.0 + warpA * 0.55 - warpB * 0.32 + 1.3) * twoPi;
      const rippleB =
        Math.sin(phaseB) * 0.58 +
        Math.sin(phaseB * 2.0 - 0.52) * 0.22;

      const mixB = crossFade * crossFade * (3 - 2 * crossFade);
      const ripple = rippleA * (1 - mixB * 0.48) + rippleB * (mixB * 0.48);

      // Subtle broad dune undulation + medium mineral bump + fine sand grain micro-relief
      const macro = (periodicNoise(u, v, 4, 4, 419) - 0.5) * 0.38;
      const clump = (periodicNoise(u, v, 32, 32, 521) - 0.5) * 0.14;
      const grain = (rand() - 0.5) * 0.16;

      // Envelope softens ripples naturally in sheltered pockets
      const env = 0.58 + 0.42 * periodicNoise(u + 0.61, v + 0.28, 4, 4, 613);
      const hVal = 0.5 + ripple * 0.26 * env + macro * 0.22 + clump + grain;
      height[rowOff + x] = hVal;

      // Warm ivory-champagne coastal coral sand albedo with sunlit crests & slightly warmer amber troughs
      const tone = ripple * 0.085 * env + macro * 0.07 + clump * 0.05;
      let r = 222 + tone * 195 + grain * 52;
      let g = 199 + tone * 182 + grain * 46;
      let b = 165 + tone * 160 + grain * 38;

      // Occasional warm peach coral & cool pale quartz speckle per pixel
      const spark = rand();
      if (spark > 0.94) {
        r += 18;
        g += 15;
        b += 12;
      } else if (spark < 0.06) {
        r -= 24;
        g -= 22;
        b -= 18;
      }

      const idx = (rowOff + x) * 4;
      cData[idx] = r < 0 ? 0 : r > 255 ? 255 : r;
      cData[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      cData[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      cData[idx + 3] = 255;
    }
  }

  // 2. Soft seamless wind-drift hollows & subtle footstep impressions
  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 18 + rand() * 34;
    const ry = 12 + rand() * 20;
    const rot = rand() * Math.PI;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const depth = (i % 3 === 0 ? 0.14 : -0.18) * (0.65 + rand() * 0.55);
    const rad = Math.ceil(Math.max(rx, ry));

    for (let dy = -rad; dy <= rad; dy++) {
      const py = ((Math.floor(cy) + dy) % size + size) % size;
      const rowOff = py * size;
      for (let dx = -rad; dx <= rad; dx++) {
        const lx = dx * cosR + dy * sinR;
        const ly = -dx * sinR + dy * cosR;
        const d2 = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
        if (d2 >= 1) continue;
        const fall = (1 - d2) * (1 - d2);
        const px = ((Math.floor(cx) + dx) % size + size) % size;
        height[rowOff + px] += depth * fall;
        const idx = (rowOff + px) * 4;
        const shade = depth < 0 ? -8 * fall : 5 * fall;
        cData[idx] = Math.max(0, Math.min(255, cData[idx] + shade));
        cData[idx + 1] = Math.max(0, Math.min(255, cData[idx + 1] + shade * 0.94));
        cData[idx + 2] = Math.max(0, Math.min(255, cData[idx + 2] + shade * 0.85));
      }
    }
  }

  colCtx.putImageData(colImg, 0, 0);

  // 3. Multi-scale quartz grains, coral flecks, crushed shell fragments & sparse tiny seagrass specks
  for (let i = 0; i < 42000; i++) {
    const px = Math.floor(rand() * size);
    const py = Math.floor(rand() * size);
    const roll = rand();
    const gs = roll > 0.92 ? 2.2 : roll > 0.65 ? 1.5 : 1.0;

    if (roll > 0.80) {
      colCtx.fillStyle = `rgba(255, 248, 234, ${0.28 + rand() * 0.24})`;
    } else if (roll > 0.56) {
      colCtx.fillStyle = `rgba(226, 194, 160, ${0.26 + rand() * 0.22})`;
    } else if (roll > 0.34) {
      // Soft peach-pink crushed coral grain
      colCtx.fillStyle = `rgba(214, 178, 148, ${0.24 + rand() * 0.20})`;
    } else if (roll > 0.14) {
      colCtx.fillStyle = `rgba(170, 140, 102, ${0.24 + rand() * 0.20})`;
    } else {
      // Tiny dark granite/shell mineral fleck
      colCtx.fillStyle = `rgba(98, 78, 56, ${0.26 + rand() * 0.22})`;
    }
    colCtx.fillRect(px, py, gs, gs);
    height[py * size + px] += (roll > 0.56 ? 0.045 : -0.02);
  }

  // Scattered crushed pearlescent shell fragments (with matching height micro-bump)
  for (let i = 0; i < 950; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const len = 2.0 + rand() * 4.5;
    const wid = 1.0 + rand() * 2.2;
    const ang = rand() * Math.PI * 2;
    const tone = rand();
    colCtx.save();
    colCtx.translate(sx, sy);
    colCtx.rotate(ang);
    colCtx.fillStyle =
      tone > 0.55
        ? 'rgba(246, 240, 228, 0.72)'
        : tone > 0.25
          ? 'rgba(228, 208, 192, 0.65)'
          : 'rgba(186, 168, 146, 0.62)';
    colCtx.beginPath();
    colCtx.ellipse(0, 0, len, wid, 0, 0, twoPi);
    colCtx.fill();
    colCtx.restore();

    const ix = Math.floor(sx) % size;
    const iy = Math.floor(sy) % size;
    height[iy * size + ix] += 0.16;
  }

  // Sparse delicate dried seagrass / coastal wrack flecks
  for (let i = 0; i < 240; i++) {
    const wx = rand() * size;
    const wy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 4 + rand() * 9;
    colCtx.strokeStyle = rand() > 0.45 ? 'rgba(118, 102, 72, 0.46)' : 'rgba(84, 78, 54, 0.42)';
    colCtx.lineWidth = 0.8 + rand() * 0.7;
    colCtx.beginPath();
    colCtx.moveTo(wx, wy);
    colCtx.lineTo(wx + Math.cos(ang) * len, wy + Math.sin(ang) * len);
    colCtx.stroke();
  }

  // 4. Seamless Sobel tangent-space normal map (OpenGL +Y up matching CanvasTexture flipY = true)
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const normCtx = normCanvas.getContext('2d')!;
  const normImg = normCtx.createImageData(size, size);
  const nData = normImg.data;
  const strength = 3.8;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    const rM = ym * size;
    const r0 = y * size;
    const rP = yp * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = height[rM + xm];
      const tc = height[rM + x];
      const tr = height[rM + xp];
      const ml = height[r0 + xm];
      const mr = height[r0 + xp];
      const bl = height[rP + xm];
      const bc = height[rP + x];
      const br = height[rP + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 0.25 * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 0.25 * strength;

      let nx = -dx;
      let ny = dy;
      let nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (r0 + x) * 4;
      nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;
    }
  }
  normCtx.putImageData(normImg, 0, 0);

  const albedo = new THREE.CanvasTexture(colCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;
  albedo.needsUpdate = true;

  const normal = new THREE.CanvasTexture(normCanvas);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  normal.anisotropy = 8;
  normal.needsUpdate = true;

  return { albedo, normal };
}

const BEACH_SAND_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vShoreDist;
  attribute float aShoreDist;

  void main() {
    vUv = uv;
    vShoreDist = aShoreDist;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BEACH_SAND_FRAG = /* glsl */ `
  uniform sampler2D uSandMap;
  uniform sampler2D uSandNormalMap;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyZenith;
  uniform float uDusk;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vShoreDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.17);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 geomN = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Damp wet tidal sand band + live incoming/receding swash sheet (synced with SURF_FOAM_FRAG)
    // Note: -vShoreDist is positive inland (0 at shoreline, +5m up on beach)
    // Broad parallel-to-shore wave phase (no linear X term -> zero diagonal stripes!)
    float wavePhase = sin(vWorldPos.x * 0.042 + 0.35) * 0.14 + sin(vWorldPos.x * 0.095 - 0.8) * 0.065;
    float swashA = fract(uTime * 0.22 + wavePhase);
    float swashB = fract(uTime * 0.22 + 0.5 + wavePhase * 0.85 + 0.16);
    float reachA = 0.45 + sin(swashA * 3.14159265) * 3.1;
    float reachB = 0.35 + sin(swashB * 3.14159265) * 2.7;
    float liveEdge = max(reachA, reachB) + sin(uTime * 1.4 + vWorldPos.x * 0.12) * 0.45;
    float persistentDamp = 1.0 - smoothstep(0.6, 5.2, -vShoreDist);
    float liveWet = 1.0 - smoothstep(liveEdge - 0.85, liveEdge + 0.65, -vShoreDist);
    float wetness = max(persistentDamp * 0.72, liveWet);

    // Dual-scale world-metric albedo & normal sampling (rotated 29 deg to kill all tiling!)
    mat2 rot29 = mat2(0.8746, -0.4848, 0.4848, 0.8746);
    vec2 uvA = vec2(vWorldPos.x * 0.155, vWorldPos.z * 0.21);
    vec2 uvB = rot29 * (vWorldPos.xz * 0.072) + vec2(0.37, 0.71);
    float blendMask = vnoise(vWorldPos.xz * 0.11 + vec2(2.3, -1.7));

    vec3 sandA = texture2D(uSandMap, uvA).rgb;
    vec3 sandB = texture2D(uSandMap, uvB).rgb;
    vec3 sandTex = mix(sandA, sandB, 0.34 + 0.28 * blendMask);

    // Gentle organic tonal patchiness & soft dune wind-drift warmth
    float macro = vnoise(vWorldPos.xz * 0.065) * 0.6 + vnoise(vWorldPos.xz * 0.19 + 4.1) * 0.4;
    vec3 drySand = sandTex * mix(0.89, 1.08, macro);

    // Subtle crushed-shell & dried seagrass high-tide wrack line along the curved max-tide mark
    float tideCurve = 3.55 + sin(vWorldPos.x * 0.21 + 1.1) * 0.42 + cos(vWorldPos.x * 0.53) * 0.22;
    float tideDist = -vShoreDist - tideCurve;
    float wrackBand = exp(-tideDist * tideDist * 3.8);
    float wrackPatch = smoothstep(0.34, 0.74, vnoise(vec2(vWorldPos.x * 0.85, vWorldPos.z * 1.4)));
    float shellCell = hash21(floor(vWorldPos.xz * 34.0));
    float shellBit = step(0.86, shellCell) * wrackBand * wrackPatch;
    float kelpBit = step(0.84, hash21(floor(vWorldPos.xz * 24.0 + 7.3))) * wrackBand * wrackPatch;
    drySand = mix(drySand, vec3(0.46, 0.40, 0.29), kelpBit * 0.52);
    drySand = mix(drySand, vec3(0.92, 0.86, 0.77), shellBit * 0.62);

    // Perturb world normal with dual-scale Sobel sand ripple & grain normal (smoothed in wet swash!)
    vec3 tnA = texture2D(uSandNormalMap, uvA).rgb * 2.0 - 1.0;
    vec3 tnB = texture2D(uSandNormalMap, uvB).rgb * 2.0 - 1.0;
    // Rotate secondary tangent XY back into world-aligned tangent space
    vec2 tnBrot = mat2(0.8746, 0.4848, -0.4848, 0.8746) * tnB.xy;
    float normalAmp = mix(1.05, 0.24, clamp(wetness * 0.92, 0.0, 1.0));
    vec2 tnXY = (tnA.xy * 0.68 + tnBrot * 0.42) * normalAmp;
    vec3 tn = normalize(vec3(tnXY.x, tnXY.y, 1.0));
    vec3 T = normalize(vec3(1.0, 0.0, 0.0) - geomN * geomN.x);
    vec3 B = normalize(cross(T, geomN));
    vec3 N = normalize(T * tn.x + B * tn.y + geomN * tn.z);

    // Darker, richer warm wet coastal sand contrasting cleanly against dry ivory dunes
    vec3 wetSand = drySand * vec3(0.42, 0.35, 0.27);
    vec3 baseCol = mix(drySand, wetSand, clamp(wetness * 0.95, 0.0, 0.96));

    // Dynamic Morning / Afternoon / Evening / Night directional + hemisphere sky lighting raking across ripples!
    float NdotL = max(0.0, dot(N, L));
    float baseNdotL = max(0.0, dot(geomN, L));
    float rippleRelief = mix(baseNdotL, NdotL, mix(0.95, 0.45, wetness));
    float up = N.y * 0.5 + 0.5;
    vec3 hemiLight = mix(uSkyHorizon * 0.40, uSkyZenith * 0.50 + uSkyHorizon * 0.50, up);
    vec3 directLight = uSunColor * rippleRelief * mix(1.12, 0.30, uDusk);
    vec3 ambientFill = mix(hemiLight * 0.46, vec3(0.065, 0.105, 0.21), uDusk);
    vec3 lit = baseCol * (ambientFill + directLight + vec3(0.09) * (1.0 - uDusk));

    // Subtle view-dependent micro-quartz sun glints on sunlit dry coral sand (zero static noise!)
    vec3 H = normalize(L + V);
    vec2 qCellA = floor(vWorldPos.xz * 42.0);
    vec2 qCellB = floor(vWorldPos.xz * 78.0 + 13.7);
    float qMaskA = hash21(qCellA);
    float qMaskB = hash21(qCellB);
    vec3 qNormA = normalize(N + vec3((qMaskA - 0.5) * 0.72, 0.2, (hash21(qCellA + 5.1) - 0.5) * 0.72));
    vec3 qNormB = normalize(N + vec3((qMaskB - 0.5) * 0.65, 0.2, (hash21(qCellB + 9.4) - 0.5) * 0.65));
    float glintA = pow(max(0.0, dot(qNormA, H)), 140.0) * smoothstep(0.89, 0.99, qMaskA);
    float glintB = pow(max(0.0, dot(qNormB, H)), 165.0) * smoothstep(0.91, 0.995, qMaskB);
    float dryMask = (1.0 - clamp(wetness * 1.15, 0.0, 1.0)) * (1.0 - uDusk * 0.85);
    lit += uSunColor * (glintA + glintB * 0.8) * 1.15 * dryMask;

    // Glossy wet tidal sand specular + subtle sky/horizon Fresnel reflection sheen
    float filmGlint = smoothstep(liveEdge - 1.4, liveEdge + 0.25, -vShoreDist) * (1.0 - smoothstep(liveEdge + 0.25, liveEdge + 1.8, -vShoreDist));
    float fresnel = pow(1.0 - max(0.0, dot(N, V)), 4.0);
    float spec = pow(max(0.0, dot(N, H)), mix(38.0, 18.0, filmGlint)) * (wetness + filmGlint * 0.45);
    lit += uSunColor * spec * mix(0.72, 0.24, uDusk);
    lit += mix(uSkyHorizon, uSunColor, 0.28) * fresnel * wetness * mix(0.28, 0.14, uDusk);
    lit += mix(uSkyHorizon, vec3(0.88, 0.94, 0.98), 0.35) * filmGlint * mix(0.14, 0.04, uDusk);

    // Subtle warm lobby light spill illuminating the dry sand near the center hero promenade
    float centerGlow = exp(-pow(vWorldPos.x * 0.09, 2.0)) * exp(-pow((vWorldPos.z - 8.5) * 0.14, 2.0));
    lit += vec3(1.0, 0.74, 0.42) * centerGlow * (0.06 + uDusk * 0.22);

    // Fade gently beneath shallow water past the shoreline
    float submerge = smoothstep(0.0, 3.8, vShoreDist);
    vec3 shallowTint = mix(vec3(0.10, 0.44, 0.52), vec3(0.03, 0.08, 0.16), uDusk);
    lit = mix(lit, shallowTint, submerge * 0.78);

    gl_FragColor = vec4(lit, 1.0);
  }
`;

const SURF_FOAM_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying float vShoreDist;
  attribute float aShoreDist;

  void main() {
    vShoreDist = aShoreDist;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SURF_FOAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDusk;
  uniform vec3 uSunColor;
  uniform vec3 uSkyHorizon;
  varying vec3 vWorldPos;
  varying float vShoreDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Broad organic wave sets rolling nearly PARALLEL to the curved shoreline (zero diagonal stripes!)
    float xWarp = fbm(vec2(vWorldPos.x * 0.15 - uTime * 0.035, vShoreDist * 0.09 + uTime * 0.08)) * 2.2 - 1.1;
    float wavePhase = sin(vWorldPos.x * 0.042 + 0.35) * 0.14 + sin(vWorldPos.x * 0.095 - 0.8) * 0.065;

    // Two staggered rolling surf cycles so an outer swell builds as the inner swash rushes & recedes
    float cycA = fract(uTime * 0.22 + wavePhase);
    float cycB = fract(uTime * 0.22 + 0.5 + wavePhase * 0.85 + 0.16);

    // Slight deceleration curve as waves shoal into shallow sand
    float progA = 1.0 - pow(1.0 - cycA, 1.35);
    float progB = 1.0 - pow(1.0 - cycB, 1.35);
    float frontA = mix(9.6, -1.65, progA) + xWarp * 0.72;
    float frontB = mix(9.6, -1.35, progB) + xWarp * 0.64;

    // Smooth birth offshore, crisp breaking swell near shore, silky fade upon receding
    float envA = smoothstep(0.0, 0.14, cycA) * smoothstep(1.0, 0.74, cycA);
    float envB = smoothstep(0.0, 0.14, cycB) * smoothstep(1.0, 0.74, cycB);

    // Drifting lacy seafoam FBM & fine trailing bubbles creating broken natural crests along shore
    float lacy = fbm(vec2(vWorldPos.x * 0.68 + uTime * 0.07, vShoreDist * 1.30 + uTime * 0.58));
    float fineBubbles = fbm(vec2(vWorldPos.x * 2.1 - uTime * 0.06, vShoreDist * 2.6 + uTime * 0.85));
    float crestGate = smoothstep(0.28, 0.66, fbm(vec2(vWorldPos.x * 0.11 + 3.2, vShoreDist * 0.12 - uTime * 0.08)));
    float breakup = smoothstep(0.32, 0.74, lacy * 0.72 + fineBubbles * 0.56);

    // Leading rolling lip + trailing frothy whitewater apron behind each wave front
    float dA = vShoreDist - frontA;
    float dB = vShoreDist - frontB;
    float lipA = exp(-pow(dA * 1.85, 2.0)) * mix(0.45, 1.0, crestGate);
    float trailA = (dA > 0.0 ? exp(-dA * 0.72) : exp(dA * 2.8)) * smoothstep(0.26, 0.70, lacy);
    float waveA = (lipA * (0.65 + lacy * 0.60) + trailA * 0.48) * envA;

    float lipB = exp(-pow(dB * 1.78, 2.0)) * mix(0.45, 1.0, 1.0 - crestGate * 0.5);
    float trailB = (dB > 0.0 ? exp(-dB * 0.76) : exp(dB * 2.6)) * smoothstep(0.28, 0.72, fineBubbles);
    float waveB = (lipB * (0.62 + fineBubbles * 0.54) + trailB * 0.44) * envB;

    // Steady shoreline lapping swash kiss dancing cleanly along the wet sand edge
    float swashLine = -0.35 + sin(uTime * 1.4 + vWorldPos.x * 0.12 + xWarp * 0.45) * 0.82;
    float swashFoam = exp(-pow((vShoreDist - swashLine) * 1.48, 2.0)) * (0.44 + breakup * 0.58);

    // Crystal emerald-turquoise shallow water apron fading softly into reflective bay
    float shallowsMask = smoothstep(-2.4 + xWarp * 0.35, 0.85, vShoreDist) * (1.0 - smoothstep(3.6, 11.2, vShoreDist));
    vec3 dayTurquoise = mix(vec3(0.15, 0.60, 0.67), vec3(0.10, 0.43, 0.64), smoothstep(0.0, 9.5, vShoreDist));
    // Subtle sunlit swell shading behind rolling wave fronts for 3D motion readability
    float swellLift = clamp(lipA * envA + lipB * envB * 0.85, 0.0, 1.0);
    dayTurquoise = mix(dayTurquoise * 0.90, dayTurquoise * 1.22 + vec3(0.04, 0.08, 0.08), swellLift * 0.60);
    vec3 nightWater = mix(vec3(0.04, 0.11, 0.20), vec3(0.03, 0.07, 0.15), smoothstep(0.0, 9.5, vShoreDist));
    vec3 waterCol = mix(dayTurquoise, nightWater, uDusk * 0.92);
    waterCol += uSkyHorizon * mix(0.12, 0.04, uDusk);

    float foamRaw = max(max(waveA, waveB), swashFoam * 0.68);
    float foamMask = clamp(foamRaw * mix(0.48, 1.12, breakup), 0.0, 1.0);

    // Physically dim moonlit slate foam at night so shoreline blends naturally instead of glowing neon
    vec3 dayFoam = vec3(0.95, 0.97, 0.99);
    vec3 nightFoam = vec3(0.20, 0.28, 0.40) + uSunColor * 0.10;
    vec3 foamColor = mix(dayFoam, nightFoam, uDusk * 0.90);
    vec3 col = mix(waterCol, foamColor, foamMask);

    float alpha = clamp(shallowsMask * mix(0.62, 0.38, uDusk) + foamMask * mix(0.84, 0.24, uDusk), 0.0, 0.92);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

interface BeachPalmPlacement {
  x: number;
  z: number;
  scale: number;
  seed: number;
}

/** Lush organic coastal date-palm groves stepping out onto the sandy beach (leaving center sightline open!). */
const BEACH_PALMS: BeachPalmPlacement[] = [
  // Far-left beach grove
  { x: -42.5, z: 9.2, scale: 1.12, seed: 101 },
  { x: -38.2, z: 12.6, scale: 1.02, seed: 102 },
  { x: -30.5, z: 8.6, scale: 1.16, seed: 103 },
  { x: -27.2, z: 13.4, scale: 0.98, seed: 104 },
  { x: -20.4, z: 10.2, scale: 1.08, seed: 105 },
  { x: -16.8, z: 13.8, scale: 1.04, seed: 106 },
  // Hero flanking beach groves (frames main tower cleanly while preserving center entrance!)
  { x: -14.8, z: 8.6, scale: 1.18, seed: 107 },
  { x: -11.4, z: 11.4, scale: 1.06, seed: 108 },
  { x: -8.6, z: 14.2, scale: 0.96, seed: 109 },
  { x: 8.8, z: 14.0, scale: 0.98, seed: 110 },
  { x: 11.8, z: 11.2, scale: 1.08, seed: 111 },
  { x: 15.2, z: 8.8, scale: 1.18, seed: 112 },
  // Right beach grove
  { x: 17.6, z: 13.6, scale: 1.02, seed: 113 },
  { x: 21.8, z: 9.6, scale: 1.10, seed: 114 },
  { x: 29.2, z: 13.2, scale: 1.00, seed: 115 },
  { x: 33.4, z: 8.8, scale: 1.14, seed: 116 },
  { x: 37.8, z: 12.2, scale: 1.04, seed: 117 },
  { x: 43.2, z: 9.4, scale: 1.12, seed: 118 },
];

export const LuxuryBeach: React.FC<{
  env: TimeEnvironmentState;
}> = ({ env }) => {
  const quality = useQualityProfile();
  const treeTextures = useMemo(() => getTreeTextureBundle(), []);
  const sandTextures = useMemo(() => buildSandTextures(), []);
  const crownRefs = useRef<(THREE.Group | null)[]>([]);

  // Curved sloped beach terrain BufferGeometry + matching surf/foam overlay ribbon
  const { beachGeom, surfGeom } = useMemo(() => {
    const segX = 128;
    const segZ = 28;
    const minX = -80;
    const maxX = 80;
    const minZ = 5.95;

    // 1. Sloped sandy beach geometry
    const bPos: number[] = [];
    const bUv: number[] = [];
    const bShore: number[] = [];
    const bIdx: number[] = [];

    for (let iz = 0; iz <= segZ; iz++) {
      const v = iz / segZ;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const x = minX + (maxX - minX) * u;
        const shoreZ = getBeachShoreZ(x);
        const maxZ = shoreZ + 5.0; // extend slightly under water for seamless depth fade
        const z = minZ + (maxZ - minZ) * v;
        const y = getBeachHeight(x, z);
        bPos.push(x, y, z);
        bUv.push(u, v);
        bShore.push(z - shoreZ);
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * (segX + 1) + ix;
        const b = a + segX + 1;
        bIdx.push(a, b, a + 1);
        bIdx.push(b, b + 1, a + 1);
      }
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2));
    bg.setAttribute('aShoreDist', new THREE.Float32BufferAttribute(bShore, 1));
    bg.setIndex(bIdx);
    bg.computeVertexNormals();

    // 2. Animated surf foam & translucent emerald shallows ribbon floating just above bay water (y = 0.055)
    const sSegZ = 14;
    const sPos: number[] = [];
    const sShore: number[] = [];
    const sIdx: number[] = [];
    for (let iz = 0; iz <= sSegZ; iz++) {
      const v = iz / sSegZ;
      const offset = -2.6 + v * 13.8; // -2.6m dry swash -> +11.2m shallow turquoise bay
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const x = minX + (maxX - minX) * u;
        const shoreZ = getBeachShoreZ(x);
        const z = shoreZ + offset;
        const sandY = getBeachHeight(x, z);
        // Hug slightly above the sloped wet sand & bay water without z-fighting
        const y = Math.max(0.048, sandY + 0.032);
        sPos.push(x, y, z);
        sShore.push(offset);
      }
    }
    for (let iz = 0; iz < sSegZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * (segX + 1) + ix;
        const b = a + segX + 1;
        sIdx.push(a, b, a + 1);
        sIdx.push(b, b + 1, a + 1);
      }
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    sg.setAttribute('aShoreDist', new THREE.Float32BufferAttribute(sShore, 1));
    sg.setIndex(sIdx);
    sg.computeVertexNormals();

    return { beachGeom: bg, surfGeom: sg };
  }, []);

  // Shared botanical geometries & materials for extra beach palms + dune grasses/shrubs + coastal boulders
  const assets = useMemo(() => {
    const crowns = [
      createPalmCrownGeometry(3.2),
      createPalmCrownGeometry(5.4),
      createPalmCrownGeometry(7.6),
      createPalmCrownGeometry(9.8),
    ];
    const shrubGeom = createPlanterShrubGeometry(12.3);
    const trunks = BEACH_PALMS.map((p) => {
      const leanX = Math.sin(p.seed * 1.93) * 0.42;
      const leanZ = 0.22 + Math.cos(p.seed * 1.47) * 0.16; // gentle lean seaward toward the sun!
      const h = 3.85 + (p.seed % 4) * 0.36;
      return { geom: createPalmTrunkGeometry(p.seed, h, leanX, leanZ), leanX, leanZ, h };
    });

    const beachMat = new THREE.ShaderMaterial({
      uniforms: {
        uSandMap: { value: sandTextures.albedo },
        uSandNormalMap: { value: sandTextures.normal },
        uSunColor: { value: new THREE.Color('#ffc98c') },
        uSunDir: { value: new THREE.Vector3(24, 18, 28) },
        uSkyHorizon: { value: new THREE.Color('#d99e76') },
        uSkyZenith: { value: new THREE.Color('#18427d') },
        uDusk: { value: 0.55 },
        uTime: { value: 0 },
      },
      vertexShader: BEACH_SAND_VERT,
      fragmentShader: BEACH_SAND_FRAG,
    });

    const surfMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDusk: { value: 0.55 },
        uSunColor: { value: new THREE.Color('#ffc98c') },
        uSkyHorizon: { value: new THREE.Color('#d99e76') },
      },
      vertexShader: SURF_FOAM_VERT,
      fragmentShader: SURF_FOAM_FRAG,
      transparent: true,
      depthWrite: false,
    });

    const palmTrunkMat = new THREE.MeshStandardMaterial({
      color: '#f2eae0',
      map: treeTextures.palmBarkColor,
      bumpMap: treeTextures.palmBarkBump,
      bumpScale: 0.085,
      emissive: '#3a2c1e',
      emissiveIntensity: 0.08,
      roughness: 0.90,
    });
    const windUniforms = {
      uWindTime: { value: 0 },
    };
    const palmFrondMat = new THREE.MeshStandardMaterial({
      color: '#f4f8ee',
      map: treeTextures.palmFrondColor,
      alphaMap: treeTextures.palmFrondAlpha,
      alphaTest: 0.38,
      vertexColors: true,
      emissive: '#4d5d28',
      emissiveIntensity: 0.18,
      roughness: 0.48,
      side: THREE.DoubleSide,
    });
    // Per-vertex coastal sea-breeze flutter: outer palm frond & dune grass tips ripple while roots (uv.y = 0) stay pinned
    palmFrondMat.customProgramCacheKey = () => 'luxury-beach-palm-wind-v1';
    palmFrondMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniforms.uWindTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uWindTime;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float wTip = smoothstep(0.06, 1.0, uv.y);
          float wFlex = wTip * wTip;
          float instPhase = modelMatrix[3].x * 0.43 + modelMatrix[3].z * 0.31;
          float gust = 0.72 + 0.28 * sin(uWindTime * 0.58 + instPhase * 0.65);
          float sway = sin(uWindTime * 1.95 + instPhase + position.x * 1.15 + position.z * 0.95);
          float flutter = sin(uWindTime * 4.5 + instPhase * 1.7 + uv.x * 5.2 + uv.y * 6.8) * 0.34;
          float bob = cos(uWindTime * 2.25 + instPhase * 0.8 + position.z * 0.85);
          transformed.x += (0.045 + sway * 0.165 + flutter * 0.085) * wFlex * gust;
          transformed.z += (sway * 0.115 - flutter * 0.065) * wFlex * gust;
          transformed.y += (bob * 0.11 + flutter * 0.045) * wFlex * gust;
          `
        );
    };
    const palmBootMat = new THREE.MeshStandardMaterial({
      color: '#5a4330',
      bumpMap: treeTextures.palmBarkBump,
      bumpScale: 0.10,
      roughness: 0.96,
    });
    const palmDateMat = new THREE.MeshStandardMaterial({
      color: '#a87734',
      roughness: 0.68,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#aba090',
      roughness: 0.92,
      metalness: 0.02,
    });

    // Soft radial contact shadow decal grounding every palm, boulder & shrub firmly into the sand
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 64;
    aoCanvas.height = 64;
    const aoCtx = aoCanvas.getContext('2d')!;
    const aoGrad = aoCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
    aoGrad.addColorStop(0.0, 'rgba(32, 24, 16, 0.56)');
    aoGrad.addColorStop(0.45, 'rgba(38, 28, 18, 0.24)');
    aoGrad.addColorStop(1.0, 'rgba(40, 30, 20, 0.0)');
    aoCtx.fillStyle = aoGrad;
    aoCtx.fillRect(0, 0, 64, 64);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    aoTex.needsUpdate = true;
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
    });

    return {
      crowns,
      shrubGeom,
      trunks,
      beachMat,
      surfMat,
      palmTrunkMat,
      palmFrondMat,
      windUniforms,
      palmBootMat,
      palmDateMat,
      rockMat,
      aoTex,
      contactShadowMat,
    };
  }, [sandTextures, treeTextures]);

  // Decorative coastal dune grasses & smooth limestone beach boulders
  const { shrubs, boulders } = useMemo(() => {
    const rand = seededRand(4411);
    const shrubList: { x: number; y: number; z: number; s: number; rot: number }[] = [];
    // Lush grass tufts around palm bases & soft beach dune edge (leaving center beach walk open)
    for (const p of BEACH_PALMS) {
      for (let k = 0; k < 2; k++) {
        const sx = p.x + (rand() - 0.5) * 2.6;
        const sz = Math.max(6.4, Math.min(getBeachShoreZ(sx) - 4.0, p.z + (rand() - 0.5) * 2.2));
        shrubList.push({
          x: sx,
          y: getBeachHeight(sx, sz) - 0.04,
          z: sz,
          s: 0.72 + rand() * 0.46,
          rot: rand() * Math.PI * 2,
        });
      }
    }
    const rockList: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
    const rockSpots = [-36.0, -29.0, -18.5, -13.0, 13.6, 19.2, 27.6, 35.4];
    for (const rx of rockSpots) {
      const rz = 8.4 + rand() * 4.5;
      rockList.push({
        x: rx,
        y: getBeachHeight(rx, rz) - 0.08,
        z: rz,
        sx: 0.65 + rand() * 0.65,
        sy: 0.28 + rand() * 0.26,
        sz: 0.55 + rand() * 0.55,
        rot: rand() * Math.PI * 2,
      });
    }
    return { shrubs: shrubList, boulders: rockList };
  }, []);

  // Sync dynamic Morning / Afternoon / Evening / Night environment colors
  useEffect(() => {
    assets.beachMat.uniforms.uSunColor.value.copy(env.sunColor);
    assets.beachMat.uniforms.uSunDir.value.set(env.sunPos[0], env.sunPos[1], env.sunPos[2]);
    assets.beachMat.uniforms.uSkyHorizon.value.copy(env.skyHorizon);
    assets.beachMat.uniforms.uSkyZenith.value.copy(env.skyZenith);
    assets.beachMat.uniforms.uDusk.value = env.dusk;

    assets.surfMat.uniforms.uDusk.value = env.dusk;
    assets.surfMat.uniforms.uSunColor.value.copy(env.sunColor);
    assets.surfMat.uniforms.uSkyHorizon.value.copy(env.skyHorizon);

    assets.palmFrondMat.emissive.set(env.dusk > 0.45 ? '#594820' : '#4a612c');
    assets.palmFrondMat.emissiveIntensity = env.dusk > 0.45 ? 0.14 + env.dusk * 0.08 : 0.18;
    assets.palmTrunkMat.emissiveIntensity = env.dusk > 0.45 ? 0.16 : 0.05;
    assets.rockMat.color.copy(env.travertineColor).multiplyScalar(0.84);
  }, [assets, env]);

  useEffect(() => {
    return () => {
      beachGeom.dispose();
      surfGeom.dispose();
      sandTextures.albedo.dispose();
      sandTextures.normal.dispose();
      assets.crowns.forEach((g) => g.dispose());
      assets.shrubGeom.dispose();
      assets.trunks.forEach((t) => t.geom.dispose());
      assets.beachMat.dispose();
      assets.surfMat.dispose();
      assets.palmTrunkMat.dispose();
      assets.palmFrondMat.dispose();
      assets.palmBootMat.dispose();
      assets.palmDateMat.dispose();
      assets.rockMat.dispose();
      assets.aoTex.dispose();
      assets.contactShadowMat.dispose();
    };
  }, [beachGeom, surfGeom, sandTextures, assets]);

  useFrame((state) => {
    if (quality.reducedMotion) return;
    const t = state.clock.elapsedTime;
    assets.beachMat.uniforms.uTime.value = t;
    assets.surfMat.uniforms.uTime.value = t;
    assets.windUniforms.uWindTime.value = t;
    crownRefs.current.forEach((grp, idx) => {
      if (!grp) return;
      const p = BEACH_PALMS[idx];
      const baseYaw = (p.seed * 2.13) % (Math.PI * 2);
      const phase = idx * 0.89 + 0.4;
      const gust = 0.68 + 0.32 * Math.sin(t * 0.42 + phase * 0.6);
      grp.rotation.z =
        (Math.sin(t * 0.92 + phase) * 0.048 + Math.sin(t * 2.05 + phase * 1.6) * 0.020) * gust;
      grp.rotation.x =
        (Math.cos(t * 0.68 + phase * 1.2) * 0.036 + Math.sin(t * 1.65 + phase * 0.8) * 0.014) * gust;
      grp.rotation.y =
        baseYaw + Math.sin(t * 0.56 + phase * 1.35) * 0.052 * gust;
    });
  });

  return (
    <group name="luxury-front-beach" raycast={NOOP_RAYCAST}>
      {/* === 1. CURVED GOLDEN-IVORY COASTAL BEACH SAND === */}
      <mesh geometry={beachGeom} material={assets.beachMat} receiveShadow raycast={NOOP_RAYCAST} />

      {/* === 2. ANIMATED TURQUOISE SHALLOWS & FROTHY SURF FOAM === */}
      <mesh geometry={surfGeom} material={assets.surfMat} renderOrder={2} raycast={NOOP_RAYCAST} />

      {/* === 3. SMOOTH ROUNDED COASTAL LIMESTONE BOULDERS === */}
      {boulders.map((r, i) => (
        <group key={`rock-${i}`} position={[r.x, r.y, r.z]} raycast={NOOP_RAYCAST}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]} material={assets.contactShadowMat} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[r.sx * 2.8, r.sz * 2.6]} />
          </mesh>
          <mesh
            scale={[r.sx, r.sy, r.sz]}
            rotation={[0, r.rot, 0]}
            material={assets.rockMat}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <dodecahedronGeometry args={[1, 1]} />
          </mesh>
        </group>
      ))}

      {/* === 4. LUSH COASTAL DUNE GRASS & SHRUB CLUSTERS === */}
      {shrubs.map((sh, i) => (
        <group key={`shrub-${i}`} position={[sh.x, sh.y, sh.z]} raycast={NOOP_RAYCAST}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} material={assets.contactShadowMat} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[sh.s * 1.9, sh.s * 1.8]} />
          </mesh>
          <mesh
            geometry={assets.shrubGeom}
            scale={[sh.s, sh.s * 0.85, sh.s]}
            rotation={[0, sh.rot, 0]}
            material={assets.palmFrondMat}
            raycast={NOOP_RAYCAST}
          />
        </group>
      ))}

      {/* === 5. 18 EXTRA BEACH DATE PALMS STEPPING OUT ONTO THE SAND === */}
      {BEACH_PALMS.map((p, i) => {
        const y = getBeachHeight(p.x, p.z) - 0.10;
        const tr = assets.trunks[i];
        return (
          <group key={`bpalm-${i}`} position={[p.x, y, p.z]} scale={p.scale} raycast={NOOP_RAYCAST}>
            {/* Soft contact shadow anchoring palm trunk firmly into beach sand */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.18, 0.12, 0.08]} material={assets.contactShadowMat} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[3.2, 2.2]} />
            </mesh>
            <mesh
              geometry={tr.geom}
              material={assets.palmTrunkMat}
              castShadow
              receiveShadow
              raycast={NOOP_RAYCAST}
            />
            <group position={[tr.leanX, tr.h - 0.06, tr.leanZ]} raycast={NOOP_RAYCAST}>
              <mesh position={[0, -0.06, 0]} material={assets.palmBootMat} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.23, 0.14, 0.38, 10]} />
              </mesh>
              <mesh position={[0, 0.08, 0]} material={assets.palmBootMat} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.17, 0.24, 0.24, 10]} />
              </mesh>
              {[0, 1, 2].map((di) => {
                const ang = di * 2.1 + p.seed;
                return (
                  <mesh
                    key={di}
                    position={[Math.cos(ang) * 0.22, -0.18, Math.sin(ang) * 0.22]}
                    scale={[0.11, 0.22, 0.11]}
                    material={assets.palmDateMat}
                    raycast={NOOP_RAYCAST}
                  >
                    <icosahedronGeometry args={[1, 0]} />
                  </mesh>
                );
              })}
              <group
                ref={(el) => {
                  crownRefs.current[i] = el;
                }}
                position={[0, 0.12, 0]}
                rotation={[0, (p.seed * 2.13) % (Math.PI * 2), 0]}
                raycast={NOOP_RAYCAST}
              >
                <mesh
                  geometry={assets.crowns[i % assets.crowns.length]}
                  material={assets.palmFrondMat}
                  castShadow
                  receiveShadow
                  raycast={NOOP_RAYCAST}
                />
              </group>
            </group>
          </group>
        );
      })}
    </group>
  );
};
