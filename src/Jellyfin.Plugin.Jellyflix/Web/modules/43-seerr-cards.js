/* Jellyflix module: Seerr cards
   Jellyfin Enhanced writes "no information" on a Seerr card when the list it came
   from has no summary in the user's language, even if the title has one. When such
   a card is opened, the summary comes from another card of the same title, or else
   from the title's own Seerr details (Seerr falls back to English there). */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  var MAX = 500; // same cut as Jellyfin Enhanced
  var RETRY_MS = 60 * 1000;
  var FETCH = { tv: 'fetchTvShowDetails', movie: 'fetchMovieDetails', collection: 'fetchCollectionDetails' };
  // user|type|id -> { text, busy, retryAt }, for the session, titles without a summary included.
  var known = Object.create(null);
  var opened = null;
  // Jellyfin Enhanced draws an open card again (rights, settings). The core's
  // observer leaves paged rows out, so the opened posters alone are watched.
  var redrawn = new MutationObserver(paintAll);

  function cut(s) { return typeof s === 'string' ? s.trim().slice(0, MAX) : ''; }

  function ask(type, id) {
    var api = window.JellyfinEnhanced.jellyseerrAPI;
    var entry = { text: '', busy: true, retryAt: 0 };
    function done(details) {
      entry.busy = false;
      entry.text = cut(details && details.overview);
      if (!details) { entry.retryAt = Date.now() + RETRY_MS; }
      paintAll();
    }
    if (!api || !FETCH[type] || typeof api[FETCH[type]] !== 'function') { return null; }
    Promise.resolve(api[FETCH[type]](id, { throwOnError: true, skipRetry: true }))
      .then(done, function () { done(null); });
    return entry;
  }

  /* Only a card the user opened may send a request. */
  function paint(box, mayAsk) {
    var card = box.closest('.jellyseerr-card');
    var link = card && card.querySelector('.jellyseerr-more-info-link[data-tmdb-id]');
    var content = box.querySelector('.content');
    if (!link || !content) { return; }
    var type = link.getAttribute('data-media-type');
    var id = link.getAttribute('data-tmdb-id');
    var key = A.userKey() + '|' + type + '|' + id;
    var none = cut(window.JellyfinEnhanced.t('jellyseerr_card_no_info'));
    var text = cut(content.textContent);
    var entry = known[key];
    if (text && text !== none && !content.hasAttribute('aria-busy')) {
      if (!entry || !(entry.busy || entry.text)) { known[key] = { text: text }; }
      return;
    }
    if (mayAsk && (!entry || (entry.retryAt && Date.now() >= entry.retryAt))) {
      entry = known[key] = ask(type, id);
    }
    if (!entry) { return; }
    var show = entry.busy ? '…' : entry.text || none;
    if (content.textContent !== show) { content.textContent = show; }
    if (entry.busy) { content.setAttribute('aria-busy', 'true'); } else { content.removeAttribute('aria-busy'); }
  }

  function ready() { return window.JellyfinEnhanced && typeof window.JellyfinEnhanced.t === 'function'; }

  function paintAll() {
    if (!ready()) { return; }
    Array.prototype.forEach.call(document.querySelectorAll('.jellyseerr-overview'), function (box) { paint(box, false); });
  }

  /* Jellyfin Enhanced adds the summary during these events: the next frame is
     after it and before anything is drawn, so "no information" never flashes. */
  function onOpen(e) {
    var card = ready() && e.target && e.target.closest && e.target.closest('.jellyseerr-card');
    if (!card) { return; }
    if (!opened) {
      window.requestAnimationFrame(function () {
        var box = opened.querySelector('.jellyseerr-overview');
        opened = null;
        if (!box) { return; }
        redrawn.observe(box.parentNode, { childList: true });
        paintAll(); // takes in the summaries already on the page
        paint(box, true);
      });
    }
    opened = card;
  }

  ['mouseover', 'touchend', 'click', 'keydown', 'focusin'].forEach(function (type) {
    document.addEventListener(type, onOpen, { capture: true, passive: true });
  });
})();
