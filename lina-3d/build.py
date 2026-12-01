"""Generate the editable Lina asset and both web variants with Blender 4.5."""
from pathlib import Path
import math
import bpy
from mathutils import Euler, Vector, Quaternion

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
assets = ROOT / 'dist/assets'

rig_data = bpy.data.armatures.new('Lina • body and face')
rig = bpy.data.objects.new('Lina', rig_data)
scene.collection.objects.link(rig)
rig.show_in_front = True
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
pivots = {}


def bone(name, point, parent=None, tip=None):
    item = rig_data.edit_bones.new(name)
    item.head = point
    item.tail = tip or (point[0], point[1], point[2] + .12)
    if parent:
        item.parent = rig_data.edit_bones[parent]
    pivots[name] = point


bone('Root', (0, 0, 0), tip=(0, 0, .3))
bone('Body', (0, 0, .66), 'Root')
bone('Head', (0, 0, 1.17), 'Body')
bone('Ponytail', (-.22, .15, 1.57), 'Head')
bone('Jaw', (0, -.297, 1.315), 'Head')
for side, sign in [('L', 1), ('R', -1)]:
    bone('Arm.' + side, (.205*sign, 0, 1.105), 'Body', (.33*sign, 0, .89))
    bone('Forearm.' + side, (.328*sign, -.014, .89), 'Arm.' + side, (.39*sign, -.04, .74))
    bone('Leg.' + side, (.13*sign, 0, .66), 'Body', (.14*sign, 0, .35))
    bone('Eye.' + side, (.108*sign, -.314, 1.468), 'Head')
    bone('Lid.' + side, (.108*sign, -.318, 1.468), 'Head')
bpy.ops.object.mode_set(mode='OBJECT')


def material(name, rgb, roughness=.66, metallic=0):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*rgb, 1)
    item.use_nodes = True
    shader = item.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = item.diffuse_color
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    return item


skin = material('Warm peach', (.76, .41, .25))
blush = material('Peach blush', (.73, .23, .14))
hair = material('Dark chestnut', (.095, .036, .022), .48)
strand = material('Chestnut highlights', (.15, .061, .034))
orange = material('Tangerine enamel', (.79, .17, .028), .33, .13)
denim = material('Petrol blue denim', (.022, .126, .205))
seam = material('Denim seams', (.05, .234, .32))
patch = material('Indigo patches', (.023, .113, .16))
cream = material('Ivory cotton', (.91, .80, .65))
white = material('Eye whites', (1, .94, .86), .38)
iris = material('Brown iris', (.14, .068, .031), .34)
ink = material('Deep brown', (.034, .013, .012))
tongue = material('Smile', (.84, .22, .19))
metal = material('Brass buttons', (.72, .45, .23), .42, .36)
leather = material('Caramel leather', (.44, .145, .056))

# Repeating 64px denim weave. Packed in the .blend and JPEG-compressed in each GLB.
weave = bpy.data.images.new('Denim weave', 64, 64, alpha=False)
pixels = []
for y in range(64):
    for x in range(64):
        highlight = .015 if (x + y*2) % 8 < 3 else 0
        thread = .007 if (y % 4) > 1 else 0
        pixels.extend((.15 + highlight, .39 + highlight + thread, .48 + highlight + thread, 1))
weave.pixels.foreach_set(pixels)
weave.pack()
shader = denim.node_tree.nodes.get('Principled BSDF')
fabric = denim.node_tree.nodes.new('ShaderNodeTexImage')
fabric.image = weave
denim.node_tree.links.new(fabric.outputs['Color'], shader.inputs['Base Color'])

groups = {}


def finish(name, mat, joint):
    item = bpy.context.object
    item.name = name
    item.data.materials.append(mat)
    for polygon in item.data.polygons:
        polygon.use_smooth = True
    weight = item.vertex_groups.new(name=joint)
    weight.add(list(range(len(item.data.vertices))), 1, 'REPLACE')
    item.parent = rig
    item.modifiers.new('Lina rig', 'ARMATURE').object = rig
    groups.setdefault(mat.name, []).append(item)
    return item


