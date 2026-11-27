import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { loadEngine, ROOT } from './runtime.mjs';
const CN = loadEngine(), scope = { CN, window: null }; scope.window = scope; vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/render.js'), 'utf8'), scope);
const p = CN.normalize({ ...CN.defaults(), seed: 7, depth: 1, branchRoot: 4, stubs: 0, crossLinks: 0, animateOut: false, holdEnd: 1 });
const net = CN.buildNetwork(p); CN.timeNetwork(net, p);
const dir = path.join(ROOT, 'cache/qa-04'); fs.mkdirSync(dir, { recursive: true });
const t = net.build + .4, jsPath = p => JSON.stringify(p.replace(/\\/g, '/'));
let script = '// Creates two new QA comps; does not save or replace the current project.\n';
script += '(function(){var folder=app.project.items.addFolder("Chip Generator v0.4 QA");\n';
for (const [name, file] of [['before', 'cache/qa-04/before-export-ae.js'], ['after', 'src/export-ae.js']]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), scope);
  script += CN.toAEScript(net, p, 1920, 1080) + '\n';
  script += 'var c=app.project.activeItem;c.name="Chip QA ' + name + '";c.parentFolder=folder;c.time=' + t + ';\n';
  script += 'try{c.saveFrameToPng(c.time,new File(' + jsPath(path.join(dir, name + '.png')) + '));}catch(e){alert("Frame capture: "+e.toString());}\n';
}
script += '})();\n';
new vm.Script(script); fs.writeFileSync(path.join(dir, 'verify-in-ae.jsx'), script);
// Ready-to-use corrected full example in 4K as well as the regression fixture.
const fullP = CN.normalize({ ...CN.defaults(), ...CN.STARTERS['Single hub'], resolution: '4K UHD' });
const full = CN.buildNetwork(fullP); CN.timeNetwork(full, fullP);
fs.writeFileSync(path.join(ROOT, 'renders/single-hub-corrected-4k.jsx'), CN.toAEScript(full, fullP, 3840, 2160));
console.log('AE regression script:', path.join(dir, 'verify-in-ae.jsx'));
const repairScript = '(function(){var original=null;for(var i=1;i<=app.project.numItems;i++){if(app.project.item(i).name==="Chip QA before") original=app.project.item(i);}' +
  'if(!original) throw new Error("Run the before/after fixture first");var fixed=original.duplicate();fixed.name="Chip QA repaired";fixed.openInViewer();' +
  '$.evalFile(new File(' + jsPath(path.join(ROOT, 'tools/Repair Legacy Chip Network.jsx')) + '));' +
  'fixed.saveFrameToPng(fixed.time,new File(' + jsPath(path.join(dir, 'repaired.png')) + '));})();\n';
CN.toAEScript(net, p, 3840, 2160);
fs.writeFileSync(path.join(dir, 'verify-repair-and-4k.jsx'), repairScript + CN.toAEScript(net, p, 3840, 2160) + '\n' +
  '(function(){var c=app.project.activeItem;c.name="Chip QA 4K";c.time=' + t + ';c.saveFrameToPng(c.time,new File(' + jsPath(path.join(dir, 'after-4k.png')) + '));})();');
