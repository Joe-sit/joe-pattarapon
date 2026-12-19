"""
Open low-poly hand (Joe's reference: "polygonal hand model with faceted geometry and beige skin tone", 2026-12-13).
Stand-alone study in Blender, before posing it around the phone (see joe_hand.py for the posed version).

Run inside Blender. Removes its own LP_* objects first. Palm faces -Y (front view looks along +Y).
Coordinates come from the reference image: P(px, py) maps image pixels to Blender X/Z (1 unit = 100 px).

Palm: custom faceted mesh laid out from the reference (band under the fingers with the crease, centre facets,
raised thenar pad bottom-right, heel bottom-left), flat back, side walls. Thickness 0.72 (front at y ~ 0, back at +0.72).
Fingers / thumb / wrist: chains of 8-sided rings (rectangle with chamfered corners), centred at the palm's mid depth;
fingers = base -> two pinched joint rings -> tip chamfer; thumb grows out of the thenar.
Facet lines: Freestyle (crease angle 177 deg + edge marks on the joint rings) in dark brown.
"""
import bpy
import bmesh
import math
from mathutils import Vector

for o in list(bpy.data.objects):
    if o.name.startswith('LP_'):
        bpy.data.objects.remove(o, do_unlink=True)

DEPTH = Vector((0, 1, 0))
RIGHT = Vector((1, 0, 0))
BACK = 1.9    # palm thickness scale (3D turnaround: chunky — wrist ~0.68 as deep as it is wide, palm base thicker)
YC = 0.62     # finger / thumb centre depth (palm mid depth at the finger roots)
YW = 0.95     # wrist / collar centre depth (palm mid depth at the heel)
PINCH = 0.93  # joint ring size vs the finger there (one ring per joint = one line)
LEAN = 0.28   # how far a finger leans back (toward the back of the hand), as a share of its length
FL = 1.0      # finger length vs the 2D reference (3D turnaround: bigger palm, shorter fingers)

mat = bpy.data.materials.get('LP_skin') or bpy.data.materials.new('LP_skin')
mat.use_nodes = True
bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Base Color'].default_value = (0.86, 0.5, 0.36, 1)
bsdf.inputs['Roughness'].default_value = 0.9


SX = 1.12  # widen the whole hand around x = 470 px (3D turnaround: palm wider vs the finger width)


SY = 0.83  # squash the palm height below the finger roots (turnaround back view: palm ~1.58x wider than tall)


def X(px):
    return ((px - 470) * SX + 470 - 512) / 100


def Z(py):
    if py > 408:
        py = 408 + (py - 408) * SY
    return (1000 - py) / 100


def Pf(px, py, bulge=0.0):
    """Palm front point: image pixel -> Blender, bulge = how far it comes toward the viewer."""
    return Vector((X(px), -bulge, Z(py)))


def P(px, py):
    """Point on the finger/thumb centre plane."""
    return Vector((X(px), YC, Z(py)))


def flat(me):
    me.polygons.foreach_set('use_smooth', [False] * len(me.polygons))


# ---------------- palm ----------------
# top edge rises between the fingers = webbing (Joe: fingers must connect to the palm, not sit on its edge)
O = [(185, 492, 0), (290, 396, .05), (413, 372, .05), (545, 374, .05), (658, 432, 0), (664, 545, .02), (770, 688, .04),
     (650, 800, 0), (600, 832, -.12), (450, 842, -.12), (300, 832, -.12), (215, 770, 0), (188, 640, 0), (186, 525, 0)]
# deeper bulges (Joe: match the reference): raised thenar + centre so each facet catches the light differently
# cupped palm (3D turnaround): rims raised (finger-root pads, hypothenar, heel, big thenar), centre dips
I = [(300, 520, .36), (480, 486, .34), (600, 530, .38), (330, 612, .46), (468, 640, .16), (565, 600, .5), (640, 700, .88),
     (470, 772, .58), (300, 722, .62)]
bm = bmesh.new()
o = [bm.verts.new(Pf(*p)) for p in O]
i = [bm.verts.new(Pf(*p)) for p in I]
# back: outline inset toward the palm centre (side walls slope = faceted sides) · back plates: knuckle ridge + centre raised
cx = sum(p[0] for p in O) / len(O)
cy = sum(p[1] for p in O) / len(O)
def back_y(py):
    """Palm thickness by height (3D turnaround): heel/thenar thick, thinning toward the finger roots."""
    return BACK * (0.62 + 0.62 * min(1.0, max(0.0, (py - 400) / 440)))


