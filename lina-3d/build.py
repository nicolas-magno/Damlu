"""Generate the stylized 3D Lina asset (.blend) and optimized web GLBs with Blender 4.5.

Art direction: Stylized 3D Pixar/Clay aesthetic faithful to the official Hacklab Glina 2D kit:
- Warm peachy skin with soft airbrushed cheek blush baked into a smooth UV texture (zero hard edges).
- Upturned friendly smile (curved corners, tucked upper teeth, coral tongue, expressive jaw/visemes).
- Full chestnut cranium cap seamlessly blended into asymmetric swept bangs, temple sideburns,
  two iconic arched top flyaway strands, and lush S-curve high ponytail with burnt-orange tie.
- Signature round burnt-orange glasses resting cleanly on nose bridge and ears.
- Continuous smooth-skinned arms emerging from short cream sleeves (zero segmented gaps).
- Vibrant petrol-blue wide-leg denim overalls with bib pocket, silver buttons, rounded knee patches,
  and rolled light-ice-blue cuffs over burnt-orange/cream sneakers.
- Crossbody craft bag with scalloped orange/teal awning flap, dark-teal star patch, and
  four colorful modeling-clay sticks.
"""

from pathlib import Path
import bmesh
import math
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[1]
ASSETS_DIR = ROOT / "dist/assets"
BLEND_PATH = ROOT / "lina-3d/Lina.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.fps = 30


# ---------------------------------------------------------------------------
# 1. PBR Stylized Clay / Fabric Materials & Soft Airbrushed Textures
# ---------------------------------------------------------------------------
def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(hex_str):
    h = hex_str.lstrip("#")
    return tuple(srgb_to_linear(int(h[i : i + 2], 16) / 255.0) for i in (0, 2, 4))


def hex_srgb(hex_str):
    h = hex_str.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def make_material(name, hex_color, roughness=0.62, metallic=0.0, sheen=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = hex_rgb(hex_color)
    mat.diffuse_color = (*rgb, 1.0)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Sheen Weight" in bsdf.inputs and sheen > 0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Roughness"].default_value = 0.58
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.30
    return mat


MAT = {
    "skin": make_material("Skin_Peach", "#F4C2A0", roughness=0.58, sheen=0.14),
    "face_skin": make_material("Face_Peach_Blush", "#F4C2A0", roughness=0.56, sheen=0.16),
    "lip": make_material("Smile_Lip_Warm", "#C46B58", roughness=0.52),
    "hair": make_material("Hair_Chestnut", "#5B3222", roughness=0.58, sheen=0.12),
    "orange": make_material("Glasses_Sneaker_Orange", "#EA6D30", roughness=0.34, metallic=0.05, coat=0.18),
    "denim": make_material("Overalls_Petrol", "#3D839B", roughness=0.72, sheen=0.28),
    "denim_dark": make_material("Overalls_Patch_Dark", "#214E60", roughness=0.75, sheen=0.22),
    "cuff": make_material("Overalls_Cuff_Light", "#C0D7E0", roughness=0.70, sheen=0.25),
    "shirt": make_material("Blouse_Cream", "#FAF0EA", roughness=0.68, sheen=0.22),
    "sole": make_material("Sneaker_Toe_Cream", "#F2E7DA", roughness=0.58),
    "tread": make_material("Sneaker_Tread_Brown", "#5A3324", roughness=0.74),
    "silver": make_material("Button_Silver", "#D6D3CB", roughness=0.28, metallic=0.72),
    "strap": make_material("Bag_Strap_Leather", "#884825", roughness=0.55),
    "bag": make_material("Bag_Body_Beige", "#E5DACD", roughness=0.64, sheen=0.16),
    "bag_flap": make_material("Bag_Flap_Terracotta", "#E06633", roughness=0.52, sheen=0.15),
    "clay_red": make_material("Clay_Brick", "#8E3323", roughness=0.50),
    "clay_ochre": make_material("Clay_Ochre", "#DF812C", roughness=0.50),
    "clay_sand": make_material("Clay_Sand", "#D6BA9F", roughness=0.50),
    "clay_coral": make_material("Clay_Coral", "#F27944", roughness=0.50),
    "sclera": make_material("Eye_Sclera", "#FFFDF9", roughness=0.22, coat=0.35),
    "iris": make_material("Eye_Iris", "#522B1B", roughness=0.22, coat=0.45),
    "ink": make_material("Eye_Lash_Ink", "#24120D", roughness=0.38),
    "mouth_in": make_material("Mouth_Interior", "#7A2A25", roughness=0.68),
    "tongue": make_material("Mouth_Tongue", "#E87463", roughness=0.52),
}

# 1a. Soft Airbrushed Face Blush Texture (128x128 smooth peach skin + rosy cheeks & subtle nose warmth)
face_img = bpy.data.images.new("Face_Blush_Map", 128, 128, alpha=False)
skin_sr, skin_sg, skin_sb = hex_srgb("#F4C2A0")
blush_sr, blush_sg, blush_sb = hex_srgb("#E6836B")
face_pixels = []
for py in range(128):
    v = py / 127.0  # 0 bottom chin .. 1 top forehead
    for px in range(128):
        u = px / 127.0  # 0 left .. 0.5 center front .. 1 right
        # Two soft Gaussian cheek spots at u = 0.28 & u = 0.72, v = 0.39 + subtle nose tip warmth at (0.5, 0.44)
        d_left = ((u - 0.27) / 0.105) ** 2 + ((v - 0.39) / 0.075) ** 2
        d_right = ((u - 0.73) / 0.105) ** 2 + ((v - 0.39) / 0.075) ** 2
        d_nose = ((u - 0.50) / 0.055) ** 2 + ((v - 0.45) / 0.045) ** 2
        w = min(0.58, 0.52 * math.exp(-d_left) + 0.52 * math.exp(-d_right) + 0.20 * math.exp(-d_nose))
        r = skin_sr * (1.0 - w) + blush_sr * w
        g = skin_sg * (1.0 - w) + blush_sg * w
        b = skin_sb * (1.0 - w) + blush_sb * w
        face_pixels.extend((r, g, b, 1.0))
face_img.pixels.foreach_set(face_pixels)
face_img.pack()
face_nodes = MAT["face_skin"].node_tree.nodes
face_tex = face_nodes.new("ShaderNodeTexImage")
face_tex.image = face_img
MAT["face_skin"].node_tree.links.new(face_tex.outputs["Color"], face_nodes["Principled BSDF"].inputs["Base Color"])

# 1b. Subtle 64x64 Petrol-Blue Denim Twill Texture
weave = bpy.data.images.new("Denim_Twill", 64, 64, alpha=False)
den_r, den_g, den_b = hex_srgb("#3D839B")
den_pixels = []
for py in range(64):
    for px in range(64):
        diag = 0.016 if ((px + py * 2) % 6) < 2 else -0.010
        slub = 0.008 * math.sin(px * 0.4) * math.cos(py * 0.35)
        den_pixels.extend((
            max(0.0, min(1.0, den_r + diag + slub)),
            max(0.0, min(1.0, den_g + diag * 1.1 + slub)),
            max(0.0, min(1.0, den_b + diag * 1.2 + slub)),
            1.0,
        ))
weave.pixels.foreach_set(den_pixels)
weave.pack()
denim_nodes = MAT["denim"].node_tree.nodes
tex_node = denim_nodes.new("ShaderNodeTexImage")
tex_node.image = weave
MAT["denim"].node_tree.links.new(tex_node.outputs["Color"], denim_nodes["Principled BSDF"].inputs["Base Color"])


# ---------------------------------------------------------------------------
# 2. Armature (Z up, character faces -Y; -X is viewer's left, +X is viewer's right)
# ---------------------------------------------------------------------------
rig_data = bpy.data.armatures.new("Lina_Armature")
rig = bpy.data.objects.new("Lina", rig_data)
scene.collection.objects.link(rig)
rig.show_in_front = True
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def add_bone(name, head, tail, parent=None, connect=False):
    b = rig_data.edit_bones.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = rig_data.edit_bones[parent]
        b.use_connect = connect
    return b


add_bone("Root", (0, 0, 0.0), (0, 0, 0.25))
add_bone("Body", (0, 0, 0.68), (0, 0, 0.90), "Root")
add_bone("Chest", (0, 0, 0.90), (0, 0, 1.13), "Body", connect=True)
add_bone("Head", (0, 0, 1.15), (0, 0, 1.56), "Chest")
add_bone("Ponytail", (-0.19, 0.08, 1.58), (-0.38, 0.12, 1.66), "Head")
add_bone("PonytailTip", (-0.38, 0.12, 1.66), (-0.48, 0.09, 1.36), "Ponytail", connect=True)
add_bone("Jaw", (0, -0.18, 1.30), (0, -0.26, 1.26), "Head")
add_bone("Bag", (-0.23, -0.06, 0.72), (-0.24, -0.06, 0.50), "Body")

