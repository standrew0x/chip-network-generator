# Third-party notices

The MIT grant in [LICENSE](LICENSE) covers this project's own code. Code bundled
here that belongs to someone else is listed below and keeps its own terms.

## vendor/gsap.min.js

GSAP 3.15.0 — Copyright 2026 GreenSock. All rights reserved.
Subject to the terms at <https://gsap.com/standard-license/>.
Author: Jack Doyle.

Bundled locally so that rendering does not depend on a CDN request. See
[vendor/SOURCE.md](vendor/SOURCE.md) for where the file came from.

It is used only by `render.html`, the headless composition the local video
renderer drives. The published page at `docs/index.html` does not load it.