ob_ = [bm.verts.new(Pf(cx + (px - cx) * 0.9, cy + (py - cy) * 0.92) + Vector((0, back_y(py), 0))) for px, py, _ in O]
IB = [(300, 470, .22), (480, 450, .26), (610, 470, .22), (330, 612, .14), (468, 640, .18), (565, 600, .14), (622, 690, .08),
      (470, 772, .1), (300, 722, .1)]
ib = [bm.verts.new(Pf(cx + (px - cx) * 0.9, cy + (py - cy) * 0.92) + Vector((0, back_y(py) + b, 0))) for px, py, b in IB]


def F(*vs):
    bm.faces.new(vs)


F(o[0], o[1], i[0], o[13]); F(o[1], o[2], i[1], i[0]); F(o[2], o[3], i[1]); F(o[3], o[4], i[2], i[1]); F(o[4], o[5], i[2])
F(o[13], i[0], i[3], o[12])
F(i[0], i[1], i[4], i[3]); F(i[1], i[2], i[5], i[4]); F(i[2], o[5], o[6], i[5])
F(i[5], o[6], i[6]); F(i[4], i[5], i[6]); F(o[6], o[7], i[6]); F(i[6], o[7], o[8], i[7]); F(i[4], i[6], i[7])
F(i[3], i[4], i[7], i[8]); F(o[12], i[3], i[8], o[11]); F(o[11], i[8], o[10]); F(i[8], i[7], o[9], o[10]); F(i[7], o[8], o[9])
n = len(O)
for k in range(n):
    F(o[k], o[(k + 1) % n], ob_[(k + 1) % n], ob_[k])
# back plates: same layout as the front, on the back vertices
o, i = ob_, ib
F(o[0], o[1], i[0], o[13]); F(o[1], o[2], i[1], i[0]); F(o[2], o[3], i[1]); F(o[3], o[4], i[2], i[1]); F(o[4], o[5], i[2])
F(o[13], i[0], i[3], o[12])
F(i[0], i[1], i[4], i[3]); F(i[1], i[2], i[5], i[4]); F(i[2], o[5], o[6], i[5])
F(i[5], o[6], i[6]); F(i[4], i[5], i[6]); F(o[6], o[7], i[6]); F(i[6], o[7], o[8], i[7]); F(i[4], i[6], i[7])
F(i[3], i[4], i[7], i[8]); F(o[12], i[3], i[8], o[11]); F(o[11], i[8], o[10]); F(i[8], i[7], o[9], o[10]); F(i[7], o[8], o[9])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('LP_palm')
bm.to_mesh(me)
bm.free()
flat(me)
me.materials.append(mat)
bpy.context.collection.objects.link(bpy.data.objects.new('LP_palm', me))


# ---------------- ring chains ----------------
def oct_ring(bm, c, u, v, hw, hd, ch):
    pts = [(hw - ch, hd), (hw, hd - ch), (hw, -hd + ch), (hw - ch, -hd), (-hw + ch, -hd), (-hw, -hd + ch), (-hw, hd - ch), (-hw + ch, hd)]
    return [bm.verts.new(c + u * a + v * b) for a, b in pts]


def prism(name, rings, marks=()):
    """rings: (centre, u, v, half_width, half_depth, chamfer). marks: ring indices whose edge loop gets a Freestyle mark."""
    bm = bmesh.new()
    loops = [oct_ring(bm, *r) for r in rings]
    for a, b in zip(loops, loops[1:]):
        for k in range(8):
            bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]))
    bm.faces.new(list(reversed(loops[0])))
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    flat(me)
    if marks:
        at = me.attributes.new('freestyle_edge', 'BOOLEAN', 'EDGE')
        vals = []
        for e in me.edges:
            a, b = e.vertices
            vals.append(any(r * 8 <= a < r * 8 + 8 and r * 8 <= b < r * 8 + 8 for r in marks))
        at.data.foreach_set('value', vals)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def finger(name, base, tip, w, d, segs, taper=0.88, tipk=0.66):
    a = P(*base); b = P(*tip); ax = b - a; L = ax.length * FL; ax.normalize()
    u = ax.cross(DEPTH).normalized()
    rings = []

    def R(t, k, kd=1.0, ch=0.11):
        # fingers lean back and curl back toward the tip (side view of the turnaround)
        lean = LEAN * L * (0.35 * t + 0.65 * t * t)
        rings.append((a + ax * (L * t) + DEPTH * lean, u, DEPTH, w / 2 * k, d / 2 * k * kd, ch))
    # root sunk into the palm and wider than the finger: it flares into the palm instead of sitting on top
    rings.append((a - ax * 0.55, u, DEPTH, w / 2 * 1.14, d / 2 * 1.08, 0.16))
    R(0.0, 1.03)
    for s in segs:
        R(s, (1 - (1 - taper) * s) * PINCH)
    R(0.92, 1 - (1 - taper) * 0.92)
    R(1.0, taper * tipk, 0.85, 0.06)
    return prism('LP_' + name, rings, marks=(2, 3))


