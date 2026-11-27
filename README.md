# Chip Network Generator

A browser tool that generates branching chip networks and animates them on —
traces drawing outward from a main chip, chips appearing where the traces land,
those chips sending out the next generation. Re-roll for variations, dial the
structure and colour with sliders, then render to MP4, transparent ProRes, a
PNG sequence, SVG, or an After Effects comp.

## Two ways to run it

**In a browser, nothing installed** — <https://standrew0x.github.io/chip-network-generator/>.
Every control, and every export but one: H.264 MP4 and a zipped PNG sequence both rendered in
the page itself, plus PNG, SVG and the After Effects script. A **Copy link to this network**
button puts the whole board in the URL, so a link reproduces exactly what the sender was
looking at. The page is one self-contained file: save it and it still works offline.

**Locally, for transparent ProRes** — needs Node 22+ and FFmpeg. The renderer and its Chrome
are cached on first use.

```powershell
npm run dev
```

Then open <http://localhost:8781>. On Windows, **Open Chip Network Generator.vbs** does the
same with a double-click.

## The idea

The network is a **tree**, not a scatter. One to three root chips in the middle;
each sends out traces; each trace ends on a chip; each of those sends out its
own traces, for as many generations as you ask for. A few lateral cross links
get added at the end so it reads as a network rather than a snowflake.

The animation falls straight out of that structure. Every element's start time
comes from its parent's, so the draw-on is a wave travelling along the graph —
which is what makes it look like something growing, rather than a radial
stagger that merely looks like it.

```
root appears → its traces draw → the chips they reach appear → their traces draw → ...
```

## Controls

| Group | What it changes |
| --- | --- |
| **Network** | Seed, number of main chips, generations, how many branches each chip sends out and how that falls off, fan angle, cross links |
| **Geometry** | Trace length and variation, chip sizes and falloff, position jitter, grid snap, diagonal bias, zoom |
| **Animation** | Pause per generation, trace draw time, whether long traces take longer, sibling stagger, timing randomness, how chips appear (dissolve / pop / draw / fade), easing, hold at the end |
| **Look** | Trace width, 1-bit dither and dot size, bloom, grain, black point, pad flicker |
| **Colour** | Eight palettes, plus individual pickers for background, traces, chip body, outline, pads, accent and glow — and a tint-by-generation slider |

**Re-roll seed** keeps every setting and regenerates the network.
**Randomise** scrambles the structure and animation but leaves colour alone.
**Save** stores the whole parameter set as a named preset in the browser.

Everything is derived from `(seed, params, time)` and nothing else, so the same
preset always produces the identical network — on screen and in the renderer.

## Centre-out exit

Enable **Animate out from centre** in Animation. After the build hold, the main chips disappear first, then traces erase outward and reached chips disappear in turn. **Exit speed** controls the wave; **Hold after exit** adds a clear tail. **Preview exit** jumps straight to this part. **Show all** always returns to the completed network.

## Getting video out

Choose MP4, MOV or PNG sequence under the preview and press **Render video**. A progress bar and download link appear in the page. Rendering uses a snapshot of the current settings, so you can keep editing. Enable Transparent background for MOV/PNG alpha. To export through the terminal instead, press **Save for command-line render**, then:

```powershell
npm run render
```

| Script | Output |
| --- | --- |
| `npm run render` | H.264 MP4, CRF 16, Premiere-ready |
| `npm run render:mov` | ProRes 4444 with a real alpha channel |
| `npm run render:png` | RGBA PNG sequence for AE / Nuke / Fusion |

For the alpha outputs, tick **Transparent background** in the Colour group first.

Choose **Resolution → 4K · 3840 × 2160** to export at native 4K. This applies to
video, PNG stills, SVG artboards and the AE composition. The live preview stays
lightweight. Resolution travels with saved presets and JSON files.

"Send to renderer" writes `presets/active.js` and patches `render.html`'s
`data-duration` to match the network's actual length. That second part matters:
the render CLI reads the duration out of the file rather than the live DOM, so
a script setting it at runtime is too late and every render comes out at the
placeholder length.

## Getting vectors out

**SVG** exports the finished network with traces and chips grouped by
generation — tidy layers in Illustrator or AE.

**After Effects .jsx** builds trace and chip shape layers per generation,
with an independently timed Trim Paths operator on every trace and an independently timed opacity reveal on every chip. Trace easing and arrival times match the graph. Chip reveals use fades, and raster bloom/dither remain in the video.

The v0.4 JSX was tested inside After Effects 2026. A stacking-order bug in older
exports put the package body above its inner pads; new exports restore the
details. Use File > Scripts > Run Script File to build a fresh editable comp.
For an older generated comp, open it and run `tools/Repair Legacy Chip Network.jsx`
to reorder its chip shapes without changing animation timing. The repair helper
is provided separately; its native AE run was not part of the before/after test.

## The shareable build

`web/index.html` is the front end with no server behind it — the same engine, driven
entirely in the page. `npm run build:web` inlines the nine engine files into it and wraps
the result as a complete HTML document at `docs/index.html`.

