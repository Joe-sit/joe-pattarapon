"""
Clay hand holding the phone (Joe's ref, 2026-12-13): left hand, palm behind the phone, thumb up along the left side,
index / middle / ring wrap the right edge with the pads on the screen, pinky tucked under, forearm out to the lower left.

Built in the PHONE's frame = the site's device frame / 100 (phone 1.76 x 3.44 x 0.26, x right, z up, screen faces -Y),
so the export drops straight into BubbleTraveler (HAND_M). Run in Blender with PH_phone present (camera matched to the ref).

Metaballs so palm, thumb and forearm melt together like clay; each finger is its own family (no mitten webbing),
then everything becomes one mesh: voxel remesh (fuses fingers into the palm) + smooth (soft joins).
"""
import bpy
from mathutils import Vector

K = 1 / 0.574  # metaball influence radius per unit of surface radius (threshold 0.6, stiffness 2)

for o in list(bpy.data.objects):
    if o.name.startswith('HM_'):
        bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.metaballs):
    if m.name.startswith('HM_') and m.users == 0:
        bpy.data.metaballs.remove(m)

ph = bpy.data.objects['PH_phone']
skin = bpy.data.materials.get('HM_skin') or bpy.data.materials.new('HM_skin')
skin.use_nodes = True
b = next(n for n in skin.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
b.inputs['Base Color'].default_value = (0.74, 0.44, 0.32, 1)
b.inputs['Roughness'].default_value = 0.75

fams = {}


def fam(name):
    if name not in fams:
        mb = bpy.data.metaballs.new('HM_' + name)
        mb.resolution = 0.06
        mb.render_resolution = 0.06
        ob = bpy.data.objects.new('HM_' + name, mb)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = ph
        fams[name] = mb
    return fams[name]


def seg(f, a, b, r):
    """Capsule from a to b, surface radius r."""
    a, b = Vector(a), Vector(b)
    e = fam(f).elements.new(type='CAPSULE')
    e.co = (a + b) / 2
    e.size_x = max((b - a).length / 2, 1e-3)
    e.rotation = Vector((1, 0, 0)).rotation_difference(b - a)
    e.radius = r * K


def blob(f, c, size, r):
    """Ellipsoid at c, half sizes (surface ~ r * size per axis)."""
    e = fam(f).elements.new(type='ELLIPSOID')
    e.co = c
    e.size_x, e.size_y, e.size_z = size
    e.radius = r * K


def chain(f, pts, rs):
    for i in range(len(pts) - 1):
        seg(f, pts[i], pts[i + 1], (rs[i] + rs[i + 1]) / 2)


# ---- palm: behind the phone's lower half, wide and soft; heel below the phone bottom ----
blob('body', (-0.35, 0.62, -1.35), (1.0, 0.42, 1.25), 1.0)
blob('body', (-0.2, 0.7, -2.35), (0.95, 0.5, 0.7), 1.0)
# ---- forearm: out to the lower left, wide ----
seg('body', (-0.35, 0.8, -2.6), (-1.05, 1.05, -5.3), 1.02)
# ---- thumb: thenar out of the palm, up along the left side, tip beside the left edge ----
blob('body', (-0.95, 0.5, -1.9), (0.75, 0.45, 0.8), 0.9)  # thenar
chain('body', [(-0.85, 0.5, -2.0), (-1.25, 0.32, -1.4), (-1.4, 0.18, -0.85), (-1.42, 0.1, -0.5)], [0.5, 0.4, 0.36, 0.34])

# ---- fingers: knuckle behind the phone -> out past the right edge -> wrap -> pad on the screen ----
FINGERS = (  # name, z at the edge, tip x on the screen, radius
    ('index', 0.0, 0.92, 0.3),
    ('middle', -0.62, 0.5, 0.31),
    ('ring', -1.22, 0.55, 0.29),
)
for name, z0, tx, r in FINGERS:
    chain(name, [(0.2, 0.62, z0 - 0.25), (1.05, 0.58, z0 - 0.08), (1.32, 0.08, z0), (tx, -0.36, z0 + 0.04)], [r, r, r * 0.97, r * 0.92])
chain('pinky', [(0.15, 0.62, -1.8), (0.9, 0.6, -1.78), (1.08, 0.3, -1.74)], [0.25, 0.24, 0.22])  # tucked, no pad on the screen

# ---- one mesh: metaballs -> mesh, join, voxel remesh, smooth ----
dg = bpy.context.evaluated_depsgraph_get()
parts = []
for name in fams:
    ob = bpy.data.objects['HM_' + name]
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    parts.append(me)
for name in list(fams):
    bpy.data.objects.remove(bpy.data.objects['HM_' + name], do_unlink=True)
    bpy.data.metaballs.remove(fams[name])
import bmesh
bm = bmesh.new()
for me in parts:
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
hand = bpy.data.meshes.new('HM_hand')
bm.to_mesh(hand)
bm.free()
ob = bpy.data.objects.new('HM_hand', hand)
bpy.context.scene.collection.objects.link(ob)
ob.parent = ph
hand.materials.append(skin)
rm = ob.modifiers.new('remesh', 'REMESH')
rm.mode = 'VOXEL'
rm.voxel_size = 0.035
sm = ob.modifiers.new('smooth', 'SMOOTH')
sm.factor = 0.6
sm.iterations = 6
dc = ob.modifiers.new('decimate', 'DECIMATE')
dc.ratio = 0.25
bpy.context.view_layer.objects.active = ob
for m in list(ob.modifiers):
    bpy.ops.object.modifier_apply(modifier=m.name)
hand.polygons.foreach_set('use_smooth', [True] * len(hand.polygons))
hand.update()
print('hand', len(hand.vertices), 'verts')
