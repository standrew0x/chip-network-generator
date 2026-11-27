gsap.min.js: GSAP 3.15.0, copied from the installed HyperFrames 0.9.100 vendor cache.
Original source: https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js
Copyright and license header retained in the file. License: https://gsap.com/standard-license/
Bundled locally so rendering does not depend on a CDN request.

mp4-muxer.js: mp4-muxer 5.2.2 by Vanilagy, MIT licensed.
Original source: https://www.npmjs.com/package/mp4-muxer (build/mp4-muxer.js, the
classic-script build that defines a global `Mp4Muxer`; the package ships no minified
build, so this is the unmodified readable one).
Used by src/export-video.js to wrap WebCodecs output in an MP4 container, which is what
lets the published page export video with no server behind it.

The package is marked deprecated in favour of Mediabunny. It is kept here because it is
small, has no dependencies, and exposes a plain global - Mediabunny is ESM-first and a
much larger toolkit, neither of which suits a single-file page. Revisit if a muxing bug
turns up.
