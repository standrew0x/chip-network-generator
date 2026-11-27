/* Draw the network at one moment. Pure: same (net, P, t) always gives the
   same pixels, which is what lets frames be captured out of order. */
window.CN = window.CN || {};

(function () {
  function roundRect(ctx, x, y, w, h, r) {
    if (r <= 0.6 || w < 2 || h < 2) { ctx.rect(x, y, w, h); return; }
    r = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  CN.colors = function (P) {
    return {
      bg: CN.hexToRgb(P.cBg), trace: CN.hexToRgb(P.cTrace), body: CN.hexToRgb(P.cBody),
      edge: CN.hexToRgb(P.cEdge), pad: CN.hexToRgb(P.cPad),
      accent: CN.hexToRgb(P.cAccent), glow: CN.hexToRgb(P.cGlow)
    };
  };

  CN.fit = function (net, P, W, H) {
    var b = net.bounds;
    var s = Math.min(W * 0.92 / Math.max(1, b.w), H * 0.92 / Math.max(1, b.h)) * P.zoom;
    return { scale: s, ox: W / 2 - b.cx * s, oy: H / 2 - b.cy * s };
  };

  /* Trim-path equivalent: stroke the first `prog` of a polyline. */
  function strokePartial(ctx, pts, segs, len, ox, oy, scale, prog, from) {
    from = from || 0;
    if (from >= prog) return;
    ctx.beginPath();
    if (from > 0) {
      var lo = len * from, hi = len * prog, started = false;
      for (var k = 2; k < pts.length; k += 2) {
        var at0 = segs[(k >> 1) - 1], at1 = segs[k >> 1];
        if (at1 <= lo || at1 === at0) continue;
        if (at0 >= hi) break;
        var a = (Math.max(lo, at0) - at0) / (at1 - at0);
        var b = (Math.min(hi, at1) - at0) / (at1 - at0);
        if (!started) {
          ctx.moveTo((pts[k - 2] + (pts[k] - pts[k - 2]) * a) * scale + ox,
                     (pts[k - 1] + (pts[k + 1] - pts[k - 1]) * a) * scale + oy);
          started = true;
        }
        ctx.lineTo((pts[k - 2] + (pts[k] - pts[k - 2]) * b) * scale + ox,
                   (pts[k - 1] + (pts[k + 1] - pts[k - 1]) * b) * scale + oy);
      }
      ctx.stroke(); return;
    }
    ctx.moveTo(pts[0] * scale + ox, pts[1] * scale + oy);
    if (prog >= 1) {
      for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i] * scale + ox, pts[i + 1] * scale + oy);
    } else {
      var target = len * prog;
      for (var j = 2; j < pts.length; j += 2) {
        var si = j >> 1, at = segs[si];
        if (at <= target) { ctx.lineTo(pts[j] * scale + ox, pts[j + 1] * scale + oy); continue; }
        var prev = segs[si - 1], span = at - prev, f = span > 0 ? (target - prev) / span : 0;
        ctx.lineTo((pts[j - 2] + (pts[j] - pts[j - 2]) * f) * scale + ox,
                   (pts[j - 1] + (pts[j + 1] - pts[j - 1]) * f) * scale + oy);
        break;
      }
    }
    ctx.stroke();
  }

  function primPath(ctx, p, ox, oy, scale) {
    ctx.beginPath();
    if (p.k === 'r' || p.k === 'o') {
      roundRect(ctx, p.x * scale + ox, p.y * scale + oy, p.w * scale, p.h * scale, p.cr * scale);
    } else {
      ctx.arc(p.x * scale + ox, p.y * scale + oy, Math.max(0.35, p.r * scale), 0, 6.2831853);
    }
  }

  function drawPrims(ctx, node, COL, P, t, ox, oy, scale, alpha, only) {
    var minLW = 0.6, pr = node.prims;
    for (var i = 0; i < pr.length; i++) {
      var p = pr[i];
      if (only === 'edge' && p.role !== 'edge') continue;
      if (only === 'rest' && p.role === 'edge') continue;
      var b = p.b;
      if (p.flick && P.flicker > 0) {
        b *= CN.hash3(node.id, i, Math.floor(t * 9)) < P.flicker ? 1.5 : 0.92;
      }
      var col = CN.shade(COL[p.role] || COL.pad, Math.min(1, b), alpha);
      if (p.k === 'r' || p.k === 'c') {
        ctx.fillStyle = col;
        primPath(ctx, p, ox, oy, scale);
        ctx.fill();
      } else {
        ctx.strokeStyle = col;
        var lw = p.lw * scale;
        ctx.lineWidth = lw < minLW ? minLW : lw;
        if (p.dash) ctx.setLineDash([p.dash * scale, p.dash * scale]);
        primPath(ctx, p, ox, oy, scale);
        ctx.stroke();
        if (p.dash) ctx.setLineDash([]);
      }
    }
  }

  /* Block-noise dissolve, done with a clip so it works on a transparent
     background too (painting the background colour over it would not). */
  function dissolveClip(ctx, node, ox, oy, scale, prog) {
    var bx = node.box, w = bx.x1 - bx.x0, h = bx.y1 - bx.y0;
    var cs = Math.max(w, h) / 7;
    var nx = Math.max(1, Math.ceil(w / cs)), ny = Math.max(1, Math.ceil(h / cs));
    var path = new Path2D(), any = false;
    for (var i = 0; i < nx; i++) {
      for (var j = 0; j < ny; j++) {
        if (CN.hash3(node.id, i, j) >= prog) continue;
        any = true;
        path.rect(Math.floor((bx.x0 + i * cs) * scale + ox), Math.floor((bx.y0 + j * cs) * scale + oy),
                  Math.ceil(cs * scale) + 1, Math.ceil(cs * scale) + 1);
      }
    }
    return any ? path : null;
  }

  CN.render = function (ctx, net, P, t, W, H) {
    var COL = CN.colors(P);
    var ease = CN.EASES[P.ease] || CN.EASES['power2.out'];
    var f = CN.fit(net, P, W, H), scale = f.scale, ox = f.ox, oy = f.oy;
    var maxDepth = Math.max(1, P.depth);

    /* Always draw on transparent. The background is composited in at the very
       end, AFTER the dither - otherwise a dark-but-nonzero background colour
       is itself signal, and the bloom lifts it far enough to light up a
       regular grid of dither cells across the whole empty frame. */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    /* --- traces --- */
    for (var i = 0; i < net.edges.length; i++) {
      var e = net.edges[i];
      if (e.t0 == null || t < e.t0) continue;
      var pr = (t - e.t0) / e.dur;
      if (pr > 1) pr = 1; else pr = ease(pr);
      var erased = t >= e.tOut ? ease(Math.min(1, (t - e.tOut) / e.outDur)) : 0;
      if (erased >= 1) continue;
      var tint = P.depthTint > 0 ? P.depthTint * Math.min(1, e.depth / maxDepth) : 0;
      var col = tint > 0 ? CN.mixRgb(COL.trace, COL.accent, tint) : COL.trace;
      ctx.strokeStyle = CN.shade(col, 1);
      var lw = P.lineWidth * e.w * scale;
      ctx.lineWidth = lw < 0.6 ? 0.6 : lw;
      strokePartial(ctx, e.pts, e.segs, e.len, ox, oy, scale, pr, erased);

      /* a dead-end stub lands on a pad rather than just stopping */
      if (e.stub && e.tip && pr >= 1) {
        ctx.strokeStyle = CN.shade(COL.accent, 1);
        ctx.lineWidth = Math.max(0.6, P.lineWidth * 0.7 * scale);
        ctx.beginPath();
        ctx.arc(e.tip.x * scale + ox, e.tip.y * scale + oy,
                Math.max(0.6, e.tip.r * scale), 0, 6.2831853);
        ctx.stroke();
      }
    }

    /* --- chips --- */
    for (var k = 0; k < net.nodes.length; k++) {
      var n = net.nodes[k];
      if (n.tIn == null || t < n.tIn) continue;
      var p2 = n.dur > 0 ? (t - n.tIn) / n.dur : 1;
      if (p2 > 1) p2 = 1;
      if (t >= n.tOut) {
        var leaving = Math.min(1, (t - n.tOut) / n.outDur);
        if (leaving >= 1) continue;
        p2 = 1 - leaving;
      }

      if (p2 >= 1) { drawPrims(ctx, n, COL, P, t, ox, oy, scale, 1); continue; }

      if (P.chipMode === 'fade') {
        drawPrims(ctx, n, COL, P, t, ox, oy, scale, p2);
      } else if (P.chipMode === 'pop') {
        var s2 = 0.45 + 0.55 * CN.EASES['power3.out'](p2);
        var cx = n.x * scale + ox, cy = n.y * scale + oy;
        ctx.save();
        ctx.translate(cx, cy); ctx.scale(s2, s2); ctx.translate(-cx, -cy);
        drawPrims(ctx, n, COL, P, t, ox, oy, scale, p2);
        ctx.restore();
      } else if (P.chipMode === 'draw') {
        if (p2 < 0.5) drawPrims(ctx, n, COL, P, t, ox, oy, scale, p2 * 2, 'edge');
        else {
          drawPrims(ctx, n, COL, P, t, ox, oy, scale, 1, 'edge');
          drawPrims(ctx, n, COL, P, t, ox, oy, scale, (p2 - 0.5) * 2, 'rest');
        }
      } else {
        var clip = dissolveClip(ctx, n, ox, oy, scale, p2);
        if (clip) {
          ctx.save(); ctx.clip(clip);
          drawPrims(ctx, n, COL, P, t, ox, oy, scale, 1);
          ctx.restore();
        }
      }
    }
  };
})();