for side, s in (("L", 1.0), ("R", -1.0)):
    # Relaxed 32-deg A-pose for clean shoulder deformation
    add_bone(f"Arm.{side}", (0.172 * s, 0.0, 1.068), (0.282 * s, 0.004, 0.892), "Chest")
    add_bone(f"Forearm.{side}", (0.282 * s, 0.004, 0.892), (0.368 * s, -0.028, 0.730), f"Arm.{side}", connect=True)
    add_bone(f"Hand.{side}", (0.368 * s, -0.028, 0.730), (0.412 * s, -0.052, 0.650), f"Forearm.{side}", connect=True)
    add_bone(f"Leg.{side}", (0.112 * s, 0.0, 0.67), (0.122 * s, -0.008, 0.39), "Body")
    add_bone(f"Shin.{side}", (0.122 * s, -0.008, 0.39), (0.130 * s, -0.010, 0.12), f"Leg.{side}", connect=True)
    add_bone(f"Foot.{side}", (0.130 * s, -0.010, 0.12), (0.133 * s, -0.16, 0.06), f"Shin.{side}", connect=True)
    add_bone(f"Eye.{side}", (0.098 * s, -0.228, 1.406), (0.098 * s, -0.275, 1.406), "Head")
    add_bone(f"Lid.{side}", (0.098 * s, -0.232, 1.412), (0.098 * s, -0.280, 1.412), "Head")
    add_bone(f"Brow.{side}", (0.102 * s, -0.238, 1.494), (0.102 * s, -0.268, 1.494), "Head")

bpy.ops.object.mode_set(mode="OBJECT")

BONE_SEGMENTS = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in rig_data.bones}


# ---------------------------------------------------------------------------
# 3. Geometry & Smooth Skinning Helpers
# ---------------------------------------------------------------------------
ALL_PIECES = []  # (obj, mat_name, mobile_decimate_ratio)


def point_seg_dist(p, a, b):
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    return (p - (a + ab * t)).length


