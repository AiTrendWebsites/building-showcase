import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { FLOOR_MAX, FLOOR_MIN } from '../data/units';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { getProceduralTextures } from '../utils/proceduralTextures';
import { useQualityProfile } from '../utils/adaptiveQuality';
import {
  createApartmentInteriorAtlas,
  createBalconyGlassMaterial,
  createCurtainWallMaterial,
  createLobbyGlassMaterial,
} from '../utils/architecturalGlass';
import { CityBackdrop } from './CityBackdrop';
import { evaluateTimeEnvironment } from '../utils/timeEnvironment';
import {
  createBroadleafCrownGeometry,
  createPalmCrownGeometry,
  createPalmTrunkGeometry,
  createPlanterShrubGeometry,
  getTreeTextureBundle,
} from '../utils/photorealisticTrees';

/**
 * Shared architectural constants aligned with scene camera & cutaway system
 */
const TOTAL_FLOORS = 31;
const PODIUM_TOP = 3.6;
const FLOOR_H = 0.88;
const TOWER_W = 14.2;
const TOWER_D = 7.4;

// Stable references so MeshReflectorMaterial never reallocates FBOs on floor hover
const REFLECTOR_BLUR: [number, number] = [140, 50];
const WATER_NORMAL_SCALE = new THREE.Vector2(0.85, 1.05);
const WATER_FALLBACK_NORMAL_SCALE = new THREE.Vector2(0.95, 1.15);
const SEAWALL_NORMAL_SCALE = new THREE.Vector2(0.45, 0.45);
const COPING_NORMAL_SCALE = new THREE.Vector2(0.22, 0.22);
const STONE_NORMAL_SCALE = new THREE.Vector2(0.26, 0.26);
const SLAB_NORMAL_SCALE = new THREE.Vector2(0.14, 0.14);
const WOOD_NORMAL_SCALE = new THREE.Vector2(0.28, 0.28);

export function getFloorCenterY(floor: number): number {
  return PODIUM_TOP + (floor - 1) * FLOOR_H + FLOOR_H * 0.5;
}

const NOOP_RAYCAST = () => null;

