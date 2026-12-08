# Доработка полных сцен Е ТВ прямо в Blender (без пересборки из index.html):
# свет как в «Гаджетотеке», единый циановый акцент вместо фиолетового, правка камеры редкими ключами
# (слияние планов в один проход, финал без стоп-кадра). Общие функции; сценарий по роликам — rework_scenes.py.
import bpy, math, colorsys
import numpy as np
from mathutils import Vector

CYAN = (0.0, 0.694, 1.0)          # #00D9FF в линейном пространстве — акцент канала
CYAN_HUE = 190 / 360               # оттенок, в который переводятся фиолетовые цвета
RIM_COOL = (0.30, 0.62, 1.0)       # второй контровой: холодный голубой вместо фиолетового


# ---------------- анимация: кривые в действиях со слотами (Blender 4.4+) ----------------
def fcurves(idb):
    ad = idb.animation_data
    if not ad or not ad.action: return []
    act, out = ad.action, []
    if hasattr(act, 'layers') and len(act.layers):
        for l in act.layers:
            for s in l.strips:
                for cb in s.channelbags:
                    out += list(cb.fcurves)
    else:
        out = list(getattr(act, 'fcurves', []))
    return out


def fcurve(idb, path, index=0):
    return next((fc for fc in fcurves(idb) if fc.data_path == path and fc.array_index == index), None)


def eval_clean(fc, f):
    """Значение кривой без модификаторов (шум «дыхания» не попадает в ключи)."""
    mods = [(m, m.mute) for m in fc.modifiers]
    for m, _ in mods: m.mute = True
    v = fc.evaluate(f)
    for m, mu in mods: m.mute = mu
    return v


def scale_curve(fc, k):
    for kp in fc.keyframe_points:
        kp.co.y *= k; kp.handle_left.y *= k; kp.handle_right.y *= k
    fc.update()


# ---------------- камера ----------------
def camera_channels(sc):
    cam = sc.camera; tg = bpy.data.objects['Камера · цель']
    ch = []
    for i in range(3): ch.append((cam, 'location', i, 'cam', i))
    for i in range(3): ch.append((tg, 'location', i, 'tgt', i))
    for i in range(3): ch.append((tg, 'rotation_euler', i, 'rot', i))
    ch += [(cam.data, 'lens', 0, 'lens', None), (cam.data, 'dof.focus_distance', 0, 'focus', None),
           (cam.data, 'dof.aperture_fstop', 0, 'fstop', None), (cam.data, 'shift_x', 0, 'shift', 0), (cam.data, 'shift_y', 0, 'shift', 1)]
    return ch


def cam_state(sc, f):
    """Состояние камеры в кадре f по исходным кривым (без шума)."""
    st = {}
    for idb, path, idx, key, sub in camera_channels(sc):
        fc = fcurve(idb, path, idx)
        if fc is not None: v = eval_clean(fc, f)
        else:
            a = idb.path_resolve(path) if '.' not in path else idb.dof.focus_distance if path == 'dof.focus_distance' else idb.dof.aperture_fstop
            v = a[idx] if hasattr(a, '__len__') else a
        if sub is None: st[key] = v
        else:
            st.setdefault(key, [0, 0, 0] if key != 'shift' else [0, 0])[sub] = v
    return st


