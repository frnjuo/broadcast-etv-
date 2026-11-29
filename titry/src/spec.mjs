// Описание титров Е ТВ: одно на два исполнителя — сборщик проекта After Effects (ETV_titry.jsx) и превью-рендер в браузере.
// Слои перечислены сверху вниз, как в окне таймлайна After Effects. Анимируемое свойство — { k: [[время, значение, сглаживание], ...] },
// сглаживание относится к участку от этого ключа до следующего: out — резкий старт и долгое торможение, in — разгон, inout, lin, hold.
// Прямоугольник: w, h, r — скругление; ax, ay — какая точка прямоугольника стоит в начале координат слоя (0 — левый/верхний край, 1 — правый/нижний).
// Ширина в процентах (fit) — подгонка под ширину текста: (fit.dx + ширина текста + fit.pad) × значение / 100.
// Текст: позиция — начало базовой линии; tw — интервал печати по буквам, twOut — интервал стирания.
// matte: true — слой служит альфа-маской для слоя прямо под ним (сам не виден).
// off: true — слой есть в композиции, но выключен (затемнение промо: титры без фона, затемнение — по желанию).

const C = { ink: '#080A0F', navy: '#111722', cyan: '#00D9FF', violet: '#7A35FF', fg: '#E6EEF8', mute: '#93A6C2', sub: '#B4C2D6', line: '#C8D7EB', plate: '#0A0F18', white: '#FFFFFF' };
export const EASE = { out: [0.22, 0.88, 0.25, 1], in: [0.6, 0, 0.8, 0.15], inout: [0.5, 0, 0.5, 1] };

// ---------- знак Е (тот же контур, что в заставках): единицы, центр в нуле, y вниз ----------
const LG = { W: 1.6, H: 1.1, t: .2, R: .4, m: .09, Wm: 1.5 };
export function logoPath() {
  const { W, H, t, R, m, Wm } = LG, h = H / 2, c = h - R, r = R - t, k = 0.5523;
  // вершины в координатах «y вверх», потом переворот и центровка
  const V = [], I = [], O = [];
  const add = (x, y, ix = 0, iy = 0, ox = 0, oy = 0) => { V.push([x, y]); I.push([ix, iy]); O.push([ox, oy]); };
  add(W, h);
  add(R, h, 0, 0, -k * R, 0);
  add(0, c, 0, k * R, 0, 0);
  add(0, -c, 0, 0, 0, -k * R);
  add(R, -h, -k * R, 0, 0, 0);
  add(W, -h);
  add(W, -h + t);
  add(R, -h + t, 0, 0, -k * r, 0);
  add(t, -c, 0, -k * r, 0, 0);
  add(t, -m);
  add(Wm, -m);
  add(Wm, m);
  add(t, m);
  add(t, c, 0, 0, 0, k * r);
  add(R, h - t, -k * r, 0, 0, 0);
  add(W, h - t);
  const cx = W / 2, f = ([x, y]) => [+(x - cx).toFixed(5), +(-y).toFixed(5)], g = ([x, y]) => [+x.toFixed(5), +(-y).toFixed(5)];
  return { v: V.map(f), i: I.map(g), o: O.map(g), w: W, h: H };
}
// контур знака ломаной (для растра пикселей)
function logoPoly(L, n = 24) {
  const P = [];
  for (let j = 0; j < L.v.length; j++) {
    const a = L.v[j], b = L.v[(j + 1) % L.v.length], c1 = [a[0] + L.o[j][0], a[1] + L.o[j][1]], c2 = [b[0] + L.i[(j + 1) % L.v.length][0], b[1] + L.i[(j + 1) % L.v.length][1]];
    for (let s = 0; s < n; s++) { const u = s / n, v = 1 - u; P.push([v * v * v * a[0] + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * b[0], v * v * v * a[1] + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * b[1]]); }
  }
  return P;
}
function inside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
// знак из пикселей: клетки сетки cell (px), покрытые знаком; масштаб s px на единицу
function logoCells(L, s, cell) {
  const P = logoPoly(L), W = L.w * s, H = L.h * s, nx = Math.round(W / cell), ny = Math.round(H / cell), out = [];
  for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    let hit = 0; const N = 5;
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const x = (-W / 2 + (ix + (a + .5) / N) * W / nx) / s, y = (-H / 2 + (iy + (b + .5) / N) * H / ny) / s; if (inside(P, x, y)) hit++; }
    if (hit / (N * N) > .42) out.push({ x: +(-W / 2 + (ix + .5) * W / nx).toFixed(2), y: +(-H / 2 + (iy + .5) * H / ny).toFixed(2), ix, iy, nx, ny });
  }
  return out;
}

