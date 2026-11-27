import fs from 'node:fs';
import path from 'node:path';
import { loadEngine, ROOT } from './runtime.mjs';
const CN = loadEngine();
const params = CN.normalize({ ...CN.defaults(), resolution: '4K UHD', seed: 704,
  depth: 1, branchRoot: 4, stubs: 0, fps: 12, chipDur: .05, edgeDur: .08,
  hop: 0, sibStagger: 0, busStagger: 0, timeJitter: 0, holdEnd: .15,
  animateOut: false, transparent: true });
const outputs = [];
for (const format of ['mp4', 'mov', 'png-sequence']) {
  const res = await fetch('http://localhost:8781/api/render', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ params, format }) });
  let job = await res.json(); if (!res.ok) throw new Error(JSON.stringify(job));
  const started = Date.now(); let last = '';
  while (job.state === 'rendering') {
    if (Date.now() - started > 180000) throw new Error('Render timeout ' + job.id);
    if (job.message !== last) { console.log(format + ': ' + job.percent + '% ' + job.message); last = job.message; }
    await new Promise(resolve => setTimeout(resolve, 1000));
    job = await (await fetch('http://localhost:8781/api/render/' + job.id)).json();
  }
  if (job.state !== 'complete') throw new Error(JSON.stringify(job));
  if (job.width !== 3840 || job.height !== 2160) throw new Error('Wrong job dimensions');
  outputs.push(job); console.log(JSON.stringify(job));
  fs.writeFileSync(path.join(ROOT, 'cache/qa-04/render-results.json'), JSON.stringify(outputs, null, 2));
}
