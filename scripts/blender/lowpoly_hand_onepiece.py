"""
Open low-poly hand as ONE mesh (box-modelled), matching Joe's 7-view turnaround (2026-12-13).
Replaces the separate-prism build in lowpoly_hand.py: fingers, thumb and wrist are extruded out of the palm box,
so knuckles and webbing are continuous geometry instead of sticks pushed into a slab.

Run inside Blender. Removes its own LP_* objects first. Palm faces -Y, thumb on +X, fingers up +Z.

Turnaround notes this follows:
- palm fairly flat and thin, about as thick everywhere; detail comes from carved panel grooves, not bulges
- thenar: a mound at the thumb root that flows into a thick thumb, which leaves low (near the wrist), rises ~35 deg
  and is nearly as long as the index
- back of the hand: raised knuckle band + panels split by grooves
- fingers nearly straight in side view, only the tips tip back a little; light splay
- palm narrows toward an octagonal wrist
"""
import bpy
import bmesh
import math
from mathutils import Vector, Matrix

for o in list(bpy.data.objects):
    if o.name.startswith('LP_'):
        bpy.data.objects.remove(o, do_unlink=True)

mat = bpy.data.materials.get('LP_skin') or bpy.data.materials.new('LP_skin')
mat.use_nodes = True
bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Base Color'].default_value = (0.86, 0.5, 0.36, 1)
bsdf.inputs['Roughness'].default_value = 0.9

bm = bmesh.new()

# ---------------- palm box ----------------
# columns: pinky | web | ring | web | middle | web | index  (finger columns get extruded)
XS = [-2.2, -1.2, -1.08, -0.06, 0.06, 1.1, 1.22, 2.22]
FINGER_COLS = (0, 2, 4, 6)
ZS = [0.0, 1.05, 2.05, None]           # last row = knuckle line (arched, per x)
ROW_SX = [0.8, 0.95, 1.0, 1.0]         # palm narrows toward the wrist
TOP = {-2.2: 2.72, -1.2: 2.92, -1.08: 2.98, -0.06: 3.08, 0.06: 3.1, 1.1: 3.04, 1.22: 3.0, 2.22: 2.84}
HALF_D = [0.5, 0.47, 0.45, 0.43]       # half thickness per row (thin, near-uniform)


def row_z(iz, x):
    if ZS[iz] is None:
        return TOP[x]
    # crease lines run on a slant (thenar crease drops toward the thumb, heart line toward the index)
    if iz == 1:
        return ZS[iz] - 0.32 * x / 2.2
    if iz == 2:
        return ZS[iz] - 0.14 * x / 2.2
    return ZS[iz]


F = [[None] * len(XS) for _ in ZS]
B = [[None] * len(XS) for _ in ZS]
for iz in range(len(ZS)):
    for ix, x in enumerate(XS):
        z = row_z(iz, x)
        F[iz][ix] = bm.verts.new((x * ROW_SX[iz], -HALF_D[iz], z))
        B[iz][ix] = bm.verts.new((x * ROW_SX[iz], HALF_D[iz], z))

# shape the front: thenar mound (low, thumb side), hypothenar pad, slight cup in the centre
for iz in range(len(ZS)):
    for ix, x in enumerate(XS):
        v = F[iz][ix]
        if x > 1.0 and iz <= 1:
            v.co.y -= 0.4 if iz == 1 else 0.24
        elif x < -1.0 and iz <= 1:
            v.co.y -= 0.1
        elif iz == 2 and -1.0 < x < 1.0:
            v.co.y += 0.06
# back: knuckle band raised
for ix, x in enumerate(XS):
    B[3][ix].co.y += 0.08
    B[2][ix].co.y += 0.12

front, back, top, bottom = [], [], {}, []
nz, nx = len(ZS), len(XS)
for iz in range(nz - 1):
    for ix in range(nx - 1):
        front.append(bm.faces.new((F[iz][ix], F[iz][ix + 1], F[iz + 1][ix + 1], F[iz + 1][ix])))
        back.append(bm.faces.new((B[iz][ix + 1], B[iz][ix], B[iz + 1][ix], B[iz + 1][ix + 1])))
    bm.faces.new((F[iz][0], F[iz + 1][0], B[iz + 1][0], B[iz][0]))
    side = bm.faces.new((F[iz][-1], B[iz][-1], B[iz + 1][-1], F[iz + 1][-1]))
    if iz == 0:
        thumb_root = side
