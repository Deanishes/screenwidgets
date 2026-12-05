/* YouTube Player - plays a YouTube video or playlist inside the widget.
   Link comes from the widget settings; tap toggles play/pause. */

icueEvents = {
  onDataUpdated: onIcueDataUpdated,
  onICUEInitialized: onIcueInitialized
};

var player = null;
var ready = false;
var apiFailed = false;
var loadedKey = '';       // what's loaded, so settings changes don't restart the video
var mutedFallback = false;
var soundTimer = null;

var els = {
  root: document.getElementById('root'),
  frame: document.getElementById('frame'),
  shield: document.getElementById('shield'),
  prev: document.getElementById('prev'),
  next: document.getElementById('next'),
  messageText: document.getElementById('message-text')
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

// Accepts watch / youtu.be / shorts / live / embed / playlist links, or a bare 11-char id.
function parseLink(text) {
  text = String(text || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return { videoId: text, list: '', start: 0 };
  if (!/^https?:\/\//i.test(text)) text = 'https://' + text;
  var u;
  try { u = new URL(text); } catch (e) { return null; }
  var host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
  var id = '';
  if (host === 'youtu.be') id = u.pathname.split('/')[1] || '';
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
    else {
      var m = u.pathname.match(/^\/(shorts|live|embed|v)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  } else {
    return null;
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) id = '';
  var list = u.searchParams.get('list') || '';
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(list)) list = '';
  if (!id && !list) return null;
  return { videoId: id, list: list, start: parseStart(u.searchParams.get('t') || u.searchParams.get('start') || '') };
}

function parseStart(t) {
  if (/^\d+s?$/.test(t)) return parseInt(t, 10);
  var m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return (parseInt(m[1] || 0, 10) * 3600) + (parseInt(m[2] || 0, 10) * 60) + parseInt(m[3] || 0, 10);
}

function showMessage(text) {
  els.root.classList.toggle('has-message', !!text);
  els.messageText.textContent = text || '';
}

function showVideo(on) {
  els.frame.classList.toggle('hidden', !on);
}

// ---------------------------------------------------------------------------
// Styles / settings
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

function applyPlayerSettings() {
  if (!player || !ready) return;
  player.setVolume(clampRange(getIcueProperty('videoVolume'), 0, 100, 100));
  if (player.setLoop) player.setLoop(boolProp('loopVideo', false));   // playlists
}

// ---------------------------------------------------------------------------
// Loading what the settings ask for
// ---------------------------------------------------------------------------
function syncVideo() {
  if (apiFailed) return;
  var raw = getIcueProperty('videoLink');
  if (!raw) {
    loadedKey = '';
    if (player && ready) player.stopVideo();
    showVideo(false);
    setPaused(false);
    showMessage('Paste a YouTube video or playlist link in the widget settings');
    return;
  }
  var link = parseLink(raw);
  if (!link) {
    loadedKey = '';
    showVideo(false);
    showMessage("That doesn't look like a YouTube link");
    return;
  }
  if (!player || !ready) { showMessage('Loading...'); return; }

  var key = link.videoId + '|' + link.list + '|' + link.start;
  if (key === loadedKey) return;
  loadedKey = key;

  var auto = boolProp('autoPlay', true);
  els.root.classList.toggle('is-playlist', !!link.list);
  showMessage('');
  showVideo(true);
  setPaused(!auto);
  applyPlayerSettings();

  if (link.list) {
    var opts = { listType: 'playlist', list: link.list, index: 0, startSeconds: link.start };
    if (auto) player.loadPlaylist(opts); else player.cuePlaylist(opts);
  } else {
    var vopts = { videoId: link.videoId, startSeconds: link.start };
    if (auto) player.loadVideoById(vopts); else player.cueVideoById(vopts);
  }
  if (auto) checkSound();
}

// Autoplay with sound can be blocked until the screen is touched.
// Rather than show nothing, start muted; the first tap turns sound on.
function checkSound() {
  clearTimeout(soundTimer);
  soundTimer = setTimeout(function () {
    if (!player || !ready || !loadedKey) return;
    var s = player.getPlayerState();
    if (s !== 1 && s !== 3 && s !== 2) {
      mutedFallback = true;
      player.mute();
      player.playVideo();
    }
  }, 2500);
}

// ---------------------------------------------------------------------------
// Touch
// ---------------------------------------------------------------------------
function setPaused(p) {
  els.root.classList.toggle('is-paused', !!p);
}

els.shield.addEventListener('click', function () {
  if (!player || !ready || !loadedKey) return;
  if (mutedFallback) {            // first tap after a muted autostart: just turn sound on
    mutedFallback = false;
    player.unMute();
    applyPlayerSettings();
    if (player.getPlayerState() === 1) return;
  }
  if (player.getPlayerState() === 1) player.pauseVideo();
  else player.playVideo();
});

els.prev.addEventListener('click', function (e) {
  e.stopPropagation();
  if (player && ready) player.previousVideo();
});
els.next.addEventListener('click', function (e) {
  e.stopPropagation();
  if (player && ready) player.nextVideo();
});

// ---------------------------------------------------------------------------
// YouTube IFrame API
// ---------------------------------------------------------------------------
var ERRORS = {
  2: "That link's video id isn't valid",
  5: "This video can't play here (HTML5 player error)",
  100: 'Video not found - removed or private',
  101: "The uploader doesn't allow this video to play outside YouTube",
  150: "The uploader doesn't allow this video to play outside YouTube",
  153: "YouTube won't play inside iCUE here (error 153). Tell Claude - a tiny helper fixes this."
};

function onYouTubeIframeAPIReady() {
  var vars = {
    autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3,
    rel: 0, playsinline: 1, modestbranding: 1, cc_load_policy: 0
  };
  if (/^https?:$/.test(location.protocol)) vars.origin = location.origin;
  player = new YT.Player('player', {
    host: 'https://www.youtube-nocookie.com',
    width: '100%',
    height: '100%',
    playerVars: vars,
    events: {
      onReady: function () {
        ready = true;
        applyPlayerSettings();
        syncVideo();
      },
      onStateChange: function (e) {
        setPaused(e.data === 2 || e.data === 5);   // paused, or cued and waiting for a tap
        if (e.data === 1) showMessage('');
        if (e.data === 0) {                         // ended
          if (boolProp('loopVideo', false) && !els.root.classList.contains('is-playlist')) {
            player.seekTo(0); player.playVideo();
          } else {
            showVideo(false);                       // hide YouTube's end screen
            setPaused(false);
            loadedKey = '';                         // tapping the link again in settings restarts it
          }
        }
      },
      onError: function (e) {
        showVideo(false);
        setPaused(false);
        showMessage(ERRORS[e.data] || ('YouTube error ' + e.data));
      }
    }
  });
}
window.onYouTubeIframeAPIReady = onYouTubeIframeAPIReady;

function loadApi() {
  var tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  tag.onerror = function () {
    apiFailed = true;
    showMessage("Can't reach YouTube - check the internet connection and the widget's permissions in iCUE");
  };
  document.body.appendChild(tag);
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
var started = false;
function start() {
  if (started) return;
  started = true;
  showMessage('Loading...');
  loadApi();
}

function onIcueDataUpdated() {
  applyStyles();
  applyPlayerSettings();
  syncVideo();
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
