/* Tokyo Departures - next trains and live delays for a Tokyo station.
   Data: Public Transportation Open Data Center (ODPT), API v4.
     - Toei lines come from api-public.odpt.org (no key needed).
     - Tokyo Metro lines come from api.odpt.org (needs the user's free consumer key).
   Static data (timetables, station names) is cached in localStorage for a day;
   live data (train positions + delays, line status) is polled. */

icueEvents = {
  onDataUpdated: onIcueDataUpdated,
  onICUEInitialized: onIcueInitialized
};

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
var OPERATORS = {
  Toei:       { name: 'Toei',        base: 'https://api-public.odpt.org/api/v4', needsKey: false },
  TokyoMetro: { name: 'Tokyo Metro', base: 'https://api.odpt.org/api/v4',        needsKey: true }
};

var M = 'odpt.Station:TokyoMetro.';
var T = 'odpt.Station:Toei.';
var STATIONS = {
  shinjuku:   { name: 'Shinjuku',   ids: [M + 'Marunouchi.Shinjuku', T + 'Shinjuku.Shinjuku', T + 'Oedo.Shinjuku'] },
  tokyo:      { name: 'Tokyo',      ids: [M + 'Marunouchi.Tokyo'] },
  shibuya:    { name: 'Shibuya',    ids: [M + 'Ginza.Shibuya', M + 'Hanzomon.Shibuya', M + 'Fukutoshin.Shibuya'] },
  ikebukuro:  { name: 'Ikebukuro',  ids: [M + 'Marunouchi.Ikebukuro', M + 'Yurakucho.Ikebukuro', M + 'Fukutoshin.Ikebukuro'] },
  ueno:       { name: 'Ueno',       ids: [M + 'Ginza.Ueno', M + 'Hibiya.Ueno'] },
  ginza:      { name: 'Ginza',      ids: [M + 'Ginza.Ginza', M + 'Marunouchi.Ginza', M + 'Hibiya.Ginza'] },
  otemachi:   { name: 'Otemachi',   ids: [M + 'Marunouchi.Otemachi', M + 'Tozai.Otemachi', M + 'Chiyoda.Otemachi', M + 'Hanzomon.Otemachi', T + 'Mita.Otemachi'] },
  nihombashi: { name: 'Nihombashi', ids: [M + 'Ginza.Nihombashi', M + 'Tozai.Nihombashi', T + 'Asakusa.Nihombashi'] },
  shimbashi:  { name: 'Shimbashi',  ids: [M + 'Ginza.Shimbashi', T + 'Asakusa.Shimbashi'] },
  roppongi:   { name: 'Roppongi',   ids: [M + 'Hibiya.Roppongi', T + 'Oedo.Roppongi'] },
  iidabashi:  { name: 'Iidabashi',  ids: [M + 'Tozai.Iidabashi', M + 'Yurakucho.Iidabashi', M + 'Namboku.Iidabashi', T + 'Oedo.Iidabashi'] },
  jimbocho:   { name: 'Jimbocho',   ids: [M + 'Hanzomon.Jimbocho', T + 'Mita.Jimbocho', T + 'Shinjuku.Jimbocho'] },
  asakusa:    { name: 'Asakusa',    ids: [M + 'Ginza.Asakusa', T + 'Asakusa.Asakusa'] },
  oshiage:    { name: 'Oshiage',    ids: [M + 'Hanzomon.Oshiage', T + 'Asakusa.Oshiage'] },
  akihabara:  { name: 'Akihabara',  ids: [M + 'Hibiya.Akihabara'] },
  sengakuji:  { name: 'Sengakuji',  ids: [T + 'Asakusa.Sengakuji'] }
};

