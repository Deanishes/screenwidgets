/* Volume Control - touch volume + mute for the default Windows playback device.
   Talks to the local Volume Helper (helpers/volume/VolumeHelper.ps1). */

icueEvents = {
  onDataUpdated: onIcueDataUpdated,
  onICUEInitialized: onIcueInitialized
};

var HELPER = 'http://localhost:51723';   // must match manifest "permissions"
var POLL_MS = 1000;
var REQUEST_TIMEOUT_MS = 1500;
var HOLD_AFTER_INPUT_MS = 1200;          // ignore polled values right after the user touches something
var OFFLINE_AFTER_FAILS = 2;

var state = { volume: null, muted: false, device: '', online: false };
var dragging = false;
var holdUntil = 0;
var fails = 0;
var sendInFlight = false;
var pendingVolume = null;

var els = {
  root: document.getElementById('root'),
  number: document.getElementById('vol-number'),
  device: document.getElementById('device'),
  slider: document.getElementById('slider'),
  muteBtn: document.getElementById('mute-btn')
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

function request(method, path) {
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, REQUEST_TIMEOUT_MS);
  return fetch(HELPER + path, { method: method, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
    .then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function render() {
  var online = state.online && state.volume !== null;
  els.root.classList.toggle('is-offline', !online);
  els.root.classList.toggle('is-muted', online && state.muted);

  var vol = online ? state.volume : 0;
  document.documentElement.style.setProperty('--vol', vol / 100);
  els.number.textContent = online ? String(vol) : '--';
  els.slider.setAttribute('aria-valuenow', String(vol));
  els.muteBtn.setAttribute('aria-label', state.muted ? 'Unmute' : 'Mute');

  if (online) {
    els.device.textContent = state.device || 'Default output';
  } else if (state.volume === null && fails === 0) {
    els.device.textContent = 'Connecting...';
  } else {
    els.device.textContent = 'Start the Volume Helper on this PC';
  }
}

function applyStyles() {
  var root = document.documentElement;
  var tc = getIcueProperty('textColor');
  var ac = getIcueProperty('accentColor');
  var bg = getIcueProperty('backgroundColor');
  root.style.setProperty('--text-color', typeof tc === 'string' ? tc : '#ffffff');
  root.style.setProperty('--accent-color', typeof ac === 'string' ? ac : '#41c7ff');
  root.style.setProperty('--bg-color', typeof bg === 'string' ? bg : '#000000');
  root.style.setProperty('--bg-opacity', clampRange(getIcueProperty('transparency'), 0, 100, 100) / 100);
  var show = getIcueProperty('showDevice');
  els.root.classList.toggle('hide-device', show === false || show === 'false');
}

// ---------------------------------------------------------------------------
// Talking to the helper
// ---------------------------------------------------------------------------
function acceptServerState(s) {
  fails = 0;
  state.online = true;
  if (dragging || Date.now() < holdUntil) {
    state.device = s.device;  // keep the user's in-progress value
  } else {
    state.volume = clampRange(s.volume, 0, 100, 0);
    state.muted = !!s.muted;
    state.device = s.device;
  }
  render();
}

function markFailure() {
  fails++;
  if (fails >= OFFLINE_AFTER_FAILS) state.online = false;
  render();
}

function poll() {
  request('GET', '/state').then(acceptServerState, markFailure);
}

// Sends the newest slider value; never more than one request in flight,
// so dragging can't flood the helper.
function flushVolume() {
  if (sendInFlight || pendingVolume === null) return;
  var v = pendingVolume;
  pendingVolume = null;
  sendInFlight = true;
  request('POST', '/volume?value=' + v).then(function (s) {
    sendInFlight = false;
    holdUntil = Date.now() + HOLD_AFTER_INPUT_MS;
    if (pendingVolume === null && !dragging) {
      state.muted = !!s.muted;
      state.device = s.device;
    }
    flushVolume();
  }, function () {
    sendInFlight = false;
    markFailure();
  });
}

function setVolume(v) {
  v = Math.round(clampRange(v, 0, 100, 0));
  if (v === state.volume) return;
  state.volume = v;
  holdUntil = Date.now() + HOLD_AFTER_INPUT_MS;
  render();
  pendingVolume = v;
  flushVolume();
}

function toggleMute() {
  if (!state.online) return;
  var target = !state.muted;
  state.muted = target;
  holdUntil = Date.now() + HOLD_AFTER_INPUT_MS;
  render();
  request('POST', '/mute?value=' + target).then(function (s) {
    state.muted = !!s.muted;
    render();
  }, markFailure);
}

// ---------------------------------------------------------------------------
// Touch / pointer input
// ---------------------------------------------------------------------------
function valueFromEvent(e) {
  var r = els.slider.getBoundingClientRect();
  if (r.width <= 0) return state.volume || 0;
  return ((e.clientX - r.left) / r.width) * 100;
}

els.slider.addEventListener('pointerdown', function (e) {
  if (!state.online) return;
  dragging = true;
  try { els.slider.setPointerCapture(e.pointerId); } catch (err) {}
  setVolume(valueFromEvent(e));
  e.preventDefault();
});
els.slider.addEventListener('pointermove', function (e) {
  if (dragging) setVolume(valueFromEvent(e));
});
function endDrag() {
  if (!dragging) return;
  dragging = false;
  holdUntil = Date.now() + HOLD_AFTER_INPUT_MS;
  flushVolume();
}
els.slider.addEventListener('pointerup', endDrag);
els.slider.addEventListener('pointercancel', endDrag);
els.slider.addEventListener('lostpointercapture', endDrag);

els.muteBtn.addEventListener('click', toggleMute);

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
var started = false;
function start() {
  if (started) return;
  started = true;
  render();
  poll();
  setInterval(poll, POLL_MS);
}

function onIcueDataUpdated() {
  applyStyles();
  render();
}

function onIcueInitialized() {
  onIcueDataUpdated();
  start();
}

// Works the same inside iCUE and in a plain browser (the helper is the data source).
var bootAttempts = 0;
function bootCheck() {
  if (typeof iCUE_initialized !== 'undefined' && iCUE_initialized) { onIcueInitialized(); return; }
  if (bootAttempts < 15) { bootAttempts++; setTimeout(bootCheck, 100); return; }
  onIcueDataUpdated();
  start();
}
bootCheck();
