/* Build the shareable page.
 *
 * `web/index.html` is a fragment: no doctype, no <head>, and nine <script src>
 * tags pointing at the engine, because that is the shape the Claude artifact
 * viewer wants. A web host wants the opposite - one complete document that
 * carries its own charset, viewport and social tags, and that keeps working
 * when it is emailed or opened off a USB stick.
 *
 * So this inlines the engine and wraps the fragment, writing docs/index.html.
 * docs/ is what GitHub Pages serves; the result is also the file to send to
 * one person, since it has no dependencies left but the webfont.
 *
 *   node tools/build-web.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://standrew0x.github.io/chip-network-generator/';
const DESC = 'Generate branching circuit-board networks and animate them drawing on. '
  + 'Exports H.264 MP4 and zipped PNG frames from the page itself, plus SVG and an After '
  + 'Effects comp with Trim Paths already keyframed.';

let body = readFileSync(join(root, 'web/index.html'), 'utf8').replace(/\r\n/g, '\n');

/* title and the viewer-only meta belong in the <head> we are about to build */
const title = (body.match(/<title>([^<]*)<\/title>/) || [, 'Chip Network Generator'])[1];
body = body
  .replace(/<title>[^<]*<\/title>\n?/, '')
  .replace(/<meta name="claude:[^>]*>\n?/g, '');

/* inline the engine and its one vendored library, in load order */
const EXPECTED = 12;
let inlined = 0;
body = body.replace(/<script src="((?:src|vendor)\/[\w.-]+\.js)"><\/script>/g, (_, rel) => {
  const code = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
  if (code.includes('</script>')) throw new Error(rel + ' contains a literal </script>');
  inlined++;
  return '<script>\n/* ' + rel + ' */\n' + code.trim() + '\n</script>';
});
if (inlined !== EXPECTED) throw new Error('expected ' + EXPECTED + ' scripts, inlined ' + inlined);
if (/<script src="(src|vendor)\//.test(body)) throw new Error('a script was left external');

/* only claim a social preview once the image is actually there */
const poster = existsSync(join(root, 'docs/preview.png'))
  ? `<meta property="og:image" content="${SITE}preview.png">
<meta name="twitter:card" content="summary_large_image">`
  : '<meta name="twitter:card" content="summary">';

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${DESC}">
<meta name="color-scheme" content="light dark">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${DESC}">
<meta property="og:url" content="${SITE}">
${poster}
${body.slice(0, body.indexOf('<style>')).trim()}
${body.slice(body.indexOf('<style>'), body.indexOf('</style>') + 8)}
</head>
<body>
${body.slice(body.indexOf('</style>') + 8).trim()}
</body>
</html>
`;

mkdirSync(join(root, 'docs'), { recursive: true });
writeFileSync(join(root, 'docs/index.html'), page);
console.log('docs/index.html  ' + (page.length / 1024).toFixed(1) + ' KB, '
  + inlined + ' engine files inlined');