// Used until (or if) the Railway list loads. Colours and codes as the operators publish them.
var LINE_FALLBACK = {
  'TokyoMetro.Ginza':            { code: 'G',  color: '#F39700', name: 'Ginza Line' },
  'TokyoMetro.Marunouchi':       { code: 'M',  color: '#E60012', name: 'Marunouchi Line' },
  'TokyoMetro.MarunouchiBranch': { code: 'Mb', color: '#E60012', name: 'Marunouchi Branch Line' },
  'TokyoMetro.Hibiya':           { code: 'H',  color: '#9CAEB7', name: 'Hibiya Line' },
  'TokyoMetro.Tozai':            { code: 'T',  color: '#00A7DB', name: 'Tozai Line' },
  'TokyoMetro.Chiyoda':          { code: 'C',  color: '#009944', name: 'Chiyoda Line' },
  'TokyoMetro.Yurakucho':        { code: 'Y',  color: '#C1A470', name: 'Yurakucho Line' },
  'TokyoMetro.Hanzomon':         { code: 'Z',  color: '#8F76D6', name: 'Hanzomon Line' },
  'TokyoMetro.Namboku':          { code: 'N',  color: '#00ADA9', name: 'Namboku Line' },
  'TokyoMetro.Fukutoshin':       { code: 'F',  color: '#9C5E31', name: 'Fukutoshin Line' },
  'Toei.Asakusa':                { code: 'A',  color: '#FF535F', name: 'Asakusa Line' },
  'Toei.Mita':                   { code: 'I',  color: '#0067B0', name: 'Mita Line' },
  'Toei.Shinjuku':               { code: 'S',  color: '#9FB01C', name: 'Shinjuku Line' },
  'Toei.Oedo':                   { code: 'E',  color: '#CF3366', name: 'Oedo Line' }
};

// Through-service destinations whose names don't split cleanly from their IDs.
var NAME_FIXES = {
  HanedaAirportTerminal1and2: 'Haneda Airport', NaritaAirportTerminal1: 'Narita Airport',
  ImbaNihonIdai: 'Imba Nihon-idai', InzaiMakinohara: 'Inzai-Makinohara', KeiseiTakasago: 'Keisei-Takasago',
  ShinYokohama: 'Shin-Yokohama', ZushiHayama: 'Zushi-Hayama', KeioTamaCenter: 'Keio-Tama Center',
  MusashiKosugi: 'Musashi-Kosugi', KanazawaBunko: 'Kanazawa-bunko', KanagawaShimmachi: 'Kanagawa-shimmachi',
  KeikyuKurihama: 'Keikyu Kurihama', ShibayamaChiyoda: 'Shibayama-chiyoda', KeiseiSakura: 'Keisei Sakura',
  KeiseiNarita: 'Keisei Narita', NishiTakashimadaira: 'Nishi-takashimadaira', ShinKiba: 'Shin-Kiba',
  NakaMeguro: 'Naka-meguro', KitaSenju: 'Kita-senju', TobuDoubutsuKouen: 'Tobu-Dobutsu-Koen',
  MinamiKurihashi: 'Minami-Kurihashi', KitaKasukabe: 'Kita-Kasukabe', ChuoRinkan: 'Chuo-Rinkan',
  NishiFunabashi: 'Nishi-Funabashi', ToyoKatsutadai: 'Toyo-Katsutadai', HonAtsugi: 'Hon-Atsugi',
  KaraKida: 'Karakida', YoyogiUehara: 'Yoyogi-Uehara', MotomachiChukagai: 'Motomachi-Chukagai',
  KotakeMukaihara: 'Kotake-mukaihara', ShinKoshigaya: 'Shin-Koshigaya', WakoShi: 'Wakoshi',
  HigashiNakano: 'Higashi-nakano', NakanoSakaue: 'Nakano-sakaue', HonanCho: 'Honancho', KinshiCho: 'Kinshicho'
};

var LIVE_MS = 30 * 1000;           // train positions / delays
var STATUS_MS = 60 * 1000;         // line status (ODPT updates it about once a minute)
var STATIC_MAX_AGE = 20 * 3600 * 1000;
var SERVICE_DAY_START = 3 * 60;    // timetables run past midnight; the day turns over at 03:00

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
var state = {
  stationKey: '',
  key: '',
  timetables: {},      // stationId -> [StationTimetable]
  timetableDate: '',   // dc:date of the newest timetable we hold
  names: {},           // stationId -> English name
  railways: {},        // railwayId -> {code,color,name}
  trainTypes: {},      // trainTypeId -> English
  live: {},            // railwayId -> { trains: {trainNumber: train}, date, valid }
  status: {},          // railwayId -> { text, level, translated, date, valid }
  errors: {},          // operator -> message
  loadingStatic: false,
  liveDate: ''
};
var timers = { live: null, status: null, tick: null };
var generation = 0;      // bumps on every station / key change so stale responses are dropped