def oval(name, point, size, mat, joint='Body', angle=0, detail=False):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12 if detail else 24,
                                       ring_count=8 if detail else 16, location=point)
    item = finish(name, mat, joint)
    item.scale = size
    item.rotation_euler.y = angle
    return item


def link(name, start, end, width, mat, joint='Body', depth=None, detail=False):
    a, b = Vector(start), Vector(end)
    item = oval(name, (a+b)/2, (width, depth or width, (b-a).length*.62),
                mat, joint, detail=detail)
    direction = b-a
    if direction.length:
        item.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()
    return item


def ring(name, point, radius, thickness, mat, joint='Head'):
    bpy.ops.mesh.primitive_torus_add(major_segments=36, minor_segments=8,
                                    location=point, rotation=(math.pi/2, 0, 0),
                                    major_radius=radius, minor_radius=thickness)
    return finish(name, mat, joint)


oval('Cotton blouse', (0, 0, .955), (.234, .136, .25), cream)
oval('Overalls waist', (0, .008, .716), (.218, .144, .176), denim)
oval('Overalls bib', (0, -.092, .888), (.163, .09, .201), denim)
oval('Bib pocket', (0, -.174, .872), (.082, .014, .071), seam, detail=True)
oval('Neck', (0, 0, 1.16), (.077, .076, .115), skin)
oval('Face', (0, -.018, 1.46), (.278, .251, .294), skin, 'Head')
oval('Crown', (0, .056, 1.586), (.294, .246, .235), hair, 'Head')
oval('Swept fringe', (-.11, -.147, 1.641), (.171, .114, .105), hair, 'Head', -.63)
oval('Side part', (.128, -.137, 1.626), (.152, .125, .098), hair, 'Head', .61)
oval('Ponytail tie', (-.208, .15, 1.61), (.071, .076, .074), orange, 'Head')
oval('High ponytail', (-.30, .171, 1.63), (.116, .124, .232), hair, 'Ponytail', -.37)
oval('Ponytail curl', (-.396, .139, 1.48), (.077, .099, .145), strand, 'Ponytail', -.48)
oval('Nose', (0, -.288, 1.426), (.033, .04, .04), skin, 'Head', detail=True)
oval('Smile opening', (0, -.237, 1.355), (.071, .025, .034), ink, 'Jaw')
oval('Teeth', (0, -.259, 1.368), (.059, .008, .012), cream, 'Jaw', detail=True)
oval('Lower lip', (0, -.257, 1.338), (.043, .008, .009), tongue, 'Jaw', detail=True)
link('Glasses bridge', (-.033, -.321, 1.465), (.033, -.321, 1.465), .011, orange, 'Head', detail=True)