def register_mesh(obj, mat, bones, falloff=0.09, subsurf=0, mobile_ratio=0.45, custom_uv=None):
    bpy.context.view_layer.objects.active = obj
    if subsurf > 0:
        mod = obj.modifiers.new("SmoothSubdiv", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.modifier_apply(modifier=mod.name)

    mesh = obj.data
    mesh.materials.clear()
    mesh.materials.append(mat)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    if custom_uv is not None:
        uv_layer = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
        mw = obj.matrix_world
        for poly in mesh.polygons:
            for loop_idx in poly.loop_indices:
                v = mw @ mesh.vertices[mesh.loops[loop_idx].vertex_index].co
                uv_layer.data[loop_idx].uv = custom_uv(v)
    elif not mesh.uv_layers:
        uv_layer = mesh.uv_layers.new(name="UVMap")
        mw = obj.matrix_world
        for poly in mesh.polygons:
            for loop_idx in poly.loop_indices:
                v = mw @ mesh.vertices[mesh.loops[loop_idx].vertex_index].co
                uv_layer.data[loop_idx].uv = (v.x * 2.2 + v.y * 1.1, v.z * 2.2)

    if isinstance(bones, str):
        vg = obj.vertex_groups.new(name=bones)
        vg.add(list(range(len(mesh.vertices))), 1.0, "REPLACE")
    else:
        groups = {bname: obj.vertex_groups.new(name=bname) for bname in bones}
        mw = obj.matrix_world
        for idx, vert in enumerate(mesh.vertices):
            wp = mw @ vert.co
            raw = {}
            for bname in bones:
                a, b = BONE_SEGMENTS[bname]
                d = point_seg_dist(wp, a, b)
                raw[bname] = 1.0 / ((d / falloff) ** 3.2 + 1e-4)
            total = sum(raw.values())
            for bname, w in raw.items():
                nw = w / total
                if nw > 0.01:
                    groups[bname].add([idx], nw, "REPLACE")

    obj.parent = rig
    arm_mod = obj.modifiers.new("LinaRig", "ARMATURE")
    arm_mod.object = rig
    ALL_PIECES.append((obj, mat.name, mobile_ratio))
    return obj


def create_lofted_tube(name, rings, segs=20, cap_start=True, cap_end=True, mat=None, bones="Body", falloff=0.08, subsurf=1, mobile_ratio=0.45):
    bm = bmesh.new()
    ring_verts = []
    for item in rings:
        center = Vector(item[0])
        rx, ry = item[1], item[2]
        rot = Euler(item[3]).to_matrix() if len(item) > 3 and item[3] is not None else Matrix.Identity(3)
        verts = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            local = Vector((math.cos(ang) * rx, math.sin(ang) * ry, 0.0))
            verts.append(bm.verts.new(center + (rot @ local)))
        ring_verts.append(verts)

    for r in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[r], ring_verts[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    if cap_start:
        c0 = sum((v.co for v in ring_verts[0]), Vector()) / segs
        cv = bm.verts.new(c0)
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((ring_verts[0][ni], ring_verts[0][i], cv))
    if cap_end:
        ce = sum((v.co for v in ring_verts[-1]), Vector()) / segs
        cv = bm.verts.new(ce)
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((ring_verts[-1][i], ring_verts[-1][ni], cv))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return register_mesh(obj, mat, bones, falloff=falloff, subsurf=subsurf, mobile_ratio=mobile_ratio)


def create_ellipsoid(name, loc, scale, rot=(0, 0, 0), segs=20, rings=12, mat=None, bones="Head", mobile_ratio=0.65, flatten_back=0.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=(0, 0, 0))
    obj = bpy.context.object
    obj.name = name
    for v in obj.data.vertices:
        x, y, z = v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]
        if flatten_back > 0 and y > 0:
            y *= (1.0 - flatten_back)
        v.co = Euler(rot).to_matrix() @ Vector((x, y, z)) + Vector(loc)
    return register_mesh(obj, mat, bones, mobile_ratio=mobile_ratio)


def create_curve_tube(name, points_radii, bevel_depth=0.012, res_u=8, bevel_res=3, cyclic=False, mat=None, bones="Head", falloff=0.09, mobile_ratio=0.65, scale_profile=(1.0, 1.0)):
    curve_data = bpy.data.curves.new(name + "_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = res_u
    curve_data.bevel_depth = bevel_depth
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = not cyclic

    spline = curve_data.splines.new("NURBS")
    spline.points.add(len(points_radii) - 1)
    for i, item in enumerate(points_radii):
        pt = item[0]
        rad = item[1] if len(item) > 1 else 1.0
        tilt = item[2] if len(item) > 2 else 0.0
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
        spline.points[i].radius = rad
        spline.points[i].tilt = tilt
    spline.use_cyclic_u = cyclic
    spline.use_endpoint_u = not cyclic
    spline.order_u = min(4, len(points_radii))

    if scale_profile != (1.0, 1.0):
        # Use custom bevel ellipse object for ribbon-like hair locks
        prof_data = bpy.data.curves.new(name + "_Prof", type="CURVE")
        prof_data.dimensions = "2D"
        ps = prof_data.splines.new("NURBS")
        ps.points.add(7)
        for i in range(8):
            a = i * math.tau / 8
            ps.points[i].co = (math.cos(a) * bevel_depth * scale_profile[0], math.sin(a) * bevel_depth * scale_profile[1], 0, 1)
        ps.use_cyclic_u = True
        prof_obj = bpy.data.objects.new(name + "_ProfObj", prof_data)
        scene.collection.objects.link(prof_obj)
        curve_data.bevel_mode = "OBJECT"
        curve_data.bevel_object = prof_obj
    else:
        prof_obj = None

    curve_obj = bpy.data.objects.new(name + "_Tmp", curve_data)
    scene.collection.objects.link(curve_obj)
    bpy.ops.object.select_all(action="DESELECT")
    curve_obj.select_set(True)
    bpy.context.view_layer.objects.active = curve_obj
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.object
    mesh_obj.name = name
    if prof_obj is not None:
        bpy.data.objects.remove(prof_obj, do_unlink=True)
        bpy.data.curves.remove(prof_data, do_unlink=True)
    return register_mesh(mesh_obj, mat, bones, falloff=falloff, subsurf=0, mobile_ratio=mobile_ratio)


# ---------------------------------------------------------------------------
# 4. Sculpting Lina's Head, Airbrushed Cheeks, Upturned Smile & Glasses
# ---------------------------------------------------------------------------
bpy.ops.mesh.primitive_uv_sphere_add(segments=34, ring_count=22, radius=1.0, location=(0, 0, 0))
head_obj = bpy.context.object
head_obj.name = "Head_Sculpt"
for v in head_obj.data.vertices:
    nx, ny, nz = v.co.x, v.co.y, v.co.z
    rx, ry, rz = 0.256, 0.230, 0.264
    cheek_zone = math.exp(-((nz + 0.22) ** 2) / 0.16) * (1.0 if ny < 0.05 else 0.25)
    rx += 0.025 * cheek_zone
    if nz < -0.42:
        taper = (-0.42 - nz) / 0.58
        rx *= 1.0 - 0.13 * taper
        ry *= 1.0 - 0.09 * taper
    if ny < -0.25:
        ry *= 0.94
    # Carve clean recessed smile pocket so mouth sits INSIDE face plane rather than protruding
    smile_z = -0.37 + 0.14 * ((nx / 0.25) ** 2)  # Upturned smile curve!
    mouth_mask = math.exp(-((nx / 0.23) ** 2 + ((nz - smile_z) / 0.10) ** 2)) * (1.0 if ny < -0.60 else 0.0)
    v.co = Vector((nx * rx, ny * ry + 0.026 * mouth_mask, nz * rz)) + Vector((0.0, -0.015, 1.425))


def head_blush_uv(wp):
    # Map front face (-Y) smoothly to [0..1, 0..1]; back of head (+Y) maps to neutral top corner (0.5, 0.95)
    if wp.y > -0.04:
        return (0.5, 0.95)
    u = 0.5 + (wp.x / 0.56)
    v = (wp.z - 1.15) / 0.54
    return (max(0.02, min(0.98, u)), max(0.02, min(0.98, v)))


register_mesh(head_obj, MAT["face_skin"], ["Head", "Jaw"], falloff=0.052, subsurf=1, mobile_ratio=0.72, custom_uv=head_blush_uv)

# Neck
create_lofted_tube(
    "Neck",
    [
        ((0, -0.005, 1.09), 0.070, 0.064),
        ((0, -0.008, 1.15), 0.060, 0.056),
        ((0, -0.010, 1.22), 0.064, 0.060),
    ],
    segs=16,
    mat=MAT["skin"],
    bones=["Chest", "Head"],
    falloff=0.07,
    subsurf=0,
    mobile_ratio=0.55,
)

# Cute upturned button nose (mapped to warm center of face_skin)
nose_obj = create_ellipsoid(
    "Nose",
    (0.0, -0.241, 1.385),
    (0.029, 0.024, 0.023),
    rot=(-0.18, 0.0, 0.0),
    segs=16,
    rings=10,
    mat=MAT["skin"],
    bones="Head",
    mobile_ratio=0.75,
)

# Upturned Happy Smile (`◡` D-shape recessed neatly inside head pocket!)
# Upper smile arch + cute upturned corner dimples
create_curve_tube(
    "Smile_Upper_Lip",
    [
        ((-0.058, -0.214, 1.345), 0.50),
        ((-0.032, -0.228, 1.333), 0.92),
        ((0.0, -0.232, 1.330), 1.00),
        ((0.032, -0.228, 1.333), 0.92),
        ((0.058, -0.214, 1.345), 0.50),
    ],
    bevel_depth=0.0042,
    res_u=8,
    bevel_res=3,
    mat=MAT["lip"],
    bones="Head",
    mobile_ratio=0.80,
)
create_curve_tube(
    "Smile_Lower_Lip",
    [
        ((-0.055, -0.213, 1.344), 0.45),
        ((-0.028, -0.225, 1.314), 0.88),
        ((0.0, -0.228, 1.309), 0.95),
        ((0.028, -0.225, 1.314), 0.88),
        ((0.055, -0.213, 1.344), 0.45),
    ],
    bevel_depth=0.0040,
    res_u=8,
    bevel_res=3,
    mat=MAT["lip"],
    bones=["Head", "Jaw"],
    falloff=0.045,
    mobile_ratio=0.80,
)
# Recessed D-shaped mouth cavity, clean upper teeth & warm coral tongue
bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=10, radius=1.0, location=(0, 0, 0))
mouth_cav = bpy.context.object
mouth_cav.name = "Mouth_Cavity"
for v in mouth_cav.data.vertices:
    nx, ny, nz = v.co.x, v.co.y, v.co.z
    # Flatten top into D-smile with upturned corners!
    if nz > 0.15:
        nz = 0.15 + (nz - 0.15) * 0.25
    upturn = 0.011 * (nx ** 2)
    px = nx * 0.048
    py = -0.214 + ny * (0.009 if ny < 0 else 0.004) + 0.006 * (nx ** 2)
    pz = 1.323 + nz * 0.016 + upturn
    v.co = Vector((px, py, pz))
register_mesh(mouth_cav, MAT["mouth_in"], ["Head", "Jaw"], falloff=0.045, mobile_ratio=0.75)

create_curve_tube(
    "Mouth_Teeth_Row",
    [
        ((-0.036, -0.219, 1.331), 0.70),
        ((0.0, -0.225, 1.327), 1.00),
        ((0.036, -0.219, 1.331), 0.70),
    ],
    bevel_depth=0.0048,
    res_u=6,
    bevel_res=2,
    mat=MAT["sclera"],
    bones="Head",
    mobile_ratio=0.75,
)
create_ellipsoid(
    "Mouth_Tongue",
    (0.0, -0.218, 1.314),
    (0.030, 0.008, 0.007),
    rot=(0.12, 0.0, 0.0),
    segs=12,
    rings=8,
    mat=MAT["tongue"],
    bones="Jaw",
    mobile_ratio=0.70,
)

# Ears, Layered Eyes, Lashes, Brows & Glasses
for side, s in (("L", 1.0), ("R", -1.0)):
    create_ellipsoid(
        f"Ear.{side}",
        (0.260 * s, -0.012, 1.392),
        (0.037, 0.044, 0.056),
        rot=(0.08, -0.18 * s, -0.15 * s),
        segs=16,
        rings=10,
        mat=MAT["skin"],
        bones="Head",
        mobile_ratio=0.65,
    )

    ex, ey, ez = 0.098 * s, -0.214, 1.408
    create_ellipsoid(
        f"Sclera.{side}",
        (ex, ey, ez),
        (0.055, 0.031, 0.057),
        rot=(0.0, 0.0, 0.14 * s),
        segs=20,
        rings=12,
        mat=MAT["sclera"],
        bones="Head",
        mobile_ratio=0.75,
    )
    create_ellipsoid(
        f"Iris.{side}",
        (ex * 0.97, ey - 0.024, ez + 0.002),
        (0.031, 0.009, 0.034),
        rot=(0.0, 0.0, 0.12 * s),
        segs=16,
        rings=10,
        mat=MAT["iris"],
        bones=f"Eye.{side}",
        mobile_ratio=0.80,
        flatten_back=0.6,
    )
    create_ellipsoid(
        f"Pupil.{side}",
        (ex * 0.97, ey - 0.031, ez + 0.002),
        (0.017, 0.006, 0.019),
        rot=(0.0, 0.0, 0.12 * s),
        segs=12,
        rings=8,
        mat=MAT["ink"],
        bones=f"Eye.{side}",
        mobile_ratio=0.80,
        flatten_back=0.7,
    )
    create_ellipsoid(
        f"Catchlight_Main.{side}",
        (ex * 0.97 - 0.011, ey - 0.035, ez + 0.014),
        (0.0085, 0.004, 0.0095),
        segs=10,
        rings=6,
        mat=MAT["sclera"],
        bones=f"Eye.{side}",
        mobile_ratio=0.85,
    )
    create_ellipsoid(
        f"Catchlight_Sub.{side}",
        (ex * 0.97 + 0.011, ey - 0.034, ez - 0.010),
        (0.0045, 0.003, 0.0045),
        segs=8,
        rings=6,
        mat=MAT["sclera"],
        bones=f"Eye.{side}",
        mobile_ratio=0.85,
    )

    create_curve_tube(
        f"Upper_Lash.{side}",
        [
            ((ex - 0.044 * s, ey - 0.021, ez + 0.018), 0.45),
            ((ex - 0.012 * s, ey - 0.029, ez + 0.048), 0.95),
            ((ex + 0.024 * s, ey - 0.026, ez + 0.046), 1.05),
            ((ex + 0.053 * s, ey - 0.014, ez + 0.022), 0.70),
        ],
        bevel_depth=0.0048,
        res_u=7,
        bevel_res=2,
        mat=MAT["ink"],
        bones="Head",
        mobile_ratio=0.80,
    )
    for li, (dz, dy_off, tip_x, tip_z) in enumerate([(0.034, -0.018, 0.066, 0.050), (0.022, -0.015, 0.069, 0.033)]):
        create_curve_tube(
            f"Outer_Flick_{li}.{side}",
            [
                ((ex + 0.044 * s, ey + dy_off, ez + dz), 0.9),
                ((ex + tip_x * s, ey + dy_off + 0.004, ez + tip_z), 0.15),
            ],
            bevel_depth=0.0035,
            res_u=4,
            bevel_res=2,
            mat=MAT["ink"],
            bones="Head",
            mobile_ratio=0.80,
        )

    create_ellipsoid(
        f"Eyelid.{side}",
        (ex, ey - 0.006, ez + 0.004),
        (0.059, 0.037, 0.060),
        rot=(0.0, 0.0, 0.14 * s),
        segs=14,
        rings=8,
        mat=MAT["skin"],
        bones=f"Lid.{side}",
        mobile_ratio=0.70,
    )

    create_curve_tube(
        f"Eyebrow.{side}",
        [
            ((0.048 * s, -0.227, 1.482), 0.65),
            ((0.082 * s, -0.239, 1.501), 1.05),
            ((0.122 * s, -0.232, 1.498), 0.95),
            ((0.154 * s, -0.213, 1.478), 0.45),
        ],
        bevel_depth=0.0072,
        res_u=7,
        bevel_res=2,
        mat=MAT["hair"],
        bones=f"Brow.{side}",
        mobile_ratio=0.80,
    )

    # Round Burnt-Orange Glasses Frame + Temple
    frame_pts = []
    cx, cy, cz = 0.102 * s, -0.256, 1.408
    for i in range(16):
        a = (i / 16) * math.tau
        px = cx + math.cos(a) * 0.084
        pz = cz + math.sin(a) * 0.082
        py = cy + 0.018 * ((abs(px) / 0.19) ** 2)
        frame_pts.append(((px, py, pz), 1.0))
    create_curve_tube(
        f"Glasses_Rim.{side}",
        frame_pts,
        bevel_depth=0.0068,
        res_u=5,
        bevel_res=3,
        cyclic=True,
        mat=MAT["orange"],
        bones="Head",
        mobile_ratio=0.82,
    )
    create_curve_tube(
        f"Glasses_Temple.{side}",
        [
            ((0.184 * s, -0.236, 1.420), 1.0),
            ((0.232 * s, -0.145, 1.424), 0.95),
            ((0.260 * s, -0.032, 1.422), 0.90),
            ((0.264 * s, 0.006, 1.396), 0.75),
        ],
        bevel_depth=0.0052,
        res_u=5,
        bevel_res=2,
        mat=MAT["orange"],
        bones="Head",
        mobile_ratio=0.75,
    )

create_curve_tube(
    "Glasses_Bridge",
    [
        ((-0.020, -0.256, 1.418), 1.0),
        ((0.0, -0.262, 1.426), 1.05),
        ((0.020, -0.256, 1.418), 1.0),
    ],
    bevel_depth=0.0062,
    res_u=5,
    bevel_res=2,
    mat=MAT["orange"],
    bones="Head",
    mobile_ratio=0.80,
)


# ---------------------------------------------------------------------------
# 5. Sculpted Seamless Hair Cap + Asymmetric Swept Bangs + Flyaways + S-Ponytail
# ---------------------------------------------------------------------------
# Sculpt ONE continuous cranium + asymmetric parted hairline (no dark forehead gap!)
bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=24, radius=1.0, location=(0, 0, 0))
hair_cap = bpy.context.object
hair_cap.name = "Hair_Cranium_Sculpt"
for v in hair_cap.data.vertices:
    nx, ny, nz = v.co.x, v.co.y, v.co.z
    rx, ry, rz = 0.286, 0.266, 0.278
    # Asymmetric hairline on front (-Y): part peak at nx ≈ -0.16 (viewer's left-of-center, just like lina-rosto.png!)
    part_peak = 0.44 * math.exp(-((nx + 0.18) / 0.24) ** 2)
    # Right side (nx > -0.18) sweeps lower across forehead down to eyebrow/temple!
    right_sweep = -0.16 * max(0.0, min(1.0, (nx + 0.12) / 0.65))
    hairline_z = 0.18 + part_peak + right_sweep - 0.35 * (abs(nx) ** 2.4)
    if ny < -0.08 and nz < hairline_z:
        depth = min(1.0, (hairline_z - nz) / 0.45) * max(0.0, (1.0 - abs(nx) / 0.93))
        ny += 0.68 * depth
    if nz > 0.15:
        rz += 0.020 * (1.0 + 0.22 * nx)
    v.co = Vector((nx * rx, ny * ry + 0.022, nz * rz + 1.460))
