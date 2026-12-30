import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getProceduralTextures } from '../utils/proceduralTextures';
import { createBroadleafCrownGeometry, getTreeTextureBundle } from '../utils/photorealisticTrees';
import {
  buildFlankingFacadeTextures,
  buildFlankingSideTexture,
  FlankingStyle,
} from '../utils/skylineFacades';
import type { TimeEnvironmentState } from '../utils/timeEnvironment';

const NOOP_RAYCAST = () => null;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface RefBuildingSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY: number;
  style: FlankingStyle;
  floors: number;
  bays: number;
  seed: number;
  hasRoofCap?: boolean;
  roofCapW?: number;
  roofCapH?: number;
  roofCapD?: number;
  hasTwinCaps?: boolean;
  hasStepWing?: boolean;
}

/**
 * Exact coastal flanking skyline modeled directly after the user's reference image
 * (open blue sky gaps between every flanking tower and the centered hero flagship!).
 *
 * Perspective check for camera (0, 4.8, 74), target (0, 15.6, 0), fov 35°, 16:10 (1440×900):
 * - Screen x = 0%..100% spans ≈ ±44.4m at z = -14, ±46.4m at z = -18, ±51.5m at z = -28.
 * - Hero tower (z = 0, w = 14.2) occupies x ≈ 39.5%..60.5%, top y ≈ 31.8m.
 */
const REFERENCE_BUILDINGS: RefBuildingSpec[] = [
  // 1. Far-left tall slab residential condo (screen x ≈ 0%..12%, cropped off left edge, ~61% height)
  {
    id: 'far-left-slab',
    x: -43.8,
    z: -13.5,
    w: 13.8,
    d: 8.8,
    h: 19.6,
    rotY: 0.50,
    style: 'slab-cool',
    floors: 22,
    bays: 8,
    seed: 101,
    hasRoofCap: true,
    roofCapW: 6.2,
    roofCapH: 1.15,
    roofCapD: 4.6,
  },
  // 2. Left-distant low coastal condo mid-rise (screen x ≈ 14%..24%, far behind trees, ~20% height)
  {
    id: 'left-midrise',
    x: -32.2,
    z: -28.0,
    w: 11.2,
    d: 6.0,
    h: 6.4,
    rotY: 0.08,
    style: 'midrise-cream',
    floors: 8,
    bays: 10,
    seed: 202,
    hasTwinCaps: true,
  },
  // 3. Left-inner slender vertical-bay tower (screen x ≈ 27.5%..35.5%, wide sky gap to hero, ~33% height)
  {
    id: 'left-inner-slender',
    x: -17.6,
    z: -18.0,
    w: 7.6,
    d: 6.4,
    h: 10.6,
    rotY: 0.24,
    style: 'slender-stone',
    floors: 13,
    bays: 6,
    seed: 303,
    hasRoofCap: true,
    roofCapW: 3.6,
    roofCapH: 0.90,
    roofCapD: 3.4,
  },
  // 4. Low coastal white villa pavilion tucked behind left-center treeline
  {
    id: 'left-villa-low',
    x: -23.0,
    z: -13.0,
    w: 7.4,
    d: 4.4,
    h: 3.1,
    rotY: 0.04,
    style: 'villa-pale',
    floors: 3,
    bays: 6,
    seed: 404,
  },
  // 5. Right-inner wide iconic boxy high-rise (screen x ≈ 67%..83%, wide sky gap to hero, ~41% height + centered penthouse cap)
  {
    id: 'right-inner-wide',
    x: 23.8,
    z: -14.5,
    w: 14.6,
    d: 8.2,
    h: 13.0,
    rotY: -0.22,
    style: 'stone-warm',
    floors: 14,
    bays: 9,
    seed: 505,
    hasRoofCap: true,
    roofCapW: 5.8,
    roofCapH: 1.75,
    roofCapD: 4.6,
    hasStepWing: true,
  },
  // 6. Small pale coastal villa/turret between right-inner & far-right towers (screen x ≈ 85%..90%, ~13% height)
  {
    id: 'right-villa-small',
    x: 34.4,
    z: -17.5,
    w: 5.4,
    d: 4.6,
    h: 4.0,
    rotY: -0.06,
    style: 'villa-pale',
    floors: 4,
    bays: 5,
    seed: 606,
    hasRoofCap: true,
    roofCapW: 2.6,
    roofCapH: 0.80,
    roofCapD: 2.6,
  },
  // 7. Far-right tall slab residential condo (screen x ≈ 91%..100%+, cropped off right edge, ~65% height)
  {
    id: 'far-right-slab',
    x: 45.2,
    z: -13.5,
    w: 14.0,
    d: 8.8,
    h: 20.6,
    rotY: -0.52,
    style: 'slab-cool',
    floors: 24,
    bays: 8,
    seed: 707,
    hasRoofCap: true,
    roofCapW: 6.4,
    roofCapH: 1.25,
    roofCapD: 4.8,
  },
];

