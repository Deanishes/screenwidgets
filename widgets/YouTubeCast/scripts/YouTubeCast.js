/* YouTube Cast - shows the Cast Helper's player page full-size.
   Videos are sent from Chrome by the "Send to Xeneon Edge" extension. */

icueEvents = {
  onDataUpdated: onIcueDataUpdated,
  onICUEInitialized: onIcueInitialized
};

var HELPER = 'http://localhost:51724';   // must match manifest "permissions"
var CHECK_MS = 2000;
var REQUEST_TIMEOUT_MS = 1500;
var OFFLINE_AFTER_FAILS = 2;

var els = {
  root: document.getElementById('root'),
  player: document.getElementById('player'),
  offlineText: document.getElementById('offline-text')
};
var online = false;
var fails = 0;
var started = false;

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

function applyStyles() {
  var root = document.documentElement;
  var tc = getIcueProperty('textColor');
  var ac = getIcueProperty('accentColor');
  var bg = getIcueProperty('backgroundColor');
  root.style.setProperty('--text-color', typeof tc === 'string' ? tc : '#ffffff');
  root.style.setProperty('--accent-color', typeof ac === 'string' ? ac : '#41c7ff');
  root.style.setProperty('--bg-color', typeof bg === 'string' ? bg : '#000000');
  root.style.setProperty('--bg-opacity', clampRange(getIcueProperty('transparency'), 0, 100, 100) / 100);
}

function sendSettings() {
  if (!els.player.contentWindow) return;
  els.player.contentWindow.postMessage({
    type: 'edge-cast-settings',
    volume: clampRange(getIcueProperty('videoVolume'), 0, 100, 100)
  }, HELPER);
}

function loadPlayer() {
  els.player.src = HELPER + '/player?ts=' + Date.now();
}
els.player.addEventListener('load', function () {
  // The page's YouTube player takes a moment to start; send settings a few times.
  sendSettings();
  setTimeout(sendSettings, 1500);
  setTimeout(sendSettings, 5000);
});

function setOnline(isOnline) {
  if (isOnline && !online) loadPlayer();   // (re)load when the helper comes up
  online = isOnline;
  els.root.classList.toggle('is-offline', !online);
  els.offlineText.textContent = online ? '' : (fails === 0 ? 'Connecting...' : 'Start the Cast Helper on this PC');
}

function check() {
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, REQUEST_TIMEOUT_MS);
  fetch(HELPER + '/state', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      fails = 0;
      setOnline(true);
    })
    .catch(function () {
      clearTimeout(timer);
      fails++;
      if (fails >= OFFLINE_AFTER_FAILS || !online) setOnline(false);
    });
}

function start() {
  if (started) return;
  started = true;
  check();
  setInterval(check, CHECK_MS);
}

function onIcueDataUpdated() {
  applyStyles();
  sendSettings();
}

function onIcueInitialized() {
  onIcueDataUpdated();
  start();
}

var bootAttempts = 0;
function bootCheck() {
  if (typeof iCUE_initialized !== 'undefined' && iCUE_initialized) { onIcueInitialized(); return; }
  if (bootAttempts < 15) { bootAttempts++; setTimeout(bootCheck, 100); return; }
  onIcueDataUpdated();
  start();
}
bootCheck();