register_mesh(hair_cap, MAT["hair"], "Head", subsurf=1, mobile_ratio=0.62)

# Soft ribbon-profile swept bangs hugging forehead seamlessly
create_curve_tube(
    "Hair_Bangs_SweepRight",
    [
        ((-0.052, -0.175, 1.648), 0.72, 0.25),
        ((0.045, -0.225, 1.596), 1.28, 0.32),
        ((0.148, -0.226, 1.536), 1.30, 0.38),
        ((0.228, -0.170, 1.468), 1.02, 0.50),
        ((0.266, -0.075, 1.408), 0.48, 0.65),
    ],
    bevel_depth=0.056,
    res_u=10,
    bevel_res=3,
    mat=MAT["hair"],
    bones="Head",
    mobile_ratio=0.68,
    scale_profile=(1.28, 0.56),
)
create_curve_tube(
    "Hair_Bangs_SweepLeft",
    [
        ((-0.062, -0.175, 1.646), 0.68, -0.25),
        ((-0.148, -0.212, 1.582), 1.08, -0.35),
        ((-0.222, -0.168, 1.498), 0.94, -0.48),
        ((-0.258, -0.080, 1.415), 0.45, -0.62),
    ],
    bevel_depth=0.048,
    res_u=9,
    bevel_res=3,
    mat=MAT["hair"],
    bones="Head",
    mobile_ratio=0.68,
    scale_profile=(1.22, 0.55),
)

for side, s in (("L", 1.0), ("R", -1.0)):
    create_curve_tube(
        f"Hair_Sideburn.{side}",
        [
            ((0.244 * s, -0.088, 1.465), 1.0),
            ((0.246 * s, -0.106, 1.412), 0.75),
            ((0.236 * s, -0.112, 1.368), 0.18),
        ],
        bevel_depth=0.015,
        res_u=5,
        bevel_res=2,
        mat=MAT["hair"],
        bones="Head",
        mobile_ratio=0.65,
    )

# Two iconic thin arched flyaway strands on top of crown
create_curve_tube(
    "Hair_Flyaway_Upper",
    [
        ((-0.05, -0.07, 1.692), 0.35),
        ((0.05, -0.09, 1.748), 0.95),
        ((0.16, -0.10, 1.725), 0.80),
        ((0.24, -0.11, 1.656), 0.15),
    ],
    bevel_depth=0.0068,
    res_u=8,
    bevel_res=2,
    mat=MAT["hair"],
    bones="Head",
    mobile_ratio=0.75,
)
create_curve_tube(
    "Hair_Flyaway_Lower",
    [
        ((-0.03, -0.09, 1.688), 0.35),
        ((0.06, -0.11, 1.726), 0.85),
        ((0.15, -0.12, 1.704), 0.70),
        ((0.22, -0.12, 1.646), 0.15),
    ],
    bevel_depth=0.0055,
    res_u=7,
    bevel_res=2,
    mat=MAT["hair"],
    bones="Head",
    mobile_ratio=0.75,
)

# High Ponytail Tie + Lush S-Curve Ponytail
create_ellipsoid(
    "Ponytail_Scrunchie",
    (-0.185, 0.075, 1.595),
    (0.050, 0.054, 0.052),
    rot=(0.2, -0.5, 0.2),
    segs=14,
    rings=10,
    mat=MAT["orange"],
    bones="Head",
    mobile_ratio=0.60,
)
create_curve_tube(
    "Ponytail_Main",
    [
        ((-0.175, 0.078, 1.598), 0.44),
        ((-0.268, 0.095, 1.718), 1.06),
        ((-0.388, 0.108, 1.688), 1.34),
        ((-0.448, 0.098, 1.545), 1.18),
        ((-0.450, 0.078, 1.405), 0.88),
        ((-0.518, 0.058, 1.348), 0.52),
        ((-0.558, 0.045, 1.408), 0.12),
    ],
    bevel_depth=0.094,
    res_u=12,
    bevel_res=5,
    mat=MAT["hair"],
    bones=["Head", "Ponytail", "PonytailTip"],
    falloff=0.11,
    mobile_ratio=0.62,
)