W = 1.06  # slimmer fingers with gaps (turnaround back view)
D = 0.96  # nearly square cross-section (3D ref)
finger('pinky', (236, 478), (150, 222), W * 0.92, D * 0.92, (0.31, 0.62))
finger('ring', (346, 425), (300, 104), W, D, (0.32, 0.64))
finger('middle', (480, 412), (476, 48), W * 1.02, D, (0.32, 0.64))
finger('index', (603, 424), (668, 104), W, D, (0.32, 0.64))


def ring_at(c, nxt, hw, hd, ch):
    ax = (nxt - c).normalized()
    return (c, ax.cross(DEPTH).normalized(), DEPTH, hw, hd, ch)


# thumb comes forward out of the palm plane (toward the palm side, -Y) as well as out to the right
FWD = Vector((0, -1, 0))
# turnaround back view: thumb leaves the heel and rises ~35 deg, finger-like (only ~1.2x a finger wide), long as the index
def TP(t, fwd):
    return P(650 + 240 * t, 752 - 236 * t) + FWD * fwd
A = TP(0, 0); B = TP(0.24, 0.1); C = TP(0.5, 0.26); Dp = TP(0.7, 0.36); E = TP(0.9, 0.42); T = TP(1.0, 0.44)
prism('LP_thumb', [
    ring_at(A, B, 0.92, 0.62, 0.2), ring_at(B, C, 0.74, 0.56, 0.17), ring_at(C, Dp, 0.66, 0.52, 0.15),
    ring_at(Dp, E, 0.62 * PINCH, 0.5 * PINCH, 0.13), ring_at(E, T, 0.58, 0.47, 0.12), ring_at(T, T + (T - E), 0.38, 0.32, 0.07),
], marks=(3,))

# wrist: octagonal prism (big chamfers)
WY = Vector((0, YW - YC, 0))
prism('LP_wrist', [(P(450, 1010) + WY, RIGHT, DEPTH, 1.45, 0.88, 0.44), (P(450, 822) + WY, RIGHT, DEPTH, 1.45, 0.88, 0.44)])
# collar between wrist and palm (turnaround: a slightly wider octagonal band)
prism('LP_collar', [(P(450, 840) + WY, RIGHT, DEPTH, 1.6, 1.0, 0.5), (P(450, 806) + WY, RIGHT, DEPTH, 1.56, 0.96, 0.48)])

# ---------------- facet lines ----------------
# palm + wrist: every designed edge is a facet line (bulged quads fold a little; a crease angle alone draws the folds too)
for nm in ('LP_palm', 'LP_wrist', 'LP_collar'):
    m = bpy.data.objects[nm].data
    at = m.attributes.get('freestyle_edge') or m.attributes.new('freestyle_edge', 'BOOLEAN', 'EDGE')
    at.data.foreach_set('value', [True] * len(m.edges))
sc = bpy.context.scene
sc.render.use_freestyle = True
vl = bpy.context.view_layer
vl.use_freestyle = True
fs = vl.freestyle_settings
fs.crease_angle = math.radians(166)  # real facet edges only; joints + palm facets come from edge marks
ls = fs.linesets[0] if fs.linesets else fs.linesets.new('LineSet')
ls.select_by_edge_types = True
ls.select_crease = True
ls.select_silhouette = True
ls.select_border = True
ls.select_edge_mark = True
ls.edge_type_combination = 'OR'
ls.linestyle.color = (0.16, 0.08, 0.06)
ls.linestyle.thickness = 2.0
print('low-poly hand built')