def rekey_camera(sc, f0, f1, keys):
    """Заменяет все ключи камеры, цели и объектива в кадрах [f0, f1] новыми.
    keys: [{'f': кадр, 'src': кадр-источник (по умолчанию f), 'cam': (x,y,z), 'tgt': ..., 'rot': ..., 'lens', 'fstop', 'focus', 'shift'}].
    Что не задано — берётся из исходной анимации в кадре src; фокус по умолчанию — расстояние до цели, если камера или цель заданы.
    Ключи Безье с автоматическими ручками без выбросов; соседние ключи снаружи диапазона тоже получают такие ручки."""
    states = []
    for k in keys:
        st = cam_state(sc, k.get('src', k['f']))
        for name in ('cam', 'tgt', 'rot', 'shift'):
            if name in k: st[name] = list(k[name])
        for name in ('lens', 'fstop', 'focus'):
            if name in k: st[name] = k[name]
        if 'focus' not in k and ('cam' in k or 'tgt' in k):
            st['focus'] = (Vector(st['cam']) - Vector(st['tgt'])).length
        states.append((k['f'], st))
    for idb, path, idx, key, sub in camera_channels(sc):
        fc = fcurve(idb, path, idx)
        if fc is None:
            continue
        kps = fc.keyframe_points
        for i in range(len(kps) - 1, -1, -1):
            if f0 - .01 <= kps[i].co.x <= f1 + .01: kps.remove(kps[i], fast=True)
        for f, st in states:
            v = st[key] if sub is None else st[key][sub]
            kp = kps.insert(f, v, options={'FAST'})
        # ручки: новые ключи и ближайшие соседи — автоматические с ограничением; постоянная интерполяция внутри диапазона снимается
        fr = sorted(kp.co.x for kp in kps)
        before = max([x for x in fr if x < f0 - .01], default=None); after = min([x for x in fr if x > f1 + .01], default=None)
        for kp in kps:
            x = kp.co.x
            if f0 - .01 <= x <= f1 + .01 or x == before or x == after:
                if x == before and kp.interpolation == 'CONSTANT':
                    continue                     # склейка перед диапазоном остаётся склейкой
                kp.interpolation = 'BEZIER'; kp.handle_left_type = 'AUTO_CLAMPED'; kp.handle_right_type = 'AUTO_CLAMPED'
        for k in keys:
            if k.get('free'):          # последний ключ ролика: без торможения в ноль — камера ещё движется в последнем кадре
                fc.update()
                pts = sorted(kps, key=lambda p: p.co.x)
                for i, kp in enumerate(pts):
                    if abs(kp.co.x - k['f']) < .01 and i > 0:
                        pv = pts[i - 1]; dt = kp.co.x - pv.co.x; sl = (kp.co.y - pv.co.y) / dt * .9
                        kp.handle_left_type = kp.handle_right_type = 'FREE'
                        kp.handle_left = (kp.co.x - dt / 3, kp.co.y - sl * dt / 3); kp.handle_right = (kp.co.x + 5, kp.co.y + sl * 5)
            if k.get('cut_after'):     # последний ключ плана перед склейкой — постоянный (без размытия через склейку)
                for kp in kps:
                    if abs(kp.co.x - k['f']) < .01: kp.interpolation = 'CONSTANT'
        fc.update()
    # маркеры планов внутри диапазона, которые больше не склейки, убираются
    for m in list(sc.timeline_markers):
        if m.name.startswith('План') and f0 < m.frame <= f1 and not any(abs(k['f'] - m.frame) < .5 and k.get('cut') for k in keys):
            sc.timeline_markers.remove(m)


def noise_span(sc, f0, f1, blend_out=24):
    """Один модификатор «дыхания» на объединённый план: шум прежних планов внутри [f0, f1] растягивается на весь диапазон."""
    cam = sc.camera; tg = bpy.data.objects['Камера · цель']
    for idb in (cam, tg):
        for fc in fcurves(idb):
            if fc.data_path != 'location': continue
            mods = [m for m in fc.modifiers if m.type == 'NOISE' and m.use_restricted_range and m.frame_start >= f0 - 1 and m.frame_start <= f1]
            if not mods: continue
            keep = mods[0]
            for m in mods[1:]: fc.modifiers.remove(m)
            keep.frame_start = f0; keep.frame_end = f1; keep.blend_in = 8; keep.blend_out = blend_out


# ---------------- цвет: фиолетовый → циан ----------------
def _purple(rgb, min_v=.012, h0=235):
    """Фиолетовый оттенок. Для свечения граница ниже (h0≈212): насыщенный синий в AgX при большой яркости уходит в фиолет."""
    r, g, b = rgb[:3]
    h, s, v = colorsys.rgb_to_hsv(max(r, 0), max(g, 0), max(b, 0))
    return h0 / 360 <= h <= 300 / 360 and s > .35 and v > min_v


NAVY_HUE = 215 / 360   # тёмные фиолетовые поверхности (корешки коробок, подушка) → тёмно-синий, как пол «Гаджетотеки»


def _to_cyan(rgb, k=1.0, hue=None):
    h, s, v = colorsys.rgb_to_hsv(*[max(c, 0) for c in rgb[:3]])
    if hue is None: hue = CYAN_HUE if v > .12 else NAVY_HUE
    r, g, b = colorsys.hsv_to_rgb(hue, s, v)
    return (r * k, g * k, b * k)


EMISSIVE_INPUTS = {'Emission Color'}


