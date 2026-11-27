/* Seeded randomness. Everything in this app is a pure function of (seed, params, t)
   so that a given preset always regenerates the identical network, and so that
   headless frame capture can run out of order across workers. */
window.CN = window.CN || {};

CN.mulberry32 = function (a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

CN.hash2 = function (a, b) {
  var h = 2166136261 >>> 0;
  h = Math.imul(h ^ (a & 0xffff), 16777619);
  h = Math.imul(h ^ (a >>> 16), 16777619);
  h = Math.imul(h ^ (b & 0xffff), 16777619);
  h = Math.imul(h ^ (b >>> 16), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

CN.hash3 = function (a, b, c) {
  return CN.hash2((CN.hash2(a, b) * 4294967296) | 0, c);
};

/* ---- easing ---------------------------------------------------------- */
CN.EASES = {
  'none':        function (x) { return x; },
  'power2.out':  function (x) { return 1 - Math.pow(1 - x, 2); },
  'power3.out':  function (x) { return 1 - Math.pow(1 - x, 3); },
  'power4.out':  function (x) { return 1 - Math.pow(1 - x, 4); },
  'expo.out':    function (x) { return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); },
  'power2.inOut':function (x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
};

/* ---- colour ---------------------------------------------------------- */
CN.hexToRgb = function (h) {
  h = String(h).replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  var n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

CN.mixRgb = function (a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};

/* Multiply a colour by a brightness and return a css string. Cached, because
   this runs a few thousand times a frame. */
var _cc = Object.create(null);
CN.shade = function (rgb, b, alpha) {
  if (b > 1) b = 1; if (b < 0) b = 0;
  var r = (rgb[0] * b) | 0, g = (rgb[1] * b) | 0, bl = (rgb[2] * b) | 0;
  if (alpha != null && alpha < 1) return 'rgba(' + r + ',' + g + ',' + bl + ',' + alpha + ')';
  var k = (r << 16) | (g << 8) | bl;
  var v = _cc[k];
  if (v === undefined) { v = _cc[k] = 'rgb(' + r + ',' + g + ',' + bl + ')'; }
  return v;
};
