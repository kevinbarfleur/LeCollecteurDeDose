# Blender: turns the relief generated from the Vaal Orb picture into a whole orb for the site.
# 1. Keep the relief alone (drop loose debris), centre it, one unit wide.
# 2. Deepen it, cut away its flat back, close it with its mirror: faces on both sides.
# 3. Remesh into one clean watertight surface (the detailed version), then decimate a light one.
# 4. Project the picture from the front as its colour (the back sees it mirrored, as the icon).
# 5. Bake the fine relief of the detailed version into a normal map of the light one.
# 6. Export the light one as GLB, with its colour and normal maps.
import bpy, bmesh, sys, os, math
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, picture, out_dir = args[0], args[1], args[2]
TARGET_FACES = int(args[3]) if len(args) > 3 else 3200
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# ---- 1. One object, the biggest piece only ----
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.mesh.separate(type='LOOSE')
bpy.ops.object.mode_set(mode='OBJECT')
pieces = [o for o in bpy.context.scene.objects if o.type == 'MESH']
obj = max(pieces, key=lambda o: len(o.data.vertices))
for o in pieces:
    if o is not obj: bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)

# Centre and one unit wide (x); the picture faces -Y.
verts = obj.data.vertices
xs = [v.co.x for v in verts]; ys = [v.co.y for v in verts]; zs = [v.co.z for v in verts]
cx, cz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
width = max(xs) - min(xs)
for v in verts:
    v.co = Vector(((v.co.x - cx) / width, v.co.y / width, (v.co.z - cz) / width))
ys = [v.co.y for v in verts]
back = max(ys)

# ---- 2. Deeper relief, flat back removed, closed with its mirror ----
DEPTH = 2.1
for v in verts:
    v.co.y = back - (back - v.co.y) * DEPTH
# Its mirror, back to back, overlapping a hair so the two volumes fuse into one.
twin = obj.copy(); twin.data = obj.data.copy()
bpy.context.scene.collection.objects.link(twin)
for v in twin.data.vertices: v.co.y = 2 * back - v.co.y - .012
for v in twin.data.vertices: v.co.y -= back
for v in obj.data.vertices: v.co.y -= back
for p in twin.data.polygons: p.flip()
# A rounded core between the two halves: one full volume, not two masks back to back.
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1)
core = bpy.context.view_layer.objects.active
core.scale = (.43, .27, .39)
core.location = (0, 0, -.02)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True); twin.select_set(True); core.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active

# ---- 3. A clean watertight skin; the detailed and the light versions ----
remesh = obj.modifiers.new('remesh', 'REMESH')
remesh.mode = 'VOXEL'; remesh.voxel_size = .0045; remesh.adaptivity = 0
bpy.ops.object.modifier_apply(modifier='remesh')
smooth = obj.modifiers.new('smooth', 'SMOOTH'); smooth.factor = .5; smooth.iterations = 2
bpy.ops.object.modifier_apply(modifier='smooth')
high = obj
high.name = 'orb_high'
low = high.copy(); low.data = high.data.copy(); low.name = 'orb'
bpy.context.scene.collection.objects.link(low)
bpy.context.view_layer.objects.active = low
decimate = low.modifiers.new('decimate', 'DECIMATE')
decimate.ratio = min(1, TARGET_FACES / max(1, len(low.data.polygons)))
bpy.ops.object.select_all(action='DESELECT'); low.select_set(True)
bpy.ops.object.modifier_apply(modifier='decimate')
bpy.ops.object.shade_smooth()
print('faces high', len(high.data.polygons), 'low', len(low.data.polygons))

# ---- 4. UVs: the picture seen from the front (x, z), the same for the back ----
aspect = None
image = bpy.data.images.load(picture)
w, h = image.size
xs = [v.co.x for v in low.data.vertices]; zs = [v.co.z for v in low.data.vertices]
# The picture's own frame: one unit wide (as the model), h/w tall, centred.
half_w, half_h = .5, .5 * h / w
uv = low.data.uv_layers.new(name='UVMap')
for loop in low.data.loops:
    co = low.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = ((co.x + half_w) / (2 * half_w), (co.z + half_h) / (2 * half_h))

# Material: the picture as colour, a normal map to bake.
material = bpy.data.materials.new('vaal_orb'); material.use_nodes = True
nodes = material.node_tree.nodes; links = material.node_tree.links
bsdf = nodes['Principled BSDF']
tex = nodes.new('ShaderNodeTexImage'); tex.image = image
links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = .4
normal_image = bpy.data.images.new('vaal_orb_normal', 1024, 1024)
normal_image.colorspace_settings.name = 'Non-Color'
normal_tex = nodes.new('ShaderNodeTexImage'); normal_tex.image = normal_image
normal_map = nodes.new('ShaderNodeNormalMap')
low.data.materials.clear(); low.data.materials.append(material)

# ---- 5. Bake the fine relief of the detailed skin into the light one ----
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4
nodes.active = normal_tex
bpy.ops.object.select_all(action='DESELECT')
high.select_set(True); low.select_set(True)
bpy.context.view_layer.objects.active = low
bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=.02, max_ray_distance=.05, margin=8)
normal_path = os.path.join(out_dir, 'vaal-orb-normal.png')
normal_image.filepath_raw = normal_path; normal_image.file_format = 'PNG'; normal_image.save()
links.new(normal_tex.outputs['Color'], normal_map.inputs['Color'])
links.new(normal_map.outputs['Normal'], bsdf.inputs['Normal'])

# ---- 6. Export the light orb ----
bpy.data.objects.remove(high, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT'); low.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, 'vaal-orb.glb'), export_format='GLB', use_selection=True,
  export_apply=True, export_yup=True, export_image_format='AUTO', export_draco_mesh_compression_enable=False)
print('exported')
