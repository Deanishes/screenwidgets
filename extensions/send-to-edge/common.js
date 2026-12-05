// Shared by the popup and the background service worker.

var EDGE_HELPER = 'http://localhost:51724';

// Returns the 11-character video id for YouTube watch/shorts/live/youtu.be/embed URLs, or ''.
function parseYouTubeId(url) {
  var u;
  try { u = new URL(url); } catch (e) { return ''; }
  var host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
  var id = '';
  if (host === 'youtu.be') {
    id = u.pathname.split('/')[1] || '';
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') {
      id = u.searchParams.get('v') || '';
    } else {
      var m = u.pathname.match(/^\/(shorts|live|embed|v)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
}

// "t" / "start" URL parameter in seconds: 90, 90s, 1m30s, 1h2m3s.
function parseStartTime(url) {
  var u;
  try { u = new URL(url); } catch (e) { return 0; }
  var t = u.searchParams.get('t') || u.searchParams.get('start') || '';
  if (/^\d+s?$/.test(t)) return parseInt(t, 10);
  var m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return (parseInt(m[1] || 0, 10) * 3600) + (parseInt(m[2] || 0, 10) * 60) + parseInt(m[3] || 0, 10);
}

function helperRequest(method, path) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { ctrl.abort(); }, 2500);
  return fetch(EDGE_HELPER + path, { method: method, cache: 'no-store', signal: ctrl.signal })
    .then(function (r) {
      clearTimeout(timer);
      return r.json().then(function (body) {
        if (!r.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + r.status);
        return body;
      });
    }, function () {
      clearTimeout(timer);
      throw new Error('Cast Helper is not running on this PC');
    });
}

function getEdgeState() {
  return helperRequest('GET', '/state');
}

function castVideo(videoId, startSeconds, title) {
  var q = '?v=' + encodeURIComponent(videoId) +
    '&t=' + Math.max(0, Math.floor(startSeconds || 0)) +
    '&title=' + encodeURIComponent((title || '').slice(0, 200));
  return helperRequest('POST', '/cast' + q);
}

function controlEdge(action) {
  return helperRequest('POST', '/control?action=' + action);
}

// Runs inside the YouTube tab: reads the playing video's time and the title.
function readYouTubeTab() {
  var v = document.querySelector('video.html5-main-video') || document.querySelector('video');
  var title = document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '');
  return { url: location.href, time: v ? v.currentTime : 0, title: title };
}

// Runs inside the YouTube tab after a successful cast.
function pauseYouTubeTab() {
  document.querySelectorAll('video').forEach(function (v) { if (!v.paused) v.pause(); });
}

// Casts whatever YouTube video is open in `tab`, starting where it is now,
// then pauses it in Chrome. Resolves to { title } or throws with a readable message.
function castFromTab(tab) {
  var id = parseYouTubeId(tab.url || '');
  if (!id) return Promise.reject(new Error('Open a YouTube video first'));
  return chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readYouTubeTab })
    .then(function (results) {
      var info = (results && results[0] && results[0].result) || {};
      var start = info.time || parseStartTime(tab.url);
      var title = info.title || tab.title || '';
      return castVideo(id, start, title).then(function () {
        return chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pauseYouTubeTab })
          .catch(function () {})
          .then(function () { return { title: title }; });
      });
    }, function () {
      // Couldn't read the page (rare): cast from the URL alone.
      return castVideo(id, parseStartTime(tab.url), tab.title || '').then(function () { return { title: tab.title || '' }; });
    });
}
