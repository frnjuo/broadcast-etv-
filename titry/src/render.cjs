// Рендер титров из превью-страницы: кадры PNG с прозрачностью → titry/build/frames/<id>/%04d.png
// node render.cjs [id,id...]   (окружение: ETV_ROUTES — перехват CDN не нужен, всё локально)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const root = path.resolve(__dirname, '..'), only = process.argv[2] ? process.argv[2].split(',') : null;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => console.log('PAGEERR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await p.goto('file://' + path.join(__dirname, 'preview.html')); await p.evaluate(() => window.ready);
  const comps = await p.evaluate(() => window.SPEC.comps.map((c, i) => ({ i, id: c.id, dur: c.dur })));
  // VARIANT=off — с выключенными слоями «по желанию» (промо с затемнением), кадры в <id>_vkl
  const withOff = process.env.VARIANT === 'off';
  for (const c of comps) {
    if (only && !only.includes(c.id)) continue;
    const dir = path.join(root, 'build', 'frames', c.id + (withOff ? '_vkl' : '')); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const n = Math.round(c.dur * 30);
    for (let f = 0; f < n; f++) {
      const b64 = await p.evaluate(([i, t, w]) => { window.drawFrame(i, t, null, w); return document.getElementById('c').toDataURL('image/png').split(',')[1]; }, [c.i, f / 30, withOff]);
      fs.writeFileSync(path.join(dir, String(f).padStart(4, '0') + '.png'), Buffer.from(b64, 'base64'));
    }
    console.log('done', c.id, n);
  }
  await b.close();
})();
