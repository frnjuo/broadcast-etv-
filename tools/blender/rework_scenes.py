# Доработка сцен заставок в Blender 4.4+ (проверено в 5.3).
# Полные сцены (свет, цвет, наполнение, камера):
#   blender -b blender/ETV_scene_ident.blend   -P tools/blender/rework_scenes.py -- ident   <out.blend>
#   blender -b blender/ETV_scene_verdict.blend -P tools/blender/rework_scenes.py -- verdict <out.blend>
#   blender -b blender/ETV_scene_gadget.blend  -P tools/blender/rework_scenes.py -- gadget  <out.blend>
# Флаги: --look-only — только свет, цвет, фон и наполнение, движение камеры версии 22 сохраняется (так собраны сцены версии 23);
#        --camera-only — только новый монтаж камеры (вариант со склейками планов, в версии 23 не используется).
# Запускать на исходных файлах версии 22: сценарий не рассчитан на повторный прогон по уже доработанному файлу.
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import etv_rework as R

args = sys.argv[sys.argv.index('--') + 1:]
CAMERA_ONLY = '--camera-only' in args
LOOK_ONLY = '--look-only' in args
args = [a for a in args if a not in ('--camera-only', '--look-only')]
which, out = args[0], args[1] if len(args) > 1 else bpy.data.filepath
sc = bpy.context.scene
if sc.name.startswith('Графика'): sc = bpy.data.scenes[0]
TOP = (-math.pi / 2, 0.0, 0.0)   # поворот цели для вида строго сверху (верх кадра — +Y)


def common_colour():
    R.purple_to_cyan_materials()
    R.purple_to_cyan_lights()
    R.purple_to_cyan_objects()


# ======================= Заставка канала =======================
def ident_look():
    common_colour()
    # свет: как в «Гаджетотеке» — верхний софтбокс, ключевой сильнее, туман не съедает финальный вид сверху
    R.top_softbox(sc, (0.5, 1.5, 22.0), (0.5, 1.5, 0.0), energy=4200)
    R.scale_curve(R.fcurve(bpy.data.objects['Ключевой'].data, 'energy'), 1.45)
    R.fog(sc, 34.0, 40.0)
    R.world_light(1.0)
    # тон: стол и стена в холодной серо-синей гамме «Гаджетотеки», картриджи светлее стола
    R.tint_texture('Материал 1', (1.3, 1.55, 2.1))
    R.set_base('Материал 6', (0.016, 0.021, 0.034))
    R.set_base('Материал 5', (0.010, 0.013, 0.022))
    for m in ('Материал 35', 'Материал 37', 'Материал 39', 'Материал 41'):
        R.set_base(m, (0.030, 0.038, 0.058))
    # знак Е на крышке консоли: светится сама форма (чёткий край), спрайт с размытой картинкой остаётся ореолом;
    # загорается по той же кривой, что ореол (картридж вставлен — кадры 264–286)
    R.glow_follow('Материал 13', 'Материал 15', 'nodes["Непрозрачность"].outputs[0].default_value',
                  (0.0, 0.85, 1.0), gain=2.4, halo=0.85)


def ident_camera():
    # «проезд за картриджами» (почти стоп-кадр) и кран в финал — один непрерывный проход;
    # финал не стоит на месте: камера медленно отходит и выравнивает крен
    R.rekey_camera(sc, 297, 450, [
        {'f': 297},
        {'f': 318},
        {'f': 345, 'cam': (-8.0, -8.2, 4.4), 'tgt': (0.3, 1.4, 0.5), 'rot': (-0.22, 0.14, -0.02), 'lens': 46.0, 'fstop': 8.0},
        {'f': 372, 'cam': (-2.2, -7.2, 19.0), 'tgt': (0.0, -0.3, 0.1), 'rot': (-1.0, 0.08, -0.02), 'lens': 54.0, 'fstop': 16.0},
        {'f': 396, 'cam': (0.0, -0.12, 27.8), 'tgt': (0.0, -0.1, 0.0), 'rot': (TOP[0], 0, 0.035), 'lens': 56.5, 'fstop': 22.0, 'shift': (0, 0)},
        {'f': 450, 'cam': (0.0, -0.12, 29.6), 'tgt': (0.0, -0.1, 0.0), 'rot': TOP, 'lens': 56.5, 'fstop': 22.0, 'shift': (0, 0), 'free': True},
    ])
    R.noise_span(sc, 297, 450, blend_out=40)


