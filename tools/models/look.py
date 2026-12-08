# Blender: imports a GLB and renders it from a few angles, to look at it.
import bpy, sys, math, os
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
# Frame: bounds of all meshes.
lo = Vector((1e9, 1e9, 1e9)); hi = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for corner in o.bound_box:
        w = o.matrix_world @ Vector(corner)
        lo = Vector((min(lo.x, w.x), min(lo.y, w.y), min(lo.z, w.z))); hi = Vector((max(hi.x, w.x), max(hi.y, w.y), max(hi.z, w.z)))
centre = (lo + hi) / 2; size = max(hi - lo)
print('bounds', lo, hi)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 512
world = bpy.data.worlds.new('w'); world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.05, 0.06, 1)
scene.world = world
key = bpy.data.lights.new('key', 'AREA'); key.energy = 600; key.size = size * 2
k = bpy.data.objects.new('key', key); scene.collection.objects.link(k)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
for name, angle in [('front', 0), ('three', 45), ('side', 90), ('back', 180)]:
    a = math.radians(angle)
    # glTF Y-up becomes Blender Z-up: the picture faces -Y in Blender.
    cam.location = centre + Vector((math.sin(a) * size * 2.2, -math.cos(a) * size * 2.2, size * .2))
    cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
    k.location = cam.location + Vector((size, -size * .5, size * 1.5))
    k.rotation_euler = (centre - k.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out, f'look-{name}.png')
    bpy.ops.render.render(write_still=True)
