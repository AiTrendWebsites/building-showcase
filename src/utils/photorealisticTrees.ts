import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = Math.floor(seed * 9973) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Merge indexed or non-indexed BufferGeometries sharing position, normal, uv, and optional color. */
function mergeSimpleGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geoms.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  let hasColor = false;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
    if (g.attributes.color) hasColor = true;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = hasColor ? new Float32Array(totalVerts * 3) : null;

  let vOffset = 0;
  for (const g of nonIndexed) {
    const count = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOffset * 3);
    if (g.attributes.normal) {
      norm.set(g.attributes.normal.array as Float32Array, vOffset * 3);
    }
    if (g.attributes.uv) {
      uv.set(g.attributes.uv.array as Float32Array, vOffset * 2);
    }
    if (col) {
      if (g.attributes.color) {
        col.set(g.attributes.color.array as Float32Array, vOffset * 3);
      } else {
        for (let i = 0; i < count * 3; i++) col[vOffset * 3 + i] = 1;
      }
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

/** Paint a color onto all triangles of a BufferGeometry (optionally tinted along local v). */
function tintGeometry(
  g: THREE.BufferGeometry,
  baseHex: THREE.Color,
  tipHex: THREE.Color
): void {
  const count = g.attributes.position.count;
  const uvAttr = g.attributes.uv;
  const colors = new Float32Array(count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const t = uvAttr ? Math.max(0, Math.min(1, uvAttr.getY(i))) : 0.5;
    tmp.copy(baseHex).lerp(tipHex, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export interface TreeTextureBundle {
  palmBarkColor: THREE.CanvasTexture;
  palmBarkBump: THREE.CanvasTexture;
  palmFrondColor: THREE.CanvasTexture;
  palmFrondAlpha: THREE.CanvasTexture;
  broadleafColor: THREE.CanvasTexture;
  broadleafAlpha: THREE.CanvasTexture;
  soilColor: THREE.CanvasTexture;
  dispose: () => void;
}

let cachedBundle: TreeTextureBundle | null = null;

/** Generate high-resolution fibrous date-palm bark color & bump maps. */
function buildPalmBarkTextures(): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 512;
  const h = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const cCtx = colCanvas.getContext('2d')!;

  const bmpCanvas = document.createElement('canvas');
  bmpCanvas.width = w;
  bmpCanvas.height = h;
  const bCtx = bmpCanvas.getContext('2d')!;

  const rand = seededRand(1041);

  // Sun-bleached sandy taupe-grey bark typical of mature Dubai Harbour date palms
  const grad = cCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#967c60');
  grad.addColorStop(0.28, '#aa947a');
  grad.addColorStop(0.72, '#9c8a76');
  grad.addColorStop(1.0, '#7c6d5c');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, w, h);

  // Characteristic staggered diamond petiole-scar rings of Phoenix dactylifera
  const rows = 42;
  const rowH = h / rows;
  const cols = 6;
  const colW = w / cols;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (colW * 0.5);
    const shade = 0.92 + rand() * 0.22;

    // Horizontal annular furrow
    cCtx.fillStyle = `rgba(58, 44, 32, ${0.38 + rand() * 0.14})`;
    cCtx.fillRect(0, y, w, 4 + rand() * 3);
    bCtx.fillStyle = 'rgba(20, 20, 20, 0.72)';
    bCtx.fillRect(0, y, w, 5);

    for (let c = -1; c <= cols; c++) {
      const cx = c * colW + offset + (rand() - 0.5) * 8;
      const cw = colW * (0.90 + rand() * 0.16);
      const ch = rowH * 0.82;

      // Raised sun-warmed diamond bark boot ridge
      const rg = cCtx.createLinearGradient(cx, y + 2, cx, y + ch);
      const R = Math.round(176 * shade);
      const G = Math.round(152 * shade);
      const B = Math.round(124 * shade);
      rg.addColorStop(0.0, `rgb(${Math.min(255, R + 22)}, ${Math.min(255, G + 20)}, ${Math.min(255, B + 16)})`);
      rg.addColorStop(0.65, `rgb(${R}, ${G}, ${B})`);
      rg.addColorStop(1.0, `rgb(${Math.max(0, R - 48)}, ${Math.max(0, G - 42)}, ${Math.max(0, B - 34)})`);

      cCtx.fillStyle = rg;
      cCtx.beginPath();
      cCtx.moveTo(cx, y + ch * 0.45);
      cCtx.lineTo(cx + cw * 0.5, y + 3);
      cCtx.lineTo(cx + cw, y + ch * 0.45);
      cCtx.lineTo(cx + cw * 0.5, y + ch + 2);
      cCtx.closePath();
      cCtx.fill();

      // Bump height diamond
      bCtx.fillStyle = `rgb(${Math.round(165 + rand() * 55)},${Math.round(165 + rand() * 55)},${Math.round(165 + rand() * 55)})`;
      bCtx.beginPath();
      bCtx.moveTo(cx + 3, y + ch * 0.45);
      bCtx.lineTo(cx + cw * 0.5, y + 5);
      bCtx.lineTo(cx + cw - 3, y + ch * 0.45);
      bCtx.lineTo(cx + cw * 0.5, y + ch - 2);
      bCtx.closePath();
      bCtx.fill();
    }
  }

  // Fine vertical fibrous bark cracks & dust striations
  for (let i = 0; i < 650; i++) {
    const fx = rand() * w;
    const fy = rand() * h;
    const fl = 14 + rand() * 44;
    cCtx.strokeStyle = rand() > 0.45 ? 'rgba(42, 32, 22, 0.24)' : 'rgba(182, 160, 132, 0.14)';
    cCtx.lineWidth = 0.8 + rand() * 1.4;
    cCtx.beginPath();
    cCtx.moveTo(fx, fy);
    cCtx.lineTo(fx + (rand() - 0.5) * 4, fy + fl);
    cCtx.stroke();
  }

  const color = new THREE.CanvasTexture(colCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.anisotropy = 4;
  color.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bmpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 4;
  bump.needsUpdate = true;

  return { color, bump };
}

/**
 * Generate crisp high-resolution pinnate date-palm frond maps.
 * Separate opaque leaf-green RGB colorMap + crisp alphaMap guarantees zero dark mipmap fringes!
 */
function buildPalmFrondTextures(): { color: THREE.CanvasTexture; alpha: THREE.CanvasTexture } {
  const w = 512;
  const h = 1024;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const cCtx = colCanvas.getContext('2d')!;

  const alpCanvas = document.createElement('canvas');
  alpCanvas.width = w;
  alpCanvas.height = h;
  const aCtx = alpCanvas.getContext('2d')!;

  // Solid olive-green background in colorMap prevents dark border bleed during mipmapping!
  cCtx.fillStyle = '#5f8042';
  cCtx.fillRect(0, 0, w, h);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const rand = seededRand(8821);

  // Tapered woody olive-gold central rachis spine (bottom y=h is base/petiole, y=0 is tip)
  const paintRachis = (ctx: CanvasRenderingContext2D, isAlpha: boolean) => {
    const segs = 36;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const y0 = h * (1 - t0);
      const y1 = h * (1 - t1);
      const halfW0 = (1 - t0 * 0.88) * 11.5 + 1.2;
      const halfW1 = (1 - t1 * 0.88) * 11.5 + 1.2;
      if (isAlpha) {
        ctx.fillStyle = '#ffffff';
      } else {
        const g = Math.round(158 + t0 * 24);
        const r = Math.round(142 + t0 * 20);
        const b = Math.round(80 + t0 * 14);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }
      ctx.beginPath();
      ctx.moveTo(cx - halfW0, y0 + 2);
      ctx.lineTo(cx + halfW0, y0 + 2);
      ctx.lineTo(cx + halfW1, y1 - 1);
      ctx.lineTo(cx - halfW1, y1 - 1);
      ctx.closePath();
      ctx.fill();
    }
  };

  paintRachis(cCtx, false);
  paintRachis(aCtx, true);

  // Draw 40 pairs of slender curved leaflets so sky & architecture peek delicately through!
  const pairs = 40;
  for (let i = 0; i < pairs; i++) {
    const t = 0.08 + (i / (pairs - 1)) * 0.90; // petiole stem bare near bottom 8%
    const baseY = h * (1 - t);

    // Natural lance-shaped envelope along frond length
    const envelope = Math.sin(Math.pow((t - 0.05) / 0.95, 0.72) * Math.PI);
    const maxLen = 212 * envelope + 30;

    for (const side of [-1, 1]) {
      // Occasional organic gap between leaflets for airy photorealistic silhouette
      if (rand() < 0.07) continue;

      const jitterY = (rand() - 0.5) * 6;
      const len = maxLen * (0.86 + rand() * 0.22);
      const sweepUp = len * (0.30 + t * 0.52) + (rand() - 0.5) * 18;
      const leafletBaseW = 4.6 + envelope * 3.6 + (rand() - 0.5) * 1.1;

      const sx = cx + side * 3.0;
      const sy = baseY + jitterY;
      const tipX = Math.max(4, Math.min(w - 4, sx + side * len));
      const tipY = Math.max(4, sy - sweepUp);

      // Gentle outward convex bend of each curved blade
      const ctrl1X = sx + side * len * 0.42;
      const ctrl1Y = sy - sweepUp * 0.26 - leafletBaseW * 0.45;
      const ctrl2X = sx + side * len * 0.48;
      const ctrl2Y = sy - sweepUp * 0.16 + leafletBaseW * 0.9;

      // Alpha silhouette
      aCtx.fillStyle = '#ffffff';
      aCtx.beginPath();
      aCtx.moveTo(sx, sy - leafletBaseW * 0.55);
      aCtx.quadraticCurveTo(ctrl1X, ctrl1Y, tipX, tipY);
      aCtx.quadraticCurveTo(ctrl2X, ctrl2Y, sx, sy + leafletBaseW * 0.55);
      aCtx.closePath();
      aCtx.fill();

      // Luminous natural sunlit olive-sage leaflet (NO double-darkening with vertex colors!)
      const hueShift = (rand() - 0.5) * 20;
      const lBase = 0.86 + rand() * 0.20;
      const lg = cCtx.createLinearGradient(sx, sy, tipX, tipY);
      lg.addColorStop(
        0.0,
        `rgb(${Math.min(255, Math.round(78 * lBase))}, ${Math.min(255, Math.round(118 * lBase + hueShift * 0.4))}, ${Math.min(255, Math.round(58 * lBase))})`
      );
      lg.addColorStop(
        0.48,
        `rgb(${Math.min(255, Math.round(110 * lBase + hueShift * 0.3))}, ${Math.min(255, Math.round(154 * lBase + hueShift * 0.5))}, ${Math.min(255, Math.round(74 * lBase))})`
      );
      lg.addColorStop(
        1.0,
        `rgb(${Math.min(255, Math.round(138 * lBase + hueShift * 0.4))}, ${Math.min(255, Math.round(176 * lBase + hueShift * 0.5))}, ${Math.min(255, Math.round(86 * lBase))})`
      );

      cCtx.fillStyle = lg;
      cCtx.beginPath();
      cCtx.moveTo(sx, sy - leafletBaseW * 0.55);
      cCtx.quadraticCurveTo(ctrl1X, ctrl1Y, tipX, tipY);
      cCtx.quadraticCurveTo(ctrl2X, ctrl2Y, sx, sy + leafletBaseW * 0.55);
      cCtx.closePath();
      cCtx.fill();

      // Delicate central sunlit leaflet midrib highlight
      cCtx.strokeStyle = `rgba(196, 222, 138, ${0.42 + rand() * 0.22})`;
      cCtx.lineWidth = 1.1;
      cCtx.beginPath();
      cCtx.moveTo(sx, sy);
      cCtx.quadraticCurveTo((ctrl1X + ctrl2X) * 0.5, (ctrl1Y + ctrl2Y) * 0.5, tipX, tipY);
      cCtx.stroke();
    }
  }

  const color = new THREE.CanvasTexture(colCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 4;
  color.needsUpdate = true;

  const alpha = new THREE.CanvasTexture(alpCanvas);
  alpha.anisotropy = 4;
  alpha.needsUpdate = true;

  return { color, alpha };
}

/** Generate feathery organic broadleaf foliage cluster maps for background parkway trees & terrace olives. */
function buildBroadleafClusterTextures(): { color: THREE.CanvasTexture; alpha: THREE.CanvasTexture } {
  const s = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = s;
  colCanvas.height = s;
  const cCtx = colCanvas.getContext('2d')!;

  const alpCanvas = document.createElement('canvas');
  alpCanvas.width = s;
  alpCanvas.height = s;
  const aCtx = alpCanvas.getContext('2d')!;

  // Solid leaf-green RGB base eliminates black edge bleeding during mipmapping
  cCtx.fillStyle = '#335234';
  cCtx.fillRect(0, 0, s, s);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, s, s);

  const rand = seededRand(4199);

  // Subtle interior woody twigs fanning organically outward
  const drawBranch = (x: number, y: number, ang: number, len: number, width: number, depth: number) => {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    cCtx.strokeStyle = '#4e3f30';
    cCtx.lineWidth = width;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(ex, ey);
    cCtx.stroke();

    aCtx.strokeStyle = '#ffffff';
    aCtx.lineWidth = width + 1;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(ex, ey);
    aCtx.stroke();

    if (depth > 0) {
      drawBranch(ex, ey, ang - 0.35 - rand() * 0.25, len * 0.68, width * 0.65, depth - 1);
      drawBranch(ex, ey, ang + 0.35 + rand() * 0.25, len * 0.68, width * 0.65, depth - 1);
    }
  };

  drawBranch(s * 0.5, s * 0.90, -Math.PI * 0.5, 118, 10, 2);

  // Paint ~190 overlapping elliptical botanical leaves clustered loosely in a natural domed sprig
  for (let i = 0; i < 190; i++) {
    const rad = Math.pow(rand(), 0.62) * 195;
    const theta = rand() * Math.PI * 2;
    const lx = s * 0.5 + Math.cos(theta) * rad * 1.06;
    const ly = s * 0.46 + Math.sin(theta) * rad * 0.88;
    const lw = 14 + rand() * 20;
    const lh = 7 + rand() * 10;
    const rot = rand() * Math.PI * 2;

    // Slight vertical sunlit lighting gradient (brighter upper leaves, deeper shadowed lower core)
    const sunMix = Math.max(0, Math.min(1, (1 - ly / s) * 1.15 - rad / 390 + rand() * 0.3));
    const r = Math.round(38 + sunMix * 48);
    const g = Math.round(64 + sunMix * 68);
    const b = Math.round(38 + sunMix * 28);

    cCtx.save();
    cCtx.translate(lx, ly);
    cCtx.rotate(rot);
    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.beginPath();
    cCtx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    aCtx.save();
    aCtx.translate(lx, ly);
    aCtx.rotate(rot);
    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();
  }

  const color = new THREE.CanvasTexture(colCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 4;
  color.needsUpdate = true;

  const alpha = new THREE.CanvasTexture(alpCanvas);
  alpha.anisotropy = 4;
  alpha.needsUpdate = true;

  return { color, alpha };
}

function buildSoilTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(5512);
  ctx.fillStyle = '#33281f';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const shade = 28 + Math.round(rand() * 44);
    ctx.fillStyle = `rgba(${shade + 16}, ${shade + 6}, ${shade - 4}, 0.55)`;
    ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 5, 2 + rand() * 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getTreeTextureBundle(): TreeTextureBundle {
  if (cachedBundle) return cachedBundle;
  const bark = buildPalmBarkTextures();
  const frond = buildPalmFrondTextures();
  const broadleaf = buildBroadleafClusterTextures();
  const soilColor = buildSoilTexture();

  cachedBundle = {
    palmBarkColor: bark.color,
    palmBarkBump: bark.bump,
    palmFrondColor: frond.color,
    palmFrondAlpha: frond.alpha,
    broadleafColor: broadleaf.color,
    broadleafAlpha: broadleaf.alpha,
    soilColor,
    dispose: () => {
      bark.color.dispose();
      bark.bump.dispose();
      frond.color.dispose();
      frond.alpha.dispose();
      broadleaf.color.dispose();
      broadleaf.alpha.dispose();
      soilColor.dispose();
      cachedBundle = null;
    },
  };
  return cachedBundle;
}

/**
 * Continuous curved ringed date-palm trunk swept along a CatmullRomCurve3
 * with flared root buttress, subtle organic ring ridges, and upper neck taper.
 */
export function createPalmTrunkGeometry(
  seed: number,
  height = 3.95,
  leanX = 0.28,
  leanZ = 0.16
): THREE.BufferGeometry {
  const rand = seededRand(seed * 31.7 + 11);
  const segY = 26;
  const segR = 12;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.28, height * 0.28, leanZ * 0.22),
    new THREE.Vector3(leanX * 0.72, height * 0.64, leanZ * 0.68),
    new THREE.Vector3(leanX, height, leanZ),
  ]);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const ref = new THREE.Vector3(1, 0, 0);

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    curve.getPoint(v, pt);
    curve.getTangent(v, tangent).normalize();
    normal.crossVectors(tangent, ref).normalize();
    if (normal.lengthSq() < 0.01) normal.set(0, 0, 1);
    binormal.crossVectors(tangent, normal).normalize();

    // Realistic root flare near ground + slender waist + gentle swell at crownshaft base
    const rootFlare = Math.exp(-v * 11.5) * 0.095;
    const crownSwell = Math.exp(-Math.pow((v - 0.96) * 14, 2)) * 0.042;
    const ringWave = Math.sin(v * Math.PI * 28 + rand() * 0.4) * 0.008;
    const radius = Math.max(0.088, 0.165 - v * 0.056 + rootFlare + crownSwell + ringWave);

    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const ang = u * Math.PI * 2;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);
      const px = pt.x + (normal.x * cx + binormal.x * cz) * radius;
      const py = pt.y + (normal.y * cx + binormal.y * cz) * radius;
      const pz = pt.z + (normal.z * cx + binormal.z * cz) * radius;
      positions.push(px, py, pz);
      uvs.push(u * 1.0, v * 1.45);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy * (segR + 1) + ir;
      const b = a + segR + 1;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Single sculpted 3D arched V-folded palm frond mesh along local +Z,
 * UV-mapped cleanly onto the high-resolution pinnate frond texture.
 */