var els = {
  station: document.getElementById('station-name'),
  clock: document.getElementById('clock'),
  lines: document.getElementById('lines'),
  rows: document.getElementById('rows'),
  message: document.getElementById('board-message'),
  foot: document.getElementById('foot')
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

function boolProp(name, d) {
  var v = getIcueProperty(name);
  if (v === undefined) return d;
  return !(v === false || v === 'false');
}

function operatorOf(id) {               // 'odpt.Station:Toei.Oedo.Shinjuku' -> 'Toei'
  return String(id).split(':')[1].split('.')[0];
}
function railwayOfStation(id) {         // -> 'odpt.Railway:Toei.Oedo'
  var p = String(id).split(':')[1].split('.');
  return 'odpt.Railway:' + p[0] + '.' + p[1];
}
function shortRailway(id) { return String(id).split(':')[1] || ''; }
function lastSegment(id) { var p = String(id).split(/[.:]/); return p[p.length - 1]; }

function prettyId(seg) {
  if (NAME_FIXES[seg]) return NAME_FIXES[seg];
  var words = seg.replace(/([a-z])([A-Z0-9])/g, '$1 $2').split(' ');
  var joined = /^(Nishi|Higashi|Kita|Minami|Shin|Naka|Kami|Shimo|Moto)$/.test(words[0]) && words.length > 1
    ? words[0] + '-' + words.slice(1).join(' ').toLowerCase()
    : words.join(' ');
  return joined;
}

function stationName(id) { return state.names[id] || prettyId(lastSegment(id)); }

function lineInfo(railwayId) {
  var short = shortRailway(railwayId);
  return state.railways[railwayId] || LINE_FALLBACK[short] ||
    { code: lastSegment(railwayId).charAt(0), color: '#888888', name: prettyId(lastSegment(railwayId)) + ' Line' };
}

var DIRECTION_NAMES = {
  InnerLoop: 'Inner loop', OuterLoop: 'Outer loop', Northbound: 'Northbound', Southbound: 'Southbound',
  Eastbound: 'Eastbound', Westbound: 'Westbound', Inbound: 'Inbound', Outbound: 'Outbound'
};
function directionName(id) {        // used when a timetable entry has no destination
  var seg = lastSegment(id || '');
  if (DIRECTION_NAMES[seg]) return DIRECTION_NAMES[seg];
  return seg ? 'For ' + prettyId(seg) : 'Train';
}

function trainTypeName(id) {
  if (!id) return '';
  if (state.trainTypes[id]) return state.trainTypes[id];
  return prettyId(lastSegment(id));
}

function hasKey() { return !!state.key; }
function operatorUsable(op) { return OPERATORS[op] && (!OPERATORS[op].needsKey || hasKey()); }

// --- Time (always Tokyo time, whatever the PC's timezone) ---
function jstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }   // read with getUTC*
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function hhmm(minutes) {
  var m = Math.round(minutes) % 1440;
  if (m < 0) m += 1440;
  return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
}
function parseHHMM(s) {
  var m = /^(\d{1,2}):(\d{2})/.exec(s || '');
  if (!m) return NaN;
  var v = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  if (v < SERVICE_DAY_START) v += 1440;
  return v;
}
function isoToMs(s) { var t = Date.parse(s || ''); return isNaN(t) ? 0 : t; }
function isoClock(s) {                                // '2026-12-06T00:21:00+09:00' -> '00:21'
  var t = isoToMs(s);
  if (!t) return '';
  var d = new Date(t + 9 * 3600 * 1000);
  return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
}

// Service day: before 03:00 the previous day's timetable is still running.
function serviceDay() {
  var j = jstNow();
  var mins = j.getUTCHours() * 60 + j.getUTCMinutes() + j.getUTCSeconds() / 60;
  var day = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()));
  if (mins < SERVICE_DAY_START) { day = new Date(day.getTime() - 86400000); mins += 1440; }
  return { date: day, minutes: mins };
}

