"""Blender helpers: height fields as meshes, one material fed by point attributes, renders."""
import bpy, math, numpy as np
from mathutils import Vector


def reset(samples=160, size=(1000, 1000), transparent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('HIP', 'OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind; prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices: d.use = d.type == kind and 'Graphics' not in d.name.replace('Radeon(TM) Graphics', 'Graphics')
                s.cycles.device = 'GPU'; print('device', kind, [d.name for d in prefs.devices if d.use]); break
        except Exception as e: print('no', kind, str(e)[:80])
    s.cycles.samples = samples; s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = size; s.render.film_transparent = transparent
    s.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    return s


def world(color, strength):
    n = bpy.context.scene.world.node_tree.nodes
    bg = next((x for x in n if x.type == 'BACKGROUND'), None)
    if bg is None:
        t = bpy.context.scene.world.node_tree; bg = t.nodes.new('ShaderNodeBackground'); o = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(bg.outputs[0], o.inputs[0])
    bg.inputs[0].default_value = (*color, 1); bg.inputs[1].default_value = strength


def grid(name, P, attrs, material, wrap=False):
    """P: (n, m, 3) points; attrs: name -> (n, m) or (n, m, 3)."""
    n, m = P.shape[:2]
    idx = np.arange(n * m, dtype=np.int32).reshape(n, m)
    if wrap: idx = np.hstack([idx, idx[:, :1]])
    q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    return mesh(name, P.reshape(-1, 3), q, {k: v.reshape(n * m, -1) for k, v in attrs.items()}, material)


def mesh(name, V, Q, attrs, material, smooth=True):
    me = bpy.data.meshes.new(name); k = Q.shape[1]
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(Q.size); me.loops.foreach_set('vertex_index', Q.astype(np.int32).ravel())
    me.polygons.add(len(Q)); me.polygons.foreach_set('loop_start', np.arange(0, Q.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(Q), bool))
    for a, v in attrs.items():
        v = np.asarray(v, np.float32).reshape(len(V), -1)
        if v.shape[1] == 1:
            me.attributes.new(a, 'FLOAT', 'POINT').data.foreach_set('value', v.ravel())
        else:
            me.attributes.new(a, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.hstack([v[:, :3], np.ones((len(v), 1), np.float32)]).ravel())
    me.materials.append(material); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o


def attribute_material(name='surface', sheen=0, coat=0, sss=0):
    """Colour, metal, roughness and light of a surface, all from its points."""
    mt = bpy.data.materials.new(name); mt.use_nodes = True; t = mt.node_tree; b = t.nodes['Principled BSDF']
    def attr(n):
        a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = n; return a
    t.links.new(attr('col').outputs['Color'], b.inputs['Base Color'])
    t.links.new(attr('metal').outputs['Fac'], b.inputs['Metallic'])
    t.links.new(attr('rough').outputs['Fac'], b.inputs['Roughness'])
    e = attr('emit'); t.links.new(e.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Tint'].default_value = (1, .35, .3, 1); b.inputs['Sheen Roughness'].default_value = .35
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .18
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.12, .02, .01); b.inputs['Subsurface Scale'].default_value = .5
    return mt


def area(loc, target, size, power, color):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.size = size; l.color = color
    o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o); return o


def point(loc, power, color, radius=.1):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = radius
    o = bpy.data.objects.new('p', l); o.location = loc; bpy.context.collection.objects.link(o); return o


def camera(loc, target, lens=None, ortho=None):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    else: c.lens = lens
    bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; return o


def render(path, raw=False):
    s = bpy.context.scene; s.render.filepath = path; s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16' if raw else '8'
    s.view_settings.view_transform = 'Raw' if raw else s.view_settings.view_transform
    if raw: s.view_settings.look = 'None'; s.view_settings.exposure = 0; s.view_settings.gamma = 1
    bpy.ops.render.render(write_still=True)


def data_material(kind, near=0, far=1):
    """What the shaders of the site need to light the object again: its normals, its depth."""
    mt = bpy.data.materials.new(kind); mt.use_nodes = True; t = mt.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0], o.inputs[0])
    if kind == 'normal':
        g = t.nodes.new('ShaderNodeNewGeometry'); v = t.nodes.new('ShaderNodeVectorTransform'); v.vector_type = 'NORMAL'; v.convert_from = 'WORLD'; v.convert_to = 'CAMERA'
        m = t.nodes.new('ShaderNodeVectorMath'); m.operation = 'MULTIPLY_ADD'; m.inputs[1].default_value = (.5, .5, -.5); m.inputs[2].default_value = (.5, .5, .5)
        t.links.new(g.outputs['Normal'], v.inputs['Vector']); t.links.new(v.outputs[0], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0])
    elif kind == 'depth':
        c = t.nodes.new('ShaderNodeCameraData'); m = t.nodes.new('ShaderNodeMapRange'); m.inputs[1].default_value = far; m.inputs[2].default_value = near
        t.links.new(c.outputs['View Z Depth'], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0])
    elif kind == 'emit':
        a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'glow'; t.links.new(a.outputs['Color'], e.inputs[0])
    return mt


