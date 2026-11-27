/* The network. A chip network is a TREE grown outward in generations:
   root chip(s) -> traces -> chips -> traces -> chips, with lateral cross links
   and dead-end stubs added at the end.

   A connection is a BUNDLE of parallel traces, not a single line - that is
   what gives the board its density and what makes a main chip look like it is
   driving everything rather than merely touching it. Traces leave from real
   pin positions, so the fan-out lines up with the package. */
window.CN = window.CN || {};

(function () {
  var TAU = Math.PI * 2, DEG = Math.PI / 180;

  /* Screen coords: y runs down. 0=E 1=S 2=W 3=N. */
  var SIDE_N = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  var SIDE_T = [[0, 1], [-1, 0], [0, -1], [1, 0]];

  function sideOf(ang) {
    var a = ((ang % TAU) + TAU) % TAU;
    if (a < Math.PI * 0.25 || a >= Math.PI * 1.75) return 0;
    if (a < Math.PI * 0.75) return 1;
    if (a < Math.PI * 1.25) return 2;
    return 3;
  }
  /* How far the package reaches along the side's normal, and along the side */
  function extN(n, side) { return (side === 0 || side === 2) ? n.hw : n.hh; }
  function extT(n, side) { return (side === 0 || side === 2) ? n.hh : n.hw; }

  function dogleg(A, B, diagFirst) {
    var dx = B[0] - A[0], dy = B[1] - A[1];
    var adx = Math.abs(dx), ady = Math.abs(dy);
    var sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
    if (adx < 1 && ady < 1) return [];
    if (adx > ady) {
      if (diagFirst) return [A[0] + sx * ady, A[1] + sy * ady];
      return [A[0] + sx * (adx - ady), A[1]];
    }
    if (diagFirst) return [A[0] + sx * adx, A[1] + sy * adx];
    return [A[0], A[1] + sy * (ady - adx)];
  }

  function polyMeta(pts) {
    var segs = [0], len = 0;
    for (var i = 2; i < pts.length; i += 2) {
      len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
      segs.push(len);
    }
    return { segs: segs, len: len };
  }

  CN.buildNetwork = function (P) {
    var rnd = CN.mulberry32(P.seed);
    var nodes = [], edges = [], boxes = [], limited = false;
    var MAX_NODES = 600;
    var snap = P.grid > 1 ? function (v) { return Math.round(v / P.grid) * P.grid; }
                          : function (v) { return v; };

    function freeAt(x, y, r) {
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        if (Math.abs(x - b[0]) < r + b[2] && Math.abs(y - b[1]) < r + b[2]) return false;
      }
      return true;
    }
    function claim(x, y, r) { boxes.push([x, y, r]); }

    function addNode(o) {
      o.id = nodes.length;
      o.children = [];
      o.kind = CN.pickKind(o.size, o.depth, rnd, P);
      var bx = CN.kindBox(o.kind, o.size);
      o.hw = bx[0]; o.hh = bx[1];
      /* pin count up front: the router snaps traces to pins, so the geometry
         and the fan-out have to agree on it */
      if (o.kind === 'qfp') o.pinCount = o.depth === 0 ? P.rootPins : Math.max(4, Math.round(o.size / 20));
      else if (o.kind === 'soic') o.pinCount = Math.max(3, Math.round(o.hw / 11));
      else if (o.kind === 'bga') o.pinCount = o.depth === 0 ? P.rootPins : Math.max(6, Math.round(o.hw / 7));
      else o.pinCount = 0;
      nodes.push(o);
      return o;
    }

    function snapToPin(n, side, off) {
      if (!n.pinCount || n.pinCount < 2) return off;
      var span = extT(n, side) * 1.7, pitch = span / (n.pinCount - 1);
      var idx = Math.round((off + span / 2) / pitch);
      if (idx < 0) idx = 0;
      if (idx > n.pinCount - 1) idx = n.pinCount - 1;
      return -span / 2 + pitch * idx;
    }

    function bundleAt(depth) {
      return Math.max(1, Math.round(P.bundle * Math.pow(P.bundleFalloff, depth)));
    }

    /* ---- roots ------------------------------------------------------- */
    var frontier = [];
    for (var i = 0; i < P.roots; i++) {
      var a0 = P.roots === 1 ? 0 : (i / P.roots) * TAU + rnd() * 0.6;
      var spacing = Math.max(P.rootSpread, P.chipSize * 1.65);
      var r0 = P.roots === 1 ? 0 : spacing / (2 * Math.sin(Math.PI / P.roots));
      var n0 = addNode({
        x: snap(Math.cos(a0) * r0), y: snap(Math.sin(a0) * r0),
        depth: 0, size: P.chipSize, dir: a0, parent: null, root: true
      });
      claim(n0.x, n0.y, Math.max(n0.hw, n0.hh) * 1.6);
      frontier.push(n0);
    }

    /* ---- one connection, as a bundle of parallel traces -------------- */
    function makeBundle(p, c, lane, laneCount, cross) {
      var ang = Math.atan2(c.y - p.y, c.x - p.x);
      var sA = sideOf(ang), sB = sideOf(ang + Math.PI);
      var nA = SIDE_N[sA], tA = SIDE_T[sA], nB = SIDE_N[sB], tB = SIDE_T[sB];
      var depth = cross ? Math.max(p.depth, c.depth) : p.depth;
      var n = cross ? 1 : bundleAt(p.depth);

      var lanePitch = Math.min(extT(p, sA) * 1.6 / Math.max(1, laneCount), extT(p, sA) * 0.95);
      var laneOff = (lane - (laneCount - 1) / 2) * lanePitch;

      /* the bus has to fit inside its lane AND on the child's side */
      var bp = Math.min(P.busPitch, lanePitch / (n + 0.4), extT(c, sB) * 1.5 / (n + 0.4));
      if (!(bp > 0.3)) bp = 0.6;

      /* Both ends must shift in the SAME world direction or the traces cross
         each other on the way over. */
      var dotT = tA[0] * tB[0] + tA[1] * tB[1];
      var flip = dotT < 0 ? -1 : 1;

      var leadA = 9 + lane * 5 + rnd() * 6, leadB = 9 + rnd() * 6;
      var usedPins = {};
      var diagFirst = rnd() < P.diagonal;
      var out = [];

      for (var b = 0; b < n; b++) {
        var o = (b - (n - 1) / 2) * bp;
        var offA = snapToPin(p, sA, laneOff + o);
        var offB = snapToPin(c, sB, o * flip);
        var pair = offA.toFixed(4) + ':' + offB.toFixed(4);
        if (usedPins[pair]) continue;
        usedPins[pair] = true;
        var pinA = [p.x + nA[0] * extN(p, sA) + tA[0] * offA,
                    p.y + nA[1] * extN(p, sA) + tA[1] * offA];
        var pinB = [c.x + nB[0] * extN(c, sB) + tB[0] * offB,
                    c.y + nB[1] * extN(c, sB) + tB[1] * offB];
        var A = [pinA[0] + nA[0] * leadA, pinA[1] + nA[1] * leadA];
        var B = [pinB[0] + nB[0] * leadB, pinB[1] + nB[1] * leadB];
        var pts = [pinA[0], pinA[1], A[0], A[1]];
        var mid = dogleg(A, B, diagFirst);
        for (var m = 0; m < mid.length; m += 2) pts.push(mid[m], mid[m + 1]);
        pts.push(B[0], B[1], pinB[0], pinB[1]);
        var meta = polyMeta(pts);
        out.push({
          from: p, to: c, depth: depth, pts: pts, segs: meta.segs, len: meta.len,
          lane: lane, bus: b, busN: n, cross: !!cross,
          w: 1 - Math.min(0.45, p.depth * 0.09)
        });
      }
      return out;
    }

    /* ---- dead-end stubs ---------------------------------------------- */
    function makeStubs(p) {
      var k = Math.round(P.stubs * (0.7 + rnd() * 0.6));
      var out = [];
      for (var i = 0; i < k; i++) {
        var sA = (rnd() * 4) | 0;
        var nA = SIDE_N[sA], tA = SIDE_T[sA];
        var off = snapToPin(p, sA, (rnd() - 0.5) * extT(p, sA) * 1.5);
        var pin = [p.x + nA[0] * extN(p, sA) + tA[0] * off,
                   p.y + nA[1] * extN(p, sA) + tA[1] * off];
        var L = P.stubLen * (0.5 + rnd());
        var lead = 8 + rnd() * 14;
        var jog = L * (0.2 + rnd() * 0.35);
        var d = Math.min(L * 0.3, 40) * (0.5 + rnd());
        var sgn = rnd() < 0.5 ? 1 : -1;
        var a1 = [pin[0] + nA[0] * lead, pin[1] + nA[1] * lead];
        var a2 = [a1[0] + nA[0] * jog, a1[1] + nA[1] * jog];
        var a3 = [a2[0] + nA[0] * d + tA[0] * sgn * d, a2[1] + nA[1] * d + tA[1] * sgn * d];
        var tail = L * 0.3 * rnd();
        var a4 = [a3[0] + nA[0] * tail, a3[1] + nA[1] * tail];
        var pts = [pin[0], pin[1], a1[0], a1[1], a2[0], a2[1], a3[0], a3[1], a4[0], a4[1]];
        var meta = polyMeta(pts);
        out.push({
          from: p, to: null, stub: true, depth: p.depth, pts: pts,
          segs: meta.segs, len: meta.len,
          tip: { x: a4[0], y: a4[1], r: Math.max(1.6, P.lineWidth * 1.5) },
          w: 1 - Math.min(0.45, p.depth * 0.09)
        });
      }
      return out;
    }

    /* ---- grow -------------------------------------------------------- */
    for (var d = 0; d < P.depth; d++) {
      var next = [];
      for (var fi = 0; fi < frontier.length; fi++) {
        var p = frontier[fi];
        var k = d === 0 ? P.branchRoot
                        : Math.max(1, Math.round(P.branch * Math.pow(P.branchFalloff, d - 1)));
        var kids = [];
        for (var j = 0; j < k; j++) {
          if (nodes.length >= MAX_NODES) { limited = true; break; }
          var ang;
          if (p.depth === 0) {
            ang = ((j + 0.5) / k) * TAU + (rnd() - 0.5) * (TAU / k) * P.jitter;
          } else {
            var frac = k === 1 ? 0 : (j / (k - 1) - 0.5);
            ang = p.dir + frac * (P.spread * DEG) + (rnd() - 0.5) * P.jitter * 0.8;
          }
          var placed = null;
          for (var tries = 0; tries < 7 && !placed; tries++) {
            var aa = ang + (tries ? (rnd() - 0.5) * 0.55 : 0);
            var len = P.edgeLen * Math.pow(P.edgeLenFalloff, d)
                    * (1 + (rnd() - 0.5) * 2 * P.edgeLenVar) * (1 + tries * 0.14);
            var size = Math.max(10, P.chipSize * Math.pow(P.sizeFalloff, d + 1));
            var dist = len + Math.max(p.hw, p.hh) + size * 0.5;
            var x = snap(p.x + Math.cos(aa) * dist);
            var y = snap(p.y + Math.sin(aa) * dist);
            if (!freeAt(x, y, size * 0.80)) continue;
            placed = addNode({ x: x, y: y, depth: d + 1, size: size, dir: aa, parent: p });
            claim(x, y, Math.max(placed.hw, placed.hh) * 1.45);
          }
          if (!placed) continue;
          p.children.push(placed);
          kids.push(placed);
        }

        /* bundle siblings by the side of the parent they leave from */
        var bySide = {};
        for (var q = 0; q < kids.length; q++) {
          var sd = sideOf(Math.atan2(kids[q].y - p.y, kids[q].x - p.x));
          (bySide[sd] = bySide[sd] || []).push(kids[q]);
        }
        for (var sk in bySide) {
          var grp = bySide[sk], tv = SIDE_T[sk | 0];
          grp.sort(function (u, v) {
            return ((u.x - p.x) * tv[0] + (u.y - p.y) * tv[1])
                 - ((v.x - p.x) * tv[0] + (v.y - p.y) * tv[1]);
          });
          for (var gi = 0; gi < grp.length; gi++) {
            var bun = makeBundle(p, grp[gi], gi, grp.length);
            for (var bb = 0; bb < bun.length; bb++) edges.push(bun[bb]);
          }
        }
        for (var ni = 0; ni < kids.length; ni++) next.push(kids[ni]);
      }
      frontier = next;
      if (!frontier.length) break;
    }

    /* ---- cross links ------------------------------------------------- */
    var linkedPairs = {};
    if (P.crossLinks > 0) {
      for (var ci = 0; ci < nodes.length; ci++) {
        var a = nodes[ci];
        if (a.depth === 0 || rnd() > P.crossLinks) continue;
        var best = null, bd = 1e9;
        for (var cj = 0; cj < nodes.length; cj++) {
          var b2 = nodes[cj];
          if (b2 === a || b2 === a.parent || a === b2.parent || b2.depth === 0) continue;
          if (Math.abs(b2.depth - a.depth) > 1) continue;
          var dd = Math.hypot(b2.x - a.x, b2.y - a.y);
          if (dd < bd && dd > (a.size + b2.size) * 0.65 && dd < P.edgeLen * 1.8) { bd = dd; best = b2; }
        }
        if (best) {
          var pairKey = Math.min(a.id, best.id) + ':' + Math.max(a.id, best.id);
          if (linkedPairs[pairKey]) continue;
          linkedPairs[pairKey] = true;
          var cb = makeBundle(a, best, 0, 1, true);
          for (var cbi = 0; cbi < cb.length; cbi++) edges.push(cb[cbi]);
        }
      }
    }

    /* ---- stubs ------------------------------------------------------- */
    if (P.stubs > 0) {
      for (var si = 0; si < nodes.length; si++) {
        if (nodes[si].kind === 'via' || nodes[si].kind === 'cap') continue;
        var st = makeStubs(nodes[si]);
        for (var sj = 0; sj < st.length; sj++) edges.push(st[sj]);
      }
    }

    /* ---- bounds ------------------------------------------------------ */
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var bi = 0; bi < nodes.length; bi++) {
      var nn = nodes[bi];
      if (nn.x - nn.hw < x0) x0 = nn.x - nn.hw; if (nn.y - nn.hh < y0) y0 = nn.y - nn.hh;
      if (nn.x + nn.hw > x1) x1 = nn.x + nn.hw; if (nn.y + nn.hh > y1) y1 = nn.y + nn.hh;
    }
    for (var ei = 0; ei < edges.length; ei++) {
      var ep = edges[ei].pts;
      for (var pi = 0; pi < ep.length; pi += 2) {
        if (ep[pi] < x0) x0 = ep[pi]; if (ep[pi] > x1) x1 = ep[pi];
        if (ep[pi + 1] < y0) y0 = ep[pi + 1]; if (ep[pi + 1] > y1) y1 = ep[pi + 1];
      }
    }

    for (var gi2 = 0; gi2 < nodes.length; gi2++) CN.buildChip(nodes[gi2], rnd, P);

    return {
      nodes: nodes, edges: edges, limited: limited,
      bounds: { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0,
                cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
    };
  };
})();