// --- Japanese public holidays (timetables switch to the holiday pattern) ---
var holidayCache = {};
function nthMonday(y, month, n) {
  var first = new Date(Date.UTC(y, month, 1)).getUTCDay();
  return 1 + ((8 - first) % 7) + (n - 1) * 7;
}
function holidaysFor(y) {
  if (holidayCache[y]) return holidayCache[y];
  var k = function (m, d) { return y + '-' + pad2(m + 1) + '-' + pad2(d); };
  var spring = Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  var autumn = Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  var list = [k(0, 1), k(0, nthMonday(y, 0, 2)), k(1, 11), k(1, 23), k(2, spring), k(3, 29),
    k(4, 3), k(4, 4), k(4, 5), k(6, nthMonday(y, 6, 3)), k(7, 11), k(8, nthMonday(y, 8, 3)),
    k(8, autumn), k(9, nthMonday(y, 9, 2)), k(10, 3), k(10, 23)];
  var set = {};
  list.forEach(function (d) { set[d] = true; });
  // Substitute holidays: a holiday on Sunday moves to the next non-holiday day.
  list.forEach(function (d) {
    var t = new Date(d + 'T00:00:00Z');
    if (t.getUTCDay() !== 0) return;
    do { t = new Date(t.getTime() + 86400000); } while (set[t.toISOString().slice(0, 10)]);
    set[t.toISOString().slice(0, 10)] = true;
  });
  // Citizens' holiday: a weekday sandwiched between two holidays.
  Object.keys(set).forEach(function (d) {
    var t = new Date(d + 'T00:00:00Z');
    var mid = new Date(t.getTime() + 86400000);
    var after = new Date(t.getTime() + 2 * 86400000).toISOString().slice(0, 10);
    if (set[after] && mid.getUTCDay() !== 0) set[mid.toISOString().slice(0, 10)] = true;
  });
  holidayCache[y] = set;
  return set;
}
function dayType(date) {      // 'weekday' | 'saturday' | 'holiday'
  var iso = date.toISOString().slice(0, 10);
  var md = iso.slice(5);
  if (holidaysFor(date.getUTCFullYear())[iso] || md === '12-30' || md === '12-31' || md === '01-02' || md === '01-03') return 'holiday';
  var dow = date.getUTCDay();
  if (dow === 0) return 'holiday';
  if (dow === 6) return 'saturday';
  return 'weekday';
}
var CALENDAR_PREFERENCE = {
  weekday:  ['Weekday'],
  saturday: ['Saturday', 'SaturdayHoliday'],
  holiday:  ['Holiday', 'Sunday', 'SaturdayHoliday']
};

// ---------------------------------------------------------------------------
// ODPT access
// ---------------------------------------------------------------------------
function odpt(op, type, params) {
  var cfg = OPERATORS[op];
  var q = [];
  Object.keys(params || {}).forEach(function (k) { q.push(k + '=' + encodeURIComponent(params[k])); });
  if (cfg.needsKey) q.push('acl:consumerKey=' + encodeURIComponent(state.key));
  var url = cfg.base + '/odpt:' + type + (q.length ? '?' + q.join('&') : '');
  return fetch(url, { cache: 'no-store' }).then(function (r) {
    if (!r.ok) {
      var e = new Error('HTTP ' + r.status);
      e.status = r.status;
      throw e;
    }
    return r.json();
  });
}

function describeError(op, e) {
  if (e && (e.status === 401 || e.status === 403)) {
    return OPERATORS[op].needsKey ? 'ODPT key was rejected - check it in the widget settings' : 'ODPT refused the request';
  }
  if (e && e.status === 429) return 'ODPT rate limit reached - retrying shortly';
  return "Can't reach ODPT - check the internet connection";
}

// localStorage cache for static data, shared by every copy of this widget.
var CACHE_PREFIX = 'com.deanishes.tokyodepartures:';
function cacheGet(name) {
  try {
    var raw = localStorage.getItem(CACHE_PREFIX + name);
    if (!raw) return null;
    var obj = JSON.parse(raw);
    if (!obj || Date.now() - obj.t > STATIC_MAX_AGE) return null;
    return obj.data;
  } catch (e) { return null; }
}
function cachePut(name, data) {
  try { localStorage.setItem(CACHE_PREFIX + name, JSON.stringify({ t: Date.now(), data: data })); }
  catch (e) {
    try { // full: drop our old entries and retry once
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CACHE_PREFIX) === 0) localStorage.removeItem(k); });
      localStorage.setItem(CACHE_PREFIX + name, JSON.stringify({ t: Date.now(), data: data }));
    } catch (e2) {}
  }
}

function cached(name, loader) {
  var hit = cacheGet(name);
  if (hit) return Promise.resolve(hit);
  return loader().then(function (data) { cachePut(name, data); return data; });
}