function buildSingleArchedFrond(
  length: number,
  width: number,
  elevationAngle: number,
  archDrop: number,
  vFoldDepth: number,
  yaw: number,
  twist: number
): THREE.BufferGeometry {
  const segLen = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // 3 vertices across width per station (left edge, central rachis ridge, right edge) -> authentic V-trough!
  for (let i = 0; i <= segLen; i++) {
    const t = i / segLen; // 0 = crown origin, 1 = feathered tip
    const dist = t * length;
    // Graceful parabolic arch rising first then sweeping down naturally under gravity
    const rise = Math.sin(elevationAngle) * dist;
    const droop = archDrop * Math.pow(t, 1.95);
    const forward = Math.cos(elevationAngle) * dist;
    const yCenter = rise - droop;
    const zCenter = forward;

    // Slight organic width taper & gentle V-fold angle along the spine
    const halfW = width * 0.5 * (0.94 + Math.sin(t * Math.PI) * 0.22);
    const fold = vFoldDepth * Math.sin(t * Math.PI * 0.92 + 0.15);
    const roll = twist * t;
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);

    // Left edge (u=0), center spine (u=0.5), right edge (u=1)
    const offsets: [number, number, number][] = [
      [-halfW, -fold, 0.0],
      [0.0, 0.0, 0.5],
      [halfW, -fold, 1.0],
    ];

    for (const [lx, ly, u] of offsets) {
      const rx = lx * cosR - ly * sinR;
      const ry = lx * sinR + ly * cosR;
      positions.push(rx, yCenter + ry, zCenter);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < segLen; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    // Left half quad
    indices.push(r0, r1, r0 + 1);
    indices.push(r0 + 1, r1, r1 + 1);
    // Right half quad
    indices.push(r0 + 1, r1 + 1, r0 + 2);
    indices.push(r0 + 2, r1 + 1, r1 + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.rotateY(yaw);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Full 28-frond 3-tier feathered date-palm crown merged into ONE draw-call BufferGeometry!
 * Uses rich vertex colors so upper fronds gleam sunlit olive-green while lower skirts stay lushly shaded.
 */
export function createPalmCrownGeometry(seed: number): THREE.BufferGeometry {
  const rand = seededRand(seed * 73.1 + 7);
  const fronds: THREE.BufferGeometry[] = [];

  // Bright multiplicative tints prevent linear-space double-darkening against frond texture!
  const upperBase = new THREE.Color('#c8dcab');
  const upperTip = new THREE.Color('#ffffff');
  const midBase = new THREE.Color('#a4be88');
  const midTip = new THREE.Color('#e2efd0');
  const lowBase = new THREE.Color('#6f8a60');
  const lowTip = new THREE.Color('#a8c290');

  // Tier 1: 6 ascending feathery plume fronds reaching gracefully skyward
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2 + rand() * 0.40;
    const g = buildSingleArchedFrond(
      1.68 + rand() * 0.28,
      0.76 + rand() * 0.12,
      0.92 + rand() * 0.22,
      0.68 + rand() * 0.22,
      0.14,
      yaw,
      (rand() - 0.5) * 0.26
    );
    tintGeometry(g, upperBase, upperTip);
    fronds.push(g);
  }

  // Tier 2: 10 long sweeping arching primary fronds with delicate sky gaps between arms
  for (let i = 0; i < 10; i++) {
    const yaw = (i / 10) * Math.PI * 2 + 0.26 + (rand() - 0.5) * 0.26;
    const g = buildSingleArchedFrond(
      2.28 + rand() * 0.36,
      0.86 + rand() * 0.14,
      0.46 + rand() * 0.20,
      1.48 + rand() * 0.28,
      0.16,
      yaw,
      (rand() - 0.5) * 0.30
    );
    tintGeometry(g, midBase, midTip);
    fronds.push(g);
  }

  // Tier 3: 6 mature weeping skirt fronds framing the golden crownshaft below
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2 + 0.52 + (rand() - 0.5) * 0.28;
    const g = buildSingleArchedFrond(
      1.96 + rand() * 0.26,
      0.80 + rand() * 0.12,
      0.06 + rand() * 0.16,
      1.56 + rand() * 0.26,
      0.15,
      yaw,
      (rand() - 0.5) * 0.32
    );
    tintGeometry(g, lowBase, lowTip);
    fronds.push(g);
  }

  return mergeSimpleGeometries(fronds);
}

/** Ornamental rosette of arched grass/agave blades for waterfront promenade planters beneath palms. */
export function createPlanterShrubGeometry(seed: number): THREE.BufferGeometry {
  const rand = seededRand(seed * 19.3 + 5);
  const blades: THREE.BufferGeometry[] = [];
  const baseCol = new THREE.Color('#203b25');
  const tipCol = new THREE.Color('#4c7845');

  const count = 14;
  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + rand() * 0.35;
    const ring = i < 6 ? 0.85 : 0.48;
    const g = buildSingleArchedFrond(
      0.66 + rand() * 0.34,
      0.34 + rand() * 0.16,
      ring + rand() * 0.22,
      0.32 + rand() * 0.24,
      0.06,
      yaw,
      (rand() - 0.5) * 0.25
    );
    tintGeometry(g, baseCol, tipCol);
    blades.push(g);
  }
  return mergeSimpleGeometries(blades);
}

