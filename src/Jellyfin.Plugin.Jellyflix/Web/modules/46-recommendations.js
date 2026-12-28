/* Jellyflix module: recommendations
   Jellyfin Enhanced asks Seerr for its "Recommendations" tab only once the tab is
   open. It keeps the answers for 30 minutes, and builds the page into any visible
   placeholder on Home: once Home is idle, it is given one out of sight, removed
   when the rows and first posters are in. The real tab then opens from the cache.
   The built page itself is not reused: Jellyfin's scrollers and their arrows stop
   working when they are moved. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  var SEL = '.jellyfinenhanced.recommendations';
  var FRESH_MS = 28 * 60 * 1000; // just under Jellyfin Enhanced's own cache
  var RETRY_MS = 5 * 60 * 1000;
  var IDLE_MS = 1500;
  var POSTERS_MS = 4000;
  var GIVE_UP_MS = 45000;
  var holder = null;
  var waiting = false;
  var nextAt = 0;
  var doneFor = '';

  function user() {
    try { return A.api().getCurrentUserId() || ''; } catch (e) { return ''; }
  }

  function onHome() { return /^#\/home(\.html)?([?#]|$)|^$/.test(window.location.hash); }

  function wanted() {
    var c = (window.JellyfinEnhanced && window.JellyfinEnhanced.pluginConfig) || {};
    var net = navigator.connection;
    return !!(c.RecommendationsPageEnabled && (c.RecommendationsUseCustomTabs || c.RecommendationsUseNativeTab)) &&
      !A.isTv() && !(net && net.saveData);
  }

  function due() { return !holder && (Date.now() >= nextAt || doneFor !== user()); }

  /* The tab itself, when Jellyfin Enhanced has filled it. */
  function tabFilled() {
    return Array.prototype.some.call(document.querySelectorAll(SEL), function (n) {
      return !(holder && holder.contains(n)) && n.firstElementChild;
    });
  }

  function finish(ms) {
    holder.remove();
    holder = null;
    nextAt = Date.now() + ms;
  }

  function follow(startedAt, rowsAt) {
    setTimeout(function () {
      if (!holder) { return; }
      var now = Date.now();
      var rows = rowsAt || (holder.querySelector('.card') ? now : 0);
      if (user() !== doneFor) { finish(0); }
      else if (rows && (now - rows > POSTERS_MS || tabFilled())) { finish(FRESH_MS); }
      else if (tabFilled() || !onHome()) { finish(0); }
      else if (now - startedAt > GIVE_UP_MS) { finish(RETRY_MS); }
      else { follow(startedAt, rows); }
    }, 300);
  }

  function prepare() {
    waiting = false;
    if (!due() || !onHome() || document.hidden || !user() || !wanted() || tabFilled()) { return; }
    doneFor = user();
    holder = A.el('div', 'amb-reco-ready');
    holder.setAttribute('aria-hidden', 'true');
    holder.inert = true;
    holder.appendChild(A.el('div', 'jellyfinenhanced recommendations'));
    // First in the page: Jellyfin Enhanced takes the last visible placeholder, so an open tab always wins.
    document.body.insertBefore(holder, document.body.firstChild);
    follow(Date.now(), 0);
  }

  A.module('recommendations', {
    run: function () {
      if (waiting || !window.JellyfinEnhanced || !onHome() || !due() || !document.querySelector('.nf-row:not(.is-loading)')) { return; }
      waiting = true;
      setTimeout(function () {
        if (window.requestIdleCallback) { window.requestIdleCallback(prepare, { timeout: 3000 }); }
        else { prepare(); }
      }, IDLE_MS);
    }
  });
})();