// --- Static data: station names, line colours, train types, timetables ---
function loadOperatorStatic(op) {
  var names = cached('stations:' + op, function () {
    return odpt(op, 'Station', { 'odpt:operator': 'odpt.Operator:' + op }).then(function (list) {
      var out = {};
      list.forEach(function (s) {
        var t = s['odpt:stationTitle'];
        if (t && t.en) out[s['owl:sameAs']] = t.en;
      });
      return out;
    });
  }).then(function (map) { Object.keys(map).forEach(function (k) { state.names[k] = map[k]; }); });

  var railways = cached('railways:' + op, function () {
    return odpt(op, 'Railway', { 'odpt:operator': 'odpt.Operator:' + op }).then(function (list) {
      var out = {};
      list.forEach(function (r) {
        var id = r['owl:sameAs'];
        var fb = LINE_FALLBACK[shortRailway(id)] || {};
        var title = r['odpt:railwayTitle'] || {};
        out[id] = {
          code: r['odpt:lineCode'] || fb.code || lastSegment(id).charAt(0),
          color: r['odpt:color'] || fb.color || '#888888',
          name: title.en || fb.name || prettyId(lastSegment(id)) + ' Line'
        };
      });
      return out;
    });
  }).then(function (map) { Object.keys(map).forEach(function (k) { state.railways[k] = map[k]; }); });

  var types = cached('traintypes:' + op, function () {
    return odpt(op, 'TrainType', { 'odpt:operator': 'odpt.Operator:' + op }).then(function (list) {
      var out = {};
      list.forEach(function (t) {
        var title = t['odpt:trainTypeTitle'];
        if (title && title.en) out[t['owl:sameAs']] = title.en;
      });
      return out;
    });
  }).then(function (map) { Object.keys(map).forEach(function (k) { state.trainTypes[k] = map[k]; }); });

  // Names are nice-to-have: a failure here falls back to names built from the IDs.
  return Promise.all([names.catch(noop), railways.catch(noop), types.catch(noop)]);
}
function noop() {}

function loadTimetable(stationId) {
  var op = operatorOf(stationId);
  return cached('timetable:' + stationId, function () {
    return odpt(op, 'StationTimetable', { 'odpt:station': stationId }).then(function (list) {
      // Keep only what the board uses; full objects are several times larger.
      return list.map(function (t) {
        return {
          date: t['dc:date'] || '',
          railway: t['odpt:railway'],
          direction: t['odpt:railDirection'] || '',
          calendar: lastSegment(t['odpt:calendar'] || ''),
          trains: (t['odpt:stationTimetableObject'] || []).map(function (o) {
            return {
              time: o['odpt:departureTime'] || '',
              number: o['odpt:trainNumber'] || '',
              type: o['odpt:trainType'] || '',
              dest: (o['odpt:destinationStation'] || [])[0] || '',
              platform: o['odpt:platformNumber'] || '',
              last: !!o['odpt:isLast']
            };
          }).filter(function (o) { return o.time; })
        };
      });
    });
  }).then(function (sets) {
    state.timetables[stationId] = sets;
    sets.forEach(function (s) { if (s.date > state.timetableDate) state.timetableDate = s.date; });
  });
}

// --- Live data ---
function railwaysForStation() {
  var out = {};
  currentIds().forEach(function (id) { out[railwayOfStation(id)] = operatorOf(id); });
  return out;
}

function pollLive() {
  var gen = generation;
  var rails = railwaysForStation();
  var jobs = Object.keys(rails).filter(function (r) { return operatorUsable(rails[r]); }).map(function (rail) {
    var op = rails[rail];
    return odpt(op, 'Train', { 'odpt:railway': rail }).then(function (list) {
      if (gen !== generation) return;
      var trains = {};
      var date = '', valid = '';
      list.forEach(function (t) {
        trains[t['odpt:trainNumber']] = {
          delay: Number(t['odpt:delay']) || 0,
          from: t['odpt:fromStation'] || '',
          to: t['odpt:toStation'] || '',
          valid: t['dct:valid'] || ''
        };
        if ((t['dc:date'] || '') > date) date = t['dc:date'];
        if ((t['dct:valid'] || '') > valid) valid = t['dct:valid'];
      });
      state.live[rail] = { trains: trains, date: date, valid: valid };
      if (date > state.liveDate) state.liveDate = date;
      delete state.errors[op];
    }, function (e) {
      if (gen !== generation) return;
      state.errors[op] = describeError(op, e);
    });
  });
  return Promise.all(jobs).then(function () { if (gen === generation) render(); });
}

function pollStatus() {
  var gen = generation;
  var ops = {};
  currentIds().forEach(function (id) { ops[operatorOf(id)] = true; });
  var jobs = Object.keys(ops).filter(operatorUsable).map(function (op) {
    return odpt(op, 'TrainInformation', { 'odpt:operator': 'odpt.Operator:' + op }).then(function (list) {
      if (gen !== generation) return;
      list.forEach(function (info) {
        var rail = info['odpt:railway'];
        if (!rail) return;
        state.status[rail] = interpretStatus(info);
      });
      delete state.errors[op];
    }, function (e) {
      if (gen !== generation) return;
      state.errors[op] = describeError(op, e);
    });
  });
  return Promise.all(jobs).then(function () { if (gen === generation) render(); });
}

