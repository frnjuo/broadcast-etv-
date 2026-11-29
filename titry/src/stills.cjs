// Отдельные кадры с подложкой: node stills.cjs <out> '[["now",1.5,"bg.png"],...]'
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const out = process.argv[2], list = JSON.parse(process.argv[3]); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto('file://' + path.join(__dirname, 'preview.html')); await p.evaluate(() => window.ready);
  for (const [id, t, bg] of list) {
    const b64 = await p.evaluate(async ([id, t, bg]) => { const i = window.SPEC.comps.findIndex(c => c.id === id); const im = bg ? await window.loadBg(bg) : null; window.drawFrame(i, t, im); return document.getElementById('c').toDataURL('image/png').split(',')[1]; }, [id, t, bg ? 'data:image/png;base64,' + fs.readFileSync(bg).toString('base64') : null]);
    fs.writeFileSync(path.join(out, `${id}_${t}.png`), Buffer.from(b64, 'base64'));
  }
  await b.close();
})();
