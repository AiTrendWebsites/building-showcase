import * as THREE from 'three';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function hash2Periodic(
  ix: number,
  iy: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967295;
}

function periodicValueNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const x = u * periodX;
  const y = v * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = quintic(x - ix);
  const fy = quintic(y - iy);

  const a = hash2Periodic(ix, iy, periodX, periodY, seed);
  const b = hash2Periodic(ix + 1, iy, periodX, periodY, seed);
  const c = hash2Periodic(ix, iy + 1, periodX, periodY, seed);
  const d = hash2Periodic(ix + 1, iy + 1, periodX, periodY, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

function periodicFbm(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves: number,
  seed: number,
  persistence = 0.5
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;

  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicValueNoise(u, v, px, py, seed + i * 97);
    norm += amp;
    amp *= persistence;
    px *= 2;
    py *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

/**
 * Converts a seamless float heightfield [0..1] into an OpenGL tangent-space normal map.
 * With Three.js CanvasTexture flipY=true, canvas +Y points downward (UV -V), so
 * +V slope is (h(y-1) - h(y+1)) * 0.5 and ny = -dh/dv = (h(y+1) - h(y-1)) * 0.5 * strength.
 */
function heightToNormalCanvas(
  heights: Float32Array,
  w: number,
  h: number,
  strength: number
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    const row = y * w;
    const rowM = ym * w;
    const rowP = yp * w;

    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;

      // Mild Sobel kernel for smoother, alias-free normals
      const tl = heights[rowM + xm];
      const tc = heights[rowM + x];
      const tr = heights[rowM + xp];
      const ml = heights[row + xm];
      const mr = heights[row + xp];
      const bl = heights[rowP + xm];
      const bc = heights[rowP + x];
      const br = heights[rowP + xp];

      const dhdx = ((tr + 2 * mr + br) - (tl + 2 * ml + bl)) * 0.125;
      const dhdy = ((tl + 2 * tc + tr) - (bl + 2 * bc + br)) * 0.125;

      const nx = -dhdx * strength;
      const ny = -dhdy * strength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (row + x) * 4;
      data[idx] = Math.round(clamp01(nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(clamp01(ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(clamp01(nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function scalarToGrayCanvas(
  values: Float32Array,
  w: number,
  h: number
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let i = 0; i < w * h; i++) {
    const v = Math.round(clamp01(values[i]) * 255);
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  marbleMap: THREE.CanvasTexture;
  darkMarbleMap: THREE.CanvasTexture;
  paleOakMap: THREE.CanvasTexture;
  walnutMap: THREE.CanvasTexture;
  travertineMap: THREE.CanvasTexture;
  rugJuteMap: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  waterShimmerMap: THREE.CanvasTexture;
  cloudSkyMap: THREE.CanvasTexture;
  neighborFacadeMap: THREE.CanvasTexture;
  neighborNormalMap: THREE.CanvasTexture;
  neighborRoughnessMap: THREE.CanvasTexture;
  towerWindowGlowMap: THREE.CanvasTexture;
  studioNavyMap: THREE.CanvasTexture;
  stoneNormalMap: THREE.CanvasTexture;
  stoneRoughnessMap: THREE.CanvasTexture;
  woodNormalMap: THREE.CanvasTexture;
  woodRoughnessMap: THREE.CanvasTexture;
  ambientNoiseMap: THREE.CanvasTexture;
  lightShaftMap: THREE.CanvasTexture;
  particleGlowMap: THREE.CanvasTexture;
  dispose: () => void;
}

let cachedSet: ProceduralTextureSet | null = null;

export function getProceduralTextures(): ProceduralTextureSet {
  if (cachedSet) return cachedSet;

  // 1. Pale white-oak wide-plank hardwood (Residence A dollhouse)
  const [okCan, okCtx] = makeCanvas(512, 512);
  const okRand = seededRandom(11);
  okCtx.fillStyle = '#dfd0b8';
  okCtx.fillRect(0, 0, 512, 512);
  const plankH = 32;
  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    const tone = (okRand() - 0.5) * 18;
    okCtx.fillStyle = `rgb(${222 + tone}, ${205 + tone * 0.9}, ${178 + tone * 0.8})`;
    okCtx.fillRect(0, y, 512, plankH - 1);
    for (let g = 0; g < 18; g++) {
      okCtx.fillStyle =
        g % 2 === 0 ? 'rgba(155,128,96,0.08)' : 'rgba(255,248,236,0.08)';
      okCtx.fillRect(0, y + okRand() * plankH, 512, 1.5);
    }
    const seam = (row * 173) % 512;
    okCtx.fillStyle = 'rgba(128,108,82,0.22)';
    okCtx.fillRect(seam, y, 1.5, plankH);
    okCtx.fillRect(0, y + plankH - 1, 512, 1);
  }

  // 2. Rich smoked walnut wood (Sky Penthouse dollhouse)
  const [wCan, wCtx] = makeCanvas(512, 512);
  const wRand = seededRandom(22);
  wCtx.fillStyle = '#4a3728';
  wCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const tone = (wRand() - 0.5) * 14;
    wCtx.fillStyle = `rgb(${78 + tone}, ${57 + tone * 0.8}, ${41 + tone * 0.6})`;
    wCtx.fillRect(0, y, 512, 31);
    for (let g = 0; g < 14; g++) {
      wCtx.fillStyle = 'rgba(22,14,9,0.16)';
      wCtx.fillRect(0, y + wRand() * 30, 512, 1.2);
    }
    const seam = (row * 173) % 512;
    wCtx.fillStyle = 'rgba(24,16,10,0.42)';
    wCtx.fillRect(seam, y, 1.5, 32);
    wCtx.fillRect(0, y + 31, 512, 1);
  }

  // 2b. Aligned seamless wood grain normal & satin roughness maps (16 plank rows)
  const woodSize = 256;
  const woodHeight = new Float32Array(woodSize * woodSize);
  const woodRough = new Float32Array(woodSize * woodSize);
  for (let y = 0; y < woodSize; y++) {
    const v = y / woodSize;
    const py = y * 2; // Map onto 512-px plank coordinates
    const row = Math.floor(py / plankH);
    const localY = py - row * plankH;
    const rowSeamDist = Math.min(localY, plankH - localY);
    const crossSeam = ((row * 173) % 512) * 0.5;
    const plankShift = hash2Periodic(row, 3, 16, 16, 307);

    for (let x = 0; x < woodSize; x++) {
      const u = x / woodSize;
      const dxRaw = Math.abs(x - crossSeam);
      const crossDist = Math.min(dxRaw, woodSize - dxRaw);

      // Elongated wood grain fibers + subtle growth-ring wave
      const warp = periodicFbm(u + plankShift, v * 0.5, 4, 8, 3, 411) * 0.12;
      const fiber = periodicFbm(u, v + warp, 4, 32, 3, 421, 0.52);
      const pores = periodicValueNoise(u, v, 16, 64, 433);
      const fine = periodicValueNoise(u, v, 32, 32, 449);

      const seamBevel =
        smoothstep(0.0, 2.2, rowSeamDist) * smoothstep(0.0, 1.8, crossDist);
      const poreDip = pores < 0.24 ? (0.24 - pores) * 0.85 : 0;

      const idx = y * woodSize + x;
      woodHeight[idx] = clamp01(
        0.5 + (fiber - 0.5) * 0.34 - poreDip + (fine - 0.5) * 0.04 - (1 - seamBevel) * 0.42
      );
      woodRough[idx] = clamp01(
        0.42 + (1 - fiber) * 0.14 + poreDip * 0.28 + (1 - seamBevel) * 0.26
      );
    }
  }
  const woodNormalCan = heightToNormalCanvas(woodHeight, woodSize, woodSize, 2.2);
  const woodRoughCan = scalarToGrayCanvas(woodRough, woodSize, woodSize);

  // 3. Soft veined Calacatta marble (toned gently so gold/taupe veins stay legible)
  const [mCan, mCtx] = makeCanvas(512, 512);
  const mRand = seededRandom(33);
  mCtx.fillStyle = '#ece6dc';
  mCtx.fillRect(0, 0, 512, 512);
  // Subtle organic FBM cloud mottling in Calacatta base
  const mImg = mCtx.getImageData(0, 0, 512, 512);
  const mData = mImg.data;
  for (let y = 0; y < 512; y += 2) {
    const v = y / 512;
    for (let x = 0; x < 512; x += 2) {
      const u = x / 512;
      const n = periodicFbm(u, v, 4, 4, 3, 501);
      const delta = (n - 0.5) * 14;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = ((y + dy) * 512 + (x + dx)) * 4;
          mData[i] = clamp01((236 + delta) / 255) * 255;
          mData[i + 1] = clamp01((230 + delta * 0.96) / 255) * 255;
          mData[i + 2] = clamp01((220 + delta * 0.9) / 255) * 255;
        }
      }
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  for (let v = 0; v < 14; v++) {
    mCtx.beginPath();
    let vx = mRand() * 512;
    let vy = 0;
    mCtx.moveTo(vx, vy);
    mCtx.strokeStyle =
      v % 3 === 0 ? 'rgba(176,148,108,0.24)' : 'rgba(124,119,112,0.18)';
    mCtx.lineWidth = 0.9 + mRand() * 2.4;
    for (let s = 0; s < 24; s++) {
      vx += (mRand() - 0.4) * 44;
      vy += 512 / 22;
      mCtx.lineTo(vx, vy);
    }
    mCtx.stroke();
  }

  // 4. Dark Nero Marquina stone
  const [dmCan, dmCtx] = makeCanvas(512, 512);
  const dmRand = seededRandom(44);
  dmCtx.fillStyle = '#201e1c';
  dmCtx.fillRect(0, 0, 512, 512);
  for (let v = 0; v < 14; v++) {
    dmCtx.beginPath();
    let vx = dmRand() * 512;
    let vy = 0;
    dmCtx.moveTo(vx, vy);
    dmCtx.strokeStyle =
      v % 3 === 0 ? 'rgba(215,184,132,0.3)' : 'rgba(220,214,206,0.18)';
    dmCtx.lineWidth = 0.8 + dmRand() * 1.8;
    for (let s = 0; s < 22; s++) {
      vx += (dmRand() - 0.42) * 42;
      vy += 512 / 20;
      dmCtx.lineTo(vx, vy);
    }
    dmCtx.stroke();
  }

  // 5. Honed warm travertine stone
  const [tCan, tCtx] = makeCanvas(512, 512);
  const tRand = seededRandom(55);
  tCtx.fillStyle = '#d9cab2';
  tCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    const shade = (tRand() - 0.5) * 14;
    tCtx.fillStyle = `rgb(${216 + shade}, ${201 + shade * 0.9}, ${178 + shade * 0.8})`;
    tCtx.fillRect(0, y, 512, 3);
  }
  tCtx.strokeStyle = 'rgba(130,115,94,0.18)';
  tCtx.lineWidth = 1.5;
  for (let t = 0; t <= 512; t += 128) {
    tCtx.beginPath();
    tCtx.moveTo(0, t);
    tCtx.lineTo(512, t);
    tCtx.moveTo(t, 0);
    tCtx.lineTo(t, 512);
    tCtx.stroke();
  }

  // 5b. Subtle honed travertine/concrete micro-normal & organic roughness maps (4x4 tile grid)
  const stoneSize = 256;
  const stoneHeight = new Float32Array(stoneSize * stoneSize);
  const stoneRough = new Float32Array(stoneSize * stoneSize);
  for (let y = 0; y < stoneSize; y++) {
    const v = y / stoneSize;
    const ty = y % 64; // Matches 128px on 512px canvas
    const distY = Math.min(ty, 64 - ty);
    for (let x = 0; x < stoneSize; x++) {
      const u = x / stoneSize;
      const tx = x % 64;
      const distX = Math.min(tx, 64 - tx);

      const strata = periodicFbm(u, v, 4, 16, 4, 607, 0.5);
      const mineral = periodicFbm(u, v, 16, 16, 3, 619, 0.5);
      const pits = periodicValueNoise(u, v, 32, 32, 631);
      const pitDip = pits < 0.16 ? (0.16 - pits) * 1.15 : 0;
      const seamFactor = smoothstep(0.0, 2.0, distX) * smoothstep(0.0, 2.0, distY);

      const idx = y * stoneSize + x;
      stoneHeight[idx] = clamp01(
        0.55 + (strata - 0.5) * 0.24 + (mineral - 0.5) * 0.12 - pitDip - (1 - seamFactor) * 0.34
      );
      // Honed stone: matte-satin variation (0.62 - 0.90), rougher in seams & micro pits
      stoneRough[idx] = clamp01(
        0.64 + (1 - strata) * 0.14 + (mineral - 0.5) * 0.08 + pitDip * 0.22 + (1 - seamFactor) * 0.22
      );
    }
  }
  const stoneNormalCan = heightToNormalCanvas(stoneHeight, stoneSize, stoneSize, 1.85);
  const stoneRoughCan = scalarToGrayCanvas(stoneRough, stoneSize, stoneSize);

  // 6. Woven natural jute area rug
  const [rCan, rCtx] = makeCanvas(256, 256);
  const rRand = seededRandom(66);
  rCtx.fillStyle = '#cab798';
  rCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 6) {
      const bright = rRand() > 0.5;
      rCtx.fillStyle = bright ? 'rgba(242,232,212,0.18)' : 'rgba(120,98,70,0.18)';
      rCtx.fillRect(x, y, 5, 2);
    }
  }

  // 7. Seamless multi-octave FBM coastal bay wave heightfield -> waterBump & waterNormalMap
  const waterSize = 512;
  const waterHeight = new Float32Array(waterSize * waterSize);
  const TAU = Math.PI * 2;
  for (let y = 0; y < waterSize; y++) {
    const v = y / waterSize;
    for (let x = 0; x < waterSize; x++) {
      const u = x / waterSize;
      // Richer multi-directional coastal wave trains (integer periods -> seamless tiling)
      const swellA = Math.sin((v * 4 + u * 1) * TAU) * 0.16;
      const swellB = Math.sin((v * 7 - u * 2 + 0.31) * TAU) * 0.11;
      const swellC = Math.sin((v * 10 + u * 3 + 0.67) * TAU) * 0.065;
      const warpX = periodicFbm(u, v, 4, 8, 2, 701) * 0.075;
      const warpY = periodicFbm(u + 0.31, v + 0.17, 4, 8, 2, 709) * 0.055;
      const chopA = periodicFbm(u + warpX, v + warpY, 6, 12, 3, 719, 0.54);
      const chopB = periodicFbm(u - warpX * 0.8, v + warpY * 1.15 + 0.5, 8, 16, 3, 733, 0.50);
      const micro = periodicFbm(u, v, 16, 32, 2, 743, 0.48);
      waterHeight[y * waterSize + x] = clamp01(
        0.5 + swellA + swellB + swellC + (chopA - 0.5) * 0.54 + (chopB - 0.5) * 0.36 + (micro - 0.5) * 0.16
      );
    }
  }
  const wtCan = scalarToGrayCanvas(waterHeight, waterSize, waterSize);
  const wtNormCan = heightToNormalCanvas(waterHeight, waterSize, waterSize, 4.4);

  // 8. Coastal blue-hour twilight sky with crisp billowy domain-warped FBM sunlit cumulus clouds (1024x512)
  const [skCan, skCtx] = makeCanvas(1024, 512);
  const skGrad = skCtx.createLinearGradient(0, 0, 0, 512);
  skGrad.addColorStop(0.0, '#185199');
  skGrad.addColorStop(0.22, '#2265b2');
  skGrad.addColorStop(0.46, '#3684cc');
  skGrad.addColorStop(0.68, '#66aae0');
  skGrad.addColorStop(0.84, '#a2cce7');
  skGrad.addColorStop(0.94, '#d3e0eb');
  skGrad.addColorStop(1.0, '#e4e3df');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 1024, 512);

  // Subtle warm pearl twilight glow low on the horizon behind the tower skyline
  const sunGlow = skCtx.createRadialGradient(540, 445, 24, 540, 455, 520);
  sunGlow.addColorStop(0.0, 'rgba(255, 236, 208, 0.38)');
  sunGlow.addColorStop(0.42, 'rgba(242, 214, 188, 0.16)');
  sunGlow.addColorStop(1.0, 'rgba(130, 182, 230, 0.0)');
  skCtx.fillStyle = sunGlow;
  skCtx.fillRect(0, 0, 1024, 512);

  // Synthesize crisp full-resolution (1024x512) volumetric cumulus cloud field
  // (aspect-balanced frequencies match wide sky plane without soft horizontal stretching)
  const cW = 1024;
  const cH = 512;
  const [clCan, clCtx] = makeCanvas(cW, cH);
  const clImg = clCtx.createImageData(cW, cH);
  const clData = clImg.data;
  const ditherRand = seededRandom(881);

  const densityField = new Float32Array(cW * cH);
  for (let y = 0; y < cH; y++) {
    const v = y / cH;
    const band =
      smoothstep(0.11, 0.28, v) * (1 - smoothstep(0.71, 0.89, v));
    const densityBoost = 0.055 * Math.sin(clamp01((v - 0.11) / 0.78) * Math.PI);
    const rowOff = y * cW;
    for (let x = 0; x < cW; x++) {
      const u = x / cW;
      // Domain warp gives authentic billowing coastal cloud morphology (zero circular arcs)
      const wx = periodicFbm(u, v, 4, 2, 2, 811, 0.52) - 0.5;
      const wy = periodicFbm(u + 0.43, v + 0.19, 4, 2, 2, 823, 0.52) - 0.5;
      const base = periodicFbm(u + wx * 0.14, v + wy * 0.13, 6, 3, 4, 839, 0.54);
      const midDetail = periodicFbm(u + wx * 0.08, v + wy * 0.08, 12, 6, 3, 853, 0.55);
      // Crisp cauliflower cumulus billow edges
      const billow = 1 - Math.abs(midDetail * 2 - 1);
      const fine = periodicValueNoise(u + wx * 0.04, v + wy * 0.04, 32, 16, 859);
      const shape = base * 0.68 + midDetail * 0.18 + billow * 0.09 + fine * 0.05;
      densityField[rowOff + x] =
        smoothstep(0.535 - densityBoost, 0.675 - densityBoost * 0.35, shape) * band;
    }
  }

  for (let y = 0; y < cH; y++) {
    const v = y / cH;
    // Smooth coastal horizon mist veil factor matching lower sky gradient
    const haze = smoothstep(0.74, 1.0, v);
    const ySun = Math.max(0, y - 9);
    const rowOff = y * cW;
    const sunRowOff = ySun * cW;

    for (let x = 0; x < cW; x++) {
      const u = x / cW;
      const density = densityField[rowOff + x];

      // High wispy cirrus layer near zenith
      const cirrusMask = smoothstep(0.03, 0.13, v) * (1 - smoothstep(0.35, 0.5, v));
      const cirrusWarp = (periodicValueNoise(u, v, 4, 3, 863) - 0.5) * 0.09;
      const cirrusNoise = periodicFbm(u + cirrusWarp, v * 1.4, 4, 7, 3, 877, 0.5);
      const cirrus = smoothstep(0.515, 0.635, cirrusNoise) * cirrusMask * 0.36;

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (density > 0.004 || cirrus > 0.004) {
        // Sample precomputed density shifted up-left toward twilight sun for crisp 3D self-shadowing
        const xSun = (x - 9 + cW) % cW;
        const towardSun = densityField[sunRowOff + xSun];
        const lit = clamp01(0.55 + (density - towardSun) * 2.5 + (1 - v) * 0.28);
        const warmTint = smoothstep(0.36, 0.76, v) * lit;

        // Shadow underside: cool coastal slate-blue (#5c80ae); sunlit crest: crisp creamy alabaster (#fff6eb)
        const cumR = 92 + (252 - 92) * lit + warmTint * 8;
        const cumG = 128 + (246 - 128) * lit + warmTint * 1;
        const cumB = 174 + (240 - 174) * lit - warmTint * 10;

        // Blend faint cirrus underneath cumulus
        const cirAlpha = cirrus * (1 - density * 0.78);
        const totAlpha = clamp01(density * 0.94 + cirAlpha);
        const cumWeight = totAlpha > 0 ? (density * 0.94) / totAlpha : 0;

        r = cumR * cumWeight + 238 * (1 - cumWeight);
        g = cumG * cumWeight + 245 * (1 - cumWeight);
        b = cumB * cumWeight + 252 * (1 - cumWeight);
        a = totAlpha;
      }

      // Fade cloud banks gently into pearl-blue hazy coastal horizon
      if (haze > 0.002) {
        const hazeAlpha = haze * 0.46;
        const mix = hazeAlpha / Math.max(0.001, a + hazeAlpha * (1 - a));
        r = r * (1 - mix) + 216 * mix;
        g = g * (1 - mix) + 226 * mix;
        b = b * (1 - mix) + 235 * mix;
        a = clamp01(a + hazeAlpha * (1 - a));
      }

      const dither = (ditherRand() - 0.5) * 1.4;
      const idx = (y * cW + x) * 4;
      clData[idx] = Math.round(Math.max(0, Math.min(255, r + dither)));
      clData[idx + 1] = Math.round(Math.max(0, Math.min(255, g + dither)));
      clData[idx + 2] = Math.round(Math.max(0, Math.min(255, b + dither)));
      clData[idx + 3] = Math.round(a * 255);
    }
  }
  clCtx.putImageData(clImg, 0, 0);

  skCtx.drawImage(clCan, 0, 0);

  // 8b. Silky feathered golden podium reflection glow on calm bay water (zero sharp vertical stripes!)
  const [shCan, shCtx] = makeCanvas(512, 512);
  const shImg = shCtx.createImageData(512, 512);
  const shData = shImg.data;
  for (let y = 0; y < 512; y++) {
    const v = y / 512; // 0 = near podium seawall, 1 = foreground bay
    const verticalEnv = Math.pow(1 - v, 1.85) * smoothstep(0.0, 0.05, v);
    const widthSpread = 0.24 + v * 0.14;
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const dx = (u - 0.5) / widthSpread;
      const horizEnv = Math.exp(-dx * dx * 1.45);
      // Soft elongated horizontal FBM shimmer waves (never sharp vertical stripes)
      const waveA = periodicFbm(u * 0.85, v * 1.15, 2, 18, 3, 911, 0.52);
      const waveB = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 24 + waveA * 3.4);
      const shimmer = 0.48 + 0.52 * (waveA * 0.65 + waveB * 0.35);

      const core = horizEnv * verticalEnv;
      const alpha = clamp01(core * (0.62 * shimmer + 0.22));
      const warmth = smoothstep(0.0, 0.65, core);

      const idx = (y * 512 + x) * 4;
      shData[idx] = 255;
      shData[idx + 1] = Math.round(188 + 46 * warmth);
      shData[idx + 2] = Math.round(108 + 78 * warmth);
      shData[idx + 3] = Math.round(alpha * 225);
    }
  }
  shCtx.putImageData(shImg, 0, 0);

  // 9. Refined luxury coastal white/cream condo skyline facade (24 rows x 10 cols) + aligned normal/roughness
  const nfW = 256;
  const nfH = 512;
  const nfRows = 24;
  const nfCols = 10;
  const rowH = nfH / nfRows;
  const colW = nfW / nfCols;

  const [nfCan, nfCtx] = makeCanvas(nfW, nfH);
  const nfRand = seededRandom(99);
  const nfHeight = new Float32Array(nfW * nfH);
  const nfRough = new Float32Array(nfW * nfH);

  // Base recessed glazing interior tone
  nfCtx.fillStyle = '#334d68';
  nfCtx.fillRect(0, 0, nfW, nfH);
  nfHeight.fill(0.18);
  nfRough.fill(0.12);

  for (let r = 0; r < nfRows; r++) {
    const y0 = Math.round(r * rowH);
    const y1 = Math.round((r + 1) * rowH);
    const bandH = y1 - y0;
    const slabH = Math.max(5, Math.round(bandH * 0.28));
    const railH = Math.max(3, Math.round(bandH * 0.2));
    const glassY0 = y0 + slabH;
    const glassY1 = y1;
    const railY0 = y1 - railH;

    // Subtle per-floor warm alabaster slab variation
    const slabTint = Math.round((nfRand() - 0.5) * 6);
    const slabGrad = nfCtx.createLinearGradient(0, y0, 0, y0 + slabH);
    slabGrad.addColorStop(0.0, `rgb(${240 + slabTint}, ${238 + slabTint}, ${232 + slabTint})`);
    slabGrad.addColorStop(0.75, `rgb(${224 + slabTint}, ${221 + slabTint}, ${214 + slabTint})`);
    slabGrad.addColorStop(1.0, `rgb(${194 + slabTint}, ${191 + slabTint}, ${184 + slabTint})`);
    nfCtx.fillStyle = slabGrad;
    nfCtx.fillRect(0, y0, nfW, slabH);

    // Recessed glazing panes across 10 columns
    for (let c = 0; c < nfCols; c++) {
      const x0 = Math.round(c * colW);
      const x1 = Math.round((c + 1) * colW);
      const paneW = x1 - x0;
      const lit = nfRand();

      if (lit > 0.86) {
        const wg = nfCtx.createLinearGradient(0, glassY0, 0, glassY1);
        wg.addColorStop(0.0, '#f3cf95');
        wg.addColorStop(0.55, '#d9a45f');
        wg.addColorStop(1.0, '#8d6233');
        nfCtx.fillStyle = wg;
      } else {
        const shade = lit > 0.48 ? 1 : 0;
        const gg = nfCtx.createLinearGradient(0, glassY0, 0, glassY1);
        gg.addColorStop(0.0, shade ? '#597b9b' : '#405f7d');
        gg.addColorStop(0.52, shade ? '#426180' : '#2e4964');
        gg.addColorStop(1.0, '#23384d');
        nfCtx.fillStyle = gg;
      }
      nfCtx.fillRect(x0 + 2, glassY0, paneW - 3, glassY1 - glassY0);

      // Sleek vertical champagne-silver aluminum mullion
      nfCtx.fillStyle = '#c8ccd0';
      nfCtx.fillRect(x0, glassY0, 2, glassY1 - glassY0);
      // Soft dark recessed shadow immediately under slab overhang
      nfCtx.fillStyle = 'rgba(18, 28, 42, 0.36)';
      nfCtx.fillRect(x0 + 2, glassY0, paneW - 2, 2);

      // Fill normal heightfield & roughness map for window pane + mullion
      for (let y = glassY0; y < glassY1; y++) {
        const rowOff = y * nfW;
        const isRail = y >= railY0;
        const isTopHandrail = y === railY0;
        const inShadow = y - glassY0 < 2;
        for (let x = x0; x < x1; x++) {
          const isMullion = x < x0 + 2;
          if (isMullion) {
            nfHeight[rowOff + x] = 0.48;
            nfRough[rowOff + x] = 0.34;
          } else if (isTopHandrail) {
            nfHeight[rowOff + x] = 0.84;
            nfRough[rowOff + x] = 0.28;
          } else if (isRail) {
            nfHeight[rowOff + x] = 0.72;
            nfRough[rowOff + x] = 0.2;
          } else {
            nfHeight[rowOff + x] = inShadow ? 0.14 : 0.18;
            nfRough[rowOff + x] = lit > 0.86 ? 0.16 : 0.1;
          }
        }
      }
    }

    // Balcony laminated glass balustrade & crisp top handrail
    nfCtx.fillStyle = 'rgba(205, 222, 238, 0.34)';
    nfCtx.fillRect(0, railY0 + 1, nfW, Math.max(1, railH - 1));
    nfCtx.fillStyle = 'rgba(235, 240, 245, 0.65)';
    nfCtx.fillRect(0, railY0, nfW, 1.2);

    // Fill heightfield & matte roughness for concrete slab band with beveled lip
    for (let y = y0; y < y0 + slabH; y++) {
      const ly = y - y0;
      const bevel = ly === 0 || ly === slabH - 1 ? 0.74 : 0.96;
      const rowOff = y * nfW;
      for (let x = 0; x < nfW; x++) {
        const stucco = (periodicValueNoise(x / nfW, y / nfH, 16, 32, 941) - 0.5) * 0.04;
        nfHeight[rowOff + x] = clamp01(bevel + stucco);
        nfRough[rowOff + x] = clamp01(0.82 + stucco * 1.4);
      }
    }
  }

  // Subtle vertical corner piers so condo corners read solidly in coastal light
  const pierW = 5;
  nfCtx.fillStyle = '#e5e2db';
  nfCtx.fillRect(0, 0, pierW, nfH);
  nfCtx.fillRect(nfW - pierW, 0, pierW, nfH);
  for (let y = 0; y < nfH; y++) {
    const rowOff = y * nfW;
    for (let x = 0; x < pierW; x++) {
      const stucco = (periodicValueNoise(x / nfW, y / nfH, 16, 32, 953) - 0.5) * 0.04;
      nfHeight[rowOff + x] = clamp01(0.9 + stucco);
      nfRough[rowOff + x] = clamp01(0.8 + stucco);
      const rx = nfW - 1 - x;
      nfHeight[rowOff + rx] = clamp01(0.9 + stucco);
      nfRough[rowOff + rx] = clamp01(0.8 + stucco);
    }
  }

  const nfNormCan = heightToNormalCanvas(nfHeight, nfW, nfH, 3.2);
  const nfRoughCan = scalarToGrayCanvas(nfRough, nfW, nfH);

  // 10. Hero tower glass unit window band strip (dark blue coastal glass + selective warm apartments)
  const [twCan, twCtx] = makeCanvas(512, 64);
  const twRand = seededRandom(123);
  twCtx.fillStyle = '#142d45';
  twCtx.fillRect(0, 0, 512, 64);
  const bCols = 14;
  const bW = 512 / bCols;
  for (let c = 0; c < bCols; c++) {
    const r = twRand();
    if (r > 0.82) {
      const g = twCtx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, '#ffe3a8');
      g.addColorStop(0.55, '#f2b85c');
      g.addColorStop(1, '#9b6424');
      twCtx.fillStyle = g;
    } else if (r > 0.45) {
      twCtx.fillStyle = '#255075';
    } else {
      twCtx.fillStyle = '#183754';
    }
    twCtx.fillRect(c * bW + 2, 2, bW - 4, 60);
    twCtx.fillStyle = '#0e1722';
    twCtx.fillRect(c * bW, 0, 2, 64);
  }

  // 11. Deep midnight-navy radial studio backdrop for cutaway dollhouses (#1f355e -> #050a14)
  const [snCan, snCtx] = makeCanvas(1024, 512);
  const snGrad = snCtx.createRadialGradient(410, 260, 40, 512, 260, 680);
  snGrad.addColorStop(0.0, '#1f355e');
  snGrad.addColorStop(0.38, '#12213d');
  snGrad.addColorStop(0.74, '#091224');
  snGrad.addColorStop(1.0, '#050a14');
  snCtx.fillStyle = snGrad;
  snCtx.fillRect(0, 0, 1024, 512);
  // Ultra-subtle dither eliminates radial 8-bit color banding in dark studio gradient
  const snImg = snCtx.getImageData(0, 0, 1024, 512);
  const snData = snImg.data;
  const snRand = seededRandom(1103);
  for (let i = 0; i < snData.length; i += 4) {
    const d = (snRand() - 0.5) * 2.0;
    snData[i] = Math.max(0, Math.min(255, snData[i] + d));
    snData[i + 1] = Math.max(0, Math.min(255, snData[i + 1] + d));
    snData[i + 2] = Math.max(0, Math.min(255, snData[i + 2] + d));
  }
  snCtx.putImageData(snImg, 0, 0);

  // 12. Subtle seamless FBM noise map for micro surface imperfections & organic backgrounds
  const anSize = 256;
  const anValues = new Float32Array(anSize * anSize);
  for (let y = 0; y < anSize; y++) {
    const v = y / anSize;
    for (let x = 0; x < anSize; x++) {
      const u = x / anSize;
      const macro = periodicFbm(u, v, 4, 4, 4, 1201, 0.5);
      const micro = periodicValueNoise(u, v, 32, 32, 1217);
      // Centered cleanly around 0.5 for subtle multiplicative/additive use
      anValues[y * anSize + x] = clamp01(0.5 + (macro - 0.5) * 0.55 + (micro - 0.5) * 0.18);
    }
  }
  const anCan = scalarToGrayCanvas(anValues, anSize, anSize);

  // 13. Soft feathered volumetric god-ray cone alpha gradient (lightShaftMap)
  const lsW = 256;
  const lsH = 512;
  const [lsCan, lsCtx] = makeCanvas(lsW, lsH);
  const lsImg = lsCtx.createImageData(lsW, lsH);
  const lsData = lsImg.data;
  for (let y = 0; y < lsH; y++) {
    const v = y / lsH; // 0 = light apex, 1 = wide feathered base
    const halfWidth = 0.08 + v * 0.38;
    const axialFade = smoothstep(0.0, 0.14, v) * Math.pow(1 - v, 1.35);
    for (let x = 0; x < lsW; x++) {
      const u = x / lsW;
      const radial = Math.abs(u - 0.5) / halfWidth;
      const coneEdge = 1 - smoothstep(0.18, 1.0, radial);
      // Soft radial atmospheric shaft streaks
      const streak =
        0.78 +
        0.22 *
          periodicFbm(
            (u - 0.5) / Math.max(0.12, halfWidth) * 0.4 + 0.5,
            v * 0.25,
            6,
            2,
            3,
            1303,
            0.5
          );
      const intensity = clamp01(coneEdge * coneEdge * axialFade * streak);
      const lum = Math.round(intensity * 255);
      const idx = (y * lsW + x) * 4;
      lsData[idx] = lum;
      lsData[idx + 1] = lum;
      lsData[idx + 2] = lum;
      lsData[idx + 3] = lum;
    }
  }
  lsCtx.putImageData(lsImg, 0, 0);

  // 14. Crisp soft circular champagne bokeh sprite (particleGlowMap)
  const pgSize = 128;
  const [pgCan, pgCtx] = makeCanvas(pgSize, pgSize);
  const cx = pgSize * 0.5;
  const cy = pgSize * 0.5;
  const pgGrad = pgCtx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  pgGrad.addColorStop(0.0, 'rgba(255, 250, 238, 1.0)');
  pgGrad.addColorStop(0.18, 'rgba(255, 236, 198, 0.88)');
  pgGrad.addColorStop(0.45, 'rgba(244, 212, 152, 0.34)');
  pgGrad.addColorStop(0.68, 'rgba(248, 224, 178, 0.14)');
  pgGrad.addColorStop(0.76, 'rgba(255, 235, 196, 0.18)');
  pgGrad.addColorStop(0.88, 'rgba(240, 206, 146, 0.05)');
  pgGrad.addColorStop(1.0, 'rgba(240, 206, 146, 0.0)');
  pgCtx.fillStyle = pgGrad;
  pgCtx.fillRect(0, 0, pgSize, pgSize);

  const set: ProceduralTextureSet = {
    marbleMap: configureTexture(mCan, 2, 2, true),
    darkMarbleMap: configureTexture(dmCan, 2, 2, true),
    paleOakMap: configureTexture(okCan, 3, 2, true),
    walnutMap: configureTexture(wCan, 3, 2, true),
    travertineMap: configureTexture(tCan, 2, 2, true),
    rugJuteMap: configureTexture(rCan, 2, 2, true),
    waterBump: configureTexture(wtCan, 28, 18, false),
    waterNormalMap: configureTexture(wtNormCan, 28, 18, false),
    waterShimmerMap: configureTexture(shCan, 1, 1, true),
    cloudSkyMap: configureTexture(skCan, 1, 1, true),
    neighborFacadeMap: configureTexture(nfCan, 1, 1, true),
    neighborNormalMap: configureTexture(nfNormCan, 1, 1, false),
    neighborRoughnessMap: configureTexture(nfRoughCan, 1, 1, false),
    towerWindowGlowMap: configureTexture(twCan, 1, 1, true),
    studioNavyMap: configureTexture(snCan, 1, 1, true),
    stoneNormalMap: configureTexture(stoneNormalCan, 2, 2, false),
    stoneRoughnessMap: configureTexture(stoneRoughCan, 2, 2, false),
    woodNormalMap: configureTexture(woodNormalCan, 3, 2, false),
    woodRoughnessMap: configureTexture(woodRoughCan, 3, 2, false),
    ambientNoiseMap: configureTexture(anCan, 1, 1, false),
    lightShaftMap: configureTexture(lsCan, 1, 1, false),
    particleGlowMap: configureTexture(pgCan, 1, 1, true),
    dispose: () => {
      set.marbleMap.dispose();
      set.darkMarbleMap.dispose();
      set.paleOakMap.dispose();
      set.walnutMap.dispose();
      set.travertineMap.dispose();
      set.rugJuteMap.dispose();
      set.waterBump.dispose();
      set.waterNormalMap.dispose();
      set.waterShimmerMap.dispose();
      set.cloudSkyMap.dispose();
      set.neighborFacadeMap.dispose();
      set.neighborNormalMap.dispose();
      set.neighborRoughnessMap.dispose();
      set.towerWindowGlowMap.dispose();
      set.studioNavyMap.dispose();
      set.stoneNormalMap.dispose();
      set.stoneRoughnessMap.dispose();
      set.woodNormalMap.dispose();
      set.woodRoughnessMap.dispose();
      set.ambientNoiseMap.dispose();
      set.lightShaftMap.dispose();
      set.particleGlowMap.dispose();
      cachedSet = null;
    },
  };

  set.cloudSkyMap.wrapS = THREE.ClampToEdgeWrapping;
  set.cloudSkyMap.wrapT = THREE.ClampToEdgeWrapping;
  set.waterShimmerMap.wrapS = THREE.ClampToEdgeWrapping;
  set.waterShimmerMap.wrapT = THREE.ClampToEdgeWrapping;
  set.studioNavyMap.wrapS = THREE.ClampToEdgeWrapping;
  set.studioNavyMap.wrapT = THREE.ClampToEdgeWrapping;
  set.lightShaftMap.wrapS = THREE.ClampToEdgeWrapping;
  set.lightShaftMap.wrapT = THREE.ClampToEdgeWrapping;
  set.particleGlowMap.wrapS = THREE.ClampToEdgeWrapping;
  set.particleGlowMap.wrapT = THREE.ClampToEdgeWrapping;

  cachedSet = set;
  return set;
}
