import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VERSION = '0.9.100';
export function loadEngine() {
  const scope = { console }; scope.window = scope; vm.createContext(scope);
  for (const f of ['rng.js', 'params.js', 'chips.js', 'network.js', 'anim.js'])
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), scope, { filename: f });
  return scope.CN;
}
export function findCLI() {
  if (process.env.HYPERFRAMES_CLI) return path.resolve(process.env.HYPERFRAMES_CLI);
  const caches = [process.env.npm_config_cache,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'npm-cache'), path.join(os.homedir(), '.npm')].filter(Boolean);
  const candidates = [path.join(ROOT, 'node_modules', 'hyperframes')];
  for (const cache of caches) {
    const base = path.join(cache, '_npx');
    if (fs.existsSync(base)) for (const entry of fs.readdirSync(base)) candidates.push(path.join(base, entry, 'node_modules', 'hyperframes'));
  }
  for (const pkg of candidates) try {
    const meta = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
    if (meta.version === VERSION) return path.join(pkg, meta.bin.hyperframes);
  } catch {}
  throw new Error('Renderer is not installed. Run npm run setup once, then try again.');
}
export function composition(source, params, duration) {
  const size = params.resolution === '4K UHD' ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };
  return source.replace(/data-duration="[^"]*"/g, 'data-duration="' + duration.toFixed(6) + '"')
    .replace(/data-fps="[^"]*"/g, 'data-fps="' + params.fps + '"')
    .replace(/((?:data-)?width)="\d+"/g, '$1="' + size.width + '"')
    .replace(/((?:data-)?height)="\d+"/g, '$1="' + size.height + '"')
    .replace(/content="width=\d+, height=\d+"/, 'content="width=' + size.width + ', height=' + size.height + '"');
}