for ix in range(nx - 1):
    top[ix] = bm.faces.new((F[-1][ix], B[-1][ix], B[-1][ix + 1], F[-1][ix + 1]))
    bottom.append(bm.faces.new((F[0][ix], F[0][ix + 1], B[0][ix + 1], B[0][ix])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


# ---------------- extrusion chain ----------------
def chain(face, segs):
    """segs: (direction, length, scale_u, scale_v). Each step extrudes the face, moves it along the direction
    and turns it to face that way; scale is relative to the root face."""
    root_n = face.normal.copy()
    c = face.calc_center_median()
    q_prev = Matrix.Identity(3)
    s_prev = (1.0, 1.0)
    # root-local frame: u = first edge direction projected, v = n x u
    e = (face.verts[1].co - face.verts[0].co)
    u = (e - root_n * e.dot(root_n)).normalized()
    v = root_n.cross(u)
    frame = Matrix((u, v, root_n)).transposed()  # columns u, v, n
    loc = [((vt.co - c).dot(u), (vt.co - c).dot(v)) for vt in face.verts]
    for d, ln, su, sv in segs:
        d = Vector(d).normalized()
        ret = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.delete(bm, geom=[face], context='FACES')
        face = next(g for g in ret['geom'] if isinstance(g, bmesh.types.BMFace))
        q = root_n.rotation_difference(d).to_matrix()
        c = c + d * ln
        # new verts are in the same loop order as the old face
        for vert, (a, b) in zip(face.verts, loc):
            off = q @ (frame @ Vector((a * su, b * sv, 0)))
            vert.co = c + off
    return face


def ang(splay_deg, back_deg):
    """Finger direction: splay toward the thumb (+X) and lean toward the back (+Y), from +Z."""
    s, b = math.radians(splay_deg), math.radians(back_deg)
    return (math.sin(s) * math.cos(b), math.sin(b), math.cos(s) * math.cos(b))


# fingers: (column, length, splay deg)
for col, L, splay in ((0, 2.2, -13), (2, 2.75, -4), (4, 3.0, 1), (6, 2.7, 7)):
    chain(top[col], [
        (ang(splay, 0), L * 0.08, 0.98, 0.98),   # knuckle
        (ang(splay, 1), L * 0.36, 0.92, 0.9),    # first joint
        (ang(splay, 3), L * 0.28, 0.88, 0.86),   # second joint
        (ang(splay, 7), L * 0.2, 0.84, 0.82),
        (ang(splay, 12), L * 0.08, 0.5, 0.55),   # chamfered tip
    ])

# thumb: out of the low thumb-side face, ~35 deg up, a bit forward (-Y), thick then finger-like


def tdir(up_deg, fwd):
    a = math.radians(up_deg)
    return (math.cos(a), -fwd, math.sin(a))


chain(thumb_root, [
    # root face is short (the slanted thenar crease), so the thumb grows past it: ~1.2x a finger wide
    (tdir(20, 0.35), 0.55, 1.4, 1.05),    # thenar flows out
    (tdir(32, 0.3), 0.8, 1.32, 0.95),
    (tdir(36, 0.2), 0.85, 1.22, 0.88),    # joint
    (tdir(40, 0.12), 0.7, 1.12, 0.82),
    (tdir(44, 0.1), 0.16, 0.66, 0.5),     # tip
])

# wrist: palm bottom narrows, then an octagon-ish column (bevel gives the chamfers)
ret = bmesh.ops.extrude_face_region(bm, geom=bottom)
bmesh.ops.delete(bm, geom=bottom, context='FACES')
vs = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]
for vt in vs:
    vt.co.x *= 0.8
    vt.co.z -= 0.3
mid = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMFace)]
ret = bmesh.ops.extrude_face_region(bm, geom=mid)
bmesh.ops.delete(bm, geom=mid, context='FACES')
vs2 = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]
for vt in vs2:
    vt.co.z -= 1.3
# octagonal wrist: pull the outer columns' corners in (big chamfers)
xm = max(abs(vt.co.x) for vt in vs2)
for vt in vs + vs2:
    if abs(vt.co.x) > 0.7 * xm:
        vt.co.y *= 0.5

# panel grooves: a few big panels (not a waffle grid), each inset as a region so grooves run only between panels
def cells(lst, rows, cols):
    return [lst[r * (nx - 1) + c] for r in rows for c in cols if lst[r * (nx - 1) + c].is_valid]


panels = [
    cells(front, [2], range(7)),            # pad band under the fingers
    cells(front, [0, 1], [5, 6]),           # thenar
    cells(front, [0, 1], [2, 3, 4]),        # centre
    cells(front, [0, 1], [0, 1]),           # hypothenar
    cells(back, [2], range(7)),             # knuckle band
    cells(back, [0, 1], [0, 1, 2]),
    cells(back, [0, 1], [3, 4, 5, 6]),
]
for p in panels:
    bmesh.ops.inset_region(bm, faces=p, thickness=0.05, depth=-0.035)

bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('LP_hand')
bm.to_mesh(me)
bm.free()
me.polygons.foreach_set('use_smooth', [False] * len(me.polygons))
me.materials.append(mat)
ob = bpy.data.objects.new('LP_hand', me)
bpy.context.collection.objects.link(ob)

# chamfer every hard edge once (octagonal wrist, bevelled finger corners); thin bevel keeps it faceted
bv = ob.modifiers.new('bevel', 'BEVEL')
bv.width = 0.09
bv.segments = 1
bv.limit_method = 'ANGLE'
bv.angle_limit = math.radians(40)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.object.modifier_apply(modifier='bevel')
ob.location = (0, 0, 1.6)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
ob.select_set(False)
print('one-piece hand built', len(me.vertices), 'verts', len(me.polygons), 'faces')
