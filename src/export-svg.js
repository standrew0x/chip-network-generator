/* SVG export: the finished network, fully drawn, in layer groups by
   generation so it stays organised when it lands in Illustrator or AE. */
window.CN = window.CN || {};

CN.toSVG = function (net, P, W, H) {
  var f = CN.fit(net, P, W, H), s = f.scale, ox = f.ox, oy = f.oy;
  var COL = CN.colors(P);
  var maxDepth = Math.max(1, P.depth);
  var out = [];
  var X = function (v) { return (v * s + ox).toFixed(2); };
  var Y = function (v) { return (v * s + oy).toFixed(2); };
  var hex = function (rgb, b) {
    var f2 = function (c) { var n = Math.max(0, Math.min(255, Math.round(c * (b == null ? 1 : b)))); return (n < 16 ? '0' : '') + n.toString(16); };
    return '#' + f2(rgb[0]) + f2(rgb[1]) + f2(rgb[2]);
  };

  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">');
  out.push('<title>chip network seed ' + P.seed + '</title>');
  if (!P.transparent) out.push('<rect width="' + W + '" height="' + H + '" fill="' + hex(COL.bg) + '"/>');

  /* traces, grouped by generation */
  var byDepth = {};
  net.edges.forEach(function (e) { (byDepth[e.depth] = byDepth[e.depth] || []).push(e); });
  Object.keys(byDepth).sort(function (a, b) { return a - b; }).forEach(function (d) {
    var tint = P.depthTint > 0 ? P.depthTint * Math.min(1, d / maxDepth) : 0;
    var col = tint > 0 ? CN.mixRgb(COL.trace, COL.accent, tint) : COL.trace;
    out.push('<g id="traces-gen-' + d + '" fill="none" stroke="' + hex(col) +
             '" stroke-linecap="round" stroke-linejoin="round">');
    byDepth[d].forEach(function (e, i) {
      var p = e.pts, dstr = 'M' + X(p[0]) + ',' + Y(p[1]);
      for (var k = 2; k < p.length; k += 2) dstr += 'L' + X(p[k]) + ',' + Y(p[k + 1]);
      out.push('<path id="t' + d + '-' + i + '" d="' + dstr +
               '" stroke-width="' + (P.lineWidth * e.w * s).toFixed(2) + '"/>');
    });
    out.push('</g>');
  });

  /* chips, grouped by generation */
  var nodesByDepth = {};
  net.nodes.forEach(function (n) { (nodesByDepth[n.depth] = nodesByDepth[n.depth] || []).push(n); });
  Object.keys(nodesByDepth).sort(function (a, b) { return a - b; }).forEach(function (d) {
    out.push('<g id="chips-gen-' + d + '">');
    nodesByDepth[d].forEach(function (n) {
      out.push('<g id="chip-' + n.id + '">');
      n.prims.forEach(function (p) {
        var c = COL[p.role] || COL.pad;
        var col = hex(c, Math.min(1, p.b));
        if (p.k === 'r') {
          out.push('<rect x="' + X(p.x) + '" y="' + Y(p.y) + '" width="' + (p.w * s).toFixed(2) +
                   '" height="' + (p.h * s).toFixed(2) + (p.cr ? '" rx="' + (p.cr * s).toFixed(2) : '') +
                   '" fill="' + col + '"/>');
        } else if (p.k === 'o') {
          out.push('<rect x="' + X(p.x) + '" y="' + Y(p.y) + '" width="' + (p.w * s).toFixed(2) +
                   '" height="' + (p.h * s).toFixed(2) + (p.cr ? '" rx="' + (p.cr * s).toFixed(2) : '') +
                   '" fill="none" stroke="' + col + '" stroke-width="' + Math.max(0.3, p.lw * s).toFixed(2) +
                   (p.dash ? '" stroke-dasharray="' + (p.dash * s).toFixed(2) + ',' + (p.dash * s).toFixed(2) : '') + '"/>');
        } else if (p.k === 'c') {
          out.push('<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="' + Math.max(0.3, p.r * s).toFixed(2) +
                   '" fill="' + col + '"/>');
        } else {
          out.push('<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="' + Math.max(0.3, p.r * s).toFixed(2) +
                   '" fill="none" stroke="' + col + '" stroke-width="' + Math.max(0.3, p.lw * s).toFixed(2) + '"/>');
        }
      });
      out.push('</g>');
    });
    out.push('</g>');
  });

  out.push('</svg>');
  return out.join('\n');
};
