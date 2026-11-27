/* The parameter schema. This single object drives three things: the control
   panel is generated from it, the generator reads from it, and a preset is
   just a flat {key: value} snapshot of it. Add a control here and it appears
   in the UI with no other change. */
window.CN = window.CN || {};

CN.SCHEMA = [
  { group: 'Output', items: [
    { key: 'resolution', label: 'Export resolution', type: 'enum', value: '1080p', options: ['1080p', '4K UHD'] }
  ] },
  {
    group: 'Network', items: [
      { key: 'seed', label: 'Seed', type: 'int', value: 7, min: 1, max: 99999, step: 1, reroll: true },
      { key: 'roots', label: 'Main chips', type: 'int', value: 1, min: 1, max: 3, step: 1 },
      { key: 'rootSpread', label: 'Main chip spacing', type: 'float', value: 260, min: 80, max: 700, step: 10 },
      { key: 'depth', label: 'Generations', type: 'int', value: 4, min: 1, max: 7, step: 1 },
      { key: 'branchRoot', label: 'Branches from main', type: 'int', value: 10, min: 2, max: 28, step: 1 },
      { key: 'branch', label: 'Branches per chip', type: 'float', value: 2.6, min: 1, max: 8, step: 0.1 },
      { key: 'branchFalloff', label: 'Branch falloff', type: 'float', value: 0.80, min: 0.3, max: 1.2, step: 0.01 },
      { key: 'spread', label: 'Fan angle', type: 'float', value: 58, min: 5, max: 180, step: 1, unit: 'deg' },
      { key: 'crossLinks', label: 'Cross links', type: 'float', value: 0.12, min: 0, max: 1, step: 0.01 }
    ]
  },
  {
    group: 'Traces', items: [
      { key: 'bundle', label: 'Lines per connection', type: 'float', value: 5, min: 1, max: 14, step: 1 },
      { key: 'bundleFalloff', label: 'Lines falloff', type: 'float', value: 0.62, min: 0.3, max: 1.1, step: 0.01 },
      { key: 'busPitch', label: 'Line spacing', type: 'float', value: 7, min: 1.5, max: 22, step: 0.5 },
      { key: 'stubs', label: 'Dead-end stubs per chip', type: 'float', value: 1.6, min: 0, max: 8, step: 0.1 },
      { key: 'stubLen', label: 'Stub length', type: 'float', value: 95, min: 20, max: 400, step: 5 },
      { key: 'rootPins', label: 'Pins per side on main', type: 'int', value: 14, min: 4, max: 30, step: 1 },
      { key: 'chipVariety', label: 'Chip variety', type: 'float', value: 1, min: 0, max: 1, step: 0.01 }
    ]
  },
  {
    group: 'Geometry', items: [
      { key: 'edgeLen', label: 'Trace length', type: 'float', value: 230, min: 60, max: 700, step: 5 },
      { key: 'edgeLenVar', label: 'Length variation', type: 'float', value: 0.35, min: 0, max: 1, step: 0.01 },
      { key: 'edgeLenFalloff', label: 'Length falloff', type: 'float', value: 0.82, min: 0.4, max: 1.3, step: 0.01 },
      { key: 'chipSize', label: 'Main chip size', type: 'float', value: 185, min: 50, max: 420, step: 5 },
      { key: 'sizeFalloff', label: 'Chip size falloff', type: 'float', value: 0.64, min: 0.3, max: 0.98, step: 0.01 },
      { key: 'jitter', label: 'Position jitter', type: 'float', value: 0.32, min: 0, max: 1, step: 0.01 },
      { key: 'grid', label: 'Grid snap', type: 'int', value: 8, min: 1, max: 40, step: 1 },
      { key: 'diagonal', label: 'Diagonal bias', type: 'float', value: 0.5, min: 0, max: 1, step: 0.01 },
      { key: 'zoom', label: 'Zoom', type: 'float', value: 1, min: 0.15, max: 3, step: 0.01 }
    ]
  },
  {
    group: 'Animation', items: [
      { key: 'hop', label: 'Pause per generation', type: 'float', value: 0.10, min: 0, max: 1.5, step: 0.01, unit: 's' },
      { key: 'edgeDur', label: 'Trace draw time', type: 'float', value: 0.55, min: 0.05, max: 3, step: 0.01, unit: 's' },
      { key: 'lenPower', label: 'Long traces draw slower', type: 'float', value: 0.5, min: 0, max: 1, step: 0.01 },
      { key: 'sibStagger', label: 'Stagger between siblings', type: 'float', value: 0.05, min: 0, max: 0.6, step: 0.005, unit: 's' },
      { key: 'busStagger', label: 'Stagger within a bundle', type: 'float', value: 0.02, min: 0, max: 0.3, step: 0.005, unit: 's' },
      { key: 'timeJitter', label: 'Timing randomness', type: 'float', value: 0.05, min: 0, max: 0.6, step: 0.005, unit: 's' },
      { key: 'chipDur', label: 'Chip appear time', type: 'float', value: 0.30, min: 0.05, max: 2, step: 0.01, unit: 's' },
      { key: 'chipMode', label: 'Chip appears by', type: 'enum', value: 'dissolve', options: ['dissolve', 'pop', 'draw', 'fade'] },
      { key: 'ease', label: 'Trace easing', type: 'enum', value: 'power2.out', options: ['none', 'power2.out', 'power3.out', 'power4.out', 'expo.out', 'power2.inOut'] },
      { key: 'holdEnd', label: 'Hold after build', type: 'float', value: 1.0, min: 0, max: 6, step: 0.1, unit: 's' },
      { key: 'animateOut', label: 'Animate out from centre', type: 'bool', value: true },
      { key: 'outSpeed', label: 'Exit speed', type: 'float', value: 1.4, min: 0.25, max: 4, step: 0.05, unit: '×' },
      { key: 'outHold', label: 'Hold after exit', type: 'float', value: 0.3, min: 0, max: 4, step: 0.1, unit: 's' },
      { key: 'fps', label: 'Frame rate', type: 'int', value: 30, min: 12, max: 60, step: 1 }
    ]
  },
  {
    group: 'Look', items: [
      { key: 'lineWidth', label: 'Trace width', type: 'float', value: 2.6, min: 0.4, max: 10, step: 0.1 },
      { key: 'dither', label: '1-bit dither', type: 'bool', value: true },
      { key: 'ditherScale', label: 'Dither dot size', type: 'int', value: 1, min: 1, max: 4, step: 1 },
      { key: 'bloom', label: 'Bloom', type: 'float', value: 0.35, min: 0, max: 2, step: 0.01 },
      { key: 'bloomRadius', label: 'Bloom spread', type: 'float', value: 4, min: 1, max: 30, step: 0.5 },
      { key: 'grain', label: 'Grain', type: 'float', value: 0.02, min: 0, max: 0.2, step: 0.005 },
      { key: 'black', label: 'Black point', type: 'float', value: 0.045, min: 0, max: 0.25, step: 0.005 },
      { key: 'flicker', label: 'Pad flicker', type: 'float', value: 0.25, min: 0, max: 1, step: 0.01 }
    ]
  },
  {
    group: 'Colour', items: [
      { key: 'palette', label: 'Palette', type: 'palette', value: 'Mono' },
      { key: 'cBg', label: 'Background', type: 'color', value: '#000000' },
      { key: 'transparent', label: 'Transparent background', type: 'bool', value: false },
      { key: 'cTrace', label: 'Traces', type: 'color', value: '#ffffff' },
      { key: 'cBody', label: 'Chip body', type: 'color', value: '#141414' },
      { key: 'cEdge', label: 'Chip outline', type: 'color', value: '#ffffff' },
      { key: 'cPad', label: 'Pads and pins', type: 'color', value: '#ffffff' },
      { key: 'cAccent', label: 'Accent / hot pads', type: 'color', value: '#ffffff' },
      { key: 'cGlow', label: 'Glow tint', type: 'color', value: '#ffffff' },
      { key: 'depthTint', label: 'Tint by generation', type: 'float', value: 0, min: 0, max: 1, step: 0.01 }
    ]
  }
];

