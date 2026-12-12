# Builds every model for the tiny planet and exports one GLB plus the planet texture.
# Run: blender -b -P blender/build.py -- <outdir>
import bpy, math, random, sys, os
from mathutils import Vector, Matrix, Quaternion
args = sys.argv[sys.argv.index('--')+1:]
OUT = os.path.abspath(args[0])
os.makedirs(OUT, exist_ok=True)
random.seed(11)
R = 14.0; N = 8; pi = math.pi
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = True
    scn.cycles.device = 'GPU'
except Exception as e: print('gpu', e)
scn.world = bpy.data.worlds.new('w')

C = dict(grass='#8ed36b', grass2='#74c25a', path='#f8e2b4', water='#69c8ec', trunk='#9c6646', leaf='#4db061', leaf2='#86cc4f',
  leaf3='#2c9c7c', coral='#ff6f5f', red='#ee4b45', yellow='#ffc93c', blue='#3f7ff2', navy='#26346e', pink='#ffa3bd', cream='#fff0d6',
  white='#fffaf1', orange='#ff9440', wood='#d99a5f', wood2='#b87845', grey='#aab4c8', dark='#2b2d42', mint='#9fe3cf', sky='#bfe6fb',
  bun='#eaa14f', patty='#7a4128', lettuce='#7ccb4a', cheese='#ffc53a', tomato='#f2584a', stone='#c9cfdb', road='#5d6685', brick='#e88a63')

def lin(h):
    v = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    return [c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in v]

MATS = {}
def mat(c):
    """flat paint whose shaded creases are baked in later through an ambient occlusion node"""
    if c in MATS: return MATS[c]
    m = bpy.data.materials.new(c); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 24; ao.inputs['Distance'].default_value = 1.7
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    col = lin(C.get(c, c)); sh = [a*b for a, b in zip(col, (.36, .30, .50))]
    mx.inputs[6].default_value = (*sh, 1); mx.inputs[7].default_value = (*col, 1)
    em = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(ao.outputs['AO'], mx.inputs[0]); nt.links.new(mx.outputs[2], em.inputs[0]); nt.links.new(em.outputs[0], o.inputs[0])
    m.diffuse_color = (*col, 1); MATS[c] = m; return m

