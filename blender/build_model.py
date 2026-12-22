"""KLAK 75 Pro для промо: собирает .glb из исходного .blend.
Запуск: python blender/build_model.py исходник.blend выход.glb
Кейкапы и корпус построены заново (высокий профиль, корпус-галька).
Добавлено к исходной модели: полый свитч с разборным механизмом, пружина и контакты с shape key,
пластина с окнами, плата, стабилизаторы, полый корпус, аккумулятор."""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix
SRC, OUT = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=SRC, load_ui=False)
D, O, S = bpy.data, bpy.data.objects, bpy.context.scene
S.frame_set(1)
R = O['KLAK_75_Pro']
TILT = R.matrix_world.copy(); inv = TILT.inverted()      # наклон 6° и высоту на столе вернёт сайт
R.matrix_world = Matrix.Identity(4); O['Cable'].matrix_world = inv @ O['Cable'].matrix_world
bpy.context.view_layer.update()
PLATE_Z = -0.2          # верх пластины в координатах клавиатуры

def lin(h):
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c)
def mat(name, col, rough=.5, metal=0.):
    m = D.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m
M = dict(housing=mat('Housing', (.022, .025, .030), .42), top=mat('HousingTop', (.040, .045, .052), .36),
         stem=mat('Stem', lin('c8ff3d'), .38), jacket=mat('ClickJacket', (.80, .84, .88), .35), spring=mat('SpringSteel', (.72, .70, .64), .22, 1),
         copper=mat('Copper', (.90, .52, .24), .28, 1), plate=mat('PlateMetal', (.075, .082, .092), .42, 1), pcb=mat('PCBMask', (.02, .025, .022), .5),
         battery=mat('BatteryFoil', (.10, .11, .12), .45, .6), text=mat('PrintLight', (.55, .57, .58), .6), chip=mat('Chip', (.01, .01, .012), .35), solder=mat('Solder', (.6, .62, .64), .3, 1))

def link(o): S.collection.objects.link(o); return o
def activate(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply_mods(o):
    activate(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def box(name, c, s, m, bev=0, seg=2, taper=1):
    me = D.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        t = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * s[0] * t + c[0], v.co.y * s[1] * t + c[1], v.co.z * s[2] + c[2]))
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, profile=.5, affect='EDGES')
    bm.to_mesh(me); bm.free(); me.materials.append(m); return link(O.new(name, me))
def cyl(name, c, r, h, m, v=32, r2=None):
    me = D.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=v, radius1=r, radius2=r2 or r, depth=h, matrix=Matrix.Translation(c)); bm.to_mesh(me); bm.free()
    me.materials.append(m); return link(O.new(name, me))
def boolean(o, others, op='DIFFERENCE', selfcut=False):
    for t in others:
        k = o.modifiers.new('b', 'BOOLEAN'); k.object = t; k.operation = op; k.solver = 'EXACT'; k.use_self = selfcut
    apply_mods(o)
    for t in others: D.objects.remove(t)
    return o
def join(name, objs):
    activate(objs[0])
    for x in objs: x.select_set(True)
    bpy.ops.object.join(); o = bpy.context.object; o.name = name; o.data.name = name; return o