# ======================= «Вердикт» =======================
def verdict_look():
    common_colour()
    # оттиск: циановая краска чуть темнее, чтобы читалась на бумаге; кожаная подложка (тёмно-синяя) не трогается
    R.purple_to_cyan_images({'Image_4': .62}, skip=('Image_1', 'Image_2'))
    # надпись на штемпельной подушке «… · ФИОЛЕТОВАЯ» → остаётся «ШТЕМПЕЛЬНАЯ ПОДУШКА» (линейка и точки справа не трогаются)
    R.clear_image_rect('Image_41', 365, 1024, 0, 57)
    R.top_softbox(sc, (0.0, 2.0, 22.0), (0.0, 2.0, 0.0), energy=4200)
    R.world_light(1.0)
    R.fog(sc, 34.0, 40.0)


def verdict_camera():
    # планы 2 и 3 (две точки на одно табло — скачок) связаны облётом табло без склейки
    R.rekey_camera(sc, 128, 176, [
        {'f': 128},
        {'f': 152, 'cam': (7.6, -6.7, 3.55), 'tgt': (6.2, 0.15, 0.3), 'shift': (0.03, 0.024), 'fstop': 6.2},
        {'f': 176},
    ])
    R.noise_span(sc, 82, 219)
    # финал: кран в вид сверху спокойнее (растянут), а вместо 2 с стоп-кадра — кран медленно доходит вверх и выравнивает крен
    f0, f1, g1 = 308, 385, 426                     # кран шёл 308→385, теперь 308→426
    src = lambda f: f0 + (f - f0) * (f1 - f0) / (g1 - f0)
    st385 = R.cam_state(sc, 385)
    R.rekey_camera(sc, 300, 450, [
        {'f': 300}, {'f': 308},
        *[{'f': f, 'src': src(f)} for f in (326, 346, 366, 386, 406)],
        {'f': g1, 'src': f1, 'rot': (st385['rot'][0], st385['rot'][1], 0.03)},
        {'f': 450, 'cam': (0.0, -0.9, 25.6), 'tgt': (0.0, -0.9, 0.0), 'rot': TOP, 'lens': 52.0, 'free': True},
    ])
    R.noise_span(sc, 283, 450, blend_out=40)


# ======================= «Гаджетотека» =======================
def gadget_look():
    import gadget_fill
    common_colour()
    gadget_fill.build(sc)


def gadget_camera():
    # короткий план геймпада (0,9 с) и общий план — один проход: камера отъезжает от геймпада и открывает зал с коробкой
    R.rekey_camera(sc, 76, 117, [
        {'f': 76},
        {'f': 97, 'cam': (-3.4, -10.2, 7.6), 'tgt': (-3.2, 2.2, 0.6), 'lens': 40.5, 'fstop': 9.0, 'shift': (0.07, 0.07)},
        {'f': 117, 'cut_after': True},
    ])
    R.noise_span(sc, 61, 117)
    # шлем ложится в коробку и кран в финал — один непрерывный подъём; финал без стоп-кадра (медленный отъезд, крен выравнивается)
    R.rekey_camera(sc, 294, 450, [
        {'f': 294}, {'f': 330},
        {'f': 348, 'cam': (4.6, -10.2, 3.4), 'tgt': (0.2, 2.2, 0.8), 'lens': 42.0, 'fstop': 10.0, 'shift': (0.05, 0.0)},
        {'f': 370, 'cam': (2.4, -8.6, 16.5), 'tgt': (0.0, 0.6, 0.1), 'rot': (-0.95, 0.0, 0.0), 'lens': 51.0, 'fstop': 18.0, 'shift': (0, 0)},
        {'f': 393, 'cam': (0.0, 0.17, 28.4), 'tgt': (0.0, 0.2, 0.0), 'rot': (TOP[0], 0, 0.035), 'lens': 56.5, 'fstop': 22.0, 'shift': (0, 0)},
        {'f': 450, 'cam': (0.0, 0.17, 30.3), 'tgt': (0.0, 0.2, 0.0), 'rot': TOP, 'lens': 56.5, 'fstop': 22.0, 'shift': (0, 0), 'free': True},
    ])
    R.noise_span(sc, 294, 450, blend_out=40)


STEPS = {'ident': (ident_look, ident_camera), 'verdict': (verdict_look, verdict_camera), 'gadget': (gadget_look, gadget_camera)}
look, camera = STEPS[which]
if not CAMERA_ONLY: look()
if not LOOK_ONLY: camera()
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
print('SAVED', out)
