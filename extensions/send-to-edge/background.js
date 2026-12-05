importScripts('common.js');

var MENU_ID = 'send-to-edge';
var YT_PATTERNS = [
  '*://*.youtube.com/*', '*://youtube.com/*', '*://youtu.be/*'
];

chrome.runtime.onInstalled.addListener(function () {
  chrome.contextMenus.removeAll(function () {
    // On a YouTube video page (right-click the page or the video)...
    chrome.contextMenus.create({
      id: MENU_ID + '-page',
      title: 'Send to Xeneon Edge',
      contexts: ['page', 'video'],
      documentUrlPatterns: YT_PATTERNS
    });
    // ...or on any link to a YouTube video, anywhere (thumbnails, search results).
    chrome.contextMenus.create({
      id: MENU_ID + '-link',
      title: 'Send link to Xeneon Edge',
      contexts: ['link'],
      targetUrlPatterns: YT_PATTERNS
    });
  });
});

function flash(text, color, title) {
  chrome.action.setBadgeBackgroundColor({ color: color });
  chrome.action.setBadgeText({ text: text });
  chrome.action.setTitle({ title: title });
  setTimeout(function () {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setTitle({ title: 'Send to Xeneon Edge' });
  }, 4000);
}

function ok(result) { flash('✓', '#2e7d32', 'Playing on Edge: ' + ((result && result.title) || 'video')); }
function fail(err) { flash('!', '#c62828', 'Send to Xeneon Edge: ' + err.message); }

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === MENU_ID + '-link') {
    var id = parseYouTubeId(info.linkUrl || '');
    if (!id) { fail(new Error('That link is not a YouTube video')); return; }
    castVideo(id, parseStartTime(info.linkUrl), info.selectionText || '').then(ok, fail);
  } else if (tab) {
    castFromTab(tab).then(ok, fail);
  }
});

chrome.commands.onCommand.addListener(function (command, tab) {
  if (command !== 'cast-current') return;
  var go = function (t) { if (t) castFromTab(t).then(ok, fail); };
  if (tab) go(tab);
  else chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) { go(tabs[0]); });
});