// ---------------------------------------------------------------------------
// Line status: use the operator's English if given, else translate the
// Japanese with a fixed phrase list (and say it was translated).
// ---------------------------------------------------------------------------
var NORMAL_JA = /平常|遅延はありません|遅れはありません|通常どおり|通常通り/;
var STATE_JA = [
  [/運転を見合わせ|運転見合わせ/, 'Service suspended', 'bad'],
  [/直通運転を中止|直通運転中止/, 'Through service suspended', 'warn'],
  [/一部列車.*運休|運休/, 'Some trains cancelled', 'warn'],
  [/運転を再開|運転再開/, 'Resumed, expect delays', 'warn'],
  [/ダイヤが乱れ|ダイヤ乱れ/, 'Timetable disrupted', 'warn'],
  [/遅れ|遅延/, 'Delays', 'warn']
];
var CAUSE_JA = [
  [/人身事故/, 'person on the tracks'], [/車両故障|車両の故障/, 'train fault'], [/信号/, 'signal problem'],
  [/線路|レール/, 'track problem'], [/停電|架線/, 'power problem'], [/強風/, 'strong winds'],
  [/大雨|雨/, 'heavy rain'], [/雪/, 'snow'], [/地震/, 'earthquake'], [/急病人|お客様救護/, 'passenger taken ill'],
  [/安全確認/, 'safety check'], [/点検/, 'inspection'], [/踏切/, 'level crossing'], [/混雑/, 'crowding'],
  [/ドア/, 'door problem'], [/線内|他社線|他線|直通先/, 'problem on a connecting line']
];

function interpretStatus(info) {
  var text = info['odpt:trainInformationText'] || {};
  var status = info['odpt:trainInformationStatus'] || {};
  var ja = (status.ja || '') + ' ' + (text.ja || '');
  var out = { date: info['dc:date'] || '', valid: info['dct:valid'] || '', translated: false, level: 'ok', text: 'Good service' };

  var abnormal = !!(status.ja || status.en) || (ja.trim() && !NORMAL_JA.test(ja));
  if (!abnormal) return out;

  var level = 'warn', label = 'Disruption';
  for (var i = 0; i < STATE_JA.length; i++) {
    if (STATE_JA[i][0].test(ja)) { label = STATE_JA[i][1]; level = STATE_JA[i][2]; break; }
  }
  out.level = level;
  if (status.en || text.en) {             // operator-provided English
    out.text = status.en ? status.en : label;
    return out;
  }
  var cause = '';
  for (var j = 0; j < CAUSE_JA.length; j++) {
    if (CAUSE_JA[j][0].test(ja)) { cause = CAUSE_JA[j][1]; break; }
  }
  out.text = label + (cause ? ' - ' + cause : '');
  out.translated = true;
  return out;
}

// ---------------------------------------------------------------------------
// Departures
// ---------------------------------------------------------------------------
function currentIds() {
  var st = STATIONS[state.stationKey] || STATIONS.shinjuku;
  return st.ids;
}

function pickCalendarSets(sets, type) {
  // Group by railway + direction; take the best calendar for today in each group.
  var groups = {};
  sets.forEach(function (s) {
    var g = s.railway + '|' + s.direction;
    (groups[g] = groups[g] || []).push(s);
  });
  var out = [];
  Object.keys(groups).forEach(function (g) {
    var prefs = CALENDAR_PREFERENCE[type];
    for (var i = 0; i < prefs.length; i++) {
      var hit = groups[g].filter(function (s) { return s.calendar === prefs[i]; })[0];
      if (hit) { out.push(hit); return; }
    }
  });
  return out;
}

function liveFresh(rail) {
  var l = state.live[rail];
  if (!l) return null;
  if (l.valid && isoToMs(l.valid) < Date.now()) return null;    // past dct:valid: don't use
  return l;
}