for side, sign in [('L', 1), ('R', -1)]:
    arm, fore = 'Arm.'+side, 'Forearm.'+side
    leg, eye, lid = 'Leg.'+side, 'Eye.'+side, 'Lid.'+side
    oval('Cheek '+side, (.186*sign, -.202, 1.393), (.047, .014, .025), blush, 'Head', detail=True)
    oval('Ear '+side, (.264*sign, -.031, 1.43), (.041, .04, .063), skin, 'Head')
    oval('Eye '+side, (.108*sign, -.255, 1.47), (.064, .043, .065), white, 'Head')
    oval('Iris '+side, (.108*sign, -.296, 1.47), (.031, .013, .037), iris, eye, detail=True)
    oval('Pupil '+side, (.108*sign, -.307, 1.47), (.016, .013, .021), ink, eye, detail=True)
    oval('Catchlight '+side, (.098*sign, -.319, 1.483), (.009, .004, .010), white, eye, detail=True)
    oval('Blink '+side, (.108*sign, -.281, 1.471), (.067, .052, .069), skin, lid, detail=True)
    oval('Brow '+side, (.11*sign, -.248, 1.559), (.064, .013, .014), hair, 'Head', -.13*sign, True)
    ring('Round tangerine frame '+side, (.109*sign, -.328, 1.474), .081, .009, orange)
    link('Glasses arm '+side, (.19*sign, -.325, 1.489), (.263*sign, -.055, 1.47), .009, orange, 'Head', detail=True)
    link('Denim strap '+side, (.128*sign, -.089, 1.149), (.111*sign, -.168, .99), .026, seam, depth=.016)
    oval('Bib rivet '+side, (.107*sign, -.183, 1.001), (.024, .009, .024), metal, detail=True)
    link('Short sleeve '+side, (.201*sign, -.003, 1.107), (.273*sign, -.005, .985), .075, cream, arm)
    link('Upper arm '+side, (.247*sign, -.004, 1.04), (.332*sign, -.014, .883), .047, skin, arm)
    link('Forearm '+side, (.328*sign, -.014, .897), (.392*sign, -.046, .738), .045, skin, fore)
    oval('Hand '+side, (.4*sign, -.048, .715), (.051, .036, .064), skin, fore, .27*sign)
    for digit in range(3):
        oval('Finger '+str(digit)+' '+side, ((.396 + digit*.021)*sign, -.059, .678+digit*.008),
             (.015, .023, .031), skin, fore, .20*sign, detail=True)
    oval('Thumb '+side, (.368*sign, -.071, .731), (.022, .023, .035), skin, fore, detail=True)
    oval('Trouser leg '+side, (.13*sign, .003, .43), (.114, .118, .253), denim, leg, -.04*sign)
    oval('Knee patch '+side, (.136*sign, -.109, .357), (.055, .017, .055), patch, leg, .25*sign, True)
    oval('Trouser cuff '+side, (.133*sign, 0, .223), (.111, .114, .043), seam, leg)
    oval('Sneaker '+side, (.137*sign, -.060, .151), (.105, .181, .06), orange, leg)
    oval('Sneaker sole '+side, (.137*sign, -.059, .115), (.108, .186, .027), cream, leg)
    for i in range(2):
        oval('Lace '+side, (.137*sign, -.139+i*.034, .195), (.044, .01, .008), cream, leg, detail=True)

link('Bag strap', (.152, -.148, 1.115), (-.213, -.191, .646), .022, leather, depth=.018)
oval('Side bag', (-.218, -.112, .592), (.116, .079, .144), cream, angle=-.13)
oval('Bag flap', (-.221, -.179, .643), (.115, .033, .066), leather, angle=-.13)
for slot, (mat, height) in enumerate([(leather, .706), (orange, .735), (cream, .718)]):
    oval('Modeling clay ' + str(slot + 1), (-.283+slot*.056, -.139, height), (.035, .038, .048),
         mat, angle=-.16 + slot*.15, detail=True)
oval('Bag clasp', (-.221, -.208, .613), (.017, .012, .017), metal, detail=True)

# Keep the source pieces editable. Merge by material only at export time.
scene.render.fps = 30
for pose in rig.pose.bones:
    pose.rotation_mode = 'XYZ'

