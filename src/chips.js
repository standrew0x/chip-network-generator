/* Component library.

   The shapes are taken from the reference board: pin-grid packages, BGA-style
   pad blocks, two-sided SOICs, the three-circle cluster in a dotted box, pad
   grids, big round parts, plain tiles, caps, connector strips, dot grids and
   vias. One repeated chip type is what made the first version look like
   wallpaper; the variety is the point. */
window.CN = window.CN || {};

/* Kind and footprint are decided when the node is created, because routing
   needs the footprint during growth - the geometry itself is built later. */
CN.pickKind = function (size, depth, rnd, P) {
  var variety = P.chipVariety == null ? 1 : P.chipVariety;
  var r = rnd();
  if (depth === 0) return r < 0.55 ? 'qfp' : 'bga';
  if (size < 26) return 'via';
  if (r > variety) return size < 58 ? 'cap' : 'qfp';   /* variety 0 = all one type */

  if (size < 58) {
    if (r < 0.32) return 'cap';
    if (r < 0.55) return 'tile';
    if (r < 0.78) return 'padBlock';
    return 'dotGrid';
  }
  if (size < 125) {
    if (r < 0.20) return 'soic';
    if (r < 0.38) return 'padBlock';
    if (r < 0.54) return 'triCircle';
    if (r < 0.68) return 'bigRound';
    if (r < 0.82) return 'connector';
    return 'qfp';
  }
  if (r < 0.42) return 'qfp';
  if (r < 0.70) return 'bga';
  if (r < 0.86) return 'soic';
  return 'triCircle';
};

CN.kindBox = function (kind, size) {
  switch (kind) {
    case 'soic':      return [size * 0.50, size * 0.31];
    case 'connector': return [size * 0.50, size * 0.23];
    case 'cap':       return [size * 0.50, size * 0.27];
    case 'padBlock':  return [size * 0.50, size * 0.35];
    case 'tile':      return [size * 0.44, size * 0.44];
    default:          return [size * 0.50, size * 0.50];
  }
};