def smooth(o, angle=35):
    activate(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
def place(o, loc=(0, 0, 0)): o.parent = R; o.matrix_parent_inverse = Matrix(); o.location = loc; return o

# ---------- 1. клавиши: имена по event.code, цвет надписей маской ----------
K = O['Key_K']; K.animation_data_clear()
K.location = (O['Key_J'].location + O['Key_L'].location) / 2; K.rotation_euler = O['Key_J'].rotation_euler; K.scale = O['Key_J'].scale
CODES = {"'": 'Quote', ',': 'Comma', '-': 'Minus', '.': 'Period', '/': 'Slash', ';': 'Semicolon', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight',
         '\\': 'Backslash', '`': 'Backquote', 'alt': 'AltLeft', 'alt.001': 'AltRight', 'ctrl': 'ControlLeft', 'ctrl.001': 'ControlRight', 'shift': 'ShiftLeft', 'shift.001': 'ShiftRight',
         'backspace': 'Backspace', 'caps': 'CapsLock', 'del': 'Delete', 'end': 'End', 'enter': 'Enter', 'esc': 'Escape', 'fn': 'Fn', 'home': 'Home', 'pgdn': 'PageDown', 'pgup': 'PageUp',
         'space': 'Space', 'tab': 'Tab', 'win': 'MetaLeft', '←': 'ArrowLeft', '→': 'ArrowRight', '↑': 'ArrowUp', '↓': 'ArrowDown'}
def code(n):
    if n in CODES: return CODES[n]
    if n.startswith('F') and n[1:].isdigit(): return n
    return ('Digit' if n.isdigit() else 'Key') + n
keymat = D.materials.new('KeyPBT'); keymat.use_nodes = True
vc = keymat.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Mask'
keymat.node_tree.links.new(vc.outputs[0], next(n for n in keymat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'])

def outline(W, H, r, side, k=5):
    """Скруглённый прямоугольник с постоянным числом точек, чтобы кольца сшивались"""
    r = min(r, W / 2 - .01, H / 2 - .01); p = []
    cs = ((W/2-r, H/2-r, 0), (-W/2+r, H/2-r, 90), (-W/2+r, -H/2+r, 180), (W/2-r, -H/2+r, 270))
    at = lambda c, a: (c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)))
    for q, c in enumerate(cs):
        p += [at(c, c[2] + 90 * i / k) for i in range(k + 1)]
        e, n = at(c, c[2] + 90), at(cs[(q + 1) % 4], cs[(q + 1) % 4][2])
        p += [(e[0] + (n[0]-e[0]) * j / side[q % 2], e[1] + (n[1]-e[1]) * j / side[q % 2]) for j in range(1, side[q % 2])]
    return p
def loft(rings):
    v = [x for r in rings for x in r]; n = len(rings[0])
    f = [(i*n+j, i*n+(j+1) % n, (i+1)*n+(j+1) % n, (i+1)*n+j) for i in range(len(rings)-1) for j in range(n)]
    return v, f + [tuple(range(n))[::-1], tuple((len(rings)-1)*n + j for j in range(n))]

def cap_mesh(w, d, h, tilt, space):
    """Высокий кейкап со сферической выемкой: стенки, скругление, чаша сверху, полость снизу"""
    W1, D1, F, DISH = w - .60, d - .58, .13, .115
    side = (max(3, int(w / .30)), max(3, int(d / .30)))
    def top(x, y):
        z = h + tilt * y
        if space: return z - .09 * (y / (D1 / 2)) ** 2
        u = x / (W1 / 2) if w < 2 else max(0, (abs(x) - (W1 / 2 - .62)) / .62)
        q = y / (D1 / 2)
        return z - DISH * (1 - min(1, u*u) * .6 - min(1, q*q) * .4)
    R_ = []
    R_.append([Vector((x, y, h * .52)) for x, y in outline(W1 - .22, D1 - .22, .2, side)])
    R_.append([Vector((x, y, 0)) for x, y in outline(w - .28, d - .28, .1, side)])
    for t in (0, .05, .34, .66, .92):
        b = .035 * math.sin(math.pi * t); W, H = w + (W1 + F*.55 - w) * t + b, d + (D1 + F*.55 - d) * t + b
        R_.append([Vector((x, y, (top(x * W1 / W, y * D1 / H) - F) * t / .92)) for x, y in outline(W, H, .12 + .30 * t, side)])
    for a in (30, 62, 90):
        c = math.radians(a); i = F * (1 - math.cos(c)) * 1.2; W, H = W1 + F*.55 - i, D1 + F*.55 - i
        R_.append([Vector((x, y, top(x * W1 / W, y * D1 / H) - F + F * math.sin(c))) for x, y in outline(W, H, .42, side)])
    W0, H0 = W1 + F*.55 - F*1.2, D1 + F*.55 - F*1.2
    for t in (.80, .55, .28): R_.append([Vector((x*t, y*t, top(x*t, y*t))) for x, y in outline(W0, H0, .42, side)])
    v, f = loft(R_); me = D.meshes.new('cap'); me.from_pydata(v, [], f); me.update()
    for q in me.polygons: q.use_smooth = True
    return me

from mathutils.bvhtree import BVHTree
ROWS = [(.80, -.05), (.74, -.02), (.72, .02), (.80, .07), (.92, .12), (.94, .10)]   # высота и наклон ряда
for k in [o for o in O if o.type == 'MESH' and o.name.startswith('Key_')]:
    old = k.name[4:]; row = 5 if k.location.y >= 4 else max(0, round((k.location.y + 4.76) / 1.905))
    h, tilt = ROWS[row][0] * 1.28, ROWS[row][1]
    legs = sorted([c for c in k.children if c.type == 'MESH'], key=lambda c: c.name)
    coords = [[k.matrix_world.inverted() @ c.matrix_world @ v.co for v in c.data.vertices] for c in legs]
    k.data = cap_mesh(k.dimensions.x + .01, k.dimensions.y + .01, h, tilt, old == 'space')
    bvh = BVHTree.FromPolygons([v.co for v in k.data.vertices], [p.vertices for p in k.data.polygons])
    parts = [k]
    for i, (c, co) in enumerate(zip(legs, coords)):
        mx, my = sum(p.x for p in co) / len(co), sum(p.y for p in co) / len(co)
        wide = k.dimensions.x > 2
        nx = (math.copysign(k.dimensions.x / 2 - .9, mx) + (mx - math.copysign(k.dimensions.x / 2 - .9, mx)) * .80) if wide and old != 'space' else mx * .80
        c.data = c.data.copy(); c.parent = None; c.matrix_world = k.matrix_world
        # надпись целиком остаётся на ровной части верха: длинные слова чуть уже, край не ближе .17
        hw, hd = (max(p.x for p in co) - min(p.x for p in co)) / 2, (max(p.y for p in co) - min(p.y for p in co)) / 2
        lx, ly = (k.dimensions.x - .60) / 2 - .17, (k.dimensions.y - .58) / 2 - .19
        sc = min(1.12, lx / max(hw, .01)); ny = max(-ly + hd * sc, min(ly - hd * sc, my * .72))
        cx = (max(p.x for p in co) + min(p.x for p in co)) / 2; nx = max(-lx + hw * sc, min(lx - hw * sc, nx + (cx - mx)))
        cy = (max(p.y for p in co) + min(p.y for p in co)) / 2
        for v, p in zip(c.data.vertices, co):
            x, y = nx + (p.x - cx) * sc, ny + (p.y - cy) * sc
            hit = bvh.ray_cast(Vector((x, y, 5)), Vector((0, 0, -1)))[0]; v.co = Vector((x, y, (hit.z if hit else h) + .006))
        parts.append(c)
    for i, o in enumerate(parts):
        second = i == 2 or o.name == 'Legend_KLAK'
        col = (0, 0, 0, 1) if i == 0 else ((0, 1, 0, 1) if second else (1, 0, 0, 1))
        for x in o.data.color_attributes.new('Mask', 'BYTE_COLOR', 'CORNER').data: x.color = col
        o.data.materials.clear(); o.data.materials.append(keymat)
        for p in o.data.polygons: p.material_index = 0
    activate(k)
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = k; bpy.ops.object.join()
    k.name = k.data.name = 'Key_' + code(old)
KEYS = {o.name[4:]: o for o in O if o.type == 'MESH' and o.name.startswith('Key_')}
print('клавиш', len(KEYS))

# ---------- 2. свитч (z = 0 верх пластины, 1 единица = 1 см) ----------
base = box('Switch_Housing', (0, 0, -.25), (1.40, 1.40, .50), M['housing'], .035)
boolean(base, [box('f', (0, 0, .05), (1.56, 1.56, .10), M['housing'], .02)], 'UNION')
boolean(base, [box('i', (0, 0, -.11), (1.16, 1.16, .62), M['housing'])])
tube = cyl('t', (0, 0, -.24), .115, .40, M['housing'], 20); boolean(tube, [cyl('ti', (0, 0, -.1), .07, .5, M['housing'], 16)]); boolean(base, [tube], 'UNION')
boolean(base, [cyl('p', (0, 0, -.64), .20, .32, M['housing'], 24)], 'UNION')
for x in (-.508, .508): boolean(base, [cyl('p', (x, 0, -.62), .085, .28, M['housing'], 12)], 'UNION')
top = box('Switch_Top', (0, 0, .365), (1.36, 1.36, .53), M['top'], .05, 2, .84)
boolean(top, [box('i', (0, 0, .30), (1.18, 1.18, .50), M['top'], 0, 1, .84)])
boolean(top, [box('w', (0, 0, .60), (.76, .60, .5), M['top'], .02, 1)])
housing = join('Switch_Housing', [base, top]); smooth(housing, 30)

def stem(name, kind):
    s = box(name, (0, 0, .42), (.70, .54, .40), M['stem'], .035)
    boolean(s, [box('r', (0, 0, .21), (.96, .46, .11), M['stem'], .02)], 'UNION')
    boolean(s, [cyl('h', (0, 0, .24), .20, .56, M['stem'], 32)])                    # полость под пружину
    boolean(s, [box('n', (0, -.5, .25), (.40, .94, .40), M['stem'], .02, 1)])      # окно спереди: видно пружину
    boolean(s, [cyl('rod', (0, 0, .30), .052, .50, M['stem'], 14)], 'UNION')
    boolean(s, [box('c1', (0, 0, .78), (.41, .125, .37), M['stem'], .012, 1), ], 'UNION')
    boolean(s, [box('c2', (0, 0, .78), (.110, .41, .37), M['stem'], .012, 1)], 'UNION')
    for y in (-.16, .16):                                                           # ножки, которые отжимают контакт
        leg = box('l', (.445, y, .10), (.07, .09, .26), M['stem'], .012, 1)
        boolean(s, [leg], 'UNION')
        if kind == 'tactile':                                                       # выступ, который даёт ступеньку
            b = cyl('b', (0, 0, 0), .06, .09, M['stem'], 16); b.rotation_euler = (math.pi/2, 0, 0); b.location = (.475, y, .06)
            activate(b); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); boolean(s, [b], 'UNION')
    smooth(s, 30); return s