def sel(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def soft(o):
    for p in o.data.polygons: p.use_smooth = True
    o.data.use_auto_smooth = True; o.data.auto_smooth_angle = .9

def fin(o, c, bevel=0, seg=3, sub=0):
    o.data.materials.clear(); o.data.materials.append(mat(c))
    soft(o)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .6
    if sub:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    bpy.context.view_layer.update(); sel(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if o.modifiers:
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
        soft(o)
    return o

def box(s, at, c, bevel=.08, rot=(0, 0, 0), seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot); o = bpy.context.object; o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return fin(o, c, bevel=min(bevel, min(s)*.48), seg=seg)

def cyl(r, h, at, c, r2=None, bevel=.05, rot=(0, 0, 0), v=28):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=at, rotation=rot)
    return fin(bpy.context.object, c, bevel=min(bevel, h*.45, r*.45))

def ball(r, at, c, s=(1, 1, 1), seg=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(6, seg//2), radius=r, location=at, rotation=rot); o = bpy.context.object; o.scale = s
    return fin(o, c)

def ring(r, t, at, c, rot=(0, 0, 0), seg=40, ms=14):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=t, major_segments=seg, minor_segments=ms, location=at, rotation=rot)
    return fin(bpy.context.object, c)

def tube(pts, r, c, res=6):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True; cu.resolution_u = res
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for b, p in zip(sp.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('t', cu); scn.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    o = bpy.data.objects.new('t', me); scn.collection.objects.link(o); return fin(o, c)

def raw(vs, fs, at=(0, 0, 0), rot=(0, 0, 0), weld=False):
    me = bpy.data.meshes.new('r'); me.from_pydata(vs, [], fs); me.validate()
    o = bpy.data.objects.new('r', me); scn.collection.objects.link(o); o.location = at; o.rotation_euler = rot
    sel(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    if weld: bpy.ops.mesh.remove_doubles(threshold=.0005)
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return o

def lathe(prof, c, at=(0, 0, 0), v=36, rot=(0, 0, 0), sub=0):
    vs, fs = [], []; k = len(prof)
    for i in range(v):
        a = 2*pi*i/v; vs += [(r*math.cos(a), r*math.sin(a), z) for r, z in prof]
    for i in range(v):
        for j in range(k-1):
            a, b = i*k+j, ((i+1) % v)*k+j; fs.append((a, b, b+1, a+1))
    return fin(raw(vs, fs, at, rot, True), c, sub=sub)

def prism(pts, h, at, c, bevel=.05, rot=(0, 0, 0)):
    n = len(pts); vs = [(x, -h/2, z) for x, z in pts]+[(x, h/2, z) for x, z in pts]
    fs = [tuple(range(n)), tuple(range(2*n-1, n-1, -1))]+[(i, i+n, (i+1) % n+n, (i+1) % n) for i in range(n)]
    return fin(raw(vs, fs, at, rot), c, bevel=bevel)

def join(os_, name, pivot=(0, 0, 0)):
    sel(os_[0])
    for o in os_: o.select_set(True)
    if len(os_) > 1: bpy.ops.object.join()
    o = os_[0]; o.name = name; o.data.name = name; soft(o)
    o.data.transform(Matrix.Translation(-Vector(pivot))); o.location = pivot
    return o

STATIC, DYN, ST = [], [], []
for i in range(N):
    a = 2*pi*i/N
    e = bpy.data.objects.new(f'S{i}', None); scn.collection.objects.link(e)
    up = Vector((math.sin(a), 0, math.cos(a))); right = Vector((math.cos(a), 0, -math.sin(a)))
    m = Matrix((right, Vector((0, 1, 0)), up)).transposed().to_4x4(); m.translation = up*R; e.matrix_world = m; ST.append(e)

def put(o, i, x=0, y=0, dz=0, turn=0, dyn=False, level=False):
    """stand an object on the curved ground of stop i at (x along the path, y away from the camera)"""
    n = Vector((x, y, math.sqrt(R*R-x*x-y*y))).normalized()
    p = n*(R+dz)-Vector((0, 0, R))
    q = Quaternion() if level else Vector((0, 0, 1)).rotation_difference(n)
    q = q @ Quaternion((0, 0, 1), turn)
    piv = Vector(o.location)
    o.parent = ST[i]; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q; o.location = p+q @ piv
    (DYN if dyn else STATIC).append(o); return o

def child(o, parent, loc, rot=(0, 0, 0)):
    o.parent = parent; o.location = loc; o.rotation_euler = rot; DYN.append(o); return o

# ---------- scenery ----------
def tree(k=0, s=1):
    c = ['leaf', 'leaf2', 'leaf3'][k % 3]
    if k % 4 == 3:
        ps = [cyl(.13*s, .6*s, (0, 0, .3*s), 'trunk'), cyl(.75*s, .95*s, (0, 0, .95*s), 'leaf3', r2=.28*s, bevel=.16*s), cyl(.55*s, .95*s, (0, 0, 1.6*s), 'leaf3', r2=.05*s, bevel=.1*s)]
    else:
        ps = [cyl(.15*s, 1.0*s, (0, 0, .5*s), 'trunk', r2=.1*s), ball(.72*s, (0, 0, 1.5*s), c, (1, 1, .95)), ball(.45*s, (.48*s, -.1*s, 1.22*s), c), ball(.42*s, (-.45*s, .05*s, 1.3*s), c)]
    return join(ps, 'tree')
def bush(s=1, c='leaf'): return join([ball(.4*s, (0, 0, .2*s), c), ball(.3*s, (.36*s, -.05*s, .14*s), c), ball(.28*s, (-.34*s, 0, .13*s), c)], 'bush')
def flower(c):
    ps = [cyl(.025, .34, (0, 0, .17), 'leaf', v=8, bevel=0)]
    ps += [ball(.075, (.095*math.cos(k*2*pi/5), -.02, .37+.095*math.sin(k*2*pi/5)), c, seg=8) for k in range(5)]
    return join(ps+[ball(.06, (0, -.06, .37), 'yellow' if c != 'yellow' else 'orange', seg=8)], 'flower')
def rock(s=1): return join([ball(.36*s, (0, 0, .1*s), 'stone', (1.2, .9, .75), 12), ball(.22*s, (.36*s, -.08*s, .05*s), 'stone', (1, 1, .8), 10)], 'rock')
def house(w, c, roof):
    ps = [box((w, 1.3, 1.5), (0, 0, .75), c, .1), prism([(-w/2-.2, 1.42), (w/2+.2, 1.42), (0, 2.35)], 1.6, (0, 0, 0), roof, .08),
          box((.42, .1, .78), (-w*.22, -.66, .42), 'wood2', .05), ball(.035, (-w*.22+.13, -.73, .42), 'yellow', seg=8),
          box((.5, .08, .46), (w*.22, -.66, .88), 'sky', .04), box((.6, .12, .08), (w*.22, -.68, .62), 'white', .03), box((.06, .1, .46), (w*.22, -.67, .88), 'white', .01),
          cyl(.13, .6, (w*.28, .2, 2.15), 'brick')]
    return join(ps, 'house')
def lamp():
    return join([cyl(.16, .12, (0, 0, .06), 'navy'), cyl(.05, 2.0, (0, 0, 1.0), 'navy', bevel=.01, v=12), tube([(0, 0, 1.95), (.15, 0, 2.25), (.42, 0, 2.25)], .045, 'navy'),
                 cyl(.2, .16, (.45, 0, 2.17), 'navy', r2=.08), ball(.12, (.45, 0, 2.08), 'yellow', (1, 1, .7), 12)], 'lamp')
def fence(n=5):
    return join([box((.13, .07, .62), (k*.3, 0, .28), 'white', .04) for k in range(n)]+[box((n*.3, .05, .08), ((n-1)*.15, .04, z), 'white', .02) for z in (.2, .42)], 'fence')

hc = [('cream', 'coral'), ('sky', 'navy'), ('pink', 'blue'), ('mint', 'orange'), ('yellow', 'leaf3'), ('white', 'red'), ('brick', 'navy'), ('cream', 'blue')]
half = pi*R/N
for i in range(N):
    k = i*3
    for x, y, s in [(half-.2, 2.2, 1.15), (half+1.2, 3.8, 1.3), (half-1.7, 4.4, 1.45), (-3.1, 5.2, 1.2), (.4, 6.3, 1.5), (3.0, 6.0, 1.15), (half+.9, .5, .85)]:
        put(tree(k, s*random.uniform(.9, 1.1)), i, x, y, -.05, random.random()*6); k += 1
    put(house(1.9+.2*(i % 2), *hc[i]), i, half+.3, 5.9, -.1, random.uniform(-.2, .2))
    if i % 2 == 0: put(house(1.7, *hc[(i+3) % 8]), i, -1.6, 7.4, -.1, .2)
    put(lamp(), i, half-.9, -.55, 0, pi)
    for x, y in [(half+.3, -3.0), (-1.9, -3.4), (2.6, -3.6), (half-1.0, 1.2)]:
        if not (i in (2, 5) and x == half+.3): put(bush(random.uniform(.7, 1.1), random.choice(['leaf', 'leaf2', 'leaf3'])), i, x, y)
    put(rock(random.uniform(.7, 1.1)), i, half+1.6, -3.1, 0, random.random()*6); put(rock(.6), i, .6, -4.3, 0, 1)
    for _ in range(12):
        x = random.uniform(-half+1.8, half-1.8); y = random.uniform(-4.6, -2.65)
        put(flower(random.choice(['white', 'yellow', 'pink', 'coral', 'white'])), i, x, y, -.02, random.uniform(-.6, .6))
    for _ in range(6):
        put(tree(random.randrange(4), random.uniform(1, 1.5)), i, random.uniform(-half, half), random.uniform(8.2, 10.8), -.05)
    for _ in range(7):
        x = random.uniform(-half, half); put(tree(random.randrange(4), random.uniform(.8, 1.4)), i, x, -random.uniform(6.6, 11.3), -.05, random.random()*6)
    if i % 2: put(house(1.8, *hc[(i+2) % 8]), i, 1.0, -7.4, -.1, 0)
    else: put(rock(1.8), i, -1, -7, 0)

# ---------- the face of the planet, seen from the front at the start ----------
taken = [(-3.3, 3.7, 3.0), (3.6, 3.4, .1)]
def cap(o, X, Z, turn=0, dz=0, room=.8):
    y = -math.sqrt(R*R-X*X-Z*Z); taken.append((X, Z, room))
    return put(o, 0 if Z >= 0 else 4, X if Z >= 0 else -X, y, dz, turn)
for (X, Z, tn), (w, r) in zip([(2.0, 5.2, .3), (5.0, 4.9, -.4), (2.3, 1.7, .2), (5.4, 1.9, -.2), (0, -.2, 0)], [('cream', 'coral'), ('sky', 'navy'), ('pink', 'blue'), ('yellow', 'leaf3'), ('white', 'red')]): cap(house(1.7, w, r), X, Z, tn, -.06, 1.35)
def sheep():
    return join([ball(.3, (0, 0, .36), 'white', (1.3, 1, 1), 14), ball(.17, (.26, 0, .48), 'white', seg=10), ball(.17, (-.26, 0, .46), 'white', seg=10), ball(.15, (.46, 0, .46), 'navy', (1.2, .85, 1), 12)]+[cyl(.05, .22, (x, y, .1), 'navy', v=8, bevel=0) for x in (-.18, .18) for y in (-.12, .12)], 'sheep')
for X, Z in [(-.4, 6.9), (.6, 7.4), (.1, 6.0), (-1.3, 7.6), (-6.6, .2), (-5.9, -.7)]: cap(sheep(), X, Z, random.random()*6, 0, .6)
def peg(c): return join([lathe([(0, 0), (.24, .02), (.3, .2), (.27, .46), (.16, .68), (0, .74)], c, v=14)], 'peg')
for k, (X, Z) in enumerate([(3.6, 3.5), (3.1, 3.2), (3.9, 2.9), (-.4, 3.4), (-.5, 2.7), (-3.0, .6), (6.9, 3.3), (1.0, 3.3)]): cap(peg(['coral', 'yellow', 'blue', 'mint', 'pink', 'orange', 'white', 'yellow'][k]), X, Z, 0, 0, .5)
cap(join([lathe([(0, 0), (.5, .02), (.62, .28), (.56, .3), (.45, .1), (0, .08)], 'coral', v=20), cyl(.035, 1.5, (0, 0, .8), 'wood2', v=8, bevel=0), prism([(.06, .35), (.75, .4), (.06, 1.5)], .04, (0, 0, 0), 'white', .01), prism([(-.06, .4), (-.5, .45), (-.06, 1.2)], .04, (0, 0, 0), 'yellow', .01)], 'boat'), -3.3, 3.7, .4)
n = 0
while n < 34:
    a, q = random.random()*2*pi, 8.6*math.sqrt(random.random()); X, Z = q*math.cos(a), q*math.sin(a); s = random.uniform(.7, 1.25)
    if any((X-x)**2+(Z-z)**2 < (r_+.75*s)**2 for x, z, r_ in taken): continue
    cap(tree(random.randrange(4), s) if n < 26 else bush(1.2*s, random.choice(['leaf', 'leaf2'])), X, Z, random.random()*6, -.05, .7*s); n += 1
n = 0
while n < 30:
    a, q = random.random()*2*pi, 9*math.sqrt(random.random()); X, Z = q*math.cos(a), q*math.sin(a)
    if any((X-x)**2+(Z-z)**2 < (r_+.2)**2 for x, z, r_ in taken): continue
    cap(flower(random.choice(['white', 'yellow', 'pink', 'coral'])), X, Z, random.random()*6, -.02, .3); n += 1
print('scenery ok')

# ---------- stop 0: sleep ----------
bed = [box((3.0, 1.7, .34), (0, 0, .42), 'wood', .08), box((.2, 1.84, 1.35), (1.55, 0, .7), 'wood', .09), box((.18, 1.84, .8), (-1.55, 0, .45), 'wood', .09), box((2.9, 1.62, .34), (0, 0, .72), 'white', .14, seg=4)]
bed += [cyl(.1, .3, (x, y, .14), 'wood2') for x in (-1.4, 1.4) for y in (-.72, .72)]+[box((.62, 1.15, .28), (1.08, 0, .98), 'white', .13, (0, .12, 0), 5)]
put(join(bed, 'bed'), 0, .3, .4, 0, 0, level=True)
bl = [box((1.95, 1.78, .42), (-.42, 0, .86), 'blue', .17, seg=6), box((.34, 1.8, .46), (.47, 0, .87), 'sky', .16, seg=5)]
bl += [ball(.11, (-1.1+.48*a, -.4+b*.8, 1.065), 'yellow', (1, 1, .2), 10) for a in range(3) for b in range(2)]+[ball(.11, (-.86+.48*a, 0, 1.065), 'yellow', (1, 1, .2), 10) for a in range(2)]+[ball(.1, (-1.1+.48*a, -.885, .86), 'yellow', (1, .2, 1), 10) for a in range(3)]
bl += [ball(.6, (-.28, 0, .88), 'blue', (1.45, 1.08, 1), 28)]
put(join(bl, 'blanket'), 0, .3, .4, 0, 0, level=True)
rug = join([cyl(2.6, .07, (0, 0, .02), 'pink', bevel=.03, v=48), cyl(2.1, .075, (0, 0, .03), 'cream', bevel=.02, v=48)], 'rug'); rug.data.transform(Matrix.Diagonal((1.1, .55, 1, 1))); put(rug, 0, .3, .5, .02, 0)
clock = [cyl(.78, .5, (0, 0, 1.06), 'coral', bevel=.14, rot=(pi/2, 0, 0), v=48), cyl(.63, .1, (0, -.25, 1.06), 'white', bevel=.03, rot=(pi/2, 0, 0), v=48)]
clock += [box((.05, .04, .13) if k % 3 else (.08, .04, .18), (.5*math.sin(k*pi/6), -.31, 1.06+.5*math.cos(k*pi/6)), 'navy', .015, (0, k*pi/6, 0)) for k in range(12)]
clock += [tube([(sx*.42, 0, .5), (sx*.58, 0, .06)], .085, 'navy') for sx in (-1, 1)]
clock = put(join(clock, 'clock'), 0, -2.75, -.1, 0, .25, dyn=True)
for nm, sx in (('bellL', -1), ('bellR', 1)):
    child(join([ball(.3, (0, 0, 0), 'yellow', (1, 1, .8)), cyl(.05, .16, (0, 0, -.2), 'navy'), ball(.06, (0, 0, .25), 'navy', seg=10)], nm), clock, (sx*.46, 0, 1.9), (0, sx*.6, 0))
for nm, l, w, y in (('handH', .3, .085, -.34), ('handM', .46, .06, -.37)):
    child(join([box((w, .04, l), (0, 0, l/2-.03), 'navy', .02), ball(.07, (0, 0, 0), 'coral', (1, .5, 1), 12)], nm), clock, (0, y, 1.06))
fr = [box((1.35, .62, 2.5), (0, .32, 1.3), 'mint', .12, seg=5)]+[box(s, p, 'mint', .06) for s, p in (((.1, .62, 2.4), (-.62, -.1, 1.3)), ((.1, .62, 2.4), (.62, -.1, 1.3)), ((1.3, .62, .12), (0, -.1, .12)), ((1.3, .62, .12), (0, -.1, 1.66)), ((1.35, .62, .12), (0, -.1, 2.49)))]
fr += [box((1.14, .06, 1.4), (0, .0, .9), 'white', .01)]+[box((1.14, .42, .05), (0, -.18, z), 'sky', .01) for z in (.6, 1.1)]+[cyl(.1, .1, (x, .1, .05), 'navy') for x in (-.5, .5)]
fr = put(join(fr, 'fridge'), 0, 3.5, .75, 0, -.28, dyn=True)
fd = child(join([box((1.33, .16, 1.5), (.665, 0, .75), 'mint', .075), box((.08, .1, .55), (1.12, -.13, .95), 'white', .035), box((.3, .03, .24), (.5, -.09, 1.0), 'yellow', .01, (0, .12, 0)), ball(.05, (.5, -.11, 1.1), 'coral', seg=8)], 'fridgeDoor'), fr, (-.665, -.5, .12))
child(join([box((1.33, .16, .86), (0, 0, 0), 'mint', .075), box((.08, .1, .34), (.45, -.13, -.1), 'white', .035)], 'fridgeTop'), fr, (0, -.5, 2.1))
child(join([box((.2, .2, .42), (-.35, -.2, 1.34), 'orange', .05), ball(.14, (0, -.2, 1.26), 'red', seg=14), ball(.14, (.28, -.2, 1.26), 'leaf2', seg=14), box((.5, .3, .18), (.1, -.2, .72), 'yellow', .05), ball(.15, (-.3, -.2, .77), 'coral', seg=14), box((.7, .3, .2), (0, -.2, .3), 'leaf', .06)], 'fridgeFood'), fr, (0, 0, 0))
put(join([box((.7, .6, .75), (0, 0, .4), 'wood', .07), box((.5, .05, .2), (0, -.31, .5), 'wood2', .03), cyl(.04, .4, (0, 0, .95), 'navy', v=10), cyl(.3, .34, (0, 0, 1.25), 'yellow', r2=.18, bevel=.04)], 'stand'), 0, 2.4, 1.3, 0, 0)

# ---------- stop 1: street ----------
def wheel(x, y, z, r=.24): return [cyl(r, .18, (x, y, z), 'dark', rot=(pi/2, 0, 0), bevel=.05), cyl(r*.5, .2, (x, y, z), 'white', rot=(pi/2, 0, 0), bevel=.03)]
def burger(s, nm):
    ps = [cyl(1.0, .24, (0, 0, .12), 'bun', bevel=.1), cyl(1.08, .22, (0, 0, .34), 'patty', bevel=.1), box((1.62, 1.62, .06), (0, 0, .48), 'cheese', .02, (0, 0, .5)), cyl(1.0, .12, (0, 0, .57), 'tomato'),
          lathe([(0, 0), (1.1, 0), (1.2, .06), (1.1, .12), (0, .12)], 'lettuce', (0, 0, .62)), ball(1.04, (0, 0, .76), 'bun', (1, 1, .62))]
    for k in range(13):
        a, q = k*1.3, .3+.62*((k*7) % 10)/10
        ps.append(ball(.06, (.9*q*math.cos(a), .9*q*math.sin(a), .76+.645*math.sqrt(1-(.865*q)**2)), 'cream', (1.2, .8, .5), 8))
    o = join(ps, nm); o.data.transform(Matrix.Scale(s, 4)); return o
put(join([box((2.3, 1.5, 1.2), (0, 0, .6), 'red', .12), box((1.7, .1, .6), (0, -.74, .86), 'dark', .04), box((2.0, .5, .1), (0, -.9, .52), 'white', .04), box((2.5, 1.7, .16), (0, 0, 1.75), 'white', .07)]+[cyl(.06, .6, (x, -.68, 1.45), 'white', v=10) for x in (-1.0, 1.0)]+[box((2.2, .1, .5), (0, .3, 1.45), 'cream', .02)], 'burgerStand'), 1, 3.6, 1.3, 0, -.2)
put(burger(.62, 'standBurger'), 1, 3.6, 1.3, 1.82, -.2, dyn=True)
gro = [box((2.5, 1.7, 1.95), (0, .1, .97), 'cream', .1), box((2.64, 1.84, .2), (0, .1, 1.98), 'leaf3', .07), box((.62, .08, 1.15), (.72, -.76, .62), 'leaf3', .04), box((.46, .1, .7), (.72, -.77, .8), 'sky', .03), box((1.2, .08, .7), (-.45, -.76, .95), 'sky', .04), box((1.5, .16, .44), (0, -.82, 2.3), 'leaf3', .1)]
for k in range(8): gro.append(box((.315, .75, .07), (-1.1+k*.315, -1.05, 1.5), 'leaf' if k % 2 else 'white', .03, (.42, 0, 0)))
for x, c1 in ((-.95, 'red'), (-.4, 'orange'), (.12, 'leaf2')):
    gro.append(box((.48, .4, .26), (x, -1.12, .36), 'wood', .03)); gro += [ball(.095, (x+dx, -1.12+dy, .51), c1, seg=10) for dx in (-.13, .02, .15) for dy in (-.1, .08)]
gro += [ball(.13, (x, -.93, 2.3), c, (1, .5, 1), 12) for x, c in ((-.3, 'red'), (.3, 'orange'), (0, 'yellow'))]
put(join(gro, 'bGrocery'), 1, .7, 1.7, 0, .05, dyn=True)
walk = []
for k in range(5):
    t = tree([0, 1, 0, 2, 1][k], .82); a = (k-2)*1.75/R
    t.data.transform(Matrix.Translation((R*math.sin(a), .1, R*math.cos(a)-R)) @ Matrix.Rotation(a, 4, 'Y')); walk.append(t)
    if k < 4:
        if k % 2: bb = join([box((.72, .3, .09), (0, 0, .34), 'wood', .03), box((.72, .06, .24), (0, .16, .58), 'wood', .03)]+[box((.07, .26, .34), (x, 0, .17), 'navy', .02) for x in (-.26, .26)], 'x')
        else: bb = join([ball(.2, (x, 0, z), c, seg=12) for x, z, c in ((0, .14, 'coral'), (.3, .12, 'pink'), (-.3, .12, 'yellow'))]+[box((1, .4, .16), (0, 0, .05), 'wood2', .04)], 'x')
        a = (k-1.5)*1.75/R; bb.data.transform(Matrix.Translation((R*math.sin(a), .0, R*math.cos(a)-R)) @ Matrix.Rotation(a, 4, 'Y')); walk.append(bb)
put(join(walk, 'bWalk'), 1, .3, -.35, 0, 0, dyn=True)
park = [tube(p, r, 'yellow') for p, r in (([(-.55, 0, .02), (-.4, 0, 1.7)], .06), ([(-.4, 0, 1.7), (1.0, 0, 1.7)], .06), ([(1.15, 0, .02), (1.0, 0, 1.7)], .06), ([(-.4, .5, .02), (-.4, 0, 1.7)], .05), ([(1.0, .5, .02), (1.0, 0, 1.7)], .05))]
for x in (0, .6): park += [tube([(x-.13, 0, 1.7), (x-.13, -.06, .55)], .015, 'grey'), tube([(x+.13, 0, 1.7), (x+.13, -.06, .55)], .015, 'grey'), box((.38, .22, .06), (x, -.06, .54), 'coral', .025)]
park += [box((.6, .6, .08), (-1.5, .1, 1.25), 'blue', .03), tube([(-1.55, -.15, 1.28), (-1.75, -.6, .95), (-1.85, -1.1, .4), (-1.9, -1.45, .16)], .17, 'coral')]+[tube([(-1.5+a, .1+b, 0), (-1.5+a, .1+b, 1.75)], .045, 'yellow') for a in (-.26, .26) for b in (-.26, .26)]+[cyl(.5, .42, (-1.5, .1, 1.95), 'yellow', r2=.03, bevel=.04, v=4, rot=(0, 0, pi/4))]
put(join(park, 'bPark'), 1, -2.4, 1.9, 0, .12, dyn=True)
bus = [box((2.5, 1.0, 1.15), (0, 0, .86), 'yellow', .2, seg=5), box((2.3, 1.03, .42), (.02, 0, 1.08), 'sky', .05), box((2.52, 1.02, .1), (0, 0, .62), 'coral', .03)]+[box((.09, 1.05, .46), (x, 0, 1.08), 'yellow', .02) for x in (-.62, 0, .62)]
for x in (-.75, .78):
    for y in (-.45, .45): bus += wheel(x, y, .26)
bus += [ball(.09, (1.25, y, .6), 'white', (.5, 1, 1), 10) for y in (-.32, .32)]
put(join(bus, 'bBus'), 1, -2.7, -1.65, 0, 0, dyn=True)

# ---------- stop 2: lunch ----------
tab = [box((4.4, 2.1, .16), (0, 0, 1.0), 'wood', .06)]+[box((4.42, .07, .165), (0, y, 1.0), 'wood2', .01) for y in (-.52, 0, .52)]
tab += [tube([(x, -.8*s, .02), (x, .15*s, .95)], .075, 'wood2') for x in (-1.5, 1.5) for s in (1, -1)]+[box((4.2, .5, .1), (0, 1.5, .55), 'wood', .04)]+[box((.12, .4, .5), (x, 1.5, .26), 'wood2', .03) for x in (-1.5, 1.5)]
put(join(tab, 'table'), 2, .7, .55, 0, 0, level=True)
put(join([lathe([(0, 0), (.42, 0), (.66, .09), (.68, .11), (.42, .05), (0, .05)], 'white'), box((.6, .5, .1), (0, 0, .13), 'bun', .04), box((.64, .54, .04), (0, 0, .2), 'lettuce', .015), box((.6, .5, .05), (0, 0, .245), 'tomato', .02), box((.6, .5, .1), (0, 0, .32), 'bun', .04)], 'plate'), 2, -.95, .3, 1.07, .35, level=True)
put(join([ball(.2, (0, 0, .2), 'red', (1, 1, .92)), tube([(0, 0, .36), (.04, 0, .48)], .02, 'trunk'), ball(.09, (.12, 0, .46), 'leaf2', (1.3, .5, .5), 10)], 'apple'), 2, -.6, 1.2, 1.13, 0, level=True)
um = [cyl(.06, 3.3, (0, 0, 1.65), 'white', v=12)]
for k in range(8):
    a0 = k*pi/4; rows = [(.02, 3.5), (.7, 3.36), (1.35, 3.08), (1.85, 2.66)]; vs = []
    for r_, z in rows:
        for t in (0, .25, .5, .75, 1): a = a0+t*pi/4; vs.append((r_*math.cos(a), r_*math.sin(a), z-.06*math.sin(pi*t)*(r_/1.85)))
    o = bpy.data.objects.new('u', bpy.data.meshes.new('u')); o.data.from_pydata(vs, [], [(p*5+j, p*5+j+5, p*5+j+6, p*5+j+1) for p in range(3) for j in range(4)]); scn.collection.objects.link(o)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .06; um.append(fin(o, 'coral' if k % 2 else 'white'))
um.append(ball(.1, (0, 0, 3.52), 'yellow', seg=12)); put(join(um, 'umbrella'), 2, -2.1, 1.75, 0, 0, level=True)

# ---------- stop 3: work ----------
desk = [box((3.0, 1.3, .13), (0, 0, 1.06), 'wood', .05), box((.75, 1.1, .95), (1.05, 0, .5), 'white', .06), box((.12, 1.1, .98), (-1.35, 0, .5), 'white', .04)]+[box((.6, .05, .25), (1.05, -.56, z), 'sky', .03) for z in (.25, .53, .81)]+[box((.2, .05, .04), (1.05, -.6, z), 'navy', .015) for z in (.25, .53, .81)]
desk += [box((1.0, .65, .05), (-.15, .0, 1.15), 'grey', .02), box((1.0, .06, .68), (-.15, .36, 1.48), 'grey', .03, (-.2, 0, 0)), box((.88, .03, .56), (-.15, .325, 1.48), 'navy', .02, (-.2, 0, 0)), cyl(.12, .26, (-1.05, -.2, 1.25), 'coral'), ring(.08, .025, (-1.18, -.2, 1.25), 'coral', (pi/2, 0, 0), 20, 8)]
desk += [box((.48, .6, .035), (.9+random.uniform(-.04, .04), .1+random.uniform(-.03, .03), 1.15+k*.038), 'white', .005, (0, 0, random.uniform(-.2, .2))) for k in range(14)]
put(join(desk, 'desk'), 3, .9, .9, 0, 0, level=True)
put(join([box((.9, .85, .14), (0, 0, .6), 'coral', .06), box((.85, .14, .8), (0, .42, 1.12), 'coral', .06, (-.1, 0, 0)), cyl(.06, .4, (0, 0, .35), 'navy', v=10)]+[tube([(0, 0, .16), (.4*math.cos(k*2*pi/5), .4*math.sin(k*2*pi/5), .07)], .05, 'navy') for k in range(5)], 'chair'), 3, -1.5, 1.5, 0, 2.4)
put(join([cyl(.3, .5, (0, 0, .25), 'coral', r2=.38)]+[ball(.16, (.26*math.cos(q*1.05), .26*math.sin(q*1.05), .75+.14*(q % 3)), 'leaf3', (.6, .6, 2), 10, (-.5*math.sin(q*1.05), .5*math.cos(q*1.05), 0)) for q in range(6)]+[ball(.17, (0, 0, 1.05), 'leaf', (.7, .7, 2.1), 10)], 'plant'), 3, 3.3, .6, 0, 0)
put(join([box((1.0, .5, 2.4), (0, 0, 1.2), 'sky', .07)]+[box((.9, .4, .05), (0, -.1, z), 'white', .01) for z in (.5, 1.1, 1.7)]+[box((.1, .3, .4+.1*(k % 3)), (-.34+k*.13, -.16, z+.24), c, .02) for z in (.5, 1.1, 1.7) for k, c in enumerate(['coral', 'yellow', 'navy', 'leaf3', 'pink'])], 'shelf'), 3, 2.7, 2.4, 0, -.15)

# ---------- stop 4: move ----------
arch = [box((.5, .5, .2), (x, 0, .1), 'navy', .06) for x in (-1.6, 1.6)]+[cyl(.12, 2.7, (x, 0, 1.4), 'white', v=14) for x in (-1.6, 1.6)]+[box((3.7, .16, .72), (0, 0, 2.75), 'blue', .1)]
arch += [box((.28, .18, .14), (-1.54+k*.28, 0, 2.47+(0 if k % 2 else .14)), 'white', .01) for k in range(12)]
put(join(arch, 'arch'), 4, .9, -.55, 0, 0, level=True)
hoop = [cyl(.08, 2.9, (0, 0, 1.45), 'navy', v=12), box((1.3, .1, .9), (0, -.3, 2.75), 'white', .05), box((.5, .11, .36), (0, -.31, 2.65), 'coral', .02), tube([(0, 0, 2.6), (0, -.3, 2.6)], .05, 'navy'), ring(.28, .035, (0, -.65, 2.42), 'coral')]
hoop += [tube([(.26*math.cos(a), -.65+.26*math.sin(a), 2.4), (.16*math.cos(a+.3), -.65+.16*math.sin(a+.3), 2.02)], .012, 'white', 3) for a in [k*pi/4 for k in range(8)]]
put(join(hoop, 'hoop'), 4, 3.6, 1.2, 0, -.35)
put(join([box((1.6, .5, .1), (0, 0, .48), 'wood', .04), box((1.6, .08, .4), (0, .26, .86), 'wood', .04, (-.15, 0, 0))]+[box((.09, .46, .46), (x, 0, .23), 'navy', .03) for x in (-.6, .6)], 'bench'), 4, -2.1, .9, 0, .15)
put(join([ball(.24, (0, 0, .24), 'orange', seg=22)]+[ring(.242, .009, (0, 0, .24), 'patty', r_, 28, 6) for r_ in ((0, 0, 0), (pi/2, 0, 0), (0, pi/2, 0))], 'basketball', (0, 0, .24)), 4, 3.0, -.3, 0, 0, dyn=True)

PIV = {}
def part(os_, nm, piv, parent=None):
    o = join(os_, nm, piv); PIV[nm] = Vector(piv)
    if parent: o.parent = parent; o.location = Vector(piv)-PIV[parent.name]
    DYN.append(o); return o
dogB = part([ball(.36, (0, 0, .5), 'wood', (1.45, .9, .88)), box((.1, .5, .5), (.34, 0, .6), 'coral', .05, (0, .25, 0))], 'dog', (0, 0, 0))
part([ball(.3, (.62, 0, .9), 'wood', (1, .95, .95)), ball(.16, (.88, 0, .82), 'cream', (1.1, 1, .8), 16), ball(.065, (1.04, 0, .88), 'dark', seg=10), ball(.045, (.84, -.16, 1.0), 'dark', seg=10), ball(.045, (.84, .16, 1.0), 'dark', seg=10), ball(.15, (.52, -.28, .88), 'wood2', (.7, .4, 1.4), 14), ball(.15, (.52, .28, .88), 'wood2', (.7, .4, 1.4), 14)], 'dogHead', (.42, 0, .72), dogB)
part([tube([(-.46, 0, .62), (-.66, 0, .8), (-.7, 0, 1.02)], .065, 'wood2')], 'dogTail', (-.46, 0, .62), dogB)
for nm, x, y in (('dogL0', .3, -.18), ('dogL1', .3, .18), ('dogL2', -.3, -.18), ('dogL3', -.3, .18)): part([cyl(.095, .38, (x, y, .2), 'wood', v=14), ball(.11, (x+.04, y, .07), 'cream', (1.2, 1, .7), 12)], nm, (x, y, .38), dogB)

# ---------- stop 5: family ----------
pot = [lathe([(0, 0), (.72, 0), (.98, .95), (1.1, .95), (1.1, 1.2), (.9, 1.2), (.86, 1.02), (0, 1.02)], 'coral', v=48), cyl(.86, .06, (0, 0, 1.03), 'patty', v=40, bevel=.02)]+[ball(.09, (.86*math.cos(k*pi/6), .86*math.sin(k*pi/6), .5), 'cream', seg=10) for k in range(12)]
put(join(pot, 'pot'), 5, 1.3, .5, 0, 0, level=True)
put(join([box((2.7, 1.9, .06), (0, 0, .02), 'white', .02)]+[box((.3, 1.9, .065), (-1.05+k*.6, 0, .022), 'coral', .01) for k in range(4)]+[box((.7, .5, .4), (.7, .4, .24), 'wood', .08), tube([(.4, .4, .42), (.7, .4, .72), (1.0, .4, .42)], .035, 'wood2'), ball(.14, (.3, -.4, .16), 'red', seg=12), ball(.14, (0, -.3, .16), 'leaf2', seg=12)], 'blanket2'), 5, -2.3, .8, .04, .1)
put(fence(6), 5, 2.9, 1.8, 0, -.1)

# ---------- stop 6: radio ----------
rad = [box((3.2, 1.15, 1.95), (0, 0, 1.2), 'coral', .24, seg=6), box((2.94, .1, 1.68), (0, -.56, 1.2), 'cream', .05), cyl(.68, .12, (-.72, -.6, 1.14), 'navy', rot=(pi/2, 0, 0), v=40)]+[ring(r_, .035, (-.72, -.67, 1.14), 'grey', (pi/2, 0, 0), 40, 8) for r_ in (.2, .36, .52)]
rad += [box((1.12, .06, .34), (.74, -.62, 1.7), 'yellow', .03), box((.04, .04, .3), (.6, -.66, 1.7), 'red', .01)]+[box((.03, .03, .12), (.3+k*.13, -.65, 1.62), 'navy', .005) for k in range(8)]
rad += [tube([(-1.2, 0, 2.1), (-1.15, 0, 2.6), (0, 0, 2.72), (1.15, 0, 2.6), (1.2, 0, 2.1)], .09, 'navy')]+[cyl(.14, .16, (x, y, .1), 'navy') for x in (-1.2, 1.2) for y in (-.32, .32)]+[tube([(1.35, .3, 2.1), (2.2, .3, 3.7)], .03, 'grey'), ball(.09, (2.2, .3, 3.7), 'yellow', seg=12), cyl(.12, .1, (.3, -.62, .62), 'navy', rot=(pi/2, 0, 0))]
radio = put(join(rad, 'radio'), 6, 1.2, .85, 0, -.08, dyn=True, level=True)
child(join([cyl(.36, .26, (0, -.1, 0), 'navy', rot=(pi/2, 0, 0), v=36, bevel=.06), box((.08, .06, .28), (0, -.24, .16), 'yellow', .02)]+[box((.05, .2, .05), (.36*math.cos(k*pi/9), -.1, .36*math.sin(k*pi/9)), 'navy', .01, (0, -k*pi/9, 0)) for k in range(18)], 'knob'), radio, (.98, -.62, .98))
def snack(os_, nm): o = join(os_, nm); DYN.append(o); return o
b = burger(.42, 'fBurger'); b.data.transform(Matrix.Translation((0, 0, -.28))); DYN.append(b)
sp = [ring(.34, .17, (0, 0, 0), 'bun', (pi/2, 0, 0), 36, 18), ring(.34, .165, (0, -.045, 0), 'pink', (pi/2, 0, 0), 36, 18)]
for k in range(16): a = k*.39+random.random()*.2; r_ = .34+random.uniform(-.08, .08); sp.append(box((.09, .03, .03), (r_*math.cos(a), -.205, r_*math.sin(a)), random.choice(['white', 'yellow', 'blue', 'leaf2']), .012, (0, random.random()*3, 0)))
snack(sp, 'fDonut')
snack([prism([(-.26, -.4), (.26, -.4), (.34, .22), (-.34, .22)], .3, (0, 0, 0), 'red', .04), ball(.12, (0, -.15, -.1), 'yellow', (1, .3, 1), 14)]+[box((.075, .075, .62+.12*math.sin(k*2.1)), (-.24+(k % 5)*.12, -.07+.14*(k//5), .24), 'yellow', .015, (0, (-.24+(k % 5)*.12)*.5, 0)) for k in range(10)], 'fFries')
snack([prism([(-.42, .32), (.42, .32), (0, -.5)], .09, (0, 0, 0), 'cheese', .03), tube([(-.46, 0, .34), (0, 0, .42), (.46, 0, .34)], .095, 'bun')]+[cyl(.1, .05, (x, -.05, z), 'tomato', rot=(pi/2, 0, 0), bevel=.015, v=18) for x, z in ((-.16, .16), (.15, .1), (0, -.16))], 'fPizza')
snack([cyl(.001, .62, (0, 0, -.28), 'bun', r2=.25, bevel=0, v=24), ball(.28, (0, 0, .12), 'pink'), ball(.24, (0, 0, .42), 'cream'), ball(.08, (0, 0, .68), 'red', seg=12)], 'fIce')
snack([cyl(.2, .3, (0, 0, -.2), 'blue', r2=.3, bevel=.02, v=20), ball(.33, (0, 0, .05), 'cream', (1, 1, .62)), ball(.23, (0, 0, .24), 'cream', (1, 1, .65)), ball(.12, (0, 0, .4), 'cream', (1, 1, .9), 14), ball(.075, (0, 0, .53), 'red', seg=12)], 'fCake')

# ---------- stop 7: the five percent ----------
put(join([box((2.5, 2.0, .34), (0, 0, .22), 'navy', .15, seg=5), box((2.26, 1.76, .08), (0, 0, .42), 'mint', .05)]+[cyl(.12, .1, (x, y, .05), 'dark') for x in (-1, 1) for y in (-.7, .7)], 'scale'), 7, -.1, .4, 0, 0, level=True)
for k in range(3):
    l = [cyl(.28, .16, (0, 0, .08), 'navy'), cyl(.07, 1.75, (0, 0, .95), 'navy', v=12), cyl(.2, .1, (0, 0, 1.84), 'navy'), cyl(.36, .12, (0, 0, 2.6), 'navy', r2=.1, bevel=.03)]+[cyl(.022, .72, (.23*math.cos(q*pi/2+.78), .23*math.sin(q*pi/2+.78), 2.24), 'navy', v=6, bevel=0) for q in range(4)]
    put(join(l, f'post{k}'), 7, 1.95+k*1.0, .5+.3*k, 0, 0)
put(join([box((1.2, .5, .1), (0, 0, .45), 'wood', .04)]+[box((.09, .46, .42), (x, 0, .21), 'navy', .03) for x in (-.45, .45)], 'stool'), 7, -3.1, .8, 0, .2)

# ---------- walker, crowd, cloud ----------
prof = [(0, .30), (.30, .31), (.45, .40), (.535, .58), (.545, .78), (.50, 1.0), (.42, 1.2), (.30, 1.37), (.15, 1.46), (0, 1.48)]
W = lathe(prof, 'white', v=24, sub=1); W.data.transform(Matrix.Diagonal((1, .88, 1, 1))); W = part([W], 'wBody', (0, 0, .3))
part([ball(.066, (-.155, -.43, 1.09), 'dark', (1, .6, 1.25), 14)], 'wEyeL', (-.155, -.43, 1.09), W)
part([ball(.066, (.155, -.43, 1.09), 'dark', (1, .6, 1.25), 14)], 'wEyeR', (.155, -.43, 1.09), W)
part([ball(.02, (-.137, -.466, 1.125), 'white', seg=8), ball(.02, (.173, -.466, 1.125), 'white', seg=8)], 'wShine', (0, -.44, 1.12), W)
part([ball(.075, (-.27, -.385, .965), 'coral', (1.1, .4, .7), 12), ball(.075, (.27, -.385, .965), 'coral', (1.1, .4, .7), 12)], 'wCheeks', (0, -.4, .96), W)
part([tube([(-.085, -.455, .975), (0, -.468, .93), (.085, -.455, .975)], .02, 'dark', 6)], 'wMouth', (0, -.46, .95), W)
part([tube([(0, 0, 1.45), (.02, 0, 1.6), (.1, 0, 1.7)], .022, 'leaf', 5), ball(.1, (.18, 0, 1.74), 'leaf2', (1.2, .45, .6), 12, (0, -.3, 0)), ball(.085, (-.02, 0, 1.73), 'leaf2', (1.2, .45, .6), 12, (0, .5, 0))], 'wSprout', (0, 0, 1.45), W)
for nm, s in (('wArmL', -1), ('wArmR', 1)): part([tube([(s*.46, 0, .86), (s*.6, -.02, .66), (s*.63, -.05, .46)], .088, 'white', 5)], nm, (s*.46, 0, .86), W)
for nm, s in (('wLegL', -1), ('wLegR', 1)): part([cyl(.12, .3, (s*.2, 0, .26), 'white', v=16), ball(.15, (s*.2, -.07, .09), 'navy', (1, 1.45, .62), 16)], nm, (s*.2, 0, .38))
part([lathe([(0, 0), (.40, .02), (.52, .3), (.49, .72), (.36, 1.05), (.18, 1.2), (0, 1.22)], 'white', v=16)], 'cBody', (0, 0, 0))
part([ball(.06, (-.15, -.44, .82), 'dark', (1, .6, 1.25), 8), ball(.06, (.15, -.44, .82), 'dark', (1, .6, 1.25), 8)], 'cEyes', (0, 0, 0))
DYN.append(join([ball(.7, (0, 0, 0), 'white'), ball(.52, (.75, 0, -.12), 'white'), ball(.5, (-.72, 0, -.14), 'white'), ball(.45, (.3, -.2, .34), 'white'), ball(.32, (1.2, 0, -.25), 'white'), ball(.3, (-1.15, 0, -.28), 'white')], 'cloud'))
print('objects ok', len(STATIC), len(DYN))

# ---------- planet ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=80, radius=R, rotation=(pi/2, 0, 0)); pl = bpy.context.object; pl.name = 'planet'
bpy.ops.object.transform_apply(rotation=True)
for p in pl.data.polygons: p.use_smooth = True
uv = pl.data.uv_layers.active.data
for p in pl.data.polygons:
    us = []
    for li in p.loop_indices:
        v = pl.data.vertices[pl.data.loops[li].vertex_index].co; us.append([li, (math.atan2(v.x, v.z)/(2*pi)) % 1, .5+.5*(v.y/R), abs(v.x)+abs(v.z) < 1e-3])
    good = [q[1] for q in us if not q[3]]
    if max(good)-min(good) > .5:
        for q in us:
            if q[1] < .5: q[1] += 1
        good = [q[1] for q in us if not q[3]]
    for li, u, v, pole in us: uv[li].uv = (sum(good)/len(good) if pole else u, v)
m = bpy.data.materials.new('planet'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); nn = nt.nodes.new; ln = nt.links.new
co = nn('ShaderNodeNewGeometry'); sep = nn('ShaderNodeSeparateXYZ'); ln(co.outputs['Position'], sep.inputs[0])
def mth(op, a, b=None, clamp=False):
    q = nn('ShaderNodeMath'); q.operation = op; q.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): q.inputs[i].default_value = v
        else: ln(v, q.inputs[i])
    return q.outputs[0]
def mixc(f, a, b):
    q = nn('ShaderNodeMix'); q.data_type = 'RGBA'; ln(f, q.inputs[0])
    for i, v in ((6, a), (7, b)):
        if isinstance(v, str): q.inputs[i].default_value = (*lin(C.get(v, v)), 1)
        else: ln(v, q.inputs[i])
    return q.outputs[2]
def noise(sc_, det=1):
    q = nn('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = sc_; q.inputs['Detail'].default_value = det; ln(co.outputs['Position'], q.inputs['Vector']); return q.outputs['Fac']
def step(v, e, w=.012): return mth('MULTIPLY', mth('SUBTRACT', v, e-w/2), 1/w, True)
def inv(v): return mth('SUBTRACT', 1.0, v)
g = mixc(step(noise(.28), .52), 'grass', 'grass2'); g = mixc(step(noise(1.1), .66), g, '#9bdc78')
wob = mth('MULTIPLY', mth('SUBTRACT', noise(.55), .5), .55)
dist = mth('ABSOLUTE', mth('ADD', mth('ADD', sep.outputs['Y'], 1.65), wob))
g = mixc(inv(step(dist, .86, .05)), g, '#e9c98d'); g = mixc(inv(step(dist, .76, .05)), g, 'path')
g = mixc(mth('MULTIPLY', step(noise(6), .68, .05), inv(step(dist, .7, .05))), g, '#efd29b')
for st, y, r_ in ((2.5, -4.5, 1.55), (5.5, -4.4, 1.6), (math.atan2(-3.3, 3.7)*N/(2*pi), -math.sqrt(R*R-3.3**2-3.7**2), 2.45)):
    a = 2*pi*st/N; q = math.sqrt(R*R-y*y); vd = nn('ShaderNodeVectorMath'); vd.operation = 'DISTANCE'; ln(co.outputs['Position'], vd.inputs[0]); vd.inputs[1].default_value = (q*math.sin(a), y, q*math.cos(a))
    dd = mth('ADD', vd.outputs['Value'], mth('MULTIPLY', mth('SUBTRACT', noise(.6), .5), 1.6))
    g = mixc(inv(step(dd, r_+.2, .05)), g, 'path'); g = mixc(inv(step(dd, r_, .05)), g, 'water'); g = mixc(inv(step(dd, r_-.45, .05)), g, '#58b9e4')
# a little lane looping round the village
vv = nn('ShaderNodeVectorMath'); vv.operation = 'DISTANCE'; ln(co.outputs['Position'], vv.inputs[0]); vv.inputs[1].default_value = (3.7, -math.sqrt(R*R-3.7**2-3.3**2), 3.3)
lane = mth('ABSOLUTE', mth('SUBTRACT', mth('ADD', vv.outputs['Value'], mth('MULTIPLY', mth('SUBTRACT', noise(.7), .5), .7)), 3.15))
g = mixc(inv(step(lane, .4, .05)), g, '#e9c98d'); g = mixc(inv(step(lane, .32, .05)), g, 'path')
ao = nn('ShaderNodeAmbientOcclusion'); ao.samples = 32; ao.inputs['Distance'].default_value = 1.8
sh = nn('ShaderNodeMix'); sh.data_type = 'RGBA'; sh.blend_type = 'MULTIPLY'; sh.inputs[0].default_value = 1; ln(g, sh.inputs[6]); sh.inputs[7].default_value = (.36, .34, .5, 1)
em = nn('ShaderNodeEmission'); ln(mixc(ao.outputs['AO'], sh.outputs[2], g), em.inputs[0]); o_ = nn('ShaderNodeOutputMaterial'); ln(em.outputs[0], o_.inputs[0])
img = bpy.data.images.new('planet', 8192, 2048); ti = nn('ShaderNodeTexImage'); ti.image = img; nt.nodes.active = ti
pl.data.materials.clear(); pl.data.materials.append(m)

# ---------- bake ----------
scn.cycles.samples = 24; scn.render.bake.margin = 8; scn.view_settings.view_transform = 'Standard'
for o in DYN: o.hide_render = True
sel(pl); bpy.ops.object.bake(type='EMIT'); img.filepath_raw = OUT+'/planet.png'; img.file_format = 'PNG'; img.save(); print('planet baked')
bpy.context.view_layer.update(); merged = []
groups = [[o for o in STATIC if o.parent == ST[i]] for i in range(N)]
for i, os_ in enumerate(groups):
    for o in os_:
        mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.rotation_mode = 'XYZ'; o.matrix_world = Matrix()
    bpy.context.view_layer.update(); o = join(os_, f'scene{i}'); o.data.transform(ST[i].matrix_world.inverted()); o.parent = ST[i]; merged.append(o)
bpy.context.view_layer.update()
def bakev(o):
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
    sel(o); bpy.ops.object.bake(type='EMIT', target='VERTEX_COLORS')
for o in merged: bakev(o)
for o in DYN: o.hide_render = False
loose = [o for o in DYN if o.parent is None]; home = {}
for k, o in enumerate(loose): home[o.name] = o.location.copy(); o.location = home[o.name]+Vector((200+k*8, 0, 0))
fd.rotation_euler = (0, 0, -2.1); bpy.context.view_layer.update()
for o in DYN: bakev(o)
for o in loose: o.location = home[o.name]
fd.rotation_euler = (0, 0, 0)
vm = bpy.data.materials.new('paint')
for o in merged+DYN:
    o.data.materials.clear(); o.data.materials.append(vm)
    for nm in [u.name for u in o.data.uv_layers]: o.data.uv_layers.remove(o.data.uv_layers[nm])
print('objects baked', len(DYN), sum(len(o.data.polygons) for o in merged+DYN), 'faces')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT+'/world.glb', export_format='GLB', export_yup=True, export_colors=True, export_materials='PLACEHOLDER', export_animations=False, export_cameras=False, export_lights=False)
print('exported')