function departures(limit) {
  var sd = serviceDay();
  var type = dayType(sd.date);
  var list = [];
  currentIds().forEach(function (stationId) {
    if (!operatorUsable(operatorOf(stationId))) return;
    var sets = state.timetables[stationId];
    if (!sets) return;
    pickCalendarSets(sets, type).forEach(function (set) {
      var live = liveFresh(set.railway);
      set.trains.forEach(function (t) {
        var dep = parseHHMM(t.time);
        if (isNaN(dep)) return;
        var lt = live && live.trains[t.number];
        var delay = lt ? lt.delay / 60 : 0;
        var expected = dep + delay;
        if (expected < sd.minutes - 0.5) return;
        if (dep > sd.minutes + 180) return;                 // nothing past the next 3 hours
        if (t.dest === stationId) return;                   // terminating here: not a departure
        var where = '';
        if (lt) {
          if (lt.from === stationId && !lt.to) where = 'platform';
          else if (lt.to === stationId) where = 'arriving';
        }
        list.push({
          station: stationId, railway: set.railway, time: t.time, dep: dep, expected: expected,
          delay: delay, dest: t.dest, direction: set.direction, type: t.type, platform: t.platform, last: t.last,
          live: !!lt, where: where
        });
      });
    });
  });
  list.sort(function (a, b) { return a.expected - b.expected || a.dep - b.dep; });
  return { rows: list.slice(0, limit), now: sd.minutes, total: list.length };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function badge(railway, small) {
  var info = lineInfo(railway);
  var b = document.createElement('div');
  b.className = 'badge' + (small ? ' small' : '');
  b.style.setProperty('--line-color', info.color);
  b.textContent = info.code;
  return b;
}

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function renderLines() {
  var show = boolProp('showLineStatus', true);
  els.lines.classList.toggle('hidden', !show);
  els.lines.textContent = '';
  if (!show) return;
  var rails = railwaysForStation();
  Object.keys(rails).forEach(function (rail) {
    var op = rails[rail];
    var info = lineInfo(rail);
    var chip = el('div', 'line-chip');
    chip.appendChild(badge(rail, true));
    chip.appendChild(el('span', 'name', info.name.replace(/ Line$/, '')));
    var st = state.status[rail];
    var stateText, level = 'ok';
    if (!operatorUsable(op)) { stateText = 'Needs ODPT key'; level = 'off'; }
    else if (st && !(st.valid && isoToMs(st.valid) < Date.now())) { stateText = st.text; level = st.level; }
    else if (state.errors[op]) { stateText = 'Unavailable'; level = 'off'; }
    else stateText = 'Checking...';
    chip.classList.add(level);
    chip.appendChild(el('span', 'state', stateText));
    if (st && st.translated && level !== 'ok' && operatorUsable(op)) chip.appendChild(el('span', 'tag', '(translated)'));
    els.lines.appendChild(chip);
  });
}

function rowCapacity() {
  var h = els.rows.clientHeight;
  var probe = el('div', 'row');
  els.rows.appendChild(probe);
  var rh = probe.getBoundingClientRect().height || 50;
  els.rows.removeChild(probe);
  return Math.max(1, Math.floor(h / rh));
}

function renderRows() {
  var cap = rowCapacity();
  var d = departures(cap);
  els.rows.textContent = '';

  d.rows.forEach(function (r) {
    var row = el('div', 'row');
    row.appendChild(el('div', 'time', r.time));
    row.appendChild(badge(r.railway, false));

    var dest = el('div', 'dest');
    dest.appendChild(el('div', 'dest-name', r.dest ? stationName(r.dest) : directionName(r.direction)));
    var sub = el('div', 'dest-sub');
    var typeName = trainTypeName(r.type);
    var rest = [lineInfo(r.railway).name];
    if (r.platform) rest.push('Platform ' + r.platform);
    if (r.last) rest.push('Last train');
    if (typeName && !/^Local$/i.test(typeName)) {
      sub.appendChild(el('span', 'type', typeName));
      sub.appendChild(document.createTextNode(' \u00b7 '));
    }
    sub.appendChild(document.createTextNode(rest.join(' \u00b7 ')));
    dest.appendChild(sub);
    row.appendChild(dest);

    var due = el('div', 'due');
    var mins = Math.ceil(r.expected - d.now - 0.25);
    var mainText = mins <= 0 ? 'Now' : mins + ' min';
    if (mins <= 0) row.classList.add('leaving');
    due.appendChild(el('div', 'due-main', mainText));
    var subText = '', subCls = 'due-sub';
    var late = Math.round(r.delay);
    if (late >= 1) { subText = '+' + late + ' min late'; subCls += ' late'; }
    else if (r.where === 'platform') { subText = 'At platform'; subCls += ' live'; }
    else if (r.where === 'arriving') { subText = 'Arriving'; subCls += ' live'; }
    else if (r.live) { subText = 'On time'; subCls += ' live'; }
    else subText = 'Scheduled';
    due.appendChild(el('div', subCls, subText));
    row.appendChild(due);
    els.rows.appendChild(row);
  });

  // Board message for empty / blocked states.
  var msg = '';
  var ids = currentIds();
  var usable = ids.filter(function (id) { return operatorUsable(operatorOf(id)); });
  var errs = Object.keys(state.errors).map(function (k) { return state.errors[k]; });
  if (!usable.length) {
    msg = (STATIONS[state.stationKey] || STATIONS.shinjuku).name +
      "'s lines are Tokyo Metro, which needs a free ODPT key. Register at developer.odpt.org, then paste the key in the widget settings.";
  } else if (!d.rows.length) {
    var loaded = usable.every(function (id) { return state.timetables[id]; });
    if (errs.length) msg = errs[0];
    else if (!loaded || state.loadingStatic) msg = 'Loading timetables...';
    else msg = 'No more departures tonight. First trains from about 05:00.';
  }
  els.message.textContent = msg;
  els.message.classList.toggle('show', !!msg);
}

function renderFoot() {
  var bits = ['Data: ODPT (Toei' + (hasKey() ? ', Tokyo Metro' : '') + ')'];
  if (state.liveDate) bits.push('live ' + isoClock(state.liveDate));
  if (state.timetableDate) bits.push('timetable ' + state.timetableDate.slice(0, 10));
  bits.push('accuracy not guaranteed');
  var errs = Object.keys(state.errors);
  if (errs.length && els.rows.childElementCount) bits.push(state.errors[errs[0]]);
  els.foot.textContent = bits.join(' · ');
}

function renderClock() {
  var j = jstNow();
  els.clock.textContent = pad2(j.getUTCHours()) + ':' + pad2(j.getUTCMinutes());
}

function render() {
  var st = STATIONS[state.stationKey] || STATIONS.shinjuku;
  els.station.textContent = st.name;
  renderClock();
  renderLines();
  renderRows();
  renderFoot();
}

// ---------------------------------------------------------------------------
// Settings / lifecycle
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
}

