/* Game Monitor - FPS + CPU/GPU stats with rolling graphs for iCUE (Xeneon Edge). */

// iCUE bindings: bare assignment is intentional (see skill lifecycle notes).
icueEvents = {
  onDataUpdated: onIcueDataUpdated,
  onICUEInitialized: onIcueInitialized
};
pluginSensorsdataproviderEvents = { onInitialized: onSensorsReady };
pluginFpsdataproviderEvents = { onInitialized: onFpsReady };

// ---------------------------------------------------------------------------
// Config / state
// ---------------------------------------------------------------------------
var SAMPLE_MS = 1000;          // one graph point per second
var SENSOR_POLL_MS = 5000;     // safety re-read in case value signals are sparse
var PLUGIN_TIMEOUT_MS = 8000;  // after this, a missing plugin is an error

// type = the sensor type this slot expects. A selected sensor of another type is
// ignored (iCUE's default lookup falls back to *any* sensor when none matches,
// e.g. a PC without an AIO pump would otherwise show some random value as "Pump").
var METRICS = [
  { key: 'cpuTemp',  prop: 'cpuTempSensor',  kind: 'temp',  type: 'temperature' },
  { key: 'cpuLoad',  prop: 'cpuLoadSensor',  kind: 'pct',   type: 'load' },
  { key: 'cpuPower', prop: 'cpuPowerSensor', kind: 'power', type: 'power' },
  { key: 'ram',      prop: 'ramSensor',      kind: 'pct',   type: 'load' },
  { key: 'gpuTemp',  prop: 'gpuTempSensor',  kind: 'temp',  type: 'temperature' },
  { key: 'gpuLoad',  prop: 'gpuLoadSensor',  kind: 'pct',   type: 'load' },
  { key: 'gpuPower', prop: 'gpuPowerSensor', kind: 'power', type: 'power' },
  { key: 'vram',     prop: 'vramSensor',     kind: 'pct',   type: 'load' },
  { key: 'fan',      prop: 'fanSensor',      kind: 'rpm',   type: 'fan' },
  { key: 'pump',     prop: 'pumpSensor',     kind: 'rpm',   type: 'pump' }
];
METRICS.forEach(function (m) {
  m.sensorId = '';
  m.value = null;
  m.units = '';
  m.mismatch = false;
  m.history = [];
  m.row = document.querySelector('[data-metric="' + m.key + '"]');
  m.valueEl = m.row.querySelector('.metric-value');
  m.canvas = m.row.querySelector('canvas');
});

var fps = { available: false, value: null, process: '', history: [] };

var sensorsRequest = null;   // function(method, ...args) -> Promise
var fpsRequest = null;
var sensorsReady = false;
var fpsReady = false;
var inIcue = false;
var demoMode = false;
var started = false;