def purple_to_cyan_materials(log=print):
    """Все фиолетовые цвета в материалах → циан того же оттенка, что в других заставках.
    Свечение циана при той же силе заметно ярче фиолетового — его цвет приглушается, чтобы не пересветить."""
    n = 0
    for m in bpy.data.materials:
        nt = m.node_tree
        if nt is None: continue
        emissive_mat = any(nd.type == 'EMISSION' for nd in nt.nodes)
        for nd in nt.nodes:
            socks = [i for i in nd.inputs if i.type == 'RGBA' and not i.is_linked]
            if nd.type == 'RGB': socks += list(nd.outputs)
            for s in socks:
                c = s.default_value
                emis = s.name in EMISSIVE_INPUTS or nd.type == 'EMISSION' or (emissive_mat and nd.type in ('MIX', 'MIX_RGB', 'RGB'))
                if not _purple(c, h0=212 if emis else 235): continue
                s.default_value = (*_to_cyan(c, .55 if emis else 1.0, CYAN_HUE if emis else None), c[3] if len(c) > 3 else 1.0)
                n += 1
    log(f'purple→cyan: {n} material colours')


def purple_to_cyan_lights(log=print):
    for ob in bpy.data.objects:
        if ob.type == 'LIGHT' and _purple(ob.data.color, .05):
            ob.data.color = RIM_COOL; log(f'light colour {ob.name} → cool blue')
        if ob.type == 'LIGHT' and ob.name == 'Настольная лампа':
            ob.data.color = (0.88, 0.92, 1.0)


def purple_to_cyan_objects():
    """Плоские цвета объектов (графика поверх кадра в Workbench)."""
    for ob in bpy.data.objects:
        if _purple(ob.color, .05): ob.color = (*_to_cyan(ob.color), ob.color[3])


def purple_to_cyan_image(im, gain=1.0, rows=512, hue=207):
    """Фиолетовые пиксели картинки → циан (оттенок ~207°: после AgX выглядит как фирменный #00D9FF, не уходит в зелень),
    насыщенность и яркость сохраняются (с множителем gain).
    Значения в картинке — в её цветовом пространстве (sRGB), оттенок меняется в нём же. Картинка перепаковывается в файл."""
    w, h = im.size; c = im.channels
    if c < 3 or w == 0: return 0
    px = np.empty(w * h * c, np.float32); im.pixels.foreach_get(px); px = px.reshape(h, w, c)
    changed = 0
    for y0 in range(0, h, rows):
        blk = px[y0:y0 + rows]
        r, g, b = blk[..., 0], blk[..., 1], blk[..., 2]
        mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); d = mx - mn
        s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
        hp = np.where(d > 1e-6, 240 + 60 * (r - g) / np.maximum(d, 1e-6), 0)   # оттенок пикселя; верно, когда максимум — синий
        sel = (b >= mx - 1e-6) & (r > g) & (s > .18) & (mx > .02)
        # плавный вес по оттенку (235–300°) и насыщенности, чтобы не было ступенек на градиентах
        wt = np.clip((hp - 232) / 10, 0, 1) * np.clip((305 - hp) / 10, 0, 1) * np.clip((s - .18) / .15, 0, 1) * sel
        nr = mn; ng = mn + d * ((240 - hue) / 60); nb = mx   # оттенок 180–240°: максимум синий, красный — минимум
        for ch, nv in ((0, nr), (1, ng), (2, nb)):
            blk[..., ch] = blk[..., ch] * (1 - wt) + nv * gain * wt
        changed += int((wt > .5).sum())
    if changed:
        im.pixels.foreach_set(px.ravel()); im.update()
        repack_image(im)
    return changed


def repack_image(im):
    """Упаковать именно изменённые пиксели: картинка пишется во временный PNG и упаковывается из него."""
    import tempfile, os
    tmp = os.path.join(tempfile.gettempdir(), f'etv_{abs(hash(im.name))}.png')
    im.filepath_raw = tmp; im.file_format = 'PNG'; im.save()
    if im.packed_file: im.unpack(method='REMOVE')   # старые упакованные данные — прочь, картинка теперь ссылается на новый PNG
    im.pack()
    os.remove(tmp)


def glow_follow(mat_name, src_mat, src_path, color, gain, halo=None):
    """Собственное свечение предмета по той же кривой, что у спрайта-ореола (ключи копируются с множителем gain).
    Так знак остаётся чётким: светится сама форма, а спрайт с размытой картинкой работает только ореолом (halo — множитель его силы)."""
    m = bpy.data.materials[mat_name]
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Emission Color'].default_value = (*color, 1.0)
    sm = bpy.data.materials[src_mat]
    src = fcurve(sm.node_tree, src_path)
    inp = bsdf.inputs['Emission Strength']
    path = inp.path_from_id('default_value')
    for kp in src.keyframe_points:
        inp.default_value = kp.co.y * gain
        m.node_tree.keyframe_insert(path, frame=kp.co.x)
    dst = fcurve(m.node_tree, path)
    for a, b in zip(src.keyframe_points, dst.keyframe_points):
        b.interpolation = a.interpolation
        b.handle_left_type, b.handle_right_type = a.handle_left_type, a.handle_right_type
        b.handle_left = (a.handle_left.x, a.handle_left.y * gain); b.handle_right = (a.handle_right.x, a.handle_right.y * gain)
    dst.update()
    if halo is not None:
        em = next(n for n in sm.node_tree.nodes if n.type == 'EMISSION')
        em.inputs['Strength'].default_value *= halo


