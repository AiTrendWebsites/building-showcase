import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates a high-resolution (2048x1024) 4x4 architectural luxury apartment bay atlas.
 * Each tile portrays genuine recessed room depth: shadowed ceilings, warm cove strips,
 * sheer pleated linen curtains, living/dining/bedroom furniture silhouettes, and natural
 * dusk lighting gradients — never flat yellow boxes.
 */
export function createApartmentInteriorAtlas(): THREE.CanvasTexture {
  const W = 2048;
  const H = 1024;
  const cols = 4;
  const rows = 4;
  const tw = W / cols;
  const th = H / rows;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(4099);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const x0 = col * tw;
      const y0 = row * th;

      // Occupancy mood distribution:
      // 0..5   -> moody dark unlit dusk interiors (cool slate-blue shadows)
      // 6..10  -> soft warm indirect evening ambiance
      // 11..15 -> rich glowing luxury living/dining/bedroom salons
      const mood = idx <= 5 ? 0 : idx <= 10 ? 1 : 2;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, tw, th);
      ctx.clip();

      // 1. Base recessed interior room depth gradient (dark top ceiling -> soft wall -> warm floor bounce)
      const bg = ctx.createLinearGradient(x0, y0, x0, y0 + th);
      if (mood === 0) {
        bg.addColorStop(0.0, '#0a1420');
        bg.addColorStop(0.25, '#132436');
        bg.addColorStop(0.68, '#172b3e');
        bg.addColorStop(1.0, '#0c1622');
      } else if (mood === 1) {
        bg.addColorStop(0.0, '#2c2219');
        bg.addColorStop(0.18, '#6e5236');
        bg.addColorStop(0.55, '#8c6b47');
        bg.addColorStop(0.84, '#59422b');
        bg.addColorStop(1.0, '#241a12');
      } else {
        bg.addColorStop(0.0, '#4a3520');
        bg.addColorStop(0.14, '#c79a63');
        bg.addColorStop(0.45, '#e8be82');
        bg.addColorStop(0.76, '#b08049');
        bg.addColorStop(1.0, '#3e2b18');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(x0, y0, tw, th);

      // 2. Subtle perspective ceiling plane + side walls for true 3D room depth illusion
      const ceilH = th * 0.22;
      const sideW = tw * (0.14 + rand() * 0.08);
      const ceilGrad = ctx.createLinearGradient(x0, y0, x0, y0 + ceilH);
      ceilGrad.addColorStop(0.0, mood === 0 ? '#060c14' : mood === 1 ? '#2a2016' : '#5e4326');
      ceilGrad.addColorStop(1.0, mood === 0 ? '#162738' : mood === 1 ? '#916d47' : '#f2cf96');
      ctx.fillStyle = ceilGrad;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + tw, y0);
      ctx.lineTo(x0 + tw - sideW, y0 + ceilH);
      ctx.lineTo(x0 + sideW, y0 + ceilH);
      ctx.closePath();
      ctx.fill();

      // Side perspective shadow walls
      const leftWallGrad = ctx.createLinearGradient(x0, y0, x0 + sideW, y0);
      leftWallGrad.addColorStop(0, mood === 0 ? 'rgba(4,9,15,0.75)' : 'rgba(28,18,10,0.68)');
      leftWallGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leftWallGrad;
      ctx.fillRect(x0, y0, sideW * 1.4, th);

      const rightWallGrad = ctx.createLinearGradient(x0 + tw, y0, x0 + tw - sideW, y0);
      rightWallGrad.addColorStop(0, mood === 0 ? 'rgba(4,9,15,0.75)' : 'rgba(28,18,10,0.68)');
      rightWallGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rightWallGrad;
      ctx.fillRect(x0 + tw - sideW * 1.4, y0, sideW * 1.4, th);

      // 3. Recessed warm LED cove strip & pendant / table lamp glow pools
      if (mood >= 1) {
        const coveGlow = ctx.createLinearGradient(x0, y0 + ceilH - 14, x0, y0 + ceilH + 34);
        coveGlow.addColorStop(0.0, 'rgba(255, 224, 168, 0)');
        coveGlow.addColorStop(0.35, mood === 2 ? 'rgba(255, 232, 184, 0.92)' : 'rgba(255, 212, 148, 0.45)');
        coveGlow.addColorStop(1.0, 'rgba(255, 200, 128, 0)');
        ctx.fillStyle = coveGlow;
        ctx.fillRect(x0 + sideW * 0.6, y0 + ceilH - 14, tw - sideW * 1.2, 48);

        // Downlights / chandelier fixtures
        const lightCount = mood === 2 ? 3 : 2;
        for (let l = 0; l < lightCount; l++) {
          const lx = x0 + tw * (0.28 + (l / Math.max(1, lightCount - 1)) * 0.44 + (rand() - 0.5) * 0.06);
          const ly = y0 + ceilH + th * (0.04 + rand() * 0.14);
          const rad = tw * (mood === 2 ? 0.24 : 0.16);
          const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
          lg.addColorStop(0.0, mood === 2 ? 'rgba(255, 246, 224, 0.95)' : 'rgba(255, 228, 178, 0.62)');
          lg.addColorStop(0.28, mood === 2 ? 'rgba(255, 208, 134, 0.48)' : 'rgba(242, 186, 112, 0.24)');
          lg.addColorStop(1.0, 'rgba(255, 190, 100, 0.0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(lx, ly, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Tiny cool twilight highlight or distant hallway warm accent in ~half of unlit rooms
        if (idx % 2 === 0) {
          const lx = x0 + tw * (0.35 + rand() * 0.3);
          const ly = y0 + th * 0.48;
          const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, tw * 0.18);
          lg.addColorStop(0, 'rgba(218, 168, 104, 0.36)');
          lg.addColorStop(1, 'rgba(218, 168, 104, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(lx, ly, tw * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Back wall architectural feature panel (TV / art / headboard / kitchen cabinetry silhouettes)
      const backY = y0 + th * 0.32;
      const backH = th * 0.42;
      if (idx % 3 === 0) {
        // Framed glowing wall art / mirror
        ctx.fillStyle = mood === 0 ? 'rgba(20, 38, 56, 0.7)' : 'rgba(92, 66, 42, 0.45)';
        ctx.fillRect(x0 + tw * 0.36, backY, tw * 0.28, backH * 0.56);
      } else if (idx % 3 === 1) {
        // Recessed vertical wood slat / kitchen upper cabinets
        ctx.fillStyle = mood === 0 ? 'rgba(10, 20, 30, 0.55)' : 'rgba(62, 42, 24, 0.52)';
        ctx.fillRect(x0 + tw * 0.24, y0 + ceilH + 6, tw * 0.52, th * 0.28);
      } else {
        // Subtle sheer vertical room partition
        ctx.fillStyle = mood === 0 ? 'rgba(12, 22, 34, 0.65)' : 'rgba(72, 50, 30, 0.36)';
        ctx.fillRect(x0 + tw * 0.62, y0 + ceilH, tw * 0.12, th - ceilH);
      }

      // 5. Realistic interior furniture foreground silhouettes (curved sofa, island, dining chairs, beds)
      const floorSilColor =
        mood === 0 ? 'rgba(5, 11, 18, 0.88)' : mood === 1 ? 'rgba(34, 24, 15, 0.78)' : 'rgba(58, 38, 20, 0.62)';
      ctx.fillStyle = floorSilColor;
      const silType = idx % 4;
      if (silType === 0) {
        // Curved sofa + low coffee table
        ctx.beginPath();
        ctx.roundRect(x0 + tw * 0.20, y0 + th * 0.72, tw * 0.46, th * 0.28, 18);
        ctx.fill();
        ctx.fillRect(x0 + tw * 0.26, y0 + th * 0.84, tw * 0.34, th * 0.16);
      } else if (silType === 1) {
        // Kitchen marble island + pendant glow line
        ctx.fillStyle = mood === 2 ? 'rgba(235, 218, 192, 0.65)' : floorSilColor;
        ctx.fillRect(x0 + tw * 0.22, y0 + th * 0.68, tw * 0.56, th * 0.32);
        if (mood >= 1) {
          ctx.fillStyle = 'rgba(255, 232, 184, 0.8)';
          ctx.fillRect(x0 + tw * 0.32, y0 + th * 0.40, tw * 0.36, 5);
        }
      } else if (silType === 2) {
        // Dining table + chair silhouettes
        ctx.fillRect(x0 + tw * 0.28, y0 + th * 0.74, tw * 0.44, th * 0.08);
        for (let ch = 0; ch < 3; ch++) {
          ctx.beginPath();
          ctx.roundRect(x0 + tw * (0.28 + ch * 0.16), y0 + th * 0.66, tw * 0.10, th * 0.22, 8);
          ctx.fill();
        }
      } else {
        // Low luxury bed + bedside warm lamps
        ctx.beginPath();
        ctx.roundRect(x0 + tw * 0.24, y0 + th * 0.76, tw * 0.52, th * 0.24, 10);
        ctx.fill();
        if (mood >= 1) {
          for (const side of [0.22, 0.78]) {
            const lg = ctx.createRadialGradient(x0 + tw * side, y0 + th * 0.70, 2, x0 + tw * side, y0 + th * 0.70, tw * 0.10);
            lg.addColorStop(0, 'rgba(255, 232, 178, 0.85)');
            lg.addColorStop(1, 'rgba(255, 198, 118, 0)');
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(x0 + tw * side, y0 + th * 0.70, tw * 0.10, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 6. Pleated sheer linen curtains framing left/right sides of glazing
      const drapeW = tw * (0.09 + rand() * 0.09);
      const drawCurtain = (cxStart: number, width: number) => {
        const folds = 6;
        for (let f = 0; f < folds; f++) {
          const fx = cxStart + (f / folds) * width;
          const fw = width / folds + 1;
          const shade = f % 2 === 0 ? 1 : 0.72;
          ctx.fillStyle =
            mood === 0
              ? `rgba(110, 140, 172, ${0.22 * shade})`
              : mood === 1
                ? `rgba(218, 196, 166, ${0.38 * shade})`
                : `rgba(250, 234, 206, ${0.52 * shade})`;
          ctx.fillRect(fx, y0, fw, th);
        }
      };
      drawCurtain(x0 + 2, drapeW);
      if (idx % 2 === 0 || mood >= 1) {
        drawCurtain(x0 + tw - drapeW - 2, drapeW);
      }

      // 7. Crisp soft bottom slab AO edge
      const floorAO = ctx.createLinearGradient(x0, y0 + th - 26, x0, y0 + th);
      floorAO.addColorStop(0, 'rgba(0,0,0,0)');
      floorAO.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = floorAO;
      ctx.fillRect(x0, y0 + th - 26, tw, 26);

      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const CURTAIN_WALL_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vLocalPos;
  varying vec3 vLocalNormal;

  void main() {
    vLocalNormal = normal;
    // Map world-space metric position on side/front faces so window scale stays identical on ALL towers!
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vLocalPos = abs(normal.x) > 0.5 ? position.zy : position.xy;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CURTAIN_WALL_FRAG = /* glsl */ `
  uniform sampler2D uInteriorAtlas;
  uniform sampler2D uSkyMap;
  uniform float uDusk;
  uniform float uInteriorGlow;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunColor;
  uniform float uSeed;
  uniform float uFloorHeight;
  uniform float uPodiumTop;
  uniform float uHoveredFloor;
  uniform float uHoverStrength;
  uniform float uDimFactor;
  uniform vec3 uBuildingCenter;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vLocalPos;
  varying vec3 vLocalNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Derive exact architectural floor & bay indices from metric coordinates
    float relY = max(0.0, (vWorldPos.y - uPodiumTop) / uFloorHeight);
    float floorIdx = floor(relY);
    float fy = fract(relY);

    bool isSide = abs(vLocalNormal.x) > 0.5;
    float horiz = isSide ? (vWorldPos.z - uBuildingCenter.z) : (vWorldPos.x - uBuildingCenter.x);
    float bayW = 2.32;
    float bayIdx = floor(horiz / bayW);
    float bx = fract(horiz / bayW);

    // Per-pane organic micro-warp normal perturbation (hallmark of real curtain-wall glass!)
    float paneHash = hash21(vec2(floorIdx + uSeed * 17.3, bayIdx + uSeed * 31.7));
    float warpX = sin(bx * 3.14159 + paneHash * 6.28) * 0.022 + (paneHash - 0.5) * 0.025;
    float warpY = sin(fy * 3.14159 + paneHash * 4.13) * 0.018;
    vec3 Nwarp = normalize(N + vec3(isSide ? 0.0 : warpX, warpY, isSide ? warpX : 0.0));

    // True Schlick Fresnel reflection (real architectural glass IOR ~1.52 -> F0 = 0.045)
    float NdotV = clamp(dot(Nwarp, V), 0.0, 1.0);
    float fresnel = 0.08 + 0.88 * pow(1.0 - NdotV, 3.6);

    // Choose realistic apartment tile from 4x4 atlas based on deterministic occupancy hash
    float occRoll = hash21(vec2(floorIdx * 1.37 + uSeed * 5.1, bayIdx * 2.13 + uSeed * 11.9));
    // Shift lighting probability gracefully as twilight deepens
    float litBias = mix(0.0, 0.24, uDusk);
    float tileF = 0.0;
    if (occRoll + litBias > 0.80) {
      tileF = 11.0 + floor(hash21(vec2(floorIdx, bayIdx + 7.1)) * 5.0); // rich glowing salon
    } else if (occRoll + litBias > 0.56) {
      tileF = 6.0 + floor(hash21(vec2(floorIdx + 3.7, bayIdx)) * 5.0);  // soft warm ambiance
    } else {
      tileF = floor(hash21(vec2(floorIdx + 9.2, bayIdx + 2.4)) * 6.0);  // moody unlit dusk
    }
    tileF = clamp(tileF, 0.0, 15.0);

    float tileCol = mod(tileF, 4.0);
    float tileRow = floor(tileF / 4.0);

    // Subtle view-dependent parallax offset giving real room depth behind the glazing
    vec2 parallax = vec2(dot(V, isSide ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)), V.y) * 0.085;
    vec2 innerUv = clamp(vec2(bx, fy) - parallax, vec2(0.02), vec2(0.98));
    vec2 atlasUv = vec2((tileCol + innerUv.x) * 0.25, 1.0 - (tileRow + (1.0 - innerUv.y)) * 0.25);
    vec3 interiorCol = texture2D(uInteriorAtlas, atlasUv).rgb;

    // Darken unlit interiors during evening/night while warmly blooming lit residences
    float isLit = step(5.5, tileF);
    float isBright = step(10.5, tileF);
    float litPower = mix(0.25, 1.58, uInteriorGlow);
    interiorCol *= mix(mix(0.76, 0.42, uDusk), litPower, isLit);
    interiorCol += vec3(0.08, 0.05, 0.02) * isBright * uInteriorGlow;

    // Live interactive floor highlight glows directly inside that floor's real apartments!
    float floorMatch = 1.0 - step(0.45, abs(floorIdx - uHoveredFloor));
    if (uHoverStrength > 0.001 && floorMatch > 0.5) {
      interiorCol = mix(interiorCol, interiorCol * 1.45 + vec3(0.68, 0.44, 0.16), uHoverStrength * 0.72);
    }

    // Dynamic sky & cumulus cloud reflection matching Morning/Afternoon/Evening/Night!
    vec3 R = reflect(-V, Nwarp);
    vec2 skyUv = vec2(
      clamp(0.5 + R.x * 0.34 + (vWorldPos.x * 0.003), 0.02, 0.98),
      clamp(0.32 + R.y * 0.52 + (vWorldPos.y * 0.002), 0.03, 0.94)
    );
    vec3 gradSky = mix(uSkyHorizon, uSkyZenith, smoothstep(-0.08, 0.65, R.y));
    float cloudLuma = clamp(dot(texture2D(uSkyMap, skyUv).rgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    vec3 skyRefl = mix(gradSky, gradSky + uSunColor * 0.24, smoothstep(0.55, 0.92, cloudLuma));
    // Lower reflection angles sample dark coastal bay water
    float seaMask = 1.0 - smoothstep(-0.18, 0.12, R.y);
    vec3 seaCol = mix(uSkyZenith * 0.55, vec3(0.03, 0.07, 0.15), uDusk);
    vec3 envRefl = mix(skyRefl, seaCol, seaMask * 0.72);

    // Subtle warm sun/moon glint reflecting across upper panes
    float glint = pow(max(0.0, dot(R, normalize(vec3(0.62, 0.28, 0.72)))), 18.0);
    envRefl += uSunColor * glint * mix(0.45, 0.22, uDusk);

    // Low-iron coastal glass tint slight cool teal bias on reflections
    envRefl *= mix(vec3(0.94, 0.99, 1.04), vec3(0.84, 0.92, 1.04), uDusk);

    // Physically combine recessed apartment interior + Fresnel sky/cloud reflection
    float reflMix = clamp(fresnel * mix(0.82, 0.44, isLit * uInteriorGlow) + (1.0 - isLit) * 0.16, 0.08, 0.90);
    vec3 glassColor = mix(interiorCol, envRefl, reflMix);

    // Subtle architectural under-balcony soffit AO shadow near top of every floor glazing band
    float soffitAO = mix(0.52, 1.0, smoothstep(0.0, 0.26, 1.0 - fy));
    glassColor *= soffitAO;

    // Slight atmospheric distance softening matched dynamically to current sky horizon!
    vec3 atmTint = mix(uSkyHorizon, uSkyZenith, 0.42);
    glassColor = mix(glassColor, atmTint, uDimFactor);

    // Crisp recessed dark bronze sliding-door frame mullions inside every bay
    float edgeX = min(bx, 1.0 - bx);
    float midX = abs(bx - 0.5);
    float mullionV = 1.0 - smoothstep(0.018, 0.032, min(edgeX, midX * 1.45));
    float mullionH = 1.0 - smoothstep(0.025, 0.048, min(fy, 1.0 - fy));
    float frame = max(mullionV, mullionH);
    vec3 frameCol = mix(vec3(0.09, 0.11, 0.14), vec3(0.04, 0.05, 0.07), uDusk);
    glassColor = mix(glassColor, frameCol, frame * 0.92);

    // Gentle highlight polish without blowing whites
    glassColor = clamp(glassColor, 0.0, 1.85);
    gl_FragColor = vec4(glassColor, 1.0);
  }
`;

export function createCurtainWallMaterial(
  interiorAtlas: THREE.CanvasTexture,
  skyMap: THREE.CanvasTexture,
  seed: number,
  buildingCenter: THREE.Vector3,
  podiumTop: number,
  floorHeight: number,
  dimFactor = 0.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInteriorAtlas: { value: interiorAtlas },
      uSkyMap: { value: skyMap },
      uDusk: { value: 0 },
      uInteriorGlow: { value: 0.76 },
      uSkyZenith: { value: new THREE.Color('#0b3a82') },
      uSkyHorizon: { value: new THREE.Color('#2974c4') },
      uSunColor: { value: new THREE.Color('#a6ccfa') },
      uSeed: { value: seed },
      uFloorHeight: { value: floorHeight },
      uPodiumTop: { value: podiumTop },
      uHoveredFloor: { value: -99 },
      uHoverStrength: { value: 0 },
      uDimFactor: { value: dimFactor },
      uBuildingCenter: { value: buildingCenter.clone() },
    },
    vertexShader: CURTAIN_WALL_VERT,
    fragmentShader: CURTAIN_WALL_FRAG,
    toneMapped: true,
  });
}

const BALCONY_GLASS_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BALCONY_GLASS_FRAG = /* glsl */ `
  uniform sampler2D uSkyMap;
  uniform float uDusk;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.08 + 0.85 * pow(1.0 - NdotV, 3.2);

    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, smoothstep(-0.08, 0.72, R.y));

    // Subtle specular sun/moon glint across laminated glass panels
    float spec = pow(max(0.0, dot(R, normalize(vec3(0.58, 0.32, 0.74)))), 28.0);
    // Low-iron coastal glass sea-green/blue laminated edge sheen
    vec3 edgeTint = mix(vec3(0.68, 0.85, 0.90), uSkyHorizon * 0.65, uDusk * 0.5);
    float topEdge = smoothstep(0.84, 0.99, vUv.y);
    float sideJoint = 1.0 - smoothstep(0.0, 0.035, min(fract(vUv.x * 6.0), 1.0 - fract(vUv.x * 6.0)));

    vec3 col = mix(edgeTint, skyRefl, 0.62);
    col += uSunColor * spec * 0.60;
    col = mix(col, edgeTint * 1.15, topEdge * 0.52);

    float alpha = clamp(0.11 + fresnel * 0.46 + topEdge * 0.24 + sideJoint * 0.14 + spec * 0.20, 0.10, 0.68);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createBalconyGlassMaterial(skyMap: THREE.CanvasTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSkyMap: { value: skyMap },
      uDusk: { value: 0 },
      uSkyZenith: { value: new THREE.Color('#0b3a82') },
      uSkyHorizon: { value: new THREE.Color('#2974c4') },
      uSunColor: { value: new THREE.Color('#a6ccfa') },
    },
    vertexShader: BALCONY_GLASS_VERT,
    fragmentShader: BALCONY_GLASS_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

const LOBBY_GLASS_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LOBBY_GLASS_FRAG = /* glsl */ `
  uniform sampler2D uSkyMap;
  uniform float uDusk;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.06 + 0.65 * pow(1.0 - NdotV, 3.8);

    // Deep luxury double-height hotel arrival gallery behind glass doors!
    float y = vUv.y;
    float x = vUv.x;

    // Warm travertine/wood wall gradient fading deeper behind the colonnade
    vec3 topCeil = vec3(0.26, 0.13, 0.04);
    vec3 warmMid = vec3(0.95, 0.56, 0.18);
    vec3 marbleFloor = vec3(0.42, 0.23, 0.09);
    vec3 interior = mix(marbleFloor, warmMid, smoothstep(0.0, 0.56, y));
    interior = mix(interior, topCeil, smoothstep(0.76, 1.0, y));

    // Recessed architectural vertical wood/brass accent piers inside lobby
    float bay = fract(x * 7.0);
    float interiorColumn = 1.0 - smoothstep(0.0, 0.09, min(bay, 1.0 - bay));
    interior *= mix(1.0, 0.44, interiorColumn * 0.68);

    // Warm chandelier / backlit alabaster ceiling coves inside each bay
    float cove = exp(-pow((y - 0.72) * 7.0, 2.0));
    float chandelier = exp(-pow((bay - 0.5) * 4.5, 2.0)) * exp(-pow((y - 0.64) * 5.0, 2.0));
    interior += vec3(1.0, 0.68, 0.26) * (cove * 0.34 + chandelier * 0.52);

    // Subtle dark furniture / reception desk silhouette along floor
    float desk = (1.0 - smoothstep(0.0, 0.22, y)) * smoothstep(0.32, 0.36, x) * (1.0 - smoothstep(0.64, 0.68, x));
    interior = mix(interior, vec3(0.18, 0.09, 0.04), desk * 0.68);

    // Controlled warm amber boost as twilight deepens (rich golden colonnade matching reference)
    interior *= mix(0.86, 1.16, uDusk);

    // Subtle real twilight sky reflection across the tall exterior glass doors
    vec3 R = reflect(-V, N);
    vec2 skyUv = vec2(clamp(0.5 + R.x * 0.32, 0.02, 0.98), clamp(0.42 + R.y * 0.42, 0.04, 0.94));
    vec3 skyRefl = texture2D(uSkyMap, skyUv).rgb * mix(0.55, 0.10, uDusk);

    // Dark anodized door transom & vertical mullions
    float vMull = 1.0 - smoothstep(0.012, 0.024, min(bay, 1.0 - bay));
    float hTransom = 1.0 - smoothstep(0.012, 0.026, abs(y - 0.52));
    float frame = max(vMull, hTransom);

    vec3 col = mix(interior, skyRefl, fresnel * 0.32);
    col = mix(col, vec3(0.06, 0.06, 0.07), frame * 0.88);

    // Keep highlights rich golden-amber (never bleached cream-white under ACES)
    col = clamp(col, vec3(0.0), vec3(1.18, 0.78, 0.34));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createLobbyGlassMaterial(skyMap: THREE.CanvasTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSkyMap: { value: skyMap },
      uDusk: { value: 0 },
    },
    vertexShader: LOBBY_GLASS_VERT,
    fragmentShader: LOBBY_GLASS_FRAG,
    toneMapped: true,
  });
}
