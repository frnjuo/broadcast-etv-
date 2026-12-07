# Рендер сцены в кадры PNG (докатывается повторным запуском: готовые кадры пропускаются) и сборка MP4 средствами Blender.
#   blender -b blender/ETV_scene_ident.blend -P tools/blender/render_video.py -- frames/blender/ident video/blender/ETV_01_zastavka_kanala.mp4 [сэмплы]
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
fdir, mp4 = os.path.abspath(a[0]), os.path.abspath(a[1])
samples = int(a[2]) if len(a) > 2 else 64
os.makedirs(fdir, exist_ok=True); os.makedirs(os.path.dirname(mp4), exist_ok=True)
sc = bpy.context.scene
if sc.name.startswith('Графика'): sc = bpy.data.scenes[0]
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1920, 1080, 100
sc.eevee.taa_render_samples = samples
r = sc.render
try: r.image_settings.media_type = 'IMAGE'
except Exception: pass
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.image_settings.compression = 30
r.use_overwrite = False; r.use_placeholder = True
r.filepath = os.path.join(fdir, 'f####')
bpy.ops.render.render(animation=True, scene=sc.name)
print('FRAMES DONE')

# сборка: секвенсор новой сцены, кадры → H.264, 30 к/с
enc = bpy.data.scenes.new('Сборка MP4')
enc.render.resolution_x, enc.render.resolution_y, enc.render.resolution_percentage = 1920, 1080, 100
enc.render.fps = sc.render.fps; enc.frame_start = 1; enc.frame_end = sc.frame_end - sc.frame_start + 1
se = enc.sequence_editor_create()
files = sorted(f for f in os.listdir(fdir) if f.endswith('.png'))
strips = se.strips if hasattr(se, 'strips') else se.sequences   # Blender 5: strips (пустая коллекция ложна — не через `or`)
st = strips.new_image('кадры', os.path.join(fdir, files[0]), 1, 1)
for f in files[1:]: st.elements.append(f)
st.frame_final_end = len(files) + 1
try: enc.view_settings.view_transform = 'Standard'
except Exception: pass
er = enc.render
try: er.image_settings.media_type = 'VIDEO'
except Exception: pass
er.image_settings.file_format = 'FFMPEG'
er.ffmpeg.format = 'MPEG4'; er.ffmpeg.codec = 'H264'; er.ffmpeg.constant_rate_factor = 'HIGH'; er.ffmpeg.ffmpeg_preset = 'GOOD'
er.ffmpeg.audio_codec = 'NONE'
er.filepath = mp4
er.use_file_extension = False
bpy.ops.render.render(animation=True, scene=enc.name)
print('MP4 DONE', mp4)