# ---------------------------------------------------------------------------
# 6. Torso: Cream Short-Sleeve T-Shirt + Continuous Smooth-Skinned Arms & Hands
# ---------------------------------------------------------------------------
create_lofted_tube(
    "Torso_Blouse",
    [
        ((0, 0.004, 0.80), 0.166, 0.116),
        ((0, 0.002, 0.92), 0.172, 0.120),
        ((0, 0.000, 1.03), 0.178, 0.122),
        ((0, -0.002, 1.10), 0.132, 0.095),
        ((0, -0.004, 1.135), 0.080, 0.070),
    ],
    segs=22,
    mat=MAT["shirt"],
    bones=["Body", "Chest"],
    falloff=0.10,
    subsurf=1,
    mobile_ratio=0.45,
)

create_curve_tube(
    "Blouse_Collar",
    [
        ((-0.074, 0.054, 1.132), 1.0),
        ((-0.080, -0.020, 1.124), 1.0),
        ((0.0, -0.074, 1.108), 1.05),
        ((0.080, -0.020, 1.124), 1.0),
        ((0.074, 0.054, 1.132), 1.0),
        ((0.0, 0.072, 1.138), 1.0),
    ],
    bevel_depth=0.011,
    res_u=6,
    bevel_res=2,
    cyclic=True,
    mat=MAT["shirt"],
    bones="Chest",
    mobile_ratio=0.50,
)

for side, s in (("L", 1.0), ("R", -1.0)):
    arm_dir = (Vector((0.368 * s, -0.028, 0.730)) - Vector((0.172 * s, 0.0, 1.068))).normalized()
    arm_rot = arm_dir.to_track_quat("Z", "Y").to_euler()

    create_lofted_tube(
        f"Short_Sleeve.{side}",
        [
            ((0.152 * s, 0.002, 1.076), 0.074, 0.070, arm_rot),
            ((0.195 * s, 0.002, 1.015), 0.080, 0.076, arm_rot),
            ((0.236 * s, 0.003, 0.955), 0.083, 0.079, arm_rot),
            ((0.228 * s, 0.003, 0.964), 0.053, 0.051, arm_rot),
        ],
        segs=18,
        cap_end=False,
        mat=MAT["shirt"],
        bones=["Chest", f"Arm.{side}"],
        falloff=0.085,
        subsurf=1,
        mobile_ratio=0.45,
    )

    create_lofted_tube(
        f"Arm_Continuous.{side}",
        [
            ((0.210 * s, 0.002, 0.994), 0.045, 0.044, arm_rot),
            ((0.248 * s, 0.003, 0.938), 0.043, 0.042, arm_rot),
            ((0.282 * s, 0.004, 0.892), 0.040, 0.040, arm_rot),
            ((0.298 * s, -0.002, 0.864), 0.040, 0.039, arm_rot),
            ((0.334 * s, -0.015, 0.798), 0.038, 0.036, arm_rot),
            ((0.366 * s, -0.027, 0.734), 0.032, 0.029, arm_rot),
            ((0.386 * s, -0.037, 0.698), 0.043, 0.024, arm_rot),
            ((0.402 * s, -0.045, 0.670), 0.039, 0.020, arm_rot),
        ],
        segs=18,
        mat=MAT["skin"],
        bones=[f"Arm.{side}", f"Forearm.{side}", f"Hand.{side}"],
        falloff=0.065,
        subsurf=1,
        mobile_ratio=0.52,
    )

    create_curve_tube(
        f"Thumb.{side}",
        [
            ((0.376 * s, -0.046, 0.708), 1.05),
            ((0.360 * s, -0.070, 0.690), 0.95),
            ((0.354 * s, -0.086, 0.674), 0.65),
        ],
        bevel_depth=0.013,
        res_u=5,
        bevel_res=2,
        mat=MAT["skin"],
        bones=[f"Forearm.{side}", f"Hand.{side}"],
        falloff=0.05,
        mobile_ratio=0.55,
    )
    for fi, (lat_off, length_off) in enumerate([(-0.024, 0.038), (-0.008, 0.043), (0.009, 0.040), (0.024, 0.031)]):
        bx = (0.400 + fi * 0.003) * s
        by = -0.045 + lat_off * 0.85
        bz = 0.672 - abs(lat_off) * 0.15
        create_curve_tube(
            f"Finger_{fi}.{side}",
            [
                ((bx, by, bz), 1.0),
                ((bx + 0.013 * s, by - 0.009, bz - length_off * 0.55), 0.90),
                ((bx + 0.020 * s, by - 0.016, bz - length_off), 0.62),
            ],
            bevel_depth=0.0105,
            res_u=4,
            bevel_res=2,
            mat=MAT["skin"],
            bones=f"Hand.{side}",
            mobile_ratio=0.55,
        )


# ---------------------------------------------------------------------------
# 7. Vibrant Petrol-Blue Wide-Leg Denim Overalls, Buttons, Knee Patches & Sneakers
# ---------------------------------------------------------------------------
create_lofted_tube(
    "Overalls_Torso_Pelvis",
    [
        ((0, 0.005, 0.59), 0.214, 0.144),
        ((0, 0.004, 0.68), 0.208, 0.142),
        ((0, 0.003, 0.77), 0.188, 0.134),
        ((0, 0.002, 0.84), 0.176, 0.126),
    ],
    segs=24,
    mat=MAT["denim"],
    bones=["Body", "Leg.L", "Leg.R"],
    falloff=0.11,
    subsurf=1,
    mobile_ratio=0.45,
)


def create_bib_panel(name, y_sign, z_top):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.subdivide(number_cuts=3)
    bpy.ops.object.mode_set(mode="OBJECT")
    for v in obj.data.vertices:
        t = v.co.z + 0.5
        w = 0.156 - 0.030 * t
        px = v.co.x * 2.0 * w
        pz = 0.81 + t * (z_top - 0.81)
        curve_y = math.sqrt(max(0.08, 1.0 - (px / 0.21) ** 2)) * (0.130 - 0.006 * t)
        py = y_sign * curve_y + v.co.y * 0.022
        v.co = Vector((px, py, pz))
    return register_mesh(obj, MAT["denim"], ["Body", "Chest"], falloff=0.10, subsurf=1, mobile_ratio=0.50)


create_bib_panel("Overalls_Front_Bib", -1.0, 1.005)
create_bib_panel("Overalls_Back_Bib", 1.0, 0.965)

# Front bib pocket
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
pocket = bpy.context.object
pocket.name = "Overalls_Bib_Pocket"
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.subdivide(number_cuts=2)
bpy.ops.object.mode_set(mode="OBJECT")
for v in pocket.data.vertices:
    t = v.co.z + 0.5
    px = v.co.x * (0.162 if t > 0.25 else 0.144)
    pz = 0.845 + t * 0.108
    if t < 0.15:
        pz -= 0.010 * (1.0 - abs(v.co.x) * 2.0)
    curve_y = -math.sqrt(max(0.1, 1.0 - (px / 0.21) ** 2)) * 0.138
    py = curve_y + v.co.y * 0.012
    v.co = Vector((px, py, pz))
register_mesh(pocket, MAT["denim_dark"], ["Body", "Chest"], falloff=0.10, subsurf=1, mobile_ratio=0.55)