interface TreeSpot {
  x: number;
  z: number;
  scale: number;
  yaw: number;
  hue: 0 | 1 | 2;
}

/** Dense low dark coastal treeline grounding the flanking buildings (mirroring the reference photo!). */
function buildCoastalTreeline(): TreeSpot[] {
  const rand = seededRand(2099);
  const spots: TreeSpot[] = [];

  // Left continuous lush coastal canopy (frames far-left -> hero left flank seamlessly)
  for (let x = -56; x <= -8.8; x += 2.0) {
    spots.push({
      x: x + (rand() - 0.5) * 0.85,
      z: -6.4 - rand() * 3.8,
      scale: 1.02 + rand() * 0.54,
      yaw: rand() * Math.PI * 2,
      hue: Math.floor(rand() * 3) as 0 | 1 | 2,
    });
    if (rand() > 0.25) {
      spots.push({
        x: x + (rand() - 0.5) * 1.0,
        z: -10.5 - rand() * 3.4,
        scale: 1.10 + rand() * 0.58,
        yaw: rand() * Math.PI * 2,
        hue: Math.floor(rand() * 3) as 0 | 1 | 2,
      });
    }
  }

  // Right continuous lush coastal canopy (frames hero right flank -> far-right tower seamlessly)
  for (let x = 8.8; x <= 56; x += 2.0) {
    spots.push({
      x: x + (rand() - 0.5) * 0.85,
      z: -6.4 - rand() * 3.8,
      scale: 1.00 + rand() * 0.52,
      yaw: rand() * Math.PI * 2,
      hue: Math.floor(rand() * 3) as 0 | 1 | 2,
    });
    if (rand() > 0.25) {
      spots.push({
        x: x + (rand() - 0.5) * 1.0,
        z: -10.5 - rand() * 3.4,
        scale: 1.08 + rand() * 0.56,
        yaw: rand() * Math.PI * 2,
        hue: Math.floor(rand() * 3) as 0 | 1 | 2,
      });
    }
  }

  return spots;
}

