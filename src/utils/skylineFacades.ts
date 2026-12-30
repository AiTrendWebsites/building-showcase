import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = Math.floor(seed * 6133) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface FlankingFacadeTextures {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

export type FlankingStyle = 'slab-cool' | 'stone-warm' | 'midrise-cream' | 'slender-stone' | 'villa-pale';

/**
 * Generates high-resolution procedural residential condo/high-rise facade textures
 * matching the distinct coastal buildings flanking the hero tower in the reference photo:
 * concrete balcony slabs, recessed dark blue-slate glass doors, vertical structural pilasters,
 * and sparse organic warm illuminated apartment interiors.
 */
export function buildFlankingFacadeTextures(
  style: FlankingStyle,
  floors: number,
  bays: number,
  seed: number
): FlankingFacadeTextures {
  const w = 1024;
  const h = 1024;
  const rand = seededRand(seed);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = w;
  aCanvas.height = h;
  const aCtx = aCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  const palettes: Record<FlankingStyle, { wall: string; slab: string; shadow: string; glass: string; rail: string; litProb: number }> = {
    'slab-cool': {
      wall: '#aab5c4',
      slab: '#d6dee8',
      shadow: '#606d82',
      glass: '#2c3d54',
      rail: '#9aa7b8',
      litProb: 0.14,
    },
    'stone-warm': {
      wall: '#c6b9ab',
      slab: '#e6ddd2',
      shadow: '#756b66',
      glass: '#304056',
      rail: '#aea296',
      litProb: 0.18,
    },
    'midrise-cream': {
      wall: '#ccc0ba',
      slab: '#e4dbd6',
      shadow: '#867d82',
      glass: '#45546a',
      rail: '#b6aeb0',
      litProb: 0.15,
    },
    'slender-stone': {
      wall: '#c0b6ae',
      slab: '#dfd6ce',
      shadow: '#6c686e',
      glass: '#334359',
      rail: '#a49b96',
      litProb: 0.17,
    },
    'villa-pale': {
      wall: '#d4ccc2',
      slab: '#eae2d8',
      shadow: '#8d857e',
      glass: '#3c495c',
      rail: '#b8b0a8',
      litProb: 0.14,
    },
  };

  const pal = palettes[style];

  // Fill masonry wall base & default matte roughness / black emissive
  aCtx.fillStyle = pal.wall;
  aCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#dedede'; // matte stucco/concrete (~0.87)
  rCtx.fillRect(0, 0, w, h);

  // Subtle vertical architectural tonal noise on concrete
  for (let i = 0; i < 650; i++) {
    const px = rand() * w;
    const py = rand() * h;
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(20,25,35,0.05)';
    aCtx.fillRect(px, py, 2 + rand() * 6, 8 + rand() * 28);
  }

  const floorH = h / floors;
  const bayW = w / bays;

  for (let f = 0; f < floors; f++) {
    const yTop = f * floorH;
    const yBot = yTop + floorH;
    const isGround = f === floors - 1;
    const isTop = f === 0;

    // 1. Dark recessed balcony ceiling/soffit shadow band
    aCtx.fillStyle = pal.shadow;
    aCtx.fillRect(0, yTop, w, floorH * 0.28);

    // 2. Horizontal window bays divided by vertical structural pilasters
    for (let b = 0; b < bays; b++) {
      const bx = b * bayW;
      const pilasterW = style === 'stone-warm' || style === 'slender-stone' ? bayW * 0.16 : bayW * 0.08;
      const winX = bx + pilasterW * 0.5;
      const winW = bayW - pilasterW;
      const winY = yTop + floorH * (isTop ? 0.16 : 0.14);
      const winH = floorH * (isGround ? 0.78 : 0.66);

      // Glossy dark recessed window glazing
      aCtx.fillStyle = pal.glass;
      aCtx.fillRect(winX, winY, winW, winH);
      rCtx.fillStyle = '#383838'; // reflective glass (~0.22)
      rCtx.fillRect(winX, winY, winW, winH);

      // Subtle vertical sliding-door center mullion
      aCtx.fillStyle = '#141a22';
      aCtx.fillRect(winX + winW * 0.48, winY, Math.max(2, winW * 0.04), winH);
      aCtx.fillRect(winX + winW * 0.22, winY, 1.5, winH);
      aCtx.fillRect(winX + winW * 0.76, winY, 1.5, winH);

      // Organic sparse warm illuminated apartment suite interior (kept delicate & refined)
      const roll = rand();
      const litBoost = isGround ? 0.18 : pal.litProb;
      if (roll < litBoost) {
        const bright = roll < litBoost * 0.36;
        const grad = eCtx.createLinearGradient(winX, winY, winX, winY + winH);
        const r = bright ? 255 : 220;
        const g = bright ? 206 : 172;
        const bC = bright ? 132 : 108;
        grad.addColorStop(0.0, `rgba(${r},${g},${bC},0.48)`);
        grad.addColorStop(0.55, `rgba(${r},${g},${bC},${bright ? 0.88 : 0.62})`);
        grad.addColorStop(1.0, `rgba(${Math.round(r * 0.58)},${Math.round(g * 0.52)},${Math.round(bC * 0.42)},0.52)`);
        eCtx.fillStyle = grad;
        eCtx.fillRect(winX + 2, winY + 2, winW - 4, winH - 4);

        aCtx.fillStyle = bright ? 'rgba(240, 200, 144, 0.24)' : 'rgba(195, 165, 125, 0.14)';
        aCtx.fillRect(winX + 2, winY + 2, winW - 4, winH - 4);

        eCtx.fillStyle = 'rgba(18, 22, 28, 0.66)';
        eCtx.fillRect(winX + winW * 0.47, winY, Math.max(2, winW * 0.05), winH);
        if (rand() > 0.4) {
          eCtx.fillRect(winX, winY, winW * 0.28, winH);
        }
      } else if (rand() < 0.48) {
        // Subtle cool twilight sky reflection sheen on unlit glass panes
        aCtx.fillStyle = 'rgba(130, 164, 208, 0.22)';
        aCtx.fillRect(winX + 2, winY + 2, winW - 4, winH * 0.52);
      }

      // Crisp balcony glass/picket railing overlay across lower half of floor
      if (!isGround && (style === 'slab-cool' || style === 'slender-stone' || style === 'stone-warm')) {
        aCtx.fillStyle = pal.rail;
        aCtx.fillRect(winX, yBot - floorH * 0.36, winW, 2.5);
        aCtx.fillStyle = 'rgba(198, 214, 232, 0.26)';
        aCtx.fillRect(winX, yBot - floorH * 0.36 + 2.5, winW, floorH * 0.20);
      }

      // Crisp vertical masonry pilaster between bays
      aCtx.fillStyle = pal.slab;
      aCtx.fillRect(bx, yTop, pilasterW * 0.5, floorH);
      aCtx.fillRect(bx + bayW - pilasterW * 0.5, yTop, pilasterW * 0.5, floorH);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(bx, yTop, pilasterW * 0.5, floorH);
      eCtx.fillRect(bx + bayW - pilasterW * 0.5, yTop, pilasterW * 0.5, floorH);
    }

    // 3. Prominent crisp horizontal concrete balcony floor slab edge + underside lip
    const slabThick = Math.max(4, floorH * (isTop ? 0.20 : 0.17));
    aCtx.fillStyle = pal.slab;
    aCtx.fillRect(0, yBot - slabThick, w, slabThick);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, yBot - slabThick, w, slabThick);

    // Subtle darker horizontal soffit shadow line just above next floor
    aCtx.fillStyle = 'rgba(20, 26, 36, 0.32)';
    aCtx.fillRect(0, yBot - slabThick - 2, w, 2);
  }

  // Top parapet cornice highlight
  aCtx.fillStyle = pal.slab;
  aCtx.fillRect(0, 0, w, Math.max(6, floorH * 0.28));

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 4;
  albedo.needsUpdate = true;

  const emissive = new THREE.CanvasTexture(eCanvas);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.anisotropy = 4;
  emissive.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.anisotropy = 4;
  roughness.needsUpdate = true;

  return { albedo, emissive, roughness };
}

/** Side blank masonry wall with subtle vertical architectural scoring & recessed edge windows. */
export function buildFlankingSideTexture(style: FlankingStyle, floors: number): THREE.CanvasTexture {
  const w = 256;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const wallCol =
    style === 'slab-cool'
      ? '#7c8799'
      : style === 'stone-warm'
        ? '#9d9086'
        : style === 'slender-stone'
          ? '#968e8c'
          : '#a89f9b';
  const slabCol =
    style === 'slab-cool' ? '#aeb8c6' : '#c8beb4';

  ctx.fillStyle = wallCol;
  ctx.fillRect(0, 0, w, h);

  const floorH = h / floors;
  for (let f = 0; f < floors; f++) {
    const y = f * floorH;
    ctx.fillStyle = slabCol;
    ctx.fillRect(0, y + floorH - Math.max(3, floorH * 0.14), w, Math.max(3, floorH * 0.14));
    // Vertical stack of slender dark recessed balcony side vents/windows
    ctx.fillStyle = 'rgba(26, 36, 52, 0.72)';
    ctx.fillRect(w * 0.18, y + floorH * 0.22, w * 0.16, floorH * 0.56);
    ctx.fillRect(w * 0.66, y + floorH * 0.22, w * 0.16, floorH * 0.56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
