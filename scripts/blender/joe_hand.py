"""
Builds public/models/joe_hand.glb: the hand holding the phone at the end of the Ship chapter
(/2026-final, sections/hero/BubbleTraveler — HAND_URL).

Run inside Blender (Scripting tab, or the Blender MCP execute tool). It removes its own BX_* / JoeHand / JoeNails
objects first, so it can be re-run after tweaking the numbers.

Units: device units / 100 (phone 1.76 x 0.26 x 3.44, centred on the origin, screen facing -Y).
The glTF export is Y-up, so in three.js the file lands as +Y up / +Z = screen front and is scaled by 100.

Style (Joe's references, 2026-12-13): low-poly / faceted, like a polygonal hand model. Box modelling: each piece is a
cube with a one-segment chamfer (no Subdivision), fingertips tapered. three.js draws it with flatShading, a dark line on
every facet edge (EdgesGeometry) and a dark silhouette outline pushed along the (smooth) normals.
Pose: four fingers (three boxes each: behind the phone, around the left edge, on the screen pointing up-right) pressed
together with a nail plate on each tip; broad palm on the right wrapping the edge, thumb along the right edge;
boxy forearm to the bottom-right. Objects: JoeHand (skin) + JoeNails.
"""
import bpy
from mathutils import Vector, Matrix

OUT = r"C:\Users\Windows11\joe-pattarapon-git\public\models\joe_hand.glb"

for o in list(bpy.data.objects):
    if o.name.startswith(('HM_', 'JoeHand', 'JoeNail', 'BX_')):
        bpy.data.objects.remove(o, do_unlink=True)

parts = []


def finish(o, bev, sub=0):
    bv = o.modifiers.new('bev', 'BEVEL')
    bv.width = bev
    bv.segments = 1  # one chamfer = a facet
    bv.limit_method = 'NONE'
    if sub:
        s = o.modifiers.new('sub', 'SUBSURF')
        s.levels = sub
        s.render_levels = sub


def taper(o, ky, kz):
    """Shrink the far end (local +X) of a unit cube: fingertips narrower than the joint."""
    for v in o.data.vertices:
        if v.co.x > 0:
            v.co.y *= ky
            v.co.z *= kz


def box_seg(name, a, b, width, thick, axis_pt, over=0.1, bev=0.06, sub=0, tip=None):
    """Box from a to b: local X along a->b, local Y = 'up' (away from the curl axis point), local Z = width."""
    a = Vector(a); b = Vector(b); d = b - a; x = d.normalized()
    mid = (a + b) / 2
    up = mid - Vector(axis_pt)
    up = (up - x * up.dot(x)).normalized()
    z = x.cross(up).normalized()
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = name
    if tip:
        taper(o, *tip)
    o.matrix_world = Matrix.Translation(mid) @ Matrix((x, up, z)).transposed().to_4x4() @ Matrix.Diagonal((d.length + over, thick, width, 1))
    finish(o, bev, sub)
    parts.append(o)
    return o, x, up, z


def box_c(name, c, size, bev=0.08, sub=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    finish(o, bev, sub)
    parts.append(o)
    return o


# palm behind the phone, broad palm mass right of the phone (lower half), thumb along the right edge
box_c('BX_palm', (0.35, 0.47, -0.8), (1.6, 0.46, 1.9), bev=0.16)
box_c('BX_thenar', (1.02, 0.16, -0.8), (0.56, 0.8, 1.5), bev=0.24)
box_c('BX_palmR', (1.12, 0.3, -1.05), (0.85, 0.7, 1.25), bev=0.24)
box_seg('BX_thumb', (1.02, 0.08, -0.3), (0.97, -0.1, 0.8), 0.42, 0.36, (0.6, 0.1, 0.25), over=0.24, bev=0.1, tip=(0.85, 0.8))
# wrist + forearm: boxy prism to the bottom-right
box_seg('BX_wrist', (0.7, 0.48, -1.55), (1.4, 0.65, -2.2), 1.1, 0.82, (0.7, 2.0, -1.0), over=0.5, bev=0.16)
box_seg('BX_arm', (1.3, 0.62, -2.1), (3.9, 1.15, -4.8), 1.3, 0.98, (2.6, 3.0, -3.4), over=0.3, bev=0.16)

# fingers: z of the finger, length of the tip segment on the screen
FING = {'I': (0.05, 0.62), 'M': (-0.38, 0.78), 'R': (-0.81, 0.72), 'P': (-1.21, 0.56)}
nails = []
for k, (z0, L) in FING.items():
    w = 0.42 if k != 'P' else 0.37
    axis = (-0.72, 0.0, z0)  # the finger curls around this line near the left edge
    K = (-0.3, 0.46, z0 - 0.14)   # knuckle, behind the phone
    P = (-1.14, 0.12, z0 - 0.05)  # middle joint, outside the left edge
    D = (-0.96, -0.38, z0)        # last joint, on the screen at the edge
    T = Vector(D) + Vector((0.9, 0, 0.42)).normalized() * L
    T.y = -0.33
    box_seg('BX_' + k + '1', K, P, w, 0.34, axis, over=0.2, bev=0.1)
    box_seg('BX_' + k + '2', P, D, w * 0.98, 0.33, axis, over=0.18, bev=0.1)
    o, x, up, zz = box_seg('BX_' + k + '3', D, T, w * 0.9, 0.29, (T.x, 0.3, T.z), over=0.1, bev=0.08, tip=(0.82, 0.8))
    c = T - x * 0.13 + up * (0.29 / 2 + 0.006)
    bpy.ops.mesh.primitive_cube_add(size=1)
    n = bpy.context.active_object
    n.name = 'BX_nail_' + k
    n.matrix_world = Matrix.Translation(c) @ Matrix((x, up, zz)).transposed().to_4x4() @ Matrix.Diagonal((0.24, 0.03, w * 0.6, 1))
    finish(n, 0.06, 0)
    nails.append(n)


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    # bake the object transform into the vertices: three.js reads the geometry only
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    return o


hand = join(parts, 'JoeHand')
nm = join(nails, 'JoeNails')
bpy.ops.object.select_all(action='DESELECT')
hand.select_set(True)
nm.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_yup=True,
                          export_apply=True, export_normals=True, export_materials='NONE', export_texcoords=False)
print(len(hand.data.polygons), '+', len(nm.data.polygons), 'faces ->', OUT)
