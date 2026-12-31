/* Jellyflix module: Seerr cards
   Jellyfin Enhanced writes "no information" on a Seerr card when the list it came
   from has no summary in the user's language, even if the title has one. When such
   a card is opened, the summary comes from another card of the same title, else from
   the title's own Seerr details, else from TMDb through the Jellyflix server: Seerr's
   "English" fallback is in its own display language, so a French Seerr has none.
   A title without a summary anywhere shows its poster and the request button only. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  var MAX = 500; // same cut as Jellyfin Enhanced
  var RETRY_MS = 5 * 1000; // after a failure
  var SEERR_MS = 6 * 1000; // then TMDb is asked
  var FETCH = { tv: 'fetchTvShowDetails', movie: 'fetchMovieDetails', collection: 'fetchCollectionDetails' };
  // user|type|id -> { text, busy, retryAt }, for the session, titles without a summary included.
  var known = Object.create(null);
  var opened = null;
  // Jellyfin Enhanced draws an open card again (rights, settings). The core's
  // observer leaves paged rows out, so the opened posters alone are watched.
  var redrawn = new MutationObserver(paintAll);

  function cut(s) { return typeof s === 'string' ? s.trim().slice(0, MAX) : ''; }

  /* Seerr's details of a title; null when they did not come. */
  function fromSeerr(type, id) {
    var api = window.JellyfinEnhanced.jellyseerrAPI;
    if (!api || typeof api[FETCH[type]] !== 'function') { return Promise.resolve(null); }
    return new Promise(function (resolve) {
      window.setTimeout(resolve, SEERR_MS, null);
      Promise.resolve(api[FETCH[type]](id, { throwOnError: true, skipRetry: true })).then(resolve, function (e) {
        // 403: above the user's parental limit, so not from elsewhere either.
        resolve(e && e.status === 403 ? { refused: true } : null);
      });
    });
  }

  function fromTmdb(type, id) {
    var c = A.api();
    if (!c) { return Promise.resolve(null); }
    return Promise.resolve(c.getJSON(c.getUrl('Jellyflix/Overview/' + type + '/' + encodeURIComponent(id), { language: document.documentElement.lang || '' })))
      .catch(function () { return null; });
  }

  function ask(type, id) {
    var entry = { text: '', busy: true, retryAt: 0 };
    function done(text, failed) {
      entry.busy = false;
      entry.text = text;
      if (!text && failed) { entry.retryAt = Date.now() + RETRY_MS; }
      paintAll();
    }
    fromSeerr(type, id).then(function (details) {
      var text = cut(details && details.overview);
      // Spoiler Guard hides what this user should not read.
      if (text || (details && (details.refused || details.jeSpoilerGuard))) { return done(text, false); }
      return fromTmdb(type, id).then(function (answer) {
        done(cut(answer && answer.Overview), !details || !answer);
      });
    });
    return entry;
  }

  /* Only a card the user opened may send a request. */
  function paint(box, mayAsk) {
    var card = box.closest('.jellyseerr-card');
    var link = card && card.querySelector('.jellyseerr-more-info-link[data-tmdb-id]');
    var content = box.querySelector('.content');
    var type = link && link.getAttribute('data-media-type');
    if (!content || !FETCH[type]) { return; }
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
    box.classList.toggle('nf-no-text', !entry.busy && !entry.text);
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
