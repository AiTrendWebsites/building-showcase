import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Lightformer, useGLTF } from '@react-three/drei';
import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import gsap from 'gsap';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { getFloorSpec } from '../data/units';
import { WaterfrontTower, getFloorCenterY } from './WaterfrontTower';
import {
  CutawayDollhouse,
  RESIDENCE_A_URL,
  SKY_PENTHOUSE_URL,
  getOrCreateTunedModel,
} from './CutawayDollhouse';
import { AtmosphereEffects } from './AtmosphereEffects';
import { getProceduralTextures } from '../utils/proceduralTextures';
import { useQualityProfile } from '../utils/adaptiveQuality';
import { evaluateTimeEnvironment } from '../utils/timeEnvironment';

// Hero low-angle waterfront viewpoint looking gently UP at the 31-story tower
const TOWER_HERO_POS = { x: 0, y: 4.8, z: 74.0 };
const TOWER_HERO_TARGET = { x: 0, y: 15.6, z: 0 };
const TOWER_HERO_POS_VEC = new THREE.Vector3(TOWER_HERO_POS.x, TOWER_HERO_POS.y, TOWER_HERO_POS.z);
const TOWER_HERO_TARGET_VEC = new THREE.Vector3(TOWER_HERO_TARGET.x, TOWER_HERO_TARGET.y, TOWER_HERO_TARGET.z);
const LOW_ANGLE_DY = TOWER_HERO_POS.y - TOWER_HERO_TARGET.y; // -10.8
const LOW_ANGLE_DIST = Math.hypot(LOW_ANGLE_DY, TOWER_HERO_POS.z);
const TOWER_LOW_ANGLE_POLAR = Math.acos(LOW_ANGLE_DY / LOW_ANGLE_DIST); // ~1.7156 rad (looking upward)

function getFloorCameraPose(floor: number): { camY: number; zoomZ: number; targetY: number } {
  const targetY =
    floor >= 31
      ? getFloorCenterY(31) + 0.9
      : getFloorCenterY(floor);
  const zoomZ = floor >= 31 ? 19.5 : floor <= 5 ? 18.5 : 17.5;
  const camY = Math.max(targetY - 0.45, 3.6);
  return { camY, zoomZ, targetY };
}

function applyControlsMode(controls: OrbitControlsImpl, mode: 'tower' | 'floorplan' | 'tween') {
  if (mode === 'tween') {
    controls.enabled = false;
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableRotate = false;
    controls.minDistance = 5.0;
    controls.maxDistance = 105.0;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI - 0.08;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
  } else if (mode === 'tower') {
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableRotate = false;
    controls.minDistance = LOW_ANGLE_DIST - 4;
    controls.maxDistance = LOW_ANGLE_DIST + 8;
    controls.minPolarAngle = TOWER_LOW_ANGLE_POLAR;
    controls.maxPolarAngle = TOWER_LOW_ANGLE_POLAR;
    controls.minAzimuthAngle = 0;
    controls.maxAzimuthAngle = 0;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enabled = true;
  } else {
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = 7.5;
    controls.maxDistance = 30.0;
    controls.minPolarAngle = 0.32;
    controls.maxPolarAngle = Math.PI / 2 - 0.16;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enabled = true;
  }
}

function syncControlsNoDamp(controls: OrbitControlsImpl) {
  const prevDamp = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = prevDamp;
}

const cutawayEnvCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
const prewarmedRenderers = new WeakSet<THREE.WebGLRenderer>();

/**
 * Bake the Stage 2 studio PMREM environment map ONCE per WebGLRenderer so
 * Stage 1 <-> Stage 2 transitions swap scene.environment synchronously in <0.1ms.
 */
