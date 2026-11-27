/* Video export with no server behind it.
 *
 * WebCodecs encodes the frames; mp4-muxer wraps them in an MP4 container. The
 * result is H.264 in an .mp4 - the same thing the local renderer produces, and
 * what Premiere wants - built entirely in the page.
 *
 * This is frame-by-frame, not a screen recording: every frame is drawn at an
 * exact time and handed to the encoder with an exact timestamp, so the output
 * is frame-accurate however slowly it encodes. That works because CN.drawFrame
 * is a pure function of (net, params, t), the same property that lets the
 * headless renderer capture frames out of order.
 *
 * The one thing this cannot do is alpha: H.264 has no alpha channel. Transparent
 * output still needs the local renderer and its ProRes 4444 path.
 */
window.CN = window.CN || {};

(function () {
  /* H.264 rejects a configure() whose level is too low for the frame size, and
     the supported profile/level set differs per machine because it often comes
     from the GPU. So probe a list and take the first that works. */
  var CANDIDATES = [
    { codec: 'avc1.640034', label: 'H.264 High 5.2' },
    { codec: 'avc1.640033', label: 'H.264 High 5.1' },
    { codec: 'avc1.64002A', label: 'H.264 High 4.2' },
    { codec: 'avc1.640028', label: 'H.264 High 4.0' },
    { codec: 'avc1.4D4028', label: 'H.264 Main 4.0' },
    { codec: 'avc1.42E028', label: 'H.264 Baseline 4.0' }
  ];

  CN.videoSupport = function () {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      return { ok: false, why: 'This browser has no WebCodecs video encoder.' };
    }
    if (typeof Mp4Muxer === 'undefined') {
      return { ok: false, why: 'The MP4 muxer did not load.' };
    }
    return { ok: true };
  };

  /* Ordered dithering is close to worst case for H.264 - every frame is full
     of hard single-pixel edges - so this is deliberately generous. */
  function bitrateFor(w, h, fps) {
    return Math.min(90e6, Math.round(w * h * fps * 0.32));
  }

  function pickConfig(width, height, fps) {
    var bitrate = bitrateFor(width, height, fps);
    var chain = Promise.resolve(null);
    CANDIDATES.forEach(function (c) {
      chain = chain.then(function (found) {
        if (found) return found;
        var cfg = {
          codec: c.codec, width: width, height: height,
          bitrate: bitrate, framerate: fps,
          avc: { format: 'avc' }, latencyMode: 'quality'
        };
        return VideoEncoder.isConfigSupported(cfg).then(function (r) {
          return r && r.supported ? { config: cfg, label: c.label } : null;
        }, function () { return null; });
      });
    });
    return chain;
  }

  /* Yield to the event loop between frames so the page stays responsive and
     can report progress.
     NOT requestAnimationFrame: it stops firing whenever the page is not being
     composited - a background tab, a minimised window, an embedded pane - which
     would stall a long encode indefinitely. A MessageChannel task is not
     throttled that way, so the encode runs to the end wherever it is. */
  var channel = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
  var waiting = [];
  if (channel) {
    channel.port1.onmessage = function () {
      var queued = waiting;
      waiting = [];
      for (var i = 0; i < queued.length; i++) queued[i]();
    };
  }

  function nextTick() {
    if (!channel) return new Promise(function (r) { setTimeout(r, 0); });
    return new Promise(function (resolve) {
      waiting.push(resolve);
      channel.port2.postMessage(0);
    });
  }

  /* shared with the PNG sequence export, which has the same problem */
  CN.yieldTick = nextTick;

  /* Keep the encoder fed but not swamped: a deep queue at 4K will exhaust
     memory long before it finishes. */
  function drain(encoder, limit) {
    if (encoder.encodeQueueSize <= limit) return Promise.resolve();
    return new Promise(function (resolve) {
      (function wait() {
        if (encoder.encodeQueueSize <= limit) { resolve(); return; }
        setTimeout(wait, 8);
      })();
    });
  }

  /* opts: { net, params, onProgress(done, total, stage), cancelled() }
     resolves to { blob, frames, label, seconds } */
  CN.encodeVideo = function (opts) {
    var support = CN.videoSupport();
    if (!support.ok) return Promise.reject(new Error(support.why));

    var net = opts.net;
    var P = opts.params;
    /* MP4 carries no alpha, so a transparent board would encode as a black
       rectangle. Use the background colour instead and let the caller say so. */
    var PV = Object.create(null);
    Object.keys(P).forEach(function (k) { PV[k] = P[k]; });
    PV.transparent = false;

    var size = CN.outputSize(PV);
    var fps = Math.max(1, Math.round(PV.fps));
    var frames = Math.max(1, Math.round(net.duration * fps));
    var report = opts.onProgress || function () {};
    var cancelled = opts.cancelled || function () { return false; };
    var started = Date.now();

    return pickConfig(size.width, size.height, fps).then(function (chosen) {
      if (!chosen) {
        throw new Error('No H.264 encoder on this machine accepts '
          + size.width + '×' + size.height + '.');
      }

      var muxer = new Mp4Muxer.Muxer({
        target: new Mp4Muxer.ArrayBufferTarget(),
        video: { codec: 'avc', width: size.width, height: size.height, frameRate: fps },
        fastStart: 'in-memory'
      });

      var failed = null;
      var encoder = new VideoEncoder({
        output: function (chunk, meta) {
          try { muxer.addVideoChunk(chunk, meta); } catch (e) { failed = failed || e; }
        },
        error: function (e) { failed = failed || e; }
      });
      encoder.configure(chosen.config);

      var canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;

      var keyEvery = fps * 2;
      var i = 0;

      function step() {
        if (failed) return Promise.reject(failed);
        if (cancelled()) {
          try { encoder.close(); } catch (e) {}
          var stop = new Error('cancelled');
          stop.cancelled = true;
          return Promise.reject(stop);
        }
        if (i >= frames) return Promise.resolve();

        CN.drawFrame(canvas, net, PV, i / fps, size.supersample);
        var frame = new VideoFrame(canvas, {
          timestamp: Math.round(i * 1e6 / fps),
          duration: Math.round(1e6 / fps)
        });
        try {
          encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
        } finally {
          frame.close();
        }
        i++;

        report(i, frames, 'encoding');
        return drain(encoder, 6).then(nextTick).then(step);
      }

      return step().then(function () {
        report(frames, frames, 'finishing');
        return encoder.flush();
      }).then(function () {
        if (failed) throw failed;
        encoder.close();
        muxer.finalize();
        return {
          blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }),
          frames: frames,
          label: chosen.label,
          seconds: (Date.now() - started) / 1000,
          usedBackground: P.transparent
        };
      }, function (err) {
        try { encoder.close(); } catch (e) {}
        throw err;
      });
    });
  };
})();
