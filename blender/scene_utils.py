"""Shared Blender 5.3 architectural modeling & PBR material helpers."""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

TEX_DIR = r"c:\Users\KIIT0001\Downloads\buildings\blender\textures"


def clear_scene():
    """Safely clear all objects/collections/orphans WITHOUT calling read_factory_settings()."""
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img, do_unlink=True)
    for light in list(bpy.data.lights):
        bpy.data.lights.remove(light, do_unlink=True)
    for cam in list(bpy.data.cameras):
        bpy.data.cameras.remove(cam, do_unlink=True)


def get_or_create_collection(name: str, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def _load_image(filename: str, colorspace: str = 'sRGB'):
    path = os.path.join(TEX_DIR, filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_pbr_tex_mat(
    name: str,
    color_file: str,
    rough_file: str | None = None,
    bump_file: str | None = None,
    bump_strength: float = 0.14,
    metallic: float = 0.0,
    roughness_fallback: float = 0.45,
    tint: tuple[float, float, float] | None = None,
):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (600, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (250, 0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness_fallback
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tex_col = nt.nodes.new('ShaderNodeTexImage')
    tex_col.location = (-350, 220)
    tex_col.image = _load_image(color_file, 'sRGB')
    if tint is not None:
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.inputs[7].default_value = (*tint, 1.0)
        mix.location = (-50, 220)
        nt.links.new(tex_col.outputs['Color'], mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    else:
        nt.links.new(tex_col.outputs['Color'], bsdf.inputs['Base Color'])

    if rough_file:
        tex_r = nt.nodes.new('ShaderNodeTexImage')
        tex_r.location = (-350, -40)
        tex_r.image = _load_image(rough_file, 'Non-Color')
        nt.links.new(tex_r.outputs['Color'], bsdf.inputs['Roughness'])

    if bump_file:
        tex_b = nt.nodes.new('ShaderNodeTexImage')
        tex_b.location = (-350, -300)
        tex_b.image = _load_image(bump_file, 'Non-Color')
        bump = nt.nodes.new('ShaderNodeBump')
        bump.location = (-40, -300)
        bump.inputs['Strength'].default_value = bump_strength
        bump.inputs['Distance'].default_value = 0.012
        nt.links.new(tex_b.outputs['Color'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


def make_solid_mat(
    name: str,
    color: tuple[float, float, float],
    roughness: float = 0.5,
    metallic: float = 0.0,
    alpha: float = 1.0,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
    transmission: float = 0.0,
):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    if 'Transmission Weight' in bsdf.inputs and transmission > 0.0:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    if alpha < 1.0:
        mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'OPAQUE'
        if hasattr(mat, 'surface_render_method'):
            mat.surface_render_method = 'BLENDED'
    return mat


def apply_box_uv(bm: bmesh.types.BMesh, scale_u: float = 0.45, scale_v: float = 0.45, mat: Matrix | None = None):
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co if mat is None else (mat @ loop.vert.co)
            if az >= ax and az >= ay:
                u, v = co.x * scale_u, co.y * scale_v
            elif ax >= ay:
                u, v = co.y * scale_u, co.z * scale_v
            else:
                u, v = co.x * scale_u, co.z * scale_v
            loop[uv_layer].uv = (u, v)


def finish_mesh(bm: bmesh.types.BMesh, name: str, col, mat, smooth: bool = False, uv_scale: float = 0.45, location=(0, 0, 0), rotation=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm, uv_scale, uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    if mat:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    link_obj(obj, col)
    return obj


def add_box(
    name: str,
    size: tuple[float, float, float],
    center: tuple[float, float, float],
    col,
    mat,
    bevel: float = 0.012,
    segments: int = 2,
    uv_scale: float = 0.45,
    smooth: bool = False,
    rot_z: float = 0.0,
):
    bm = bmesh.new()
    sx, sy, sz = size
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0.0:
        min_dim = min(sx, sy, sz)
        b_amt = min(bevel, min_dim * 0.24)
        if b_amt > 0.001:
            bmesh.ops.bevel(
                bm,
                geom=list(bm.edges),
                offset=b_amt,
                segments=segments,
                profile=0.5,
                affect='EDGES',
                clamp_overlap=True,
            )
    return finish_mesh(bm, name, col, mat, smooth=smooth, uv_scale=uv_scale, location=center, rotation=(0, 0, rot_z))


def add_cylinder(
    name: str,
    radius_top: float,
    radius_bot: float,
    height: float,
    center: tuple[float, float, float],
    col,
    mat,
    segs: int = 28,
    bevel: float = 0.0,
    uv_scale: float = 0.6,
    rotation=(0, 0, 0),
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius_bot,
        radius2=radius_top,
        depth=height,
    )
    if bevel > 0.0:
        top_bot_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 0.001]
        bmesh.ops.bevel(
            bm,
            geom=top_bot_edges,
            offset=bevel,
            segments=2,
            affect='EDGES',
            clamp_overlap=True,
        )
    return finish_mesh(bm, name, col, mat, smooth=True, uv_scale=uv_scale, location=center, rotation=rotation)


def add_sphere(name: str, radius: float, scale_xyz, center, col, mat, u_segs=20, v_segs=14):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale_xyz), verts=bm.verts)
    return finish_mesh(bm, name, col, mat, smooth=True, uv_scale=0.8, location=center)


def add_rounded_rect_prism(
    name: str,
    width: float,
    depth: float,
    height: float,
    corner_r: float,
    center: tuple[float, float, float],
    col,
    mat,
    corner_segs: int = 8,
    bevel: float = 0.015,
    rot_z: float = 0.0,
    uv_scale: float = 0.5,
):
    """Create a smooth rounded-corner horizontal prism (e.g. oval soaking tub, plump sofa cushion)."""
    bm = bmesh.new()
    hx = max(0.01, width * 0.5 - corner_r)
    hy = max(0.01, depth * 0.5 - corner_r)
    pts = []
    corners = [(hx, hy, 0), (-hx, hy, math.pi * 0.5), (-hx, -hy, math.pi), (hx, -hy, math.pi * 1.5)]
    for cx, cy, a0 in corners:
        for i in range(corner_segs + 1):
            a = a0 + (i / corner_segs) * (math.pi * 0.5)
            pts.append((cx + math.cos(a) * corner_r, cy + math.sin(a) * corner_r))
    bot_verts = [bm.verts.new((px, py, -height * 0.5)) for px, py in pts]
    top_verts = [bm.verts.new((px, py, height * 0.5)) for px, py in pts]
    n = len(pts)
    bm.faces.new(list(reversed(bot_verts)))
    bm.faces.new(top_verts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([bot_verts[i], bot_verts[j], top_verts[j], top_verts[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0.0:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 0.001]
        bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return finish_mesh(bm, name, col, mat, smooth=True, uv_scale=uv_scale, location=center, rotation=(0, 0, rot_z))


def add_curved_boucle_sofa(name_prefix: str, center: tuple[float, float, float], rot_z: float, col, mat_fabric, mat_accent, mat_base):
    """Build a sculptural curved kidney-shaped cream bouclé sofa matching the reference video."""
    cx, cy, cz = center
    rot_m = Matrix.Rotation(rot_z, 4, 'Z')
    parent_empty = bpy.data.objects.new(f"{name_prefix}_Root", None)
    parent_empty.location = (cx, cy, cz)
    parent_empty.rotation_euler = (0, 0, rot_z)
    link_obj(parent_empty, col)

    def _sweep_arc(part_name, arc_r, a_start, a_end, segs_u, profile_pts, z_offset=0.0, mat=mat_fabric):
        bm = bmesh.new()
        rings = []
        for i in range(segs_u + 1):
            t = i / segs_u
            ang = a_start + (a_end - a_start) * t
            # Taper ends softly for plump organic kidney form
            end_taper = math.sin(max(0.03, min(0.97, t)) * math.pi)
            end_scale = 0.72 + 0.28 * (end_taper ** 0.35)
            dir_r = Vector((math.cos(ang), math.sin(ang), 0.0))
            base = dir_r * arc_r + Vector((0, 0, z_offset))
            ring = []
            for pr, pz in profile_pts:
                pos = base + dir_r * (pr * end_scale) + Vector((0, 0, pz * (0.9 + 0.1 * end_scale)))
                ring.append(bm.verts.new(pos))
            rings.append(ring)
        np_ = len(profile_pts)
        for i in range(segs_u):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(np_):
                jn = (j + 1) % np_
                bm.faces.new([r0[j], r1[j], r1[jn], r0[jn]])
        # Cap ends smoothly
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        obj = finish_mesh(bm, part_name, col, mat, smooth=True, uv_scale=1.2)
        obj.parent = parent_empty
        return obj

    # Recessed dark wood plinth base
    base_prof = []
    for k in range(12):
        a = k / 12 * math.tau
        base_prof.append((math.cos(a) * 0.42, 0.06 + math.sin(a) * 0.055))
    _sweep_arc(f"{name_prefix}_Plinth", 2.05, -0.58, 0.58, 28, base_prof, 0.0, mat_base)

    # Lush rounded curved seat cushion (thick organic profile)
    seat_prof = []
    for k in range(16):
        a = k / 16 * math.tau
        x = math.cos(a) * 0.50
        y = math.sin(a) * 0.19
        if y < -0.10:
            y = -0.10 + (y + 0.10) * 0.4
        seat_prof.append((x, 0.28 + y))
    _sweep_arc(f"{name_prefix}_Seat", 2.05, -0.60, 0.60, 34, seat_prof, 0.0, mat_fabric)

    # Continuous sculptural wrap-around curved backrest & arms
    back_prof = []
    for k in range(16):
        a = k / 16 * math.tau
        x = math.cos(a) * 0.20 + 0.34
        y = math.sin(a) * 0.29 + 0.52
        back_prof.append((x, y))
    _sweep_arc(f"{name_prefix}_Back", 2.06, -0.62, 0.62, 34, back_prof, 0.0, mat_fabric)

    # 3 plump throw pillows tucked along the curve
    for idx, (ang, pcol) in enumerate([(-0.36, mat_accent), (0.04, mat_fabric), (0.38, mat_accent)]):
        px = math.cos(ang) * 2.15
        py = math.sin(ang) * 2.15
        p = add_rounded_rect_prism(
            f"{name_prefix}_Pillow_{idx}",
            0.34,
            0.16,
            0.34,
            0.06,
            (px, py, 0.59),
            col,
            pcol,
            corner_segs=5,
            bevel=0.05,
            rot_z=ang + math.pi * 0.5,
            uv_scale=2.0,
        )
        p.rotation_euler.x = 0.22
        p.parent = parent_empty
    return parent_empty


def add_dining_chair(name_prefix: str, pos: tuple[float, float, float], rot_z: float, col, mat_wood, mat_fabric):
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.rotation_euler = (0, 0, rot_z)
    link_obj(root, col)

    # 4 tapered oak legs
    for i, (lx, ly) in enumerate([(-0.19, -0.18), (0.19, -0.18), (-0.19, 0.18), (0.19, 0.18)]):
        leg = add_cylinder(f"{name_prefix}_Leg{i}", 0.024, 0.016, 0.44, (lx, ly, 0.22), col, mat_wood, segs=12)
        leg.parent = root
    # Plush rounded seat
    seat = add_rounded_rect_prism(f"{name_prefix}_Seat", 0.46, 0.44, 0.08, 0.11, (0, 0, 0.45), col, mat_fabric, corner_segs=6, bevel=0.025)
    seat.parent = root
    # Curved wrap backrest
    bm = bmesh.new()
    segs = 14
    rings = []
    for i in range(segs + 1):
        ang = -1.25 + (i / segs) * 2.5
        dir_r = Vector((math.sin(ang), -math.cos(ang), 0))
        base = dir_r * 0.215
        ring = []
        for k in range(10):
            ka = k / 10 * math.tau
            ring.append(bm.verts.new(base + dir_r * (math.cos(ka) * 0.038) + Vector((0, 0, 0.67 + math.sin(ka) * 0.14))))
        rings.append(ring)
    for i in range(segs):
        for j in range(10):
            jn = (j + 1) % 10
            bm.faces.new([rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]])
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    back = finish_mesh(bm, f"{name_prefix}_Back", col, mat_fabric, smooth=True, uv_scale=1.6)
    back.parent = root
    return root


def add_barstool(name_prefix: str, pos: tuple[float, float, float], rot_z: float, col, mat_wood, mat_fabric, mat_metal):
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.rotation_euler = (0, 0, rot_z)
    link_obj(root, col)
    for i, (lx, ly) in enumerate([(-0.15, -0.15), (0.15, -0.15), (-0.15, 0.15), (0.15, 0.15)]):
        leg = add_cylinder(f"{name_prefix}_Leg{i}", 0.019, 0.014, 0.64, (lx, ly, 0.32), col, mat_wood, segs=10)
        leg.parent = root
    # Brass footrest ring
    bm = bmesh.new()
    segs = 20
    rings = []
    for i in range(segs):
        a = i / segs * math.tau
        d = Vector((math.cos(a), math.sin(a), 0))
        ring = []
        for k in range(6):
            ka = k / 6 * math.tau
            ring.append(bm.verts.new(d * (0.165 + math.cos(ka) * 0.008) + Vector((0, 0, 0.22 + math.sin(ka) * 0.008))))
        rings.append(ring)
    for i in range(segs):
        inext = (i + 1) % segs
        for j in range(6):
            jn = (j + 1) % 6
            bm.faces.new([rings[i][j], rings[inext][j], rings[inext][jn], rings[i][jn]])
    ring_obj = finish_mesh(bm, f"{name_prefix}_Ring", col, mat_metal, smooth=True)
    ring_obj.parent = root
    seat = add_rounded_rect_prism(f"{name_prefix}_Seat", 0.38, 0.38, 0.075, 0.14, (0, 0, 0.66), col, mat_fabric, corner_segs=6, bevel=0.025)
    seat.parent = root
    back = add_rounded_rect_prism(f"{name_prefix}_Back", 0.36, 0.07, 0.20, 0.03, (0, -0.17, 0.78), col, mat_wood, corner_segs=4, bevel=0.016)
    back.parent = root
    return root


def add_table_lamp(name_prefix: str, pos: tuple[float, float, float], col, mat_brass, mat_glow, scale=1.0):
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.scale = (scale, scale, scale)
    link_obj(root, col)
    add_cylinder(f"{name_prefix}_Base", 0.085, 0.095, 0.03, (0, 0, 0.015), col, mat_brass, segs=18).parent = root
    add_cylinder(f"{name_prefix}_Stem", 0.016, 0.020, 0.24, (0, 0, 0.14), col, mat_brass, segs=12).parent = root
    # Mushroom dome shade (gold exterior + glowing inner core)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=0.14)
    for v in list(bm.verts):
        if v.co.z < -0.02:
            bm.verts.remove(v)
    bmesh.ops.scale(bm, vec=Vector((1.0, 1.0, 0.72)), verts=bm.verts)
    finish_mesh(bm, f"{name_prefix}_Shade", col, mat_brass, smooth=True, location=(0, 0, 0.27)).parent = root
    add_sphere(f"{name_prefix}_Bulb", 0.095, (1.0, 1.0, 0.65), (0, 0, 0.245), col, mat_glow, u_segs=14, v_segs=10).parent = root
    return root


def add_olive_tree(name_prefix: str, pos: tuple[float, float, float], col, mat_pot, mat_soil, mat_bark, mat_leaf, scale=1.0, seed=1):
    """Sculpted architectural olive tree in stone planter with organic multi-branch canopy."""
    import random
    rng = random.Random(seed)
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.scale = (scale, scale, scale)
    link_obj(root, col)

    add_cylinder(f"{name_prefix}_Pot", 0.31, 0.24, 0.48, (0, 0, 0.24), col, mat_pot, segs=22, bevel=0.02).parent = root
    add_cylinder(f"{name_prefix}_Soil", 0.285, 0.285, 0.04, (0, 0, 0.45), col, mat_soil, segs=20).parent = root
    add_cylinder(f"{name_prefix}_Trunk", 0.032, 0.056, 0.78, (0, 0, 0.80), col, mat_bark, segs=10, rotation=(0.06, -0.04, 0)).parent = root
    for b_idx, (ang, tilt) in enumerate([(0.3, 0.45), (2.2, 0.52), (4.4, 0.38)]):
        bx = math.cos(ang) * 0.14
        by = math.sin(ang) * 0.14
        add_cylinder(
            f"{name_prefix}_Branch{b_idx}",
            0.014,
            0.028,
            0.46,
            (bx, by, 1.18),
            col,
            mat_bark,
            segs=8,
            rotation=(tilt * math.sin(ang), -tilt * math.cos(ang), 0),
        ).parent = root

    # Airy layered foliage clusters
    bm = bmesh.new()
    clusters = [
        (0.0, 0.0, 1.48, 0.26),
        (0.24, 0.09, 1.38, 0.22),
        (-0.22, 0.15, 1.36, 0.21),
        (0.08, -0.24, 1.34, 0.20),
        (-0.18, -0.18, 1.28, 0.18),
        (0.16, 0.22, 1.50, 0.17),
        (-0.08, -0.05, 1.62, 0.19),
    ]
    for cx, cy, cz, r in clusters:
        mat_loc = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((1.15, 1.05, 0.68, 1.0))
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=mat_loc)
        for v in res['verts']:
            v.co += Vector((rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), rng.uniform(-0.025, 0.025)))
    finish_mesh(bm, f"{name_prefix}_Canopy", col, mat_leaf, smooth=True, uv_scale=1.5).parent = root
    return root


def add_freestanding_tub(name_prefix: str, pos: tuple[float, float, float], rot_z: float, col, mat_ceramic, mat_brass):
    """Smooth sculpted oval soaking tub with hollow basin and floor brass filler."""
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = pos
    root.rotation_euler = (0, 0, rot_z)
    link_obj(root, col)

    bm = bmesh.new()
    segs = 36
    # Outer/inner cross-section profile from bottom center outward up rim and back inside basin
    rx, ry = 0.80, 0.42
    profile = [
        (0.0, 0.0),
        (0.76, 0.0),
        (0.86, 0.08),
        (0.95, 0.30),
        (1.00, 0.56),
        (0.98, 0.60),
        (0.90, 0.60),
        (0.86, 0.55),
        (0.78, 0.24),
        (0.68, 0.11),
        (0.0, 0.10),
    ]
    rings = []
    for k, (scale, z) in enumerate(profile):
        ring = []
        s = max(0.002, scale)
        for i in range(segs):
            a = i / segs * math.tau
            ring.append(bm.verts.new((math.cos(a) * rx * s, math.sin(a) * ry * s, z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            inext = (i + 1) % segs
            bm.faces.new([r0[i], r0[inext], r1[inext], r1[i]])
    finish_mesh(bm, f"{name_prefix}_Shell", col, mat_ceramic, smooth=True, uv_scale=1.0).parent = root

    # Floor-mounted brass tub filler
    add_cylinder(f"{name_prefix}_FillerPost", 0.022, 0.032, 0.78, (0.0, 0.52, 0.39), col, mat_brass, segs=12).parent = root
    add_box(f"{name_prefix}_FillerSpout", (0.03, 0.24, 0.025), (0.0, 0.40, 0.76), col, mat_brass, bevel=0.008).parent = root
    return root


def add_bed(name_prefix: str, center: tuple[float, float, float], rot_z: float, width: float, length: float, col, mat_frame, mat_linen, mat_duvet, mat_throw, mat_wood, mat_brass, mat_glow):
    """Layered luxury king/queen bed with headboard, duvet, throw, 4 pillows, floating nightstands & lamps."""
    root = bpy.data.objects.new(f"{name_prefix}_Root", None)
    root.location = center
    root.rotation_euler = (0, 0, rot_z)
    link_obj(root, col)

    # Upholstered headboard wall panel extending wide behind nightstands
    add_rounded_rect_prism(f"{name_prefix}_Headboard", width + 1.45, 0.14, 1.05, 0.04, (0, -length * 0.5 - 0.05, 0.54), col, mat_frame, corner_segs=4, bevel=0.025).parent = root
    # Bed frame platform
    add_rounded_rect_prism(f"{name_prefix}_Platform", width + 0.18, length + 0.14, 0.26, 0.06, (0, 0, 0.13), col, mat_frame, corner_segs=4, bevel=0.02).parent = root
    # Thick crisp mattress
    add_rounded_rect_prism(f"{name_prefix}_Mattress", width, length, 0.28, 0.08, (0, 0.02, 0.39), col, mat_linen, corner_segs=6, bevel=0.05).parent = root
    # Plump folded duvet covering lower 72%
    add_rounded_rect_prism(f"{name_prefix}_Duvet", width + 0.06, length * 0.72, 0.11, 0.07, (0, length * 0.14, 0.55), col, mat_duvet, corner_segs=6, bevel=0.045).parent = root
    # Draped throw blanket across foot
    add_rounded_rect_prism(f"{name_prefix}_Throw", width + 0.10, length * 0.24, 0.07, 0.03, (0, length * 0.36, 0.61), col, mat_throw, corner_segs=4, bevel=0.025).parent = root

    # 4 sculpted pillows (2 back, 2 front)
    for side in (-1, 1):
        p_back = add_rounded_rect_prism(
            f"{name_prefix}_PillowB_{side}",
            width * 0.42,
            0.22,
            0.34,
            0.06,
            (side * width * 0.24, -length * 0.36, 0.66),
            col,
            mat_linen,
            corner_segs=5,
            bevel=0.05,
        )
        p_back.rotation_euler.x = -0.32
        p_back.parent = root
        p_front = add_rounded_rect_prism(
            f"{name_prefix}_PillowF_{side}",
            width * 0.34,
            0.18,
            0.26,
            0.05,
            (side * width * 0.22, -length * 0.24, 0.61),
            col,
            mat_duvet,
            corner_segs=5,
            bevel=0.045,
        )
        p_front.rotation_euler.x = -0.22
        p_front.parent = root

    # Floating nightstands & brass mushroom lamps
    for side in (-1, 1):
        nx = side * (width * 0.5 + 0.42)
        ny = -length * 0.5 + 0.22
        add_box(f"{name_prefix}_NS_{side}", (0.52, 0.42, 0.22), (nx, ny, 0.34), col, mat_wood, bevel=0.014).parent = root
        add_table_lamp(f"{name_prefix}_Lamp_{side}", (nx, ny, 0.45), col, mat_brass, mat_glow, scale=0.95).parent = root

    return root
