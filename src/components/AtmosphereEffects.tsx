import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralTextures } from '../utils/proceduralTextures';

export interface AtmosphereEffectsProps {
  mode: 'tower' | 'cutaway';
  dusk?: number;
  particleCount: number;
  enableVolumetrics: boolean;
  reducedMotion: boolean;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMode;

  attribute float aSeed;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aWarmth;

  varying float vAlpha;
  varying float vWarmth;
  varying float vTwinkle;

  // Lightweight trig FBM-style drift for smooth organic floating motion
  vec3 organicDrift(vec3 p, float t, float seed) {
    float s1 = seed * 6.2831853;
    float s2 = seed * 13.713;
    float driftRate = mix(0.22, 0.14, uMode);
    float tt = t * driftRate;

    float dx = sin(tt * 0.72 + s1 + p.y * 0.45) * 0.55
             + sin(tt * 1.38 + s2 * 0.7 + p.z * 0.35) * 0.25;
    float dy = cos(tt * 0.48 + s2 + p.x * 0.32) * 0.36
             + sin(tt * 0.91 + s1 * 1.3) * 0.18;
    float dz = cos(tt * 0.64 + s1 * 0.8 + p.x * 0.28) * 0.42
             + sin(tt * 1.15 + s2 * 0.5) * 0.20;

    float amp = mix(0.45, 1.35, uMode);
    return vec3(dx, dy, dz) * amp;
  }

