import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, loadEngine, composition } from './runtime.mjs';
const CN = loadEngine();
function make(overrides) { const p = CN.normalize({ ...CN.defaults(), ...overrides }); const n = CN.buildNetwork(p); CN.timeNetwork(n, p); return { p, n }; }
test('all starter layouts are connected and respect trace-arrival timing', () => {
  for (const preset of Object.values(CN.STARTERS)) for (const seed of [preset.seed, 1, 99]) {
    const { p, n } = make({ ...preset, seed });
    assert.equal(n.nodes.filter(x => x.root).length, p.roots);
    for (const node of n.nodes) {
      assert.ok(Number.isFinite(node.tIn + node.dur));
      if (!node.parent) continue;
      const incoming = n.edges.filter(e => !e.stub && !e.cross && e.to === node);
      assert.ok(incoming.length > 0, 'child has a real incoming connection');
      assert.ok(incoming.every(e => node.tIn + 1e-9 >= e.t0 + e.dur), 'child waits for the full bundle');
    }
    for (const e of n.edges) {
      assert.ok(e.t0 + 1e-9 >= e.from.tIn + e.from.dur, 'trace waits for parent chip');
      if (e.cross) assert.ok(e.t0 + 1e-9 >= e.to.tIn + e.to.dur);
      assert.ok(e.pts.every(Number.isFinite));
      for (let i = 2; i < e.pts.length; i += 2) {
        const dx = Math.abs(e.pts[i] - e.pts[i - 2]), dy = Math.abs(e.pts[i + 1] - e.pts[i - 1]);
        assert.ok(Math.min(dx, dy) < 1e-6 || Math.abs(dx - dy) < 1e-6, 'copper uses 0/45/90 degree segments');
      }
    }
  }
});
test('seed is repeatable and retiming does not move chips or routes', () => {
  const { p, n } = make({ seed: 42 });
  const signature = net => JSON.stringify({ nodes: net.nodes.map(x => [x.x, x.y, x.kind]), edges: net.edges.map(e => e.pts) });
  assert.equal(signature(n), signature(make({ seed: 42 }).n));
  assert.notEqual(signature(n), signature(make({ seed: 43 }).n));
  const before = signature(n); CN.timeNetwork(n, { ...p, edgeDur: 2 }); assert.equal(signature(n), before);
});
test('roots do not overlap at the smallest spacing and largest package', () => {
  for (const roots of [2, 3]) {
    const { n } = make({ roots, rootSpread: 80, chipSize: 420, depth: 1 });
    const mains = n.nodes.filter(x => x.root);
    for (let a = 0; a < mains.length; a++) for (let b = a + 1; b < mains.length; b++)
      assert.ok(Math.abs(mains[a].x - mains[b].x) > 420 || Math.abs(mains[a].y - mains[b].y) > 420);
  }
});
test('dense settings remain bounded and imported presets are clamped', () => {
  const { n } = make({ depth: 7, branchRoot: 28, branch: 8, branchFalloff: 1.2, edgeLenFalloff: 1.3, sizeFalloff: .3 });
  assert.ok(n.nodes.length <= 600); assert.ok(n.limited); assert.ok(Number.isFinite(n.duration));
  const p = CN.normalize({ seed: Infinity, roots: 500, cTrace: 'invalid', depth: -1 });
  assert.equal(p.roots, 3); assert.equal(p.depth, 1); assert.equal(p.cTrace, '#ffffff');
});
test('AE script has one timed trim operator per trace, including ring geometry', () => {
  const scope = { window: null, CN }; scope.window = scope; vm.createContext(scope);
  for (const f of ['render.js', 'export-ae.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), scope);
  const { p, n } = make({ depth: 2 });
  const script = CN.toAEScript(n, p, 1920, 1080); new vm.Script(script);
  const source = script.match(/var D=(.*);\nfunction aeBuilder/)[1], data = JSON.parse(source);
  assert.equal(data.groups.reduce((sum, g) => sum + g.traces.length, 0), n.edges.length);
  for (const g of data.groups) for (const e of g.traces) assert.ok(e.dur > 0 && e.t0 >= 0);
});
test('exit erases from the roots outward and can be disabled or sped up', () => {
  const { p, n } = make({ animateOut: true, outSpeed: 2 });
  assert.equal(n.exitStart, n.build + p.holdEnd);
  for (const e of n.edges) {
    assert.ok(e.tOut + 1e-9 >= e.from.tOut + e.from.outDur);
    if (!e.stub && !e.cross) assert.ok(e.to.tOut + 1e-9 >= e.tOut + e.outDur);
  }
  for (const x of n.nodes) if (x.root) assert.equal(x.tOut, n.exitStart);
  assert.ok(Math.abs(n.exitEnd - n.exitStart - n.build / 2) < 1e-9);
  CN.timeNetwork(n, { ...p, animateOut: false });
  assert.equal(n.duration, n.build + p.holdEnd);
  assert.ok(n.edges.every(e => e.tOut === Infinity));
});
test('4K selection updates the serialized capture viewport, canvas and AE comp', () => {
  const { p, n } = make({ resolution: '4K UHD', depth: 1 });
  assert.equal(CN.outputSize(p).width, 3840);
  assert.equal(CN.outputSize(p).height, 2160);
  assert.equal(CN.normalize({ resolution: 'garbage' }).resolution, '1080p');
  const source = fs.readFileSync(path.join(ROOT, 'render.html'), 'utf8');
  const html = composition(source, p, n.duration);
  assert.match(html, /data-width="3840"/); assert.match(html, /data-height="2160"/);
  assert.match(html, /\swidth="3840"/); assert.match(html, /\sheight="2160"/);
  assert.match(html, /content="width=3840, height=2160"/);
  const scope = { CN, window: null }; scope.window = scope; vm.createContext(scope);
  for (const f of ['render.js', 'export-ae.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), scope);
  const jsx = CN.toAEScript(n, p, 3840, 2160); new vm.Script(jsx);
  const data = JSON.parse(jsx.match(/var D=(.*);\nfunction aeBuilder/)[1]);
  assert.equal(data.W, 3840); assert.equal(data.H, 2160);
  assert.equal(data.groups[0].chips.filter(c => c.name.indexOf('Chip ') === 0).length, 1);
});
test('AE package bodies sit behind pads in AE Contents stacking order', () => {
  // AE appends groups at the bottom of Contents. Emulate that ordering and
  // execute the actual generated JSX, rather than asserting a source-code loop.
  class Prop {
    constructor(matchName = '') { this.matchName = matchName; this.children = []; this.props = new Map(); }
    addProperty(name) { const p = new Prop(name); this.children.push(p); return p; }
    property(name) { if (!this.props.has(name)) this.props.set(name, new Prop(name)); return this.props.get(name); }
    setValue(value) { this.value = value; }
    setValueAtTime() {}
  }
  const layers = [], comp = { bgColor: null, layers: {
    addSolid() {}, addShape() { const p = new Prop(); layers.push(p); return p; }
  }, openInViewer() {} };
  const app = { beginUndoGroup() {}, endUndoGroup() {}, project: { items: { addComp() { return comp; } } } };
  const scope = { CN, window: null }; scope.window = scope; vm.createContext(scope);
  for (const f of ['render.js', 'export-ae.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), scope);
  const { p, n } = make({ seed: 7, depth: 1, branchRoot: 4 });
  vm.runInNewContext(CN.toAEScript(n, p, 1920, 1080), { app, Shape: function () {}, alert(msg) { throw new Error(msg); } });
  const root = layers.find(l => l.name === 'Chips · generation 0').property('ADBE Root Vectors Group');
  const chip = root.children.find(g => g.name.indexOf('Chip 0') === 0);
  const shapes = chip.property('ADBE Vectors Group').children;
  const fills = shapes.map((g, index) => {
    const fill = g.property('ADBE Vectors Group').children.find(x => x.matchName === 'ADBE Vector Graphic - Fill');
    return fill ? { index, brightness: fill.property('ADBE Vector Fill Color').value[0] } : null;
  }).filter(Boolean);
  const body = fills.find(x => x.brightness < .1);
  const pads = fills.filter(x => x.brightness > .5);
  assert.ok(body && pads.length >= 9);
  assert.ok(pads.every(pad => pad.index < body.index), 'pads must be above the opaque body');
});
test('legacy repair reverses only chip shapes and is safe to run twice', () => {
  class Contents {
    constructor(names) { this.children = names.map(name => ({ name })); }
    get numProperties() { return this.children.length; }
    property(i) {
      const item = this.children[i - 1], owner = this;
      return { ...item, moveTo(index) { owner.children.splice(owner.children.indexOf(item), 1); owner.children.splice(index - 1, 0, item); } };
    }
  }
  const shapes = new Contents(['Outline', 'Body', 'Pad grid', 'Pins']);
  const root = { numProperties: 1, property() { return { matchName: 'ADBE Vector Group', name: 'Chip 0 · main', property() { return shapes; } }; } };
  class CompItem {
    constructor() { this.comment = ''; this.numLayers = 2; this.timing = [0, .3, 2.4, 2.7]; }
    layer(i) { return { name: i === 1 ? 'Chips · generation 0' : 'Traces · generation 0', property() { return root; } }; }
  }
  const comp = new CompItem(), alerts = [];
  const env = { CompItem, app: { project: { activeItem: comp }, beginUndoGroup() {}, endUndoGroup() {} }, alert(s) { alerts.push(s); } };
  const source = fs.readFileSync(path.join(ROOT, 'tools/Repair Legacy Chip Network.jsx'), 'utf8');
  vm.runInNewContext(source, env);
  assert.deepEqual(shapes.children.map(x => x.name), ['Pins', 'Pad grid', 'Body', 'Outline']);
  assert.deepEqual(comp.timing, [0, .3, 2.4, 2.7]);
  vm.runInNewContext(source, env);
  assert.deepEqual(shapes.children.map(x => x.name), ['Pins', 'Pad grid', 'Body', 'Outline']);
  assert.match(alerts[1], /already has the corrected chip order/);
});
