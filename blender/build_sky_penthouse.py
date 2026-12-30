"""Build the Crown Sky Penthouse cutaway diorama in Blender 5.3.

Rich L-shaped smoked-walnut & travertine suite with wrap-around teak rooftop terrace,
sun loungers, potted olive trees, corner great room, marble chef's island, primary suite,
and bay-view spa bath with freestanding soaking tub.
"""
import math
import os
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, r"c:\Users\KIIT0001\Downloads\buildings\blender")
import scene_utils as u

OUT_BLEND = r"c:\Users\KIIT0001\Downloads\buildings\blender\sky_penthouse.blend"
OUT_GLB = r"c:\Users\KIIT0001\Downloads\buildings\public\models\sky_penthouse.glb"
PREVIEW_PNG = r"c:\Users\KIIT0001\Downloads\buildings\blender\preview_sky_penthouse.png"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def add_sun_lounger(name_prefix, pos, rot_z, col, mat_teak, mat_cushion):
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.rotation_euler = (0, 0, rot_z)
    u.link_obj(root, col)
    # Teak slatted frame + legs
    u.add_box(f"{name_prefix}_Frame", (0.72, 1.88, 0.10), (0, 0, 0.20), col, mat_teak, bevel=0.015).parent = root
    for i, (lx, ly) in enumerate([(-0.30, -0.78), (0.30, -0.78), (-0.30, 0.78), (0.30, 0.78)]):
        u.add_box(f"{name_prefix}_Leg{i}", (0.06, 0.06, 0.18), (lx, ly, 0.09), col, mat_teak, bevel=0.008).parent = root
    # Cushion flat + angled backrest
    u.add_rounded_rect_prism(f"{name_prefix}_CushFlat", 0.66, 1.24, 0.09, 0.05, (0, 0.28, 0.29), col, mat_cushion, corner_segs=4, bevel=0.025).parent = root
    back = u.add_rounded_rect_prism(f"{name_prefix}_CushBack", 0.66, 0.62, 0.09, 0.05, (0, -0.58, 0.45), col, mat_cushion, corner_segs=4, bevel=0.025)
    back.rotation_euler.x = -0.52
    back.parent = root
    return root


