# Наполнение сцены «Гаджетотеки»: новые экспонаты в пустых углах зала, световые дорожки от орбит подиума к экспонатам,
# витрины-тумбы за подиумом. Всё собрано из примитивов с фаской и материалов сцены (графит, керамика, алюминий, свечение).
import bpy, bmesh, math
from mathutils import Vector, Matrix

COL_NAME = 'Наполнение зала'


def coll():
    c = bpy.data.collections.get(COL_NAME)
    if c is None:
        c = bpy.data.collections.new(COL_NAME); bpy.context.scene.collection.children.link(c)
    return c


def mat(name):
    return bpy.data.materials[name]


def emission_mat(name, rgb, strength, pulse=None):
    """Свечение экспоната; pulse = [(кадр, сила)] — ключи силы (волна в финале)."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission'); em.name = em.label = 'Свечение'; em.inputs['Color'].default_value = (*rgb, 1); em.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], out.inputs['Surface'])
    if pulse:
        for f, v in pulse:
            em.inputs['Strength'].default_value = v
            em.inputs['Strength'].keyframe_insert('default_value', frame=f)
    return m


def _obj(name, bm, material, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, segs=4):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me); coll().objects.link(ob)
    ob.location = loc; ob.rotation_euler = rot
    if parent is not None: ob.parent = parent
    if bevel > 0:
        md = ob.modifiers.new('Фаска', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'; md.harden_normals = True
        try: ob.data.use_auto_smooth = True
        except Exception: pass
    try: ob.visible_shadow = True
    except Exception: pass
    return ob


def box(name, size, material, **kw):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    return _obj(name, bm, material, smooth=kw.pop('smooth', False), **kw)


def cyl(name, r, depth, material, verts=48, r2=None, **kw):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    return _obj(name, bm, material, **kw)


def torus(name, R, r, material, seg=72, ring=18, **kw):
    bm = bmesh.new(); grid = []
    for i in range(seg):
        a = 2 * math.pi * i / seg; row = []
        for j in range(ring):
            b = 2 * math.pi * j / ring
            row.append(bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
        grid.append(row)
    for i in range(seg):
        for j in range(ring):
            bm.faces.new((grid[i][j], grid[(i + 1) % seg][j], grid[(i + 1) % seg][(j + 1) % ring], grid[i][(j + 1) % ring]))
    return _obj(name, bm, material, **kw)


def empty(name, loc, rot=(0, 0, 0), scale=1.0, parent=None):
    e = bpy.data.objects.new(name, None); coll().objects.link(e)
    e.location = loc; e.rotation_euler = rot; e.scale = (scale,) * 3; e.empty_display_size = .5
    if parent: e.parent = parent
    return e


def plinth_like(src_name, name, loc, scale):
    """Подставка как у наушников: те же сетки (связанные копии), свой масштаб."""
    src = bpy.data.objects[src_name]
    e = empty(name, loc); e.scale = (scale, scale, 1.0)   # меньше в плане, высота та же (экспонаты стоят на той же высоте)
    for ch in src.children:
        if ch.type != 'MESH': continue
        o = ch.copy(); o.data = ch.data; coll().objects.link(o); o.parent = e; o.matrix_parent_inverse = ch.matrix_parent_inverse.copy()
        o.animation_data_clear()
    return e


# ---------------- экспонаты ----------------
def smartwatch(parent, z0, M):
    """Смарт-часы лежат на подставке: корпус-«сквиркл» из графита, стекло, кольцо и стрелки на экране, керамический ремешок."""
    w = empty('Смарт-часы', (0, 0, z0), rot=(0, 0, math.radians(-16)), parent=parent)
    for s in (1, -1):
        box(f'Смарт-часы: ремешок {"верх" if s > 0 else "низ"}', (0.78, 0.86, 0.08), M['ceramic'], parent=w, loc=(0, s * 1.02, 0.04), bevel=.035, segs=3)
        box(f'Смарт-часы: пряжка {"верх" if s > 0 else "низ"}', (0.86, 0.10, 0.11), M['alu'], parent=w, loc=(0, s * 0.62, 0.055), bevel=.03, segs=2)
    box('Смарт-часы: корпус', (1.16, 1.36, 0.34), M['graphite'], parent=w, loc=(0, 0, 0.25), bevel=.28, segs=8)
    box('Смарт-часы: стекло', (1.0, 1.2, 0.03), M['glass'], parent=w, loc=(0, 0, 0.425), bevel=.24, segs=8)
    cyl('Смарт-часы: заводная головка', .085, .16, M['alu'], parent=w, loc=(0.62, 0.18, 0.25), rot=(0, math.pi / 2, 0))
    cyl('Смарт-часы: кнопка', .05, .1, M['alu'], parent=w, loc=(0.6, -0.22, 0.25), rot=(0, math.pi / 2, 0))
    z = 0.445
    torus('Смарт-часы: кольцо активности', .34, .022, M['glow'], parent=w, loc=(0, 0, z), smooth=True)
    torus('Смарт-часы: кольцо 2', .25, .016, M['glow_dim'], parent=w, loc=(0, 0, z), smooth=True)
    for i in range(12):
        a = 2 * math.pi * i / 12; big = i % 3 == 0
        box(f'Смарт-часы: деление {i}', (.022, .07 if big else .04, .006), M['screen'], parent=w, loc=(.43 * math.sin(a), .43 * math.cos(a), z), rot=(0, 0, -a))
    box('Смарт-часы: часовая', (.03, .17, .008), M['screen'], parent=w, loc=(.06, .06, z + .004), rot=(0, 0, math.radians(-45)))
    box('Смарт-часы: минутная', (.022, .25, .008), M['screen'], parent=w, loc=(-.08, .1, z + .006), rot=(0, 0, math.radians(38)))
    cyl('Смарт-часы: ось', .03, .016, M['glow'], parent=w, loc=(0, 0, z + .008))
    return w


def vr_controller(parent, x, ang, side, M):
    """Контроллер VR-шлема: рукоять, площадка со стиком и кнопками, трекинговое кольцо из керамики, циановый ободок."""
    c = empty(f'VR-контроллер {side}', (x, 0, 0), rot=(0, 0, ang), parent=parent)
    cyl(f'VR-контроллер {side}: рукоять', .2, 1.05, M['graphite'], r2=.16, parent=c, loc=(0, -.62, .22), rot=(math.pi / 2, 0, 0), bevel=.05, segs=3)
    cyl(f'VR-контроллер {side}: площадка', .3, .2, M['graphite'], parent=c, loc=(0, 0, .28), bevel=.06, segs=4)
    torus(f'VR-контроллер {side}: кольцо', .5, .075, M['ceramic'], parent=c, loc=(0, .06, .3), rot=(math.radians(-12), 0, 0))
    torus(f'VR-контроллер {side}: ободок', .285, .012, M['glow'], parent=c, loc=(0, 0, .385))
    cyl(f'VR-контроллер {side}: стик', .055, .1, M['alu'], parent=c, loc=(-.08 * (1 if side == 'L' else -1), .04, .43))
    cyl(f'VR-контроллер {side}: шляпка стика', .1, .04, M['dark'], parent=c, loc=(-.08 * (1 if side == 'L' else -1), .04, .48), bevel=.015, segs=2)
    for i, (bx, by) in enumerate(((.12, -.1), (.04, -.17))):
        bx *= 1 if side == 'L' else -1
        cyl(f'VR-контроллер {side}: кнопка {i}', .045, .03, M['ceramic'], parent=c, loc=(bx, by, .39))
    box(f'VR-контроллер {side}: курок', (.16, .22, .1), M['dark'], parent=c, loc=(0, -.25, .12), bevel=.04, segs=2)
    return c


def trace(name, a, b, material, w=.05, z=.012, dots=True):
    """Световая дорожка на полу из точки a в точку b (плоская полоса) с точками-контактами на концах."""
    a, b = Vector((*a, 0)), Vector((*b, 0)); d = b - a; L = d.length
    o = box(name, (w, L, .01), material, loc=((a + b) / 2 + Vector((0, 0, z))), rot=(0, 0, math.atan2(-d.x, d.y)))
    if dots:
        for i, p in enumerate((a, b)):
            cyl(f'{name}: контакт {i}', .085, .014, material, loc=p + Vector((0, 0, z)), verts=32)
    return o


def pedestal(name, loc, M, exhibit):
    """Тумба-витрина за подиумом: графитовая колонна, алюминиевый пояс, стеклянный колпак, экспонат и циановое кольцо у пола."""
    e = empty(name, loc)
    box(f'{name}: колонна', (1.15, 1.15, 2.4), M['plinth'], parent=e, loc=(0, 0, 1.2), bevel=.04, segs=3)
    box(f'{name}: пояс', (1.2, 1.2, .06), M['alu'], parent=e, loc=(0, 0, 2.43), bevel=.02, segs=2)
    box(f'{name}: колпак', (1.08, 1.08, 1.05), M['vitrine'], parent=e, loc=(0, 0, 2.985), bevel=.03, segs=2)
    box(f'{name}: свет колпака', (.9, .9, .02), M['glow_white'], parent=e, loc=(0, 0, 3.5))
    box(f'{name}: кольцо у пола', (1.3, 1.3, .02), M['glow_floor'], parent=e, loc=(0, 0, .011))
    exhibit(e, 2.46)
    return e


def ex_phone(parent, z):
    M = _M
    p = empty('Смартфон', (0, 0, z), rot=(math.radians(-14), 0, math.radians(20)), parent=parent)
    box('Смартфон: подставка', (.5, .34, .05), M['alu'], parent=p, loc=(0, .05, .025), bevel=.02, segs=2)
    box('Смартфон: корпус', (.46, .06, .9), M['graphite'], parent=p, loc=(0, 0, .5), bevel=.05, segs=4)
    box('Смартфон: экран', (.4, .01, .82), M['screen_dim'], parent=p, loc=(0, -.032, .5), bevel=.04, segs=4)
    box('Смартфон: полоса', (.24, .012, .03), M['glow'], parent=p, loc=(0, -.04, .32))


def ex_speaker(parent, z):
    M = _M
    s = empty('Колонка', (0, 0, z), parent=parent)
    cyl('Колонка: корпус', .34, .62, M['fabric'], parent=s, loc=(0, 0, .31), verts=64, bevel=.05, segs=3)
    cyl('Колонка: крышка', .33, .05, M['graphite'], parent=s, loc=(0, 0, .64), verts=64, bevel=.015, segs=2)
    torus('Колонка: свет', .26, .016, M['glow'], parent=s, loc=(0, 0, .67))


def floor_grid(mname, tile=2.0, line=.012, gain=1.9, amount=.7):
    """Едва заметная сетка плиток на полу циклорамы: даёт перспективу пустому полу; на стене (выше 0,3 м) сходит на нет."""
    m = bpy.data.materials[mname]; nt = m.node_tree; N, L = nt.nodes.new, nt.links.new
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    base = tuple(b.inputs['Base Color'].default_value)
    geo = N('ShaderNodeNewGeometry'); geo.location = (-1400, 300)
    sc_ = N('ShaderNodeVectorMath'); sc_.operation = 'SCALE'; sc_.inputs[3].default_value = 1 / tile; L(geo.outputs['Position'], sc_.inputs[0])
    fr = N('ShaderNodeVectorMath'); fr.operation = 'FRACTION'; L(sc_.outputs[0], fr.inputs[0])
    sp = N('ShaderNodeSeparateXYZ'); L(fr.outputs[0], sp.inputs[0])
    spz = N('ShaderNodeSeparateXYZ'); L(geo.outputs['Position'], spz.inputs[0])
    def edge(sock):
        d = N('ShaderNodeMath'); d.operation = 'SUBTRACT'; L(sock, d.inputs[0]); d.inputs[1].default_value = .5
        a = N('ShaderNodeMath'); a.operation = 'ABSOLUTE'; L(d.outputs[0], a.inputs[0])
        mr = N('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'; L(a.outputs[0], mr.inputs['Value'])
        mr.inputs['From Min'].default_value = .5 - line; mr.inputs['From Max'].default_value = .5
        return mr.outputs[0]
    mx = N('ShaderNodeMath'); mx.operation = 'MAXIMUM'; L(edge(sp.outputs['X']), mx.inputs[0]); L(edge(sp.outputs['Y']), mx.inputs[1])
    fade = N('ShaderNodeMapRange'); fade.interpolation_type = 'SMOOTHSTEP'; L(spz.outputs['Z'], fade.inputs['Value'])
    fade.inputs['From Min'].default_value = .3; fade.inputs['From Max'].default_value = .05
    k = N('ShaderNodeMath'); k.operation = 'MULTIPLY'; L(mx.outputs[0], k.inputs[0]); L(fade.outputs[0], k.inputs[1])
    k2 = N('ShaderNodeMath'); k2.operation = 'MULTIPLY'; L(k.outputs[0], k2.inputs[0]); k2.inputs[1].default_value = amount
    mix = N('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.name = mix.label = 'Сетка пола'
    L(k2.outputs[0], mix.inputs['Factor']); mix.inputs['A'].default_value = base
    mix.inputs['B'].default_value = (base[0] * gain, base[1] * gain, base[2] * gain, 1)
    L(mix.outputs['Result'], b.inputs['Base Color'])


_M = {}


def build(sc):
    floor_grid('Материал 1')
    global _M
    pulse = [(1, 1.0), (336, 1.0), (345, 4.5), (362, 2.2), (380, 1.6), (450, 1.6)]
    M = _M = {
        'graphite': mat('Материал 7'), 'glass': mat('Материал 19'), 'ceramic': mat('Материал 25'), 'alu': mat('Материал 3'),
        'dark': mat('Материал 21'), 'plinth': mat('Материал 17'), 'fabric': mat('Материал 10'),
        'glow': emission_mat('Экспонаты: свечение', (0.0, 0.694, 1.0), 1.0, pulse),
        'glow_dim': emission_mat('Экспонаты: свечение слабое', (0.0, 0.694, 1.0), .35),
        'screen': emission_mat('Экспонаты: экран', (0.80, 0.90, 1.0), 1.1),
        'screen_dim': emission_mat('Смартфон: экран', (0.02, 0.06, 0.10), 1.0),
        'glow_white': emission_mat('Витрины: свет', (0.85, 0.92, 1.0), 2.2),
        'glow_floor': emission_mat('Витрины: кольцо', (0.0, 0.694, 1.0), .5, [(1, .5), (336, .5), (346, 3.0), (365, 1.0), (450, 1.0)]),
    }
    # стекло колпаков витрин
    v = bpy.data.materials.get('Витрины: стекло') or bpy.data.materials.new('Витрины: стекло'); v.use_nodes = True
    b = v.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (.8, .9, 1, 1); b.inputs['Roughness'].default_value = .05
    b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['IOR'].default_value = 1.45
    for a, val in (('surface_render_method', 'DITHERED'), ('use_raytrace_refraction', True)):
        try: setattr(v, a, val)
        except Exception: pass
    M['vitrine'] = v

    # подставки в пустых нижних углах зала (видны в общем плане и в финале сверху; целиком в кадре финала)
    WX, WY, CX, CY, PS = -9.2, -4.0, 9.2, -3.85, .72
    top = .22   # верх подставки (как у остальных)
    pl = plinth_like('Плинт 3', 'Плинт 4', (WX, WY, 0), PS)
    smartwatch(empty('Экспонат: смарт-часы', (WX, WY, top), scale=.92), 0.0, M)
    pr = plinth_like('Плинт 3', 'Плинт 5', (CX, CY, 0), PS)
    vc = empty('Экспонат: VR-контроллеры', (CX, CY, top), rot=(0, 0, math.radians(8)), scale=.9)
    vr_controller(vc, -.62, math.radians(14), 'L', M); vr_controller(vc, .62, math.radians(-14), 'R', M)

    # световые дорожки: от внешней орбиты подиума к каждой подставке (загораются с волной в финале — материал «Орбиты»)
    orb = mat('Орбиты'); C = Vector((0, 3.2)); Rr = 6.12
    for nm, P, edge in (('консоль', (-8.8, 4.6), ('x', -6.65)), ('геймпад', (-8.8, 0.4), ('x', -6.95)), ('наушники', (8.6, 1.4), ('x', 6.65))):
        d = (Vector(P) - C).normalized(); a = C + d * Rr
        t = (edge[1] - a.x) / d.x; b = a + d * t
        trace(f'Дорожка: {nm}', tuple(a), tuple(b), orb)
    trace('Дорожка: смарт-часы', (WX, WY + 1.95 * PS), (WX, 0.4 - 1.85), orb)
    trace('Дорожка: контроллеры', (CX, CY + 1.95 * PS), (CX, 1.4 - 1.95), orb)

    # витрины-тумбы между подиумом и архивом — заполняют фон низких планов
    pedestal('Витрина 1', (-7.6, 9.4, 0), M, ex_phone)
    pedestal('Витрина 2', (7.6, 9.4, 0), M, ex_speaker)
    print('gadget fill: done')