/* Palette presets. Picking one writes the colour fields; the pickers stay live
   afterwards, so a palette is a starting point and not a lock. */
CN.PALETTES = {
  'Mono':        { cBg: '#000000', cTrace: '#ffffff', cBody: '#141414', cEdge: '#ffffff', cPad: '#ffffff', cAccent: '#ffffff', cGlow: '#ffffff' },
  'Amber CRT':   { cBg: '#0a0603', cTrace: '#ff9c1a', cBody: '#1b1004', cEdge: '#ffb347', cPad: '#ffce7a', cAccent: '#fff0cf', cGlow: '#ff9c1a' },
  'Cyan':        { cBg: '#00070c', cTrace: '#2fc6f5', cBody: '#061a24', cEdge: '#6fdcff', cPad: '#b6edff', cAccent: '#ffffff', cGlow: '#2fc6f5' },
  'Terminal':    { cBg: '#000804', cTrace: '#2bd96e', cBody: '#03190d', cEdge: '#5df09a', cPad: '#b6ffd2', cAccent: '#e8fff2', cGlow: '#2bd96e' },
  'Ultraviolet': { cBg: '#05020c', cTrace: '#7b5cff', cBody: '#120a26', cEdge: '#a98fff', cPad: '#e0d6ff', cAccent: '#ff4fd8', cGlow: '#8f6cff' },
  'Blueprint':   { cBg: '#041020', cTrace: '#8fb9e8', cBody: '#07203c', cEdge: '#cfe4ff', cPad: '#ffffff', cAccent: '#ffd36e', cGlow: '#8fb9e8' },
  'Copper':      { cBg: '#07040a', cTrace: '#c9743a', cBody: '#1a0f08', cEdge: '#e9a56a', cPad: '#ffd9ae', cAccent: '#fff2e0', cGlow: '#c9743a' },
  'Hot red':     { cBg: '#0a0000', cTrace: '#ff3b2f', cBody: '#1d0503', cEdge: '#ff7a68', cPad: '#ffc9bf', cAccent: '#ffffff', cGlow: '#ff3b2f' }
};