  void main() {
    vec3 displaced = position + organicDrift(position, uTime, aSeed);
    // Gentle slow vertical wrap-like breathing rather than abrupt teleportation
    displaced.y += sin(uTime * 0.18 + aSeed * 19.0) * mix(0.18, 0.45, uMode);

    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    float dist = max(1.5, -mvPosition.z);
    float baseScale = mix(62.0, 145.0, uMode);
    float ptSize = aSize * uPixelRatio * (baseScale / dist);
    gl_PointSize = clamp(ptSize, 1.5, mix(11.0, 15.0, uMode) * uPixelRatio);

    vTwinkle = 0.76 + 0.24 * sin(uTime * (0.55 + aSeed * 0.65) + aSeed * 31.4);
    vAlpha = aAlpha;
    vWarmth = aWarmth;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform sampler2D uSprite;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uGlobalOpacity;

  varying float vAlpha;
  varying float vWarmth;
  varying float vTwinkle;

  void main() {
    vec4 sprite = texture2D(uSprite, gl_PointCoord);
    float mask = sprite.a * max(sprite.r, max(sprite.g, sprite.b));
    if (mask < 0.01) discard;

    vec3 col = mix(uColorA, uColorB, vWarmth);
    float alpha = mask * vAlpha * vTwinkle * uGlobalOpacity;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const VOLUMETRIC_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VOLUMETRIC_FRAG = /* glsl */ `
  uniform sampler2D uShaftMap;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSoftEdge;
  uniform float uSeed;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.02 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    // Radial bell-curve falloff across beam width so quad edges are never visible
    float centeredX = (vUv.x - 0.5) * 2.0;
    // Slight natural widening from source (top, vUv.y = 1) to floor (bottom, vUv.y = 0)
    float spread = mix(1.05, 0.52, vUv.y);
    float radial = exp(-(centeredX * centeredX) / (spread * spread * uSoftEdge));
    float edgeKill = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);

    // Axial fade: soft birth at source, silky fade at bottom before ground contact
    float axialTop = smoothstep(1.0, 0.72, vUv.y);
    float axialBot = smoothstep(0.0, 0.42, vUv.y);
    float axial = axialTop * axialBot;

    // Gentle animated FBM shaft striations
    vec2 nUv = vec2(vUv.x * 3.8 + uSeed + uTime * 0.018, vUv.y * 1.4 - uTime * 0.025);
    float shafts = fbm(nUv);
    float detail = mix(0.68, 1.18, shafts);

    // Blend subtle procedural lightShaftMap texture (CanvasTexture flipY keeps apex at vUv.y = 1)
    vec4 tex = texture2D(uShaftMap, vec2(vUv.x, vUv.y));
    float shaftTex = tex.a * max(tex.r, max(tex.g, tex.b));
    float mapMask = mix(0.55, shaftTex, 0.55);

    // Soften steep grazing edges
    float facing = pow(abs(dot(vNormalView, vViewDir)), 0.35);

    float intensity = radial * edgeKill * axial * detail * mapMask * facing * uOpacity;
    gl_FragColor = vec4(uColor * intensity, intensity);
  }
`;

const DustParticles: React.FC<{
  mode: 'tower' | 'cutaway';
  dusk: number;
  count: number;
  reducedMotion: boolean;
}> = ({ mode, dusk, count, reducedMotion }) => {
  const { gl } = useThree();
  const timeRef = useRef(0);
  const particleGlowMap = useMemo(() => getProceduralTextures().particleGlowMap, []);
  const safeCount = Math.max(0, Math.floor(count));

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const rand = seededRandom(mode === 'cutaway' ? 401 : 709);
    const positions = new Float32Array(safeCount * 3);
    const seeds = new Float32Array(safeCount);
    const sizes = new Float32Array(safeCount);
    const alphas = new Float32Array(safeCount);
    const warmth = new Float32Array(safeCount);

    for (let i = 0; i < safeCount; i++) {
      if (mode === 'cutaway') {
        // Delicate warm champagne dust motes hovering around the floating floor plan
        const angle = rand() * Math.PI * 2;
        const radius = Math.pow(rand(), 0.68);
        positions[i * 3] = -1.0 + Math.cos(angle) * radius * 10.6;
        positions[i * 3 + 1] = 0.25 + rand() * 4.8;
        positions[i * 3 + 2] = Math.sin(angle) * radius * 6.4;
        sizes[i] = 1.15 + rand() * 2.15;
        alphas[i] = 0.18 + rand() * 0.20;
      } else {
        // Sparse coastal evening mist/light specks framing tower podium & crown
        positions[i * 3] = (rand() - 0.5) * 66.0;
        positions[i * 3 + 1] = 2.0 + Math.pow(rand(), 0.85) * 32.0;
        positions[i * 3 + 2] = -8.0 + rand() * 34.0;
        sizes[i] = 1.2 + rand() * 2.6;
        alphas[i] = 0.16 + rand() * 0.18;
      }
      seeds[i] = rand();
      warmth[i] = rand();
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setAttribute('aWarmth', new THREE.BufferAttribute(warmth, 1));
    return geo;
  }, [mode, safeCount]);

  const material = useMemo(() => {
    const isTower = mode === 'tower';
    return new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uMode: { value: isTower ? 1.0 : 0.0 },
        uSprite: { value: particleGlowMap },
        uColorA: { value: new THREE.Color(isTower ? '#c5dff8' : '#fff4e0') },
        uColorB: { value: new THREE.Color(isTower ? '#ffdba0' : '#e8caa0') },
        uGlobalOpacity: { value: isTower ? 0.72 : 0.82 },
      },
    });
  }, [mode, particleGlowMap, gl]);

  useEffect(() => {
    if (mode === 'tower') {
      material.uniforms.uColorA.value.set('#c5dff8').lerp(new THREE.Color('#a4c6ef'), dusk * 0.55);
      material.uniforms.uColorB.value.set('#ffdba0').lerp(new THREE.Color('#ffc478'), dusk * 0.45);
      material.uniforms.uGlobalOpacity.value = 0.65 + dusk * 0.25;
    }
  }, [mode, dusk, material]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    if (!reducedMotion) {
      timeRef.current += Math.min(delta, 0.05);
    }
    material.uniforms.uTime.value = timeRef.current;
    material.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
  });

  if (safeCount <= 0) return null;

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={8} />;
};

interface ShaftSpec {
  position: [number, number, number];
  rotation: [number, number, number];
  size: [number, number];
  color: string;
  opacity: number;
  softEdge: number;
  seed: number;
}

