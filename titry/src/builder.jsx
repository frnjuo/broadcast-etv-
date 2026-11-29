// ---------- сборщик композиций (ExtendScript, ES3: без let/const, стрелочных функций и map/forEach) ----------
(function (SPEC) {
  var FPS = SPEC.fps, W = SPEC.w, H = SPEC.h, errs = [], missingFonts = [], comps = [];

  function err(where, e) { errs.push(where + ": " + (e && e.toString ? e.toString() : String(e))); }
  function hex(h) { var n = parseInt(h.substr(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function isKeys(v) { return v !== null && v !== undefined && typeof v === "object" && !(v instanceof Array) && (v.k instanceof Array); }
  function def(v, d) { return (v === undefined || v === null) ? d : v; }
  function q(s) { return "\"" + String(s).replace(/\\/g, "\\\\").replace(/"/g, "\\\"") + "\""; }
  function isSpatial(prop) { var t = prop.propertyValueType; return t == PropertyValueType.TwoD_SPATIAL || t == PropertyValueType.ThreeD_SPATIAL; }
  function easeDims(prop) {
    var t = prop.propertyValueType;
    if (isSpatial(prop)) return 1;
    if (t == PropertyValueType.TwoD) return 2;
    if (t == PropertyValueType.ThreeD) return 3;
    if (t == PropertyValueType.COLOR) return 4;
    return 1;
  }
  // значение под размерность свойства (масштаб и позиция в After Effects трёхмерные даже у 2D-слоя)
  function fitVal(prop, v) {
    if (!(v instanceof Array)) return v;
    var t = prop.propertyValueType;
    if (v.length == 2 && t == PropertyValueType.ThreeD) return [v[0], v[1], 100];
    if (v.length == 2 && t == PropertyValueType.ThreeD_SPATIAL) return [v[0], v[1], 0];
    return v;
  }
  // две оси в одно значение: если одна из осей с ключами — ключи на те же моменты
  function zip2(a, b) {
    var out, i;
    if (!isKeys(a) && !isKeys(b)) return [a, b];
    out = { k: [] };
    if (isKeys(a) && !isKeys(b)) { for (i = 0; i < a.k.length; i++) out.k.push([a.k[i][0], [a.k[i][1], b], a.k[i][2]]); return out; }
    if (!isKeys(a) && isKeys(b)) { for (i = 0; i < b.k.length; i++) out.k.push([b.k[i][0], [a, b.k[i][1]], b.k[i][2]]); return out; }
    for (i = 0; i < a.k.length; i++) out.k.push([a.k[i][0], [a.k[i][1], b.k[i][1]], a.k[i][2]]);
    return out;
  }
  function comp1(v, d) { if (v instanceof Array) return (v[d] === undefined) ? 0 : v[d]; return v; }
  function segSpeed(K, a, d, spatial) {
    var va = K[a][1], vb = K[a + 1][1], dt = K[a + 1][0] - K[a][0], dx, dy;
    if (dt <= 0) return 0;
    if (spatial) { dx = comp1(vb, 0) - comp1(va, 0); dy = comp1(vb, 1) - comp1(va, 1); return Math.sqrt(dx * dx + dy * dy) / dt; }
    return (comp1(vb, d) - comp1(va, d)) / dt;
  }
  // сглаживание ключа: кривая скорости из описания (x1, y1, x2, y2) → скорость и влияние на концах участка
  function easeArr(K, i, side, n, spatial) {
    var out = [], d, sp, inf, p, ib;
    for (d = 0; d < n; d++) {
      sp = 0; inf = 33.3;
      if (side == "out" && i < K.length - 1) { p = SPEC.ease[K[i][2]]; if (p) { inf = p[0] * 100; sp = (p[0] > 0 ? p[1] / p[0] : 0) * segSpeed(K, i, d, spatial); } }
      if (side == "in" && i > 0) { p = SPEC.ease[K[i - 1][2]]; if (p) { ib = 1 - p[2]; inf = ib * 100; sp = (ib > 0 ? (1 - p[3]) / ib : 0) * segSpeed(K, i - 1, d, spatial); } }
      if (spatial) sp = Math.abs(sp);
      out.push(new KeyframeEase(sp, Math.max(0.1, Math.min(100, inf))));
    }
    return out;
  }
  function setProp(prop, spec, where) {
    var K, i, n, spatial, eIn, eOut, inT, outT, z;
    if (spec === undefined || spec === null) return;
    try {
      if (!isKeys(spec)) { prop.setValue(fitVal(prop, spec)); return; }
      K = spec.k;
      for (i = 0; i < K.length; i++) prop.setValueAtTime(K[i][0], fitVal(prop, K[i][1]));
      n = easeDims(prop); spatial = isSpatial(prop);
      for (i = 0; i < K.length; i++) {
        eIn = i > 0 ? K[i - 1][2] : null; eOut = i < K.length - 1 ? K[i][2] : null;
        inT = (eIn == "lin") ? KeyframeInterpolationType.LINEAR : KeyframeInterpolationType.BEZIER;
        outT = (eOut == "lin") ? KeyframeInterpolationType.LINEAR : (eOut == "hold" ? KeyframeInterpolationType.HOLD : KeyframeInterpolationType.BEZIER);
        prop.setInterpolationTypeAtKey(i + 1, inT, outT);
        try { prop.setTemporalEaseAtKey(i + 1, easeArr(K, i, "in", n, spatial), easeArr(K, i, "out", n, spatial)); } catch (e1) { err(where + " (сглаживание)", e1); }
        if (spatial) {
          try { prop.setSpatialAutoBezierAtKey(i + 1, false); prop.setSpatialContinuousAtKey(i + 1, false); z = (prop.value.length == 3) ? [0, 0, 0] : [0, 0]; prop.setSpatialTangentsAtKey(i + 1, z, z); } catch (e2) { }
        }
      }
    } catch (e) { err(where, e); }
  }

  // ---------- слои ----------
  function transform(lay, L) {
    var tg = lay.property("ADBE Transform Group"), pos = tg.property("ADBE Position"), sep = false;
    try { pos.dimensionsSeparated = true; sep = true; } catch (e) { sep = false; }
    if (sep) { setProp(tg.property("ADBE Position_0"), def(L.x, 0), L.name + ": X"); setProp(tg.property("ADBE Position_1"), def(L.y, 0), L.name + ": Y"); }
    else setProp(pos, zip2(def(L.x, 0), def(L.y, 0)), L.name + ": позиция");
    if (L.sx !== undefined || L.sy !== undefined) setProp(tg.property("ADBE Scale"), zip2(def(L.sx, 100), def(L.sy, 100)), L.name + ": масштаб");
    if (L.rot !== undefined) setProp(tg.property("ADBE Rotate Z"), L.rot, L.name + ": поворот");
    if (L.op !== undefined) setProp(tg.property("ADBE Opacity"), L.op, L.name + ": непрозрачность");
  }
  function effects(lay, L) {
    var fx;
    if (L.glow) {
      try {
        fx = lay.property("ADBE Effect Parade").addProperty("ADBE Glo2");
        try { fx.property("ADBE Glo2-0002").setValue(35); } catch (e1) { }
        try { fx.property("ADBE Glo2-0003").setValue(L.glow.r); } catch (e2) { }
        try { fx.property("ADBE Glo2-0004").setValue(L.glow.k * 1.4); } catch (e3) { }
      } catch (e) { err(L.name + ": свечение", e); }
    }
    if (L.blur) {
      try { fx = lay.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2"); fx.property("ADBE Gaussian Blur 2-0001").setValue(L.blur); } catch (e4) { err(L.name + ": размытие", e4); }
    }
    if (L.blend == "add") { try { lay.blendingMode = BlendingMode.ADD; } catch (e5) { err(L.name + ": наложение", e5); } }
  }
  function logoShape(s) {
    var G = SPEC.logo, sh = new Shape(), v = [], ii = [], oo = [], j;
    for (j = 0; j < G.v.length; j++) { v.push([G.v[j][0] * s, G.v[j][1] * s]); ii.push([G.i[j][0] * s, G.i[j][1] * s]); oo.push([G.o[j][0] * s, G.o[j][1] * s]); }
    sh.vertices = v; sh.inTangents = ii; sh.outTangents = oo; sh.closed = true; return sh;
  }
  function rectShape(x0, y0, x1, y1) { var sh = new Shape(); sh.vertices = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; sh.closed = true; return sh; }
  function paint(cont, L) {
    var st, fl;
    if (L.stroke) {
      st = cont.addProperty("ADBE Vector Graphic - Stroke");
      st.property("ADBE Vector Stroke Color").setValue(hex(L.stroke));
      st.property("ADBE Vector Stroke Width").setValue(def(L.sw, 1));
      setProp(st.property("ADBE Vector Stroke Opacity"), def(L.strokeOp, 100), L.name + ": обводка");
    }
    if (L.fill) {
      fl = cont.addProperty("ADBE Vector Graphic - Fill");
      fl.property("ADBE Vector Fill Color").setValue(hex(L.fill));
      setProp(fl.property("ADBE Vector Fill Opacity"), def(L.fillOp, 100), L.name + ": заливка");
    }
  }
  function addShape(c, L) {
    var lay = c.layers.addShape(), root, g, cont, p, i, cell, cg, cc, r, f, tr, sz, ax, ay, expr;
    lay.name = L.name;
    root = lay.property("ADBE Root Vectors Group");
    if (L.prim == "cells") {
      for (i = 0; i < L.cells.length; i++) {
        cell = L.cells[i];
        cg = root.addProperty("ADBE Vector Group"); cg.name = String(i + 1);
        cc = cg.property("ADBE Vectors Group");
        r = cc.addProperty("ADBE Vector Shape - Rect");
        r.property("ADBE Vector Rect Size").setValue([L.size, L.size]);
        r.property("ADBE Vector Rect Position").setValue([cell.x, cell.y]);
        f = cc.addProperty("ADBE Vector Graphic - Fill"); f.property("ADBE Vector Fill Color").setValue(hex(L.fill));
        setProp(cg.property("ADBE Vector Transform Group").property("ADBE Vector Group Opacity"), cell.op, L.name + " " + (i + 1));
      }
    } else {
      g = root.addProperty("ADBE Vector Group"); g.name = L.name;
      cont = g.property("ADBE Vectors Group");
      if (L.prim == "rect") {
        p = cont.addProperty("ADBE Vector Shape - Rect");
        sz = p.property("ADBE Vector Rect Size");
        setProp(sz, zip2(def(L.w, 0), def(L.h, 0)), L.name + ": размер");
        p.property("ADBE Vector Rect Roundness").setValue(def(L.r, 0));
        if (L.fit) {
          // ширина под текст: (отступ + ширина текста + поле) × процент из ключей
          sz.expression = "var r = thisComp.layer(" + q(L.fit.layer) + ").sourceRectAtTime(time, false);\n[(" + L.fit.dx + " + r.left + r.width + " + L.fit.pad + ") * value[0] / 100, value[1]];";
        }
        ax = def(L.ax, .5); ay = def(L.ay, .5);
        if (ax != .5 || ay != .5) {
          // начало координат слоя — у нужного края прямоугольника при любом размере
          expr = "var g = thisProperty.propertyGroup(1), s = null;\ntry { s = g.size; } catch (e) { s = null; }\nif (!s || s[0] === undefined) { try { s = g(2); } catch (e2) { s = [0, 0]; } }\n[s[0] * " + (0.5 - ax) + ", s[1] * " + (0.5 - ay) + "];";
          p.property("ADBE Vector Rect Position").expression = expr;
        }
      } else if (L.prim == "ellipse") {
        p = cont.addProperty("ADBE Vector Shape - Ellipse");
        setProp(p.property("ADBE Vector Ellipse Size"), zip2(def(L.w, 0), def(L.h, 0)), L.name + ": размер");
      } else if (L.prim == "logo") {
        p = cont.addProperty("ADBE Vector Shape - Group");
        p.property("ADBE Vector Shape").setValue(logoShape(L.s));
      }
      if (L.trim !== undefined) {
        tr = cont.addProperty("ADBE Vector Filter - Trim");
        setProp(tr.property("ADBE Vector Trim End"), L.trim, L.name + ": обрезка");
        tr.property("ADBE Vector Trim Offset").setValue(def(L.trimOff, 0));
      }
      paint(cont, L);
    }
    return lay;
  }
  function checkFont(ps) {
    var i, list;
    try {
      if (app.fonts && app.fonts.getFontsByPostScriptName) {
        list = app.fonts.getFontsByPostScriptName(ps);
        if (!list || list.length === 0) { for (i = 0; i < missingFonts.length; i++) if (missingFonts[i] == ps) return; missingFonts.push(ps); }
      }
    } catch (e) { }
  }
  function addText(c, L) {
    var lay = c.layers.addText(L.text), sp, td, e;
    lay.name = L.name;
    sp = lay.property("ADBE Text Properties").property("ADBE Text Document");
    td = sp.value;
    try { td.resetCharStyle(); td.resetParagraphStyle(); } catch (e0) { }
    td.text = L.text;
    td.font = SPEC.fonts[L.font]; checkFont(SPEC.fonts[L.font]);
    td.fontSize = L.size;
    td.applyFill = true; td.fillColor = hex(L.color); td.applyStroke = false;
    td.tracking = def(L.track, 0);
    td.justification = (L.just == "c") ? ParagraphJustification.CENTER_JUSTIFY : ((L.just == "r") ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY);
    try { td.fauxBold = false; td.fauxItalic = false; td.allCaps = false; td.smallCaps = false; } catch (e1) { }
    sp.setValue(td);
    if (L.tw || L.twOut) {
      // печать по буквам: число видимых букв растёт от 0 до длины текста (и обратно на уходе); текст правится как обычно
      e = "var v = value, s = (typeof v == \"string\") ? v : ((v && v.text !== undefined) ? String(v.text) : String(v)), n = s.length, m = n;\nfunction lin(t, a, b, A, B) { return t <= a ? A : (t >= b ? B : A + (B - A) * (t - a) / (b - a)); }\n";
      if (L.tw) e += "m = Math.min(m, Math.round(lin(time, " + L.tw[0] + ", " + L.tw[1] + ", 0, n)));\n";
      if (L.twOut) e += "m = Math.min(m, Math.round(lin(time, " + L.twOut[0] + ", " + L.twOut[1] + ", n, 0)));\n";
      e += "s.substr(0, m);";
      try { sp.expression = e; } catch (e2) { err(L.name + ": печать по буквам", e2); }
    }
    return lay;
  }
  function addSolid(c, L) {
    var lay = c.layers.addSolid(hex(L.color), L.name, W, H, 1, c.duration), m;
    if (L.mask) {
      m = lay.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
      m.property("ADBE Mask Shape").setValue(rectShape(L.mask[0], L.mask[1], L.mask[2], L.mask[3]));
      if (L.feather) m.property("ADBE Mask Feather").setValue([L.feather, L.feather]);
    }
    return lay;
  }
  function addPlaceholder(c, L) {
    var lay = c.layers.addSolid(hex(SPEC.colors.navy), L.name, W, H, 1, c.duration);
    lay.guideLayer = true;   // направляющий слой: виден в композиции, в рендер не идёт
    return lay;
  }

  function buildComp(folder, C) {
    var c = app.project.items.addComp(C.name, W, H, 1, C.dur, FPS), i, L, lay, matte, matted;
    c.parentFolder = folder; c.bgColor = hex(SPEC.colors.ink);
    try { c.comment = C.note; } catch (e0) { }
    // слои описаны сверху вниз; новый слой встаёт наверх — поэтому добавляем снизу вверх
    for (i = C.layers.length - 1; i >= 0; i--) {
      L = C.layers[i];
      try {
        if (L.type == "placeholder") lay = addPlaceholder(c, L);
        else if (L.type == "solid") lay = addSolid(c, L);
        else if (L.type == "text") lay = addText(c, L);
        else lay = addShape(c, L);
        if (L.type != "placeholder" && L.type != "solid") transform(lay, L);
        else if (L.op !== undefined) setProp(lay.property("ADBE Transform Group").property("ADBE Opacity"), L.op, L.name + ": непрозрачность");
        effects(lay, L);
        if (L.off) lay.enabled = false;   // слой по желанию: есть в композиции, выключен
      } catch (e) { err(C.name + " / " + L.name, e); }
    }
    // альфа-маски: слой-маска стоит прямо над слоем, который он открывает
    for (i = 0; i < C.layers.length - 1; i++) {
      if (!C.layers[i].matte) continue;
      try {
        matte = c.layer(i + 1); matted = c.layer(i + 2);
        if (matted.setTrackMatte) matted.setTrackMatte(matte, TrackMatteType.ALPHA);
        else matted.trackMatteType = TrackMatteType.ALPHA;
        matte.enabled = false;
      } catch (e2) {
        try { matted.trackMatteType = TrackMatteType.ALPHA; matte.enabled = false; } catch (e3) { err(C.name + " / " + C.layers[i].name + ": маска", e3); }
      }
    }
    try { for (i = 0; i < C.markers.length; i++) c.markerProperty.setValueAtTime(C.markers[i][0], new MarkerValue(C.markers[i][1])); } catch (e4) { }   // маркеры композиции есть в AE 2020+
    return c;
  }

  app.beginUndoGroup(SPEC.str.undo);
  try {
    if (!app.project) app.newProject();
    var folder = app.project.items.addFolder(SPEC.str.folder), k, msg;
    for (k = 0; k < SPEC.comps.length; k++) {
      try { comps.push(buildComp(folder, SPEC.comps[k])); } catch (e) { err(SPEC.comps[k].name, e); }
    }
    // все титры подряд: композиции титров слоями, каждая начинается после конца предыдущей
    if (SPEC.sequence) {
      try {
        var Q = SPEC.sequence, total = 0, j, m, it, starts = [];
        for (j = 0; j < Q.ids.length; j++) for (m = 0; m < SPEC.comps.length; m++) if (SPEC.comps[m].id == Q.ids[j] && comps[m]) { starts.push([comps[m], total]); total += comps[m].duration + Q.gap; }
        var seq = app.project.items.addComp(Q.name, W, H, 1, Math.max(1, total - Q.gap), FPS);
        seq.parentFolder = folder; seq.bgColor = hex(SPEC.colors.ink);
        for (j = starts.length - 1; j >= 0; j--) { it = seq.layers.add(starts[j][0]); it.startTime = starts[j][1]; }
        try { for (j = 0; j < starts.length; j++) seq.markerProperty.setValueAtTime(starts[j][1], new MarkerValue(starts[j][0].name)); } catch (e6) { }
        comps.push(seq);
      } catch (e7) { err(SPEC.sequence.name, e7); }
    }
    try { if (comps.length) comps[comps.length - 1].openInViewer(); } catch (e5) { }
    msg = SPEC.str.done.replace("%n", String(comps.length));
    if (missingFonts.length) msg += "\n\n" + SPEC.str.fontMiss + "\n" + missingFonts.join("\n");
    if (errs.length) msg += "\n\n" + SPEC.str.errs + "\n" + errs.slice(0, 12).join("\n") + (errs.length > 12 ? "\n…" : "");
    alert(msg);
  } finally {
    app.endUndoGroup();
  }
})(SPEC);