function getOrBakeCutawayEnvMap(gl: THREE.WebGLRenderer): THREE.Texture {
  const cached = cutawayEnvCache.get(gl);
  if (cached) return cached;

  const pmrem = new THREE.PMREMGenerator(gl);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#091120');

  const disposables: Array<{ dispose: () => void }> = [];
  const addRect = (
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number],
    hex: string,
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(intensity),
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
    disposables.push(geo, mat);
  };

  // Matches museum-grade studio HDRI Lightformer layout identically
  addRect(20, 14, [0, 15, 0], [Math.PI / 2, 0, 0], '#fff4e4', 1.75);
  addRect(18, 10, [11, 8.5, 9], [-0.55, 0.45, 0], '#ffe5bd', 2.45);
  addRect(18, 9, [-13, 6.5, -8], [0, Math.PI / 3, 0], '#9ec4f2', 1.28);
  addRect(26, 20, [0, -5, 0], [-Math.PI / 2, 0, 0], '#5e4733', 0.52);

  const ringGeo = new THREE.RingGeometry(3.2, 5.0, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#f4f8ff').multiplyScalar(0.92),
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(0, 11, -8);
  ring.rotation.set(0.45, 0, 0);
  envScene.add(ring);
  disposables.push(ringGeo, ringMat);

  const rt = pmrem.fromScene(envScene, 0.04);
  disposables.forEach((d) => d.dispose());
  pmrem.dispose();

  cutawayEnvCache.set(gl, rt.texture);
  return rt.texture;
}

/**
 * CutawayEnv
 * Provides the cached studio PMREM map via <Environment map={...} /> with zero cubemap rebuild.
 */
const CutawayEnv: React.FC = React.memo(() => {
  const { gl } = useThree();
  const envMap = useMemo(() => getOrBakeCutawayEnvMap(gl), [gl]);
  return <Environment map={envMap} environmentIntensity={0.96} />;
});
CutawayEnv.displayName = 'CutawayEnv';

/**
 * CutawayPrewarmer
 * During Stage 1 idle, caches the studio PMREM map, compiles all unique Stage 2 GLB
 * shaders against an offscreen HalfFloatType render target (matching EffectComposer's
 * NoToneMapping + LinearSRGBColorSpace programCacheKey!), then flushes a single 2x2
 * offscreen draw once KHR_parallel_shader_compile finishes so WebGLProgram.onFirstUse()
 * (getProgramInfoLog / getShaderInfoLog) never freezes the first Stage 1 -> Stage 2 frame.
 */