CN.defaults = function () {
  var o = {};
  for (var g = 0; g < CN.SCHEMA.length; g++) {
    var items = CN.SCHEMA[g].items;
    for (var i = 0; i < items.length; i++) o[items[i].key] = items[i].value;
  }
  return o;
};

CN.outputSize = function (P) {
  return P.resolution === '4K UHD'
    ? { width: 3840, height: 2160, supersample: 1 }
    : { width: 1920, height: 1080, supersample: 2 };
};

/* Imported presets are data. Clamp them to the same ranges as the controls. */
CN.normalize = function (input) {
  var out = CN.defaults();
  input = input || {};
  CN.SCHEMA.forEach(function (g) { g.items.forEach(function (it) {
    var v = input[it.key];
    if (v == null) return;
    if (it.type === 'int' || it.type === 'float') {
      v = Number(v);
      if (!Number.isFinite(v)) return;
      v = Math.max(it.min, Math.min(it.max, v));
      out[it.key] = it.type === 'int' ? Math.round(v) : v;
    } else if (it.type === 'bool') out[it.key] = v === true;
    else if (it.type === 'color' && /^#[a-f\d]{6}$/i.test(v)) out[it.key] = v;
    else if (it.type === 'enum' && it.options.indexOf(v) !== -1) out[it.key] = v;
    else if (it.type === 'palette' && Object.prototype.hasOwnProperty.call(CN.PALETTES, v)) out[it.key] = v;
  }); });
  return out;
};

CN.STARTERS = {
  'Single hub': { roots: 1, depth: 3, branchRoot: 8, branch: 2.6, bundle: 5, seed: 7 },
  'Twin hubs': { roots: 2, rootSpread: 390, depth: 3, branchRoot: 6, branch: 2.2, bundle: 5, seed: 42 },
  'Three hubs': { roots: 3, rootSpread: 460, depth: 3, branchRoot: 5, branch: 2, bundle: 4, seed: 81 },
  'Dense circuitry': { roots: 1, depth: 4, branchRoot: 12, branch: 3, bundle: 9, stubs: 3, seed: 23 },
  'Sparse branches': { roots: 1, depth: 3, branchRoot: 5, branch: 2, bundle: 3, stubs: 0.5, edgeLen: 300, seed: 15 }
};

CN.itemFor = function (key) {
  for (var g = 0; g < CN.SCHEMA.length; g++) {
    var items = CN.SCHEMA[g].items;
    for (var i = 0; i < items.length; i++) if (items[i].key === key) return items[i];
  }
  return null;
};

/* Which parameters change the geometry. Changing anything else (colour,
   bloom, easing, timing) must not rebuild the network, or the board would
   reshuffle every time you drag a colour picker. */
CN.STRUCTURAL = [
  'seed', 'roots', 'rootSpread', 'depth', 'branchRoot', 'branch', 'branchFalloff',
  'spread', 'crossLinks', 'edgeLen', 'edgeLenVar', 'edgeLenFalloff', 'chipSize',
  'sizeFalloff', 'jitter', 'grid', 'diagonal',
  'bundle', 'bundleFalloff', 'busPitch', 'stubs', 'stubLen', 'rootPins', 'chipVariety'
];

/* Which parameters change the clock. These need the timing recomputed but not
   the geometry rebuilt. */
CN.TEMPORAL = [
  'hop', 'edgeDur', 'lenPower', 'sibStagger', 'busStagger', 'timeJitter', 'chipDur', 'holdEnd',
  'animateOut', 'outSpeed', 'outHold'
];
