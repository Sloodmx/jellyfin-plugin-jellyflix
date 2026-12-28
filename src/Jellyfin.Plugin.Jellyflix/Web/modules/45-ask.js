/* Jellyflix module: ask
   "Did you like it?" right after a movie, or the last episode of a show.
   Asked once per title, when leaving the player, so nothing covers the
   credits. A small card that goes away by itself; on a TV it takes the focus
   so the remote can answer. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.panel || !A.setLike) { return; }

  A.addStrings({
    en: { askTitle: 'Did you like {0}?', askThanks: 'Thanks! Your suggestions will follow.', askLater: 'Not now' },
    fr: { askTitle: 'Avez-vous aim\u00e9 {0}\u00a0?', askThanks: 'Merci\u00a0! Vos suggestions en tiendront compte.', askLater: 'Plus tard' },
    de: { askTitle: 'Hat Ihnen {0} gefallen?', askThanks: 'Danke! Ihre Vorschl\u00e4ge richten sich danach.', askLater: 'Nicht jetzt' },
    es: { askTitle: '\u00bfTe ha gustado {0}?', askThanks: '\u00a1Gracias! Tus sugerencias lo tendr\u00e1n en cuenta.', askLater: 'Ahora no' }
  });

  function tr(jfKey, ourKey, fallback) {
    var fb = typeof A.t === 'function' ? A.t(ourKey) : '';
    if (!fb || fb === ourKey) { fb = fallback != null ? fallback : ourKey; }
    if (typeof A.translate === 'function') {
      try { return A.translate(jfKey, fb); } catch (e) { /* fall back */ }
    }
    return fb;
  }

  var DONE = 0.85; // share of the title that counts as watched to the end
  var SHOW = 15000;
  var last = null; // { item, ratio } of what is playing
  var card = null;
  var ticker = null;
  var tvPanel = null;
  var timers = [];

  function userKey() {
    try {
      return typeof A.userKey === 'function' ? String(A.userKey() || '') : '';
    } catch (e) {
      return '';
    }
  }

  function later(fn, ms) {
    var id = setTimeout(function () {
      var i = timers.indexOf(id);
      if (i >= 0) { timers.splice(i, 1); }
      fn();
    }, ms);
    timers.push(id);
    return id;
  }

  function clearLater() {
    timers.forEach(function (id) { clearTimeout(id); });
    timers = [];
  }

  function videoEl() {
    return document.querySelector('.videoPlayerContainer video, video.htmlvideoplayer');
  }

  function sample() {
    var item = A.playing && A.playing();
    if (!item) { return; }
    var s = document.querySelector('#videoOsdPage .osdPositionSlider');
    var v = videoEl();
    var ratio = Math.max(s ? parseFloat(s.value) / 100 || 0 : 0, v && item.RunTimeTicks ? v.currentTime * 10000000 / item.RunTimeTicks : 0);
    if (!last || last.item.Id !== item.Id) { last = { item: item, ratio: 0 }; }
    if (ratio > 0) { last.ratio = ratio; }
  }

  /* The furthest point is not enough (someone may jump to the end and back):
     keep the position at the moment the player is left. Only run while a
     video is actually playing in the player, never on login/desktop pages. */
  function shouldTrack() {
    if (A.route() !== '/video') { return false; }
    if (!A.playing || !A.playing()) { return false; }
    var v = videoEl();
    return !!(v && !v.paused && !v.ended);
  }

  function stopTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function syncTicker() {
    if (!shouldTrack()) {
      stopTicker();
      return;
    }
    if (!ticker) {
      ticker = setInterval(function () {
        if (!shouldTrack()) { stopTicker(); return; }
        sample();
      }, 1000);
    }
  }

  function onMedia() {
    sample();
    syncTicker();
  }

  ['play', 'pause', 'ended'].forEach(function (ev) {
    document.addEventListener(ev, onMedia, true);
  });
  document.addEventListener('emptied', stopTicker, true);

  function key() {
    var c = A.api();
    var uid = c && typeof c.getCurrentUserId === 'function' ? c.getCurrentUserId() : '';
    return uid ? 'jellyflix-asked-' + uid : '';
  }

  function asked() {
    var k = key();
    if (!k) { return []; }
    try {
      var l = JSON.parse(window.localStorage.getItem(k));
      return Array.isArray(l) ? l : [];
    } catch (e) { return []; }
  }

  function remember(id) {
    var k = key();
    if (!k) { return; }
    try {
      window.localStorage.setItem(k, JSON.stringify([id].concat(asked()).slice(0, 300)));
    } catch (e) { /* private mode */ }
  }

  function wants(it) {
    return it && (it.Type === 'Movie' || it.Type === 'Series') && it.UserData && it.UserData.Played
      && typeof it.UserData.Likes !== 'boolean' && asked().indexOf(it.Id) < 0;
  }

  function hide() {
    if (!card) { return; }
    clearTimeout(card.timer);
    document.removeEventListener('keydown', onKey, true);
    var n = card.node;
    var back = n.contains(document.activeElement) ? card.from : null;
    card = null;
    if (back && back.isConnected) { back.focus({ preventScroll: true }); }
    n.classList.add('is-closing');
    setTimeout(function () { n.remove(); }, 200);
  }

  /* Esc closes the card, unless something opened above it wants the key. */
  function onKey(e) {
    if (!card || e.defaultPrevented || (e.key !== 'Escape' && e.key !== 'Esc' && e.keyCode !== 27)) { return; }
    if (A.panelOpen() || A.chrome.menu() || document.querySelector('.dialog.opened, dialog[open], .MuiModal-root:not(.MuiModal-hidden)')) { return; }
    e.preventDefault();
    e.stopPropagation();
    hide();
  }

  function fill(box, it, close) {
    var row = A.el('div', 'nf-ask-row');
    [[true, 'thumb_up', 'like'], [false, 'thumb_down', 'dislike']].forEach(function (d) {
      var b = A.el('button', 'nf-ask-btn');
      b.type = 'button';
      b.appendChild(A.icon(d[1]));
      b.appendChild(A.el('span', null, tr(d[2] === 'like' ? 'Like' : 'Dislike', d[2], d[2] === 'like' ? 'Like' : 'Dislike')));
      b.addEventListener('click', function () {
        if (row._busy || !A.api()) { return; }
        var uk = userKey();
        if (!uk) { return; }
        row._busy = true;
        A.setLike(it, d[0]).then(function () {
          if (userKey() !== uk || !A.api()) { return; }
          // The page under the card may show the same thumbs.
          document.querySelectorAll('.mainDetailButtons[data-thumbs="' + it.Id + '"]').forEach(function (n) { n.removeAttribute('data-thumbs'); });
          A.schedule();
          var p = A.el('p', 'nf-ask-thanks', A.t('askThanks'));
          p.setAttribute('role', 'status');
          row.replaceWith(p);
          later(function () {
            if (userKey() === uk) { close(); }
          }, 1800);
        }, function () { row._busy = false; });
      });
      row.appendChild(b);
    });
    box.appendChild(row);
    return row;
  }

  function show(it) {
    if (!A.api()) { return; }
    var uk = userKey();
    if (!uk) { return; }
    remember(it.Id);
    var title = A.t('askTitle', it.Name);
    if (A.isTv()) {
      var p = A.panel({
        cls: 'nf-ask nf-ask-tv',
        title: title,
        onClose: function () {
          if (tvPanel === p) { tvPanel = null; }
        },
        build: function (body) {
          var row = fill(body, it, function () {
            if (userKey() === uk && p.isOpen()) { p.close(); }
          });
          var laterBtn = A.el('button', 'nf-ask-btn', A.t('askLater'));
          laterBtn.type = 'button';
          laterBtn.addEventListener('click', function () { p.close(); });
          row.appendChild(laterBtn);
        }
      });
      tvPanel = p;
      later(function () {
        if (userKey() === uk && p.isOpen()) { p.close(); }
      }, SHOW * 2);
      return;
    }
    hide();
    var n = A.el('div', 'nf-ask nf-ask-card');
    n.setAttribute('role', 'region');
    n.setAttribute('aria-label', title);
    n.appendChild(A.el('p', 'nf-ask-title', title));
    var x = A.el('button', 'nf-ask-close');
    x.type = 'button';
    x.setAttribute('aria-label', A.t('askLater'));
    x.appendChild(A.icon('close'));
    function closeCard() {
      if (card && card.node === n) { hide(); }
    }
    x.addEventListener('click', closeCard);
    n.appendChild(x);
    fill(n, it, closeCard);
    document.body.appendChild(n);
    card = {
      node: n,
      from: null, // where the keyboard came from
      timer: setTimeout(function () {
        if (userKey() === uk) { closeCard(); }
      }, SHOW)
    };
    document.addEventListener('keydown', onKey, true);
    n.addEventListener('focusin', function (e) {
      if (card && card.node === n && !(card.from && card.from.isConnected) && e.relatedTarget && !n.contains(e.relatedTarget)) { card.from = e.relatedTarget; }
    });
    // Reading or aiming at it: no hurry.
    n.addEventListener('pointerenter', function () {
      if (card && card.node === n) { clearTimeout(card.timer); }
    });
    n.addEventListener('pointerleave', function () {
      if (card && card.node === n) {
        clearTimeout(card.timer);
        card.timer = setTimeout(function () {
          if (card && card.node === n && userKey() === uk) { hide(); }
        }, 5000);
      }
    });
  }

  function check(id, retry, expectedUk) {
    var uk = expectedUk || userKey();
    if (!uk || !A.api()) { return; }
    if (expectedUk && userKey() !== expectedUk) { return; }
    A.forgetItem(id);
    var req;
    try {
      req = A.getItem(id);
    } catch (e) {
      return;
    }
    Promise.resolve(req).then(function (it) {
      if (userKey() !== uk || !A.api()) { return; }
      if (A.route() === '/video') { return; }
      if (wants(it)) {
        if (!A.panelOpen()) { show(it); }
      } else if (retry && it && it.UserData && !it.UserData.Played) {
        // The server may still be saving the end of the title.
        later(function () {
          if (userKey() === uk && A.api()) { check(id, false, uk); }
        }, 2500);
      }
    }).catch(function () { /* never in the way */ });
  }

  document.addEventListener('jellyflix:user', function () {
    clearLater();
    stopTicker();
    last = null;
    hide();
    if (tvPanel && typeof tvPanel.isOpen === 'function' && tvPanel.isOpen()) {
      try { tvPanel.close(); } catch (e) { /* panel already gone */ }
    }
    tvPanel = null;
  });

  document.addEventListener('jellyflix:stale', function (e) {
    if (!e.detail || e.detail.reason !== 'playback' || !last) { return; }
    var seen = last;
    last = null;
    if (seen.ratio < DONE) { return; }
    if (seen.item.Type === 'Movie') {
      check(seen.item.Id, true);
    } else if (seen.item.Type === 'Episode' && seen.item.SeriesId) {
      check(seen.item.SeriesId, true); // only once every episode is watched
    }
  });

  function onRoute(route) {
    if (route === '/video') {
      hide();
      syncTicker();
    } else {
      stopTicker();
    }
  }

  A.module('ask', {
    route: onRoute,
    run: onRoute
  });
})();
