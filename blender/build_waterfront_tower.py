"""Build the 31-story Burj Al Waha waterfront luxury tower in Blender 5.3.

Exact coordinate alignment with the website's interactive floor hover/click hitboxes:
- Podium: Z in [0.0, 3.6]
- Floors 1..31: floor f spans Z = 3.6 + (f - 1) * 0.88 to 3.6 + f * 0.88
- Tower footprint: 14.2m x 7.4m core, cantilevered slabs 15.6m x 8.8m
- In glTF Y-up export: Blender +Z -> Three.js +Y, Blender -Y -> Three.js +Z (front facade facing bay/camera).
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, r"c:\Users\KIIT0001\Downloads\buildings\blender")
import scene_utils as u

OUT_BLEND = r"c:\Users\KIIT0001\Downloads\buildings\blender\waterfront_tower.blend"
OUT_GLB = r"c:\Users\KIIT0001\Downloads\buildings\public\models\waterfront_tower.glb"
PREVIEW_PNG = r"c:\Users\KIIT0001\Downloads\buildings\blender\preview_waterfront_tower.png"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

TOTAL_FLOORS = 31
PODIUM_TOP = 3.6
FLOOR_H = 0.88
TOWER_W = 14.2
TOWER_D = 7.4


def add_batched_boxes(name, specs, col, mat, bevel=0.0):
    """Merge many architectural boxes into a single high-performance mesh (fast GPU draw calls!)."""
    bm = bmesh.new()
    for (sx, sy, sz, cx, cy, cz) in specs:
        m = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        if bevel > 0.0:
            verts = res['verts']
            edges = [e for e in bm.edges if e.verts[0] in verts and e.verts[1] in verts]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    return u.finish_mesh(bm, name, col, mat, smooth=False, uv_scale=0.18)


def add_palm_tree(name_prefix, pos, scale, col, mat_trunk, mat_frond, seed=1):
    """Graceful curved coastal palm tree for waterfront promenade."""
    import random
    rng = random.Random(seed)
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.scale = (scale, scale, scale)
    u.link_obj(root, col)

    # Gently curved segmented trunk
    bm_t = bmesh.new()
    segs = 8
    lean_x = rng.uniform(-0.28, 0.28)
    lean_y = rng.uniform(-0.20, 0.20)
    rings = []
    for i in range(segs + 1):
        t = i / segs
        r = 0.16 * (1.0 - t * 0.48)
        cx = lean_x * (t * t)
        cy = lean_y * (t * t)
        cz = t * 3.35
        ring = []
        for k in range(10):
            a = k / 10 * math.tau
            ring.append(bm_t.verts.new((cx + math.cos(a) * r, cy + math.sin(a) * r, cz)))
        rings.append(ring)
    for i in range(segs):
        for k in range(10):
            kn = (k + 1) % 10
            bm_t.faces.new([rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]])
    bm_t.faces.new(rings[-1])
    u.finish_mesh(bm_t, f"{name_prefix}_Trunk", col, mat_trunk, smooth=True, uv_scale=1.0).parent = root

    # Arched palm fronds radiating from crown
    bm_f = bmesh.new()
    tx, ty, tz = lean_x, lean_y, 3.32
    frond_count = 9
    for fi in range(frond_count):
        ang = (fi / frond_count) * math.tau + rng.uniform(-0.12, 0.12)
        pitch = rng.uniform(0.18, 0.45)
        flen = rng.uniform(1.45, 1.85)
        dx, dy = math.cos(ang), math.sin(ang)
        px, py = -dy, dx
        prev_l = prev_c = prev_r = None
        for s in range(5):
            st = s / 4.0
            dist = st * flen
            droop = -0.78 * (st * st) + pitch * st * 0.65
            w = 0.24 * math.sin(st * math.pi * 0.92 + 0.08)
            cx_ = tx + dx * dist
            cy_ = ty + dy * dist
            cz_ = tz + droop
            vl = bm_f.verts.new((cx_ + px * w, cy_ + py * w, cz_ - 0.05))
            vc = bm_f.verts.new((cx_, cy_, cz_ + 0.03))
            vr = bm_f.verts.new((cx_ - px * w, cy_ - py * w, cz_ - 0.05))
            if prev_l is not None:
                bm_f.faces.new([prev_l, prev_c, vc, vl])
                bm_f.faces.new([prev_c, prev_r, vr, vc])
            prev_l, prev_c, prev_r = vl, vc, vr
    u.finish_mesh(bm_f, f"{name_prefix}_Fronds", col, mat_frond, smooth=True, uv_scale=1.0).parent = root
    return root


def build_waterfront_tower():
    u.clear_scene()
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'

    col_tower = u.get_or_create_collection("Tower")
    col_prom = u.get_or_create_collection("Promenade")
    col_light = u.get_or_create_collection("Studio_Lighting")

    # === Materials ===
    m_concrete = u.make_solid_mat("Mat_SlabWhite", (0.91, 0.92, 0.93), roughness=0.48)
    m_trav = u.make_pbr_tex_mat("Mat_PodiumTravertine", "travertine_color.png", "travertine_rough.png", "travertine_bump.png", 0.16)
    m_teak = u.make_pbr_tex_mat("Mat_TeakSoffit", "teak_deck_color.png", "teak_deck_rough.png", bump_strength=0.10)
    m_mullion = u.make_solid_mat("Mat_TowerMullion", (0.12, 0.15, 0.19), roughness=0.30, metallic=0.72)
    m_curtain = u.make_solid_mat("Mat_CurtainGlass", (0.14, 0.30, 0.44), roughness=0.06, metallic=0.35)
    m_balc_glass = u.make_solid_mat("Mat_BalconyGlass", (0.48, 0.74, 0.90), roughness=0.05, metallic=0.12, alpha=0.38)
    m_lobby_glow = u.make_solid_mat("Mat_LobbyGlow", (1.0, 0.80, 0.48), roughness=0.25, emission=(1.0, 0.72, 0.36), emission_strength=3.4)
    m_crown_glow = u.make_solid_mat("Mat_CrownWarmGlow", (1.0, 0.84, 0.56), roughness=0.25, emission=(1.0, 0.76, 0.40), emission_strength=3.0)
    m_apt_warm = u.make_solid_mat("Mat_AptWarmWindow", (1.0, 0.82, 0.52), roughness=0.18, emission=(1.0, 0.74, 0.38), emission_strength=2.2)
    m_seawall = u.make_solid_mat("Mat_SeawallStone", (0.36, 0.37, 0.39), roughness=0.72)
    m_trunk = u.make_solid_mat("Mat_PalmTrunk", (0.38, 0.31, 0.24), roughness=0.88)
    m_frond = u.make_solid_mat("Mat_PalmFrond", (0.19, 0.34, 0.18), roughness=0.72)
    m_pot = u.make_solid_mat("Mat_StonePot", (0.72, 0.68, 0.62), roughness=0.70)
    m_soil = u.make_solid_mat("Mat_Soil", (0.20, 0.15, 0.11), roughness=0.95)
    m_bark = u.make_solid_mat("Mat_Bark", (0.34, 0.25, 0.18), roughness=0.90)
    m_leaf = u.make_solid_mat("Mat_OliveLeaf", (0.30, 0.42, 0.26), roughness=0.76)

    # === 1. WATERFRONT PROMENADE & DOUBLE-HEIGHT TRAVERTINE COLONNADE PODIUM ===
    # Seawall / marina promenade base plinth
    u.add_box("Podium_Seawall", (38.0, 12.6, 0.62), (0, -0.4, 0.10), col_prom, m_seawall, bevel=0.05)
    u.add_box("Podium_Deck", (36.8, 11.4, 0.20), (0, -0.4, 0.44), col_prom, m_trav, bevel=0.025, uv_scale=0.18)

    # Glowing warm double-height lobby core inside colonnade
    u.add_box("Podium_LobbyCore", (17.2, 7.6, 3.05), (0, 0.0, 2.02), col_tower, m_lobby_glow, bevel=0.02)
    # Recessed lobby mullions across front face
    lobby_mulls = []
    for mx in [i * 1.42 for i in range(-6, 7)]:
        lobby_mulls.append((0.12, 0.18, 3.05, mx, -3.82, 2.02))
    lobby_mulls.append((17.4, 0.22, 0.14, 0, -3.82, 2.25))
    add_batched_boxes("Podium_LobbyMullions", lobby_mulls, col_tower, m_mullion)

    # Grand Roman Travertine Colonnade Columns (front & sides)
    col_specs = []
    for cx in [-9.6, -7.2, -4.8, -2.4, 0.0, 2.4, 4.8, 7.2, 9.6]:
        col_specs.append((0.68, 0.68, 3.12, cx, -4.45, 2.04))
    for cy in [-2.0, 0.5, 3.0]:
        col_specs.append((0.68, 0.68, 3.12, -9.6, cy, 2.04))
        col_specs.append((0.68, 0.68, 3.12, 9.6, cy, 2.04))
    add_batched_boxes("Podium_Columns", col_specs, col_tower, m_trav, bevel=0.03)

    # Podium overhang cornice slab + warm soffit lighting strip
    u.add_box("Podium_Canopy", (20.8, 10.6, 0.34), (0, -0.3, PODIUM_TOP - 0.12), col_tower, m_trav, bevel=0.04, uv_scale=0.16)
    u.add_box("Podium_SoffitGlow", (19.6, 0.22, 0.06), (0, -4.25, PODIUM_TOP - 0.30), col_tower, m_crown_glow)

    # === 2. 31-STORY TOWER CORE, SLABS, BALCONIES & MULLIONS ===
    slab_specs = []
    rail_specs = []
    glass_specs = []
    mullion_specs = []
    warm_apt_specs = []

    for f in range(1, TOTAL_FLOORS + 1):
        y_bot = PODIUM_TOP + (f - 1) * FLOOR_H
        y_mid = y_bot + FLOOR_H * 0.5
        is_ph = f >= 30
        sw = TOWER_W + (2.5 if f == 31 else (1.5 if f == 30 else 1.4))
        sd = TOWER_D + (2.2 if f == 31 else (1.4 if f == 30 else 1.35))

        # Crisp cantilevered white architectural slab
        slab_specs.append((sw, sd, 0.15, 0, 0, y_bot + 0.075))

        # Glass balustrade panels wrapping front, back, left, right
        rh = 0.36
        ry = y_bot + 0.32
        rail_specs.append((sw - 0.08, 0.035, rh, 0, -sd * 0.5 + 0.05, ry))
        rail_specs.append((sw - 0.08, 0.035, rh, 0, sd * 0.5 - 0.05, ry))
        rail_specs.append((0.035, sd - 0.08, rh, -sw * 0.5 + 0.05, 0, ry))
        rail_specs.append((0.035, sd - 0.08, rh, sw * 0.5 - 0.05, 0, ry))

        # Sleek dark top handrail lip along balconies
        mullion_specs.append((sw, 0.07, 0.045, 0, -sd * 0.5 + 0.05, y_bot + 0.51))
        mullion_specs.append((sw, 0.07, 0.045, 0, sd * 0.5 - 0.05, y_bot + 0.51))
        mullion_specs.append((0.07, sd, 0.045, -sw * 0.5 + 0.05, 0, y_bot + 0.51))
        mullion_specs.append((0.07, sd, 0.045, sw * 0.5 - 0.05, 0, y_bot + 0.51))

        # Recessed glass core curtain wall
        cw = TOWER_W - (0.3 if not is_ph else 0.0)
        cd = TOWER_D - (0.3 if not is_ph else 0.0)
        glass_specs.append((cw, cd, FLOOR_H - 0.15, 0, 0, y_mid + 0.04))

        # Vertical facade structural mullions on front & back faces
        for mx in [-6.8, -4.55, -2.28, 0.0, 2.28, 4.55, 6.8]:
            mullion_specs.append((0.12, 0.14, FLOOR_H - 0.12, mx, -cd * 0.5 - 0.04, y_mid + 0.04))
            mullion_specs.append((0.12, 0.14, FLOOR_H - 0.12, mx, cd * 0.5 + 0.04, y_mid + 0.04))

        # Scattered warm glowing occupied apartment bays across front facade (soft architectural proportion)
        seed = (f * 73 + 19) % 97
        if seed % 4 == 0 or f in (12, 19, 24, 29, 30, 31):
            slots = 2 if f in (19, 29, 31) else 1
            for s in range(slots):
                xn = (((f * 37 + s * 53) % 100) / 100.0 - 0.5) * 0.70
                aw = 1.85 + ((f + s) % 3) * 0.42
                warm_apt_specs.append((aw, 0.06, FLOOR_H - 0.24, xn * cw, -cd * 0.5 - 0.02, y_mid + 0.04))

    # Vertical sleek white structural shear fins framing left/right corners of tower
    for fx in [-TOWER_W * 0.5 + 0.08, TOWER_W * 0.5 - 0.08]:
        for fy in [-TOWER_D * 0.5 + 0.08, TOWER_D * 0.5 - 0.08]:
            slab_specs.append((0.46, 0.46, TOTAL_FLOORS * FLOOR_H + 0.4, fx, fy, PODIUM_TOP + TOTAL_FLOORS * FLOOR_H * 0.5))

    add_batched_boxes("Tower_Slabs", slab_specs, col_tower, m_concrete, bevel=0.015)
    add_batched_boxes("Tower_CurtainCore", glass_specs, col_tower, m_curtain)
    add_batched_boxes("Tower_BalconyGlass", rail_specs, col_tower, m_balc_glass)
    add_batched_boxes("Tower_Mullions", mullion_specs, col_tower, m_mullion)
    add_batched_boxes("Tower_WarmUnits", warm_apt_specs, col_tower, m_apt_warm)

    # === 3. SCULPTED OVERHANGING CROWN SKY PENTHOUSE PERGOLA ===
    crown_top = PODIUM_TOP + TOTAL_FLOORS * FLOOR_H
    # Dramatic teak-soffit cantilevered roof crown overhang
    u.add_box("Crown_RoofSlab", (18.2, 10.6, 0.42), (0, 0, crown_top + 0.55), col_tower, m_concrete, bevel=0.04)
    u.add_box("Crown_TeakSoffit", (17.6, 10.0, 0.12), (0, 0, crown_top + 0.30), col_tower, m_teak, bevel=0.01, uv_scale=0.25)
    u.add_box("Crown_WarmStrip", (16.8, 0.20, 0.06), (0, -4.55, crown_top + 0.24), col_tower, m_crown_glow)
    # Recessed rooftop penthouse core & crown columns
    crown_cols = []
    for cx in [-8.1, -4.05, 0.0, 4.05, 8.1]:
        crown_cols.append((0.36, 0.36, 0.65, cx, -4.45, crown_top + 0.12))
    add_batched_boxes("Crown_Cols", crown_cols, col_tower, m_mullion)
    # Sleek flat recessed rooftop cap (no bulky white mechanical block sticking above crown, matching video 00:00!)
    u.add_box("Crown_MechanicalScreen", (11.2, 5.2, 0.48), (0, 0.6, crown_top + 0.92), col_tower, m_mullion, bevel=0.02)
    # Potted rooftop olive trees on the overhanging Sky Penthouse terrace!
    for i, ox in enumerate([-6.8, -5.2, 5.2, 6.8]):
        u.add_olive_tree(f"Crown_Olive_{i}", (ox, -4.15, crown_top - 0.72), col_tower, m_pot, m_soil, m_bark, m_leaf, scale=0.72, seed=40 + i)

    # === 4. COASTAL PROMENADE PALM TREES ===
    palm_locs = [
        (-13.2, -4.6, 0.52, 1.15),
        (-10.6, -4.9, 0.52, 1.02),
        (-7.6, -5.0, 0.52, 0.94),
        (-4.6, -5.1, 0.52, 0.90),
        (4.6, -5.1, 0.52, 0.92),
        (7.6, -5.0, 0.52, 0.96),
        (10.8, -4.9, 0.52, 1.05),
        (13.6, -4.6, 0.52, 1.12),
    ]
    for i, (px, py, pz, sc) in enumerate(palm_locs):
        add_palm_tree(f"Prom_Palm_{i}", (px, py, pz), sc, col_prom, m_trunk, m_frond, seed=100 + i)

    # === 5. TWILIGHT STUDIO PREVIEW ===
    world = scene.world or bpy.data.worlds.new("SkyWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.06, 0.24, 0.50, 1.0)
        bg.inputs[1].default_value = 1.1

    def add_sun(name, rot_euler, power, color):
        ld = bpy.data.lights.new(name, type='SUN')
        ld.energy = power
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = rot_euler
        u.link_obj(lo, col_light)

    add_sun("Sun_Dusk", (1.15, 0.2, 0.65), 2.8, (1.0, 0.88, 0.72))
    add_sun("Sky_Fill", (1.3, 0.0, -2.4), 1.0, (0.52, 0.74, 1.0))

    cd = bpy.data.cameras.new("PreviewCam")
    cd.lens = 42.0
    co = bpy.data.objects.new("PreviewCam", cd)
    co.location = (0.0, -68.0, 15.0)
    co.rotation_euler = (Vector((0.0, 0.0, 16.5)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    u.link_obj(co, col_light)
    scene.camera = co

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.filepath = PREVIEW_PNG
    bpy.ops.render.render(write_still=True)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in bpy.data.objects:
        if obj.type in ('MESH', 'EMPTY'):
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=84,
    )

    return {
        "status": "ok",
        "blend": OUT_BLEND,
        "glb": OUT_GLB,
        "glb_bytes": os.path.getsize(OUT_GLB),
        "preview": PREVIEW_PNG,
        "mesh_count": sum(1 for o in bpy.data.objects if o.type == 'MESH'),
    }


result = build_waterfront_tower()