for side, s in (("L", 1.0), ("R", -1.0)):
    create_curve_tube(
        f"Overalls_Strap.{side}",
        [
            ((0.096 * s, -0.128, 0.992), 1.0),
            ((0.110 * s, -0.104, 1.088), 1.0),
            ((0.116 * s, -0.015, 1.136), 1.0),
            ((0.110 * s, 0.086, 1.092), 1.0),
            ((0.094 * s, 0.124, 0.955), 1.0),
        ],
        bevel_depth=0.018,
        res_u=8,
        bevel_res=3,
        mat=MAT["denim"],
        bones=["Body", "Chest"],
        falloff=0.10,
        mobile_ratio=0.60,
    )
    create_ellipsoid(
        f"Overalls_Button.{side}",
        (0.096 * s, -0.142, 0.988),
        (0.022, 0.010, 0.022),
        segs=14,
        rings=8,
        mat=MAT["silver"],
        bones="Chest",
        mobile_ratio=0.65,
    )

    # Wide-leg cropped pant leg blending cleanly into pelvis
    create_lofted_tube(
        f"Overalls_WideLeg.{side}",
        [
            ((0.102 * s, 0.004, 0.675), 0.114, 0.126),
            ((0.114 * s, 0.002, 0.535), 0.116, 0.120),
            ((0.124 * s, -0.004, 0.395), 0.125, 0.123),
            ((0.130 * s, -0.008, 0.255), 0.136, 0.128),
            ((0.132 * s, -0.010, 0.195), 0.138, 0.130),
        ],
        segs=20,
        mat=MAT["denim"],
        bones=["Body", f"Leg.{side}", f"Shin.{side}"],
        falloff=0.10,
        subsurf=1,
        mobile_ratio=0.45,
    )

    create_lofted_tube(
        f"Overalls_Cuff.{side}",
        [
            ((0.132 * s, -0.010, 0.228), 0.143, 0.135),
            ((0.132 * s, -0.010, 0.192), 0.147, 0.138),
            ((0.132 * s, -0.010, 0.158), 0.142, 0.134),
        ],
        segs=20,
        mat=MAT["cuff"],
        bones=f"Shin.{side}",
        subsurf=1,
        mobile_ratio=0.45,
    )

    # Flush rounded-square knee patch hugging front cylinder of pant leg cleanly!
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    patch_obj = bpy.context.object
    patch_obj.name = f"Knee_Patch.{side}"
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.subdivide(number_cuts=3)
    bpy.ops.object.mode_set(mode="OBJECT")
    rot_z = math.radians(24 * s)
    for v in patch_obj.data.vertices:
        lx, lz = v.co.x * 0.082, v.co.z * 0.082
        rx = lx * math.cos(rot_z) - lz * math.sin(rot_z)
        rz = lx * math.sin(rot_z) + lz * math.cos(rot_z)
        px = 0.128 * s + rx
        pz = 0.345 + rz
        leg_radius_z = 0.126 + (0.395 - pz) * 0.06
        curve_y = -0.005 - math.sqrt(max(0.05, 1.0 - (rx / 0.130) ** 2)) * leg_radius_z
        py = curve_y - 0.004 + v.co.y * 0.008
        v.co = Vector((px, py, pz))
    register_mesh(patch_obj, MAT["denim_dark"], [f"Leg.{side}", f"Shin.{side}"], falloff=0.08, subsurf=1, mobile_ratio=0.50)

    # Ankle & Burnt-Orange Sneaker
    create_lofted_tube(
        f"Ankle.{side}",
        [
            ((0.131 * s, -0.010, 0.190), 0.047, 0.047),
            ((0.131 * s, -0.012, 0.105), 0.045, 0.047),
        ],
        segs=14,
        mat=MAT["skin"],
        bones=[f"Shin.{side}", f"Foot.{side}"],
        falloff=0.06,
        subsurf=0,
        mobile_ratio=0.45,
    )
    create_ellipsoid(
        f"Sneaker_Upper.{side}",
        (0.133 * s, -0.052, 0.078),
        (0.082, 0.136, 0.056),
        rot=(0.0, 0.0, -0.06 * s),
        segs=18,
        rings=12,
        mat=MAT["orange"],
        bones=f"Foot.{side}",
        mobile_ratio=0.45,
    )
    create_ellipsoid(
        f"Sneaker_ToeCap.{side}",
        (0.135 * s, -0.120, 0.060),
        (0.083, 0.078, 0.044),
        rot=(0.06, 0.0, -0.06 * s),
        segs=18,
        rings=12,
        mat=MAT["sole"],
        bones=f"Foot.{side}",
        mobile_ratio=0.75,
    )
    create_lofted_tube(
        f"Sneaker_Midsole.{side}",
        [
            ((0.133 * s, -0.056, 0.048), 0.086, 0.146),
            ((0.133 * s, -0.056, 0.022), 0.088, 0.148),
        ],
        segs=18,
        mat=MAT["sole"],
        bones=f"Foot.{side}",
        subsurf=0,
        mobile_ratio=0.45,
    )
    create_lofted_tube(
        f"Sneaker_Tread.{side}",
        [
            ((0.133 * s, -0.056, 0.022), 0.088, 0.148),
            ((0.133 * s, -0.056, 0.004), 0.086, 0.145),
        ],
        segs=18,
        mat=MAT["tread"],
        bones=f"Foot.{side}",
        subsurf=0,
        mobile_ratio=0.45,
    )
    for li, ly in enumerate([-0.082, -0.112]):
        create_curve_tube(
            f"Sneaker_Lace_{li}.{side}",
            [
                ((0.100 * s, ly, 0.108 - li * 0.009), 0.9),
                ((0.134 * s, ly - 0.008, 0.118 - li * 0.009), 1.0),
                ((0.168 * s, ly, 0.108 - li * 0.009), 0.9),
            ],
            bevel_depth=0.0065,
            res_u=4,
            bevel_res=2,
            mat=MAT["shirt"],
            bones=f"Foot.{side}",
            mobile_ratio=0.50,
        )


# ---------------------------------------------------------------------------
# 8. Signature Craft Messenger Bag (Scalloped Flap + Star Patch + 4 Clay Bulbs)
# ---------------------------------------------------------------------------
create_curve_tube(
    "Bag_Strap_Front",
    [
        ((0.080, -0.114, 1.118), 1.0),
        ((0.015, -0.150, 0.965), 1.0),
        ((-0.078, -0.156, 0.805), 1.0),
        ((-0.168, -0.126, 0.655), 1.0),
    ],
    bevel_depth=0.015,
    res_u=8,
    bevel_res=3,
    mat=MAT["strap"],
    bones=["Chest", "Body", "Bag"],
    falloff=0.12,
    mobile_ratio=0.55,
)
create_curve_tube(
    "Bag_Strap_Back",
    [
        ((0.080, -0.114, 1.118), 1.0),
        ((0.092, 0.064, 1.125), 1.0),
        ((0.010, 0.142, 0.955), 1.0),
        ((-0.135, 0.118, 0.775), 1.0),
        ((-0.242, 0.015, 0.655), 1.0),
    ],
    bevel_depth=0.014,
    res_u=8,
    bevel_res=3,
    mat=MAT["strap"],
    bones=["Chest", "Body", "Bag"],
    falloff=0.12,
    mobile_ratio=0.45,
)

bag_rot = Euler((0.04, -0.08, -0.22)).to_matrix()
bag_origin = Vector((-0.238, -0.068, 0.585))


def bag_pt(x, y, z):
    return bag_origin + (bag_rot @ Vector((x, y, z)))


bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
bag_box = bpy.context.object
bag_box.name = "Craft_Bag_Body"
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.bevel(offset=0.12, segments=2)
bpy.ops.object.mode_set(mode="OBJECT")
for v in bag_box.data.vertices:
    v.co = bag_pt(v.co.x * 0.215, v.co.y * 0.125, v.co.z * 0.215)
register_mesh(bag_box, MAT["bag"], "Bag", subsurf=0, mobile_ratio=0.65)

create_ellipsoid(
    "Craft_Bag_Rivet",
    bag_pt(0.112, -0.010, 0.045),
    (0.014, 0.022, 0.024),
    rot=(0.04, -0.08, -0.22),
    segs=12,
    rings=8,
    mat=MAT["denim_dark"],
    bones="Bag",
    mobile_ratio=0.55,
)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
flap_trim = bpy.context.object
flap_trim.name = "Craft_Bag_Flap_Trim"
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.subdivide(number_cuts=4)
bpy.ops.object.mode_set(mode="OBJECT")
for v in flap_trim.data.vertices:
    u = v.co.x
    t = v.co.z + 0.5
    scallop = abs(math.sin((u + 0.5) * 4.0 * math.pi)) * 0.024 if t < 0.35 else 0.0
    lx = u * 0.222
    ly = -0.066 + v.co.y * 0.016
    lz = 0.012 + t * 0.098 - scallop * (1.0 - t / 0.35 if t < 0.35 else 0.0)
    v.co = bag_pt(lx, ly, lz)
register_mesh(flap_trim, MAT["denim_dark"], "Bag", subsurf=1, mobile_ratio=0.60)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
flap_orange = bpy.context.object
flap_orange.name = "Craft_Bag_Flap_Orange"
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.subdivide(number_cuts=4)
bpy.ops.object.mode_set(mode="OBJECT")
for v in flap_orange.data.vertices:
    u = v.co.x
    t = v.co.z + 0.5
    scallop = abs(math.sin((u + 0.5) * 4.0 * math.pi)) * 0.021 if t < 0.35 else 0.0
    lx = u * 0.198
    ly = -0.072 + v.co.y * 0.012
    lz = 0.024 + t * 0.086 - scallop * (1.0 - t / 0.35 if t < 0.35 else 0.0)
    v.co = bag_pt(lx, ly, lz)
