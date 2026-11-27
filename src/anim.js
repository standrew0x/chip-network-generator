/* Timing. The animation is a wave travelling out along the tree:

     root chip appears -> its traces draw -> the chips they land on appear
     -> their traces draw -> ...

   Every element's start time comes from its parent's, not from where it sits
   on screen. A connection is a bundle of parallel traces, so the chip at the
   far end waits for the LAST trace in its bundle to arrive. */
window.CN = window.CN || {};

CN.timeNetwork = function (net, P) {
  var rnd = CN.mulberry32((P.seed ^ 0x9e3779b9) >>> 0);
  var i, n, e;

  var byParent = {}, stubsBy = {}, crossEdges = [];
  for (i = 0; i < net.edges.length; i++) {
    e = net.edges[i];
    e.t0 = null;
    if (e.stub) { (stubsBy[e.from.id] = stubsBy[e.from.id] || []).push(e); continue; }
    if (e.cross) { crossEdges.push(e); continue; }
    var m = byParent[e.from.id] || (byParent[e.from.id] = { order: [], byChild: {} });
    if (!m.byChild[e.to.id]) { m.byChild[e.to.id] = []; m.order.push(e.to); }
    m.byChild[e.to.id].push(e);
  }

  var refLen = Math.max(1, P.edgeLen);
  function edgeDur(len) {
    return Math.max(0.02, P.edgeDur * Math.pow(Math.max(0.15, len / refLen), P.lenPower));
  }

  for (i = 0; i < net.nodes.length; i++) net.nodes[i].tIn = null;

  var queue = [], head = 0, total = 0;
  for (i = 0; i < net.nodes.length; i++) {
    n = net.nodes[i];
    if (n.depth === 0) { n.tIn = 0; n.dur = P.chipDur; queue.push(n); }
  }

  function timeStubs(p, ready) {
    var sts = stubsBy[p.id];
    if (!sts) return;
    for (var s = 0; s < sts.length; s++) {
      sts[s].t0 = ready + P.hop * 0.5 + rnd() * 0.45;
      sts[s].dur = edgeDur(sts[s].len);
      if (sts[s].t0 + sts[s].dur > total) total = sts[s].t0 + sts[s].dur;
    }
  }

  while (head < queue.length) {
    var p = queue[head++];
    var ready = p.tIn + p.dur;
    if (ready > total) total = ready;

    var map = byParent[p.id];
    if (map) {
      for (var j = 0; j < map.order.length; j++) {
        var c = map.order[j];
        var es = map.byChild[c.id];
        var base = ready + P.hop + j * P.sibStagger + (rnd() - 0.5) * 2 * P.timeJitter;
        if (base < ready) base = ready;
        var arrive = base;
        for (var b = 0; b < es.length; b++) {
          es[b].t0 = base + b * P.busStagger;
          es[b].dur = edgeDur(es[b].len);
          var end = es[b].t0 + es[b].dur;
          if (end > arrive) arrive = end;
        }
        c.tIn = arrive;
        c.dur = P.chipDur;
        if (c.tIn + c.dur > total) total = c.tIn + c.dur;
        queue.push(c);
      }
    }
    timeStubs(p, ready);
  }

  /* cross links wait until both ends exist */
  for (i = 0; i < crossEdges.length; i++) {
    e = crossEdges[i];
    var ta = (e.from.tIn || 0) + (e.from.dur || 0);
    var tb = (e.to.tIn || 0) + (e.to.dur || 0);
    e.t0 = Math.max(ta, tb) + P.hop * 0.5 + rnd() * 0.25;
    e.dur = edgeDur(e.len);
    if (e.t0 + e.dur > total) total = e.t0 + e.dur;
  }

  /* anything the walk never reached must still become visible */
  for (i = 0; i < net.nodes.length; i++) {
    n = net.nodes[i];
    if (n.tIn == null) { n.tIn = 0; n.dur = P.chipDur; timeStubs(n, n.dur); }
    if (n.tIn + n.dur > total) total = n.tIn + n.dur;
  }
  for (i = 0; i < net.edges.length; i++) {
    e = net.edges[i];
    if (e.t0 == null) {
      e.t0 = (e.from.tIn || 0) + (e.from.dur || 0);
      e.dur = edgeDur(e.len);
      if (e.t0 + e.dur > total) total = e.t0 + e.dur;
    }
  }

  net.build = total;
  net.exitStart = total + P.holdEnd;
  var exitScale = 1 / Math.max(0.25, P.outSpeed || 1.4);
  for (i = 0; i < net.nodes.length; i++) {
    n = net.nodes[i];
    n.tOut = P.animateOut ? net.exitStart + n.tIn * exitScale : Infinity;
    n.outDur = n.dur * exitScale;
  }
  for (i = 0; i < net.edges.length; i++) {
    e = net.edges[i];
    e.tOut = P.animateOut ? net.exitStart + e.t0 * exitScale : Infinity;
    e.outDur = e.dur * exitScale;
  }
  net.exitEnd = P.animateOut ? net.exitStart + total * exitScale : Infinity;
  net.duration = P.animateOut ? net.exitEnd + (P.outHold || 0) : net.exitStart;
  return net;
};