def clear_image_rect(name, x0, x1, row0, row1):
    """Стереть прямоугольник картинки (сделать прозрачным): столбцы x0..x1, строки row0..row1 в порядке Blender (снизу вверх)."""
    im = bpy.data.images[name]; w, h = im.size; c = im.channels
    px = np.empty(w * h * c, np.float32); im.pixels.foreach_get(px); px = px.reshape(h, w, c)
    px[row0:row1, x0:x1, 3] = 0.0
    im.pixels.foreach_set(px.ravel()); im.update()
    repack_image(im)


def purple_to_cyan_images(gains=None, skip=(), log=print):
    gains = gains or {}
    for im in list(bpy.data.images):
        if im.size[0] == 0 or im.colorspace_settings.name == 'Non-Color' or im.type != 'IMAGE' or im.name in skip: continue
        n = purple_to_cyan_image(im, gains.get(im.name, 1.0))
        if n: log(f'image {im.name}: {n} purple px → cyan')


# ---------------- свет как в «Гаджетотеке» ----------------
def top_softbox(sc, loc, target, energy=4775.0, size=1.0, cutoff=46.0):
    """Верхний софтбокс как в «Гаджетотеке»: широкий мягкий прожектор над сценой, отделяет предметы от тёмного фона."""
    coll = bpy.data.collections.get('Свет') or sc.collection
    ob = bpy.data.objects.get('Верхний софтбокс')
    if ob is None:
        ld = bpy.data.lights.new('Верхний софтбокс', 'SPOT')
        ob = bpy.data.objects.new('Верхний софтбокс', ld); coll.objects.link(ob)
        tg = bpy.data.objects.new('Верхний софтбокс · цель', None); tg.empty_display_size = .3; coll.objects.link(tg)
        c = ob.constraints.new('TRACK_TO'); c.target = tg; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    else:
        tg = bpy.data.objects['Верхний софтбокс · цель']
    L = ob.data
    L.energy = energy; L.color = (0.89, 0.92, 1.0); L.spot_size = size; L.spot_blend = 1.0; L.shadow_soft_size = 3.0
    L.specular_factor = 0.0   # только рассеянный свет: камера в финале смотрит строго сверху, блик софтбокса лёг бы пятном на стекло
    try: L.use_custom_distance = True; L.cutoff_distance = cutoff
    except Exception: pass
    ob.location = loc; tg.location = target
    return ob


def set_base(mname, rgb, rough=None):
    m = bpy.data.materials.get(mname)
    if not m or not m.node_tree: return
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None: return
    b.inputs['Base Color'].default_value = (*rgb, 1)
    if rough is not None: b.inputs['Roughness'].default_value = rough


def tint_texture(mname, mul):
    """Текстура базового цвета × цвет (тон стола под холодную гамму «Гаджетотеки»)."""
    m = bpy.data.materials.get(mname)
    if not m or not m.node_tree: return
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None or not b.inputs['Base Color'].is_linked: return
    if nt.nodes.get('Тон под студию'): nt.nodes['Тон под студию'].inputs[1].default_value = mul; return
    src = b.inputs['Base Color'].links[0].from_socket
    vm = nt.nodes.new('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY'; vm.name = vm.label = 'Тон под студию'
    vm.location = (b.location.x - 220, b.location.y + 60)
    nt.links.new(src, vm.inputs[0]); vm.inputs[1].default_value = mul
    nt.links.new(vm.outputs[0], b.inputs['Base Color'])


def world_light(strength):
    w = bpy.context.scene.world
    n = w.node_tree.nodes.get('Окружение: свет')
    if n: n.inputs['Strength'].default_value = strength


def fog(sc, start, depth):
    sc.world.mist_settings.start = start; sc.world.mist_settings.depth = depth


def exposure(sc, ev):
    nt = getattr(sc, 'compositing_node_group', None) or sc.node_tree
    n = nt.nodes.get('Экспозиция')
    if n: n.inputs['Exposure'].default_value = ev
    sc['etv_exposure'] = ev