const VolumetricShaft: React.FC<{
  spec: ShaftSpec;
  lightShaftMap: THREE.Texture;
  reducedMotion: boolean;
}> = ({ spec, lightShaftMap, reducedMotion }) => {
  const timeRef = useRef(0);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_VERT,
      fragmentShader: VOLUMETRIC_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uShaftMap: { value: lightShaftMap },
        uColor: { value: new THREE.Color(spec.color) },
        uTime: { value: 0 },
        uOpacity: { value: spec.opacity },
        uSoftEdge: { value: spec.softEdge },
        uSeed: { value: spec.seed },
      },
    });
  }, [lightShaftMap, spec.color, spec.opacity, spec.softEdge, spec.seed]);

  useEffect(() => {
    material.uniforms.uColor.value.set(spec.color);
    material.uniforms.uOpacity.value = spec.opacity;
  }, [spec.color, spec.opacity, material]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((_, delta) => {
    if (!reducedMotion) {
      timeRef.current += Math.min(delta, 0.05);
    }
    material.uniforms.uTime.value = timeRef.current;
  });

  return (
    <mesh
      position={spec.position}
      rotation={spec.rotation}
      material={material}
      renderOrder={6}
      raycast={() => null}
    >
      <planeGeometry args={[spec.size[0], spec.size[1], 1, 1]} />
    </mesh>
  );
};

export const AtmosphereEffects: React.FC<AtmosphereEffectsProps> = ({
  mode,
  dusk = 0,
  particleCount,
  enableVolumetrics,
  reducedMotion,
}) => {
  const lightShaftMap = useMemo(() => getProceduralTextures().lightShaftMap, []);

  const shafts = useMemo<ShaftSpec[]>(() => {
    if (mode === 'tower') {
      const goldenTint = new THREE.Color('#ffdfa8')
        .lerp(new THREE.Color('#ffd08a'), dusk * 0.5)
        .getStyle();
      const coolTint = new THREE.Color('#a6d2f8')
        .lerp(new THREE.Color('#7aa8e2'), dusk * 0.6)
        .getStyle();
      return [
        // Subtle golden twilight ray descending softly across the hero tower crown
        {
          position: [8.5, 25.5, -5.5],
          rotation: [0.06, -0.14, 0.34],
          size: [26, 46],
          color: goldenTint,
          opacity: 0.068 + dusk * 0.025,
          softEdge: 0.44,
          seed: 1.7,
        },
        // Delicate warm rim haze framing the podium colonnade edge
        {
          position: [-12.0, 12.5, 4.5],
          rotation: [0.05, 0.16, -0.26],
          size: [22, 30],
          color: coolTint,
          opacity: 0.042 + dusk * 0.015,
          softEdge: 0.5,
          seed: 4.3,
        },
      ];
    }

    // Cutaway museum-gallery overhead spotlight haze across the floor plan
    return [
      {
        position: [1.6, 5.8, -0.8],
        rotation: [0.18, -0.22, 0.28],
        size: [19, 14.5],
        color: '#ffecd2',
        opacity: 0.072,
        softEdge: 0.48,
        seed: 2.1,
      },
      {
        position: [-5.6, 5.2, -1.6],
        rotation: [0.12, 0.25, -0.24],
        size: [14, 12.5],
        color: '#9ec4ee',
        opacity: 0.038,
        softEdge: 0.52,
        seed: 6.4,
      },
    ];
  }, [mode, dusk]);

  return (
    <group name={`atmosphere-${mode}`}>
      <DustParticles
        mode={mode}
        dusk={dusk}
        count={particleCount}
        reducedMotion={reducedMotion}
      />
      {enableVolumetrics &&
        shafts.map((spec, idx) => (
          <VolumetricShaft
            key={`${mode}-shaft-${idx}`}
            spec={spec}
            lightShaftMap={lightShaftMap}
            reducedMotion={reducedMotion}
          />
        ))}
    </group>
  );
};