const CutawayPrewarmer: React.FC<{
  shadowMapSize: number;
  onReady: () => void;
}> = React.memo(({ shadowMapSize, onReady }) => {
  const { gl } = useThree();
  const phGltf = useGLTF(SKY_PENTHOUSE_URL);
  const resGltf = useGLTF(RESIDENCE_A_URL);

  useEffect(() => {
    if (prewarmedRenderers.has(gl)) {
      onReady();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    const envMap = getOrBakeCutawayEnvMap(gl);
    const phModel = getOrCreateTunedModel(SKY_PENTHOUSE_URL, phGltf.scene);
    const resModel = getOrCreateTunedModel(RESIDENCE_A_URL, resGltf.scene);

    // Tiny HalfFloatType RT matches EffectComposer's exact shader cache key:
    // toneMapping = NoToneMapping, outputColorSpace = LinearSRGBColorSpace.
    const warmRT = new THREE.WebGLRenderTarget(2, 2, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const warmCam = new THREE.PerspectiveCamera(34, 1, 0.25, 100);
    warmCam.position.set(0, 2, 10);
    warmCam.lookAt(0, 0, 0);

    // Lightweight proxy scene sharing cached geometries & materials (never reparents R3F nodes)
    const proxyScene = new THREE.Scene();
    proxyScene.fog = null;
    proxyScene.environment = envMap;

    // Exact match to CutawayDollhouse light counts (1 ambient, 2 dir w/ 1 shadow, 1 hemi, 3 point)
    proxyScene.add(new THREE.AmbientLight('#ffeede', 0.32));
    const keyLight = new THREE.DirectionalLight('#ffedd2', 1.12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    keyLight.shadow.radius = 4;
    proxyScene.add(keyLight);
    proxyScene.add(new THREE.DirectionalLight('#7ea8dc', 0.50));
    proxyScene.add(new THREE.HemisphereLight('#a9c4e8', '#281f16', 0.36));
    proxyScene.add(new THREE.PointLight('#ffc97a', 10.8, 13, 2));
    proxyScene.add(new THREE.PointLight('#ffd28c', 7.2, 11, 2));
    proxyScene.add(new THREE.PointLight('#ffcb80', 4.2, 11, 2));

    const seenKeys = new Set<string>();
    const addUniqueProxies = (root: THREE.Group) => {
      root.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        let needsCompile = false;
        const flags = `${child.receiveShadow ? 1 : 0}:${child.castShadow ? 1 : 0}`;
        for (const m of mats) {
          const key = `${m.uuid}:${flags}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            needsCompile = true;
          }
        }
        if (needsCompile) {
          const proxy = new THREE.Mesh(child.geometry, child.material);
          proxy.castShadow = child.castShadow;
          proxy.receiveShadow = child.receiveShadow;
          proxy.frustumCulled = false;
          proxyScene.add(proxy);
        }
      });
    };

    addUniqueProxies(phModel);
    addUniqueProxies(resModel);

    prewarmedRenderers.add(gl);

    const cleanup = () => {
      warmRT.dispose();
      keyLight.dispose();
      proxyScene.clear();
    };

    const flushAndFinish = () => {
      if (cancelled) {
        cleanup();
        return;
      }
      // Programs have finished background compilation; a single 2x2 offscreen draw runs
      // WebGLProgram.onFirstUse() (getProgramInfoLog / getShaderInfoLog) during idle.
      const prevRT = gl.getRenderTarget();
      const prevAutoClear = gl.autoClear;
      const prevShadowAutoUpdate = gl.shadowMap.autoUpdate;
      try {
        gl.autoClear = true;
        gl.shadowMap.autoUpdate = false;
        gl.setRenderTarget(warmRT);
        gl.render(proxyScene, warmCam);
      } finally {
        gl.setRenderTarget(prevRT);
        gl.autoClear = prevAutoClear;
        gl.shadowMap.autoUpdate = prevShadowAutoUpdate;
      }
      cleanup();
      // Defer warm mount commit to the next frame so React reconciliation doesn't share this frame
      rafId = requestAnimationFrame(() => {
        if (!cancelled) onReady();
      });
    };

    const prevRT = gl.getRenderTarget();
    if (typeof gl.compileAsync === 'function') {
      let compilePromise: Promise<THREE.Object3D>;
      try {
        gl.setRenderTarget(warmRT);
        compilePromise = gl.compileAsync(proxyScene, warmCam, proxyScene);
      } finally {
        gl.setRenderTarget(prevRT);
      }
      compilePromise.then(flushAndFinish, () => {
        cleanup();
        if (!cancelled) onReady();
      });
    } else {
      try {
        gl.setRenderTarget(warmRT);
        gl.compile(proxyScene, warmCam, proxyScene);
      } finally {
        gl.setRenderTarget(prevRT);
      }
      flushAndFinish();
    }

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [gl, phGltf.scene, resGltf.scene, shadowMapSize, onReady]);

  return null;
});
CutawayPrewarmer.displayName = 'CutawayPrewarmer';

/**
 * SceneCameraRig
 * Calm, grounded architectural camera rig with zero mid-tween React re-renders:
 * - Tower Hero: completely fixed dramatic low-angle waterfront view.
 * - Floor Zoom-In: unobstructed GSAP fly-in straight to the clicked floor band (1–31).
 * - Floor Zoom-Out: smooth GSAP pull-back from the origin floor right out to Tower Hero.
 * - Cutaway Dollhouse: elevated angled 3/4 isometric studio view offset cleanly beside the sidebar.
 */
const SceneCameraRig: React.FC<{
  reducedMotion: boolean;
}> = ({ reducedMotion }) => {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const selectedFloor = useShowcaseStore((s) => s.selectedFloor);
  const isZoomingToFloor = useShowcaseStore((s) => s.isZoomingToFloor);
  const zoomTargetFloor = useShowcaseStore((s) => s.zoomTargetFloor);
  const finishFloorZoom = useShowcaseStore((s) => s.finishFloorZoom);
  const isZoomingOutFromFloor = useShowcaseStore((s) => s.isZoomingOutFromFloor);
  const zoomOutOriginFloor = useShowcaseStore((s) => s.zoomOutOriginFloor);
  const finishZoomOut = useShowcaseStore((s) => s.finishZoomOut);
  const activeRoomId = useShowcaseStore((s) => s.activeRoomId);
  const isTransitioningRoom = useShowcaseStore((s) => s.isTransitioningRoom);

  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const activeTween = useRef<gsap.core.Timeline | null>(null);
  const isTweeningRef = useRef(false);
  const viewStageRef = useRef(viewStage);
  viewStageRef.current = viewStage;

  const killActiveTween = useCallback(() => {
    if (activeTween.current) {
      activeTween.current.kill();
      activeTween.current = null;
    }
    isTweeningRef.current = false;
  }, []);

  // Initialize OrbitControls target once (never via inline JSX array literals that reset target on re-render)
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.target.set(TOWER_HERO_TARGET.x, TOWER_HERO_TARGET.y, TOWER_HERO_TARGET.z);
    syncControlsNoDamp(controls);
  }, []);

  // Smooth tower hero & cutaway studio camera positioning
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (isZoomingToFloor || isZoomingOutFromFloor || isTransitioningRoom) return;

    killActiveTween();

    if (viewStage === 'tower') {
      const atHero =
        camera.position.distanceTo(TOWER_HERO_POS_VEC) < 0.08 &&
        controls.target.distanceTo(TOWER_HERO_TARGET_VEC) < 0.08;
      if (atHero || reducedMotion || camera.position.z >= 70) {
        camera.position.set(TOWER_HERO_POS.x, TOWER_HERO_POS.y, TOWER_HERO_POS.z);
        controls.target.set(TOWER_HERO_TARGET.x, TOWER_HERO_TARGET.y, TOWER_HERO_TARGET.z);
        syncControlsNoDamp(controls);
        applyControlsMode(controls, 'tower');
        return;
      }

      applyControlsMode(controls, 'tween');
      if (camera.position.z < 40) {
        camera.position.set(TOWER_HERO_POS.x, TOWER_HERO_POS.y, TOWER_HERO_POS.z + 6);
        controls.target.set(TOWER_HERO_TARGET.x, TOWER_HERO_TARGET.y, TOWER_HERO_TARGET.z);
        syncControlsNoDamp(controls);
      }

      isTweeningRef.current = true;
      const tl = gsap.timeline({
        defaults: { duration: 0.9, ease: 'power3.out' },
        onUpdate: () => syncControlsNoDamp(controls),
        onComplete: () => {
          if (activeTween.current === tl) activeTween.current = null;
          isTweeningRef.current = false;
          syncControlsNoDamp(controls);
          applyControlsMode(controls, 'tower');
        },
      });
      tl.to(camera.position, TOWER_HERO_POS, 0).to(controls.target, TOWER_HERO_TARGET, 0);
      activeTween.current = tl;
    } else if (viewStage === 'floorplan') {
      const spec = getFloorSpec(selectedFloor);
      const isPH = spec.cutawayType === 'sky-penthouse';
      const targetPos = isPH
        ? { x: 8.8, y: 13.4, z: 22.0 }
        : { x: -5.4, y: 12.2, z: 21.8 };
      const lookAt = isPH
        ? { x: 0.9, y: 0.3, z: -0.2 }
        : { x: 0.85, y: 0.3, z: -0.25 };

      if (reducedMotion) {
        camera.position.set(targetPos.x, targetPos.y, targetPos.z);
        controls.target.set(lookAt.x, lookAt.y, lookAt.z);
        syncControlsNoDamp(controls);
        applyControlsMode(controls, 'floorplan');
        return;
      }

      applyControlsMode(controls, 'tween');
      camera.position.set(0, 1.15, 18.2);
      controls.target.set(0, 0.45, 0);
      syncControlsNoDamp(controls);

      isTweeningRef.current = true;
      const tl = gsap.timeline({
        defaults: { duration: 1.15, ease: 'power3.inOut' },
        onUpdate: () => syncControlsNoDamp(controls),
        onComplete: () => {
          if (activeTween.current === tl) activeTween.current = null;
          isTweeningRef.current = false;
          syncControlsNoDamp(controls);
          applyControlsMode(controls, 'floorplan');
        },
      });
      tl.to(camera.position, targetPos, 0).to(controls.target, lookAt, 0);
      activeTween.current = tl;
    }

    return () => {
      killActiveTween();
    };
  }, [
    viewStage,
    selectedFloor,
    isZoomingToFloor,
    isZoomingOutFromFloor,
    isTransitioningRoom,
    reducedMotion,
    camera,
    killActiveTween,
  ]);

  // Smooth unobstructed floor-click ZOOM-IN directly to the selected floor band (1–31)
  useEffect(() => {
    if (!isZoomingToFloor || zoomTargetFloor === null) return;
    const controls = controlsRef.current;
    if (!controls) return;
    killActiveTween();

    const { camY, zoomZ, targetY } = getFloorCameraPose(zoomTargetFloor);
    applyControlsMode(controls, 'tween');

    if (reducedMotion) {
      camera.position.set(0, camY, zoomZ);
      controls.target.set(0, targetY, 0);
      syncControlsNoDamp(controls);
      finishFloorZoom();
      return;
    }

    isTweeningRef.current = true;
    const tl = gsap.timeline({
      defaults: { duration: 1.12, ease: 'power3.inOut' },
      onUpdate: () => syncControlsNoDamp(controls),
      onComplete: () => {
        if (activeTween.current === tl) activeTween.current = null;
        isTweeningRef.current = false;
        syncControlsNoDamp(controls);
        finishFloorZoom();
      },
    });
    tl.to(camera.position, { x: 0, y: camY, z: zoomZ }, 0).to(
      controls.target,
      { x: 0, y: targetY, z: 0 },
      0
    );

    activeTween.current = tl;
    return () => {
      tl.kill();
      if (activeTween.current === tl) {
        activeTween.current = null;
        isTweeningRef.current = false;
      }
    };
  }, [isZoomingToFloor, zoomTargetFloor, finishFloorZoom, reducedMotion, camera, killActiveTween]);

  // Smooth flat-to-homepage ZOOM-OUT straight back from the origin floor to Tower Hero
  useEffect(() => {
    if (!isZoomingOutFromFloor || zoomOutOriginFloor === null) return;
    const controls = controlsRef.current;
    if (!controls) return;
    killActiveTween();

    applyControlsMode(controls, 'tween');

    if (reducedMotion) {
      camera.position.set(TOWER_HERO_POS.x, TOWER_HERO_POS.y, TOWER_HERO_POS.z);
      controls.target.set(TOWER_HERO_TARGET.x, TOWER_HERO_TARGET.y, TOWER_HERO_TARGET.z);
      syncControlsNoDamp(controls);
      applyControlsMode(controls, 'tower');
      finishZoomOut();
      return;
    }

    const { camY, zoomZ, targetY } = getFloorCameraPose(zoomOutOriginFloor);
    camera.position.set(0, camY, zoomZ);
    controls.target.set(0, targetY, 0);
    syncControlsNoDamp(controls);

    isTweeningRef.current = true;
    const tl = gsap.timeline({
      defaults: { duration: 1.18, ease: 'power3.inOut' },
      onUpdate: () => syncControlsNoDamp(controls),
      onComplete: () => {
        if (activeTween.current === tl) activeTween.current = null;
        isTweeningRef.current = false;
        syncControlsNoDamp(controls);
        applyControlsMode(controls, 'tower');
        finishZoomOut();
      },
    });
    tl.to(camera.position, TOWER_HERO_POS, 0).to(controls.target, TOWER_HERO_TARGET, 0);

    activeTween.current = tl;
    return () => {
      tl.kill();
      if (activeTween.current === tl) {
        activeTween.current = null;
        isTweeningRef.current = false;
      }
    };
  }, [isZoomingOutFromFloor, zoomOutOriginFloor, finishZoomOut, reducedMotion, camera, killActiveTween]);

  // Smooth cinematic low swoop dive into the clicked room (0.64s finishes cleanly before store's 660ms stage handoff)
  useEffect(() => {
    if (!isTransitioningRoom || !activeRoomId) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const spec = getFloorSpec(selectedFloor);
    const rm = spec.rooms.find((r) => r.id === activeRoomId);
    if (!rm) return;

    killActiveTween();
    applyControlsMode(controls, 'tween');

    if (reducedMotion) {
      camera.position.set(rm.zoomTarget[0] - 1.0, rm.zoomTarget[1] + 1.15, rm.zoomTarget[2] + 3.0);
      controls.target.set(rm.zoomTarget[0] - 0.4, rm.zoomTarget[1] + 0.1, rm.zoomTarget[2] - 2.2);
      syncControlsNoDamp(controls);
      return;
    }

    isTweeningRef.current = true;
    const tl = gsap.timeline({
      defaults: { duration: 0.64, ease: 'power3.inOut' },
      onUpdate: () => syncControlsNoDamp(controls),
      onComplete: () => {
        if (activeTween.current === tl) activeTween.current = null;
        isTweeningRef.current = false;
        syncControlsNoDamp(controls);
      },
    });
    tl.to(
      camera.position,
      {
        x: rm.zoomTarget[0] - 1.0,
        y: rm.zoomTarget[1] + 1.15,
        z: rm.zoomTarget[2] + 3.0,
      },
      0
    ).to(
      controls.target,
      {
        x: rm.zoomTarget[0] - 0.4,
        y: rm.zoomTarget[1] + 0.1,
        z: rm.zoomTarget[2] - 2.2,
      },
      0
    );
    activeTween.current = tl;
    return () => {
      tl.kill();
      if (activeTween.current === tl) {
        activeTween.current = null;
        isTweeningRef.current = false;
      }
    };
  }, [isTransitioningRoom, activeRoomId, selectedFloor, reducedMotion, camera, killActiveTween]);

  // Keep OrbitControls JSX props completely stable so React never churns controls mid-tween;
  // enable/disable, damping, and angle/distance limits are managed imperatively via applyControlsMode.
  const handleControlsStart = useCallback(() => {
    const controls = controlsRef.current;
    if (controls && isTweeningRef.current && !activeTween.current) {
      isTweeningRef.current = false;
      applyControlsMode(controls, viewStageRef.current === 'tower' ? 'tower' : 'floorplan');
    }
  }, []);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      onStart={handleControlsStart}
    />
  );
};

export const Scene: React.FC = () => {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const timeOfDay = useShowcaseStore((s) => s.timeOfDay);
  const isZoomingToFloor = useShowcaseStore((s) => s.isZoomingToFloor);
  const isZoomingOutFromFloor = useShowcaseStore((s) => s.isZoomingOutFromFloor);
  const isTransitioningRoom = useShowcaseStore((s) => s.isTransitioningRoom);
  const env = useMemo(() => evaluateTimeEnvironment(timeOfDay), [timeOfDay]);
  const dusk = env.dusk;

  const quality = useQualityProfile();
  const studioNavyMap = useMemo(() => getProceduralTextures().studioNavyMap, []);
  const showCanvas = viewStage === 'tower' || viewStage === 'floorplan';
  const [prewarmEnabled, setPrewarmEnabled] = useState(false);
  const [cutawayWarmMounted, setCutawayWarmMounted] = useState(false);
  const handlePrewarmReady = useCallback(() => {
    if (quality.tier !== 'low') setCutawayWarmMounted(true);
  }, [quality.tier]);

  // Begin background shader prewarming shortly after Stage 1 first paint settles
  useEffect(() => {
    if (!showCanvas || quality.tier === 'low') return;
    const timer = window.setTimeout(() => setPrewarmEnabled(true), 120);
    return () => window.clearTimeout(timer);
  }, [showCanvas, quality.tier]);

  if (!showCanvas) return null;

  const isTower = viewStage === 'tower';
  const envResolution = quality.tier === 'low' ? 128 : 256;
  const shouldMountCutaway = !isTower || cutawayWarmMounted;

  return (
    <div className="fixed inset-0 opacity-100">
      <Canvas
        shadows="soft"
        dpr={quality.dpr}
        camera={{ fov: isTower ? 35 : 34, near: 0.25, far: 260, position: [0, TOWER_HERO_POS.y, TOWER_HERO_POS.z] }}
        onCreated={({ gl }) => {
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isTower ? env.exposure : 0.98,
        }}
      >
        {isTower ? (
          <color attach="background" args={[env.skyMid.getStyle()]} />
        ) : (
          <primitive object={studioNavyMap} attach="background" />
        )}

        {isTower ? (
          <>
            {/* Multi-lobe dynamic Morning/Afternoon/Evening/Night HDRI reflection dome */}
            <Environment
              key={`env-tower-${env.preset}`}
              resolution={envResolution}
              frames={1}
              environmentIntensity={env.envIntensity}
            >
              <Lightformer
                form="circle"
                intensity={1.35}
                position={[0, 26, -4]}
                rotation={[Math.PI / 2, 0, 0]}
                scale={36}
                color={env.skyZenith.getStyle()}
              />
              <Lightformer
                form="rect"
                intensity={1.65}
                position={[0, 2.8, -26]}
                scale={[64, 7.5, 1]}
                color={env.skyHorizon.getStyle()}
              />
              <Lightformer
                form="rect"
                intensity={2.05}
                position={[env.sunPos[0] * 0.6, Math.max(6, env.sunPos[1] * 0.4), 8]}
                rotation={[0, env.sunPos[0] >= 0 ? -Math.PI / 2 : Math.PI / 2, 0]}
                scale={[22, 12, 1]}
                color={env.sunColor.getStyle()}
              />
              <Lightformer
                form="rect"
                intensity={1.55}
                position={[0, 14, 22]}
                scale={[32, 14, 1]}
                color={env.skyMid.getStyle()}
              />
              <Lightformer
                form="rect"
                intensity={0.95}
                position={[-22, 12, -8]}
                rotation={[0, Math.PI / 2, 0]}
                scale={[20, 12, 1]}
                color={env.fillColor.getStyle()}
              />
              <Lightformer
                form="rect"
                intensity={0.62}
                position={[0, -10, 12]}
                rotation={[-Math.PI / 2, 0, 0]}
                scale={[46, 32, 1]}
                color={env.hemiGround.getStyle()}
              />
            </Environment>
            <ambientLight intensity={env.ambientIntensity} color={env.ambientColor.getStyle()} />
            <directionalLight
              position={env.sunPos}
              intensity={env.sunIntensity}
              color={env.sunColor.getStyle()}
              castShadow
              shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
              shadow-radius={4}
              shadow-camera-left={-38}
              shadow-camera-right={38}
              shadow-camera-top={42}
              shadow-camera-bottom={-8}
              shadow-camera-near={10}
              shadow-camera-far={120}
              shadow-bias={-0.0004}
              shadow-normalBias={0.035}
            />
            <directionalLight
              position={[-env.sunPos[0] * 0.65, 16, 18]}
              intensity={env.fillIntensity}
              color={env.fillColor.getStyle()}
            />
            <hemisphereLight
              args={[
                env.hemiSky.getStyle(),
                env.hemiGround.getStyle(),
                env.hemiIntensity,
              ]}
            />
            <Suspense fallback={null}>
              <WaterfrontTower />
              <AtmosphereEffects
                mode="tower"
                dusk={dusk}
                particleCount={quality.particleCount}
                enableVolumetrics={quality.enableVolumetrics}
                reducedMotion={quality.reducedMotion}
              />
            </Suspense>
            {prewarmEnabled && (
              <Suspense fallback={null}>
                <CutawayPrewarmer
                  shadowMapSize={quality.shadowMapSize}
                  onReady={handlePrewarmReady}
                />
              </Suspense>
            )}
          </>
        ) : (
          <CutawayEnv />
        )}

        {/* Keep Stage 2 cutaway & reflector FBO warm after idle prewarm (visible=false skips rendering & lights cleanly on Stage 1) */}
        {shouldMountCutaway && (
          <group visible={!isTower}>
            <Suspense fallback={null}>
              <CutawayDollhouse active={!isTower} />
              {!isTower && (
                <AtmosphereEffects
                  mode="cutaway"
                  dusk={dusk}
                  particleCount={quality.particleCount}
                  enableVolumetrics={quality.enableVolumetrics}
                  reducedMotion={quality.reducedMotion}
                />
              )}
            </Suspense>
          </group>
        )}

        <SceneCameraRig reducedMotion={quality.reducedMotion} />

        {quality.enablePostFX && (
          <EffectComposer multisampling={quality.multisampling}>
            <Bloom
              mipmapBlur
              luminanceThreshold={1.0}
              intensity={
                isTower
                  ? isZoomingToFloor
                    ? env.bloomIntensity + 0.16
                    : isZoomingOutFromFloor
                      ? env.bloomIntensity + 0.12
                      : env.bloomIntensity
                  : isTransitioningRoom
                    ? 0.42
                    : 0.26
              }
              radius={0.58}
            />
            <BrightnessContrast brightness={0.01} contrast={isTower ? 0.02 : 0.04} />
            <HueSaturation saturation={isTower ? 0.0 : -0.02} />
            <Vignette eskil={false} offset={0.34} darkness={isTower ? 0.16 : 0.28} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
};
