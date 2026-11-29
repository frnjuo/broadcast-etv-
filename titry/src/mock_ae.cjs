// Проверка ETV_titry.jsx без After Effects: имитация объектной модели AE со строгими именами свойств.
// Неизвестное имя свойства, неверная размерность значения, ключ или сглаживание не того размера, синтаксическая ошибка
// в выражении — ошибка. Выражения дополнительно вычисляются на тестовых данных.
// node mock_ae.cjs ../ETV_titry.jsx
const fs = require('fs'), vm = require('vm');
const T = { OneD: 'OneD', TwoD: 'TwoD', ThreeD: 'ThreeD', TwoD_SPATIAL: 'TwoD_SPATIAL', ThreeD_SPATIAL: 'ThreeD_SPATIAL', COLOR: 'COLOR', SHAPE: 'SHAPE', TEXT_DOCUMENT: 'TEXT_DOCUMENT', CUSTOM: 'CUSTOM' };
const KIT = { LINEAR: 6612, BEZIER: 6613, HOLD: 6614 };
const problems = [], stats = { layers: 0, keys: 0, expr: 0, comps: 0, mattes: 0 };
function fail(msg) { problems.push(msg); throw new Error(msg); }
class Shape { constructor() { this.vertices = []; this.inTangents = []; this.outTangents = []; this.closed = false; } }
class KeyframeEase { constructor(speed, influence) { if (!isFinite(speed)) fail('скорость ключа не число: ' + speed); if (!(influence >= 0.1 && influence <= 100)) fail('влияние ключа вне 0.1–100: ' + influence); this.speed = speed; this.influence = influence; } }
class MarkerValue { constructor(c) { this.comment = c; } }
class TextDocument { constructor(t) { this.text = t; this.font = 'ArialMT'; this.fontSize = 36; this.fillColor = [1, 1, 1]; this.applyFill = true; this.applyStroke = false; this.tracking = 0; this.justification = 'L'; } resetCharStyle() { } resetParagraphStyle() { } }
const dimsOf = t => ({ OneD: 1, TwoD: 2, ThreeD: 3, TwoD_SPATIAL: 2, ThreeD_SPATIAL: 3, COLOR: 3 })[t];
class Prop {
  constructor(matchName, type, value, owner) { this.matchName = matchName; this.name = matchName; this.propertyValueType = type; this._v = value; this.keys = []; this.owner = owner; this._expr = ''; this.parentProperty = owner; }
  get value() { return this._v; }
  check(v) {
    const t = this.propertyValueType;
    if (t === T.SHAPE) { if (!(v instanceof Shape)) fail(`${this.matchName}: нужна Shape`); if (v.vertices.some(p => p.some(x => !isFinite(x)))) fail(`${this.matchName}: вершина не число`); return; }
    if (t === T.TEXT_DOCUMENT) { if (!(v instanceof TextDocument)) fail(`${this.matchName}: нужен TextDocument`); return; }
    if (t === T.OneD) { if (typeof v !== 'number' || !isFinite(v)) fail(`${this.matchName}: нужно число, а не ${JSON.stringify(v)}`); return; }
    const n = dimsOf(t);
    if (!Array.isArray(v)) fail(`${this.matchName}: нужен массив`);
    const ok = t === T.COLOR ? (v.length === 3 || v.length === 4) : v.length === n;
    if (!ok) fail(`${this.matchName}: размерность ${v.length}, нужно ${n}`);
    if (v.some(x => typeof x !== 'number' || !isFinite(x))) fail(`${this.matchName}: элемент не число ${JSON.stringify(v)}`);
  }
  setValue(v) { this.check(v); if (this.keys.length) fail(`${this.matchName}: setValue при ключах`); this._v = v; }
  setValueAtTime(t, v) { this.check(v); if (!isFinite(t)) fail('время ключа'); this.keys.push({ t, v }); this.keys.sort((a, b) => a.t - b.t); stats.keys++; }
  get numKeys() { return this.keys.length; }
  setInterpolationTypeAtKey(i, a, b) { if (i < 1 || i > this.keys.length) fail(`${this.matchName}: нет ключа ${i}`); if (![a, b].every(x => Object.values(KIT).includes(x))) fail('тип интерполяции'); this.keys[i - 1].interp = [a, b]; }
  setTemporalEaseAtKey(i, inE, outE) {
    if (i < 1 || i > this.keys.length) fail(`${this.matchName}: нет ключа ${i}`);
    const sp = this.propertyValueType === T.TwoD_SPATIAL || this.propertyValueType === T.ThreeD_SPATIAL;
    const n = sp ? 1 : this.propertyValueType === T.TwoD ? 2 : this.propertyValueType === T.ThreeD ? 3 : 1;
    if (!Array.isArray(inE) || !Array.isArray(outE) || inE.length !== n || outE.length !== n) fail(`${this.matchName}: сглаживание размерности ${inE.length}/${outE.length}, нужно ${n}`);
    if (![...inE, ...outE].every(e => e instanceof KeyframeEase)) fail('не KeyframeEase');
    this.keys[i - 1].ease = [inE, outE];
  }
  setSpatialAutoBezierAtKey(i) { if (!(this.propertyValueType === T.TwoD_SPATIAL || this.propertyValueType === T.ThreeD_SPATIAL)) fail(`${this.matchName}: не пространственное`); }
  setSpatialContinuousAtKey(i) { this.setSpatialAutoBezierAtKey(i); }
  setSpatialTangentsAtKey(i, a, b) { this.setSpatialAutoBezierAtKey(i); if (a.length !== dimsOf(this.propertyValueType)) fail(`${this.matchName}: касательные ${a.length}`); }
  set expression(s) { this._expr = s; stats.expr++; try { new Function('value', 'time', 'thisComp', 'thisProperty', 'thisLayer', s); } catch (e) { fail(`${this.matchName}: синтаксис выражения: ${e.message}\n${s}`); } }
  get expression() { return this._expr; }
  valueAt(t) { if (!this.keys.length) return this._v; const k = this.keys; if (t <= k[0].t) return k[0].v; if (t >= k[k.length - 1].t) return k[k.length - 1].v; let i = 0; while (t > k[i + 1].t) i++; return k[i].v; }
}
class Group {
  constructor(matchName, owner, children, adders) { this.matchName = matchName; this.name = matchName; this.owner = owner; this.children = children || {}; this.adders = adders || {}; this.list = []; this.parentProperty = owner; }
  property(n) { if (typeof n === 'number') { return this.list[n - 1] || fail(`${this.matchName}: нет свойства №${n}`); } const c = this.children[n] || this.list.find(x => x.matchName === n || x.name === n); if (!c) fail(`${this.matchName}: нет свойства «${n}»`); return c; }
  addProperty(n) { const mk = this.adders[n]; if (!mk) fail(`${this.matchName}: нельзя добавить «${n}»`); const p = mk(this); this.list.push(p); return p; }
}
// конструкторы групп
const P = (mn, t, v) => owner => new Prop(mn, t, v, owner);
function grp(mn, kids, adders) { return owner => { const g = new Group(mn, owner, {}, adders); for (const [k, mk] of Object.entries(kids || {})) { const c = mk(g); c.parentProperty = g; g.children[k] = c; g.list.push(c); } return g; }; }
const rectG = grp('ADBE Vector Shape - Rect', { 'ADBE Vector Shape Direction': P('ADBE Vector Shape Direction', T.OneD, 1), 'ADBE Vector Rect Size': P('ADBE Vector Rect Size', T.TwoD, [100, 100]), 'ADBE Vector Rect Position': P('ADBE Vector Rect Position', T.TwoD_SPATIAL, [0, 0]), 'ADBE Vector Rect Roundness': P('ADBE Vector Rect Roundness', T.OneD, 0) });
const ellG = grp('ADBE Vector Shape - Ellipse', { 'ADBE Vector Shape Direction': P('ADBE Vector Shape Direction', T.OneD, 1), 'ADBE Vector Ellipse Size': P('ADBE Vector Ellipse Size', T.TwoD, [100, 100]), 'ADBE Vector Ellipse Position': P('ADBE Vector Ellipse Position', T.TwoD_SPATIAL, [0, 0]) });
const pathG = grp('ADBE Vector Shape - Group', { 'ADBE Vector Shape': P('ADBE Vector Shape', T.SHAPE, new Shape()) });
const trimG = grp('ADBE Vector Filter - Trim', { 'ADBE Vector Trim Start': P('ADBE Vector Trim Start', T.OneD, 0), 'ADBE Vector Trim End': P('ADBE Vector Trim End', T.OneD, 100), 'ADBE Vector Trim Offset': P('ADBE Vector Trim Offset', T.OneD, 0) });
const strokeG = grp('ADBE Vector Graphic - Stroke', { 'ADBE Vector Stroke Color': P('ADBE Vector Stroke Color', T.COLOR, [1, 1, 1]), 'ADBE Vector Stroke Width': P('ADBE Vector Stroke Width', T.OneD, 2), 'ADBE Vector Stroke Opacity': P('ADBE Vector Stroke Opacity', T.OneD, 100) });
const fillG = grp('ADBE Vector Graphic - Fill', { 'ADBE Vector Fill Color': P('ADBE Vector Fill Color', T.COLOR, [1, 0, 0]), 'ADBE Vector Fill Opacity': P('ADBE Vector Fill Opacity', T.OneD, 100) });
const vtrG = grp('ADBE Vector Transform Group', { 'ADBE Vector Anchor': P('ADBE Vector Anchor', T.TwoD_SPATIAL, [0, 0]), 'ADBE Vector Position': P('ADBE Vector Position', T.TwoD_SPATIAL, [0, 0]), 'ADBE Vector Scale': P('ADBE Vector Scale', T.TwoD, [100, 100]), 'ADBE Vector Rotation': P('ADBE Vector Rotation', T.OneD, 0), 'ADBE Vector Group Opacity': P('ADBE Vector Group Opacity', T.OneD, 100) });
const contentsAdders = {};
const vGroup = grp('ADBE Vector Group', { 'ADBE Vectors Group': o => new Group('ADBE Vectors Group', o, {}, contentsAdders), 'ADBE Vector Transform Group': vtrG });
Object.assign(contentsAdders, { 'ADBE Vector Shape - Rect': rectG, 'ADBE Vector Shape - Ellipse': ellG, 'ADBE Vector Shape - Group': pathG, 'ADBE Vector Filter - Trim': trimG, 'ADBE Vector Graphic - Stroke': strokeG, 'ADBE Vector Graphic - Fill': fillG, 'ADBE Vector Group': vGroup });
const fxParams = (mn, n) => { const k = {}; for (let i = 1; i <= n; i++) { const m = `${mn}-${String(i).padStart(4, '0')}`; k[m] = P(m, T.OneD, 0); } return grp(mn, k); };
const effectAdders = { 'ADBE Glo2': fxParams('ADBE Glo2', 10), 'ADBE Gaussian Blur 2': fxParams('ADBE Gaussian Blur 2', 3) };
const maskG = grp('ADBE Mask Atom', { 'ADBE Mask Shape': P('ADBE Mask Shape', T.SHAPE, new Shape()), 'ADBE Mask Feather': P('ADBE Mask Feather', T.TwoD, [0, 0]), 'ADBE Mask Opacity': P('ADBE Mask Opacity', T.OneD, 100), 'ADBE Mask Offset': P('ADBE Mask Offset', T.OneD, 0) });
class Layer {
  constructor(comp, kind, name) {
    this.comp = comp; this.kind = kind; this.name = name; this.enabled = true; this.guideLayer = false; stats.layers++;
    const tr = new Group('ADBE Transform Group', this, {});
    const pos = new Prop('ADBE Position', T.ThreeD_SPATIAL, [960, 540, 0], tr), self = this;
    let sep = false; Object.defineProperty(pos, 'dimensionsSeparated', { get: () => sep, set: v => { sep = v; } });
    tr.children = { 'ADBE Anchor Point': new Prop('ADBE Anchor Point', T.ThreeD_SPATIAL, [0, 0, 0], tr), 'ADBE Position': pos, 'ADBE Scale': new Prop('ADBE Scale', T.ThreeD, [100, 100, 100], tr), 'ADBE Rotate Z': new Prop('ADBE Rotate Z', T.OneD, 0, tr), 'ADBE Opacity': new Prop('ADBE Opacity', T.OneD, 100, tr) };
    const px = new Prop('ADBE Position_0', T.OneD, 960, tr), py = new Prop('ADBE Position_1', T.OneD, 540, tr);
    const origProp = tr.property.bind(tr);
    tr.property = n => { if (n === 'ADBE Position_0' || n === 'ADBE Position_1') { if (!sep) fail('Position_0/1 без разделения измерений'); return n === 'ADBE Position_0' ? px : py; } return origProp(n); };
    this.kids = { 'ADBE Transform Group': tr, 'ADBE Effect Parade': new Group('ADBE Effect Parade', this, {}, effectAdders) };
    if (kind === 'shape') this.kids['ADBE Root Vectors Group'] = new Group('ADBE Root Vectors Group', this, {}, { 'ADBE Vector Group': vGroup });
    if (kind === 'text') { const tp = new Group('ADBE Text Properties', this, {}); tp.children['ADBE Text Document'] = new Prop('ADBE Text Document', T.TEXT_DOCUMENT, new TextDocument(name), tp); this.kids['ADBE Text Properties'] = tp; }
    if (kind === 'solid') this.kids['ADBE Mask Parade'] = new Group('ADBE Mask Parade', this, {}, { 'ADBE Mask Atom': maskG });
  }
  property(n) { return this.kids[n] || fail(`слой ${this.kind}: нет «${n}»`); }
  set blendingMode(v) { if (v !== 'ADD') fail('режим наложения'); this._bm = v; }
  setTrackMatte(m, t) { const i = this.comp.list.indexOf(this), j = this.comp.list.indexOf(m); if (j !== i - 1) fail(`маска «${m.name}» не над слоем «${this.name}»`); if (t !== 'ALPHA') fail('тип маски'); this.matte = m.name; stats.mattes++; }
  sourceRectAtTime() { return { left: 2, top: -30, width: 240, height: 40 }; }
}
class Comp {
  constructor(name, w, h, pa, dur, fps) { this.name = name; this.width = w; this.height = h; this.duration = dur; this.frameRate = fps; this.list = []; stats.comps++; const self = this;
    this.layers = { add: item => { if (!(item instanceof Comp)) fail('layers.add: не композиция'); const l = self.add(new Layer(self, 'precomp', item.name)); l.source = item; l.startTime = 0; return l; }, addShape: () => self.add(new Layer(self, 'shape', 'Shape Layer')), addText: s => self.add(new Layer(self, 'text', s)), addSolid: (c, n, w, h, pa, d) => { if (c.length !== 3) fail('цвет плашки'); if (w !== 1920 || h !== 1080) fail('размер плашки'); return self.add(new Layer(self, 'solid', n)); } };
    this.markerProperty = new Prop('ADBE Marker', T.CUSTOM, null, this); this.markerProperty.check = () => { };
  }
  add(l) { this.list.unshift(l); return l; }
  layer(i) { return this.list[i - 1] || fail('нет слоя ' + i); }
  openInViewer() { }
}
let alertMsg = '';
const ctx = {
  app: { project: { items: { addFolder: n => ({ name: n }), addComp: (...a) => { const c = new Comp(...a); ctx.__comps.push(c); return c; } } }, beginUndoGroup() { }, endUndoGroup() { }, newProject() { } },
  PropertyValueType: T, KeyframeInterpolationType: KIT, KeyframeEase, Shape, MarkerValue, TextDocument,
  ParagraphJustification: { LEFT_JUSTIFY: 'L', CENTER_JUSTIFY: 'C', RIGHT_JUSTIFY: 'R' }, BlendingMode: { ADD: 'ADD' }, TrackMatteType: { ALPHA: 'ALPHA' },
  alert: m => { alertMsg = m; }, __comps: [],
};
let src = fs.readFileSync(process.argv[2], 'utf8').replace(/^﻿/, '').replace(/^#target.*$/m, '');
if (/\blet\b|\bconst\b|=>|`/.test(src.replace(/\/\/.*$/gm, ''))) problems.push('в коде сборщика синтаксис новее ES3 (let/const/=>/`)');
vm.createContext(ctx); vm.runInContext(src, ctx);
// вычисление выражений на тестовых данных
for (const c of ctx.__comps) for (const L of c.list) {
  const walk = g => { for (const p of (g.list || Object.values(g.children || {}))) { if (p instanceof Group) walk(p); else if (p instanceof Prop && p.expression) {
    const thisComp = { layer: n => { const l = c.list.find(x => x.name === n); if (!l) fail(`выражение «${L.name}»: нет слоя «${n}»`); return l; } };
    const grpObj = p.parentProperty; const thisProperty = { propertyGroup: () => { const f = i => grpObj.list[i - 1].valueAt(0); f.size = grpObj.children['ADBE Vector Rect Size'] ? grpObj.children['ADBE Vector Rect Size'].valueAt(0) : undefined; return f; } };
    for (const tt of [0, .5, 1, 3, 8]) {
      const body = p._expr.replace(/;\s*$/, ''); const lines = body.split('\n'), last = lines.pop();
      const fn = new Function('value', 'time', 'thisComp', 'thisProperty', lines.join('\n') + '\nreturn (' + last.replace(/;$/, '') + ');');
      const v = p.propertyValueType === T.TEXT_DOCUMENT ? 'Проверка' : p.valueAt(tt);
      const r = fn(v, tt, thisComp, thisProperty);
      if (p.propertyValueType === T.TEXT_DOCUMENT) { if (typeof r !== 'string') fail('печать по буквам вернула не строку'); }
      else if (!Array.isArray(r) || r.length !== 2 || r.some(x => !isFinite(x))) fail(`выражение ${p.matchName} у «${L.name}» вернуло ${JSON.stringify(r)}`);
    }
  } } };
  for (const k of Object.values(L.kids)) walk(k);
}
const seq = ctx.__comps.find(c => c.list.some(l => l.kind === 'precomp'));
if (seq) console.log('sequence', seq.name, seq.duration.toFixed(2) + ' s', seq.list.map(l => `${l.name}@${l.startTime.toFixed(2)}`).join(', '));
console.log(JSON.stringify(stats));
console.log('ALERT:\n' + alertMsg);
if (problems.length) { console.log('ПРОБЛЕМЫ:\n' + problems.join('\n')); process.exit(1); }
