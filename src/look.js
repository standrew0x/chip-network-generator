/* The look pass: bloom -> grain -> ordered dither -> downsample.

   Order matters. Glow goes in BEFORE the threshold so the halo is itself made
   of dots rather than a smooth smear laid over a dithered picture, and the
   dither runs at supersampled size so the downsample averages the dots into
   apparent tones. */
window.CN = window.CN || {};

(function () {
  var M = [
     0, 32,  8, 40,  2, 34, 10, 42,   48, 16, 56, 24, 50, 18, 58, 26,
    12, 44,  4, 36, 14, 46,  6, 38,   60, 28, 52, 20, 62, 30, 54, 22,
     3, 35, 11, 43,  1, 33,  9, 41,   51, 19, 59, 27, 49, 17, 57, 25,
    15, 47,  7, 39, 13, 45,  5, 37,   63, 31, 55, 23, 61, 29, 53, 21
  ];
  var BAYER = new Float32Array(64);
  for (var i = 0; i < 64; i++) BAYER[i] = (M[i] + 0.5) / 64;

  var hi = null, hctx = null, b1 = null, b1c = null, noise = null;
  var curW = 0, curH = 0, curS = 0;

  function makeNoise(size, seed) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var img = g.createImageData(size, size);
    var rnd = CN.mulberry32(seed);
    for (var i = 0; i < size * size; i++) {
      var v = (rnd() * 255) | 0;
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  CN.ensureBuffers = function (W, H, S) {
    if (curW === W && curH === H && curS === S) return;
    curW = W; curH = H; curS = S;
    hi = document.createElement('canvas'); hi.width = W * S; hi.height = H * S;
    hctx = hi.getContext('2d', { willReadFrequently: true });
    b1 = document.createElement('canvas');
    b1.width = Math.max(1, (W * S) >> 2); b1.height = Math.max(1, (H * S) >> 2);
    b1c = b1.getContext('2d');
    if (!noise) noise = makeNoise(256, 1234567);
  };

  CN.drawFrame = function (out, net, P, t, S) {
    var W = out.width, H = out.height;
    S = S || 1;
    CN.ensureBuffers(W, H, S);
    CN.render(hctx, net, P, t, W * S, H * S);
    post(out, P, Math.round(t * (P.fps || 30)), S);
  };

  function post(out, P, frame, S) {
    var W = hi.width, H = hi.height;
    var bw = b1.width, bh = b1.height;

    /* --- bloom, tinted to the glow colour --- */
    if (P.bloom > 0) {
      b1c.setTransform(1, 0, 0, 1, 0, 0);
      b1c.globalCompositeOperation = 'source-over';
      b1c.globalAlpha = 1;
      b1c.clearRect(0, 0, bw, bh);
      b1c.filter = 'blur(' + P.bloomRadius + 'px)';
      b1c.drawImage(hi, 0, 0, bw, bh);
      b1c.filter = 'none';
      /* Tint by MULTIPLYING, not by replacing the colour. Replacing it (a
         source-in fill) sets every blurred pixel to full brightness, so the
         haze between traces clears the dither's black point and the whole
         frame fills with grey dots. Multiply keeps the blur's falloff; the
         destination-in pass puts back the alpha that multiply flattens. */
      b1c.globalCompositeOperation = 'multiply';
      b1c.fillStyle = P.cGlow;
      b1c.fillRect(0, 0, bw, bh);
      b1c.globalCompositeOperation = 'destination-in';
      b1c.filter = 'blur(' + P.bloomRadius + 'px)';
      b1c.drawImage(hi, 0, 0, bw, bh);
      b1c.filter = 'none';
      b1c.globalCompositeOperation = 'source-over';

      hctx.globalCompositeOperation = 'lighter';
      hctx.globalAlpha = Math.min(1, P.bloom);
      hctx.drawImage(b1, 0, 0, W, H);
      if (P.bloom > 1) { hctx.globalAlpha = P.bloom - 1; hctx.drawImage(b1, 0, 0, W, H); }
      hctx.globalAlpha = 1;
      hctx.globalCompositeOperation = 'source-over';
    }

    /* --- grain, before the threshold so it perturbs the dither itself --- */
    if (P.grain > 0 && P.dither) {
      hctx.globalCompositeOperation = 'lighter';
      hctx.globalAlpha = P.grain;
      var ox = (CN.hash2(frame, 1) * 256) | 0, oy = (CN.hash2(frame, 2) * 256) | 0;
      hctx.fillStyle = hctx.createPattern(noise, 'repeat');
      hctx.translate(-ox, -oy);
      hctx.fillRect(ox, oy, W + 256, H + 256);
      hctx.setTransform(1, 0, 0, 1, 0, 0);
      hctx.globalAlpha = 1;
      hctx.globalCompositeOperation = 'source-over';
    }

    /* --- ordered dither, per channel, alpha included --- */
    if (P.dither) {
      var DSH = (Math.round(Math.log(S) / Math.LN2)) + (P.ditherScale - 1);
      if (DSH < 0) DSH = 0;
      var black = P.black || 0;
      /* The content layer is always transparent now, so alpha is always part
         of the threshold - that is what gives the dither its hard edges. */
      var alphaToo = true;
      var img = hctx.getImageData(0, 0, W, H);
      var d = img.data;
      for (var y = 0; y < H; y++) {
        var row = ((y >> DSH) & 7) << 3;
        var idx = y * W * 4;
        for (var x = 0; x < W; x++, idx += 4) {
          var a = d[idx + 3];
          if (a === 0) continue;
          var th = BAYER[row + ((x >> DSH) & 7)];
          var r = d[idx], g = d[idx + 1], b = d[idx + 2];
          /* Threshold the pixel's INTENSITY and keep its hue, rather than
             thresholding each channel. Per-channel would snap every colour to
             one of eight primaries and throw the palette away; this way a
             pixel is either its own colour at full strength, or nothing. */
          var m = r > g ? (r > b ? r : b) : (g > b ? g : b);
          if (m === 0 || (m / 255 - black) <= th) {
            d[idx] = 0; d[idx + 1] = 0; d[idx + 2] = 0;
            if (alphaToo) d[idx + 3] = 0;
          } else {
            var k = 255 / m;
            d[idx] = r * k; d[idx + 1] = g * k; d[idx + 2] = b * k;
            if (alphaToo) d[idx + 3] = (a / 255 - black) > th ? 255 : 0;
          }
        }
      }
      hctx.putImageData(img, 0, 0);
    }

    /* --- background, then downsample the dithered content over it --- */
    var octx = out.getContext('2d');
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalAlpha = 1;
    octx.globalCompositeOperation = 'source-over';
    octx.clearRect(0, 0, out.width, out.height);
    if (!P.transparent) {
      octx.fillStyle = P.cBg;
      octx.fillRect(0, 0, out.width, out.height);
    }
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(hi, 0, 0, out.width, out.height);
  }
})();
