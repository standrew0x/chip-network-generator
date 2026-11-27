/* Each path owns its Trim Paths operator and clock. Layers are still grouped
   by generation, but timing is not collapsed to a single generation-wide fade.
   Vector export intentionally excludes raster bloom/dither and uses chip fades. */
window.CN = window.CN || {};
CN.toAEScript = function (net, P, W, H) {
  var f = CN.fit(net, P, W, H), s = f.scale, COL = CN.colors(P);
  var num = function (v) { return Math.round(v * 100000) / 100000; };
  var X = function (v) { return num(v * s + f.ox - W / 2); };
  var Y = function (v) { return num(v * s + f.oy - H / 2); };
  var rgb = function (c, b) { return c.map(function (v) { return num(v / 255 * (b == null ? 1 : b)); }); };
  var groups = [];
  for (var d = 0; d <= P.depth; d++) {
    var traces = [], chips = [];
    net.edges.forEach(function (e) {
      if (e.depth !== d) return;
      var tint = P.depthTint * Math.min(1, d / Math.max(1, P.depth));
      var verts = []; for (var k = 0; k < e.pts.length; k += 2) verts.push([X(e.pts[k]), Y(e.pts[k + 1])]);
      traces.push({ v: verts, color: rgb(CN.mixRgb(COL.trace, COL.accent, tint)), w: num(Math.max(0.6, P.lineWidth * e.w * s)), t0: num(e.t0), dur: num(e.dur), tOut: P.animateOut ? num(e.tOut) : null, outDur: num(e.outDur) });
      if (e.tip) chips.push({ name: 'Trace tip', t0: num(e.t0 + e.dur), dur: 0, tOut: P.animateOut ? num(e.tOut + e.outDur) : null, outDur: 0,
        p: [{ k: 'g', x: X(e.tip.x), y: Y(e.tip.y), r: num(e.tip.r * s), lw: num(Math.max(0.6, P.lineWidth * 0.7 * s)), color: rgb(COL.accent) }] });
    });
    net.nodes.forEach(function (n) {
      if (n.depth !== d) return;
      chips.push({ name: 'Chip ' + n.id + (n.root ? ' · main' : ''), t0: num(n.tIn), dur: num(n.dur), tOut: P.animateOut ? num(n.tOut) : null, outDur: num(n.outDur),
        p: n.prims.map(function (p) { return { k: p.k, x: X(p.x), y: Y(p.y), w: num((p.w || 0) * s), h: num((p.h || 0) * s),
          r: num((p.r || 0) * s), cr: num((p.cr || 0) * s), lw: num(Math.max(0.6, (p.lw || 0) * s)), dash: num((p.dash || 0) * s), color: rgb(COL[p.role] || COL.pad, Math.min(1, p.b)) }; }) });
    });
    if (traces.length || chips.length) groups.push({ depth: d, traces: traces, chips: chips });
  }
  var data = { W: W, H: H, fps: P.fps, duration: Math.ceil(net.duration * P.fps) / P.fps, seed: P.seed,
    bg: rgb(COL.bg), transparent: P.transparent, ease: P.ease, groups: groups };
  return '// Chip Network Generator. File > Scripts > Run Script File…\n' +
    '// Editable vectors and exact trace timing. Chips fade; raster effects stay in the video.\n' +
    '(function(){\nvar D=' + JSON.stringify(data) + ';\n' + aeBuilder.toString() + '\naeBuilder(D);\n})();\n';

  function aeBuilder(D) {
    app.beginUndoGroup('Build chip network');
    try {
      if (!app.project) app.newProject();
      var comp = app.project.items.addComp('Chip Network ' + D.seed, D.W, D.H, 1, D.duration, D.fps);
      comp.comment = 'Chip Network Generator v0.4.0; CNG primitive order v2';
      comp.bgColor = D.bg;
      if (!D.transparent) comp.layers.addSolid(D.bg, 'Background', D.W, D.H, 1, D.duration);
      function layer(name) {
        var l = comp.layers.addShape(); l.name = name;
        l.property('ADBE Transform Group').property('ADBE Position').setValue([D.W / 2, D.H / 2]);
        return l.property('ADBE Root Vectors Group');
      }
      function group(parent, name) { var g = parent.addProperty('ADBE Vector Group'); g.name = name; return g; }
      function style(c, p, fill) {
        var st = c.addProperty(fill ? 'ADBE Vector Graphic - Fill' : 'ADBE Vector Graphic - Stroke');
        st.property(fill ? 'ADBE Vector Fill Color' : 'ADBE Vector Stroke Color').setValue(p.color);
        if (!fill) {
          st.property('ADBE Vector Stroke Width').setValue(p.lw || p.w);
          st.property('ADBE Vector Stroke Line Cap').setValue(2);
          st.property('ADBE Vector Stroke Line Join').setValue(2);
          if (p.dash) {
            var dash = st.property('ADBE Vector Stroke Dashes');
            dash.addProperty('ADBE Vector Stroke Dash 1').setValue(p.dash);
            dash.addProperty('ADBE Vector Stroke Gap 1').setValue(p.dash);
          }
        }
      }
      function primitive(parent, p) {
        var g = group(parent, 'Shape'), c = g.property('ADBE Vectors Group'), sh;
        if (p.k === 'r' || p.k === 'o') {
          sh = c.addProperty('ADBE Vector Shape - Rect');
          sh.property('ADBE Vector Rect Position').setValue([p.x + p.w / 2, p.y + p.h / 2]);
          sh.property('ADBE Vector Rect Size').setValue([p.w, p.h]);
          sh.property('ADBE Vector Rect Roundness').setValue(p.cr);
        } else {
          sh = c.addProperty('ADBE Vector Shape - Ellipse');
          sh.property('ADBE Vector Ellipse Position').setValue([p.x, p.y]);
          sh.property('ADBE Vector Ellipse Size').setValue([p.r * 2, p.r * 2]);
        }
        style(c, p, p.k === 'r' || p.k === 'c');
      }
      function easeExpression() {
        var curve = 'p';
        if (D.ease === 'power2.out') curve = '1-Math.pow(1-p,2)';
        if (D.ease === 'power3.out') curve = '1-Math.pow(1-p,3)';
        if (D.ease === 'power4.out') curve = '1-Math.pow(1-p,4)';
        if (D.ease === 'expo.out') curve = '(p>=1?1:1-Math.pow(2,-10*p))';
        if (D.ease === 'power2.inOut') curve = '(p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2)';
        return 'var p=clamp((time-key(1).time)/(key(2).time-key(1).time),0,1);100*(' + curve + ');';
      }
      for (var d = 0; d < D.groups.length; d++) {
        var gen = D.groups[d], root, i, p, g, c;
        if (gen.traces.length) {
          root = layer('Traces · generation ' + gen.depth);
          for (i = 0; i < gen.traces.length; i++) {
            p = gen.traces[i]; g = group(root, 'Trace ' + i + ' · ' + p.t0.toFixed(2) + 's'); c = g.property('ADBE Vectors Group');
            var sp = c.addProperty('ADBE Vector Shape - Group'), shape = new Shape(), tangents = [];
            for (var k = 0; k < p.v.length; k++) tangents.push([0, 0]);
            shape.vertices = p.v; shape.inTangents = tangents; shape.outTangents = tangents; shape.closed = false;
            sp.property('ADBE Vector Shape').setValue(shape); style(c, p, false);
            var operator = c.addProperty('ADBE Vector Filter - Trim');
            var trim = operator.property('ADBE Vector Trim End');
            trim.setValueAtTime(p.t0, 0); trim.setValueAtTime(p.t0 + p.dur, 100); trim.expression = easeExpression();
            if (p.tOut != null) {
              var start = operator.property('ADBE Vector Trim Start');
              start.setValueAtTime(p.tOut, 0); start.setValueAtTime(p.tOut + p.outDur, 100); start.expression = easeExpression();
            }
          }
        }
        if (gen.chips.length) {
          root = layer('Chips · generation ' + gen.depth);
          for (i = 0; i < gen.chips.length; i++) {
            p = gen.chips[i]; g = group(root, p.name); c = g.property('ADBE Vectors Group');
            /* Canvas paints later primitives on top. AE appends new vector
               groups UNDER earlier groups, so reverse creation order or the
               solid package body hides all of its internal pads and markings. */
            for (var j = p.p.length - 1; j >= 0; j--) primitive(c, p.p[j]);
            var opacity = g.property('ADBE Vector Transform Group').property('ADBE Vector Group Opacity');
            if (p.dur > 0) {
              opacity.setValueAtTime(p.t0, 0); opacity.setValueAtTime(p.t0 + p.dur, 100);
              if (p.tOut != null) { opacity.setValueAtTime(p.tOut, 100); opacity.setValueAtTime(p.tOut + p.outDur, 0); }
            } else opacity.expression = 'time < ' + p.t0 + (p.tOut != null ? ' || time >= ' + p.tOut : '') + ' ? 0 : 100;';
          }
        }
      }
      comp.openInViewer();
    } catch (e) { alert('Chip Network: ' + e.toString() + '\nLine: ' + e.line); }
    finally { app.endUndoGroup(); }
  }
};