stems = [stem('Stem_linear', 'linear'), stem('Stem_tactile', 'tactile'), stem('Stem_clicky', 'clicky')]
jacket = box('Stem_ClickJacket', (0, 0, .02), (.60, .46, .14), M['jacket'], .025); boolean(jacket, [cyl('h', (0, 0, .02), .215, .4, M['jacket'], 28)]); smooth(jacket, 30)

def ribbon(name, base_pts, press_pts, width, y, m, thick=.018):
    """Лепесток контакта: полоса по точкам (x, z); shape key Press отжимает её штоком"""
    def verts(pts):
        out = []
        for i, (x, z) in enumerate(pts):
            a, b = Vector(pts[max(i-1, 0)]), Vector(pts[min(i+1, len(pts)-1)]); t = (b - a).normalized(); n = Vector((-t.y, t.x)) * thick / 2
            for yy in (y - width/2, y + width/2):
                out += [(x + n.x, yy, z + n.y), (x - n.x, yy, z - n.y)]
        return out
    v = verts(base_pts); f = []
    n = len(base_pts)
    for i in range(n - 1):
        a, b = i*4, (i+1)*4
        f += [(a, b, b+2, a+2), (a+1, a+3, b+3, b+1), (a, a+1, b+1, b), (a+2, b+2, b+3, a+3)]
    f += [(0, 2, 3, 1), (4*n-4, 4*n-3, 4*n-1, 4*n-2)]
    me = D.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); me.update(); o = link(O.new(name, me))
    o.shape_key_add(name='Basis'); k = o.shape_key_add(name='Press')
    for i, c in enumerate(verts(press_pts)): k.data[i].co = c
    activate(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return o
N = 18
zs = [-.40 + .66 * i / (N-1) for i in range(N)]
bump = lambda z: math.exp(-((z - .02) / .10) ** 2)
fixed = ribbon('Contact_Fixed', [(.555, z) for z in zs], [(.555, z) for z in zs], .30, .14, M['copper'])
moving = ribbon('Contact_Moving', [(.505 - .045 * bump(z) - .02, z) for z in zs], [(.505 + .028 * bump(z) - .02 * (z < -.2), z) for z in zs], .30, .14, M['copper'])
pins = join('Switch_Pins', [box('a', (-.381, .254, -.72), (.13, .035, .46), M['copper'], .012, 1), box('b', (.254, .508, -.72), (.13, .035, .46), M['copper'], .012, 1)])

def helix(z0, z1, turns=9.5, r=.158, wire=.0165, per=22, ring=7):
    n = int(turns * per); out = []
    for i in range(n + 1):
        t = i / n; a = t * turns * 2 * math.pi
        # витки у торцов прижаты
        e = t + .035 * math.sin(2 * math.pi * t) * -1
        c = Vector((r * math.cos(a), r * math.sin(a), z0 + (z1 - z0) * e))
        rad = Vector((math.cos(a), math.sin(a), 0))
        for j in range(ring):
            b = 2 * math.pi * j / ring; out.append(c + rad * wire * math.cos(b) + Vector((0, 0, wire * math.sin(b))))
    return out, n
v0, n = helix(-.395, .52); v1, _ = helix(-.395, .12); ring = 7
f = [(i*ring+j, i*ring+(j+1) % ring, (i+1)*ring+(j+1) % ring, (i+1)*ring+j) for i in range(n) for j in range(ring)] + [tuple(range(ring))[::-1], tuple(n*ring + j for j in range(ring))]
me = D.meshes.new('Switch_Spring'); me.from_pydata(v0, [], f); me.materials.append(M['spring']); spring = link(O.new('Switch_Spring', me))
spring.shape_key_add(name='Basis'); sk = spring.shape_key_add(name='Compress')
for i, c in enumerate(v1): sk.data[i].co = c
activate(spring); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
for o in (spring, moving, fixed):
    for p in o.data.polygons: p.use_smooth = True

# ---------- 3. расстановка свитчей и стабилизаторов ----------
old = [(o.location.x, o.location.y) for o in O if o.name.startswith('Switch.') or o.name == 'Switch']
for n_ in [o.name for o in O if o.name.startswith('Switch.') or o.name == 'Switch']: D.objects.remove(O[n_])
stab = box('Stab', (0, 0, .12), (.72, 1.30, .30), M['housing'], .05); st = box('s', (0, 0, .42), (.34, .40, .34), M['stem'], .02)
boolean(stab, [box('w', (0, .0, .25), (.46, .8, .2), M['housing'])]); stab = join('Stab', [stab, st]); smooth(stab, 30)
holes, k_pos = [], None
for c, o in KEYS.items():
    x, y = o.location.x, o.location.y
    s = place(O.new('Switch_' + c, housing.data), (x, y, PLATE_Z)); link(s); holes.append((x, y, 1.42, 1.42))
    if c == 'KeyK': k_pos = (x, y)
i = 0
for x, y in old:
    if min((Vector((x, y)) - o.location.xy).length for o in KEYS.values()) > .05:
        i += 1; s = place(O.new(f'Stab_{i:02d}', stab.data), (x, y, PLATE_Z)); link(s); holes.append((x, y, .76, 1.34))
print('стабилизаторов', i, 'K', k_pos)
D.objects.remove(stab); D.objects.remove(housing)
for o in stems + [jacket, spring, fixed, moving, pins]: place(o, (*k_pos, PLATE_Z))

# ---------- 4. пластина и плата ----------
def grid_cut(o, z, h):
    act = [box('h', (x, y, z), (a, b, h), M['plate']) for x, y, a, b in holes]; return boolean(o, [join('cut', act)], selfcut=True)
D.objects.remove(O['Plate'])
KN = O['Knob'].location.xy.copy()
plate = place(box('Plate', (0, 0, PLATE_Z - .07), (31.7, 13.1, .14), M['plate'], .02, 1)); 
grid_cut(plate, PLATE_Z, .6)
pcb = place(box('PCB', (0, 0, PLATE_Z - .58), (31.1, 12.5, .16), M['pcb'], 0))
boolean(pcb, [join('c', [cyl('h', (x, y, PLATE_Z - .58), .21, .5, M['pcb'], 20) for x, y, a, b in holes if a > 1])])
uv = pcb.data.uv_layers.new(name='UVMap')
for p in pcb.data.polygons:
    for l in p.loop_indices:
        co = pcb.data.vertices[pcb.data.loops[l].vertex_index].co
        uv.data[l].uv = ((co.x + 15.55) / 31.1, (co.y + 6.25) / 12.5) if p.normal.z > .5 else (.001, .001)   # торцы без рисунка
z = PLATE_Z - .50
bits = [box('chip', (-3.2, 5.45, z + .05), (.9, .9, .10), M['chip'], .015, 1), box('chip', (1.2, 5.45, z + .04), (.6, .5, .08), M['chip'], .01, 1), box('usb', (-7.0, 5.95, z + .16), (.92, .75, .33), M['solder'], .10, 3)]
bits += [box('r', (-1.6 + i * .28, 5.5, z + .03), (.10, .18, .06), M['solder'], .008, 1) for i in range(7)]
place(join('PCB_Parts', bits)); place(cyl('Encoder', (KN.x, KN.y, PLATE_Z + .25), .42, .9, M['solder'], 28))

# ---------- 5. корпус: цельная «галька», низ стоит на столе ровно ----------
for n_ in [o.name for o in O if o.name.startswith(('Case_', 'Foot', 'Logo', 'Legend', 'Knob'))]: D.objects.remove(O[n_])
ALU = mat('CaseAlu', (.50, .49, .47), .46, 1); LIFT, TOP = 2.45, .50      # высота центра над столом, верх корпуса
CW, CD = 33.4, 14.8
def floor_depth(y): return (LIFT + y * math.sin(.1047)) / math.cos(.1047)
rings = []
for ins, t, r in ((1.5, 1, 1.6), (.75, .93, 2.1), (.28, .78, 2.4), (.04, .55, 2.5), (0, .36, 2.5), (.03, .18, 2.5)):
    rings.append([Vector((x, y, -floor_depth(y) * t)) for x, y in outline(CW - 2*ins, CD - 2*ins, r, (26, 12), 12)])
for ins, z, r in ((.12, .0, 2.45), (.30, .22, 2.35), (.55, .38, 2.2), (.80, .47, 2.05), (1.02, TOP, 1.9)):
    rings.append([Vector((x, y, z)) for x, y in outline(CW - 2*ins, CD - 2*ins, r, (26, 12), 12)])
v, f = loft(rings); me = D.meshes.new('Case'); me.from_pydata(v, [], f); me.materials.append(ALU); me.update(); case = link(O.new('Case', me))
rows = {}
for o in KEYS.values(): rows.setdefault(round(o.location.y, 1), []).append((o.location.x - o.dimensions.x / 2, o.location.x + o.dimensions.x / 2))
cuts = []
for y, L in rows.items():
    L.sort(); cur = list(L[0])
    for a_, b_ in L[1:]:
        if a_ - cur[1] < .45: cur[1] = b_
        else: cuts.append((*cur, y)); cur = [a_, b_]
    cuts.append((*cur, y))
wells = [box('w', ((a_ + b_) / 2, y, .3), (b_ - a_ + .2, 2.085, 1.6), ALU) for a_, b_, y in cuts]
boolean(case, [join('wells', wells)], selfcut=True)
boolean(case, [box('cav', (0, 0, -.86), (31.6, 13.0, 1.02), ALU)])
bot = box('port', (-7.0, 7.4, -.95), (1.1, 1.6, .42), ALU, .12, 3); boolean(case, [bot]); smooth(case, 32); place(case)
bat = box('Battery', (2.0, -.6, -1.17), (10.5, 5.4, .36), M['battery'], .09, 3); place(bat)
t = D.curves.new('t', 'FONT'); t.body = '4000 мА·ч'; t.size = 1.25; t.align_x = 'CENTER'; t.align_y = 'CENTER'
t.font = D.fonts.load('/usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf'); to = link(O.new('Battery_Print', t)); activate(to); bpy.ops.object.convert(target='MESH'); to = bpy.context.object
to.data.materials.clear(); to.data.materials.append(M['text']); place(to, (2.0, -.6, -.985))
# крутилка с насечкой
def knurl(r, z, cut, n=80): return [Vector(((r - (cut if i % 2 else 0)) * math.cos(math.pi * i / n), (r - (cut if i % 2 else 0)) * math.sin(math.pi * i / n), z)) for i in range(2 * n)]
v, f = loft([knurl(.80, TOP - .1, 0), knurl(.80, TOP + .10, 0), knurl(.87, TOP + .12, 0), knurl(.87, TOP + .16, .030), knurl(.87, TOP + 1.0, .030), knurl(.87, TOP + 1.04, 0), knurl(.78, TOP + 1.16, 0), knurl(.72, TOP + 1.13, 0)])
me = D.meshes.new('Knob'); me.from_pydata(v, [], f); me.materials.append(ALU); me.update(); kn = link(O.new('Knob', me)); smooth(kn, 25); place(kn, (KN.x, KN.y, 0))
mk = box('Knob_Mark', (0, .42, TOP + 1.14), (.075, .42, .03), M['stem'], .01, 1); place(mk, (KN.x, KN.y, 0))

# ---------- 6. кабель, имена, лишнее ----------
c = O['Cable']; c.data.bevel_resolution = 2; c.data.resolution_u = min(c.data.resolution_u, 6); activate(c); bpy.ops.object.convert(target='MESH')

for a, b in (('USB_C_plug', 'Cable_Plug'),): O[a].name = b
for n_ in [o.name for o in O if o.type in ('LIGHT', 'CAMERA') or o.name in ('Floor', 'Backdrop')]: D.objects.remove(O[n_])
for o in O: 
    if o.type == 'MESH' and o.data.users == 1: o.data.name = o.name
S.frame_set(1); bpy.context.view_layer.update()
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
from collections import defaultdict
g = defaultdict(int); seen = set()
for o in O:
    if o.type == 'MESH': g[o.name.split('_')[0]] += tris(o)
print('треугольников', dict(g), sum(g.values()))
print('свитч', tris(O['Switch_KeyK']), 'шток', [tris(s) for s in stems], 'пружина', tris(spring), 'пластина', tris(plate), 'плата', tris(pcb))
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=False, export_apply=False, export_morph=True, export_morph_normal=True, export_vertex_color='MATERIAL', export_texcoords=True)