function createContactAOTexture(mode: 'linear' | 'rounded'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (mode === 'linear') {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.0, 'rgba(6, 12, 22, 0.50)');
    grad.addColorStop(0.28, 'rgba(8, 16, 30, 0.24)');
    grad.addColorStop(0.65, 'rgba(10, 22, 38, 0.08)');
    grad.addColorStop(1.0, 'rgba(10, 22, 38, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.save();
    ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
    ctx.scale(1.0, canvas.height / canvas.width);
    const rad = canvas.width * 0.5;
    const grad = ctx.createRadialGradient(0, 0, rad * 0.18, 0, 0, rad);
    grad.addColorStop(0.0, 'rgba(5, 10, 18, 0.56)');
    grad.addColorStop(0.55, 'rgba(8, 14, 24, 0.26)');
    grad.addColorStop(0.82, 'rgba(10, 18, 30, 0.07)');
    grad.addColorStop(1.0, 'rgba(10, 18, 30, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const HORIZON_HAZE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HORIZON_HAZE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDusk;
  uniform sampler2D uNoiseMap;
  varying vec2 vUv;

  void main() {
    float centerY = vUv.y - 0.46;
    float vFade = exp(-centerY * centerY * 14.0) * smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
    float hFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));

    vec2 nUvA = vec2(vUv.x * 2.2 + uTime * 0.008, vUv.y * 1.1);
    vec2 nUvB = vec2(vUv.x * 3.8 - uTime * 0.005, vUv.y * 1.6 + 0.37);
    float nA = texture2D(uNoiseMap, nUvA).r;
    float nB = texture2D(uNoiseMap, nUvB).r;
    float mist = mix(0.84, 1.12, (nA * 0.6 + nB * 0.4));

    vec3 dayMist = vec3(0.61, 0.77, 0.89);
    vec3 duskMist = vec3(0.16, 0.25, 0.42);
    vec3 warmCore = vec3(0.92, 0.74, 0.54);

    float centerGlow = exp(-pow((vUv.x - 0.5) * 3.0, 2.0)) * vFade;
    vec3 color = mix(dayMist, duskMist, uDusk * 0.84);
    color = mix(color, warmCore, centerGlow * (0.10 + uDusk * 0.18));

    float alpha = vFade * hFade * mist * mix(0.15, 0.12, uDusk);
    gl_FragColor = vec4(color, alpha);
  }
`;

// Translucent multi-directional Gerstner wave surface & lapping seawall foam overlay
const WAVE_SURFACE_VERT = /* glsl */ `
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vDistFromWall;
  varying float vWallSurge;

  void addGerstner(
    vec2 xz,
    vec2 dir,
    float k,
    float amp,
    float steepness,
    float speed,
    float weight,
    inout vec3 offset,
    inout vec3 dPdx,
    inout vec3 dPdz
  ) {
    float a = amp * weight;
    float q = steepness / max(0.001, k * a * 6.0);
    float phase = dot(dir, xz) * k + uTime * speed;
    float s = sin(phase);
    float c = cos(phase);

    offset.x += q * a * dir.x * c;
    offset.y += a * s;
    offset.z += q * a * dir.y * c;

    float qaKs = q * a * k * s;
    float aKc = a * k * c;

    dPdx.x += -dir.x * dir.x * qaKs;
    dPdx.y += dir.x * aKc;
    dPdx.z += -dir.x * dir.y * qaKs;

    dPdz.x += -dir.x * dir.y * qaKs;
    dPdz.y += dir.y * aKc;
    dPdz.z += -dir.y * dir.y * qaKs;
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float distFromWall = max(0.0, wp.z - 6.28);
    // Keep seawall waterline gently lapping without ever overtopping coping (y=0.37)
    float wallDamp = mix(0.24, 1.0, smoothstep(0.0, 4.2, distFromWall));
    // Rebound chop strongest just off the seawall
    float reboundW = mix(1.0, 0.45, smoothstep(2.0, 26.0, distFromWall));
    // Gentle rhythmic vertical surge lapping directly against the limestone face
    float surge = sin(uTime * 1.65 + wp.x * 0.17) * 0.55
                + sin(uTime * 1.08 - wp.x * 0.29 + 1.3) * 0.45;
    float surgeLift = surge * 0.026 * (1.0 - smoothstep(0.0, 3.2, distFromWall));

    vec3 offset = vec3(0.0);
    vec3 dPdx = vec3(1.0, 0.0, 0.0);
    vec3 dPdz = vec3(0.0, 0.0, 1.0);

    vec2 xz = wp.xz;
    // 6 layered rolling coastal swells & counter-diagonal diamond chop
    addGerstner(xz, normalize(vec2(-0.18, -0.984)), 0.68, 0.082, 0.52, 2.05, wallDamp, offset, dPdx, dPdz);
    addGerstner(xz, normalize(vec2( 0.36, -0.933)), 0.98, 0.056, 0.44, 2.38, wallDamp, offset, dPdx, dPdz);
    addGerstner(xz, normalize(vec2(-0.62, -0.785)), 1.37, 0.038, 0.38, 2.68, wallDamp, offset, dPdx, dPdz);
    addGerstner(xz, normalize(vec2( 0.80, -0.600)), 1.80, 0.025, 0.32, 3.05, wallDamp, offset, dPdx, dPdz);
    addGerstner(xz, normalize(vec2( 0.12,  0.993)), 2.04, 0.020, 0.28, 2.45, wallDamp * reboundW, offset, dPdx, dPdz);
    addGerstner(xz, normalize(vec2(-0.48,  0.877)), 2.62, 0.014, 0.24, 3.25, wallDamp, offset, dPdx, dPdz);

    float baseHeight = mix(0.058, 0.132, smoothstep(0.0, 4.0, distFromWall));
    wp.x += offset.x;
    wp.z += offset.z;
    wp.y = max(0.018, baseHeight + offset.y + surgeLift);

    vWorldPos = wp.xyz;
    vNormal = normalize(cross(dPdz, dPdx));
    vCrest = clamp((offset.y / max(0.038, 0.165 * wallDamp)) * 0.5 + 0.5, 0.0, 1.0);
    vDistFromWall = distFromWall;
    vWallSurge = surge;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WAVE_SURFACE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDusk;
  uniform float uLobbyGlow;
  uniform sampler2D uNormalMap;
  uniform sampler2D uNoiseMap;
  uniform vec3 uDeepColor;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uShimmerColor;
  uniform vec3 uFogColor;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vDistFromWall;
  varying float vWallSurge;

  void main() {
    // Dual-scrolling capillary ripple normals for crisp diamond micro-chop
    vec2 uvA = vWorldPos.xz * 0.135 + vec2(uTime * 0.052, -uTime * 0.074);
    vec2 uvB = vWorldPos.xz * 0.225 + vec2(-uTime * 0.044, -uTime * 0.056) + vec2(0.37, 0.19);
    vec3 nA = texture2D(uNormalMap, uvA).rgb * 2.0 - 1.0;
    vec3 nB = texture2D(uNormalMap, uvB).rgb * 2.0 - 1.0;
    vec2 detailSlope = (nA.xy * 0.62 + nB.xy * 0.48);

    // Blend micro-ripples cleanly onto analytical Gerstner wave normal
    vec3 N = normalize(vec3(
      vNormal.x + detailSlope.x * 0.42,
      max(0.25, vNormal.y),
      vNormal.z + detailSlope.y * 0.56
    ));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    // Coastal grazing Fresnel sheen
    float fresnel = clamp(0.08 + 0.92 * pow(1.0 - ndv, 3.4), 0.0, 1.0);

    // Directional slope shading: wave faces toward camera catch bright sky sheen; backs sink into deep sapphire trough
    float slopeLit = smoothstep(-0.18, 0.24, N.z + detailSlope.y * 0.42);
    vec3 troughCol = uDeepColor * 0.36;
    vec3 skySheenCol = mix(uSkyMid, uSkyHorizon, 0.60);
    vec3 crestTint = mix(uSkyHorizon, vec3(0.88, 0.95, 1.0), 0.42 + (1.0 - uDusk) * 0.18);

    vec3 col = mix(troughCol, skySheenCol, clamp(fresnel * 0.62 + slopeLit * 0.46, 0.0, 1.0));
    col = mix(col, crestTint, smoothstep(0.46, 0.86, vCrest) * (0.28 + slopeLit * 0.52) * 0.64);

    // Sun/moon directional specular sparkle across rolling ripples (restrained below bloom blowout)
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float specBroad = pow(ndh, 30.0) * 0.38;
    float specCrisp = pow(ndh, 175.0) * 0.72;
    col += uSunColor * (specBroad + specCrisp) * mix(0.95, 0.55, uDusk);

    // Sparkling amber/gold lobby glints dancing over moving central wave facets
    float lobbyX = exp(-pow(vWorldPos.x / (9.8 + vDistFromWall * 0.16), 2.0));
    float lobbyZ = smoothstep(0.0, 1.1, vDistFromWall) * exp(-vDistFromWall * 0.056);
    float rippleFacet = smoothstep(0.06, 0.44, N.z * 0.72 + detailSlope.y * 0.55 + (vCrest - 0.5) * 0.55);
    float sparkGate = smoothstep(0.26, 0.84, sin(vWorldPos.z * 2.15 + uTime * 3.1 + nA.x * 4.5) * 0.5 + 0.5);
    float lobbySpark = lobbyX * lobbyZ * rippleFacet * (0.35 + 0.65 * sparkGate) * (0.30 + uLobbyGlow * 0.65);
    col += uShimmerColor * lobbySpark * 0.80;

    // Organic lacy noise breakup for crest whitecaps & seawall lapping foam
    vec2 fUvA = vWorldPos.xz * 0.24 + vec2(uTime * 0.045, -uTime * 0.082);
    vec2 fUvB = vWorldPos.xz * 0.42 + vec2(-uTime * 0.036, -uTime * 0.064);
    float foamN = texture2D(uNoiseMap, fUvA).r * 0.58 + texture2D(uNoiseMap, fUvB).r * 0.42;

    // Traveling pale-cyan/white wave-crest foam wisps on rolling crests (readable at 100% 1440x900)
    float crestMask = smoothstep(0.49, 0.80, vCrest + (detailSlope.y * 0.30)) * smoothstep(0.5, 2.8, vDistFromWall);
    float crestFoam = crestMask * smoothstep(0.36, 0.66, foamN) * 0.78;

    // Animated breathing seafoam surge lapping directly along the dark limestone seawall (z ≈ 6.28..8.5)
    float edgeWobble = 1.25
      + 0.55 * sin(vWorldPos.x * 0.34 + uTime * 1.65)
      + 0.38 * sin(vWorldPos.x * 0.78 - uTime * 1.22 + 1.4)
      + 0.42 * (foamN - 0.5)
      + vWallSurge * 0.32;
    float wallBand = 1.0 - smoothstep(max(0.14, edgeWobble - 0.42), edgeWobble + 0.68, vDistFromWall);
    float wallLace = smoothstep(0.28, 0.62, foamN + (1.0 - vDistFromWall * 0.38) * 0.36);
    float seawallFoam = wallBand * wallLace * 0.86;
    // Crisp luminous kissing rim right at the dark seawall waterline (z = 6.28..7.0)
    float wallRim = (1.0 - smoothstep(0.0, 0.72, vDistFromWall)) * (0.56 + 0.44 * vWallSurge) * 0.80;

    float foam = clamp(crestFoam + seawallFoam + wallRim, 0.0, 0.92);
    // Crisp pale-cyan / ice-white seafoam tinted subtly by ambient sky (harmonious across all 4 presets, below bloom blowout)
    vec3 foamCol = mix(vec3(0.84, 0.93, 1.0), uSkyHorizon, mix(0.10, 0.22, uDusk));
    col = mix(col, foamCol, foam);

    // Subtle aerial perspective blending distant water edges into scene fog
    float viewDist = length(cameraPosition - vWorldPos);
    float fogAmt = smoothstep(44.0, 96.0, viewDist) * 0.34;
    col = mix(col, uFogColor, fogAmt);

    // Edge fade so plane boundaries vanish seamlessly into the open bay reflector
    float xFade = 1.0 - smoothstep(40.0, 53.0, abs(vWorldPos.x));
    float zFade = 1.0 - smoothstep(46.0, 53.8, vWorldPos.z);

    // Translucent troughs reveal distorted planar mirror reflection; crests & lacy foam pop crisply
    float baseAlpha = mix(0.22, 0.60, clamp(fresnel * 0.46 + slopeLit * 0.40 + smoothstep(0.46, 0.88, vCrest) * 0.46, 0.0, 1.0));
    float alpha = clamp(max(baseAlpha, foam * 0.95), 0.0, 0.92) * xFade * zFade;

    gl_FragColor = vec4(col, alpha);
  }
`;

// Animated golden lobby reflection streak undulating organically with the bay waves
const SHIMMER_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHIMMER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uShimmerMap;
  uniform sampler2D uNoiseMap;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    // Horizontal wave-shear ripple distortion (stronger further into open bay)
    float spread = smoothstep(0.0, 0.85, 1.0 - vUv.y);
    float shear = sin(vUv.y * 42.0 + uTime * 2.55) * 0.018
                + sin(vUv.y * 23.0 - uTime * 1.85 + vUv.x * 5.0) * 0.012;
    vec2 sUv = vec2(vUv.x + shear * (0.45 + spread * 1.25), vUv.y);

    vec4 tex = texture2D(uShimmerMap, sUv);
    // Traveling horizontal wave bars pulsing across the golden reflection column
    float bandA = 0.5 + 0.5 * sin(vUv.y * 54.0 + uTime * 2.90);
    float bandB = 0.5 + 0.5 * sin(vUv.y * 31.0 - uTime * 1.95 + vUv.x * 9.0);
    float n = texture2D(uNoiseMap, vec2(vUv.x * 2.6 + uTime * 0.06, vUv.y * 4.4 + uTime * 0.09)).r;
    float pulse = mix(0.62, 1.28, bandA * 0.45 + bandB * 0.30 + n * 0.25);
    float breathe = 0.90 + 0.12 * sin(uTime * 1.35);

    vec3 col = tex.rgb * uColor * pulse * breathe;
    float alpha = tex.a * uOpacity * clamp(pulse * 0.92, 0.35, 1.18);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface TowerConfig {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  seed: number;
  dim: number;
  isHero?: boolean;
}

const COASTAL_TOWERS: TowerConfig[] = [
  { id: 'hero', x: 0.0, z: 0.0, w: TOWER_W, d: TOWER_D, floors: TOTAL_FLOORS, seed: 1.0, dim: 0.0, isHero: true },
];

interface SharedTowerMaterials {
  slab: THREE.MeshStandardMaterial;
  soffitDark: THREE.MeshStandardMaterial;
  travertine: THREE.MeshStandardMaterial;
  mullion: THREE.MeshStandardMaterial;
  handrail: THREE.MeshStandardMaterial;
  spigot: THREE.MeshStandardMaterial;
  divider: THREE.MeshStandardMaterial;
  teak: THREE.MeshStandardMaterial;
  crownGlow: THREE.MeshStandardMaterial;
  balconyGlass: THREE.ShaderMaterial;
  lobbyGlass: THREE.ShaderMaterial;
  palmTrunk: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  palmBoot: THREE.MeshStandardMaterial;
  palmDate: THREE.MeshStandardMaterial;
  planterSoil: THREE.MeshStandardMaterial;
  planterStone: THREE.MeshStandardMaterial;
  olivePot: THREE.MeshStandardMaterial;
  oliveLeaf: THREE.MeshStandardMaterial;
}

/** Photorealistic curved coastal date palm (Phoenix dactylifera) with 28 feathered 3D arched fronds & planter. */
const CoastalPalm: React.FC<{
  position: [number, number, number];
  scale: number;
  seed: number;
  mats: SharedTowerMaterials;
  crownGeom: THREE.BufferGeometry;
  shrubGeom: THREE.BufferGeometry;
  crownRef?: (el: THREE.Group | null) => void;
}> = ({ position, scale, seed, mats, crownGeom, shrubGeom, crownRef }) => {
  const leanX = Math.sin(seed * 2.13) * 0.34;
  const leanZ = Math.cos(seed * 1.71) * 0.16;
  const trunkH = 3.65 + (seed % 3) * 0.34;
  const crownRotY = (seed * 1.93) % (Math.PI * 2);

  const trunkGeom = useMemo(
    () => createPalmTrunkGeometry(seed, trunkH, leanX, leanZ),
    [seed, trunkH, leanX, leanZ]
  );

  useEffect(() => {
    return () => {
      trunkGeom.dispose();
    };
  }, [trunkGeom]);

  return (
    <group position={position} scale={scale} raycast={NOOP_RAYCAST}>
      {/* Sculpted low honed-limestone planter curb & recessed mulched soil bed */}
      <mesh position={[0, 0.09, 0]} material={mats.planterStone} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.56, 0.60, 0.18, 16]} />
      </mesh>
      <mesh position={[0, 0.165, 0]} material={mats.planterSoil} receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.48, 0.48, 0.045, 16]} />
      </mesh>
      {/* Subtle feathered ornamental coastal rosettes nestled in the planter */}
      <mesh
        geometry={shrubGeom}
        position={[0.24, 0.17, 0.18]}
        scale={[0.48, 0.42, 0.48]}
        rotation={[0, seed * 0.9, 0]}
        material={mats.palmFrond}
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={shrubGeom}
        position={[-0.25, 0.17, -0.14]}
        scale={[0.44, 0.38, 0.44]}
        rotation={[0, seed * 2.1 + 1.2, 0]}
        material={mats.palmFrond}
        raycast={NOOP_RAYCAST}
      />

      {/* Continuous curved ringed trunk (flared root base + organic bark diamond scars) */}
      <mesh
        geometry={trunkGeom}
        position={[0, 0.16, 0]}
        material={mats.palmTrunk}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Fibrous "pineapple" crownshaft collar & subtle hanging golden date clusters */}
      <group position={[leanX, trunkH + 0.10, leanZ]} raycast={NOOP_RAYCAST}>
        <mesh position={[0, -0.06, 0]} material={mats.palmBoot} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.23, 0.14, 0.38, 10]} />
        </mesh>
        <mesh position={[0, 0.08, 0]} material={mats.palmBoot} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.17, 0.24, 0.24, 10]} />
        </mesh>
        {[0, 1, 2].map((di) => {
          const ang = di * 2.1 + seed;
          return (
            <mesh
              key={di}
              position={[Math.cos(ang) * 0.22, -0.18, Math.sin(ang) * 0.22]}
              scale={[0.11, 0.22, 0.11]}
              material={mats.palmDate}
              raycast={NOOP_RAYCAST}
            >
              <icosahedronGeometry args={[1, 0]} />
            </mesh>
          );
        })}

        {/* 28-frond 3-tier feathered arched palm crown (sways gracefully in coastal breeze!) */}
        <group
          ref={crownRef}
          position={[0, 0.12, 0]}
          rotation={[0, crownRotY, 0]}
          userData={{ baseYaw: crownRotY }}
          raycast={NOOP_RAYCAST}
        >
          <mesh
            geometry={crownGeom}
            material={mats.palmFrond}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          />
        </group>
      </group>
    </group>
  );
};

/** Sculpted potted olive tree accent lining every tower's Sky Penthouse terrace. */
const TerraceOlive: React.FC<{
  position: [number, number, number];
  scale?: number;
  mats: SharedTowerMaterials;
  crownGeom: THREE.BufferGeometry;
}> = ({ position, scale = 0.72, mats, crownGeom }) => (
  <group position={position} scale={scale} raycast={NOOP_RAYCAST}>
    <mesh position={[0, 0.22, 0]} material={mats.olivePot} raycast={NOOP_RAYCAST}>
      <cylinderGeometry args={[0.3, 0.23, 0.44, 12]} />
    </mesh>
    <mesh position={[0, 0.78, 0]} material={mats.palmTrunk} raycast={NOOP_RAYCAST}>
      <cylinderGeometry args={[0.035, 0.06, 0.82, 8]} />
    </mesh>
    <mesh
      geometry={crownGeom}
      position={[0, 1.32, 0]}
      scale={[0.56, 0.46, 0.56]}
      material={mats.oliveLeaf}
      raycast={NOOP_RAYCAST}
    />
  </group>
);

/**
 * Reusable Photorealistic 3D Luxury Waterfront Tower
 * Used identically for the main 31-story hero AND all 5 flanking coastal towers!
 * Batches repeating slabs, mullions, privacy dividers, handrails, and spigots via InstancedMesh.
 */
const ArchitecturalTower: React.FC<{
  config: TowerConfig;
  mats: SharedTowerMaterials;
  curtainMat: THREE.ShaderMaterial;
  contactAOTexture: THREE.CanvasTexture;
  oliveCrownGeom: THREE.BufferGeometry;
}> = ({ config, mats, curtainMat, contactAOTexture, oliveCrownGeom }) => {
  const { x, z, w, d, floors, isHero } = config;
  const shaftH = floors * FLOOR_H;
  const crownTop = PODIUM_TOP + shaftH;

  // Derived floor geometry transforms
  const layout = useMemo(() => {
    const slabMatrices: THREE.Matrix4[] = [];
    const soffitMatrices: THREE.Matrix4[] = [];
    const railFBMatrices: THREE.Matrix4[] = [];
    const railLRMatrices: THREE.Matrix4[] = [];
    const glassFBMatrices: THREE.Matrix4[] = [];
    const glassLRMatrices: THREE.Matrix4[] = [];
    const spigotMatrices: THREE.Matrix4[] = [];
    const dividerMatrices: THREE.Matrix4[] = [];
    const mullionMatrices: THREE.Matrix4[] = [];
    const columnMatrices: THREE.Matrix4[] = [];
    const cornerFinMatrices: THREE.Matrix4[] = [];

    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const quatY90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.5);
    const scl = new THREE.Vector3();

    const push = (
      arr: THREE.Matrix4[],
      px: number,
      py: number,
      pz: number,
      sx: number,
      sy: number,
      sz: number,
      q: THREE.Quaternion = quat
    ) => {
      pos.set(px, py, pz);
      scl.set(sx, sy, sz);
      m.compose(pos, q, scl);
      arr.push(m.clone());
    };

    const bayStep = 2.32;
    const bayCountX = Math.max(2, Math.round(w / bayStep));
    const mullXs: number[] = [];
    for (let i = 0; i <= bayCountX; i++) {
      mullXs.push(-w * 0.5 + (i / bayCountX) * w);
    }

    // Colonnade columns across front & sides of podium
    const colCountX = Math.max(4, Math.round((w + 2.8) / 2.65));
    const pHalfW = w * 0.5 + 1.85;
    const pFrontZ = d * 0.5 + 1.05;
    for (let i = 0; i <= colCountX; i++) {
      const cx = -pHalfW + (i / colCountX) * (pHalfW * 2);
      push(columnMatrices, cx, 2.02, pFrontZ, 0.52, 3.16, 0.52);
    }
    push(columnMatrices, -pHalfW, 2.02, 0.0, 0.52, 3.16, 0.52);
    push(columnMatrices, pHalfW, 2.02, 0.0, 0.52, 3.16, 0.52);
    push(columnMatrices, -pHalfW, 2.02, -d * 0.5 - 0.35, 0.52, 3.16, 0.52);
    push(columnMatrices, pHalfW, 2.02, -d * 0.5 - 0.35, 0.52, 3.16, 0.52);

    // 4 sleek vertical corner shear fins running full shaft
    for (const fx of [-w * 0.5 + 0.08, w * 0.5 - 0.08]) {
      for (const fz of [-d * 0.5 + 0.08, d * 0.5 - 0.08]) {
        push(cornerFinMatrices, fx, PODIUM_TOP + shaftH * 0.5, fz, 0.38, shaftH + 0.16, 0.38);
      }
    }

    // Per-floor cantilevered slabs, dark drip-edge soffit shadow lip, mullions, dividers, glass rails & spigots
    for (let f = 1; f <= floors; f++) {
      const yBot = PODIUM_TOP + (f - 1) * FLOOR_H;
      const yMid = yBot + FLOOR_H * 0.5;
      const isPH = f === floors;
      const isSubPH = f === floors - 1 && floors >= 18;
      const overW = isPH ? (isHero ? 2.4 : 1.75) : isSubPH ? 1.55 : 1.38;
      const overD = isPH ? (isHero ? 2.1 : 1.55) : isSubPH ? 1.4 : 1.32;
      const sw = w + overW;
      const sd = d + overD;

      // Crisp cantilevered white concrete balcony slab
      push(slabMatrices, 0, yBot + 0.075, 0, sw, 0.15, sd);
      // Thin dark recessed drip-edge shadow lip beneath slab edge for authentic architectural crispness
      push(soffitMatrices, 0, yBot - 0.012, 0, sw - 0.08, 0.024, sd - 0.08);

      // Laminated low-iron balcony glass rails wrapping front, back, left & right
      const rh = 0.36;
      const ry = yBot + 0.32;
      push(glassFBMatrices, 0, ry, sd * 0.5 - 0.04, sw - 0.12, rh, 1.0);
      push(glassFBMatrices, 0, ry, -sd * 0.5 + 0.04, sw - 0.12, rh, 1.0);
      push(glassLRMatrices, -sw * 0.5 + 0.04, ry, 0, sd - 0.12, rh, 1.0, quatY90);
      push(glassLRMatrices, sw * 0.5 - 0.04, ry, 0, sd - 0.12, rh, 1.0, quatY90);

      // Dark anodized top cap handrail
      const hy = yBot + 0.51;
      push(railFBMatrices, 0, hy, sd * 0.5 - 0.04, sw, 0.042, 0.068);
      push(railFBMatrices, 0, hy, -sd * 0.5 + 0.04, sw, 0.042, 0.068);
      push(railLRMatrices, -sw * 0.5 + 0.04, hy, 0, 0.068, 0.042, sd);
      push(railLRMatrices, sw * 0.5 - 0.04, hy, 0, 0.068, 0.042, sd);

      // Slim vertical stainless spigot posts & balcony divider privacy blades along front facade
      for (let i = 0; i < mullXs.length; i++) {
        const mx = mullXs[i];
        // Structural glass mullion on facade
        push(mullionMatrices, mx, yMid + 0.04, d * 0.5 + 0.04, 0.085, FLOOR_H - 0.12, 0.12);
        push(mullionMatrices, mx, yMid + 0.04, -d * 0.5 - 0.04, 0.085, FLOOR_H - 0.12, 0.12);
        // Stainless glass clamp/spigot post at slab edge
        if (i > 0 && i < mullXs.length - 1) {
          push(spigotMatrices, mx, yBot + 0.30, sd * 0.5 - 0.04, 0.036, 0.38, 0.045);
          // Every 2nd bay gets a crisp vertical balcony privacy fin divider (realistic unit separation!)
          if (i % 2 === 0 && !isPH) {
            push(dividerMatrices, mx, yMid + 0.03, (d * 0.5 + sd * 0.5) * 0.5 - 0.02, 0.08, FLOOR_H - 0.14, overD * 0.52);
          }
        }
      }
      // Side facade vertical mullions
      for (const mz of [-d * 0.25, d * 0.25]) {
        push(mullionMatrices, -w * 0.5 - 0.04, yMid + 0.04, mz, 0.12, FLOOR_H - 0.12, 0.085);
        push(mullionMatrices, w * 0.5 + 0.04, yMid + 0.04, mz, 0.12, FLOOR_H - 0.12, 0.085);
      }
    }

    // Crown pergola columns supporting overhanging teak roof
    const crownColCount = Math.max(4, Math.round(w / 3.4));
    const cHalfW = w * 0.5 + (isHero ? 1.1 : 0.72);
    const cFrontZ = d * 0.5 + (isHero ? 0.92 : 0.65);
    for (let i = 0; i <= crownColCount; i++) {
      const cx = -cHalfW + (i / crownColCount) * (cHalfW * 2);
      push(mullionMatrices, cx, crownTop + 0.18, cFrontZ, 0.28, 0.72, 0.28);
    }

    return {
      slabMatrices,
      soffitMatrices,
      railFBMatrices,
      railLRMatrices,
      glassFBMatrices,
      glassLRMatrices,
      spigotMatrices,
      dividerMatrices,
      mullionMatrices,
      columnMatrices,
      cornerFinMatrices,
    };
  }, [w, d, floors, isHero, crownTop, shaftH]);

  const refs = {
    slab: useRef<THREE.InstancedMesh>(null),
    soffit: useRef<THREE.InstancedMesh>(null),
    railFB: useRef<THREE.InstancedMesh>(null),
    railLR: useRef<THREE.InstancedMesh>(null),
    glassFB: useRef<THREE.InstancedMesh>(null),
    glassLR: useRef<THREE.InstancedMesh>(null),
    spigot: useRef<THREE.InstancedMesh>(null),
    divider: useRef<THREE.InstancedMesh>(null),
    mullion: useRef<THREE.InstancedMesh>(null),
    column: useRef<THREE.InstancedMesh>(null),
    cornerFin: useRef<THREE.InstancedMesh>(null),
  };

  useLayoutEffect(() => {
    const apply = (mesh: THREE.InstancedMesh | null, list: THREE.Matrix4[]) => {
      if (!mesh) return;
      list.forEach((mat, i) => mesh.setMatrixAt(i, mat));
      mesh.instanceMatrix.needsUpdate = true;
    };
    apply(refs.slab.current, layout.slabMatrices);
    apply(refs.soffit.current, layout.soffitMatrices);
    apply(refs.railFB.current, layout.railFBMatrices);
    apply(refs.railLR.current, layout.railLRMatrices);
    apply(refs.glassFB.current, layout.glassFBMatrices);
    apply(refs.glassLR.current, layout.glassLRMatrices);
    apply(refs.spigot.current, layout.spigotMatrices);
    apply(refs.divider.current, layout.dividerMatrices);
    apply(refs.mullion.current, layout.mullionMatrices);
    apply(refs.column.current, layout.columnMatrices);
    apply(refs.cornerFin.current, layout.cornerFinMatrices);
  }, [layout]);

  const unitBox = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const unitPlane = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(() => {
    return () => {
      unitBox.dispose();
      unitPlane.dispose();
    };
  }, [unitBox, unitPlane]);

  const crownRoofW = w + (isHero ? 3.8 : 2.65);
  const crownRoofD = d + (isHero ? 3.2 : 2.35);
  const oliveXs = isHero
    ? [-6.8, -5.0, 5.0, 6.8]
    : [-w * 0.42, w * 0.42];

  return (
    <group position={[x, 0, z]} name={`tower-${config.id}`} raycast={NOOP_RAYCAST}>
      {/* === 1. DOUBLE-HEIGHT TRAVERTINE COLONNADE PODIUM === */}
      <mesh position={[0, 0.36, 0.25]} material={mats.travertine} receiveShadow castShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w + 4.8, 0.36, d + 4.4]} />
      </mesh>
      {/* Recessed glowing architectural lobby gallery with real depth, chandeliers & bronze frames */}
      <mesh position={[0, 2.02, 0.12]} material={mats.lobbyGlass} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w + 2.0, 3.04, d + 1.2]} />
      </mesh>
      {/* Travertine podium canopy slab + warm soffit LED strip */}
      <mesh position={[0, PODIUM_TOP - 0.12, 0.25]} material={mats.travertine} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w + 4.6, 0.34, d + 4.1]} />
      </mesh>
      <mesh position={[0, PODIUM_TOP - 0.31, d * 0.5 + 1.1]} material={mats.crownGlow} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w + 3.4, 0.055, 0.18]} />
      </mesh>
      {/* Contact AO skirt grounding colonnade base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.548, d * 0.5 + 0.5]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[w + 6.4, 4.2]} />
        <meshBasicMaterial map={contactAOTexture} transparent opacity={0.34} depthWrite={false} />
      </mesh>

      {/* === 2. PHOTOREALISTIC FRESNEL CURTAIN-WALL GLASS SHAFT === */}
      <mesh position={[0, PODIUM_TOP + shaftH * 0.5, 0]} material={curtainMat} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w - 0.12, shaftH, d - 0.12]} />
      </mesh>

      {/* === 3. BATCHED ARCHITECTURAL INSTANCED GEOMETRY === */}
      <instancedMesh ref={refs.column} args={[unitBox, mats.travertine, layout.columnMatrices.length]} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.cornerFin} args={[unitBox, mats.slab, layout.cornerFinMatrices.length]} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.slab} args={[unitBox, mats.slab, layout.slabMatrices.length]} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.soffit} args={[unitBox, mats.soffitDark, layout.soffitMatrices.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.mullion} args={[unitBox, mats.mullion, layout.mullionMatrices.length]} castShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.divider} args={[unitBox, mats.divider, layout.dividerMatrices.length]} castShadow receiveShadow raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.railFB} args={[unitBox, mats.handrail, layout.railFBMatrices.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.railLR} args={[unitBox, mats.handrail, layout.railLRMatrices.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.spigot} args={[unitBox, mats.spigot, layout.spigotMatrices.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.glassFB} args={[unitPlane, mats.balconyGlass, layout.glassFBMatrices.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.glassLR} args={[unitPlane, mats.balconyGlass, layout.glassLRMatrices.length]} raycast={NOOP_RAYCAST} />

      {/* === 4. SCULPTED CANTILEVERED TEAK-SOFFIT CROWN PERGOLA === */}
      <mesh position={[0, crownTop + 0.56, 0]} material={mats.slab} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[crownRoofW, 0.42, crownRoofD]} />
      </mesh>
      <mesh position={[0, crownTop + 0.30, 0]} material={mats.teak} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[crownRoofW - 0.6, 0.12, crownRoofD - 0.6]} />
      </mesh>
      <mesh position={[0, crownTop + 0.23, crownRoofD * 0.5 - 0.65]} material={mats.crownGlow} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[crownRoofW - 1.4, 0.06, 0.18]} />
      </mesh>
      {/* Sleek dark recessed mechanical cap */}
      <mesh position={[0, crownTop + 0.90, -0.4]} material={mats.mullion} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w * 0.72, 0.42, d * 0.64]} />
      </mesh>
      {/* Sculpted rooftop potted olive trees */}
      {oliveXs.map((ox, i) => (
        <TerraceOlive
          key={`olive-${i}`}
          position={[ox, crownTop - 0.72, d * 0.5 + (isHero ? 0.58 : 0.42)]}
          scale={isHero ? 0.72 : 0.58}
          mats={mats}
          crownGeom={oliveCrownGeom}
        />
      ))}
    </group>
  );
};

const SKY_DOME_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShadow;
  uniform vec3 uSunGlowColor;
  uniform vec2 uSunGlowUv;
  uniform float uSunGlowStrength;
  uniform float uTime;

  varying vec2 vUv;

  float skyHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = skyHash(i);
    float b = skyHash(i + vec2(1.0, 0.0));
    float c = skyHash(i + vec2(0.0, 1.0));
    float d = skyHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float skyFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * skyNoise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v * 1.0667;
  }

  float skyFbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 2; i++) {
      v += a * skyNoise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v * 1.3333;
  }

  void main() {
    // Rich 3-stop vertical sky gradient (Morning peach -> Afternoon cerulean -> Evening gold -> Night sapphire)
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 skyCol = mix(uSkyHorizon, uSkyMid, smoothstep(0.06, 0.44, h));
    skyCol = mix(skyCol, uSkyZenith, smoothstep(0.36, 0.92, h));

    // Soft rising/setting sun or moonlight atmospheric halo
    vec2 sd = (vUv - uSunGlowUv) * vec2(1.9, 1.0);
    float distSq = dot(sd, sd);
    float wideGlow = exp(-distSq * 6.5) * uSunGlowStrength * 0.55;
    float tightGlow = exp(-distSq * 48.0) * uSunGlowStrength * 0.65;
    skyCol += uSunGlowColor * (wideGlow + tightGlow);

    float dayFactor = smoothstep(0.08, 0.45, dot(uCloudLit, vec3(0.299, 0.587, 0.114)));

    // Layer 1: continuous seamless fair-weather cumulus banks (gentle warp -> puffy, zero worms/rings, zero mirror seam)
    float cumBand = smoothstep(0.11, 0.27, h) * (1.0 - smoothstep(0.68, 0.92, h));
    vec2 p = vec2(vUv.x * 5.8 - uTime * 0.032, vUv.y * 4.4);
    vec2 warp = vec2(
      skyFbm2(p * 0.72 + vec2(uTime * 0.004, 1.2)) - 0.5,
      skyFbm2(p * 0.72 + vec2(4.7, 2.3)) - 0.5
    ) * 0.26;
    float base = skyFbm(p + warp);
    float detail = skyFbm2((p + warp) * 2.25 + vec2(-uTime * 0.008, 1.9));
    // Softly blend fine billow crests without creating thin twisted loops
    float shape = mix(base, detail, 0.26);
    float cloudAmt = smoothstep(0.46, 0.78, shape) * cumBand;

    // Gentle sunlit crest vs soft slate underside using same-frequency upward + sun-side offset (prevents hollow rings)
    vec2 sunVec = uSunGlowUv - vUv;
    vec2 sunBias = (sunVec / max(0.18, length(sunVec))) * 0.10;
    float litHeight = skyFbm(p + warp + vec2(sunBias.x, 0.16 + sunBias.y * 0.35));
    float crest = clamp(0.48 + (shape - litHeight) * 1.45 + smoothstep(0.20, 0.68, h) * 0.26, 0.0, 1.0);
    vec3 cloudCol = mix(uCloudShadow, uCloudLit, crest);
    skyCol = mix(skyCol, cloudCol, clamp(cloudAmt * mix(0.60, 0.84, dayFactor), 0.0, 0.84));

    // Layer 2: secondary distant soft mid-level cumulus puffs for gentle parallax depth
    float midBand = smoothstep(0.16, 0.34, h) * (1.0 - smoothstep(0.58, 0.82, h));
    vec2 mp = vec2(vUv.x * 8.6 - uTime * 0.022 + 11.4, vUv.y * 6.0 + 3.1);
    float mShape = skyFbm(mp + warp * 0.5);
    float mAmt = smoothstep(0.50, 0.80, mShape) * midBand;
    vec3 mCol = mix(uCloudShadow, uCloudLit, clamp(0.52 + (mShape - 0.5) * 0.9, 0.0, 1.0));
    skyCol = mix(skyCol, mCol, mAmt * mix(0.28, 0.42, dayFactor));

    // Layer 3: high airy cirrus streaks gliding slowly aloft
    vec2 cUv = vec2(vUv.x * 3.8 - uTime * 0.018, vUv.y * 9.5 + 2.7);
    float cWarp = (skyFbm2(cUv * 0.55) - 0.5) * 0.28;
    float cirrus = smoothstep(0.54, 0.84, skyFbm(cUv + vec2(cWarp, 0.0)))
      * smoothstep(0.44, 0.66, h) * (1.0 - smoothstep(0.84, 0.98, h));
    skyCol = mix(skyCol, mix(uCloudShadow, uCloudLit, 0.82), cirrus * mix(0.18, 0.30, dayFactor));

    // Soft horizon mist veil fading seamlessly into distant coastal air
    float horMist = exp(-pow((h - 0.18) * 6.0, 2.0)) * 0.16;
    skyCol = mix(skyCol, uSkyHorizon, horMist);

    // Clamp cleanly above zero so linear HDR postprocessing never hits negative NaN
    skyCol = max(skyCol, vec3(0.004, 0.006, 0.012));
    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

export const WaterfrontTower: React.FC = () => {
  const hoveredFloor = useShowcaseStore((s) => s.hoveredFloor);
  const zoomTargetFloor = useShowcaseStore((s) => s.zoomTargetFloor);
  const isZoomingToFloor = useShowcaseStore((s) => s.isZoomingToFloor);
  const setHoveredFloor = useShowcaseStore((s) => s.setHoveredFloor);
  const selectFloorFromTower = useShowcaseStore((s) => s.selectFloorFromTower);
  const timeOfDay = useShowcaseStore((s) => s.timeOfDay);

  const quality = useQualityProfile();
  const textures = useMemo(() => getProceduralTextures(), []);
  const treeTextures = useMemo(() => getTreeTextureBundle(), []);
  const cloudPlaneRef = useRef<THREE.Mesh>(null);
  const palmCrownRefs = useRef<(THREE.Group | null)[]>([]);
  const reflectorMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const animTimeRef = useRef(0);
  const env = useMemo(() => evaluateTimeEnvironment(timeOfDay), [timeOfDay]);
  const dusk = env.dusk;

  // Shared wind uniform driving outer palm frond & ornamental planter rosette flutter
  const palmWindTime = useMemo(() => ({ value: 0 }), []);

  // Cached procedural botanical geometries (shared across all 12 waterfront palms & rooftop olives)
  const treeGeoms = useMemo(
    () => ({
      palmCrowns: [
        createPalmCrownGeometry(1.1),
        createPalmCrownGeometry(2.7),
        createPalmCrownGeometry(4.3),
        createPalmCrownGeometry(6.1),
      ],
      shrub: createPlanterShrubGeometry(7.3),
      oliveCrown: createBroadleafCrownGeometry(),
    }),
    []
  );

  // High-resolution 2048x1024 architectural apartment bay interior atlas
  const interiorAtlas = useMemo(() => createApartmentInteriorAtlas(), []);

  // Shared PBR architectural materials across ALL 6 towers
  const sharedMats = useMemo<SharedTowerMaterials>(() => {
    const slab = new THREE.MeshStandardMaterial({
      color: '#eceff2',
      normalMap: textures.stoneNormalMap,
      normalScale: SLAB_NORMAL_SCALE,
      roughnessMap: textures.stoneRoughnessMap,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.78,
    });
    const soffitDark = new THREE.MeshStandardMaterial({
      color: '#343c46',
      roughness: 0.78,
      metalness: 0.14,
    });
    const travertine = new THREE.MeshStandardMaterial({
      color: '#ddd3c4',
      normalMap: textures.stoneNormalMap,
      normalScale: STONE_NORMAL_SCALE,
      roughnessMap: textures.stoneRoughnessMap,
      roughness: 0.90,
      metalness: 0.03,
      envMapIntensity: 0.76,
    });
    const mullion = new THREE.MeshStandardMaterial({
      color: '#191e25',
      roughness: 0.24,
      metalness: 0.82,
      envMapIntensity: 1.45,
    });
    const handrail = new THREE.MeshStandardMaterial({
      color: '#1c222a',
      roughness: 0.22,
      metalness: 0.86,
      envMapIntensity: 1.5,
    });
    const spigot = new THREE.MeshStandardMaterial({
      color: '#c4ccd6',
      roughness: 0.22,
      metalness: 0.94,
      envMapIntensity: 1.55,
    });
    const divider = new THREE.MeshStandardMaterial({
      color: '#d4dce4',
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.9,
    });
    const teak = new THREE.MeshStandardMaterial({
      color: '#8f6540',
      normalMap: textures.woodNormalMap,
      normalScale: WOOD_NORMAL_SCALE,
      roughnessMap: textures.woodRoughnessMap,
      roughness: 0.76,
      metalness: 0.04,
      envMapIntensity: 0.95,
    });
    const crownGlow = new THREE.MeshStandardMaterial({
      color: '#ffe8c2',
      emissive: '#ffbc5a',
      emissiveIntensity: 1.25,
      toneMapped: false,
    });
    const balconyGlass = createBalconyGlassMaterial(textures.cloudSkyMap);
    const lobbyGlass = createLobbyGlassMaterial(textures.cloudSkyMap);
    const palmTrunk = new THREE.MeshStandardMaterial({
      color: '#f2eae0',
      map: treeTextures.palmBarkColor,
      bumpMap: treeTextures.palmBarkBump,
      bumpScale: 0.085,
      emissive: '#3a2c1e',
      emissiveIntensity: 0.10,
      roughness: 0.90,
      metalness: 0.01,
    });
    const palmFrond = new THREE.MeshStandardMaterial({
      color: '#f4f8ee',
      map: treeTextures.palmFrondColor,
      alphaMap: treeTextures.palmFrondAlpha,
      alphaTest: 0.38,
      vertexColors: true,
      emissive: '#4d5d28',
      emissiveIntensity: 0.20,
      roughness: 0.48,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    // Wind-flutter vertex shader bending outer frond/rosette tips (uv.y -> 1) while pinning bases
    palmFrond.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = palmWindTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float tipW = uv.y * uv.y;
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          float frondPhase = transformed.x * 1.8 - transformed.z * 1.4;
          float gust = sin(uWindTime * 1.55 + wp.x * 0.38 + wp.z * 0.30 + frondPhase) * 0.72
                     + cos(uWindTime * 0.85 + wp.x * 0.21) * 0.28;
          float flutter = sin(uWindTime * 3.15 + wp.x * 1.25 + wp.z * 0.95 + uv.y * 5.2);
          transformed.y += (gust * 0.092 + flutter * 0.036) * tipW;
          transformed.x += (sin(uWindTime * 1.32 + wp.z * 0.58 + uv.y * 2.4) * 0.075 + flutter * 0.020) * tipW;
          transformed.z += (cos(uWindTime * 1.16 + wp.x * 0.52 + uv.y * 2.1) * 0.062) * tipW;`
        );
    };
    palmFrond.customProgramCacheKey = () => 'waterfront-palm-wind-v1';
    const palmBoot = new THREE.MeshStandardMaterial({
      color: '#5a4330',
      bumpMap: treeTextures.palmBarkBump,
      bumpScale: 0.10,
      roughness: 0.96,
    });
    const palmDate = new THREE.MeshStandardMaterial({
      color: '#a87734',
      roughness: 0.68,
    });
    const planterSoil = new THREE.MeshStandardMaterial({
      map: treeTextures.soilColor,
      roughness: 0.98,
    });
    const planterStone = new THREE.MeshStandardMaterial({
      color: '#cfc5b6',
      normalMap: textures.stoneNormalMap,
      normalScale: STONE_NORMAL_SCALE,
      roughness: 0.84,
    });
    const olivePot = new THREE.MeshStandardMaterial({
      color: '#cfc5b6',
      roughness: 0.74,
    });
    const oliveLeaf = new THREE.MeshStandardMaterial({
      color: '#b6c4a8',
      map: treeTextures.broadleafColor,
      alphaMap: treeTextures.broadleafAlpha,
      alphaTest: 0.40,
      emissive: '#22331b',
      emissiveIntensity: 0.08,
      roughness: 0.76,
      side: THREE.DoubleSide,
    });

    return {
      slab,
      soffitDark,
      travertine,
      mullion,
      handrail,
      spigot,
      divider,
      teak,
      crownGlow,
      balconyGlass,
      lobbyGlass,
      palmTrunk,
      palmFrond,
      palmBoot,
      palmDate,
      planterSoil,
      planterStone,
      olivePot,
      oliveLeaf,
    };
  }, [textures, treeTextures, palmWindTime]);

  // Unique Fresnel curtain-wall ShaderMaterial per tower so every building has distinct apartment lighting
  const curtainMats = useMemo(
    () =>
      COASTAL_TOWERS.map((cfg) =>
        createCurtainWallMaterial(
          interiorAtlas,
          textures.cloudSkyMap,
          cfg.seed,
          new THREE.Vector3(cfg.x, 0, cfg.z),
          PODIUM_TOP,
          FLOOR_H,
          cfg.dim
        )
      ),
    [interiorAtlas, textures.cloudSkyMap]
  );

  const seawallTextures = useMemo(() => {
    const normal = textures.stoneNormalMap.clone();
    normal.wrapS = THREE.RepeatWrapping;
    normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(18, 1.4);
    normal.needsUpdate = true;

    const rough = textures.stoneRoughnessMap.clone();
    rough.wrapS = THREE.RepeatWrapping;
    rough.wrapT = THREE.RepeatWrapping;
    rough.repeat.set(18, 1.4);
    rough.needsUpdate = true;
    return { normal, rough };
  }, [textures]);

  const contactAOTextures = useMemo(
    () => ({
      linear: createContactAOTexture('linear'),
      rounded: createContactAOTexture('rounded'),
    }),
    []
  );

  const horizonHazeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDusk: { value: 0 },
          uNoiseMap: { value: textures.ambientNoiseMap },
        },
        vertexShader: HORIZON_HAZE_VERT,
        fragmentShader: HORIZON_HAZE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [textures.ambientNoiseMap]
  );

  const dynamicSkyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSkyZenith: { value: new THREE.Color('#0b3a82') },
          uSkyMid: { value: new THREE.Color('#1557ad') },
          uSkyHorizon: { value: new THREE.Color('#2974c4') },
          uCloudLit: { value: new THREE.Color('#4b86cf') },
          uCloudShadow: { value: new THREE.Color('#0d316d') },
          uSunGlowColor: { value: new THREE.Color('#5ea0ea') },
          uSunGlowUv: { value: new THREE.Vector2(0.56, 0.22) },
          uSunGlowStrength: { value: 0.24 },
          uTime: { value: 0 },
        },
        vertexShader: SKY_DOME_VERT,
        fragmentShader: SKY_DOME_FRAG,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  // Translucent animated 3D Gerstner wave surface & lapping seawall foam shader
  const waveSurfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDusk: { value: 0.68 },
          uLobbyGlow: { value: 1.18 },
          uNormalMap: { value: textures.waterNormalMap },
          uNoiseMap: { value: textures.ambientNoiseMap },
          uDeepColor: { value: new THREE.Color('#1d64b8') },
          uSkyMid: { value: new THREE.Color('#1557ad') },
          uSkyHorizon: { value: new THREE.Color('#2974c4') },
          uSunColor: { value: new THREE.Color('#a6ccfa') },
          uSunDir: { value: new THREE.Vector3(30, 18, 28).normalize() },
          uShimmerColor: { value: new THREE.Color('#ffc266') },
          uFogColor: { value: new THREE.Color('#1e5ba6') },
        },
        vertexShader: WAVE_SURFACE_VERT,
        fragmentShader: WAVE_SURFACE_FRAG,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    [textures.waterNormalMap, textures.ambientNoiseMap]
  );

  // Animated golden lobby reflection streak shader
  const shimmerMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uShimmerMap: { value: textures.waterShimmerMap },
          uNoiseMap: { value: textures.ambientNoiseMap },
          uColor: { value: new THREE.Color('#ffc266') },
          uOpacity: { value: 0.42 },
        },
        vertexShader: SHIMMER_VERT,
        fragmentShader: SHIMMER_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    [textures.waterShimmerMap, textures.ambientNoiseMap]
  );

  // Patch drei's MeshReflectorMaterial so its planar reflection reads animated vNormalMapUv
  // instead of static raw vUv * normalScale (three 0.169 decoupled UV transforms to vNormalMapUv).
  useLayoutEffect(() => {
    const mat = reflectorMatRef.current;
    if (!mat || !quality.enableReflector) return;
    if (mat.userData.__waveReflectorPatched) return;

    const uWaveTime = { value: animTimeRef.current };
    const origCompile = mat.onBeforeCompile.bind(mat);
    mat.userData.__waveReflectorPatched = true;
    mat.userData.uWaveTime = uWaveTime;
    mat.customProgramCacheKey = () => 'water-reflector-waves-v1';
    mat.onBeforeCompile = (shader, renderer) => {
      origCompile(shader, renderer);
      shader.uniforms.uWaveTime = uWaveTime;
      shader.fragmentShader = shader.fragmentShader.replace(
        'uniform float mirror;',
        'uniform float mirror;\nuniform float uWaveTime;'
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        `vec4 normalColor = texture2D(normalMap, vUv * normalScale);
        vec3 my_normal = normalize( vec3( normalColor.r * 2.0 - 1.0, normalColor.b,  normalColor.g * 2.0 - 1.0 ) );
        vec3 coord = new_vUv.xyz / new_vUv.w;
        normal_uv = coord.xy + coord.z * my_normal.xz * 0.05;`,
        `vec2 wUv1 = vNormalMapUv;
        vec2 wUv2 = vec2(vNormalMapUv.x * 1.42 - uWaveTime * 0.058, vNormalMapUv.y * 1.68 - uWaveTime * 0.044);
        vec3 wN1 = texture2D(normalMap, wUv1).rgb * 2.0 - 1.0;
        vec3 wN2 = texture2D(normalMap, wUv2).rgb * 2.0 - 1.0;
        vec2 waveSlope = (wN1.xy + wN2.xy * 0.82) * 0.62;
        vec3 coord = new_vUv.xyz / new_vUv.w;
        normal_uv = clamp(coord.xy + vec2(waveSlope.x * 0.017, waveSlope.y * 0.030), vec2(0.002), vec2(0.998));`
      );
    };
    mat.needsUpdate = true;
  }, [quality.enableReflector]);

  // Sync full dynamic Morning/Afternoon/Evening/Night environment into all GLSL shaders & PBR materials
  useEffect(() => {
    dynamicSkyMat.uniforms.uSkyZenith.value.copy(env.skyZenith);
    dynamicSkyMat.uniforms.uSkyMid.value.copy(env.skyMid);
    dynamicSkyMat.uniforms.uSkyHorizon.value.copy(env.skyHorizon);
    dynamicSkyMat.uniforms.uCloudLit.value.copy(env.cloudLit);
    dynamicSkyMat.uniforms.uCloudShadow.value.copy(env.cloudShadow);
    dynamicSkyMat.uniforms.uSunGlowColor.value.copy(env.sunGlowColor);
    dynamicSkyMat.uniforms.uSunGlowUv.value.set(env.sunGlowUv[0], env.sunGlowUv[1]);
    dynamicSkyMat.uniforms.uSunGlowStrength.value = env.sunGlowStrength;

    curtainMats.forEach((m, i) => {
      m.uniforms.uDusk.value = env.dusk;
      m.uniforms.uInteriorGlow.value = env.interiorGlow;
      m.uniforms.uSkyZenith.value.copy(env.skyZenith);
      m.uniforms.uSkyHorizon.value.copy(env.skyHorizon);
      m.uniforms.uSunColor.value.copy(env.sunColor);

      const isHero = COASTAL_TOWERS[i].isHero;
      const targetFloor = isZoomingToFloor && zoomTargetFloor !== null ? zoomTargetFloor : hoveredFloor;
      if (isHero && targetFloor !== null) {
        m.uniforms.uHoveredFloor.value = targetFloor - 1;
        m.uniforms.uHoverStrength.value = isZoomingToFloor ? 1.0 : 0.72;
      } else {
        m.uniforms.uHoveredFloor.value = -99;
        m.uniforms.uHoverStrength.value = 0.0;
      }
    });
    sharedMats.balconyGlass.uniforms.uDusk.value = env.dusk;
    sharedMats.balconyGlass.uniforms.uSkyZenith.value.copy(env.skyZenith);
    sharedMats.balconyGlass.uniforms.uSkyHorizon.value.copy(env.skyHorizon);
    sharedMats.balconyGlass.uniforms.uSunColor.value.copy(env.sunColor);
    sharedMats.lobbyGlass.uniforms.uDusk.value = env.dusk;
    sharedMats.slab.color.copy(env.slabColor);
    sharedMats.travertine.color.copy(env.travertineColor);
    sharedMats.crownGlow.emissiveIntensity = env.crownGlow;
    // Shift palm emissive subtly warm amber at evening/night to reflect architectural lobby uplighting
    sharedMats.palmFrond.emissive.set(env.dusk > 0.45 ? '#594820' : '#4a612c');
    sharedMats.palmFrond.emissiveIntensity = env.dusk > 0.45 ? 0.16 + env.dusk * 0.08 : 0.20;
    sharedMats.palmTrunk.emissiveIntensity = env.dusk > 0.45 ? 0.18 : 0.06;
    sharedMats.planterStone.color.copy(env.travertineColor);
    horizonHazeMat.uniforms.uDusk.value = env.dusk;
    waveSurfaceMat.uniforms.uDusk.value = env.dusk;
    waveSurfaceMat.uniforms.uLobbyGlow.value = env.lobbyGlow;
    waveSurfaceMat.uniforms.uDeepColor.value.copy(env.waterFallback);
    waveSurfaceMat.uniforms.uSkyMid.value.copy(env.skyMid);
    waveSurfaceMat.uniforms.uSkyHorizon.value.copy(env.skyHorizon);
    waveSurfaceMat.uniforms.uSunColor.value.copy(env.sunColor);
    waveSurfaceMat.uniforms.uSunDir.value.set(env.sunPos[0], env.sunPos[1], env.sunPos[2]).normalize();
    waveSurfaceMat.uniforms.uShimmerColor.value.copy(env.shimmerColor);
    waveSurfaceMat.uniforms.uFogColor.value.copy(env.fogColor);
    shimmerMat.uniforms.uColor.value.copy(env.shimmerColor);
    shimmerMat.uniforms.uOpacity.value = quality.enableReflector
      ? env.shimmerOpacity
      : Math.min(0.92, env.shimmerOpacity * 2.2);
  }, [dynamicSkyMat, curtainMats, sharedMats, horizonHazeMat, waveSurfaceMat, shimmerMat, quality.enableReflector, env, hoveredFloor, zoomTargetFloor, isZoomingToFloor]);

  // Clean GPU disposal
  useEffect(() => {
    return () => {
      dynamicSkyMat.dispose();
      waveSurfaceMat.dispose();
      shimmerMat.dispose();
      interiorAtlas.dispose();
      curtainMats.forEach((m) => m.dispose());
      Object.values(sharedMats).forEach((m) => m.dispose());
      seawallTextures.normal.dispose();
      seawallTextures.rough.dispose();
      contactAOTextures.linear.dispose();
      contactAOTextures.rounded.dispose();
      horizonHazeMat.dispose();
      treeGeoms.palmCrowns.forEach((g) => g.dispose());
      treeGeoms.shrub.dispose();
      treeGeoms.oliveCrown.dispose();
    };
  }, [dynamicSkyMat, waveSurfaceMat, shimmerMat, interiorAtlas, curtainMats, sharedMats, seawallTextures, contactAOTextures, horizonHazeMat, treeGeoms]);

  const colors = useMemo(
    () => ({
      fogColor: env.fogColor.getStyle(),
      reflectorWater: env.waterReflect,
      fallbackWater: env.waterFallback,
      podiumAuraTint: env.sunGlowColor,
    }),
    [env]
  );

  useFrame((_state, delta) => {
    if (quality.reducedMotion) return;
    // Clamp delta so tab-switch or GC stalls never cause sudden animation jumps
    const dt = Math.min(delta, 0.05);
    const t = (animTimeRef.current += dt);
    // Smooth continuous drift on bay water normal/bump maps (no % 1 snaps)
    textures.waterNormalMap.offset.x = t * 0.072;
    textures.waterNormalMap.offset.y = -t * 0.095 + Math.sin(t * 0.55) * 0.032;
    textures.waterBump.offset.x = -t * 0.064;
    textures.waterBump.offset.y = -t * 0.088 + Math.cos(t * 0.48) * 0.028;
    // Drive reflector wave distortion, 3D Gerstner waves, and golden lobby shimmer
    const rMat = reflectorMatRef.current;
    if (rMat && rMat.userData.uWaveTime) {
      rMat.userData.uWaveTime.value = t;
    }
    waveSurfaceMat.uniforms.uTime.value = t;
    shimmerMat.uniforms.uTime.value = t;
    // Continuous multi-layer cloud glide across Morning/Afternoon/Evening/Night skies
    dynamicSkyMat.uniforms.uTime.value = t;
    horizonHazeMat.uniforms.uTime.value = t * 1.4;
    // Wind-flutter uniform for outer palm frond & rosette leaf vertices
    palmWindTime.value = t;
    // Graceful multi-sine coastal breeze swaying feathered date-palm crowns
    palmCrownRefs.current.forEach((grp, idx) => {
      if (!grp) return;
      const phase = idx * 0.93;
      const baseYaw = typeof grp.userData.baseYaw === 'number' ? grp.userData.baseYaw : 0;
      grp.rotation.z =
        Math.sin(t * 0.96 + phase) * 0.042 + Math.sin(t * 2.15 + phase * 1.7) * 0.018;
      grp.rotation.x =
        Math.cos(t * 0.74 + phase * 1.3) * 0.034 + Math.sin(t * 1.72 + phase * 0.8) * 0.014;
      grp.rotation.y =
        baseYaw + Math.sin(t * 0.46 + phase * 0.7) * 0.048;
    });
  });

  const handleFloorOver = (floor: number) => (e: ThreeEvent<PointerEvent>) => {
    if (isZoomingToFloor) return;
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    setHoveredFloor(floor, { x: e.clientX, y: e.clientY });
  };

  const handleFloorMove = (floor: number) => (e: ThreeEvent<PointerEvent>) => {
    if (isZoomingToFloor) return;
    e.stopPropagation();
    setHoveredFloor(floor, { x: e.clientX, y: e.clientY });
  };

  const handleFloorOut = (floor: number) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    if (hoveredFloor === floor) {
      setHoveredFloor(null, null);
    }
  };

  const handleFloorClick = (floor: number) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    selectFloorFromTower(floor);
  };

  // Waterfront date-palm promenade spanning hero plinth (y=0.54) & side seawall (y=0.37)
  const palmPlacements: [number, number, number, number][] = useMemo(
    () => [
      [-34.2, 0.37, 3.6, 1.08],
      [-23.2, 0.37, 3.7, 1.04],
      [-12.8, 0.37, 4.9, 1.14],
      [-9.8, 0.37, 5.1, 1.06],
      [-6.8, 0.54, 5.28, 1.02],
      [-4.2, 0.54, 5.30, 0.98],
      [4.2, 0.54, 5.30, 0.98],
      [6.9, 0.54, 5.28, 1.02],
      [10.0, 0.37, 5.1, 1.06],
      [13.0, 0.37, 4.9, 1.14],
      [25.6, 0.37, 3.6, 1.05],
      [39.8, 0.37, 3.8, 1.10],
    ],
    []
  );

  return (
    <group name="waterfront-tower-scene">
      {/* === 1. DYNAMIC MORNING / AFTERNOON / EVENING / NIGHT SKY === */}
      <mesh ref={cloudPlaneRef} position={[0, 42, -64]} material={dynamicSkyMat} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[380, 152]} />
      </mesh>

      <fog attach="fog" args={[colors.fogColor, 82, 148]} />

      {/* Volumetric coastal horizon haze */}
      {quality.enableVolumetrics && (
        <mesh position={[0, 1.2, -48]} renderOrder={1} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[280, 26]} />
          <primitive object={horizonHazeMat} attach="material" />
        </mesh>
      )}

      {/* Subtle golden twilight aura behind hero tower */}
      {quality.enableVolumetrics && (
        <mesh position={[0, 12.0, -18]} renderOrder={1} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[52, 38]} />
          <meshBasicMaterial
            map={textures.lightShaftMap}
            color={colors.podiumAuraTint}
            transparent
            opacity={0.07 + dusk * 0.05}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      )}

      {/* === 2. REAL-TIME PLANAR BAY WATER REFLECTIONS (Direct seawall-to-water foreground) === */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8]} receiveShadow raycast={NOOP_RAYCAST}>
        <planeGeometry args={[320, 185]} />
        {quality.enableReflector ? (
          <MeshReflectorMaterial
            ref={reflectorMatRef as React.RefObject<never>}
            resolution={quality.reflectorRes}
            blur={REFLECTOR_BLUR}
            mixBlur={0.46}
            mixStrength={1.95}
            mixContrast={1.08}
            mirror={0.86}
            roughness={0.19}
            metalness={0.14}
            color={colors.reflectorWater}
            normalMap={textures.waterNormalMap}
            normalScale={WATER_NORMAL_SCALE}
          />
        ) : (
          <meshPhysicalMaterial
            color={colors.fallbackWater}
            roughness={0.22}
            metalness={0.18}
            reflectivity={0.90}
            clearcoat={0.86}
            clearcoatRoughness={0.14}
            normalMap={textures.waterNormalMap}
            normalScale={WATER_FALLBACK_NORMAL_SCALE}
            bumpMap={textures.waterBump}
            bumpScale={0.042}
          />
        )}
      </mesh>

      {/* Animated golden lobby reflection streak undulating across moving bay waves */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 19.5]} renderOrder={1} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[28.0, 26.4]} />
        <primitive object={shimmerMat} attach="material" />
      </mesh>

      {/* Subtle waterline contact AO right where the dark honed-limestone seawall meets open water */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 6.72]} renderOrder={0} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[148, 0.95]} />
        <meshBasicMaterial map={contactAOTextures.linear} transparent opacity={0.42} depthWrite={false} />
      </mesh>

      {/* Translucent animated 3D Gerstner wave surface, traveling crests & lapping seawall foam */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.085, 30.28]} renderOrder={2} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[108, 48, 144, 96]} />
        <primitive object={waveSurfaceMat} attach="material" />
      </mesh>

      {/* Dark honed-limestone promenade seawall dropping directly into calm reflective bay water */}
      <mesh position={[0, 0.16, 1.0]} receiveShadow castShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[148, 0.42, 10.6]} />
        <meshStandardMaterial
          color="#3d4550"
          normalMap={seawallTextures.normal}
          normalScale={SEAWALL_NORMAL_SCALE}
          roughnessMap={seawallTextures.rough}
          roughness={0.92}
          metalness={0.05}
        />
      </mesh>
      <mesh position={[0, 0.39, 6.26]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[148, 0.06, 0.22]} />
        <meshStandardMaterial
          color="#8d9094"
          normalMap={seawallTextures.normal}
          normalScale={COPING_NORMAL_SCALE}
          roughness={0.68}
        />
      </mesh>

      {/* Warm podium uplight (placed at base colonnade to avoid a single specular dot on the water) */}
      <pointLight
        position={[0, 3.0, 5.8]}
        color="#ffbc5e"
        intensity={3.5 + env.lobbyGlow * 5.0}
        distance={26}
        decay={2}
      />

      {/* === 3. ALL 6 PHOTOREALISTIC 3D ARCHITECTURAL TOWERS (Hero + 5 matching side buildings!) === */}
      {COASTAL_TOWERS.map((cfg, idx) => (
        <ArchitecturalTower
          key={cfg.id}
          config={cfg}
          mats={sharedMats}
          curtainMat={curtainMats[idx]}
          contactAOTexture={contactAOTextures.rounded}
          oliveCrownGeom={treeGeoms.oliveCrown}
        />
      ))}

      {/* === 3b. OPEN COASTAL LAND, PARKS, BOULEVARD & TREES === */}
      <CityBackdrop env={env} />

      {/* Photorealistic curved coastal date-palm promenade (non-blocking raycast!) */}
      {palmPlacements.map(([px, py, pz, sc], i) => (
        <CoastalPalm
          key={`palm-${i}`}
          position={[px, py, pz]}
          scale={sc}
          seed={i + 1}
          mats={sharedMats}
          crownGeom={treeGeoms.palmCrowns[i % treeGeoms.palmCrowns.length]}
          shrubGeom={treeGeoms.shrub}
          crownRef={(el) => {
            palmCrownRefs.current[i] = el;
          }}
        />
      ))}

      {/* === 4. INTERACTIVE HITBOXES & GLOWING FRAMES FOR ALL 31 FLOORS (1–31, INCLUDING BELOW 10!) === */}
      {Array.from({ length: FLOOR_MAX - FLOOR_MIN + 1 }).map((_, idx) => {
        const floorNum = FLOOR_MIN + idx;
        const slabY = PODIUM_TOP + (floorNum - 1) * FLOOR_H;
        const isHovered = hoveredFloor === floorNum;
        const isZoomTarget = zoomTargetFloor === floorNum && isZoomingToFloor;
        const isPH = floorNum === TOTAL_FLOORS;
        const isSubPH = floorNum === TOTAL_FLOORS - 1;
        const sw = TOWER_W + (isPH ? 2.4 : isSubPH ? 1.55 : 1.38);
        const sd = TOWER_D + (isPH ? 2.1 : isSubPH ? 1.4 : 1.32);
        const frontZ = sd * 0.5 + 0.12;
        const bandH = isPH ? FLOOR_H + 0.85 : FLOOR_H;

        return (
          <group key={`hit-${floorNum}`} position={[0, slabY, 0]}>
            {(isHovered || isZoomTarget) && (
              <>
                {/* Crisp white glowing 4-edge architectural frame wrapping the selected floor */}
                <mesh position={[0, 0.06, frontZ]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[sw + 0.16, 0.065, 0.09]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                <mesh position={[0, bandH + 0.04, frontZ]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[sw + 0.16, 0.065, 0.09]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                <mesh position={[-sw * 0.5 - 0.05, bandH * 0.5 + 0.04, frontZ]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.065, bandH + 0.06, 0.09]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                <mesh position={[sw * 0.5 + 0.05, bandH * 0.5 + 0.04, frontZ]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[0.065, bandH + 0.06, 0.09]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                {/* Soft subtle warm interior tint right behind the railing */}
                <mesh position={[0, bandH * 0.52, frontZ - 0.16]} raycast={NOOP_RAYCAST}>
                  <planeGeometry args={[sw - 0.12, bandH - 0.14]} />
                  <meshBasicMaterial
                    color="#ffd58c"
                    transparent
                    opacity={isZoomTarget ? 0.42 : 0.18}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </mesh>
              </>
            )}

            {/* Unobstructed full-width pointer hitbox sitting cleanly in front of all balconies & palms */}
            <mesh
              position={[0, bandH * 0.5, frontZ + 0.9]}
              onPointerOver={handleFloorOver(floorNum)}
              onPointerMove={handleFloorMove(floorNum)}
              onPointerOut={handleFloorOut(floorNum)}
              onClick={handleFloorClick(floorNum)}
            >
              <boxGeometry args={[sw + 0.8, bandH, 2.2]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