One file, no dependencies but the webfont. GitHub Pages serves `docs/`, and the identical
file can be emailed, dropped on any host, or opened from disk.

The page adapts to where it finds itself: served normally it hands over real `.mp4`, `.svg`,
`.jsx`, `.json` and `.png` files, and inside a sandboxed viewer that blocks downloads it copies
the text ones to the clipboard and shows the MP4 and PNG in the page to save by hand.

### Video and frames without a server

**Render MP4** encodes in the page with WebCodecs, and `vendor/mp4-muxer.js` wraps the result
in an MP4 container — H.264 High, the same codec the local renderer writes and the one Premiere
wants. It is frame-by-frame, not a screen recording: each frame is drawn at an exact time and
handed to the encoder with an exact timestamp, so the file is frame-accurate however slowly it
encodes. That works for the same reason the headless renderer can capture frames out of order —
`CN.drawFrame` is a pure function of `(net, params, t)`.

Encoding runs off a snapshot, so you can keep editing while it works. Expect roughly 0.7s per
1080p frame; the slow part is the supersampled dither pass, not the encoder.

**PNG sequence** runs the same frame loop and puts each frame into a zip instead of an
encoder. The zip is *stored*, not deflated — PNG is already compressed, so deflating it again
costs time and saves nothing, and store-only keeps the whole zip writer down to a few headers
and a CRC with no dependency. Frames are held as Blobs and only assembled at the end, so the
browser can keep them backed by disk rather than in memory. Expect it to be slower than the
MP4: PNG-encoding a frame full of dither noise costs more than encoding it to H.264.

Unlike the MP4, the sequence keeps alpha, so **Transparent background** works with it.

One thing still needs `npm run render`: **transparent ProRes 4444**. H.264 has no alpha
channel at all, so with **Transparent background** on the MP4 falls back to the background
colour and the page says so. For transparent *video* rather than transparent frames, the
local renderer is still the answer.

A stored zip addresses its entries with 32-bit offsets, so the archive has to stay under 4 GB.
The export stops with a message rather than writing a corrupt file if a sequence gets there.

The encode yields between frames through a `MessageChannel` rather than
`requestAnimationFrame`. rAF stops firing whenever the page is not being composited — a
background tab, a minimised window, an embedded pane — which stalls a long encode indefinitely.
This is not theoretical; it is how the first version of this failed.

Edit `web/index.html`, never `docs/index.html` — the latter is generated and overwritten.

`docs/preview.png` is the social card image, committed rather than generated — the build
only emits the `og:image` tag when that file exists, so the metadata never promises a
picture that is not there. It is a 1200×630 export of the `Single hub` starter at the end
of growth, made with the page's own renderer.

## How it fits together

| File | Does |
| --- | --- |
| `src/params.js` | The schema. The panel is generated from it; a preset is a snapshot of it. Add a control here and it appears in the UI with no other change. |
| `src/network.js` | Grows the tree, routes each edge, adds cross links |
| `src/chips.js` | Turns a node into geometry — via, small part, or pin-grid package, by size |
| `src/anim.js` | Walks the tree assigning start times |
| `src/render.js` | Draws one frame |
| `src/look.js` | Bloom → grain → dither → composite |
| `src/ui.js` | Panel, transport, presets, export buttons |
| `src/export-svg.js`, `src/export-ae.js` | Vector exports |
| `render.html` | The headless composition the renderer drives |
| `tools/server.mjs` | Dev server, plus the `POST /preset` bridge |
| `web/index.html` | The server-free front end, source of the published page |
| `tools/build-web.mjs` | Inlines and wraps that into `docs/index.html` |
| `src/export-video.js` | WebCodecs encode and MP4 muxing, for the in-page render |
| `src/export-frames.js` | Stored-zip writer and the in-page PNG sequence |

## Two things that look like bugs and are not

**Never dither the background.** Content is drawn on transparent, dithered, and
only then composited over the background colour. A dark-but-nonzero background
is otherwise signal in its own right, and the bloom lifts it just far enough to
clear the black point in the lowest Bayer cells — which fills the entire empty
frame with a regular grid of dots.

**Tint the glow by multiplying, not replacing.** Replacing the blur's colour
sets every blurred pixel to full brightness, so the haze between traces clears
the black point and you get the same all-over dot grid by a different route.

## Status

Verified on a Windows machine: the app and all 45 controls, palettes, seed re-roll, presets,
the preset→render bridge, MP4 render (183 frames, 6.10s, H.264), transparent ProRes 4444
render (alpha confirmed 97.4% clear), SVG export (valid XML, 96 paths), and the published
page including the link roundtrip.

The v0.4 After Effects script was run in After Effects 2026. The legacy repair helper in
`tools/` was not part of that test.

```powershell
npm test
```

## License

MIT — see [LICENSE](LICENSE). Use it, change it, ship it in commercial work; just
keep the copyright notice. The bundled `vendor/gsap.min.js` is GreenSock's and keeps its
own terms; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