// ---------- помощники ----------
const K = (...keys) => ({ k: keys });
const fadeIO = (a, b, c, d, v = 100) => K([a, 0, 'out'], [b, v, 'hold'], [c, v, 'in'], [d, 0, 'hold']);
const rect = (name, o) => ({ name, type: 'shape', prim: 'rect', ax: .5, ay: .5, r: 0, ...o });
const ell = (name, o) => ({ name, type: 'shape', prim: 'ellipse', ...o });
const text = (name, s, o) => ({ name, type: 'text', text: s, just: 'l', track: 0, ...o });
const matte = (name, x, y, w, h, o = {}) => rect(name, { x, y, w, h, ax: 0, ay: 0, fill: C.white, matte: true, ...o });

// ---------- 1. Экранный логотип ----------
function compLogo(L) {
  const s = 56 / L.h, X = 1716, Y = 108, cell = 7.4, cells = logoCells(L, s, cell);
  const xs = cells.map(c => c.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const wave = c => (c.x - x0) / (x1 - x0);
  // пиксели: волной слева направо загораются, под ними проявляется гладкий знак, пиксели гаснут; на уходе — обратно, справа налево
  const cellKeys = cells.map((c, i) => {
    const jit = ((c.ix * 7 + c.iy * 13) % 5) * .012, a = .08 + .42 * wave(c) + jit, b = .92 + .18 * wave(c), d = 6.85 + .2 * (1 - wave(c)) + jit, e = 7.2 + .25 * (1 - wave(c));
    return { x: c.x, y: c.y, op: K([a, 0, 'out'], [a + .07, 100, 'hold'], [b, 100, 'in'], [b + .12, 0, 'hold'], [d, 0, 'out'], [d + .06, 100, 'hold'], [e, 100, 'in'], [e + .1, 0, 'hold']) };
  });
  return {
    id: 'logo', name: '01 Экранный логотип', dur: 8,
    note: 'Экранный логотип: знак Е собирается из пикселей, проявляется гладким, через пару секунд по нему проходит блик; уход — снова через пиксели. Правый верхний угол, внутри безопасной зоны.',
    markers: [[0, 'Появление'], [2.8, 'Блик'], [6.85, 'Уход']],
    layers: [
      text('ТВ', 'ТВ', { font: 'mono', size: 22, color: C.fg, track: 60, x: X + 46, y: Y + 26, tw: [1.0, 1.2], twOut: [6.85, 7.0] }),
      { ...rect('Знак Е · маска блика', { prim: 'logo', s, x: X, y: Y, fill: C.white }), matte: true },
      rect('Блик', { x: K([2.8, X - 130, 'inout'], [3.6, X + 130, 'hold']), y: Y, w: 24, h: 110, rot: 22, fill: C.white, fillOp: 60, blend: 'add', blur: 8 }),
      rect('Знак Е', { prim: 'logo', s, x: X, y: Y, fill: C.cyan, op: K([0.72, 0, 'out'], [1.05, 100, 'hold'], [6.85, 100, 'in'], [7.1, 0, 'hold']), glow: { r: 14, k: .7 } }),
      { name: 'Знак Е · пиксели', type: 'shape', prim: 'cells', x: X, y: Y, size: cell - 1.2, fill: C.cyan, cells: cellKeys, glow: { r: 10, k: .6 } },
    ],
  };
}

// ---------- 2. Маркер возрастных ограничений ----------
function compAge(label) {
  const X = 140, Y = 108, D = 88, tx = label.length <= 2 ? 30 : 27;
  return {
    id: 'age' + label.replace('+', ''), name: `02 Возрастной маркер ${label}`, dur: 6,
    note: 'Маркер возрастных ограничений: подложка раскрывается, световое кольцо обегает её по кругу, цифры печатаются; при замыкании кольца — световой импульс. Левый верхний угол, напротив логотипа.',
    markers: [[0, 'Появление'], [5.2, 'Уход']],
    layers: [
      text('Возраст', label, { font: 'title', size: tx, color: C.fg, just: 'c', x: X + (label.length <= 2 ? 1 : 2), y: Y + tx * .36, tw: [0.35, 0.62], twOut: [5.3, 5.45] }),
      ell('Импульс', { x: X, y: Y, w: D, h: D, stroke: C.cyan, sw: 2, sx: K([0.74, 100, 'out'], [1.3, 132, 'hold']), sy: K([0.74, 100, 'out'], [1.3, 132, 'hold']), op: K([0.74, 0, 'hold'], [0.75, 80, 'out'], [1.3, 0, 'hold']), glow: { r: 10, k: .6 } }),
      ell('Кольцо · свет', { x: X, y: Y, w: D, h: D, stroke: C.cyan, sw: 3.5, trim: K([0.1, 0, 'out'], [0.75, 100, 'hold'], [5.2, 100, 'in'], [5.55, 0, 'hold']), trimOff: 0, glow: { r: 12, k: .8 } }),
      ell('Кольцо', { x: X, y: Y, w: D, h: D, stroke: C.line, sw: 1.5, strokeOp: 35, op: fadeIO(0, .3, 5.45, 5.75) }),
      ell('Подложка', { x: X, y: Y, w: D - 4, h: D - 4, fill: C.plate, fillOp: 82, sx: K([0, 62, 'out'], [0.42, 100, 'hold'], [5.5, 100, 'in'], [5.85, 62, 'hold']), sy: K([0, 62, 'out'], [0.42, 100, 'hold'], [5.5, 100, 'in'], [5.85, 62, 'hold']), op: fadeIO(0, .3, 5.55, 5.85) }),
    ],
  };
}

// ---------- 3. «Сейчас в эфире» ----------
function compNow() {
  const X = 96, Y = 870, W = 1188, H = 124, X2 = 1300, W2 = 524, OUT = 7.8;
  const seg = [];
  for (let i = 0; i < 10; i++) {
    const x = 150 + i * 17, lit = i < 4, t = .9 + i * .055;
    seg.push(rect(`Шкала ${i + 1}`, { x, y: 960, w: 13, h: 7, ax: 0, ay: 0, fill: lit ? C.cyan : C.line, fillOp: lit ? 100 : 20, op: lit ? K([t, 0, 'out'], [t + .08, 100, 'hold'], [OUT + i * .02, 100, 'in'], [OUT + .12 + i * .02, 0, 'hold']) : fadeIO(.85, 1.0, OUT, OUT + .15), glow: lit ? { r: 8, k: .5 } : undefined }));
  }
  const pulse = []; for (let t = .7; t < OUT - .3; t += 1.3) pulse.push(t);
  const pk = (a, b) => K(...pulse.flatMap(t => [[t, a, 'out'], [t + 1.0, b, 'hold']]));
  return {
    id: 'now', name: '03 Сейчас в эфире', dur: 9,
    note: 'Плашка «Сейчас в эфире»: световая линия прочерчивает верх, плашка раскрывается вниз, метка печатается, мигает точка эфира, название выезжает из-под края, шкала показывает, сколько передачи уже прошло; справа — что дальше.',
    markers: [[0, 'Появление'], [1.0, 'Далее'], [OUT, 'Уход']],
    layers: [
      // правая плашка «Далее»
      matte('Окно: далее', X2 + 16, Y + 52, W2 - 32, 54),
      text('Далее: название', 'Гаджетотека', { font: 'title', size: 32, color: C.fg, x: X2 + 28, y: K([1.3, Y + 92 + 46, 'out'], [1.72, Y + 92, 'hold'], [OUT - .05, Y + 92, 'in'], [OUT + .25, Y + 92 + 46, 'hold']) }),
      text('Далее: метка', 'ДАЛЕЕ · 17:00', { font: 'mono', size: 20, color: C.cyan, track: 120, x: X2 + 28, y: Y + 42, tw: [1.25, 1.55], twOut: [OUT - .1, OUT + .05] }),
      rect('Далее: свет', { x: X2, y: Y, ax: 0, w: K([0.9, 0, 'out'], [1.3, W2, 'hold'], [OUT + .35, W2, 'in'], [OUT + .65, 0, 'hold']), h: 3, fill: C.cyan, glow: { r: 14, k: .8 } }),
      rect('Далее: плашка', { x: X2, y: Y, ax: 0, ay: 0, w: W2, h: K([1.0, 0, 'out'], [1.42, H, 'hold'], [OUT + .2, H, 'in'], [OUT + .5, 0, 'hold']), r: 6, fill: C.plate, fillOp: 86, stroke: C.cyan, sw: 1, strokeOp: 28 }),
      // основная плашка
      text('Время', '16:00 — 17:00', { font: 'mono', size: 22, color: C.mute, track: 40, just: 'r', x: X + W - 28, y: Y + 46, tw: [0.75, 1.05], twOut: [OUT - .1, OUT + .05] }),
      text('Анонс', 'Обзор игры «Орбита»: геймплей, графика, сюжет и звук', { font: 'body', size: 24, color: C.sub, x: K([0.8, 420, 'out'], [1.2, 400, 'hold'], [OUT - .05, 400, 'in'], [OUT + .2, 384, 'hold']), y: Y + 96, op: fadeIO(.8, 1.15, OUT - .05, OUT + .2) }),
      matte('Окно: название', 390, Y + 6, 700, 62),
      text('Название', 'Вердикт', { font: 'title', size: 40, color: C.fg, x: 400, y: K([0.55, Y + 58 + 58, 'out'], [1.0, Y + 58, 'hold'], [OUT - .1, Y + 58, 'in'], [OUT + .25, Y + 58 + 58, 'hold']) }),
      rect('Разделитель', { x: 372, y: Y + 20, ax: 0, ay: 0, w: 1, h: K([0.5, 0, 'out'], [0.85, H - 40, 'hold'], [OUT, H - 40, 'in'], [OUT + .25, 0, 'hold']), fill: C.line, fillOp: 24 }),
      ...seg,
      text('Метка 2', 'В ЭФИРЕ', { font: 'mono', size: 20, color: C.cyan, track: 120, x: 150, y: Y + 72, tw: [0.58, 0.8], twOut: [OUT - .1, OUT + .05] }),
      text('Метка 1', 'СЕЙЧАС', { font: 'mono', size: 20, color: C.cyan, track: 120, x: 150, y: Y + 46, tw: [0.45, 0.66], twOut: [OUT - .1, OUT + .05] }),
      ell('Эфир: волна', { x: 127, y: Y + 40, w: 12, h: 12, stroke: C.cyan, sw: 2, sx: pk(100, 280), sy: pk(100, 280), op: K([0, 0, 'hold'], ...pulse.flatMap(t => [[t, 85, 'out'], [t + 1.0, 0, 'hold']])) }),
      ell('Эфир: точка', { x: 127, y: Y + 40, w: 12, h: 12, fill: C.cyan, sx: K([0.45, 0, 'out'], [0.62, 100, 'hold'], [OUT, 100, 'in'], [OUT + .12, 0, 'hold']), sy: K([0.45, 0, 'out'], [0.62, 100, 'hold'], [OUT, 100, 'in'], [OUT + .12, 0, 'hold']), glow: { r: 10, k: .8 } }),
      rect('Свет', { x: X, y: Y, ax: 0, w: K([0, 0, 'out'], [0.45, W, 'hold'], [OUT + .4, W, 'in'], [OUT + .75, 0, 'hold']), h: 3, fill: C.cyan, glow: { r: 14, k: .8 } }),
      rect('Плашка', { x: X, y: Y, ax: 0, ay: 0, w: W, h: K([0.15, 0, 'out'], [0.6, H, 'hold'], [OUT + .25, H, 'in'], [OUT + .55, 0, 'hold']), r: 6, fill: C.plate, fillOp: 88, stroke: C.cyan, sw: 1, strokeOp: 30 }),
    ],
  };
}

// ---------- 4. Нижний титр ----------
function compLower(L) {
  const OUT = 9.0, TY = 962, TH = 52, NX = 102, NY = 794, NH = 72, RY = NY + NH, RH = 44;
  const crawl = 'Е ТВ: финал турнира по «Орбите» — в субботу в 19:00   •   «Гаджетотека» разберёт VR-шлем без проводов   •   Новая портативная консоль выйдет в декабре   •   «Вердикт» оценит пять новинок недели   •   ';
  const speed = 120, x0 = 1880;
  const k = (a, b, c, d, full) => K([a, 0, 'out'], [b, full, 'hold'], [c, full, 'in'], [d, 0, 'hold']);
  return {
    id: 'lower', name: '04 Нижний титр', dur: 10,
    note: 'Нижний титр: бегущая строка раскрывается от световой линии, метка «НОВОСТИ» выезжает слева, строка бежит; плашка имени растёт от световой полосы, имя и должность проявляются. Ширина плашек подстраивается под текст.',
    markers: [[0, 'Появление'], [OUT, 'Уход']],
    layers: [
      // имя и должность
      matte('Окно: должность', NX, RY, 0, RH, { w: K([0.85, 0, 'out'], [1.25, 100, 'hold'], [OUT, 100, 'in'], [OUT + .3, 0, 'hold']), fit: { layer: 'Должность', dx: 24, pad: 24 } }),
      text('Должность', 'Ведущий рубрики «Вердикт»', { font: 'body', size: 24, color: C.sub, x: NX + 24, y: RY + 30 }),
      rect('Плашка должности', { x: NX, y: RY, ax: 0, ay: 0, w: K([0.85, 0, 'out'], [1.25, 100, 'hold'], [OUT, 100, 'in'], [OUT + .3, 0, 'hold']), fit: { layer: 'Должность', dx: 24, pad: 24 }, h: RH, fill: C.navy, fillOp: 94 }),
      matte('Окно: имя', NX, NY, 0, NH, { w: K([0.62, 0, 'out'], [1.08, 100, 'hold'], [OUT + .12, 100, 'in'], [OUT + .45, 0, 'hold']), fit: { layer: 'Имя', dx: 26, pad: 30 } }),
      text('Имя', 'Иван Беляев', { font: 'title', size: 38, color: C.fg, x: K([0.66, NX + 6, 'out'], [1.12, NX + 26, 'hold']), y: NY + 50 }),
      rect('Плашка имени', { x: NX, y: NY, ax: 0, ay: 0, w: K([0.62, 0, 'out'], [1.08, 100, 'hold'], [OUT + .12, 100, 'in'], [OUT + .45, 0, 'hold']), fit: { layer: 'Имя', dx: 26, pad: 30 }, h: NH, fill: C.plate, fillOp: 90 }),
      rect('Свет имени', { x: 96, y: RY, ax: 0, ay: 1, w: 6, h: K([0.45, 0, 'out'], [0.8, NH, 'hold'], [OUT + .4, NH, 'in'], [OUT + .65, 0, 'hold']), fill: C.cyan, glow: { r: 12, k: .8 } }),
      // бегущая строка
      matte('Окно: строка', 340, TY, 1580, TH),
      text('Бегущая строка', crawl + crawl + crawl, { font: 'body', size: 28, color: C.fg, x: K([0.5, x0, 'lin'], [10, x0 - speed * 9.5, 'hold']), y: TY + 35, op: k(.5, .7, OUT + .1, OUT + .3, 100) }),
      { ...rect('Метка: знак', { prim: 'logo', s: 22 / L.h, x: 128, y: TY + 26, fill: C.ink }), op: k(.6, .78, OUT + .1, OUT + .25, 100) },
      text('Метка: текст', 'НОВОСТИ', { font: 'mono', size: 21, color: C.ink, track: 140, x: 156, y: TY + 33, tw: [0.62, 0.85], twOut: [OUT, OUT + .15] }),
      rect('Метка', { x: 96, y: TY, ax: 0, ay: 0, w: K([0.3, 0, 'out'], [0.62, 228, 'hold'], [OUT + .2, 228, 'in'], [OUT + .45, 0, 'hold']), h: TH, fill: C.cyan }),
      rect('Строка: свет', { x: 0, y: TY, ax: 0, w: K([0, 0, 'out'], [0.45, 1920, 'hold'], [OUT + .45, 1920, 'in'], [OUT + .8, 0, 'hold']), h: 2, fill: C.cyan, glow: { r: 12, k: .7 } }),
      rect('Строка: подложка', { x: 0, y: TY, ax: 0, ay: 0, w: 1920, h: K([0.1, 0, 'out'], [0.5, TH, 'hold'], [OUT + .3, TH, 'in'], [OUT + .65, 0, 'hold']), fill: C.ink, fillOp: 90 }),
    ],
  };
}

// ---------- 5. Промо «Далее»: три пункта ----------
function compPromo(L) {
  const OUT = 9.0, rows = [['16:00', 'Вердикт', 'Обзор игры «Орбита»: оценки и вердикт'], ['18:30', 'Гаджетотека', 'VR-шлем: разбираем по деталям'], ['21:00', 'Киберспорт. Итоги недели', 'Лучшие матчи и главные моменты']];
  const layers = [];
  rows.forEach(([tm, title, sub], i) => {
    const y = 460 + i * 178, t = 1.0 + i * .38, o = OUT + (2 - i) * .08;
    if (i === 0) {
      layers.push(text(`Пункт ${i + 1}: метка`, 'ДАЛЕЕ', { font: 'mono', size: 18, color: C.cyan, track: 160, just: 'c', x: 1104, y: y - 5, op: fadeIO(t + .45, t + .7, o, o + .2) }));
      layers.push(rect(`Пункт ${i + 1}: рамка метки`, { x: 1104, y: y - 12, w: 118, h: 34, r: 4, stroke: C.cyan, sw: 1.5, strokeOp: 80, op: fadeIO(t + .4, t + .65, o, o + .2) }));
    }
    layers.push(text(`Пункт ${i + 1}: анонс`, sub, { font: 'body', size: 24, color: C.mute, x: K([t + .45, 170, 'out'], [t + .85, 150, 'hold'], [o, 150, 'in'], [o + .3, 130, 'hold']), y: y + 100, op: fadeIO(t + .45, t + .8, o, o + .3) }));
    layers.push(matte(`Окно: пункт ${i + 1}`, 140, y + 14, 1400, 58));
    layers.push(text(`Пункт ${i + 1}: название`, title, { font: 'title', size: 44, color: C.fg, x: 150, y: K([t + .25, y + 62 + 60, 'out'], [t + .7, y + 62, 'hold'], [o, y + 62, 'in'], [o + .3, y + 62 + 60, 'hold']) }));
    layers.push(rect(`Пункт ${i + 1}: свет линии`, { x: 270, y: y - 12, ax: 0, w: K([t + .1, 0, 'out'], [t + .45, 120, 'hold'], [o, 120, 'in'], [o + .25, 0, 'hold']), h: 3, fill: C.cyan, glow: { r: 10, k: .7 } }));
    layers.push(rect(`Пункт ${i + 1}: линия`, { x: 270, y: y - 12, ax: 0, w: K([t + .1, 0, 'out'], [t + .62, i === 0 ? 760 : 900, 'hold'], [o, i === 0 ? 760 : 900, 'in'], [o + .3, 0, 'hold']), h: 1.5, fill: C.line, fillOp: 32 }));
    layers.push(text(`Пункт ${i + 1}: время`, tm, { font: 'mono', size: 34, color: C.cyan, track: 40, x: 150, y, tw: [t, t + .25], twOut: [o, o + .15] }));
  });
  return {
    id: 'promo', name: '05 Промо: сегодня в эфире', dur: 10,
    note: 'Промо «Далее»: заголовок выезжает из-под края, световая черта под ним; три пункта программы появляются по очереди — время печатается, линия прочерчивается, название выезжает, ниже анонс. В углу — экранный логотип. Слой «Затемнение (по желанию)» выключен: включите его, если текст плохо читается на светлом кадре.',
    markers: [[0, 'Появление'], [1.0, 'Пункт 1'], [1.38, 'Пункт 2'], [1.76, 'Пункт 3'], [OUT, 'Уход']],
    layers: [
      text('Логотип: ТВ', 'ТВ', { font: 'mono', size: 22, color: C.fg, track: 60, x: 1762, y: 134, op: fadeIO(.35, .7, OUT + .35, OUT + .65) }),
      rect('Логотип: знак', { prim: 'logo', s: 56 / L.h, x: 1716, y: 108, fill: C.cyan, op: fadeIO(.3, .7, OUT + .3, OUT + .65), glow: { r: 14, k: .7 } }),
      ...layers,
      rect('Заголовок: свет', { x: 150, y: 336, ax: 0, w: K([0.5, 0, 'out'], [0.9, 150, 'hold'], [OUT + .3, 150, 'in'], [OUT + .55, 0, 'hold']), h: 4, fill: C.cyan, glow: { r: 14, k: .8 } }),
      matte('Окно: заголовок', 140, 238, 1500, 80),
      text('Заголовок', 'Сегодня в эфире', { font: 'title', size: 60, color: C.fg, x: 150, y: K([0.2, 304 + 80, 'out'], [0.68, 304, 'hold'], [OUT + .2, 304, 'in'], [OUT + .5, 304 + 80, 'hold']) }),
      text('Подзаголовок', 'Е ТВ · ИГРОВОЙ КАНАЛ', { font: 'mono', size: 20, color: C.cyan, track: 200, x: 152, y: 214, tw: [0.15, 0.55], twOut: [OUT + .25, OUT + .4] }),
      { name: 'Затемнение (по желанию)', type: 'solid', color: C.ink, mask: [-700, -700, 1120, 1780], feather: 560, op: fadeIO(0, .5, OUT + .5, OUT + .95, 88), off: true },
    ],
  };
}

export function buildSpec() {
  const L = logoPath();
  return {
    fps: 30, w: 1920, h: 1080,
    fonts: { title: 'Unbounded-ExtraBold', mono: 'JetBrainsMono-SemiBold', body: 'GolosText-SemiBold' },
    fontFiles: { title: 'Unbounded-ExtraBold.ttf', mono: 'JetBrainsMono-SemiBold.ttf', body: 'GolosText-SemiBold.ttf' },
    ease: EASE, logo: L, colors: C,
    str: {
      undo: 'Е ТВ: титры', folder: 'Е ТВ · титры', solids: 'Плашки и подложки',
      done: 'Е ТВ: собраны композиции титров — %n. Шрифты: Unbounded ExtraBold, JetBrains Mono SemiBold, Golos Text SemiBold (папка fonts рядом со скриптом).',
      errs: 'Не всё удалось настроить (композиции собраны, отличие только в этих деталях):',
      fontMiss: 'Не найдены шрифты (установите их из папки fonts и запустите скрипт ещё раз):',
    },
    comps: [compLogo(L), compAge('18+'), compAge('16+'), compAge('12+'), compAge('6+'), compAge('0+'), compNow(), compLower(L), compPromo(L)],
    // все титры одной композицией, друг за другом (маркер возраста — 18+, остальные варианты отличаются только цифрами)
    sequence: { name: '00 Все титры подряд', gap: 10 / 30, ids: ['logo', 'age18', 'now', 'lower', 'promo'] },
  };
}
