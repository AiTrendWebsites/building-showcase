import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html, MeshReflectorMaterial, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getFloorSpec } from '../data/units';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { getProceduralTextures } from '../utils/proceduralTextures';
import { useQualityProfile } from '../utils/adaptiveQuality';

export const RESIDENCE_A_URL = '/models/residence_a.glb';
export const SKY_PENTHOUSE_URL = '/models/sky_penthouse.glb';
// Stable reference so MeshReflectorMaterial never reallocates blur FBOs
const PLINTH_REFLECTOR_BLUR: [number, number] = [140, 56];

useGLTF.preload(RESIDENCE_A_URL);
useGLTF.preload(SKY_PENTHOUSE_URL);

// Module-level caches so Stage 1 <-> Stage 2 transitions never rebuild 512px masks,
// re-clone GLBs, or force shader re-compilation after unmount.
let cachedRadialMasks: { plinthAlphaMap: THREE.CanvasTexture; aoSkirtMap: THREE.CanvasTexture } | null = null;
const tunedModelCache = new Map<string, THREE.Group>();

function getRadialMasks() {
  if (!cachedRadialMasks) {
    cachedRadialMasks = {
      plinthAlphaMap: makeRadialMaskTexture(0.28, 0.96),
      aoSkirtMap: makeRadialMaskTexture(0.32, 0.92),
    };
  }
  return cachedRadialMasks;
}

/** Create a soft elliptical radial alpha mask so plinth sheen & AO dissolve seamlessly into the dark navy stage. */
function makeRadialMaskTexture(
  innerStop: number,
  outerStop: number,
  colorHex = '#ffffff'
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, size * innerStop * 0.5, c, c, size * outerStop * 0.5);
  grad.addColorStop(0.0, colorHex);
  grad.addColorStop(0.45, 'rgba(200, 200, 200, 0.72)');
  grad.addColorStop(0.76, 'rgba(90, 90, 90, 0.22)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Upgrade a cloned MeshStandardMaterial to MeshPhysicalMaterial preserving every PBR map & scalar. */
function upgradeToPhysical(src: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const phys = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: src.color.clone(),
    map: src.map,
    normalMap: src.normalMap,
    normalScale: src.normalScale.clone(),
    roughnessMap: src.roughnessMap,
    roughness: src.roughness,
    metalnessMap: src.metalnessMap,
    metalness: src.metalness,
    aoMap: src.aoMap,
    aoMapIntensity: src.aoMapIntensity,
    emissive: src.emissive.clone(),
    emissiveMap: src.emissiveMap,
    emissiveIntensity: src.emissiveIntensity,
    envMapIntensity: src.envMapIntensity,
    transparent: src.transparent,
    opacity: src.opacity,
    depthWrite: src.depthWrite,
    side: src.side,
    alphaTest: src.alphaTest,
    toneMapped: src.toneMapped,
    vertexColors: src.vertexColors,
  });
  return phys;
}

/**
 * Minimal architectural dot pin matching reference video (00:06):
 * Keeps the 3D cutaway completely unobstructed; expands cleanly on hover.
 */
