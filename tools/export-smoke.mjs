/* Exercises the local render API, including its job snapshot and download link. */
import { loadEngine } from './runtime.mjs';
const CN = loadEngine();
const params = { ...CN.defaults(), seed: 714, roots: 1, depth: 1, branchRoot: 4,
  stubs: 0, chipDur: .08, edgeDur: .12, hop: 0, sibStagger: 0,
  busStagger: 0, timeJitter: 0, holdEnd: .1, transparent: true };
const base = 'http://localhost:8781';
for (const format of ['mov', 'png-sequence']) {
  const res = await fetch(base + '/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ params, format }) });
  let job = await res.json(); if (!res.ok) throw new Error(JSON.stringify(job));
  const started = Date.now(); let previous = '';
  while (job.state === 'rendering') {
    if (Date.now() - started > 180000) throw new Error('Render exceeded smoke-test timeout: ' + job.id);
    if (job.message !== previous) { console.log(format + ': ' + job.percent + '% ' + job.message); previous = job.message; }
    await new Promise(resolve => setTimeout(resolve, 1000));
    job = await (await fetch(base + '/api/render/' + job.id)).json();
  }
  if (job.state !== 'complete') throw new Error(JSON.stringify(job));
  const download = await fetch(base + job.file, { method: 'HEAD' });
  if (!download.ok) throw new Error('Download link failed');
  console.log(JSON.stringify(job));
}