register_mesh(flap_orange, MAT["bag_flap"], "Bag", subsurf=1, mobile_ratio=0.60)

bm = bmesh.new()
star_verts = []
for i in range(10):
    ang = -math.pi / 2 + i * (math.pi / 5)
    r = 0.024 if i % 2 == 0 else 0.010
    star_verts.append(bm.verts.new(bag_pt(0.058 + math.cos(ang) * r, -0.068, -0.068 - math.sin(ang) * r)))
center_front = bm.verts.new(bag_pt(0.058, -0.072, -0.068))
for i in range(10):
    ni = (i + 1) % 10
    bm.faces.new((star_verts[i], star_verts[ni], center_front))
star_mesh = bpy.data.meshes.new("Craft_Bag_Star")
bm.to_mesh(star_mesh)
bm.free()
star_obj = bpy.data.objects.new("Craft_Bag_Star", star_mesh)
scene.collection.objects.link(star_obj)
register_mesh(star_obj, MAT["denim_dark"], "Bag", mobile_ratio=0.80)

clay_specs = [
    ("Clay_1_Red", -0.072, 0.005, 0.145, 0.22, MAT["clay_red"]),
    ("Clay_2_Ochre", -0.024, -0.006, 0.162, 0.08, MAT["clay_ochre"]),
    ("Clay_3_Sand", 0.026, 0.004, 0.164, -0.06, MAT["clay_sand"]),
    ("Clay_4_Coral", 0.074, -0.008, 0.142, -0.22, MAT["clay_coral"]),
]
for cname, cx, cy, cz, tilt, cmat in clay_specs:
    create_lofted_tube(
        cname,
        [
            (bag_pt(cx * 0.75, cy, 0.085), 0.028, 0.024),
            (bag_pt(cx, cy, cz - 0.022), 0.038, 0.032),
            (bag_pt(cx + math.sin(tilt) * 0.012, cy, cz + 0.024), 0.034, 0.029),
        ],
        segs=14,
        mat=cmat,
        bones="Bag",
        subsurf=1,
        mobile_ratio=0.55,
    )


# ---------------------------------------------------------------------------
# 9. Calibrated Expressive 30fps Animations + Sparse Keyframing (Compact GLBs!)
# ---------------------------------------------------------------------------
for pb in rig.pose.bones:
    pb.rotation_mode = "XYZ"

rest_quats = {b.name: b.matrix_local.to_quaternion() for b in rig_data.bones}


def world_to_pose_euler(bone_name, rx_deg, ry_deg, rz_deg):
    rest = rest_quats[bone_name]
    wq = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), "XYZ").to_quaternion()
    return (rest.inverted() @ wq @ rest).to_euler("XYZ")


# Note on arm calibration (rest is 32-deg outward A-pose):
# - Arm.L (+X, viewer's right): ry = +18 brings arm relaxed DOWN by side; ry = -82 raises arm UP & OUT in joyful V!
# - Arm.R (-X, viewer's left):  ry = -18 brings arm relaxed DOWN by side; ry = +82 raises arm UP & OUT in joyful V!
POSES = {
    "Idle": {
        "Chest": (0, 0, 0),
        "Head": (-2, 2, -2),
        "Arm.L": (-5, 16, 4),
        "Forearm.L": (-16, 6, 8),
        "Arm.R": (-10, -7, -6),
        "Forearm.R": (-18, -4, -10),
    },
    "Enter": {
        "Chest": (-3, -3, 4),
        "Head": (-4, -5, 5),
        "Arm.R": (-18, 76, 42),
        "Forearm.R": (-16, 12, 34),
        "Hand.R": (-4, 8, 12),
        "Arm.L": (-6, 12, 6),
        "Forearm.L": (-22, 8, 10),
    },
    "Float": {
        "Body": (4, 3, -3),
        "Chest": (-4, -2, 3),
        "Head": (-3, 4, -3),
        "Arm.L": (-12, -8, 8),
        "Forearm.L": (-24, -8, 12),
        "Arm.R": (-12, 8, -8),
        "Forearm.R": (-22, 8, -12),
        "Leg.L": (-14, -5, 0),
        "Shin.L": (24, 0, 0),
        "Leg.R": (8, 5, 0),
        "Shin.R": (16, 0, 0),
    },
    # Wave: Open palm turned forward toward viewer, right hand clear of hip/bag!
    "Wave": {
        "Body": (0, -3, -3),
        "Chest": (-2, 4, 3),
        "Head": (-3, -6, -4),
        "Arm.R": (-18, 74, 44),
        "Forearm.R": (-14, 14, 36),
        "Hand.R": (-4, 10, 14),
        "Arm.L": (6, -6, 12),
        "Forearm.L": (-36, 38, 28),
    },
    # Point: Extended arm pointing clearly with open readable hand!
    "Point": {
        "Body": (0, 3, 5),
        "Chest": (-2, -4, 7),
        "Head": (-3, 5, 13),
        "Arm.L": (-20, -56, -32),
        "Forearm.L": (-10, -14, -24),
        "Hand.L": (-4, -6, -10),
        "Arm.R": (-8, -4, -10),
        "Forearm.R": (-34, -28, -22),
    },
    "Listen": {
        "Chest": (2, -3, 0),
        "Head": (4, -8, -5),
        "Arm.L": (-8, 14, 8),
        "Forearm.L": (-26, 12, 14),
        "Arm.R": (-10, -6, -8),
        "Forearm.R": (-26, -8, -14),
    },
    "Think": {
        "Body": (0, -2, 3),
        "Chest": (-2, 3, 4),
        "Head": (-7, -7, 8),
        "Arm.R": (-54, 10, 26),
        "Forearm.R": (-96, -24, 36),
        "Hand.R": (-18, -8, 10),
        "Arm.L": (-26, 6, -28),
        "Forearm.L": (-62, 44, -44),
    },
    "Speak": {
        "Chest": (-2, 0, 2),
        "Head": (-2, -4, -3),
        "Arm.L": (-22, 4, -18),
        "Forearm.L": (-46, -8, -18),
        "Arm.R": (-18, -4, 18),
        "Forearm.R": (-38, 8, 18),
    },
    "Explain": {
        "Chest": (-3, 0, 0),
        "Head": (-3, 4, 4),
        "Arm.L": (-26, -18, -24),
        "Forearm.L": (-46, -18, -22),
        "Hand.L": (-10, -12, -10),
        "Arm.R": (-24, 16, 24),
        "Forearm.R": (-42, 16, 22),
        "Hand.R": (-10, 10, 10),
    },
    "Celebrate": {
        "Chest": (-6, 0, 0),
        "Head": (-6, -4, 0),
        "Arm.L": (-18, -82, -38),
        "Forearm.L": (-16, -12, -26),
        "Arm.R": (-18, 82, 38),
        "Forearm.R": (-16, 12, 26),
        "Leg.L": (-12, -5, 0),
        "Shin.L": (22, 0, 0),
        "Leg.R": (8, 5, 0),
        "Shin.R": (18, 0, 0),
    },
    "Exit": {
        "Body": (0, 0, 26),
        "Chest": (-3, 4, 12),
        "Head": (-3, -6, -16),
        "Arm.R": (-18, 74, 42),
        "Forearm.R": (-16, 14, 34),
        "Arm.L": (-6, 14, 6),
        "Forearm.L": (-20, 6, 8),
    },
    "Viseme_A": {},
    "Viseme_O": {},
    "Viseme_M": {},
}

TRANSLATED_BONES = {"Root", "Eye.L", "Eye.R", "Brow.L", "Brow.R"}
SCALED_BONES = {"Lid.L", "Lid.R", "Jaw"}
ROTATED_BONES = {
    "Body", "Chest", "Head", "Ponytail", "PonytailTip", "Jaw", "Bag",
    "Arm.L", "Forearm.L", "Hand.L", "Arm.R", "Forearm.R", "Hand.R",
    "Leg.L", "Shin.L", "Leg.R", "Shin.R",
}

rig.animation_data_create()
KEY_FRAMES = (1, 13, 25, 37, 49, 53, 56, 61)
SPEAK_PATTERN = (0.06, 0.84, 0.22, 0.86, 0.18, 0.64, 0.24, 0.06)
EXPLAIN_PATTERN = (0.04, 0.44, 0.16, 0.52, 0.14, 0.38, 0.14, 0.04)