/**
 * 7 crossed/tilted botanical foliage-cluster cards forming an airy, feathered tree crown
 * (replaces low-poly icosahedron blobs in both CityBackdrop and penthouse TerraceOlive!).
 */
export function createBroadleafCrownGeometry(): THREE.BufferGeometry {
  const cards: THREE.BufferGeometry[] = [];
  const configs: { rx: number; ry: number; rz: number; tx: number; ty: number; tz: number; s: number }[] = [
    { rx: 0.08, ry: 0.0, rz: 0.06, tx: 0.0, ty: 0.12, tz: 0.0, s: 1.55 },
    { rx: -0.10, ry: Math.PI * 0.33, rz: -0.08, tx: 0.12, ty: 0.02, tz: 0.08, s: 1.50 },
    { rx: 0.12, ry: Math.PI * 0.67, rz: 0.05, tx: -0.14, ty: 0.06, tz: -0.08, s: 1.48 },
    { rx: Math.PI * 0.42, ry: 0.4, rz: 0.0, tx: 0.0, ty: 0.36, tz: 0.0, s: 1.38 },
    { rx: -0.14, ry: 1.1, rz: 0.1, tx: 0.36, ty: -0.14, tz: 0.18, s: 1.18 },
    { rx: 0.16, ry: 2.3, rz: -0.08, tx: -0.34, ty: -0.16, tz: -0.14, s: 1.16 },
    { rx: -0.22, ry: 0.6, rz: 0.14, tx: 0.08, ty: -0.22, tz: -0.28, s: 1.12 },
  ];

  for (const cfg of configs) {
    const p = new THREE.PlaneGeometry(cfg.s, cfg.s, 2, 2);
    // Subtle convex cupping gives real light wrap and avoids flat card look!
    const pos = p.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      pos.setZ(i, -(px * px + py * py) * 0.22);
    }
    p.rotateX(cfg.rx);
    p.rotateY(cfg.ry);
    p.rotateZ(cfg.rz);
    p.translate(cfg.tx, cfg.ty, cfg.tz);
    p.computeVertexNormals();
    cards.push(p);
  }

  return mergeSimpleGeometries(cards);
}