const ReferenceBuilding: React.FC<{
  spec: RefBuildingSpec;
  env: TimeEnvironmentState;
}> = ({ spec, env }) => {
  const { frontTex, sideTex } = useMemo(() => {
    return {
      frontTex: buildFlankingFacadeTextures(spec.style, spec.floors, spec.bays, spec.seed),
      sideTex: buildFlankingSideTexture(spec.style, spec.floors),
    };
  }, [spec.style, spec.floors, spec.bays, spec.seed]);

  const materials = useMemo(() => {
    const front = new THREE.MeshStandardMaterial({
      map: frontTex.albedo,
      roughnessMap: frontTex.roughness,
      roughness: 0.92,
      metalness: 0.14,
      emissive: '#ffcf8a',
      emissiveMap: frontTex.emissive,
      emissiveIntensity: 0.85,
      envMapIntensity: 0.72,
    });
    const side = new THREE.MeshStandardMaterial({
      map: sideTex,
      roughness: 0.88,
      metalness: 0.08,
      envMapIntensity: 0.62,
    });
    const roof = new THREE.MeshStandardMaterial({
      color: spec.style === 'slab-cool' ? '#9fa9b8' : '#bdb4aa',
      roughness: 0.90,
      metalness: 0.06,
    });
    const cap = new THREE.MeshStandardMaterial({
      color: spec.style === 'slab-cool' ? '#8c96a8' : '#b2a89e',
      roughness: 0.86,
      metalness: 0.08,
    });
    const lobby = new THREE.MeshStandardMaterial({
      color: '#ffdfb0',
      emissive: '#ffc06a',
      emissiveIntensity: 0.65,
      roughness: 0.35,
    });
    return {
      front,
      side,
      roof,
      cap,
      lobby,
      boxFaces: [side, side, roof, roof, front, front],
    };
  }, [frontTex, sideTex, spec.style]);

  // Sync dynamic Morning / Afternoon / Evening / Night lighting cleanly across every flanking building
  useEffect(() => {
    const litIntensity = Math.max(0.06, env.interiorGlow * 1.18);
    materials.front.emissiveIntensity = litIntensity;
    materials.lobby.emissiveIntensity = Math.max(0.08, env.lobbyGlow * 0.72);
    // Gentle distance atmospheric tinting matching current sky horizon (mid-rise melts softer!)
    const hazeMix = spec.z <= -24 ? 0.44 : 0.14;
    const baseTint = new THREE.Color('#ffffff').lerp(env.fogColor, hazeMix);
    materials.front.color.copy(baseTint);
    materials.side.color.copy(baseTint).multiplyScalar(0.92);
    materials.roof.color
      .set(spec.style === 'slab-cool' ? '#a6b0bf' : '#c4bab0')
      .lerp(env.fogColor, hazeMix);
    materials.cap.color
      .set(spec.style === 'slab-cool' ? '#939daf' : '#b8aea4')
      .lerp(env.fogColor, hazeMix);
  }, [materials, env, spec.z, spec.style]);

  useEffect(() => {
    return () => {
      frontTex.albedo.dispose();
      frontTex.emissive.dispose();
      frontTex.roughness.dispose();
      sideTex.dispose();
      materials.front.dispose();
      materials.side.dispose();
      materials.roof.dispose();
      materials.cap.dispose();
      materials.lobby.dispose();
    };
  }, [frontTex, sideTex, materials]);

  const baseY = 0.35;

  return (
    <group
      position={[spec.x, baseY, spec.z]}
      rotation={[0, spec.rotY, 0]}
      name={`ref-building-${spec.id}`}
      raycast={NOOP_RAYCAST}
    >
      {/* Main architectural building mass */}
      <mesh
        position={[0, spec.h * 0.5, 0]}
        material={materials.boxFaces}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[spec.w, spec.h, spec.d]} />
      </mesh>

      {/* Top roof parapet overhang lip */}
      <mesh position={[0, spec.h + 0.14, 0]} material={materials.roof} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[spec.w + 0.42, 0.28, spec.d + 0.42]} />
      </mesh>

      {/* Subtle stepped wing for right-inner wide condo */}
      {spec.hasStepWing && (
        <mesh
          position={[-spec.w * 0.5 + 1.2, spec.h * 0.44, -0.35]}
          material={materials.side}
          raycast={NOOP_RAYCAST}
        >
          <boxGeometry args={[2.6, spec.h * 0.88, spec.d * 0.82]} />
        </mesh>
      )}

      {/* Rooftop mechanical penthouse housing with sleek architectural louver shadow band */}
      {spec.hasRoofCap && (
        <group position={[0, spec.h + 0.28, -0.3]} raycast={NOOP_RAYCAST}>
          <mesh
            position={[0, (spec.roofCapH ?? 1.2) * 0.5, 0]}
            material={materials.cap}
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[spec.roofCapW ?? spec.w * 0.48, spec.roofCapH ?? 1.2, spec.roofCapD ?? spec.d * 0.58]} />
          </mesh>
          <mesh
            position={[0, (spec.roofCapH ?? 1.2) * 0.54, (spec.roofCapD ?? spec.d * 0.58) * 0.5 + 0.02]}
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[(spec.roofCapW ?? spec.w * 0.48) * 0.72, (spec.roofCapH ?? 1.2) * 0.34, 0.06]} />
            <meshStandardMaterial color="#364254" roughness={0.62} metalness={0.28} />
          </mesh>
          <mesh
            position={[0, (spec.roofCapH ?? 1.2) + 0.10, 0]}
            material={materials.roof}
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[(spec.roofCapW ?? spec.w * 0.48) + 0.26, 0.20, (spec.roofCapD ?? spec.d * 0.58) + 0.26]} />
          </mesh>
        </group>
      )}

      {/* Twin rooftop housings for left distant mid-rise */}
      {spec.hasTwinCaps && (
        <>
          <mesh position={[-spec.w * 0.24, spec.h + 0.58, -0.2]} material={materials.cap} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[spec.w * 0.22, 0.65, spec.d * 0.45]} />
          </mesh>
          <mesh position={[spec.w * 0.24, spec.h + 0.58, -0.2]} material={materials.cap} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[spec.w * 0.20, 0.55, spec.d * 0.45]} />
          </mesh>
        </>
      )}
    </group>
  );
};