for clip_name, gesture in POSES.items():
    action = bpy.data.actions.new(clip_name)
    action.use_fake_user = True
    rig.animation_data.action = action
    is_viseme = clip_name.startswith("Viseme_")
    frames = (1, 31, 61) if is_viseme else KEY_FRAMES

    for idx, frame in enumerate(frames):
        u = (frame - 1) / 60.0
        s1 = math.sin(u * math.tau)
        c1 = math.cos(u * math.tau)
        s2 = math.sin(u * math.tau * 2.0)
        pony_lag = math.sin((u - 0.12) * math.tau)

        for pb in rig.pose.bones:
            pb.location = (0.0, 0.0, 0.0)
            pb.scale = (1.0, 1.0, 1.0)
            rx, ry, rz = gesture.get(pb.name, (0.0, 0.0, 0.0))

            if is_viseme:
                if pb.name == "Jaw":
                    open_amt = {"Viseme_A": 0.92, "Viseme_O": 0.65, "Viseme_M": -0.15}[clip_name]
                    pb.rotation_euler = world_to_pose_euler("Jaw", -13.0 * max(0.0, open_amt), 0.0, 0.0)
                    pb.scale = (0.76 if clip_name == "Viseme_O" else 1.0, 1.0 + 0.40 * max(0.0, open_amt), 1.0)
                    pb.keyframe_insert(data_path="rotation_euler", frame=frame, group="Jaw")
                    pb.keyframe_insert(data_path="scale", frame=frame, group="Jaw")
                continue

            if pb.name == "Root":
                if clip_name == "Enter":
                    ease = 1.0 - (1.0 - u) ** 3
                    z_off = -0.22 * (1.0 - ease) + 0.016 * math.sin(ease * math.pi)
                elif clip_name == "Exit":
                    z_off = -0.18 * (u ** 2)
                elif clip_name == "Float":
                    z_off = 0.056 * s1
                elif clip_name == "Celebrate":
                    z_off = 0.064 * abs(s1)
                else:
                    z_off = 0.008 * (1.0 - c1)
                pb.location = (0.0, z_off, 0.0)

            elif pb.name == "Chest":
                rx += 1.5 * s1
            elif pb.name == "Head":
                ry += 2.2 * s1
                rz += 1.8 * math.sin((u - 0.08) * math.tau)
                if clip_name == "Listen":
                    rx += 3.0 * s2
            elif pb.name == "Ponytail":
                ry += 7.0 * pony_lag
                rx += 3.8 * c1
                if clip_name in ("Celebrate", "Float", "Wave"):
                    ry += 6.0 * s2
            elif pb.name == "PonytailTip":
                ry += 10.0 * math.sin((u - 0.22) * math.tau)
            elif pb.name == "Bag":
                ry += 3.2 * pony_lag
            elif pb.name == "Forearm.R" and clip_name in ("Wave", "Enter", "Exit"):
                ry += 22.0 * s2
            elif pb.name == "Hand.R" and clip_name in ("Wave", "Enter"):
                ry += 14.0 * math.cos(u * math.tau * 2.0)
            elif pb.name == "Forearm.L" and clip_name == "Point":
                rx += 5.0 * s1
            elif pb.name in ("Forearm.L", "Forearm.R") and clip_name in ("Explain", "Speak"):
                sign = 1.0 if pb.name.endswith(".L") else -1.0
                rx += 10.5 * math.sin(u * math.tau * 2.0 + (0.0 if sign > 0 else 1.2))
                ry += 6.5 * sign * s1
            elif pb.name in ("Arm.L", "Arm.R") and clip_name == "Celebrate":
                sign = -1.0 if pb.name.endswith(".L") else 1.0
                ry += 8.5 * sign * abs(s1)
            elif pb.name.startswith("Lid."):
                pb.scale = (1.03, 1.03, 1.03) if frame == 53 else (0.01, 0.01, 0.01)
            elif pb.name.startswith("Eye."):
                gx = 0.009 * s1
                gz = 0.0
                if clip_name == "Think":
                    gx, gz = -0.011, 0.013
                elif clip_name == "Point":
                    gx = 0.013
                pb.location = (gx, 0.0, gz)
            elif pb.name.startswith("Brow."):
                lift = 0.0
                if clip_name in ("Celebrate", "Wave", "Explain", "Enter"):
                    lift = 0.007 + 0.003 * s1
                elif clip_name == "Think":
                    lift = 0.009 if pb.name.endswith(".L") else -0.003
                elif clip_name == "Speak":
                    lift = 0.004 * abs(s2)
                pb.location = (0.0, 0.0, lift)
            elif pb.name == "Jaw":
                open_amt = 0.0
                if clip_name == "Speak":
                    open_amt = SPEAK_PATTERN[idx]
                elif clip_name == "Explain":
                    open_amt = EXPLAIN_PATTERN[idx]
                elif clip_name in ("Wave", "Celebrate", "Enter"):
                    open_amt = 0.24 + 0.06 * s1
                rx += -12.5 * max(0.0, open_amt)
                pb.scale = (1.0, 1.0 + 0.35 * max(0.0, open_amt), 1.0)

            pb.rotation_euler = world_to_pose_euler(pb.name, rx, ry, rz)
            is_endpoint = frame in (1, 61)
            if pb.name in TRANSLATED_BONES and (pb.name in ("Root", "Eye.L", "Eye.R") or is_endpoint or clip_name in ("Celebrate", "Wave", "Explain", "Enter", "Speak")):
                pb.keyframe_insert(data_path="location", frame=frame, group=pb.name)
            if pb.name in ROTATED_BONES:
                always_rot = pb.name in ("Chest", "Head", "Ponytail", "PonytailTip", "Bag", "Arm.L", "Forearm.L", "Arm.R", "Forearm.R")
                if always_rot or pb.name in gesture or (pb.name == "Jaw" and clip_name in ("Speak", "Explain", "Wave", "Celebrate", "Enter")) or is_endpoint:
                    pb.keyframe_insert(data_path="rotation_euler", frame=frame, group=pb.name)
            if pb.name in SCALED_BONES:
                if pb.name.startswith("Lid.") or (pb.name == "Jaw" and clip_name in ("Speak", "Explain", "Wave", "Celebrate", "Enter")) or is_endpoint:
                    pb.keyframe_insert(data_path="scale", frame=frame, group=pb.name)

    rig.animation_data.action = None

rig.animation_data.action = bpy.data.actions["Idle"]
scene.frame_start = 1
scene.frame_end = 61
scene.frame_set(1)


# ---------------------------------------------------------------------------
# 10. Save Editable Source (.blend) & Export Compact Draco-Compressed Web GLBs
# ---------------------------------------------------------------------------
bpy.context.preferences.filepaths.save_version = 0
BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
ASSETS_DIR.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))


def merge_and_export(filename, decimate_scale=None):
    # Work on clean reload of saved .blend so desktop and mobile each merge cleanly into 1 mesh per material!
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    rig_obj = bpy.data.objects["Lina"]
    by_mat = {}
    for child in list(rig_obj.children):
        if child.type != "MESH" or not child.data.materials:
            continue
        if decimate_scale is not None:
            # Preserve facial detail higher than body/shoes
            is_face = any(tag in child.name for tag in ("Head", "Nose", "Smile", "Mouth", "Sclera", "Iris", "Pupil", "Catchlight", "Lash", "Flick", "Brow", "Glasses", "Bangs", "Flyaway", "Star"))
            ratio = min(1.0, (0.66 if is_face else 0.36) * decimate_scale)
            if ratio < 0.96 and len(child.data.polygons) > 24:
                bpy.context.view_layer.objects.active = child
                arm = child.modifiers.get("LinaRig")
                if arm:
                    child.modifiers.remove(arm)
                dec = child.modifiers.new("MobDec", "DECIMATE")
                dec.ratio = ratio
                bpy.ops.object.modifier_apply(modifier=dec.name)
                new_arm = child.modifiers.new("LinaRig", "ARMATURE")
                new_arm.object = rig_obj
        by_mat.setdefault(child.data.materials[0].name, []).append(child)

    for mat_name, objs in by_mat.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        merged = bpy.context.object
        merged.name = mat_name
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    tris = sum(sum(len(p.vertices) - 2 for p in c.data.polygons) for c in rig_obj.children if c.type == "MESH")
    bpy.ops.export_scene.gltf(
        filepath=str(ASSETS_DIR / filename),
        export_yup=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=False,
        export_image_format="JPEG",
        export_jpeg_quality=82,
        export_frame_range=True,
        export_optimize_animation_size=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    size_kb = (ASSETS_DIR / filename).stat().st_size / 1024
    print(f"Exported {filename}: {tris} tris, {size_kb:.1f} KiB")


merge_and_export("lina.glb", decimate_scale=0.82)
merge_and_export("lina-mobile.glb", decimate_scale=0.40)