const RoomPin: React.FC<{
  label: string;
  position: [number, number, number];
  onClick: () => void;
}> = ({ label, position, onClick }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <Html position={position} center zIndexRange={[30, 10]}>
      <div className="relative flex items-center justify-center">
        <button
          type="button"
          aria-label={`Enter ${label}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="pointer-events-auto group relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform duration-200 hover:scale-110"
        >
          {/* Soft pulsing halo */}
          <span
            className={`absolute h-5 w-5 rounded-full pin-pulse ${
              hovered ? 'bg-[#e8d5b3]/55' : 'bg-white/40'
            }`}
          />
          {/* Crisp dark glass outer ring + bright pearl/gold center dot */}
          <span
            className={`relative flex h-4 w-4 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.65)] backdrop-blur-sm transition-colors ${
              hovered
                ? 'border-[#e8d5b3] bg-[#e8d5b3]/95'
                : 'border-white/80 bg-[#0b1322]/75'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors ${
                hovered ? 'bg-[#0b101a]' : 'bg-[#f5e1bd]'
              }`}
            />
          </span>
        </button>

        {/* Compact tooltip label appears smoothly on hover without cluttering the floor plan */}
        <div
          className={`pointer-events-none absolute left-1/2 bottom-full mb-1.5 -translate-x-1/2 whitespace-nowrap border border-white/20 bg-[#0c1424]/90 px-2.5 py-1 font-mono text-[8.5px] font-medium uppercase tracking-[0.18em] text-[#f5f2ed] shadow-[0_8px_22px_rgba(0,0,0,0.7)] backdrop-blur-md transition-all duration-200 ${
            hovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
          }`}
        >
          {label}
        </div>
      </div>
    </Html>
  );
};

/**
 * Tune exported Blender 5.3 PBR materials ONCE per URL and cache globally:
 * - Zero zebra normal maps on soft fabrics (Boucle/Jute)
 * - Gentle satin wood normal/roughness (Oak, Walnut, Teak)
 * - Soft-toned Calacatta veining, satin Travertine & Nero Marquina
 * - High-metalness brushed Brass, Mirror, and Steel with rich HDRI response
 * - Consolidates MeshPhysicalMaterial permutations (no dead thickness or redundant sheen+clearcoat)
 */
export function getOrCreateTunedModel(url: string, gltfScene: THREE.Group): THREE.Group {
  const existing = tunedModelCache.get(url);
  if (existing) return existing;

  const tex = getProceduralTextures();
  const cloned = gltfScene.clone(true);
  const cache = new Map<string, THREE.Material>();

  const tuneMaterial = (
    src: THREE.MeshStandardMaterial,
    meshName: string
  ): THREE.Material => {
    const mName = src.name || '';
    const isGlassMesh = /Glass|Shower/i.test(meshName) && !/TVGlass|OvenGlass/i.test(meshName);
    const isTVMesh = /TVScreen|TV_Screen|OvenGlass|OvenWindow/i.test(meshName);
    const isGlowMesh = /LED|Glow|Bulb|FireBowl/i.test(meshName);
    const isShadeMesh = /Lamp_.*_Shade/i.test(meshName);
    const isTubMesh = /Tub_Shell/i.test(meshName);
    const isCanopyMesh = /Olive_.*Canopy/i.test(meshName);
    const isSoftFabricMesh =
      /(Rug|Sofa_Seat|Sofa_Back|Pillow|Headboard|Arm_Seat|Arm_Back|Chair.*_Seat|Chair.*_Back|Stool.*_Seat|Stool.*_Back|Cush|Mattress|ChairB|SecSeat|SecBack|SecChaise)/i.test(
        meshName
      ) && !/Leg|Plinth|Base|Frame|Bar|Ring|Table|Wall|Door|Slab/i.test(meshName);

    // Key cache by original material UUID + mesh-role override so distinct roles never collide
    const roleKey = [
      src.uuid,
      isGlassMesh ? 'G' : '',
      isTVMesh ? 'T' : '',
      isGlowMesh ? 'E' : '',
      isShadeMesh ? 'H' : '',
      isTubMesh ? 'U' : '',
      isCanopyMesh ? 'C' : '',
      isSoftFabricMesh ? 'F' : '',
    ].join(':');

    const cached = cache.get(roleKey);
    if (cached) return cached;

    const isBoucleOrJute = /Boucle|Jute/i.test(mName);
    const isLinenOrDuvet = /Linen|Duvet|Throw/i.test(mName);
    const isWood = /Oak|Walnut|Teak/i.test(mName);
    const isCalacatta = /Calacatta/i.test(mName);
    const isNero = /NeroMarquina/i.test(mName);
    const isTravertine = /Travertine|BathTile/i.test(mName);
    const isSlabOrStone = /SlabPlinth|SlabDark|StonePot|Planter/i.test(mName);
    const isPlaster = /Plaster|WallCutCap/i.test(mName);
    const isMirror = /Mirror/i.test(mName) && !isGlowMesh;
    const isBrass = /Brass/i.test(mName);
    const isSteel = /Steel|ApplianceSteel/i.test(mName);
    const isDarkMetal = /BlackAluminum|BronzeFrame/i.test(mName);
    const isCeramic = /Ceramic/i.test(mName) || isTubMesh;
    const isLeaf = /OliveLeaf/i.test(mName) || isCanopyMesh;
    const isGlass = isGlassMesh || (/BayGlass|PenthouseGlass|ShowerGlass/i.test(mName) && !isTVMesh);
    const isGlow = isGlowMesh || /WarmLED|Glow/i.test(mName);
    const isTV = isTVMesh || /TVGlass|^Mat_TV$/i.test(mName);

    const needsPhysical =
      isBoucleOrJute ||
      isLinenOrDuvet ||
      isSoftFabricMesh ||
      isShadeMesh ||
      isCeramic ||
      isLeaf ||
      isCalacatta ||
      isNero ||
      isWood;

    const mat: THREE.MeshStandardMaterial = needsPhysical
      ? upgradeToPhysical(src)
      : src.clone();

    // 1. NEVER enable zebra-striped normal maps on Boucle / Jute / soft upholstery
    if (isBoucleOrJute || isSoftFabricMesh || isLinenOrDuvet) {
      if (isBoucleOrJute || /Boucle|Jute/i.test(mName)) {
        mat.normalMap = null;
      } else if (mat.normalMap) {
        mat.normalScale.set(0.14, 0.14);
      }
      mat.roughness = isBoucleOrJute ? 0.94 : 0.90;
      mat.metalness = 0;
      mat.envMapIntensity = 0.28;

      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.sheen = isLinenOrDuvet ? 0.72 : isBoucleOrJute ? 0.56 : 0.48;
        mat.sheenRoughness = isLinenOrDuvet ? 0.72 : 0.84;
        mat.sheenColor = new THREE.Color(
          /Jute/i.test(mName)
            ? '#dac6aa'
            : /Taupe|Espresso/i.test(mName)
              ? '#e3d2bc'
              : '#f7efe3'
        );
        // Very subtle warm backlight wrap on crisp linen bedding (never glowing!)
        if (isLinenOrDuvet) {
          mat.emissive.set('#efe0ca');
          mat.emissiveIntensity = 0.032;
        }
      }
    } else if (isShadeMesh) {
      // Warm parchment lamp shade with delicate backlit warmth
      mat.normalMap = null;
      mat.roughness = 0.74;
      mat.metalness = 0;
      mat.envMapIntensity = 0.35;
      mat.emissive.set('#ffcf8a');
      mat.emissiveIntensity = 0.42;
      mat.side = THREE.DoubleSide;
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.sheen = 0.65;
        mat.sheenColor = new THREE.Color('#ffe8c4');
        mat.sheenRoughness = 0.62;
      }
    } else if (isGlow) {
      // Restrained warm LED/bulb/fire accents (soft Bloom halo without washing nearby marble)
      mat.toneMapped = false;
      const isFire = /FireBowl/i.test(meshName);
      const isBulb = /Bulb/i.test(meshName);
      if (isFire) {
        mat.emissive.set('#ff9b42');
        mat.emissiveIntensity = 1.95;
      } else if (isBulb) {
        mat.emissive.set('#ffd594');
        mat.emissiveIntensity = 1.75;
      } else {
        mat.emissiveIntensity = Math.min(Math.max(mat.emissiveIntensity || 1.1, 1.35), 1.95);
      }
    } else if (isGlass) {
      mat.transparent = true;
      mat.opacity = Math.min(mat.opacity || 0.14, 0.16);
      mat.depthWrite = false;
      mat.roughness = 0.05;
      mat.metalness = 0.12;
      mat.envMapIntensity = 1.35;
      mat.side = THREE.DoubleSide;
    } else if (isTV) {
      mat.transparent = false;
      mat.opacity = 1;
      mat.roughness = 0.08;
      mat.metalness = 0.28;
      mat.envMapIntensity = 1.25;
    } else if (isMirror) {
      mat.metalness = 0.98;
      mat.roughness = 0.04;
      mat.envMapIntensity = 1.85;
    } else if (isBrass) {
      mat.metalness = 0.94;
      mat.roughness = 0.22;
      mat.envMapIntensity = 1.55;
      if (mat.normalMap) mat.normalScale.set(0.14, 0.14);
    } else if (isSteel) {
      mat.metalness = 0.90;
      mat.roughness = 0.28;
      mat.envMapIntensity = 1.35;
      if (mat.normalMap) mat.normalScale.set(0.12, 0.12);
    } else if (isDarkMetal) {
      mat.metalness = 0.82;
      mat.roughness = 0.34;
      mat.envMapIntensity = 1.12;
    } else if (isCalacatta) {
      // Soft toning so gold veining stays richly legible and NEVER clips pure white
      mat.color.set('#e6dfd5');
      mat.roughness = 0.20;
      mat.metalness = 0.02;
      mat.envMapIntensity = 0.88;
      if (!mat.normalMap) mat.normalMap = tex.stoneNormalMap;
      mat.normalScale.set(0.12, 0.12);
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = 0.36;
        mat.clearcoatRoughness = 0.16;
      }
    } else if (isNero) {
      mat.roughness = 0.18;
      mat.metalness = 0.04;
      mat.envMapIntensity = 0.96;
      if (!mat.normalMap) mat.normalMap = tex.stoneNormalMap;
      mat.normalScale.set(0.16, 0.16);
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = 0.44;
        mat.clearcoatRoughness = 0.14;
      }
    } else if (isTravertine) {
      mat.roughness = 0.42;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.52;
      if (!mat.normalMap) mat.normalMap = tex.stoneNormalMap;
      mat.normalScale.set(0.18, 0.18);
    } else if (isWood) {
      // Satin architectural wood: gentle normal relief + calibrated roughness multiplier
      if (!mat.normalMap) mat.normalMap = tex.woodNormalMap;
      mat.normalScale.set(0.24, 0.24);
      if (!mat.roughnessMap) {
        mat.roughnessMap = tex.woodRoughnessMap;
        // woodRoughnessMap averages ~0.49, so scalar 0.88–1.0 lands in physical satin 0.42–0.52
        mat.roughness = /Teak/i.test(mName) ? 1.0 : /Oak/i.test(mName) ? 0.94 : 0.88;
      } else {
        mat.roughness = /Teak/i.test(mName) ? 0.52 : /Oak/i.test(mName) ? 0.46 : 0.42;
      }
      mat.metalness = 0.0;
      mat.envMapIntensity = /Walnut/i.test(mName) ? 0.58 : 0.48;
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = /Walnut/i.test(mName) ? 0.18 : 0.12;
        mat.clearcoatRoughness = 0.42;
      }
    } else if (isCeramic) {
      // Luminous porcelain soaking tub & fixtures (clearcoat only — avoids dual sheen+clearcoat shader)
      mat.roughness = 0.14;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.92;
      mat.emissive.set('#f2e8da');
      mat.emissiveIntensity = isTubMesh ? 0.065 : 0.03;
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = 0.72;
        mat.clearcoatRoughness = 0.10;
      }
    } else if (isLeaf) {
      // Soft sunlit Mediterranean olive foliage with muted natural chlorophyll warmth
      mat.roughness = 0.68;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.34;
      mat.side = THREE.DoubleSide;
      mat.emissive.set('#2f4422');
      mat.emissiveIntensity = 0.09;
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.sheen = 0.28;
        mat.sheenColor = new THREE.Color('#8ea56c');
        mat.sheenRoughness = 0.68;
      }
    } else if (isSlabOrStone) {
      if (!mat.normalMap) mat.normalMap = tex.stoneNormalMap;
      mat.normalScale.set(0.14, 0.14);
      if (!mat.roughnessMap) {
        mat.roughnessMap = tex.stoneRoughnessMap;
        // stoneRoughnessMap averages ~0.74, so scalar 0.84–0.96 lands in matte stone 0.62–0.72
        mat.roughness = /SlabDark/i.test(mName) ? 0.84 : 0.96;
      } else {
        mat.roughness = /SlabDark/i.test(mName) ? 0.62 : 0.72;
      }
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.38;
    } else if (isPlaster) {
      // Hand-troweled micro-texture so matte walls feel natural under grazing studio light
      if (!mat.normalMap) mat.normalMap = tex.stoneNormalMap;
      mat.normalScale.set(0.06, 0.06);
      mat.roughness = 0.88;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.22;
    } else if (mat.normalMap) {
      mat.normalScale.set(0.22, 0.22);
    }

    cache.set(roleKey, mat);
    return mat;
  };

  cloned.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const name = child.name || '';
    const isGlass = /Glass|Shower/i.test(name) && !/TVGlass|OvenGlass/i.test(name);
    const isGlow = /LED|Glow|Bulb|FireBowl/i.test(name);

    child.castShadow = !isGlass && !isGlow;
    child.receiveShadow = !isGlow;

    if (Array.isArray(child.material)) {
      child.material = child.material.map((m) =>
        m instanceof THREE.MeshStandardMaterial ? tuneMaterial(m, name) : m
      );
    } else if (child.material instanceof THREE.MeshStandardMaterial) {
      child.material = tuneMaterial(child.material, name);
    }
  });

  tunedModelCache.set(url, cloned);
  return cloned;
}

function useTunedModel(url: string) {
  const gltf = useGLTF(url);
  return useMemo(() => getOrCreateTunedModel(url, gltf.scene), [url, gltf.scene]);
}

export const CutawayDollhouse: React.FC<{ active?: boolean }> = ({ active = true }) => {
  const selectedFloor = useShowcaseStore((s) => s.selectedFloor);
  const openRoomView = useShowcaseStore((s) => s.openRoomView);
  const isBookingOpen = useShowcaseStore((s) => s.isBookingOpen);
  const quality = useQualityProfile();
  const spec = getFloorSpec(selectedFloor);

  const isPH = spec.cutawayType === 'sky-penthouse';
  const model = useTunedModel(isPH ? SKY_PENTHOUSE_URL : RESIDENCE_A_URL);

  const liftGroupRef = useRef<THREE.Group>(null);
  const baseSliceRef = useRef<THREE.Group>(null);
  const baseSlabMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const baseRailMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const liftProgress = useRef(0);

  // Module-cached soft radial fade masks (never regenerated or disposed on unmount)
  const { plinthAlphaMap, aoSkirtMap } = useMemo(() => getRadialMasks(), []);

  // Iconic video transition (00:04): floor lifts cleanly UP out of a fading tower-balcony slice.
  // Instant-settle gracefully when user prefers reduced motion.
  useEffect(() => {
    if (!active) return;

    if (quality.reducedMotion) {
      liftProgress.current = 1;
      if (liftGroupRef.current) {
        liftGroupRef.current.position.y = 0;
        liftGroupRef.current.rotation.x = 0;
      }
      if (baseSliceRef.current) {
        baseSliceRef.current.visible = false;
      }
      return;
    }

    liftProgress.current = 0;
    if (liftGroupRef.current) {
      liftGroupRef.current.position.y = 1.65;
      liftGroupRef.current.rotation.x = 0.04;
    }
    if (baseSliceRef.current) {
      baseSliceRef.current.visible = true;
      baseSliceRef.current.position.y = -2.0;
    }
    if (baseSlabMatRef.current) baseSlabMatRef.current.opacity = 0.65;
    if (baseRailMatRef.current) baseRailMatRef.current.opacity = 0.42;
  }, [active, spec.floor, isPH, quality.reducedMotion]);

  useFrame((_, delta) => {
    if (!active || !liftGroupRef.current || quality.reducedMotion) return;
    if (liftProgress.current < 1) {
      const dt = Math.min(delta, 0.033);
      liftProgress.current = Math.min(1, liftProgress.current + dt * 1.05);
      const t = liftProgress.current;
      // Silky quartic ease-out glides smoothly into resting position with zero tail jitter
      const ease = t >= 1 ? 1 : 1 - Math.pow(1 - t, 4);
      liftGroupRef.current.position.y = THREE.MathUtils.lerp(1.65, 0, ease);
      liftGroupRef.current.rotation.x = THREE.MathUtils.lerp(0.04, 0, ease);
      if (baseSliceRef.current) {
        baseSliceRef.current.position.y = THREE.MathUtils.lerp(-1.95, -4.4, ease);
        const fade = Math.max(0, 1 - t * 1.38);
        if (baseSlabMatRef.current) baseSlabMatRef.current.opacity = fade * 0.65;
        if (baseRailMatRef.current) baseRailMatRef.current.opacity = fade * 0.42;
        if (fade <= 0.008 || t >= 1) baseSliceRef.current.visible = false;
      }
    }
  });

  const offsetX = isPH ? -1.0 : -1.15;
  // Exact GLB slab undersides: Residence A at -0.42, Sky Penthouse at -0.48
  const plinthPlaneY = isPH ? -0.52 : -0.49;
  const aoSkirtY = isPH ? -0.495 : -0.435;
  const plinthW = isPH ? 30 : 28;
  const plinthD = isPH ? 22 : 20;

  return (
    <group
      position={[offsetX, 0, 0]}
      name={isPH ? 'blender-cutaway-sky-penthouse' : 'blender-cutaway-residence-a'}
    >
      {/* Balanced warm architectural studio lighting (keeps Calacatta veins & cream oak crisp, never blown white!) */}
      <ambientLight intensity={0.32} color="#ffeede" />
      <directionalLight
        position={isPH ? [9, 16, 10] : [7, 15, 11]}
        intensity={1.12}
        color="#ffedd2"
        castShadow
        shadow-radius={4}
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.00025}
        shadow-normalBias={0.024}
      />
      {/* Cool architectural rim light + warm-sky/umber hemisphere bounce */}
      <directionalLight position={[-12, 8, -9]} intensity={0.50} color="#7ea8dc" />
      <hemisphereLight args={['#a9c4e8', '#281f16', 0.36]} />

      {/* Warm golden interior practical pools matching video 00:05–00:08 */}
      <pointLight
        position={isPH ? [-0.5, 3.6, -1.2] : [-0.6, 3.2, -1.1]}
        intensity={10.8}
        distance={13}
        decay={2}
        color="#ffc97a"
      />
      <pointLight
        position={isPH ? [4.6, 3.2, -2.4] : [3.2, 3.0, -1.0]}
        intensity={7.2}
        distance={11}
        decay={2}
        color="#ffd28c"
      />
      <pointLight
        position={isPH ? [-4.4, 3.0, -1.5] : [-4.5, 2.8, -0.8]}
        intensity={4.2}
        distance={11}
        decay={2}
        color="#ffcb80"
      />

      {/* Restrained museum-grade dark architectural plinth mirror-halo beneath floating slab */}
      <mesh
        position={[0, plinthPlaneY, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={false}
        renderOrder={0}
      >
        <planeGeometry args={[plinthW, plinthD]} />
        {quality.enableReflector ? (
          <MeshReflectorMaterial
            resolution={quality.tier === 'high' ? 512 : 256}
            blur={PLINTH_REFLECTOR_BLUR}
            mixBlur={0.9}
            mixStrength={1.15}
            mirror={0.88}
            mixContrast={1.02}
            color="#b8c8e2"
            roughness={0.56}
            metalness={0.18}
            envMapIntensity={0.48}
            transparent
            opacity={0.24}
            alphaMap={plinthAlphaMap}
            depthWrite={false}
          />
        ) : (
          <meshPhysicalMaterial
            color="#152238"
            roughness={0.34}
            metalness={0.42}
            clearcoat={0.35}
            clearcoatRoughness={0.45}
            envMapIntensity={0.78}
            transparent
            opacity={0.21}
            alphaMap={plinthAlphaMap}
            depthWrite={false}
          />
        )}
      </mesh>

      {/* Outer deep-navy soft penumbra shadow grounding the floating slab from frame 1 (zero FBO/blur cost) */}
      <mesh
        position={[0, aoSkirtY - 0.012, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={1}
      >
        <planeGeometry args={[isPH ? 24.4 : 22.4, isPH ? 17.2 : 15.0]} />
        <meshBasicMaterial
          color="#050a16"
          transparent
          opacity={0.26}
          alphaMap={plinthAlphaMap}
          depthWrite={false}
        />
      </mesh>

      {/* Inner calibrated contact AO shadow skirt directly beneath the white architectural slab */}
      <mesh
        position={[0, aoSkirtY, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={2}
      >
        <planeGeometry args={[isPH ? 19.8 : 18.2, isPH ? 13.6 : 11.4]} />
        <meshBasicMaterial
          color="#040812"
          transparent
          opacity={0.46}
          alphaMap={aoSkirtMap}
          depthWrite={false}
        />
      </mesh>

      {/* Fading lower tower-balcony slice seen during the extraction lift transition (00:04) */}
      <group ref={baseSliceRef} position={[0, -2.0, 0]}>
        <mesh>
          <boxGeometry args={[isPH ? 15.8 : 14.8, 0.28, isPH ? 9.8 : 8.0]} />
          <meshStandardMaterial
            ref={baseSlabMatRef}
            color="#d8e0eb"
            transparent
            opacity={0.65}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, -0.65, 0]}>
          <boxGeometry args={[isPH ? 15.2 : 14.2, 1.0, isPH ? 9.2 : 7.4]} />
          <meshStandardMaterial
            ref={baseRailMatRef}
            color="#4a7aa8"
            transparent
            opacity={0.42}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Blender 5.3 authored GLB architectural cutaway with smooth lift-in transition */}
      <group ref={liftGroupRef}>
        <primitive object={model} />

        {/* Minimal pulsing dot pins matching video 00:06 (unobstructed floor plan!) */}
        {active &&
          !isBookingOpen &&
          spec.rooms.map((rm) => (
            <RoomPin
              key={rm.id}
              label={rm.label}
              position={rm.pinPosition}
              onClick={() => openRoomView(rm.id)}
            />
          ))}
      </group>
    </group>
  );
};