CN.buildChip = function (node, rnd, P) {
  var x = node.x, y = node.y, hw = node.hw, hh = node.hh, s = node.size, pr = [];

  function R(px, py, w, h, role, b, cr, flick) {
    pr.push({ k: 'r', x: px, y: py, w: w, h: h, role: role, b: b, cr: cr || 0, flick: flick || 0 });
  }
  function O(px, py, w, h, role, b, lw, cr, dash) {
    pr.push({ k: 'o', x: px, y: py, w: w, h: h, role: role, b: b, lw: lw, cr: cr || 0, dash: dash || 0 });
  }
  function C(px, py, r, role, b, flick) { pr.push({ k: 'c', x: px, y: py, r: r, role: role, b: b, flick: flick || 0 }); }
  function G(px, py, r, role, b, lw) { pr.push({ k: 'g', x: px, y: py, r: r, role: role, b: b, lw: lw }); }

  /* dotted silkscreen box, the thing that frames a lot of parts on the board */
  function silk(m) {
    O(x - hw * m, y - hh * m, hw * 2 * m, hh * 2 * m, 'edge', 0.32,
      Math.max(0.5, s * 0.011), 2, Math.max(1.1, s * 0.017));
  }
  /* pins along the four sides */
  function pins(sides, count, len, w) {
    for (var si = 0; si < sides.length; si++) {
      var side = sides[si];
      var horiz = side === 0 || side === 2;
      var span = (horiz ? hw : hh) * 1.7, pitch = span / Math.max(1, count - 1);
      for (var q = 0; q < count; q++) {
        var o = -span / 2 + pitch * q, b = 0.76 + rnd() * 0.24;
        if (side === 0) R(x + o - w / 2, y - hh - len, w, len, 'pad', b);
        else if (side === 1) R(x + hw, y + o - w / 2, len, w, 'pad', b);
        else if (side === 2) R(x + o - w / 2, y + hh, w, len, 'pad', b);
        else R(x - hw - len, y + o - w / 2, len, w, 'pad', b);
      }
    }
  }

  var K = node.kind, pinLen = Math.max(3, s * 0.08), pinW = Math.max(1.6, s * 0.028);

  if (K === 'via') {
    G(x, y, hw * 0.80, 'accent', 0.95, Math.max(0.7, s * 0.13));
    C(x, y, hw * 0.30, 'pad', 0.9);

  } else if (K === 'cap') {
    R(x - hw, y - hh, hw * 0.82, hh * 2, 'pad', 0.92, 1.5, rnd() < 0.3 ? 1 : 0);
    R(x + hw * 0.18, y - hh, hw * 0.82, hh * 2, 'pad', 0.92, 1.5);

  } else if (K === 'tile') {
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.85, Math.max(0.8, s * 0.02), s * 0.10);
    R(x - hw + 2, y - hh + 2, hw * 2 - 4, hh * 2 - 4, 'pad', 0.55, s * 0.09);
    /* the diagonal highlight these tiles carry on the reference board */
    R(x - hw * 0.55, y - hh * 0.55, hw * 1.1, hh * 0.30, 'accent', 0.85, s * 0.04);

  } else if (K === 'dotGrid') {
    var dc = 4 + ((rnd() * 4) | 0), dr2 = 4 + ((rnd() * 4) | 0);
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.38, Math.max(0.5, s * 0.014), 1);
    for (var i = 0; i < dc; i++) {
      for (var j = 0; j < dr2; j++) {
        C(x - hw + (hw * 2) * (i + 0.5) / dc, y - hh + (hh * 2) * (j + 0.5) / dr2,
          Math.min(hw / dc, hh / dr2) * 0.40, 'pad', 0.55 + rnd() * 0.45, rnd() < 0.2 ? 1 : 0);
      }
    }

  } else if (K === 'padBlock') {
    var cols = 2 + ((rnd() * 4) | 0), rows = 2;
    silk(1.18);
    var cw = (hw * 2) / cols, ch = (hh * 2) / rows;
    for (var a = 0; a < cols; a++) {
      for (var b2 = 0; b2 < rows; b2++) {
        R(x - hw + cw * a + cw * 0.14, y - hh + ch * b2 + ch * 0.14,
          cw * 0.72, ch * 0.72, 'pad', 0.6 + rnd() * 0.4, cw * 0.14, rnd() < 0.25 ? 1 : 0);
      }
    }

  } else if (K === 'connector') {
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.62, Math.max(0.6, s * 0.015), 2);
    var cn = 3 + ((rnd() * 6) | 0), cwi = (hw * 2) / cn;
    for (var ci = 0; ci < cn; ci++) {
      R(x - hw + cwi * ci + cwi * 0.22, y - hh * 0.55, cwi * 0.56, hh * 1.1, 'pad', 0.85);
    }

  } else if (K === 'bigRound') {
    silk(1.22);
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.52, Math.max(0.6, s * 0.014), 2);
    C(x, y, hw * 0.72, 'body', 1);
    G(x, y, hw * 0.72, 'edge', 0.95, Math.max(0.8, s * 0.022));
    R(x + hw * 0.30, y - hh * 0.22, hw * 0.62, hh * 0.44, 'accent', 0.92, 2);

  } else if (K === 'triCircle') {
    /* three circles in a triangle plus a rounded square - the most
       recognisable part on the reference board */
    silk(1.20);
    var rr = hw * 0.34;
    C(x - hw * 0.34, y - hh * 0.30, rr, 'pad', 0.88, rnd() < 0.3 ? 1 : 0);
    C(x - hw * 0.34, y + hh * 0.34, rr, 'pad', 0.88);
    C(x + hw * 0.06, y + hh * 0.02, rr * 0.92, 'pad', 0.72);
    R(x + hw * 0.26, y - hh * 0.36, hw * 0.62, hh * 0.68, 'pad', 0.80, hw * 0.10);

  } else if (K === 'soic') {
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.90, Math.max(1, s * 0.016), 2);
    R(x - hw + 2, y - hh + 2, hw * 2 - 4, hh * 2 - 4, 'body', 1, 2);
    C(x - hw + hh * 0.30, y - hh * 0.52, hh * 0.13, 'accent', 0.92);
    R(x - hw * 0.34, y - hh * 0.40, hw * 0.78, hh * 0.80, 'pad', 0.62, 2);
    pins([0, 2], Math.max(3, Math.round(hw / 11)), pinLen, pinW);

  } else if (K === 'bga') {
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.92, Math.max(1.1, s * 0.015), s * 0.04);
    R(x - hw * 0.92, y - hh * 0.92, hw * 1.84, hh * 1.84, 'body', 1, s * 0.03);
    var bg = rnd() < 0.5 ? 2 : 3, bspan = hw * 1.30, bcell = bspan / bg, bpw = bcell * 0.76;
    for (var p1 = 0; p1 < bg; p1++) {
      for (var p2 = 0; p2 < bg; p2++) {
        R(x - bspan / 2 + bcell * p1 + (bcell - bpw) / 2,
          y - bspan / 2 + bcell * p2 + (bcell - bpw) / 2,
          bpw, bpw, 'pad', 0.70 + rnd() * 0.30, bpw * 0.22, rnd() < 0.2 ? 1 : 0);
      }
    }
    pins([0, 2], Math.max(6, Math.round(hw / 7)), pinLen * 0.8, pinW * 0.8);

  } else {  /* qfp */
    silk(1.20);
    O(x - hw, y - hh, hw * 2, hh * 2, 'edge', 0.92, Math.max(1.1, s * 0.015), s * 0.04);
    R(x - hw * 0.93, y - hh * 0.93, hw * 1.86, hh * 1.86, 'body', 1, s * 0.03);
    var g = s > 150 ? 3 : 2, ispan = hw * 1.05, cell = ispan / g, pw = cell * 0.74;
    for (var u = 0; u < g; u++) {
      for (var v = 0; v < g; v++) {
        R(x - ispan / 2 + cell * u + (cell - pw) / 2, y - ispan / 2 + cell * v + (cell - pw) / 2,
          pw, pw, 'pad', 0.72 + rnd() * 0.28, pw * 0.14, rnd() < 0.22 ? 1 : 0);
      }
    }
    C(x - hw + s * 0.10, y - hh + s * 0.10, s * 0.022, 'accent', 0.95);
    pins([0, 1, 2, 3], node.pinCount || Math.max(3, Math.round(s / 22)), pinLen, pinW);
  }

  node.prims = pr;
  var pad = (K === 'qfp' || K === 'soic' || K === 'bga') ? pinLen : 0;
  node.box = { x0: x - hw - pad, y0: y - hh - pad, x1: x + hw + pad, y1: y + hh + pad };
};
