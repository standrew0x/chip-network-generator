/* Control panel, transport and exports. The panel is generated from
   CN.SCHEMA, so adding a control there is the only edit needed to expose it. */
(function () {
  var P = CN.defaults();
  try { P = CN.normalize(JSON.parse(localStorage.getItem('cn.current.v2'))); } catch (e) {}
  var net = null, t = 0, playing = false, hq = false, dirty = true, showingAll = true;
  var stage = document.getElementById('stage');
  var scrub = document.getElementById('scrub');
  var timeEl = document.getElementById('time');
  var statsEl = document.getElementById('stats');

  var STRUCT = {}, TEMP = {};
  CN.STRUCTURAL.forEach(function (k) { STRUCT[k] = 1; });
  CN.TEMPORAL.forEach(function (k) { TEMP[k] = 1; });

  /* ---------- model ---------- */
  function rebuild() {
    net = CN.buildNetwork(P);
    CN.timeNetwork(net, P);
    showingAll = !playing;
    t = playing ? 0 : net.build;
    syncScrub();
    stats();
    dirty = true;
  }
  function retime() {
    if (!net) return rebuild();
    CN.timeNetwork(net, P);
    if (showingAll) t = net.build;
    syncScrub();
    stats();
    dirty = true;
  }
  function stats() {
    document.getElementById('exitPreview').disabled = !P.animateOut;
    statsEl.textContent = net.nodes.length + ' chips · ' + net.edges.length +
      ' traces · ' + net.duration.toFixed(2) + 's · ' +
      Math.ceil(net.duration * P.fps) + ' frames' + (net.limited ? ' · 600-chip limit reached' : '');
  }
  function syncScrub() {
    if (t > net.duration) t = net.duration;
    scrub.value = String(Math.round((t / Math.max(0.001, net.duration)) * 1000));
    timeEl.textContent = t.toFixed(2) + ' / ' + net.duration.toFixed(2) + ' s';
    document.getElementById('phase').textContent = t < net.build ? 'Build' :
      (P.animateOut && t >= net.exitEnd ? 'Clear' : P.animateOut && t >= net.exitStart ? 'Exit' : 'Hold');
  }

  function setParam(key, value) {
    P[key] = value;
    if (STRUCT[key]) rebuild();
    else if (TEMP[key]) retime();
    else { dirty = true; if (key === 'fps') stats(); }
    if (key === 'resolution') syncOutput();
    remember();
  }
  function remember() { try { localStorage.setItem('cn.current.v2', JSON.stringify(P)); } catch (e) {} }
  function stop() { playing = false; document.getElementById('play').textContent = 'Play'; }

  /* ---------- panel ---------- */
  var controls = {};

  function mkRow(item) {
    var row = document.createElement('div');
    row.className = 'row';
    var lab = document.createElement('label');
    lab.htmlFor = 'c_' + item.key;
    lab.textContent = item.label || item.key;
    var val = document.createElement('span');
    val.className = 'val';

    if (item.type === 'bool') {
      row.className = 'chk';
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = !!P[item.key];
      cb.id = 'c_' + item.key;
      cb.onchange = function () { setParam(item.key, cb.checked); };
      lab.htmlFor = cb.id;
      row.appendChild(cb); row.appendChild(lab);
      controls[item.key] = function () { cb.checked = !!P[item.key]; };
      return row;
    }

    if (item.type === 'enum') {
      row.appendChild(lab);
      var sel = document.createElement('select');
      sel.id = 'c_' + item.key;
      item.options.forEach(function (o) {
        var op = document.createElement('option');
        op.value = o; op.textContent = o;
        sel.appendChild(op);
      });
      sel.value = P[item.key];
      sel.onchange = function () { setParam(item.key, sel.value); };
      row.appendChild(sel);
      controls[item.key] = function () { sel.value = P[item.key]; };
      return row;
    }

    if (item.type === 'palette') {
      row.appendChild(lab);
      var ps = document.createElement('select');
      ps.id = 'c_' + item.key;
      Object.keys(CN.PALETTES).forEach(function (name) {
        var op = document.createElement('option');
        op.value = name; op.textContent = name;
        ps.appendChild(op);
      });
      ps.value = P[item.key];
      ps.onchange = function () {
        P.palette = ps.value;
        var pal = CN.PALETTES[ps.value];
        for (var k in pal) P[k] = pal[k];
        refreshAll();
        remember();
        dirty = true;
      };
      row.appendChild(ps);
      controls[item.key] = function () { ps.value = P[item.key]; };
      return row;
    }

    if (item.type === 'color') {
      row.className = 'row inline';
      row.appendChild(lab);
      var ci = document.createElement('input');
      ci.id = 'c_' + item.key;
      ci.type = 'color'; ci.value = P[item.key];
      ci.oninput = function () { setParam(item.key, ci.value); };
      row.appendChild(ci);
      controls[item.key] = function () { ci.value = P[item.key]; };
      return row;
    }

    if (item.key === 'seed') {
      row.appendChild(lab);
      var seedInput = document.createElement('input');
      seedInput.type = 'number'; seedInput.id = 'c_seed'; seedInput.min = item.min; seedInput.max = item.max; seedInput.step = 1; seedInput.value = P.seed;
      seedInput.onchange = function () {
        var value = Number(seedInput.value);
        if (!Number.isFinite(value)) return;
        setParam('seed', Math.round(Math.max(item.min, Math.min(item.max, value)))); seedInput.value = P.seed;
      };
      row.appendChild(seedInput);
      controls.seed = function () { seedInput.value = P.seed; };
      return row;
    }
    /* int / float */
    row.appendChild(lab);
    row.appendChild(val);
    var r = document.createElement('input');
    r.id = 'c_' + item.key;
    r.type = 'range';
    r.min = item.min; r.max = item.max; r.step = item.step;
    r.value = P[item.key];
    function show() {
      var v = P[item.key];
      val.textContent = (item.type === 'int' ? v : (+v).toFixed(String(item.step).split('.')[1] ? String(item.step).split('.')[1].length : 0))
        + (item.unit ? ' ' + item.unit : '');
    }
    r.oninput = function () {
      setParam(item.key, item.type === 'int' ? parseInt(r.value, 10) : parseFloat(r.value));
      show();
    };
    show();
    row.appendChild(r);
    controls[item.key] = function () { r.value = P[item.key]; show(); };
    return row;
  }

  function buildPanel() {
    var host = document.getElementById('groups');
    host.innerHTML = '';
    CN.SCHEMA.forEach(function (g, gi) {
      if (g.group === 'Output') return;
      var d = document.createElement('details');
      d.className = 'grp';
      if (['Network', 'Traces', 'Geometry'].indexOf(g.group) !== -1) d.open = true;
      var s = document.createElement('summary');
      s.textContent = g.group;
      d.appendChild(s);
      var body = document.createElement('div');
      g.items.forEach(function (it) { body.appendChild(mkRow(it)); });
      d.appendChild(body);
      host.appendChild(d);
    });
  }
  function refreshAll() { for (var k in controls) controls[k](); }

  /* ---------- draw loop ---------- */
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      t += dt;
      if (t >= net.duration) { t = net.duration; stop(); }
      syncScrub();
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      CN.drawFrame(stage, net, P, t, hq ? 2 : 1);
    }
    requestAnimationFrame(loop);
  }

  /* ---------- transport ---------- */
  document.getElementById('play').onclick = function () {
    if (!playing && (showingAll || t >= net.duration)) t = 0;
    showingAll = false;
    playing = !playing;
    this.textContent = playing ? 'Pause' : 'Play';
  };
  scrub.oninput = function () {
    stop();
    showingAll = false;
    t = (scrub.value / 1000) * net.duration;
    timeEl.textContent = t.toFixed(2) + ' / ' + net.duration.toFixed(2) + ' s';
    syncScrub();
    dirty = true;
  };
  document.getElementById('hq').onchange = function () {
    hq = this.checked; stage.width = hq ? 1920 : 1280; stage.height = hq ? 1080 : 720; dirty = true;
  };
  document.getElementById('restart').onclick = function () { showingAll = false; t = 0; playing = true; last = performance.now(); document.getElementById('play').textContent = 'Pause'; dirty = true; };
  document.getElementById('finish').onclick = function () { stop(); showingAll = true; t = net.build; syncScrub(); dirty = true; };
  document.getElementById('exitPreview').onclick = function () {
    if (!P.animateOut) return;
    showingAll = false; t = net.exitStart; playing = true; last = performance.now();
    document.getElementById('play').textContent = 'Pause'; syncScrub(); dirty = true;
  };

  document.getElementById('reroll').onclick = function () {
    P.seed = 1 + Math.floor(Math.random() * 99998);
    controls.seed(); rebuild(); remember();
  };
  document.getElementById('randomize').onclick = function () {
    CN.SCHEMA.forEach(function (g) {
      if (g.group === 'Colour' || g.group === 'Output') return;
      g.items.forEach(function (it) {
        if (it.key === 'fps' || it.key === 'zoom') return;
        if (it.type === 'int') P[it.key] = Math.round(it.min + Math.random() * (it.max - it.min));
        else if (it.type === 'float') P[it.key] = it.min + Math.random() * (it.max - it.min);
        else if (it.type === 'enum') P[it.key] = it.options[Math.floor(Math.random() * it.options.length)];
      });
    });
    P.depth = 3 + Math.floor(Math.random() * 3);
    P.fps = 30;
    refreshAll(); rebuild(); remember();
  };

  var starter = document.getElementById('starterSel');
  Object.keys(CN.STARTERS).forEach(function (name) { var o = document.createElement('option'); o.value = name; o.textContent = name; starter.appendChild(o); });
  starter.onchange = function () {
    var values = CN.STARTERS[this.value]; if (!values) return;
    var defaults = CN.defaults();
    CN.STRUCTURAL.forEach(function (k) { P[k] = defaults[k]; });
    Object.keys(values).forEach(function (k) { P[k] = values[k]; });
    refreshAll(); rebuild(); remember();
  };

  /* ---------- presets ---------- */
  var LS = 'cn.presets.v1';
  function loadPresets() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
  function savePresets(o) { localStorage.setItem(LS, JSON.stringify(o)); }
  function refreshPresetList() {
    var sel = document.getElementById('presetSel');
    var all = loadPresets();
    sel.innerHTML = '<option value="">Saved presets</option>';
    Object.keys(all).forEach(function (n) {
      var o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o);
    });
  }
  /* window.prompt() is not available in every browser this runs in (the
     in-app preview blocks it outright), which is why saving silently did
     nothing. The name comes from a real field instead. */
  function say(msg) {
    var el = document.getElementById('status');
    el.textContent = msg;
    clearTimeout(say._t);
    say._t = setTimeout(function () { el.textContent = ''; }, 3500);
  }
  function doSave() {
    var input = document.getElementById('presetName');
    var name = (input.value || '').trim();
    if (!name) { say('Give the preset a name first.'); input.focus(); return; }
    var all = loadPresets();
    var existed = !!all[name];
    Object.defineProperty(all, name, { value: JSON.parse(JSON.stringify(P)), enumerable: true, configurable: true, writable: true });
    try { savePresets(all); } catch (err) { say('Browser storage is full. Use Save JSON to keep this preset.'); return; }
    refreshPresetList();
    document.getElementById('presetSel').value = name;
    input.value = '';
    say((existed ? 'Updated' : 'Saved') + ' preset "' + name + '".');
  }
  document.getElementById('savePreset').onclick = doSave;
  document.getElementById('presetName').onkeydown = function (ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); doSave(); }
  };
  document.getElementById('delPreset').onclick = function () {
    var sel = document.getElementById('presetSel');
    if (!sel.value) { say('Pick a preset to delete.'); return; }
    var name = sel.value;
    var all = loadPresets(); delete all[name]; savePresets(all); refreshPresetList();
    say('Deleted preset "' + name + '".');
  };
  document.getElementById('presetSel').onchange = function () {
    if (!this.value) return;
    var all = loadPresets(), p = all[this.value];
    if (!p) return;
    P = CN.normalize(p);
    refreshAll(); rebuild(); remember();
  };

  /* ---------- exports ---------- */
  var sizeSelect = document.getElementById('renderSize');
  function syncOutput() {
    sizeSelect.value = P.resolution;
    var size = CN.outputSize(P);
    if (!document.getElementById('renderVideo').disabled)
      document.getElementById('renderMessage').textContent = size.width + ' × ' + size.height + ' · Export uses the current settings.';
  }
  controls.resolution = syncOutput;
  sizeSelect.onchange = function () { setParam('resolution', sizeSelect.value); };
  function download(name, blobOrText, type) {
    var blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type: type || 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  document.getElementById('expPng').onclick = function () {
    var size = CN.outputSize(P);
    var frame = document.createElement('canvas'); frame.width = size.width; frame.height = size.height;
    CN.drawFrame(frame, net, P, t, size.supersample);
    frame.toBlob(function (b) {
      download('chip-network_' + P.seed + '_' + t.toFixed(2) + 's.png', b);
      dirty = true;
    }, 'image/png');
  };
  document.getElementById('expSvg').onclick = function () {
    var size = CN.outputSize(P);
    download('chip-network_' + P.seed + '.svg', CN.toSVG(net, P, size.width, size.height), 'image/svg+xml');
  };
  document.getElementById('expJsx').onclick = function () {
    var size = CN.outputSize(P);
    download('chip-network_' + P.seed + '.jsx', CN.toAEScript(net, P, size.width, size.height), 'text/plain');
    say('AE script exported. Traces keep their timing; chip reveals use editable fades. Bloom and dither are video effects.');
  };
  document.getElementById('exportPreset').onclick = function () { download('chip-network_' + P.seed + '.json', JSON.stringify({ version: 2, params: P }, null, 2), 'application/json'); };
  document.getElementById('importPreset').onclick = function () { document.getElementById('presetFile').click(); };
  document.getElementById('presetFile').onchange = function () {
    var file = this.files[0]; if (!file) return;
    file.text().then(function (text) {
      var value = JSON.parse(text); value = value.params || value;
      if (!value || typeof value !== 'object' || !('seed' in value)) throw new Error('Choose a Chip Network preset JSON file.');
      P = CN.normalize(value); refreshAll(); rebuild(); remember(); say('Loaded preset "' + file.name + '".');
    }).catch(function (err) { say('Could not load preset: ' + err.message); });
    this.value = '';
  };
  var renderButton = document.getElementById('renderVideo');
  var renderMessage = document.getElementById('renderMessage'), resultLink = document.getElementById('renderResult');
  var progress = document.getElementById('renderProgress');
  async function followRender(id) {
    try {
      var res = await fetch('/api/render/' + id), job = await res.json();
      if (!res.ok) throw new Error(job.error || 'Could not read render status');
      progress.value = job.percent; renderMessage.textContent = job.message + ' · seed ' + job.seed + (job.width ? ' · ' + job.width + ' × ' + job.height : '');
      if (job.state === 'rendering') { setTimeout(function () { followRender(id); }, 1000); return; }
      renderButton.disabled = false; progress.hidden = true;
      if (job.state === 'complete') {
        resultLink.href = job.file + '?download=1'; resultLink.textContent = 'Download ' + (job.format === 'png-sequence' ? 'PNG sequence' : job.format.toUpperCase()); resultLink.hidden = false;
      } else if (job.log) { resultLink.href = job.log; resultLink.textContent = 'Open render log'; resultLink.hidden = false; }
      localStorage.removeItem('cn.render.v2');
    } catch (err) {
      renderMessage.textContent = 'Could not check export: ' + err.message + '. Reload to reconnect.'; renderButton.disabled = false; progress.hidden = true;
    }
  }
  renderButton.onclick = async function () {
    stop();
    renderButton.disabled = true; resultLink.hidden = true; progress.hidden = false; progress.value = 0;
    renderMessage.textContent = 'Preparing export… You can keep editing while this renders.';
    try {
      var res = await fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ params: P, format: document.getElementById('renderFormat').value }) });
      var job = await res.json(); if (!res.ok) throw new Error(job.error || 'Export failed');
      localStorage.setItem('cn.render.v2', job.id); followRender(job.id);
    } catch (err) { renderMessage.textContent = err.message; renderButton.disabled = false; progress.hidden = true; }
  };
  document.getElementById('sendRender').onclick = function () {
    var body = JSON.stringify({ params: P, duration: net.duration, fps: P.fps });
    fetch('/preset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        say('Sent: ' + net.duration.toFixed(2) + 's at ' + P.fps + 'fps. Now run  npm run render');
      })
      .catch(function () {
        download('active.js', 'window.PRESET = ' + JSON.stringify(P, null, 2) + ';\n', 'text/javascript');
        say('Dev server not reachable, so the preset downloaded instead. Put active.js in presets/, ' +
            'set data-duration="' + net.duration.toFixed(3) + '" in render.html, then npm run render.');
      });
  };

  /* ---------- go ---------- */
  if (window.PRESET) P = CN.normalize(window.PRESET);
  buildPanel();
  syncOutput();
  refreshPresetList();
  rebuild();
  requestAnimationFrame(loop);
  try { var previousRender = localStorage.getItem('cn.render.v2'); if (previousRender) { renderButton.disabled = true; progress.hidden = false; followRender(previousRender); } } catch (e) {}

  /* Scriptable from the console, and used by the smoke tests. */
  window.CN_APP = {
    params: function () { return P; },
    net: function () { return net; },
    seek: function (v) { showingAll = false; t = v; dirty = true; syncScrub(); },
    set: function (key, value) {
      setParam(key, value);
      if (controls[key]) controls[key]();
      return P[key];
    },
    palette: function (name) {
      var pal = CN.PALETTES[name];
      if (!pal) return false;
      P.palette = name;
      for (var k in pal) P[k] = pal[k];
      refreshAll(); dirty = true;
      return true;
    },
    draw: function () { CN.drawFrame(stage, net, P, t, 2); }
  };
})();
