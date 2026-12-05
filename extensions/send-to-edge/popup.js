var els = {
  now: document.getElementById('now'),
  sub: document.getElementById('sub'),
  cast: document.getElementById('cast'),
  toggle: document.getElementById('toggle'),
  stop: document.getElementById('stop'),
  msg: document.getElementById('msg')
};
var activeTab = null;
var edge = null;

function message(text, good) {
  els.msg.textContent = text || '';
  els.msg.className = 'msg' + (good ? ' ok' : '');
}

function describePlayer(p) {
  if (!p || p.age < 0 || p.age > 10) return 'Widget not connected - is it on the Edge?';
  var map = {
    playing: 'Playing', paused: 'Paused', buffering: 'Loading', loading: 'Loading',
    ended: 'Finished', idle: 'Idle', error: "This video can't be embedded",
    noyoutube: "Widget can't reach YouTube"
  };
  var text = map[p.state] || p.state;
  if (p.muted && p.state === 'playing') text += ' (muted: iCUE blocked sound)';
  return text;
}

function render() {
  var onYouTubeVideo = !!(activeTab && parseYouTubeId(activeTab.url || ''));
  var helperUp = !!edge;
  var hasVideo = helperUp && !!edge.videoId;

  els.cast.disabled = !(helperUp && onYouTubeVideo);
  els.toggle.disabled = !hasVideo;
  els.stop.disabled = !hasVideo;

  if (!helperUp) {
    els.now.textContent = 'Cast Helper not running';
    els.sub.textContent = 'Start it with start-cast-helper.cmd';
    return;
  }
  els.now.textContent = hasVideo ? (edge.title || edge.videoId) : 'Nothing playing';
  els.sub.textContent = hasVideo ? describePlayer(edge.player) : (onYouTubeVideo ? '' : 'Open a YouTube video to send it');
  els.toggle.textContent = hasVideo && edge.player && edge.player.state === 'paused' ? 'Play' : 'Pause';
}

function refresh() {
  return getEdgeState().then(function (s) { edge = s; render(); }, function () { edge = null; render(); });
}

els.cast.addEventListener('click', function () {
  els.cast.disabled = true;
  message('Sending...', true);
  castFromTab(activeTab).then(function () {
    message('Sent to the Edge', true);
    setTimeout(refresh, 300);
  }, function (err) {
    message(err.message);
    refresh();
  });
});

els.toggle.addEventListener('click', function () {
  var action = els.toggle.textContent === 'Play' ? 'play' : 'pause';
  controlEdge(action).then(function () { message(''); setTimeout(refresh, 400); }, function (e) { message(e.message); });
});

els.stop.addEventListener('click', function () {
  controlEdge('stop').then(function () { message(''); refresh(); }, function (e) { message(e.message); });
});

chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
  activeTab = tabs && tabs[0];
  refresh();
  setInterval(refresh, 1500);
});