var els = {
  fpsPanel: document.getElementById('fps-panel'),
  fpsValue: document.getElementById('fps-value'),
  fpsStats: document.getElementById('fps-stats'),
  fpsGame: document.getElementById('fps-game'),
  fpsCanvas: document.getElementById('fps-canvas'),
  overlay: document.getElementById('state-overlay'),
  demoBadge: document.getElementById('demo-badge')
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getIcueProperty(name) {
  if (typeof window !== 'undefined' && Object.prototype.hasOwnProperty.call(window, name)) {
    var v = window[name];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  try {
    var v2 = Function('return typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined')();
    if (v2 !== undefined && v2 !== null && v2 !== '') return v2;
  } catch (e) {}
  return undefined;
}

function clampRange(v, min, max, d) {
  v = Number(v);
  if (!Number.isFinite(v)) return d;
  return Math.max(min, Math.min(max, v));
}

function historyLength() {
  return Math.round(clampRange(getIcueProperty('graphHistory'), 30, 300, 60));
}

function cssVar(name, fallback) {
  var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

// Promise wrapper around the plugins' requestId/asyncResponse pattern.
function makeRequester(plugin) {
  var nextId = 1;
  var pending = {};
  plugin.asyncResponse.connect(function (id, value) {
    var p = pending[id];
    if (!p) return;
    clearTimeout(p.timer);
    delete pending[id];
    p.resolve(value);
  });
  return function (method) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (resolve, reject) {
      var id = nextId++;
      var timer = setTimeout(function () {
        delete pending[id];
        reject(new Error('timeout: ' + method));
      }, 5000);
      pending[id] = { resolve: resolve, timer: timer };
      try {
        plugin[method].apply(plugin, [id].concat(args));
      } catch (e) {
        clearTimeout(timer);
        delete pending[id];
        reject(e);
      }
    });
  };
}

function pushHistory(arr, v) {
  arr.push(v);
  var max = historyLength();
  while (arr.length > max) arr.shift();
}

function showOverlay(text) {
  if (text) {
    els.overlay.textContent = text;
    els.overlay.hidden = false;
  } else {
    els.overlay.hidden = true;
  }
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
function applyStyles() {
  var root = document.documentElement;
  var tc = getIcueProperty('textColor');
  var ac = getIcueProperty('accentColor');
  var bg = getIcueProperty('backgroundColor');
  root.style.setProperty('--text-color', typeof tc === 'string' ? tc : '#ffffff');
  root.style.setProperty('--accent-color', typeof ac === 'string' ? ac : '#41c7ff');
  root.style.setProperty('--bg-color', typeof bg === 'string' ? bg : '#000000');
  root.style.setProperty('--bg-opacity', clampRange(getIcueProperty('transparency'), 0, 100, 100) / 100);

  var showGame = getIcueProperty('showGameName');
  els.fpsGame.style.display = (showGame === false || showGame === 'false') ? 'none' : '';
}

// ---------------------------------------------------------------------------
// Sensors
// ---------------------------------------------------------------------------
function syncSensorSelection() {
  if (demoMode) return;
  METRICS.forEach(function (m) {
    var id = getIcueProperty(m.prop);
    id = typeof id === 'string' ? id : '';
    if (id === m.sensorId) return;
    m.sensorId = id;
    m.value = null;
    m.units = '';
    m.mismatch = false;
    m.history = [];
    if (id && sensorsReady) { readSensor(m, true); checkType(m); }
  });
}

function readSensor(m, withUnits) {
  var id = m.sensorId;
  if (!sensorsRequest || !id) return;
  sensorsRequest('getSensorValue', id).then(function (val) {
    if (m.sensorId === id) m.value = parseSensorValue(val);
  }).catch(function () {});
  if (withUnits) {
    sensorsRequest('getSensorUnits', id).then(function (u) {
      if (m.sensorId === id) m.units = String(u || '');
    }).catch(function () {});
  }
}

function checkType(m) {
  var id = m.sensorId;
  if (!sensorsRequest || !id) return;
  sensorsRequest('getSensorType', id).then(function (t) {
    if (m.sensorId === id && t) m.mismatch = String(t) !== m.type;
  }).catch(function () {});
}

function parseSensorValue(val) {
  var n = parseFloat(val);
  return Number.isFinite(n) ? n : null;
}

function onSensorsReady() {
  if (sensorsReady) return;
  var plugin = window.plugins && window.plugins.Sensorsdataprovider;
  if (!plugin) return;
  sensorsReady = true;
  sensorsRequest = makeRequester(plugin);

  plugin.sensorValueChanged.connect(function (id, value) {
    METRICS.forEach(function (m) { if (m.sensorId === id) m.value = parseSensorValue(value); });
  });
  plugin.sensorUnitsChanged.connect(function (id, units) {
    METRICS.forEach(function (m) { if (m.sensorId === id) m.units = String(units || ''); });
  });
  plugin.sensorRemoved.connect(function (id) {
    METRICS.forEach(function (m) { if (m.sensorId === id) m.value = null; });
  });
  plugin.sensorAdded.connect(function (id) {
    METRICS.forEach(function (m) { if (m.sensorId === id) readSensor(m, true); });
  });

  METRICS.forEach(function (m) { m.sensorId = ''; });
  syncSensorSelection();
  setInterval(function () { METRICS.forEach(function (m) { readSensor(m, false); }); }, SENSOR_POLL_MS);
  start();
}

// ---------------------------------------------------------------------------
// FPS
// ---------------------------------------------------------------------------
function setFpsAvailable(avail) {
  avail = !!avail;
  if (avail && !fps.available) fps.history = [];  // new game session -> fresh graph
  fps.available = avail;
  if (!avail) fps.value = null;
}

function onFpsReady() {
  if (fpsReady) return;
  var plugin = window.plugins && window.plugins.Fpsdataprovider;
  if (!plugin) return;
  fpsReady = true;
  fpsRequest = makeRequester(plugin);

  plugin.fpsUpdated.connect(function (v) { if (fps.available) fps.value = Number(v); });
  plugin.fpsAvailabilityChanged.connect(function (a) { setFpsAvailable(a); });
  plugin.processChanged.connect(function (p) { fps.process = String(p || ''); });

  fpsRequest('getFpsAvailable').then(function (a) {
    setFpsAvailable(a);
    if (a) return fpsRequest('getCurrentFps').then(function (v) { fps.value = Number(v); });
  }).catch(function () {});
  fpsRequest('getCurrentProcess').then(function (p) { fps.process = String(p || ''); }).catch(function () {});
  start();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function hasSensor(m) {
  return demoMode || (!!m.sensorId && !m.mismatch);
}

function formatMetric(m) {
  if (m.value === null || !hasSensor(m)) return '--';
  var u = m.units;
  if (m.kind === 'temp') {
    var unit = (u === 'C' || u === 'F') ? '°' + u : (u || '°C');
    return Math.round(m.value) + unit;
  }
  if (m.kind === 'power') return Math.round(m.value) + ' ' + (u || 'W');
  if (m.kind === 'rpm') return Math.round(m.value).toLocaleString('en-US') + ' ' + (u || 'RPM');
  if (!u || u === '%') return Math.round(m.value) + '%';
  // Non-percentage memory sensors (e.g. MB): show compactly.
  if (/^MB$/i.test(u) && m.value >= 1024) return (m.value / 1024).toFixed(1) + ' GB';
  return (m.value >= 100 ? Math.round(m.value) : m.value.toFixed(1)) + ' ' + u;
}

function rangeFor(m) {
  if (m.kind === 'pct' && (!m.units || m.units === '%')) return { min: 0, max: 100 };
  if (m.kind === 'power') return { min: 0, max: null };
  return null; // auto
}

function render() {
  METRICS.forEach(function (m) {
    m.valueEl.textContent = formatMetric(m);
    m.row.classList.toggle('no-sensor', !hasSensor(m));
    if (m.canvas && isVisible(m.canvas)) {
      drawGraph(m.canvas, hasSensor(m) ? m.history : [], rangeFor(m), m.kind === 'temp' ? 20 : (m.kind === 'power' ? 60 : 10));
    }
  });

  els.fpsPanel.classList.toggle('is-idle', !fps.available);
  if (fps.available && fps.value !== null) {
    els.fpsValue.textContent = Math.round(fps.value);
    var stats = fpsStats();
    els.fpsStats.textContent = stats ? 'AVG ' + stats.avg + '   LOW ' + stats.low : '';
    els.fpsGame.textContent = fps.process;
  } else {
    els.fpsValue.textContent = '--';
    els.fpsStats.textContent = 'No game detected';
    els.fpsGame.textContent = '';
  }
  drawGraph(els.fpsCanvas, fps.history, { min: 0, max: null }, 60);
}

function isVisible(el) {
  return el.offsetParent !== null && getComputedStyle(el.parentNode).display !== 'none';
}

function fpsStats() {
  var vals = fps.history.filter(function (v) { return v !== null; });
  if (!vals.length) return null;
  var sum = vals.reduce(function (a, b) { return a + b; }, 0);
  return { avg: Math.round(sum / vals.length), low: Math.round(Math.min.apply(null, vals)) };
}

// Line + soft fill, right-aligned so the newest point is at the right edge.
function drawGraph(canvas, data, range, minSpan) {
  var rect = canvas.getBoundingClientRect();
  var dpr = window.devicePixelRatio || 1;
  var w = Math.max(1, Math.round(rect.width * dpr));
  var h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  var ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  var vals = data.filter(function (v) { return v !== null; });
  var accent = cssVar('--accent-color', '#41c7ff');
  var text = cssVar('--text-color', '#ffffff');

  // Baseline grid line
  ctx.globalAlpha = 0.15;
  ctx.strokeStyle = text;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath();
  ctx.moveTo(0, h - 0.5);
  ctx.lineTo(w, h - 0.5);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (vals.length < 2) return;

  var lo, hi;
  if (range && range.max !== null && range.max !== undefined) {
    lo = range.min; hi = range.max;
  } else if (range && range.min === 0) {
    lo = 0; hi = Math.max(minSpan, Math.max.apply(null, vals) * 1.15);
  } else {
    lo = Math.min.apply(null, vals); hi = Math.max.apply(null, vals);
    var pad = Math.max(0, (minSpan - (hi - lo)) / 2);
    lo -= pad; hi += pad;
    var extra = (hi - lo) * 0.1; lo -= extra; hi += extra;
  }
  var span = hi - lo || 1;
  var n = historyLength();
  var step = w / Math.max(1, n - 1);
  var lineW = 1.5 * dpr;
  var top = lineW, usable = h - lineW * 2;
  var offset = n - data.length;

  function x(i) { return (i + offset) * step; }
  function y(v) { return top + usable - ((Math.min(hi, Math.max(lo, v)) - lo) / span) * usable; }

  // Build segments (gaps where value is null)
  var segs = [], cur = [];
  data.forEach(function (v, i) {
    if (v === null) { if (cur.length) segs.push(cur); cur = []; }
    else cur.push([x(i), y(v)]);
  });
  if (cur.length) segs.push(cur);

  var grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, accent);
  grad.addColorStop(1, 'transparent');

  segs.forEach(function (s) {
    if (s.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(s[0][0], h);
    s.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
    ctx.lineTo(s[s.length - 1][0], h);
    ctx.closePath();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    s.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.strokeStyle = accent;
    ctx.lineWidth = lineW;
    ctx.lineJoin = 'round';
    ctx.stroke();
  });
}

// ---------------------------------------------------------------------------
// Sampling loop
// ---------------------------------------------------------------------------
function tick() {
  if (demoMode) demoStep();
  METRICS.forEach(function (m) { pushHistory(m.history, m.value); });
  pushHistory(fps.history, fps.available ? fps.value : null);
  render();
}

function start() {
  if (started) return;
  started = true;
  showOverlay(null);
  tick();
  setInterval(tick, SAMPLE_MS);
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
function onIcueDataUpdated() {
  applyStyles();
  syncSensorSelection();
  if (started) render();
}

function onIcueInitialized() {
  inIcue = true;
  if (demoMode) { // iCUE arrived after the browser fallback kicked in: drop fake data
    demoMode = false;
    els.demoBadge.hidden = true;
    METRICS.forEach(function (m) { m.sensorId = ''; m.value = null; m.units = ''; m.history = []; });
    fps.available = false; fps.value = null; fps.process = ''; fps.history = [];
  }
  onIcueDataUpdated();
  if (typeof pluginSensorsdataprovider_initialized !== 'undefined' && pluginSensorsdataprovider_initialized) onSensorsReady();
  if (typeof pluginFpsdataprovider_initialized !== 'undefined' && pluginFpsdataprovider_initialized) onFpsReady();

  setTimeout(function () {
    if (!sensorsReady && !fpsReady) {
      showOverlay('Sensor and FPS data unavailable. Update iCUE and re-add the widget.');
    } else if (!sensorsReady || !fpsReady) {
      start(); // show what we have; missing side stays at "--"
    }
  }, PLUGIN_TIMEOUT_MS);
}

// Re-draw graphs immediately when the slot is resized.
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(function () { if (started) render(); }).observe(document.body);
}

// ---------------------------------------------------------------------------
// Browser preview (outside iCUE only): fake data so the layout can be checked.
// ---------------------------------------------------------------------------
var demo = { t: 0 };
function startDemo() {
  demoMode = true;
  els.demoBadge.hidden = false;
  applyStyles();
  var units = { cpuTemp: 'C', gpuTemp: 'C', cpuPower: 'W', gpuPower: 'W', fan: 'RPM', pump: 'RPM' };
  METRICS.forEach(function (m) { m.units = units[m.key] || '%'; });
  var hist = historyLength();
  for (var i = 0; i < hist; i++) { // pre-fill so graphs show immediately
    demoStep();
    METRICS.forEach(function (m) { pushHistory(m.history, m.value); });
    pushHistory(fps.history, fps.value);
  }
  start();
}
function demoStep() {
  demo.t += 1;
  var t = demo.t;
  function wave(base, amp, speed, noise) { return base + amp * Math.sin(t / speed) + (Math.random() - 0.5) * noise; }
  var vals = {
    cpuTemp: wave(64, 6, 9, 2), cpuLoad: wave(45, 18, 6, 10), ram: wave(58, 3, 25, 1),
    gpuTemp: wave(71, 5, 11, 1.5), gpuLoad: wave(88, 8, 5, 6), vram: wave(67, 4, 30, 1),
    cpuPower: wave(85, 20, 6, 8), gpuPower: wave(290, 30, 5, 15), fan: wave(1240, 80, 12, 20), pump: wave(2800, 20, 20, 10)
  };
  METRICS.forEach(function (m) { m.value = Math.max(0, m.kind === 'pct' || m.kind === 'temp' ? Math.min(100, vals[m.key]) : vals[m.key]); });
  fps.available = true;
  fps.process = 'Demo Game';
  fps.value = Math.round(wave(144, 18, 4, 14));
}

// A false iCUE_initialized read is a race, not proof we're in a browser: retry first.
var bootAttempts = 0;
function bootCheck() {
  if (typeof iCUE_initialized !== 'undefined' && iCUE_initialized) { onIcueInitialized(); return; }
  if (bootAttempts < 15) { bootAttempts++; setTimeout(bootCheck, 100); return; }
  if (!inIcue) startDemo();
}
bootCheck();
