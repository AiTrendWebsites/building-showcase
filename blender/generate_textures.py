"""Generate seamless procedural architectural PBR textures inside Blender using NumPy."""
import os
import math
import bpy
import numpy as np

TEX_DIR = r"c:\Users\KIIT0001\Downloads\buildings\blender\textures"
os.makedirs(TEX_DIR, exist_ok=True)


def save_rgba(name: str, rgb: np.ndarray, rough_or_alpha: np.ndarray | None = None, srgb: bool = True) -> str:
    h, w, _ = rgb.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(rgb, 0.0, 1.0)
    if rough_or_alpha is not None:
        rgba[..., 3] = np.clip(rough_or_alpha, 0.0, 1.0)
    img = bpy.data.images.get(name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    # Blender image pixels are bottom-to-top flattened RGBA
    img.pixels.foreach_set(np.flipud(rgba).ravel())
    path = os.path.join(TEX_DIR, f"{name}.png")
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    return path


def save_gray(name: str, val: np.ndarray) -> str:
    v = np.clip(val, 0.0, 1.0)[..., None]
    rgb = np.repeat(v, 3, axis=-1)
    return save_rgba(name, rgb, srgb=False)


def tileable_noise(h: int, w: int, freq_y: int, freq_x: int, seed: int) -> np.ndarray:
    """Smooth tileable bilinear value noise."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x)).astype(np.float32)
    ys = np.linspace(0, freq_y, h, endpoint=False)
    xs = np.linspace(0, freq_x, w, endpoint=False)
    yi = np.floor(ys).astype(np.int32)
    xi = np.floor(xs).astype(np.int32)
    yf = (ys - yi)[:, None]
    xf = (xs - xi)[None, :]
    # smoothstep
    yf = yf * yf * (3 - 2 * yf)
    xf = xf * xf * (3 - 2 * xf)
    y0 = yi[:, None] % freq_y
    y1 = (yi[:, None] + 1) % freq_y
    x0 = xi[None, :] % freq_x
    x1 = (xi[None, :] + 1) % freq_x
    n00 = grid[y0, x0]
    n10 = grid[y0, x1]
    n01 = grid[y1, x0]
    n11 = grid[y1, x1]
    nx0 = n00 * (1 - xf) + n10 * xf
    nx1 = n01 * (1 - xf) + n11 * xf
    return nx0 * (1 - yf) + nx1 * yf


def fbm(h: int, w: int, base_y: int, base_x: int, octaves: int, seed: int) -> np.ndarray:
    out = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    total = 0.0
    for i in range(octaves):
        fy = max(1, base_y * (2 ** i))
        fx = max(1, base_x * (2 ** i))
        out += tileable_noise(h, w, fy, fx, seed + i * 31) * amp
        total += amp
        amp *= 0.5
    return out / total


def make_wood_planks(
    prefix: str,
    base_rgb: tuple[float, float, float],
    dark_rgb: tuple[float, float, float],
    plank_rows: int = 8,
    plank_cols: int = 3,
    rough_base: float = 0.42,
    seam_dark: float = 0.55,
    seed: int = 10,
    size: int = 1024,
):
    h = w = size
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v = yy / h
    u = xx / w

    row_f = v * plank_rows
    row_idx = np.floor(row_f).astype(np.int32)
    row_local = row_f - row_idx

    # Stagger each row horizontally
    offsets = rng.random(plank_rows).astype(np.float32)
    u_stagger = (u + offsets[row_idx]) % 1.0
    col_f = u_stagger * plank_cols
    col_idx = np.floor(col_f).astype(np.int32)
    col_local = col_f - col_idx

    # Unique tone per plank
    tone_table = rng.uniform(-0.08, 0.08, size=(plank_rows, plank_cols)).astype(np.float32)
    warm_table = rng.uniform(-0.03, 0.03, size=(plank_rows, plank_cols)).astype(np.float32)
    plank_tone = tone_table[row_idx, col_idx]
    plank_warm = warm_table[row_idx, col_idx]

    # Fine elongated wood grain along X
    n1 = fbm(h, w, 24, 4, 4, seed + 1)
    n2 = fbm(h, w, 96, 8, 3, seed + 2)
    warp = n1 * 3.8 + n2 * 1.1
    rings = 0.5 + 0.5 * np.sin((row_local * 18.0 + warp * 2.2) * math.pi + plank_tone * 25.0)
    fine = fbm(h, w, 128, 12, 2, seed + 3)
    grain = np.clip(0.55 * rings + 0.30 * fine + 0.15 * n1, 0.0, 1.0)

    b = np.array(base_rgb, dtype=np.float32)[None, None, :]
    d = np.array(dark_rgb, dtype=np.float32)[None, None, :]
    col = b * (1.0 - grain[..., None] * 0.48) + d * (grain[..., None] * 0.48)
    col[..., 0] += plank_tone + plank_warm
    col[..., 1] += plank_tone
    col[..., 2] += plank_tone - plank_warm * 0.6

    # Crisp plank seams
    seam_h = np.minimum(row_local, 1.0 - row_local)
    seam_v = np.minimum(col_local, 1.0 - col_local)
    seam_mask_h = np.clip(seam_h / 0.022, 0.0, 1.0)
    seam_mask_v = np.clip(seam_v / 0.008, 0.0, 1.0)
    seam = np.minimum(seam_mask_h, seam_mask_v)
    col *= seam_dark + (1.0 - seam_dark) * seam[..., None]

    # Roughness: slightly rougher in grain pores and seams
    rough = rough_base + grain * 0.14 + (1.0 - seam) * 0.32 + np.abs(plank_tone) * 0.5

    save_rgba(f"{prefix}_color", col, srgb=True)
    save_gray(f"{prefix}_rough", rough)
    # Normal-ish bump saved as grayscale height
    height = 0.4 + grain * 0.25 + seam * 0.35
    save_gray(f"{prefix}_bump", height)


def make_travertine(size: int = 1024):
    h = w = size
    n1 = fbm(h, w, 12, 4, 4, 41)
    n2 = fbm(h, w, 48, 8, 4, 42)
    pores = fbm(h, w, 128, 32, 2, 43)
    bands = 0.5 + 0.5 * np.sin((np.linspace(0, 1, h)[:, None] * 14.0 + n1 * 2.2) * math.pi)
    vein = np.clip(0.5 * bands + 0.35 * n2 + 0.15 * pores, 0.0, 1.0)

    c_light = np.array([0.84, 0.78, 0.69], dtype=np.float32)
    c_mid = np.array([0.71, 0.63, 0.53], dtype=np.float32)
    col = c_light * (1.0 - vein[..., None] * 0.55) + c_mid * (vein[..., None] * 0.55)

    # Subtle large honed stone tile joints (2x4 slabs)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ry = (yy / h * 4.0) % 1.0
    rx = (xx / w * 2.0 + (np.floor(yy / h * 4.0) % 2) * 0.5) % 1.0
    sy = np.clip(np.minimum(ry, 1.0 - ry) / 0.012, 0.0, 1.0)
    sx = np.clip(np.minimum(rx, 1.0 - rx) / 0.008, 0.0, 1.0)
    seam = np.minimum(sy, sx)
    col *= 0.80 + 0.20 * seam[..., None]
    rough = 0.34 + (1.0 - vein) * 0.16 + (1.0 - seam) * 0.28
    save_rgba("travertine_color", col, srgb=True)
    save_gray("travertine_rough", rough)
    save_gray("travertine_bump", 0.55 * vein + 0.45 * seam)


def make_marble(name: str, base_rgb, vein_rgb, gold_rgb, scale=3.5, seed=70, size=1024):
    h = w = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h
    turb = fbm(h, w, 6, 6, 5, seed)
    fine = fbm(h, w, 24, 24, 3, seed + 5)
    t = (u * scale + v * scale * 0.72 + turb * 2.6 + fine * 0.45) * math.pi
    v1 = np.abs(np.sin(t))
    vein = np.power(1.0 - np.clip(v1, 0.0, 1.0), 6.5)
    v2 = np.power(1.0 - np.clip(np.abs(np.sin(t * 1.9 + 1.4)), 0.0, 1.0), 10.0)

    b = np.array(base_rgb, dtype=np.float32)
    vn = np.array(vein_rgb, dtype=np.float32)
    g = np.array(gold_rgb, dtype=np.float32)
    col = b * (1.0 - vein[..., None] * 0.65) + vn * (vein[..., None] * 0.65)
    col = col * (1.0 - v2[..., None] * 0.45) + g * (v2[..., None] * 0.45)
    col += (turb[..., None] - 0.5) * 0.04
    rough = 0.14 + vein * 0.08 + fine * 0.06
    save_rgba(f"{name}_color", col, srgb=True)
    save_gray(f"{name}_rough", rough)


def make_jute_rug(size: int = 512):
    h = w = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w * 42.0
    v = yy / h * 42.0
    cell_x = np.floor(u).astype(np.int32)
    cell_y = np.floor(v).astype(np.int32)
    fx = u - cell_x
    fy = v - cell_y
    alt = (cell_x + cell_y) % 2
    strand_a = 0.5 + 0.5 * np.sin(fx * math.pi * 3.0)
    strand_b = 0.5 + 0.5 * np.sin(fy * math.pi * 3.0)
    weave = np.where(alt == 0, strand_a * (0.65 + 0.35 * np.sin(fy * math.pi)), strand_b * (0.65 + 0.35 * np.sin(fx * math.pi)))
    n = fbm(h, w, 16, 16, 3, 91)
    tone = np.clip(0.45 * weave + 0.55 * n, 0.0, 1.0)
    c_light = np.array([0.74, 0.64, 0.50], dtype=np.float32)
    c_dark = np.array([0.46, 0.37, 0.27], dtype=np.float32)
    col = c_dark * (1.0 - tone[..., None]) + c_light * tone[..., None]
    save_rgba("jute_rug_color", col, srgb=True)
    save_gray("jute_rug_bump", tone)


def make_boucle(size: int = 512):
    h = w = size
    n1 = fbm(h, w, 48, 48, 3, 101)
    n2 = fbm(h, w, 128, 128, 2, 102)
    p = np.clip(0.55 * n1 + 0.45 * n2, 0.0, 1.0)
    c_light = np.array([0.95, 0.92, 0.87], dtype=np.float32)
    c_dark = np.array([0.80, 0.75, 0.68], dtype=np.float32)
    col = c_dark * (1.0 - p[..., None]) + c_light * p[..., None]
    save_rgba("boucle_color", col, srgb=True)
    save_gray("boucle_bump", p)


def make_plaster(size: int = 512):
    h = w = size
    n1 = fbm(h, w, 8, 8, 4, 121)
    n2 = fbm(h, w, 32, 32, 2, 122)
    p = 0.65 * n1 + 0.35 * n2
    c_light = np.array([0.95, 0.93, 0.89], dtype=np.float32)
    c_dark = np.array([0.88, 0.84, 0.79], dtype=np.float32)
    col = c_dark * (1.0 - p[..., None]) + c_light * p[..., None]
    save_rgba("plaster_color", col, srgb=True)
    save_gray("plaster_rough", 0.72 + (1.0 - p) * 0.16)


def make_bathroom_tile(size: int = 512):
    h = w = size
    n = fbm(h, w, 12, 12, 4, 151)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ry = (yy / h * 6.0) % 1.0
    rx = (xx / w * 6.0) % 1.0
    sy = np.clip(np.minimum(ry, 1.0 - ry) / 0.018, 0.0, 1.0)
    sx = np.clip(np.minimum(rx, 1.0 - rx) / 0.018, 0.0, 1.0)
    seam = np.minimum(sy, sx)
    c_light = np.array([0.85, 0.80, 0.73], dtype=np.float32)
    c_dark = np.array([0.74, 0.68, 0.60], dtype=np.float32)
    col = c_dark * (1.0 - n[..., None]) + c_light * n[..., None]
    col *= 0.74 + 0.26 * seam[..., None]
    save_rgba("bath_tile_color", col, srgb=True)
    save_gray("bath_tile_rough", 0.32 + (1.0 - seam) * 0.36)


make_wood_planks("white_oak", (0.81, 0.68, 0.51), (0.61, 0.47, 0.31), plank_rows=10, plank_cols=3, rough_base=0.42, seam_dark=0.62, seed=10, size=1024)
make_wood_planks("smoked_walnut", (0.37, 0.25, 0.16), (0.20, 0.12, 0.07), plank_rows=10, plank_cols=3, rough_base=0.36, seam_dark=0.52, seed=25, size=1024)
make_wood_planks("teak_deck", (0.58, 0.40, 0.24), (0.40, 0.26, 0.15), plank_rows=18, plank_cols=2, rough_base=0.54, seam_dark=0.22, seed=38, size=1024)
make_travertine(1024)
make_marble("calacatta", (0.94, 0.92, 0.89), (0.63, 0.59, 0.55), (0.79, 0.68, 0.50), scale=3.2, seed=70, size=1024)
make_marble("nero_marquina", (0.08, 0.08, 0.09), (0.84, 0.82, 0.78), (0.68, 0.56, 0.36), scale=3.6, seed=85, size=512)
make_jute_rug(512)
make_boucle(512)
make_plaster(512)
make_bathroom_tile(512)

result = {"status": "ok", "generated": sorted(os.listdir(TEX_DIR))}
