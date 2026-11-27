import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { ROOT, loadEngine, findCLI, composition } from './runtime.mjs';
import { zipFolder } from './zip.mjs';
const PORT = Number(process.env.PORT || 8781), engine = loadEngine();
const CACHE = path.join(ROOT, 'cache', 'render-jobs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.zip': 'application/zip' };
const jobs = new Map(); let active = null;
function json(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
function parameters(payload) {
  const params = engine.normalize(payload.params), net = engine.buildNetwork(params); engine.timeNetwork(net, params);
  return { params, duration: net.duration };
}
function writePreset(payload) {
  const { params, duration } = parameters(payload);
  fs.mkdirSync(path.join(ROOT, 'presets'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'presets', 'active.js'), 'window.PRESET = ' + JSON.stringify(params, null, 2) + ';\n');
  const file = path.join(ROOT, 'render.html'); fs.writeFileSync(file, composition(fs.readFileSync(file, 'utf8'), params, duration));
  return { duration, fps: params.fps };
}
function startRender(payload) {
  if (active) throw Object.assign(new Error('A render is already running. You can keep editing while it finishes.'), { status: 409 });
  const cli = findCLI(), { params, duration } = parameters(payload);
  const format = ['mp4', 'mov', 'png-sequence'].includes(payload.format) ? payload.format : 'mp4';
  if (format === 'mp4') params.transparent = false;
  const id = new Date().toISOString().replace(/[-:.TZ]/g, '') + '-' + randomUUID().slice(0, 6), folder = path.join(CACHE, id);
  fs.mkdirSync(path.join(folder, 'presets'), { recursive: true });
  for (const name of ['src', 'vendor']) fs.cpSync(path.join(ROOT, name), path.join(folder, name), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'hyperframes.json'), path.join(folder, 'hyperframes.json'));
  fs.writeFileSync(path.join(folder, 'presets', 'active.js'), 'window.PRESET = ' + JSON.stringify(params) + ';\n');
  fs.writeFileSync(path.join(folder, 'index.html'), composition(fs.readFileSync(path.join(ROOT, 'render.html'), 'utf8'), params, duration));
  const size = engine.outputSize(params);
  const name = 'chip-network_' + params.seed + '_' + size.width + 'x' + size.height + '_' + id;
  const dest = path.join(ROOT, 'renders', name + (format === 'png-sequence' ? '_frames' : '.' + format));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const job = { id, format, seed: params.seed, width: size.width, height: size.height, state: 'rendering', percent: 0, message: 'Starting renderer…', duration, fps: params.fps, created: new Date().toISOString() };
  jobs.set(id, job); active = id;
  const log = fs.createWriteStream(path.join(folder, 'render.log'));
  fs.writeFileSync(path.join(folder, 'request.json'), JSON.stringify({ params, duration, format }, null, 2));
  function persist() { fs.writeFileSync(path.join(folder, 'job.json'), JSON.stringify(job, null, 2)); } persist();
  const child = spawn(process.execPath, [cli, 'render', folder, '--format', format, '--fps', String(params.fps), '--workers', '2', '--output', dest], { cwd: folder, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const partial = { out: '', err: '' };
  function collect(stream, chunk) {
    log.write(chunk); partial[stream] += chunk.toString(); const lines = partial[stream].split(/\r?\n/); partial[stream] = lines.pop();
    for (const line of lines) { const match = line.match(/@hf-progress\s+(\{.*\})/); if (match) try {
      const p = JSON.parse(match[1]); job.percent = p.pct || 0; job.message = p.code === 'capture' ? 'Drawing frame ' + p.done + ' of ' + p.total : String(p.code || 'Rendering');
    } catch {} }
  }
  child.stdout.on('data', chunk => collect('out', chunk));
  child.stderr.on('data', chunk => collect('err', chunk));
  let settled = false;
  function finish(error) {
    if (settled) return; settled = true; log.end(); active = null;
    try {
      if (error) throw error;
      if (format === 'png-sequence') { zipFolder(dest, dest + '.zip'); job.file = '/renders/' + path.basename(dest) + '.zip'; }
      else { if (!fs.statSync(dest).size) throw new Error('Renderer returned an empty file.'); job.file = '/renders/' + path.basename(dest); }
      job.state = 'complete'; job.percent = 100; job.message = 'Ready to download';
    } catch (err) { job.state = 'failed'; job.message = err.message; job.log = '/cache/render-jobs/' + id + '/render.log'; }
    persist();
  }
  child.once('error', finish); child.once('close', code => finish(code === 0 ? null : new Error('Renderer exited with code ' + code + '. Open the render log for details.')));
  return job;
}
async function bodyOf(req) {
  let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 256 * 1024) throw Object.assign(new Error('Preset too large'), { status: 413 }); }
  try { return JSON.parse(body); } catch { throw Object.assign(new Error('Invalid preset JSON'), { status: 400 }); }
}
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1:' + PORT);
    if (req.method === 'POST') {
      if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return json(res, 403, { error: 'Open the generator on this local server to export.' });
      const payload = await bodyOf(req);
      if (url.pathname === '/preset') return json(res, 200, writePreset(payload));
      if (url.pathname === '/api/render') return json(res, 202, startRender(payload));
      return json(res, 404, { error: 'Unknown action' });
    }
    if (url.pathname.startsWith('/api/render/')) {
      const id = url.pathname.slice('/api/render/'.length);
      if (!/^[\d]+-[a-f\d]{6}$/.test(id)) return json(res, 404, { error: 'Unknown render' });
      let job = jobs.get(id);
      if (!job && fs.existsSync(path.join(CACHE, id, 'job.json'))) { job = JSON.parse(fs.readFileSync(path.join(CACHE, id, 'job.json'), 'utf8')); if (job.state === 'rendering') { job.state = 'failed'; job.message = 'Server restarted during this render. Export again to retry.'; } }
      return json(res, job ? 200 : 404, job || { error: 'Unknown render' });
    }
    const rel = decodeURIComponent(url.pathname), file = path.resolve(ROOT, '.' + (rel === '/' ? '/index.html' : rel));
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', ...(url.searchParams.has('download') ? { 'Content-Disposition': 'attachment; filename="' + path.basename(file).replace(/"/g, '') + '"' } : {}) });
    fs.createReadStream(file).pipe(res);
  } catch (err) { json(res, err.status || 500, { error: err.message }); }
}).listen(PORT, '127.0.0.1', () => console.log('Chip Network Generator: http://localhost:' + PORT));