export const CityBackdrop: React.FC<{
  env: TimeEnvironmentState;
}> = ({ env }) => {
  const textures = useMemo(() => getProceduralTextures(), []);
  const treeTextures = useMemo(() => getTreeTextureBundle(), []);
  const treeSpots = useMemo(() => buildCoastalTreeline(), []);

  const envTex = useMemo(() => {
    const landNormal = textures.stoneNormalMap.clone();
    landNormal.wrapS = THREE.RepeatWrapping;
    landNormal.wrapT = THREE.RepeatWrapping;
    landNormal.repeat.set(22, 8);
    landNormal.needsUpdate = true;

    const landRough = textures.stoneRoughnessMap.clone();
    landRough.wrapS = THREE.RepeatWrapping;
    landRough.wrapT = THREE.RepeatWrapping;
    landRough.repeat.set(22, 8);
    landRough.needsUpdate = true;

    const lawnTex = textures.ambientNoiseMap.clone();
    lawnTex.wrapS = THREE.RepeatWrapping;
    lawnTex.wrapT = THREE.RepeatWrapping;
    lawnTex.repeat.set(16, 6);
    lawnTex.needsUpdate = true;

    return { landNormal, landRough, lawnTex };
  }, [textures]);

  const mats = useMemo(() => {
    const trunk = new THREE.MeshStandardMaterial({
      color: '#46382c',
      bumpMap: treeTextures.palmBarkBump,
      bumpScale: 0.04,
      roughness: 0.94,
    });
    const leaf0 = new THREE.MeshStandardMaterial({
      color: '#5f7e58',
      map: treeTextures.broadleafColor,
      alphaMap: treeTextures.broadleafAlpha,
      alphaTest: 0.40,
      emissive: '#142417',
      emissiveIntensity: 0.05,
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    const leaf1 = new THREE.MeshStandardMaterial({
      color: '#6f8f62',
      map: treeTextures.broadleafColor,
      alphaMap: treeTextures.broadleafAlpha,
      alphaTest: 0.40,
      emissive: '#182b18',
      emissiveIntensity: 0.06,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const leaf2 = new THREE.MeshStandardMaterial({
      color: '#4d6a4e',
      map: treeTextures.broadleafColor,
      alphaMap: treeTextures.broadleafAlpha,
      alphaTest: 0.40,
      emissive: '#112016',
      emissiveIntensity: 0.04,
      roughness: 0.86,
      side: THREE.DoubleSide,
    });
    const lawnNear = new THREE.MeshStandardMaterial({
      color: '#253c2a',
      bumpMap: envTex.lawnTex,
      bumpScale: 0.06,
      roughness: 0.96,
    });
    return { trunk, leaf0, leaf1, leaf2, lawnNear };
  }, [envTex, treeTextures]);

  useEffect(() => {
    mats.lawnNear.color.copy(env.lawnNearColor).multiplyScalar(0.82);
  }, [mats, env]);

  const batched = useMemo(() => {
    const trunkList: THREE.Matrix4[] = [];
    const leafLists: [THREE.Matrix4[], THREE.Matrix4[], THREE.Matrix4[]] = [[], [], []];
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);

    for (const t of treeSpots) {
      const s = t.scale;
      tmpQuat.setFromAxisAngle(yAxis, t.yaw);
      pos.set(t.x, 0.35 + 0.72 * s, t.z);
      scl.set(0.14 * s, 1.45 * s, 0.14 * s);
      m.compose(pos, tmpQuat, scl);
      trunkList.push(m.clone());

      const bucket = leafLists[t.hue];
      const offsets: [number, number, number, number, number, number][] = [
        [0, 1.72 * s, 0, 1.38 * s, 1.10 * s, 1.28 * s],
        [0.48 * s, 1.48 * s, 0.24 * s, 0.98 * s, 0.82 * s, 0.92 * s],
      ];
      for (const [ox, oy, oz, sx, sy, sz] of offsets) {
        const rx = ox * Math.cos(t.yaw) - oz * Math.sin(t.yaw);
        const rz = ox * Math.sin(t.yaw) + oz * Math.cos(t.yaw);
        pos.set(t.x + rx, 0.35 + oy, t.z + rz);
        scl.set(sx, sy, sz);
        m.compose(pos, tmpQuat, scl);
        bucket.push(m.clone());
      }
    }
    return { trunkList, leafLists };
  }, [treeSpots]);

  const refs = {
    trunk: useRef<THREE.InstancedMesh>(null),
    leaf0: useRef<THREE.InstancedMesh>(null),
    leaf1: useRef<THREE.InstancedMesh>(null),
    leaf2: useRef<THREE.InstancedMesh>(null),
  };

  useLayoutEffect(() => {
    const apply = (mesh: THREE.InstancedMesh | null, list: THREE.Matrix4[]) => {
      if (!mesh) return;
      list.forEach((mat, i) => mesh.setMatrixAt(i, mat));
      mesh.instanceMatrix.needsUpdate = true;
    };
    apply(refs.trunk.current, batched.trunkList);
    apply(refs.leaf0.current, batched.leafLists[0]);
    apply(refs.leaf1.current, batched.leafLists[1]);
    apply(refs.leaf2.current, batched.leafLists[2]);
  }, [batched]);

  const unitCyl = useMemo(() => new THREE.CylinderGeometry(0.45, 0.72, 1, 7), []);
  const unitCanopy = useMemo(() => createBroadleafCrownGeometry(), []);

  useEffect(() => {
    return () => {
      envTex.landNormal.dispose();
      envTex.landRough.dispose();
      envTex.lawnTex.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      unitCyl.dispose();
      unitCanopy.dispose();
    };
  }, [envTex, mats, unitCyl, unitCanopy]);

  return (
    <group name="reference-coastal-skyline" raycast={NOOP_RAYCAST}>
      {/* Coastal peninsula ground base */}
      <mesh position={[0, 0.14, -22]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[210, 0.44, 44]} />
        <meshStandardMaterial
          color="#465258"
          normalMap={envTex.landNormal}
          normalScale={new THREE.Vector2(0.28, 0.28)}
          roughnessMap={envTex.landRough}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>
      <mesh position={[0, 0.36, -11.5]} material={mats.lawnNear} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[186, 0.08, 13.0]} />
      </mesh>

      {/* === EXACT 7 FLANKING BUILDINGS MATCHING THE REFERENCE PHOTO === */}
      {REFERENCE_BUILDINGS.map((spec) => (
        <ReferenceBuilding key={spec.id} spec={spec} env={env} />
      ))}

      {/* === CONTINUOUS DARK COASTAL TREELINE GROUNDING THE FLANKING BUILDINGS === */}
      <instancedMesh ref={refs.trunk} args={[unitCyl, mats.trunk, batched.trunkList.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.leaf0} args={[unitCanopy, mats.leaf0, batched.leafLists[0].length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.leaf1} args={[unitCanopy, mats.leaf1, batched.leafLists[1].length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={refs.leaf2} args={[unitCanopy, mats.leaf2, batched.leafLists[2].length]} raycast={NOOP_RAYCAST} />
    </group>
  );
};