function readSettings() {
  var key = getIcueProperty('station');
  key = typeof key === 'string' && STATIONS[key] ? key : 'shinjuku';
  var odptKey = getIcueProperty('odptKey');
  odptKey = typeof odptKey === 'string' ? odptKey.trim() : '';
  return { station: key, key: odptKey };
}

var startedOnce = false;
function restart() {
  generation++;
  var gen = generation;
  clearTimeout(timers.live);
  clearTimeout(timers.status);
  state.live = {};
  state.status = {};
  state.errors = {};
  state.liveDate = '';
  state.timetableDate = '';
  state.loadingStatic = true;
  render();

  var ops = {};
  currentIds().forEach(function (id) { if (operatorUsable(operatorOf(id))) ops[operatorOf(id)] = true; });
  var statics = Object.keys(ops).map(loadOperatorStatic);
  var tables = currentIds().filter(function (id) { return operatorUsable(operatorOf(id)); }).map(function (id) {
    return loadTimetable(id).catch(function (e) {
      if (gen === generation) state.errors[operatorOf(id)] = describeError(operatorOf(id), e);
    });
  });

  // Live data doesn't wait for names; the board fills in as each part lands.
  liveLoop(gen);
  statusLoop(gen);
  Promise.all(statics.concat(tables)).then(function () {
    if (gen !== generation) return;
    state.loadingStatic = false;
    render();
  });
}

function liveLoop(gen) {
  if (gen !== generation) return;
  pollLive().then(function () {
    if (gen === generation) timers.live = setTimeout(function () { liveLoop(gen); }, LIVE_MS);
  });
}
function statusLoop(gen) {
  if (gen !== generation) return;
  pollStatus().then(function () {
    if (gen === generation) timers.status = setTimeout(function () { statusLoop(gen); }, STATUS_MS);
  });
}

var lastServiceDate = '';
function tick() {
  // New service day: timetables may be a day old, and the calendar may change.
  var sd = serviceDay().date.toISOString().slice(0, 10);
  if (lastServiceDate && sd !== lastServiceDate) { lastServiceDate = sd; restart(); return; }
  lastServiceDate = sd;
  render();
}

function onIcueDataUpdated() {
  applyStyles();
  var s = readSettings();
  var changed = s.station !== state.stationKey || s.key !== state.key;
  state.stationKey = s.station;
  state.key = s.key;
  if (changed && startedOnce) restart();
  else render();
}

function start() {
  if (startedOnce) return;
  startedOnce = true;
  restart();
  lastServiceDate = serviceDay().date.toISOString().slice(0, 10);
  timers.tick = setInterval(tick, 5000);
  window.addEventListener('resize', render);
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
