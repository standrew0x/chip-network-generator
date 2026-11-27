/* PNG sequence export, zipped in the page.
 *
 * Stored, not deflated. PNG is already compressed, so deflating it again buys
 * nothing and costs a lot of time per frame - and store-only means the whole
 * zip writer is a few headers and a CRC, with no dependency.
 *
 * Frames are kept as Blobs rather than ArrayBuffers and handed to the Blob
 * constructor at the end. The browser can keep those backed by disk, so a
 * 300-frame 1080p sequence does not have to sit in memory all at once.
 */
window.CN = window.CN || {};

(function () {
  var CRC_TABLE = null;

  function crcTable() {
    if (CRC_TABLE) return CRC_TABLE;
    CRC_TABLE = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      CRC_TABLE[n] = c >>> 0;
    }
    return CRC_TABLE;
  }

  function crc32(bytes) {
    var table = crcTable(), c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /* DOS date/time, which is all a plain zip entry records */
  function dosStamp(d) {
    return {
      time: ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff,
      date: (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff
    };
  }

  function writer(size) {
    var buf = new Uint8Array(size), at = 0;
    return {
      u16: function (v) { buf[at++] = v & 0xff; buf[at++] = (v >>> 8) & 0xff; return this; },
      u32: function (v) {
        buf[at++] = v & 0xff; buf[at++] = (v >>> 8) & 0xff;
        buf[at++] = (v >>> 16) & 0xff; buf[at++] = (v >>> 24) & 0xff; return this;
      },
      bytes: function (b) { buf.set(b, at); at += b.length; return this; },
      done: function () { return buf; }
    };
  }

  function nameBytes(name) {
    var out = new Uint8Array(name.length);
    for (var i = 0; i < name.length; i++) out[i] = name.charCodeAt(i) & 0x7f;
    return out;
  }

  function Zip() {
    this.parts = [];
    this.entries = [];
    this.offset = 0;
    this.stamp = dosStamp(new Date());
  }

  Zip.prototype.add = function (name, blob, bytes) {
    var nb = nameBytes(name);
    var crc = crc32(bytes);
    var size = bytes.length;

    var head = writer(30 + nb.length);
    head.u32(0x04034b50).u16(20).u16(0).u16(0)
      .u16(this.stamp.time).u16(this.stamp.date)
      .u32(crc).u32(size).u32(size)
      .u16(nb.length).u16(0).bytes(nb);

    this.parts.push(head.done(), blob);
    this.entries.push({ nb: nb, crc: crc, size: size, offset: this.offset });
    this.offset += 30 + nb.length + size;
  };

  Zip.prototype.finish = function () {
    var cdSize = 0, i;
    for (i = 0; i < this.entries.length; i++) cdSize += 46 + this.entries[i].nb.length;

    var cd = writer(cdSize + 22);
    for (i = 0; i < this.entries.length; i++) {
      var e = this.entries[i];
      cd.u32(0x02014b50).u16(20).u16(20).u16(0).u16(0)
        .u16(this.stamp.time).u16(this.stamp.date)
        .u32(e.crc).u32(e.size).u32(e.size)
        .u16(e.nb.length).u16(0).u16(0)
        .u16(0).u16(0).u32(0)
        .u32(e.offset).bytes(e.nb);
    }
    cd.u32(0x06054b50).u16(0).u16(0)
      .u16(this.entries.length).u16(this.entries.length)
      .u32(cdSize).u32(this.offset).u16(0);

    this.parts.push(cd.done());
    return new Blob(this.parts, { type: 'application/zip' });
  };

  /* A stored zip addresses offsets with 32 bits, so the archive has to stay
     under 4 GB. Zip64 would lift that, and is not worth carrying here. */
  var LIMIT = 4 * 1024 * 1024 * 1024 - 64 * 1024 * 1024;

  function nextTick() {
    return CN.yieldTick ? CN.yieldTick() : new Promise(function (r) { setTimeout(r, 0); });
  }

  /* opts: { net, params, onProgress(done, total, stage), cancelled() }
     resolves to { blob, frames, bytes, seconds } */
  CN.encodePngSequence = function (opts) {
    var net = opts.net, P = opts.params;
    var size = CN.outputSize(P);
    var fps = Math.max(1, Math.round(P.fps));
    var frames = Math.max(1, Math.round(net.duration * fps));
    var report = opts.onProgress || function () {};
    var cancelled = opts.cancelled || function () { return false; };
    var started = Date.now();

    var canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;

    var zip = new Zip();
    var pad = String(frames).length < 4 ? 4 : String(frames).length;
    var i = 0;

    function name(n) {
      var s = String(n + 1);
      while (s.length < pad) s = '0' + s;
      return 'chip-network-' + P.seed + '/frame-' + s + '.png';
    }

    function step() {
      if (cancelled()) {
        var stop = new Error('cancelled');
        stop.cancelled = true;
        return Promise.reject(stop);
      }
      if (i >= frames) return Promise.resolve();
      if (zip.offset > LIMIT) {
        return Promise.reject(new Error('The sequence passed 4 GB at frame ' + i
          + '. Render fewer frames, or use the MP4.'));
      }

      CN.drawFrame(canvas, net, P, i / fps, size.supersample);

      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error('The browser would not produce a PNG for frame ' + i)); return; }
          blob.arrayBuffer().then(function (ab) {
            zip.add(name(i), blob, new Uint8Array(ab));
            i++;
            report(i, frames, 'rendering');
            resolve();
          }, reject);
        }, 'image/png');
      }).then(nextTick).then(step);
    }

    return step().then(function () {
      report(frames, frames, 'zipping');
      return nextTick();
    }).then(function () {
      var blob = zip.finish();
      return {
        blob: blob,
        frames: frames,
        bytes: blob.size,
        seconds: (Date.now() - started) / 1000
      };
    });
  };
})();
