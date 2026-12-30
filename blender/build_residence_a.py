"""Build the Residence A luxury architectural cutaway diorama in Blender 5.3.

Matches REference_Video.mp4 (00:04 - 00:09):
- Footprint: 14.4m x 7.6m (X in [-7.2, +7.2], Y in [-3.8, +3.8], Z in [0, 2.55])
- In glTF Y-up export: Blender +Y maps to Three.js -Z (bayfront panoramic glass).
"""
import math
import os
import sys
import bpy
import bmesh

sys.path.insert(0, r"c:\Users\KIIT0001\Downloads\buildings\blender")
import scene_utils as u

OUT_BLEND = r"c:\Users\KIIT0001\Downloads\buildings\blender\residence_a.blend"
OUT_GLB = r"c:\Users\KIIT0001\Downloads\buildings\public\models\residence_a.glb"
PREVIEW_PNG = r"c:\Users\KIIT0001\Downloads\buildings\blender\preview_residence_a.png"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def build_residence_a():
    u.clear_scene()
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'

    col_arch = u.get_or_create_collection("Architecture")
    col_furn = u.get_or_create_collection("Furniture")
    col_bath = u.get_or_create_collection("Kitchen_Bath")
    col_light = u.get_or_create_collection("Studio_Lighting")

    # === PBR Materials ===
    m_oak = u.make_pbr_tex_mat("Mat_WhiteOak", "white_oak_color.png", "white_oak_rough.png", "white_oak_bump.png", 0.16)
    m_oak_mill = u.make_pbr_tex_mat("Mat_OakMillwork", "white_oak_color.png", "white_oak_rough.png", "white_oak_bump.png", 0.10, tint=(0.94, 0.88, 0.80))
    m_walnut = u.make_pbr_tex_mat("Mat_WalnutAccent", "smoked_walnut_color.png", "smoked_walnut_rough.png", "smoked_walnut_bump.png", 0.12)
    m_plaster = u.make_pbr_tex_mat("Mat_PlasterWall", "plaster_color.png", "plaster_rough.png", bump_strength=0.05)
    m_plaster_cut = u.make_solid_mat("Mat_WallCutCap", (0.93, 0.90, 0.86), roughness=0.78)
    m_slab = u.make_solid_mat("Mat_SlabPlinth", (0.91, 0.88, 0.83), roughness=0.62)
    m_trav = u.make_pbr_tex_mat("Mat_Travertine", "travertine_color.png", "travertine_rough.png", "travertine_bump.png", 0.14)
    m_bath_tile = u.make_pbr_tex_mat("Mat_BathTile", "bath_tile_color.png", "bath_tile_rough.png", bump_strength=0.10)
    m_marble = u.make_pbr_tex_mat("Mat_Calacatta", "calacatta_color.png", "calacatta_rough.png", bump_strength=0.04)
    m_jute = u.make_pbr_tex_mat("Mat_JuteRug", "jute_rug_color.png", None, "jute_rug_bump.png", 0.25, roughness_fallback=0.92)
    m_boucle = u.make_pbr_tex_mat("Mat_Boucle", "boucle_color.png", None, "boucle_bump.png", 0.18, roughness_fallback=0.94)
    m_linen = u.make_solid_mat("Mat_CrispLinen", (0.96, 0.94, 0.91), roughness=0.90)
    m_duvet = u.make_solid_mat("Mat_WarmDuvet", (0.87, 0.82, 0.75), roughness=0.92)
    m_throw = u.make_solid_mat("Mat_TaupeThrow", (0.64, 0.56, 0.47), roughness=0.90)
    m_mullion = u.make_solid_mat("Mat_BlackAluminum", (0.09, 0.10, 0.12), roughness=0.34, metallic=0.65)
    m_brass = u.make_solid_mat("Mat_BrushedBrass", (0.78, 0.62, 0.36), roughness=0.26, metallic=0.92)
    m_steel = u.make_solid_mat("Mat_ApplianceSteel", (0.18, 0.19, 0.21), roughness=0.28, metallic=0.85)
    m_appliance_white = u.make_solid_mat("Mat_WasherWhite", (0.91, 0.91, 0.90), roughness=0.24, metallic=0.10)
    m_tv_screen = u.make_solid_mat("Mat_TVGlass", (0.03, 0.04, 0.05), roughness=0.08, metallic=0.25)
    m_ceramic = u.make_solid_mat("Mat_WhiteCeramic", (0.96, 0.95, 0.93), roughness=0.18)
    m_glass = u.make_solid_mat("Mat_BayGlass", (0.70, 0.85, 0.96), roughness=0.04, metallic=0.05, alpha=0.10)
    m_shower_glass = u.make_solid_mat("Mat_ShowerGlass", (0.82, 0.92, 0.94), roughness=0.04, alpha=0.18)
    m_glow = u.make_solid_mat("Mat_WarmLED", (1.0, 0.88, 0.66), roughness=0.2, emission=(1.0, 0.78, 0.45), emission_strength=5.0)
    m_mirror = u.make_solid_mat("Mat_Mirror", (0.88, 0.90, 0.92), roughness=0.04, metallic=0.96)
    m_pot = u.make_solid_mat("Mat_StonePot", (0.74, 0.69, 0.62), roughness=0.72)
    m_soil = u.make_solid_mat("Mat_Soil", (0.20, 0.15, 0.11), roughness=0.95)
    m_bark = u.make_solid_mat("Mat_Bark", (0.34, 0.25, 0.18), roughness=0.90)
    m_leaf = u.make_solid_mat("Mat_OliveLeaf", (0.31, 0.40, 0.27), roughness=0.76)

    # === 1. FLOOR SLAB & ROOM FLOORING ===
    # Main crisp architectural cutaway plinth (14.4 x 7.6 x 0.42m)
    u.add_box("Base_Slab", (14.4, 7.6, 0.40), (0, 0, -0.22), col_arch, m_slab, bevel=0.025, uv_scale=0.25)
    # Pale wide-plank white oak floor covering apartment interior
    u.add_box("Floor_WhiteOak", (14.0, 6.45, 0.04), (0, -0.32, 0.0), col_arch, m_oak, bevel=0.004, uv_scale=0.38)
    # Exterior bayfront terrace/balcony deck along Y = +2.90 to +3.72
    u.add_box("Floor_Balcony", (14.0, 0.95, 0.05), (0, 3.28, -0.005), col_arch, m_trav, bevel=0.008, uv_scale=0.45)

    # Bathroom travertine floor overlays (slightly raised 0.006m, clean transition)
    u.add_box("Floor_PrimaryBath", (2.42, 3.25, 0.02), (-3.85, -1.92, 0.015), col_arch, m_bath_tile, bevel=0.003, uv_scale=0.55)
    u.add_box("Floor_GuestBath", (2.15, 2.0, 0.02), (5.88, -2.55, 0.015), col_arch, m_bath_tile, bevel=0.003, uv_scale=0.55)
    u.add_box("Floor_Powder", (1.65, 1.85, 0.02), (-1.70, -2.62, 0.015), col_arch, m_bath_tile, bevel=0.003, uv_scale=0.55)

    # === 2. OUTER PERIMETER & INTERIOR CUTAWAY WALLS ===
    # Full architectural perimeter heights: back (north bay) & side walls full 2.32m; front south wall sliced low (0.48m) so every interior room is clearly visible!
    W_H = 2.32
    LOW_H = 0.48
    T = 0.22

    def wall(name, sx, sy, cx, cy, h=W_H, mat=m_plaster):
        u.add_box(name, (sx, sy, h), (cx, cy, h * 0.5), col_arch, mat, bevel=0.012, uv_scale=0.32)

    # West exterior wall (full height)
    wall("Wall_West", T, 7.6, -7.09, 0.0, W_H)
    # East exterior wall (full height)
    wall("Wall_East", T, 7.6, 7.09, 0.0, W_H)
    # Front (South, Y=-3.69) exterior cutaway wall sliced low so soaking tub, washer/dryer, and closets shine
    wall("Wall_South_L", 6.15, T, -4.02, -3.69, LOW_H)
    wall("Wall_South_R", 7.10, T, 3.65, -3.69, LOW_H)
    # Entry door recess framing (X in [-0.95, 0.10], Y = -3.69) — smooth warm vertical oak door
    m_door = u.make_solid_mat("Mat_OakDoor", (0.68, 0.52, 0.36), roughness=0.40)
    wall("Wall_South_DoorFrameL", 0.08, 0.28, -0.94, -3.69, 1.55, m_door)
    wall("Wall_South_DoorFrameR", 0.08, 0.28, 0.08, -3.69, 1.55, m_door)
    u.add_box("Entry_Door", (0.94, 0.07, 1.52), (-0.43, -3.65, 0.76), col_arch, m_door, bevel=0.008)
    u.add_cylinder("Entry_Handle", 0.014, 0.014, 0.36, (-0.10, -3.56, 0.90), col_arch, m_brass, segs=12)

    # North Bayfront Panoramic Curtain Wall (Y = +2.86)
    mullion_xs = [-6.95, -5.05, -3.05, -2.42, -0.82, 0.82, 2.42, 4.45, 5.15, 6.95]
    for idx, mx in enumerate(mullion_xs):
        w = 0.22 if idx in (2, 7) else 0.075
        d = 0.24 if idx in (2, 7) else 0.12
        u.add_box(f"North_Mullion_{idx}", (w, d, W_H + 0.06), (mx, 2.86, (W_H + 0.06) * 0.5), col_arch, m_mullion if idx not in (2, 7) else m_plaster, bevel=0.008)
    # Bottom track & sleek top header beam
    u.add_box("North_TrackBot", (14.0, 0.14, 0.06), (0, 2.86, 0.03), col_arch, m_mullion, bevel=0.005)
    u.add_box("North_HeaderTop", (14.2, 0.24, 0.14), (0, 2.86, W_H + 0.04), col_arch, m_mullion, bevel=0.008)
    # Glass panes spanning the panoramic bay wall
    for i in range(len(mullion_xs) - 1):
        x0, x1 = mullion_xs[i], mullion_xs[i + 1]
        u.add_box(f"North_Glass_{i}", (x1 - x0 - 0.08, 0.025, W_H - 0.08), ((x0 + x1) * 0.5, 2.86, W_H * 0.5), col_arch, m_glass, bevel=0.0)

    # Balcony glass balustrade (Y = +3.72)
    u.add_box("Balcony_Glass", (14.0, 0.025, 1.02), (0, 3.71, 0.53), col_arch, m_glass, bevel=0.0)
    u.add_box("Balcony_RailTop", (14.1, 0.055, 0.04), (0, 3.71, 1.05), col_arch, m_mullion, bevel=0.006)

    # === 3. INTERIOR PARTITIONS (cleanly modeled to show room zoning) ===
    # Primary Bedroom / Living divider (X = -2.62) — holds the Hero TV wall on +X side!
    wall("Part_PrimBed_Living", 0.18, 3.65, -2.62, 1.02, 2.15)
    # Primary Suite horizontal divider separating bed from walk-in closet & bath (Y = -0.35)
    wall("Part_PrimSuite_H1", 2.05, 0.16, -5.95, -0.35, 1.92)
    wall("Part_PrimSuite_H2", 1.15, 0.16, -3.20, -0.35, 1.92)
    # Walk-in closet / Primary Bath vertical divider (X = -5.06)
    wall("Part_Closet_Bath", 0.14, 3.22, -5.06, -1.96, 1.92)
    # Primary Bath / Powder divider (X = -2.56)
    wall("Part_PrimBath_Powder", 0.16, 3.22, -2.56, -1.96, 1.92)
    # Powder Room box walls (X in [-2.56, -0.94], Y in [-3.6, -1.65])
    wall("Part_Powder_Top", 1.15, 0.14, -1.96, -1.62, 1.72)
    wall("Part_Powder_Right", 0.14, 1.92, -0.92, -2.64, 1.72)
    # Laundry Alcove partition (X in [0.42, 2.25], Y in [-3.6, -1.65]) — lower front edge reveals drums cleanly!
    wall("Part_Laundry_L", 0.14, 1.85, 0.42, -2.65, 1.38)
    wall("Part_Laundry_R", 0.14, 1.85, 2.24, -2.65, 1.38)
    wall("Part_Laundry_Back", 1.85, 0.14, 1.33, -1.72, 1.55)
    # Kitchen / Secondary Suite divider (X = 4.92)
    wall("Part_Kitchen_SecBed", 0.18, 2.45, 4.92, 1.55, 2.05)
    # Secondary Suite horizontal divider (Y = -0.35)
    wall("Part_SecSuite_H", 1.55, 0.16, 6.20, -0.35, 1.60)
    # Secondary Closet / Bath divider (X = 4.78)
    wall("Part_SecCloset_Bath", 0.14, 2.35, 4.78, -2.38, 1.38)
    # Secondary Bath / Laundry corridor wall (X = 2.68)
    wall("Part_SecSuite_ClosetL", 0.14, 2.10, 2.68, -2.52, 1.38)

    # Subtle glowing floor strip along entry gallery edge
    u.add_box("CutCap_PrimBath", (0.14, 3.22, 0.02), (-5.06, -1.96, 1.93), col_arch, m_plaster_cut, bevel=0.002)

    # === 4. HERO LIVING & DINING CENTER (matching 00:06 - 00:10) ===
    # Woven jute rug beneath sofa & coffee table
    u.add_box("Living_JuteRug", (2.68, 2.85, 0.022), (-0.72, 1.32, 0.028), col_furn, m_jute, bevel=0.006, uv_scale=1.15)

    # Oak TV Feature Wall & floating media console on X = -2.50 facing +X
    u.add_box("TV_WoodPanel", (0.06, 2.85, 2.12), (-2.50, 1.18, 1.07), col_furn, m_oak_mill, bevel=0.006, uv_scale=0.5)
    # Subtle vertical wood slats left of TV
    for s in range(8):
        sy = 0.05 + s * 0.11
        u.add_box(f"TV_Slat_{s}", (0.035, 0.055, 2.08), (-2.46, sy, 1.05), col_furn, m_oak_mill, bevel=0.005)
    # Floating credenza
    u.add_box("TV_Credenza", (0.38, 2.40, 0.34), (-2.28, 1.25, 0.34), col_furn, m_oak_mill, bevel=0.012)
    # Flat-screen OLED TV
    u.add_box("TV_Bezel", (0.045, 1.48, 0.86), (-2.44, 1.35, 1.18), col_furn, m_mullion, bevel=0.008)
    u.add_box("TV_Screen", (0.02, 1.42, 0.80), (-2.415, 1.35, 1.18), col_furn, m_tv_screen, bevel=0.002)
    # Backlit built-in shelving niche right of TV (toward bay window)
    u.add_box("TV_NicheBack", (0.04, 0.54, 1.75), (-2.47, 2.34, 1.20), col_furn, m_oak_mill, bevel=0.005)
    for k, sz in enumerate([0.66, 1.06, 1.46, 1.86]):
        u.add_box(f"TV_Shelf_{k}", (0.24, 0.52, 0.035), (-2.38, 2.34, sz), col_furn, m_oak_mill, bevel=0.005)
        u.add_box(f"TV_ShelfLED_{k}", (0.02, 0.44, 0.018), (-2.44, 2.34, sz - 0.02), col_furn, m_glow, bevel=0.0)
        if k < 3:
            u.add_cylinder(f"TV_Vase_{k}", 0.04 + k * 0.008, 0.06, 0.16 + k * 0.02, (-2.34, 2.30 + (k % 2) * 0.09, sz + 0.10), col_furn, m_ceramic, segs=16)

    # Curved Cream Bouclé Sofa (hero centerpiece!) — positioned for crisp walkway spacing
    u.add_curved_boucle_sofa("Living_Sofa", (-2.22, 1.24, 0.02), 0.0, col_furn, m_boucle, m_duvet, m_walnut)

    # Round Honed Travertine Coffee Table
    u.add_cylinder("Coffee_Top", 0.48, 0.47, 0.06, (-1.18, 1.24, 0.34), col_furn, m_trav, segs=36, bevel=0.015, uv_scale=0.65)
    u.add_cylinder("Coffee_BaseA", 0.14, 0.16, 0.31, (-1.18, 1.12, 0.165), col_furn, m_trav, segs=24, bevel=0.01)
    u.add_cylinder("Coffee_BaseB", 0.14, 0.16, 0.31, (-1.18, 1.36, 0.165), col_furn, m_trav, segs=24, bevel=0.01)
    # Ceramic bowl & stacked art books on coffee table
    u.add_box("Coffee_Book", (0.24, 0.30, 0.035), (-1.12, 1.36, 0.388), col_furn, m_linen, bevel=0.004)
    u.add_cylinder("Coffee_Bowl", 0.11, 0.06, 0.065, (-1.24, 1.14, 0.402), col_furn, m_ceramic, segs=20, bevel=0.01)

    # Lounge Armchair near bay window (angled inward toward coffee table)
    arm_root = bpy.data.objects.new("Living_Armchair_Root", None)
    arm_root.location = (-1.52, 2.28, 0.02)
    arm_root.rotation_euler = (0, 0, -2.35)
    u.link_obj(arm_root, col_furn)
    for i, (lx, ly) in enumerate([(-0.30, -0.28), (0.30, -0.28), (-0.30, 0.28), (0.30, 0.28)]):
        u.add_cylinder(f"Arm_Leg_{i}", 0.026, 0.020, 0.34, (lx, ly, 0.17), col_furn, m_oak_mill, segs=12).parent = arm_root
    u.add_rounded_rect_prism("Arm_Seat", 0.68, 0.64, 0.16, 0.09, (0, 0, 0.36), col_furn, m_boucle, bevel=0.04).parent = arm_root
    u.add_rounded_rect_prism("Arm_Back", 0.68, 0.18, 0.42, 0.07, (0, -0.26, 0.58), col_furn, m_boucle, bevel=0.04).parent = arm_root
    for side in (-1, 1):
        u.add_box(f"Arm_Rest_{side}", (0.055, 0.58, 0.04), (side * 0.33, 0.0, 0.52), col_furn, m_oak_mill, bevel=0.012).parent = arm_root

    # Dining Area (X ~ 1.18, Y ~ 1.26) — generous walkway to kitchen island!
    u.add_box("Dining_Top", (0.94, 2.04, 0.06), (1.18, 1.26, 0.74), col_furn, m_oak_mill, bevel=0.014, uv_scale=0.55)
    u.add_box("Dining_PedestalA", (0.56, 0.14, 0.72), (1.18, 0.68, 0.36), col_furn, m_oak_mill, bevel=0.015)
    u.add_box("Dining_PedestalB", (0.56, 0.14, 0.72), (1.18, 1.84, 0.36), col_furn, m_oak_mill, bevel=0.015)
    u.add_cylinder("Dining_CenterBowl", 0.16, 0.08, 0.08, (1.18, 1.26, 0.81), col_furn, m_ceramic, segs=22)

    for idx, dy in enumerate([0.62, 1.26, 1.90]):
        u.add_dining_chair(f"Dining_ChairL_{idx}", (0.54, dy, 0.02), -math.pi * 0.5, col_furn, m_oak_mill, m_boucle)
        u.add_dining_chair(f"Dining_ChairR_{idx}", (1.82, dy, 0.02), math.pi * 0.5, col_furn, m_oak_mill, m_boucle)

    # Minimal floating brass linear dining pendant glow bar (horizontal sculptural bar, lowered off camera sightline)
    u.add_box("Dining_PendantBar", (0.065, 1.48, 0.055), (1.18, 1.26, 1.44), col_furn, m_brass, bevel=0.01)
    u.add_box("Dining_PendantLED", (0.038, 1.42, 0.015), (1.18, 1.26, 1.408), col_furn, m_glow, bevel=0.0)

    # === 5. CHEF'S KITCHEN (Calacatta Waterfall Island + Barstools + Tall Pantry) ===
    # Waterfall marble island (X = 3.24, Y = 1.02)
    u.add_box("Kitchen_IslandCore", (0.94, 2.52, 0.88), (3.28, 1.02, 0.44), col_bath, m_oak_mill, bevel=0.01, uv_scale=0.55)
    u.add_box("Kitchen_IslandTop", (1.06, 2.66, 0.075), (3.24, 1.02, 0.90), col_bath, m_marble, bevel=0.012, uv_scale=0.42)
    u.add_box("Kitchen_WaterfallN", (1.06, 0.075, 0.90), (3.24, 2.31, 0.45), col_bath, m_marble, bevel=0.012, uv_scale=0.42)
    u.add_box("Kitchen_WaterfallS", (1.06, 0.075, 0.90), (3.24, -0.27, 0.45), col_bath, m_marble, bevel=0.012, uv_scale=0.42)
    # Recessed dark sink basin + brass gooseneck faucet
    u.add_box("Kitchen_Sink", (0.44, 0.64, 0.02), (3.36, 1.08, 0.935), col_bath, m_steel, bevel=0.005)
    u.add_cylinder("Kitchen_FaucetBase", 0.018, 0.022, 0.30, (3.60, 1.08, 1.08), col_bath, m_brass, segs=12)
    u.add_box("Kitchen_FaucetSpout", (0.18, 0.024, 0.024), (3.51, 1.08, 1.22), col_bath, m_brass, bevel=0.008)

    for idx, sy in enumerate([0.16, 0.72, 1.28, 1.84]):
        u.add_barstool(f"Kitchen_Stool_{idx}", (2.64, sy, 0.02), math.pi * 0.5, col_furn, m_oak_mill, m_boucle, m_brass)

    # Back cabinetry wall (X = 4.52) with oven, marble backsplash & glowing LED strip
    u.add_box("Kitchen_BaseCab", (0.64, 3.30, 0.88), (4.52, 1.02, 0.44), col_bath, m_oak_mill, bevel=0.01, uv_scale=0.5)
    u.add_box("Kitchen_Counter", (0.68, 3.32, 0.055), (4.50, 1.02, 0.905), col_bath, m_marble, bevel=0.01, uv_scale=0.42)
    u.add_box("Kitchen_Backsplash", (0.04, 3.30, 0.65), (4.82, 1.02, 1.24), col_bath, m_marble, bevel=0.004, uv_scale=0.45)
    u.add_box("Kitchen_TallPantry", (0.66, 0.95, 2.08), (4.52, 2.20, 1.04), col_bath, m_oak_mill, bevel=0.012, uv_scale=0.5)
    u.add_box("Kitchen_OvenGlass", (0.04, 0.66, 0.56), (4.18, 2.20, 1.18), col_bath, m_steel, bevel=0.008)
    u.add_box("Kitchen_OvenWindow", (0.02, 0.54, 0.36), (4.155, 2.20, 1.18), col_bath, m_tv_screen, bevel=0.003)
    u.add_box("Kitchen_Cooktop", (0.48, 0.72, 0.02), (4.48, 0.90, 0.935), col_bath, m_tv_screen, bevel=0.004)
    u.add_box("Kitchen_UpperCab", (0.38, 2.35, 0.64), (4.64, 0.52, 1.78), col_bath, m_oak_mill, bevel=0.01, uv_scale=0.5)
    u.add_box("Kitchen_LED", (0.03, 2.28, 0.02), (4.52, 0.52, 1.45), col_bath, m_glow, bevel=0.0)

    # Indoor potted olive tree near living/bay corner
    u.add_olive_tree("Living_Olive", (0.28, 2.40, 0.02), col_furn, m_pot, m_soil, m_bark, m_leaf, scale=0.88, seed=11)

    # === 6. PRIMARY BEDROOM SUITE (Left wing, X in [-6.9, -2.7]) ===
    u.add_box("PrimBed_Rug", (2.75, 2.45, 0.02), (-5.20, 1.32, 0.025), col_furn, m_duvet, bevel=0.006, uv_scale=1.2)
    u.add_bed("PrimBed", (-5.68, 1.32, 0.02), -math.pi * 0.5, 1.92, 2.08, col_furn, m_boucle, m_linen, m_duvet, m_throw, m_oak_mill, m_brass, m_glow)
    # Accent swivel chair in primary corner by glass
    u.add_rounded_rect_prism("Prim_ChairBase", 0.66, 0.66, 0.34, 0.28, (-3.55, 2.15, 0.19), col_furn, m_boucle, corner_segs=7, bevel=0.06)
    u.add_rounded_rect_prism("Prim_ChairBack", 0.64, 0.18, 0.38, 0.08, (-3.55, 2.38, 0.48), col_furn, m_boucle, corner_segs=5, bevel=0.04)

    # Walk-in Closet (X in [-6.95, -5.15], Y in [-3.55, -0.45])
    u.add_box("PrimCloset_CabinetW", (0.55, 2.85, 1.82), (-6.68, -1.98, 0.91), col_furn, m_oak_mill, bevel=0.01)
    u.add_box("PrimCloset_CabinetS", (1.65, 0.52, 1.82), (-5.95, -3.28, 0.91), col_furn, m_oak_mill, bevel=0.01)
    u.add_box("PrimCloset_Island", (0.68, 0.92, 0.86), (-5.78, -1.78, 0.43), col_furn, m_oak_mill, bevel=0.012)
    u.add_box("PrimCloset_IslandTop", (0.72, 0.96, 0.04), (-5.78, -1.78, 0.88), col_furn, m_marble, bevel=0.008)
    for k, hz in enumerate([0.65, 1.15, 1.62]):
        u.add_box(f"PrimCloset_LED_{k}", (0.02, 2.72, 0.018), (-6.38, -1.98, hz), col_furn, m_glow, bevel=0.0)

    # === 7. PRIMARY BATH (X in [-4.98, -2.64], Y in [-3.55, -0.45]) ===
    # Freestanding sculpted oval soaking tub
    u.add_freestanding_tub("PrimBath_Tub", (-3.80, -2.92, 0.025), 0.0, col_bath, m_ceramic, m_brass)
    # Double floating oak vanity + marble counter + backlit round mirrors (against X = -4.96)
    u.add_box("PrimBath_Vanity", (0.54, 1.92, 0.52), (-4.70, -1.55, 0.56), col_bath, m_oak_mill, bevel=0.012)
    u.add_box("PrimBath_Counter", (0.58, 1.96, 0.05), (-4.69, -1.55, 0.84), col_bath, m_marble, bevel=0.008)
    for s_idx, sy in enumerate([-2.02, -1.08]):
        u.add_cylinder(f"PrimBath_Sink_{s_idx}", 0.19, 0.16, 0.03, (-4.66, sy, 0.87), col_bath, m_ceramic, segs=22)
        u.add_cylinder(f"PrimBath_MirrorGlow_{s_idx}", 0.36, 0.36, 0.025, (-4.96, sy, 1.38), col_bath, m_glow, segs=28, rotation=(0, math.pi * 0.5, 0))
        u.add_cylinder(f"PrimBath_Mirror_{s_idx}", 0.32, 0.32, 0.035, (-4.94, sy, 1.38), col_bath, m_mirror, segs=28, rotation=(0, math.pi * 0.5, 0))
    # Frameless glass walk-in shower enclosure (corner near X = -2.66, Y = -1.2)
    u.add_box("PrimBath_ShowerGlass1", (0.03, 1.55, 1.88), (-3.55, -1.22, 0.96), col_bath, m_shower_glass, bevel=0.002)
    u.add_box("PrimBath_ShowerGlass2", (0.92, 0.03, 1.88), (-3.10, -2.00, 0.96), col_bath, m_shower_glass, bevel=0.002)
    u.add_cylinder("PrimBath_RainHead", 0.14, 0.14, 0.025, (-3.00, -1.15, 1.92), col_bath, m_brass, segs=20)
    u.add_box("PrimBath_NicheLED", (0.03, 0.72, 0.02), (-2.68, -1.18, 1.36), col_bath, m_glow, bevel=0.0)

    # === 8. POWDER ROOM & LAUNDRY ALCOVE (front center — iconic detail from 00:06/00:08!) ===
    # Powder room vanity & toilet
    u.add_box("Powder_Vanity", (0.78, 0.42, 0.48), (-1.75, -1.92, 0.52), col_bath, m_oak_mill, bevel=0.01)
    u.add_box("Powder_Counter", (0.82, 0.46, 0.04), (-1.75, -1.92, 0.78), col_bath, m_marble, bevel=0.006)
    u.add_rounded_rect_prism("Powder_Toilet", 0.38, 0.56, 0.42, 0.14, (-1.95, -3.10, 0.23), col_bath, m_ceramic, corner_segs=5, bevel=0.03)
    u.add_box("Powder_Tank", (0.38, 0.18, 0.36), (-1.95, -3.38, 0.58), col_bath, m_ceramic, bevel=0.012)

    # Front-loading Washer & Dryer Pair (Y = -2.18, facing -Y / south or open to hallway)
    for idx, wx in enumerate([0.96, 1.70]):
        u.add_box(f"Laundry_Unit_{idx}", (0.64, 0.66, 0.88), (wx, -2.15, 0.45), col_bath, m_appliance_white, bevel=0.018)
        u.add_cylinder(f"Laundry_DrumRing_{idx}", 0.23, 0.23, 0.035, (wx, -2.49, 0.44), col_bath, m_steel, segs=28, rotation=(math.pi * 0.5, 0, 0))
        u.add_cylinder(f"Laundry_DrumGlass_{idx}", 0.19, 0.19, 0.045, (wx, -2.50, 0.44), col_bath, m_tv_screen, segs=28, rotation=(math.pi * 0.5, 0, 0))
        u.add_box(f"Laundry_Ctrl_{idx}", (0.58, 0.025, 0.12), (wx, -2.48, 0.80), col_bath, m_steel, bevel=0.005)
    u.add_box("Laundry_Counter", (1.62, 0.72, 0.045), (1.33, -2.15, 0.915), col_bath, m_oak_mill, bevel=0.008)

    # === 9. SECONDARY BEDROOM & SUITE (Right wing, X in [5.0, 6.95]) ===
    u.add_box("SecBed_Rug", (1.85, 2.25, 0.02), (5.92, 1.25, 0.025), col_furn, m_duvet, bevel=0.005, uv_scale=1.2)
    u.add_bed("SecBed", (6.02, 1.25, 0.02), math.pi * 0.5, 1.56, 1.98, col_furn, m_boucle, m_linen, m_duvet, m_throw, m_oak_mill, m_brass, m_glow)
    # Secondary walk-in closet shelves
    u.add_box("SecCloset_Cab", (1.78, 0.54, 1.72), (3.72, -3.28, 0.86), col_furn, m_oak_mill, bevel=0.01)
    u.add_box("SecCloset_LED", (1.66, 0.02, 0.018), (3.72, -2.99, 1.48), col_furn, m_glow, bevel=0.0)
    # Secondary Bath
    u.add_box("SecBath_Vanity", (0.52, 1.25, 0.48), (5.16, -2.28, 0.52), col_bath, m_oak_mill, bevel=0.01)
    u.add_box("SecBath_Counter", (0.56, 1.29, 0.045), (5.16, -2.28, 0.78), col_bath, m_marble, bevel=0.006)
    u.add_box("SecBath_Shower", (1.02, 0.03, 1.78), (6.42, -1.78, 0.90), col_bath, m_shower_glass, bevel=0.002)
    u.add_rounded_rect_prism("SecBath_Toilet", 0.36, 0.54, 0.42, 0.14, (6.30, -3.12, 0.23), col_bath, m_ceramic, corner_segs=5, bevel=0.03)

    # === 10. STUDIO LIGHTING & PREVIEW CAMERA (not exported to GLB) ===
    world = scene.world
    if not world:
        world = bpy.data.worlds.new("StudioWorld")
        scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.018, 0.022, 0.036, 1.0)
        bg.inputs[1].default_value = 0.65

    def add_area_light(name, loc, target_loc, power, size, color):
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = power
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        direction = (target_loc[0] - loc[0], target_loc[1] - loc[1], target_loc[2] - loc[2])
        from mathutils import Vector
        lo.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
        u.link_obj(lo, col_light)

    add_area_light("Key_Warm", (6.0, -9.0, 12.0), (0.0, 0.0, 0.5), 3200.0, 9.0, (1.0, 0.94, 0.86))
    add_area_light("Fill_Cool", (-10.0, 8.0, 9.0), (0.0, 0.0, 0.5), 1100.0, 8.0, (0.68, 0.82, 1.0))
    # Also flip washer/dryer drums slightly clearer toward camera -Y, and brighten interior preview light
    add_area_light("Interior_Living", (-0.5, 1.0, 4.2), (-0.5, 1.0, 0.2), 380.0, 3.2, (1.0, 0.85, 0.62))
    add_area_light("Interior_Kitchen", (3.2, 0.8, 4.0), (3.2, 0.8, 0.4), 320.0, 2.8, (1.0, 0.87, 0.66))
    add_area_light("Interior_Bath", (-4.0, -2.2, 3.6), (-4.0, -2.2, 0.2), 260.0, 2.6, (1.0, 0.86, 0.68))

    cd = bpy.data.cameras.new("PreviewCam")
    cd.lens = 42.0
    co = bpy.data.objects.new("PreviewCam", cd)
    co.location = (2.6, -15.6, 13.0)
    from mathutils import Vector
    co.rotation_euler = (Vector((0.0, -0.2, 0.35)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    u.link_obj(co, col_light)
    scene.camera = co

    # Save .blend file
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    # Render quick EEVEE preview
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.filepath = PREVIEW_PNG
    bpy.ops.render.render(write_still=True)

    # Export meshes only (skip lights/camera) as optimized GLB with embedded textures!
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

    mesh_count = sum(1 for o in bpy.data.objects if o.type == 'MESH')
    return {
        "status": "ok",
        "blend": OUT_BLEND,
        "glb": OUT_GLB,
        "glb_bytes": os.path.getsize(OUT_GLB),
        "preview": PREVIEW_PNG,
        "mesh_count": mesh_count,
    }


result = build_residence_a()