def build_sky_penthouse():
    u.clear_scene()
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'

    col_arch = u.get_or_create_collection("Architecture")
    col_furn = u.get_or_create_collection("Furniture")
    col_ext = u.get_or_create_collection("Terrace")
    col_light = u.get_or_create_collection("Studio_Lighting")

    # === Rich Penthouse PBR Materials ===
    m_walnut = u.make_pbr_tex_mat("Mat_SmokedWalnut", "smoked_walnut_color.png", "smoked_walnut_rough.png", "smoked_walnut_bump.png", 0.16)
    m_teak = u.make_pbr_tex_mat("Mat_TeakDeck", "teak_deck_color.png", "teak_deck_rough.png", "teak_deck_bump.png", 0.22)
    m_trav = u.make_pbr_tex_mat("Mat_Travertine", "travertine_color.png", "travertine_rough.png", "travertine_bump.png", 0.14)
    m_marble = u.make_pbr_tex_mat("Mat_Calacatta", "calacatta_color.png", "calacatta_rough.png", bump_strength=0.04)
    m_nero = u.make_pbr_tex_mat("Mat_NeroMarquina", "nero_marquina_color.png", "nero_marquina_rough.png", bump_strength=0.03)
    m_plaster = u.make_pbr_tex_mat("Mat_WarmPlaster", "plaster_color.png", "plaster_rough.png", tint=(0.90, 0.86, 0.80))
    m_boucle = u.make_pbr_tex_mat("Mat_CreamBoucle", "boucle_color.png", None, "boucle_bump.png", 0.18, roughness_fallback=0.92)
    m_rug = u.make_pbr_tex_mat("Mat_JuteRug", "jute_rug_color.png", None, "jute_rug_bump.png", 0.22, tint=(0.82, 0.78, 0.74), roughness_fallback=0.94)
    m_linen = u.make_solid_mat("Mat_Linen", (0.94, 0.91, 0.87), roughness=0.90)
    m_duvet = u.make_solid_mat("Mat_TaupeDuvet", (0.76, 0.69, 0.61), roughness=0.92)
    m_throw = u.make_solid_mat("Mat_EspressoThrow", (0.30, 0.23, 0.18), roughness=0.90)
    m_mullion = u.make_solid_mat("Mat_BronzeFrame", (0.08, 0.08, 0.09), roughness=0.30, metallic=0.72)
    m_brass = u.make_solid_mat("Mat_BrushedBrass", (0.82, 0.66, 0.38), roughness=0.22, metallic=0.94)
    m_ceramic = u.make_solid_mat("Mat_Ceramic", (0.95, 0.93, 0.90), roughness=0.18)
    m_glass = u.make_solid_mat("Mat_PenthouseGlass", (0.70, 0.85, 0.96), roughness=0.04, alpha=0.10)
    m_shower_glass = u.make_solid_mat("Mat_ShowerGlass", (0.80, 0.90, 0.92), roughness=0.04, alpha=0.18)
    m_slab = u.make_solid_mat("Mat_SlabDark", (0.20, 0.19, 0.18), roughness=0.58)
    m_glow = u.make_solid_mat("Mat_WarmLED", (1.0, 0.86, 0.60), roughness=0.2, emission=(1.0, 0.76, 0.42), emission_strength=5.2)
    m_mirror = u.make_solid_mat("Mat_Mirror", (0.88, 0.90, 0.92), roughness=0.04, metallic=0.96)
    m_pot = u.make_solid_mat("Mat_Planter", (0.52, 0.50, 0.47), roughness=0.72)
    m_soil = u.make_solid_mat("Mat_Soil", (0.19, 0.14, 0.10), roughness=0.95)
    m_bark = u.make_solid_mat("Mat_Bark", (0.32, 0.23, 0.16), roughness=0.90)
    m_leaf = u.make_solid_mat("Mat_OliveLeaf", (0.31, 0.41, 0.27), roughness=0.74)
    m_steel = u.make_solid_mat("Mat_Steel", (0.15, 0.16, 0.18), roughness=0.26, metallic=0.86)
    m_tv = u.make_solid_mat("Mat_TV", (0.03, 0.04, 0.05), roughness=0.08, metallic=0.25)

    # === 1. BASE SLAB & WRAP-AROUND TEAK DECK ===
    # Overall platform: 15.6m x 9.6m (X in [-7.8, +7.8], Y in [-4.8, +4.8])
    u.add_box("PH_BaseSlab", (15.6, 9.6, 0.46), (0, 0, -0.25), col_arch, m_slab, bevel=0.03, uv_scale=0.22)
    # Teak rooftop terrace deck across full perimeter
    u.add_box("PH_TeakDeck", (15.3, 9.3, 0.05), (0, 0, -0.01), col_ext, m_teak, bevel=0.01, uv_scale=0.35)
    # Smoked walnut interior floor slab raised slightly (X in [-6.0, +6.6], Y in [-1.8, +4.3])
    u.add_box("PH_InteriorFloor", (12.6, 6.2, 0.05), (0.3, 1.25, 0.025), col_arch, m_walnut, bevel=0.008, uv_scale=0.36)
    # Spa bath travertine tile zone (right rear wing)
    u.add_box("PH_SpaFloor", (3.6, 4.1, 0.02), (4.75, 2.25, 0.055), col_arch, m_trav, bevel=0.004, uv_scale=0.45)

    # Glass balustrade around full wrap-around terrace edge (south, west, east)
    u.add_box("PH_RailGlassS", (15.2, 0.025, 0.96), (0, -4.60, 0.50), col_ext, m_glass, bevel=0.0)
    u.add_box("PH_RailTopS", (15.3, 0.055, 0.045), (0, -4.60, 1.00), col_ext, m_mullion, bevel=0.006)
    u.add_box("PH_RailGlassW", (0.025, 9.2, 0.96), (-7.60, 0, 0.50), col_ext, m_glass, bevel=0.0)
    u.add_box("PH_RailTopW", (0.055, 9.3, 0.045), (-7.60, 0, 1.00), col_ext, m_mullion, bevel=0.006)
    u.add_box("PH_RailGlassE", (0.025, 9.2, 0.96), (7.60, 0, 0.50), col_ext, m_glass, bevel=0.0)
    u.add_box("PH_RailTopE", (0.055, 9.3, 0.045), (7.60, 0, 1.00), col_ext, m_mullion, bevel=0.006)
    u.add_box("PH_RailGlassN", (15.2, 0.025, 0.96), (0, 4.60, 0.50), col_ext, m_glass, bevel=0.0)
    u.add_box("PH_RailTopN", (15.3, 0.055, 0.045), (0, 4.60, 1.00), col_ext, m_mullion, bevel=0.006)

    # === 2. ARCHITECTURAL WALLS & PANORAMIC BAY WINDOWS ===
    W_H = 2.42
    # Back north panoramic glass curtain wall across interior (Y = 4.25)
    mx_list = [-5.95, -4.0, -2.0, 0.0, 2.0, 3.05, 4.85, 6.55]
    for i, mx in enumerate(mx_list):
        w = 0.22 if i in (1, 5) else 0.075
        u.add_box(f"PH_NorthMull_{i}", (w, 0.16, W_H), (mx, 4.25, W_H * 0.5 + 0.04), col_arch, m_mullion if i not in (1, 5) else m_walnut, bevel=0.008)
    for i in range(len(mx_list) - 1):
        x0, x1 = mx_list[i], mx_list[i + 1]
        u.add_box(f"PH_NorthGlass_{i}", (x1 - x0 - 0.08, 0.025, W_H - 0.08), ((x0 + x1) * 0.5, 4.25, W_H * 0.5 + 0.04), col_arch, m_glass, bevel=0.0)
    u.add_box("PH_NorthHeader", (12.7, 0.26, 0.14), (0.3, 4.25, W_H + 0.08), col_arch, m_mullion, bevel=0.008)

    # West interior glazing facing terrace (X = -5.95)
    u.add_box("PH_WestWall_Low", (0.20, 6.1, 0.44), (-5.95, 1.25, 0.26), col_arch, m_plaster, bevel=0.01)
    # East exterior solid travertine accent wall (X = 6.55)
    u.add_box("PH_EastWall", (0.22, 6.1, W_H), (6.55, 1.25, W_H * 0.5 + 0.04), col_arch, m_trav, bevel=0.012, uv_scale=0.35)
    # South cutaway front wall of interior (low slice at Y = -1.78 with sliding opening into terrace!)
    u.add_box("PH_SouthWall_L", (3.2, 0.18, 0.52), (-4.35, -1.78, 0.30), col_arch, m_plaster, bevel=0.01)
    u.add_box("PH_SouthWall_R", (3.7, 0.18, 0.52), (4.70, -1.78, 0.30), col_arch, m_plaster, bevel=0.01)
    # Clean walnut corner framing piers opening onto the teak deck
    u.add_box("PH_DeckPier_L", (0.24, 0.24, 1.65), (-2.68, -1.78, 0.86), col_arch, m_walnut, bevel=0.01)
    u.add_box("PH_DeckPier_R", (0.24, 0.24, 1.65), (2.82, -1.78, 0.86), col_arch, m_walnut, bevel=0.01)

    # Interior room dividers
    u.add_box("PH_Div_SuiteL", (0.18, 5.2, 2.05), (-2.80, 1.65, 1.06), col_arch, m_walnut, bevel=0.01)
    u.add_box("PH_Div_Spa", (0.18, 4.9, 2.08), (2.98, 1.75, 1.08), col_arch, m_trav, bevel=0.01, uv_scale=0.4)
    u.add_box("PH_Div_SpaFront", (2.4, 0.16, 1.25), (5.25, 0.12, 0.66), col_arch, m_plaster, bevel=0.01)

    # === 3. GREAT ROOM (center, X in [-2.6, +0.9]) ===
    u.add_box("PH_GreatRug", (3.55, 3.05, 0.025), (-0.65, 0.82, 0.062), col_furn, m_rug, bevel=0.006, uv_scale=1.1)
    # Large L-shaped luxury cream sectional sofa
    u.add_rounded_rect_prism("PH_SecSeatMain", 2.95, 1.02, 0.34, 0.12, (-0.75, 0.12, 0.24), col_furn, m_boucle, corner_segs=6, bevel=0.045)
    u.add_rounded_rect_prism("PH_SecBackMain", 2.95, 0.24, 0.44, 0.08, (-0.75, -0.32, 0.56), col_furn, m_boucle, corner_segs=5, bevel=0.04)
    # Open-end chaise on the left so sightline to the walnut TV wall stays unobstructed!
    u.add_rounded_rect_prism("PH_SecChaise", 1.02, 1.95, 0.34, 0.12, (-1.72, 1.04, 0.24), col_furn, m_boucle, corner_segs=6, bevel=0.045)
    for idx, px in enumerate([-1.55, -0.88, -0.15, 0.38]):
        p = u.add_rounded_rect_prism(f"PH_Pillow_{idx}", 0.36, 0.16, 0.34, 0.06, (px, -0.12, 0.56), col_furn, m_duvet if idx % 2 == 0 else m_linen, corner_segs=4, bevel=0.045)
        p.rotation_euler.x = -0.22
    # Nero Marquina black marble square coffee table
    u.add_box("PH_CoffeeTable", (1.18, 1.18, 0.34), (-0.42, 1.38, 0.24), col_furn, m_nero, bevel=0.015, uv_scale=0.65)
    u.add_box("PH_CoffeeBook", (0.30, 0.38, 0.04), (-0.28, 1.44, 0.43), col_furn, m_linen, bevel=0.005)
    u.add_cylinder("PH_CoffeeBowl", 0.14, 0.07, 0.075, (-0.64, 1.24, 0.448), col_furn, m_brass, segs=20)
    # Floating smoked walnut TV console & OLED screen against SuiteL wall
    u.add_box("PH_TVWall", (0.08, 2.35, 1.98), (-2.68, 1.75, 1.04), col_furn, m_walnut, bevel=0.008)
    u.add_box("PH_TVScreen", (0.04, 1.56, 0.88), (-2.62, 1.75, 1.22), col_furn, m_tv, bevel=0.005)
    u.add_box("PH_TVCredenza", (0.42, 2.15, 0.36), (-2.48, 1.75, 0.26), col_furn, m_walnut, bevel=0.012)
    u.add_box("PH_TVLED", (0.02, 2.05, 0.02), (-2.62, 1.75, 0.46), col_furn, m_glow, bevel=0.0)

    # === 4. CHEF'S KITCHEN (center-right, X in [0.9, 2.9]) ===
    u.add_box("PH_IslandBase", (1.08, 3.05, 0.88), (1.76, 1.38, 0.48), col_furn, m_walnut, bevel=0.012, uv_scale=0.5)
    u.add_box("PH_IslandTop", (1.22, 3.18, 0.085), (1.72, 1.38, 0.94), col_furn, m_marble, bevel=0.014, uv_scale=0.38)
    u.add_box("PH_IslandWF1", (1.22, 0.085, 0.92), (1.72, 2.94, 0.49), col_furn, m_marble, bevel=0.014, uv_scale=0.38)
    u.add_box("PH_IslandWF2", (1.22, 0.085, 0.92), (1.72, -0.18, 0.49), col_furn, m_marble, bevel=0.014, uv_scale=0.38)
    # Backlit warm marble apron strip under island lip
    u.add_box("PH_IslandGlow", (0.03, 2.88, 0.035), (1.18, 1.38, 0.87), col_furn, m_glow, bevel=0.0)
    u.add_box("PH_Sink", (0.48, 0.72, 0.02), (1.82, 1.48, 0.98), col_furn, m_steel, bevel=0.005)
    u.add_cylinder("PH_Faucet", 0.02, 0.024, 0.34, (2.06, 1.48, 1.14), col_furn, m_brass, segs=12)
    u.add_box("PH_FaucetSpout", (0.20, 0.026, 0.026), (1.96, 1.48, 1.30), col_furn, m_brass, bevel=0.008)
    for idx, sy in enumerate([0.36, 1.04, 1.72, 2.40]):
        u.add_barstool(f"PH_Stool_{idx}", (1.02, sy, 0.045), math.pi * 0.5, col_furn, m_walnut, m_boucle, m_brass)
    # Fluted walnut back wall cabinets against Spa divider
    u.add_box("PH_BackCab", (0.58, 3.65, 2.02), (2.64, 1.42, 1.06), col_furn, m_walnut, bevel=0.012, uv_scale=0.5)
    u.add_box("PH_BackMarble", (0.06, 2.15, 0.68), (2.34, 1.42, 1.28), col_furn, m_marble, bevel=0.005, uv_scale=0.4)
    u.add_box("PH_BackGlow", (0.03, 2.05, 0.025), (2.34, 1.42, 1.58), col_furn, m_glow, bevel=0.0)
    # Brass linear chandelier bar over island
    u.add_box("PH_Pendant", (0.07, 1.85, 0.06), (1.72, 1.38, 1.62), col_furn, m_brass, bevel=0.01)
    u.add_box("PH_PendantLED", (0.04, 1.80, 0.02), (1.72, 1.38, 1.585), col_furn, m_glow, bevel=0.0)

    # === 5. PRIMARY SUITE (Left wing, X in [-5.8, -2.9]) ===
    u.add_box("PH_BedRug", (2.65, 2.65, 0.022), (-4.45, 1.65, 0.060), col_furn, m_rug, bevel=0.006, uv_scale=1.2)
    u.add_bed("PH_PrimBed", (-4.45, 1.72, 0.05), math.pi, 2.02, 2.14, col_furn, m_walnut, m_linen, m_duvet, m_throw, m_walnut, m_brass, m_glow)
    # Corner lounge chair facing bay
    u.add_rounded_rect_prism("PH_SuiteChair", 0.72, 0.70, 0.40, 0.24, (-4.95, -0.58, 0.25), col_furn, m_boucle, corner_segs=6, bevel=0.06)
    u.add_rounded_rect_prism("PH_SuiteChairB", 0.68, 0.18, 0.38, 0.08, (-4.95, -0.82, 0.56), col_furn, m_boucle, corner_segs=5, bevel=0.04)

    # === 6. BAY-VIEW SPA BATH (Right wing, X in [3.1, 6.4], Y in [0.25, 4.15]) ===
    # Hero freestanding oval soaking tub overlooking the bay window!
    u.add_freestanding_tub("PH_SpaTub", (4.72, 3.22, 0.065), 0.0, col_furn, m_ceramic, m_brass)
    # Double floating espresso walnut vanity with backlit mirrors
    u.add_box("PH_Vanity", (0.56, 2.35, 0.52), (3.38, 1.68, 0.58), col_furn, m_walnut, bevel=0.012)
    u.add_box("PH_VanityTop", (0.60, 2.38, 0.05), (3.38, 1.68, 0.86), col_furn, m_trav, bevel=0.008)
    for i, vy in enumerate([1.10, 2.26]):
        u.add_cylinder(f"PH_Sink_{i}", 0.20, 0.17, 0.035, (3.40, vy, 0.895), col_furn, m_ceramic, segs=22)
        u.add_box(f"PH_MirrorGlow_{i}", (0.025, 0.74, 0.86), (3.10, vy, 1.46), col_furn, m_glow, bevel=0.004)
        u.add_box(f"PH_Mirror_{i}", (0.032, 0.66, 0.78), (3.12, vy, 1.46), col_furn, m_mirror, bevel=0.004)
    # Frameless glass rain shower enclosure
    u.add_box("PH_ShowerGlass", (0.035, 1.95, 1.98), (5.38, 1.92, 1.05), col_furn, m_shower_glass, bevel=0.002)
    u.add_cylinder("PH_RainHead", 0.16, 0.16, 0.03, (5.96, 1.88, 2.02), col_furn, m_brass, segs=22)
    u.add_box("PH_ShowerBench", (0.98, 0.44, 0.44), (5.95, 0.55, 0.28), col_furn, m_trav, bevel=0.012)

    # === 7. WRAP-AROUND TERRACE FURNITURE (4 Teak Sun Loungers + 5 Sculpted Olive Trees) ===
    add_sun_lounger("PH_Lounger_0", (-5.55, -3.35, 0.02), 0.10, col_ext, m_teak, m_linen)
    add_sun_lounger("PH_Lounger_1", (-4.35, -3.35, 0.02), 0.08, col_ext, m_teak, m_linen)
    add_sun_lounger("PH_Lounger_2", (3.65, -3.35, 0.02), -0.06, col_ext, m_teak, m_linen)
    add_sun_lounger("PH_Lounger_3", (4.85, -3.35, 0.02), -0.08, col_ext, m_teak, m_linen)

    # Terrace dining/firepit lounge table center south
    u.add_cylinder("PH_FireTable", 0.68, 0.64, 0.36, (0.05, -3.28, 0.20), col_ext, m_trav, segs=28, bevel=0.02)
    u.add_cylinder("PH_FireBowl", 0.26, 0.22, 0.06, (0.05, -3.28, 0.40), col_ext, m_glow, segs=20)

    # Sculpted Mediterranean olive trees lining the terrace corners
    for idx, (ox, oy, sc, sd) in enumerate([
        (-6.85, 3.65, 1.15, 21),
        (-6.85, -3.65, 1.05, 22),
        (6.95, -3.65, 1.10, 23),
        (6.95, 3.75, 1.08, 24),
        (1.65, -3.85, 0.96, 25),
    ]):
        u.add_olive_tree(f"PH_Olive_{idx}", (ox, oy, 0.02), col_ext, m_pot, m_soil, m_bark, m_leaf, scale=sc, seed=sd)

    # === 8. STUDIO LIGHTING & PREVIEW ===
    world = scene.world or bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.015, 0.018, 0.032, 1.0)
        bg.inputs[1].default_value = 0.65

    def add_area(name, loc, tgt, energy, size, color):
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        u.link_obj(lo, col_light)

    add_area("Key_Warm", (9.5, -10.0, 14.0), (0, 0, 0.5), 4200.0, 10.0, (1.0, 0.92, 0.80))
    add_area("Fill_Cool", (-12.0, 10.0, 11.0), (0, 0, 0.5), 1400.0, 9.0, (0.64, 0.80, 1.0))
    add_area("Int_Great", (-0.5, 1.2, 4.4), (-0.5, 1.2, 0.2), 420.0, 3.6, (1.0, 0.84, 0.58))
    add_area("Int_Spa", (4.7, 2.2, 4.0), (4.7, 2.2, 0.2), 340.0, 2.8, (1.0, 0.86, 0.64))

    cd = bpy.data.cameras.new("PreviewCam")
    cd.lens = 40.0
    co = bpy.data.objects.new("PreviewCam", cd)
    co.location = (8.8, -17.4, 13.6)
    co.rotation_euler = (Vector((0.1, 0.3, 0.4)) - co.location).to_track_quat('-Z', 'Y').to_euler()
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


result = build_sky_penthouse()