gestures = {
    'Idle': {},
    'Enter': {'Root': (0, -10, 0), 'Arm.L': (0, 0, -12)},
    'Float': {'Body': (0, 7, 0), 'Leg.L': (8, 8, 0), 'Leg.R': (-7, -5, 0)},
    'Wave': {'Arm.L': (-7, 0, 86), 'Forearm.L': (-11, 0, 49), 'Head': (0, -7, 0)},
    'Point': {'Arm.R': (-8, 0, -56), 'Forearm.R': (-17, 0, -11), 'Head': (0, 9, 12)},
    'Listen': {'Head': (7, -11, 0), 'Forearm.L': (15, 0, 9)},
    'Think': {'Head': (-8, 10, -8), 'Arm.L': (-32, 0, 9), 'Forearm.L': (-108, 0, 88)},
    'Speak': {'Head': (5, -5, 0), 'Forearm.R': (-36, 0, -34)},
    'Explain': {'Arm.L': (-25, 0, 34), 'Forearm.L': (-51, 0, 34), 'Forearm.R': (-73, 0, -26)},
    'Celebrate': {'Arm.L': (-12, 0, 113), 'Arm.R': (-12, 0, -113), 'Head': (-8, 0, 0)},
    'Exit': {'Root': (0, 0, 29), 'Head': (0, -7, 0)},
    'Viseme_A': {}, 'Viseme_O': {}, 'Viseme_M': {},
}
rig.animation_data_create()
rest_rotations = {bone.name: bone.matrix_local.to_quaternion() for bone in rig_data.bones}
frames = (1, 9, 16, 23, 30, 38, 45, 49, 52, 55, 61)
for name, gesture in gestures.items():
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for index, frame in enumerate(frames):
        phase = math.sin((frame-1) * math.tau / 60)
        for pose in rig.pose.bones:
            pose.location = (0, 0, 0)
            pose.scale = (1, 1, 1)
            angles = list(gesture.get(pose.name, (0, 0, 0)))
            if pose.name == 'Forearm.L' and name == 'Wave':
                angles[2] += phase*22
            if pose.name == 'Head':
                angles[2] += phase * 2.4
            if pose.name == 'Ponytail':
                angles[2] += phase*7
            if pose.name == 'Body':
                pose.location.y = .009 * (1 - math.cos((frame-1) * math.tau / 60))
            if pose.name == 'Root':
                progress = (frame-1)/60
                height = {'Enter': -.21*(1-progress), 'Exit': -.21*progress,
                          'Float': .052*phase, 'Celebrate': .064*max(phase, 0)}.get(name, 0)
                pose.location.y = height
            if pose.name.startswith('Lid.'):
                pose.scale = (1, 1, 1) if frame == 52 else (.01, .01, .01)
            if pose.name.startswith('Eye.'):
                pose.location.x = .009*phase
            if pose.name == 'Jaw':
                amount = {'Speak': (0, .90, .2, .78, .38, 1, .12, .3, .63, .16, 0),
                          'Explain': (0, .26, .14, .38, .12, .5, 0, .16, .28, .12, 0)}
                opening = amount.get(name, (0,)*len(frames))[index]
                opening = {'Viseme_A': .95, 'Viseme_O': .67, 'Viseme_M': -.18}.get(name, opening)
                pose.scale = (.74 if name == 'Viseme_O' else 1, 1+opening*.77, 1)
                pose.location.y = -.032*max(0, opening)
            pitch, turn, swing = (math.radians(value) for value in angles)
            rest = rest_rotations[pose.name]
            world_rotation = Euler((pitch, -swing, turn)).to_quaternion()
            pose.rotation_euler = (rest.inverted() @ world_rotation @ rest).to_euler()
            for channel in ('rotation_euler', 'location', 'scale'):
                pose.keyframe_insert(data_path=channel, frame=frame, group=pose.name)
    rig.animation_data.action = None

rig.animation_data.action = bpy.data.actions['Idle']
scene.frame_end = 61
scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active.region_3d
        view.view_rotation = Quaternion((1, 0, 0), math.pi/2)
        view.view_location = (0, 0, .94)
        view.view_distance = 3
        area.spaces.active.shading.color_type = 'MATERIAL'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'lina-3d/Lina.blend'))

for pieces in groups.values():
    bpy.ops.object.select_all(action='DESELECT')
    for piece in pieces:
        piece.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    if len(pieces) > 1:
        bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.object.name = bpy.context.object.data.materials[0].name


def export(filename):
    bpy.ops.export_scene.gltf(filepath=str(assets/filename), export_yup=True,
                             export_animations=True, export_animation_mode='ACTIONS',
                             export_image_format='JPEG', export_jpeg_quality=82,
                             export_frame_range=True, export_optimize_animation_size=True,
                             export_draco_mesh_compression_enable=True,
                             export_draco_mesh_compression_level=6)


export('lina.glb')
for item in rig.children:
    modifier = item.modifiers.new('Mobile mesh', 'DECIMATE')
    modifier.ratio = .43
    bpy.context.view_layer.objects.active = item
    bpy.ops.object.modifier_apply(modifier=modifier.name)
export('lina-mobile.glb')
