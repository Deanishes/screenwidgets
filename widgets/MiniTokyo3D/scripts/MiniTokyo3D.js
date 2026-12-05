/* Mini Tokyo 3D - embeds https://minitokyo3d.com (open-source live 3D map of Tokyo's trains). */

icueEvents = {
  onDataUpdated: onIcueDataUpdated,
  onICUEInitialized: onIcueInitialized
};

var SITE = 'https://minitokyo3d.com/';
// Map hash: #zoom/latitude/longitude/bearing/pitch ('' = the site's own default view).
var VIEWS = {
  tokyo: '',
  shinjuku: '15/35.6896/139.7006/0/60',
  shibuya: '15.5/35.6580/139.7016/0/60',
  tokyostation: '16/35.6812/139.7671/0/60',
  haneda: '13/35.5494/139.7798/0/50',
  wide: '10.5/35.6800/139.7000/0/0'
};
var LANGS = { en: true, ja: true };

var els = {
  map: document.getElementById('map'),
  statusText: document.getElementById('status-text')
};
var currentUrl = '';
var loadTimer = null;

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

function buildUrl() {
  var lang = getIcueProperty('mapLanguage');
  lang = LANGS[lang] ? lang : 'en';
  var view = getIcueProperty('startView');
  var hash = Object.prototype.hasOwnProperty.call(VIEWS, view) ? VIEWS[view] : '';
  return SITE + '?lang=' + lang + (hash ? '#' + hash : '');
}

function syncMap() {
  var url = buildUrl();
  if (url === currentUrl) return;        // settings like colours shouldn't reload the map
  currentUrl = url;
  els.map.classList.remove('loaded');
  els.statusText.textContent = 'Loading the map...';
  els.map.src = url;
  clearTimeout(loadTimer);
  loadTimer = setTimeout(function () {
    if (!els.map.classList.contains('loaded')) {
      els.statusText.textContent = navigator.onLine === false
        ? 'No internet connection'
        : "Still loading - if this stays, check the internet connection and the widget's permissions in iCUE";
    }
  }, 25000);
}

els.map.addEventListener('load', function () {
  if (!els.map.src) return;
  clearTimeout(loadTimer);
  els.map.classList.add('loaded');
});

function onIcueDataUpdated() {
  applyStyles();
  syncMap();
}

function onIcueInitialized() {
  onIcueDataUpdated();
}

var bootAttempts = 0;
function bootCheck() {
  if (typeof iCUE_initialized !== 'undefined' && iCUE_initialized) { onIcueInitialized(); return; }
  if (bootAttempts < 15) { bootAttempts++; setTimeout(bootCheck, 100); return; }
  onIcueDataUpdated();
}
bootCheck();
