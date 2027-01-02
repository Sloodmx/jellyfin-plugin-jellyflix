/* Jellyflix module: nf-preview - StreamFlix hover mini card
   Adapted from StreamFlix (GPLv3). 12px rounded card, 16:9 image,
   white pill play button, round list/more buttons, meta, genres. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }
  A.hoverOwner = 'nf-preview';

  A.addStrings({
    en: { nfpMenu: 'Options', nfpMenuUnavailable: 'Options menu is unavailable', nfpMore: 'More info', nfpEp: 'S{0}:E{1}', nfpOf: '{0} of {1}', nfpPlay: 'Play', nfpResume: 'Resume',
      nfpConfirmOn: 'Mark the whole series/season as watched?', nfpConfirmOff: 'Mark the whole series/season as unwatched?' },
    fr: { nfpMenu: 'Options', nfpMenuUnavailable: 'Le menu des options n\u2019est pas disponible', nfpMore: 'Plus d\u2019infos', nfpEp: 'S{0}:\u00c9{1}', nfpOf: '{0} sur {1}', nfpPlay: 'Lecture', nfpResume: 'Reprendre',
      nfpConfirmOn: 'Marquer toute la s\u00e9rie/la saison comme vue ?', nfpConfirmOff: 'Marquer toute la s\u00e9rie/la saison comme non vue ?' },
    de: { nfpMenu: 'Optionen', nfpMenuUnavailable: 'Das Optionsmen\u00fc ist nicht verf\u00fcgbar', nfpMore: 'Mehr Infos', nfpEp: 'S{0}:F{1}', nfpOf: '{0} von {1}', nfpPlay: 'Abspielen', nfpResume: 'Fortsetzen',
      nfpConfirmOn: 'Ganze Serie/Staffel als gesehen markieren?', nfpConfirmOff: 'Ganze Serie/Staffel als ungesehen markieren?' },
    es: { nfpMenu: 'Opciones', nfpMenuUnavailable: 'El men\u00fa de opciones no est\u00e1 disponible', nfpMore: 'M\u00e1s info', nfpEp: 'S{0}:E{1}', nfpOf: '{0} de {1}', nfpPlay: 'Reproducir', nfpResume: 'Reanudar',
      nfpConfirmOn: '\u00bfMarcar toda la serie/temporada como vista?', nfpConfirmOff: '\u00bfMarcar toda la serie/temporada como no vista?' }
  });

  function tr(key, fallback) {
    if (typeof A.translate === 'function') {
      try {
        var s = A.translate(key, fallback);
        if (s != null && s !== '') { return s; }
      } catch (e) { /* silent */ }
    }
    return fallback;
  }
  function userKey() {
    if (typeof A.userKey === 'function') {
      try {
        var k = A.userKey();
        if (k) { return String(k); }
      } catch (e) { /* fall through */ }
    }
    var c = A.api ? A.api() : null;
    if (!c) { return 'anon'; }
    var uid = '', sid = '';
    try { uid = c.getCurrentUserId ? (c.getCurrentUserId() || '') : ''; } catch (e) { uid = ''; }
    try { sid = typeof c.serverId === 'function' ? (c.serverId() || '') : (c.serverId || ''); } catch (e) { sid = ''; }
    return (sid || '') + '|' + (uid || '');
  }

  var TYPES = { Movie: 1, Series: 1, Episode: 1, Season: 1, BoxSet: 1, MusicVideo: 1, Video: 1 };
  // Row cards open faster than the Top 10 (which lifts on hover, so it
  // already gives instant feedback).
  var OPEN_DELAY = 400;
  var OPEN_DELAY_CARD = 220;
  var PREFETCH_DELAY = 800;
  var st = { node: null, card: null, id: null, enter: null, leave: null, prefetchTimer: null, focusBefore: null, seq: 0, proxy: null, keyboard: false, dismissed: null };
  var routeTimers = [];

  function later(fn, ms) {
    var id = setTimeout(function () {
      var i = routeTimers.indexOf(id);
      if (i >= 0) { routeTimers.splice(i, 1); }
      fn();
    }, ms);
    routeTimers.push(id);
    return id;
  }
  function clearRouteTimers() {
    routeTimers.forEach(function (id) { clearTimeout(id); });
    routeTimers = [];
    if (st.proxy && st.proxy.parentNode) { st.proxy.remove(); }
    st.proxy = null;
  }

  function enabled() {
    var c = A.cfg || {};
    return c.HoverPreview !== false && document.documentElement.classList.contains('amb-mouse') && !A.isTv() && !A.isPhone();
  }

  function allowPrefetch() {
    try {
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c) { return true; }
      if (c.saveData) { return false; }
      var et = String(c.effectiveType || '');
      if (et === 'slow-2g' || et === '2g') { return false; }
    } catch (e) { /* silent */ }
    return true;
  }

  function cardOf(t) {
    return t && t.closest ? t.closest('.card[data-id], .amb-top10-item[data-id]') : null;
  }

  function overlayVisible(node) {
    if (!node || node.classList.contains('MuiModal-hidden') || node.closest('.MuiModal-hidden')) {
      return false;
    }
    if (node.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    if (!node.getClientRects || !node.getClientRects().length) {
      return false;
    }
    try {
      var cs = window.getComputedStyle(node);
      if (cs.display === 'none' || cs.visibility === 'hidden') {
        return false;
      }
    } catch (e) { /* ignore */ }
    return true;
  }

  function modalBlocked(el) {
    if (el && el.closest) {
      var anc = el.closest('.MuiDialog-root, [role="dialog"]:not(.amb-nfp), .MuiModal-root, .dialog.opened, .MuiMenu-root, .MuiMenu-paper, .actionSheet');
      if (anc && overlayVisible(anc)) {
        return true;
      }
    }
    var nodes = document.querySelectorAll('.MuiDialog-root, .MuiModal-root, .dialogContainer .dialog.opened, dialog[open]');
    for (var i = 0; i < nodes.length; i++) {
      if (overlayVisible(nodes[i])) {
        return true;
      }
    }
    return false;
  }

  /* Multi-selection: a click ticks the poster, nothing may cover it. */
  function selecting() {
    return !!document.querySelector('.selectionCommandsPanel');
  }

  function canPreview(card, target) {
    if (!card || modalBlocked(card) || selecting()) { return false; }
    if (target && target.closest && target.closest('.nf-card-remove')) { return false; }
    if (card.closest('.amb-nfp, .amb-nf-more, .detailImageContainer, .dialog, .amb-login-card, .itemDetailPage .personCard')) { return false; }
    var type = card.getAttribute('data-type');
    return !(type && !TYPES[type]);
  }

  function onOver(e) {
    if (!enabled()) { return; }
    var card = cardOf(e.target);
    if (!card || !canPreview(card, e.target) || (card === st.card && card.isConnected)) { return; }
    clearTimeout(st.enter);
    clearTimeout(st.leave);
    st.card = card;
    st.keyboard = false;
    var quick = st.node && st.node.classList.contains('is-open');
    if (quick) { close(); st.card = card; st.keyboard = false; }
    st.enter = setTimeout(function () {
      st.enter = null;
      if (st.card !== card || !card.isConnected || !enabled() || modalBlocked(card) || selecting()) { return; }
      open(card, false);
    }, quick ? 120 : (card.classList.contains('amb-top10-item') ? OPEN_DELAY : OPEN_DELAY_CARD));
  }

  function onFocusIn(e) {
    if (!enabled()) { return; }
    var n = st.node;
    var openNode = !!(n && n.classList.contains('is-open'));
    if (openNode && n.contains(e.target)) {
      clearTimeout(st.leave);
      return;
    }
    var card = cardOf(e.target);
    // Closed on this card (Escape, or focus given back to it): it stays
    // closed until the focus has been somewhere else.
    if (card && card === st.dismissed) { return; }
    st.dismissed = null;
    if (!card) {
      if (st.enter && st.keyboard) {
        clearTimeout(st.enter);
        st.enter = null;
      }
      if (openNode && e.target !== document.body && !(st.card && st.card.contains(e.target))) {
        scheduleClose();
      }
      return;
    }
    if (!canPreview(card, e.target)) { return; }
    if (card === st.card && card.isConnected) {
      if (openNode || st.enter) { return; }
    }
    clearTimeout(st.enter);
    clearTimeout(st.leave);
    if (openNode) { close(); }
    st.card = card;
    st.keyboard = true;
    var delay = openNode ? 120 : OPEN_DELAY_CARD;
    st.enter = setTimeout(function () {
      st.enter = null;
      if (st.card !== card || !card.isConnected || !enabled() || modalBlocked(card) || selecting()) { return; }
      if (!card.contains(document.activeElement)) { return; }
      open(card, true);
    }, delay);
  }

  function scheduleClose() {
    clearTimeout(st.leave);
    st.leave = setTimeout(close, 80);
  }

  function onOut(e) {
    if (!st.card) { return; }
    var to = e.relatedTarget;
    if (to && (st.card.contains(to) || (st.node && st.node.contains(to)))) { return; }
    if (st.keyboard && st.node && st.node.classList.contains('is-open') && st.node.contains(document.activeElement)) { return; }
    clearTimeout(st.enter);
    scheduleClose();
  }

  function focusable(el) {
    return !!(el && el.isConnected && !el.disabled && el.tabIndex >= 0);
  }

  function restoreFocus(card, prev) {
    if (focusable(prev)) {
      try {
        prev.focus();
        if (document.activeElement === prev) { return; }
      } catch (e) { /* silent */ }
    }
    if (!card || !card.isConnected) { return; }
    var target = card.querySelector('a[href], button, [tabindex]:not([tabindex="-1"])') || card;
    try {
      if (typeof target.focus === 'function') { target.focus(); }
    } catch (e) { /* silent */ }
  }

  function close() {
    clearTimeout(st.enter);
    st.enter = null;
    clearTimeout(st.leave);
    if (st.prefetchTimer) {
      clearTimeout(st.prefetchTimer);
      st.prefetchTimer = null;
    }
    st.seq = (st.seq || 0) + 1;
    var n = st.node;
    var focusInside = !!(n && document.activeElement && n.contains(document.activeElement));
    var card = st.card;
    var prev = st.focusBefore;
    if (n) {
      n.classList.remove('is-open');
      n.style.pointerEvents = 'none';
      n.setAttribute('aria-hidden', 'true');
      n.setAttribute('inert', '');
      try { n.inert = true; } catch (e) { /* old browser */ }
      if (focusInside && document.activeElement && document.activeElement.blur) {
        try { document.activeElement.blur(); } catch (e) { /* silent */ }
      }
    }
    st.card = null;
    st.id = null;
    st.focusBefore = null;
    st.keyboard = false;
    if (focusInside) {
      st.dismissed = card;
      restoreFocus(card, prev);
    }
  }

  function previewButtons(n) {
    return Array.prototype.filter.call(n.querySelectorAll('.amb-nfp-actions a[href], .amb-nfp-actions button:not([disabled])'), function (el) {
      return el.tabIndex >= 0 && el.getClientRects().length > 0;
    });
  }

  function node() {
    if (st.node) { return st.node; }
    var n = A.el('div', 'amb-nfp');
    n.setAttribute('role', 'dialog');
    n.setAttribute('aria-hidden', 'true');
    n.setAttribute('inert', '');
    try { n.inert = true; } catch (e) { /* old browser */ }
    n.addEventListener('mouseleave', function (e) {
      if (st.card && e.relatedTarget && st.card.contains(e.relatedTarget)) { return; }
      if (n.contains(document.activeElement)) { return; }
      scheduleClose();
    });
    n.addEventListener('mouseenter', function () { clearTimeout(st.leave); });
    n.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') { return; }
      var items = Array.prototype.filter.call(n.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'), function (el) {
        return !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0;
      });
      // Past either end, the focus goes back to the card: the next Tab
      // carries on along the row.
      if (!items.length || document.activeElement === items[e.shiftKey ? 0 : items.length - 1]) {
        e.preventDefault();
        close();
      }
    });
    document.body.appendChild(n);
    st.node = n;
    return n;
  }

  function pillBtn(iconName, text) {
    var b = A.el('button', 'amb-nfp-btn amb-nfp-play');
    b.type = 'button';
    b.appendChild(A.icon(iconName));
    b.appendChild(A.el('span', null, text));
    return b;
  }

  function roundBtn(iconName, title, cls) {
    var b = A.el('button', 'amb-nfp-btn' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.appendChild(A.icon(iconName));
    return b;
  }

  /* Always a +: a white fill means "in My List". */
  function paintFav(b, on) {
    b.classList.toggle('is-on', !!on);
  }

  function bindFav(b, item) {
    if (typeof A.bindFavorite === 'function') {
      A.bindFavorite(b, item, function (on) { paintFav(b, on); });
    } else {
      paintFav(b, !!(item.UserData && item.UserData.IsFavorite));
    }
  }

  function quality(item) {
    var src = item.MediaSources && item.MediaSources[0];
    var v = src && src.MediaStreams && src.MediaStreams.filter(function (s) { return s.Type === 'Video'; })[0];
    if (!v || !v.Width) { return item.Type === 'Series' ? 'HD' : null; }
    return v.Width >= 3200 ? '4K' : v.Width >= 1200 ? 'HD' : null;
  }

  function runtime(item) {
    if (item.Type === 'Series') {
      var n = item.ChildCount;
      return n ? n + ' ' + (n > 1 ? A.t('seasons') : A.t('season')) : null;
    }
    return A.duration(item.RunTimeTicks);
  }

  function shortDur(ticks) {
    if (typeof A.duration === 'function') {
      try {
        var d = A.duration(ticks);
        if (d) { return d; }
      } catch (e) { /* silent */ }
    }
    var mins = Math.max(0, Math.round((ticks || 0) / 600000000));
    return mins + ' ' + tr('min', 'min');
  }

  function metaRow(item) {
    var m = A.el('div', 'amb-nfp-meta');
    if (item.OfficialRating) { m.appendChild(A.el('span', 'amb-nfp-box', item.OfficialRating)); }
    if (item.ProductionYear) { m.appendChild(A.el('span', 'amb-nfp-year', String(item.ProductionYear))); }
    var rt = runtime(item);
    if (rt) { m.appendChild(A.el('span', null, rt)); }
    var ends = A.endsAt(item);
    if (ends) { m.appendChild(A.el('span', 'amb-nfp-ends', ends)); }
    var q = quality(item);
    if (q) { m.appendChild(A.el('span', 'amb-nfp-hd', q)); }
    return m;
  }

  /* The native item menu. Library cards carry their own (hidden) MUI menu
     button. Our home cards do not, so a throwaway card with an itemAction
     menu button is dropped into one of Jellyfin's (hidden) legacy items
     containers, whose click handler opens the menu for that id. The sheet
     is then moved next to our button (it opens at 0,0 since its anchor is
     hidden). */
  function menuUnavailable() {
    var fallback = 'Options menu is unavailable';
    var msg = tr('nfpMenuUnavailable', typeof A.t === 'function' ? A.t('nfpMenuUnavailable') : fallback);
    if (typeof A.toast === 'function') {
      try { A.toast(msg || fallback); return; } catch (e) { /* silent */ }
    }
  }

  function visibleMenuSheet() {
    var list = document.querySelectorAll('.actionSheet.opened, .MuiMenu-paper, .MuiMenu-root [role="menu"], .MuiPopover-root [role="menu"], [role="menu"]:not(.amb-nf-track-menu):not(.amb-eps-menu)');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.getClientRects().length && window.getComputedStyle(el).visibility !== 'hidden') { return el; }
    }
    return null;
  }

  function positionSheet(sheet, r) {
    var w = sheet.offsetWidth || 220;
    var h = sheet.offsetHeight || 0;
    var left = Math.min(window.innerWidth - w - 10, Math.max(10, r.left));
    var top = r.bottom + 6;
    if (h && top + h > window.innerHeight - 10) { top = Math.max(10, r.top - h - 6); }
    var isMui = sheet.classList.contains('MuiMenu-paper') || sheet.getAttribute('role') === 'menu' || !!sheet.closest('.MuiMenu-root, .MuiPopover-root');
    if (isMui) {
      var popper = sheet.closest('[data-popper-placement], .MuiPopper-root');
      if (popper) {
        popper.style.position = 'fixed';
        popper.style.transform = 'none';
        popper.style.top = top + 'px';
        popper.style.left = left + 'px';
      }
      sheet.style.position = 'fixed';
      sheet.style.transform = 'none';
      sheet.style.left = left + 'px';
      sheet.style.top = top + 'px';
      sheet.style.margin = '0';
      if (h && top + h > window.innerHeight - 10) {
        sheet.style.maxHeight = Math.max(120, window.innerHeight - top - 10) + 'px';
        sheet.style.overflowY = 'auto';
      }
    } else {
      sheet.style.left = left + 'px';
      sheet.style.top = top + 'px';
    }
  }

  function placeSheet(anchor) {
    var tries = 0;
    (function look() {
      if (!anchor.isConnected) { return; }
      var sheet = visibleMenuSheet();
      if (!sheet) {
        if (++tries < 40) { later(look, 50); return; }
        menuUnavailable();
        return;
      }
      positionSheet(sheet, anchor.getBoundingClientRect());
    })();
  }

  function openItemMenu(card, anchor) {
    var id = card.getAttribute('data-id');
    close();
    var own = card.querySelector('button[data-action="menu"], .cardOverlayContainer .MuiIconButton-root:has([data-testid="MoreVertIcon"])');
    if (own) {
      own.click();
      placeSheet(anchor);
      return;
    }
    var box = Array.prototype.filter.call(document.querySelectorAll('[is="emby-itemscontainer"]'), function (c) {
      return typeof c.enableMultiSelect === 'function';
    })[0];
    if (!box) {
      menuUnavailable();
      return;
    }
    var proxy = A.el('div', 'card amb-menu-proxy');
    proxy.setAttribute('data-id', id);
    proxy.setAttribute('data-type', card.getAttribute('data-type') || 'Movie');
    proxy.setAttribute('data-serverid', A.api().serverId());
    var b = A.el('button', 'itemAction');
    b.type = 'button';
    b.setAttribute('data-action', 'menu');
    proxy.appendChild(b);
    box.appendChild(proxy);
    st.proxy = proxy;
    b.click();
    placeSheet(anchor);
    later(function () {
      if (proxy.parentNode) { proxy.remove(); }
      if (st.proxy === proxy) { st.proxy = null; }
    }, 5000);
  }

  /* Fresh episodes-left numbers after a series changed; home rows and
     library cards redraw their bubble from them. */
  function refreshCounts(id) {
    var c = A.api();
    if (!c) { return; }
    var uid = '';
    try { uid = c.getCurrentUserId(); } catch (e) { uid = ''; }
    if (!uid) { return; }
    var key = userKey();
    Promise.resolve(c.getItem(uid, id)).then(function (it) {
      if (userKey() !== key) { return; }
      var check = A.api();
      if (!check || check.getCurrentUserId() !== uid) { return; }
      var u = (it && it.UserData) || {};
      document.dispatchEvent(new CustomEvent('jellyflix:counts', { detail: {
        id: id, played: !!u.Played, unplayed: u.UnplayedItemCount || 0, pct: u.PlayedPercentage || 0
      } }));
    }, function () { /* keep what is shown */ });
  }

  function schedulePrefetch(item, seq, card) {
    if (st.prefetchTimer) {
      clearTimeout(st.prefetchTimer);
      st.prefetchTimer = null;
    }
    if (!item || item.Type !== 'Series' || typeof A.prefetchSeries !== 'function' || !allowPrefetch()) { return; }
    st.prefetchTimer = setTimeout(function () {
      st.prefetchTimer = null;
      if (st.seq !== seq || st.card !== card || !st.node || !st.node.classList.contains('is-open')) { return; }
      var c = A.api();
      if (!c || !c.getCurrentUserId()) { return; }
      try { A.prefetchSeries(item); } catch (e) { /* silent */ }
    }, PREFETCH_DELAY);
  }

  function open(card, fromKeyboard) {
    var id = card.getAttribute('data-id');
    if (!A.api() || !id || !card.isConnected) { return; }
    st.seq = (st.seq || 0) + 1;
    var seq = st.seq;
    st.id = id;
    st.card = card;
    st.keyboard = !!fromKeyboard;
    st.focusBefore = document.activeElement && document.activeElement !== document.body && (!st.node || !st.node.contains(document.activeElement))
      ? document.activeElement
      : null;
    A.getItem(id).then(function (item) {
      if (st.id !== id || st.seq !== seq || st.card !== card || !card.isConnected || selecting()) { return; }
      var n = node();
      n.textContent = '';
      n.style.pointerEvents = '';
      n.setAttribute('aria-label', item.Name || '');
      var media = A.el('a', 'amb-nfp-media');
      media.href = A.detailsHref(item);
      var img = A.backdropOf(item, 640) || A.imageUrl(item.Id, 'Primary', item.ImageTags && item.ImageTags.Primary, 640);
      if (img) { media.style.backgroundImage = 'url("' + img + '")'; }
      var logoUrl = item.Type !== 'Episode' ? A.logoOf(item, 360) : null;
      if (logoUrl) {
        var l = A.el('img', 'amb-nfp-logo');
        l.alt = ''; l.src = logoUrl;
        l.addEventListener('error', function () { l.remove(); });
        media.appendChild(l);
      } else {
        media.appendChild(A.el('span', 'amb-nfp-name', item.Type === 'Episode' && item.SeriesName ? item.SeriesName : item.Name));
      }
      n.appendChild(media);

      var body = A.el('div', 'amb-nfp-body');
      var row = A.el('div', 'amb-nfp-actions');
      var ud = item.UserData || {};
      var isResume = ud.PlaybackPositionTicks > 0;

      /* White pill Play / Resume button */
      var play = pillBtn('play_arrow', isResume ? tr('resume', A.t('nfpResume')) : tr('play', A.t('nfpPlay')));
      play.title = play.textContent.trim();
      play.setAttribute('aria-label', play.title);
      play.addEventListener('click', function (e) {
        e.preventDefault();
        close();
        A.playVia(item);
      });
      row.appendChild(play);

      /* Round list button (hidden when the user turned My List buttons off) */
      if (!A.cfg || A.cfg.MyListButton !== false) {
        var list = roundBtn('add', tr('list', A.t('list')), 'amb-nfp-list');
        bindFav(list, item);
        row.appendChild(list);
      }

      /* Round watched button: white disc when watched. Native markPlayed /
         markUnplayed only; no browser-side history is kept. */
      if (item.Type !== 'BoxSet') {
        var seen = !!ud.Played;
        var watched = roundBtn('check', seen ? tr('unplayed', A.t('unplayed')) : tr('played', A.t('played')), 'amb-nfp-watched' + (seen ? ' is-on' : ''));
        watched.setAttribute('aria-pressed', seen ? 'true' : 'false');
        function paintWatched(v) {
          seen = !!v;
          watched.classList.toggle('is-on', seen);
          watched.title = seen ? tr('unplayed', A.t('unplayed')) : tr('played', A.t('played'));
          watched.setAttribute('aria-label', watched.title);
          watched.setAttribute('aria-pressed', seen ? 'true' : 'false');
        }
        watched.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (watched._busy) { return; }
          var c = A.api();
          if (!c) { return; }
          var uid = c.getCurrentUserId();
          if (!uid) { return; }
          var isShow = item.Type === 'Series' || item.Type === 'Season';
          var next = !seen;
          if (isShow && typeof window.confirm === 'function') {
            if (!window.confirm(A.t(next ? 'nfpConfirmOn' : 'nfpConfirmOff'))) { return; }
          }
          var data = item.UserData || (item.UserData = {});
          var prevPlayed = !!data.Played;
          var prevPos = data.PlaybackPositionTicks || 0;
          var prevPct = data.PlayedPercentage || 0;
          var prevSeen = seen;
          /* Optimistic UI; rolled back if the server refuses. */
          data.Played = next;
          if (next) {
            data.PlaybackPositionTicks = 0;
            data.PlayedPercentage = 0;
          }
          paintWatched(next);
          watched._busy = true;
          watched.disabled = true;
          var job;
          try {
            job = next ? c.markPlayed(uid, item.Id, new Date()) : c.markUnplayed(uid, item.Id);
          } catch (err) {
            data.Played = prevPlayed;
            data.PlaybackPositionTicks = prevPos;
            data.PlayedPercentage = prevPct;
            paintWatched(prevSeen);
            watched._busy = false;
            watched.disabled = false;
            return;
          }
          Promise.resolve(job).then(function () {
            var seriesId = item.Type === 'Episode' || item.Type === 'Season' ? (item.SeriesId || null) : (item.Type === 'Series' ? item.Id : null);
            if (typeof A.forgetItem === 'function') {
              A.forgetItem(item.Id);
              if (seriesId && seriesId !== item.Id) { A.forgetItem(seriesId); }
            }
            document.dispatchEvent(new CustomEvent('jellyflix:played', { detail: { id: item.Id, played: next, seriesId: seriesId } }));
            if (isShow) {
              refreshCounts(item.Id);
              if (item.Type === 'Season' && item.SeriesId) { refreshCounts(item.SeriesId); }
            }
          }, function () {
            data.Played = prevPlayed;
            data.PlaybackPositionTicks = prevPos;
            data.PlayedPercentage = prevPct;
            paintWatched(prevSeen);
          }).then(function () {
            watched._busy = false;
            watched.disabled = false;
          });
        });
        row.appendChild(watched);
      }

      /* From Continue Watching: remove it from the row. A next episode has no
         progress to clear. */
      if (isResume && card.closest('.nf-row[data-row="continue"]') && A.removeFromContinue) {
        var rm = roundBtn('close', A.t('hrRemove'), 'amb-nfp-remove');
        rm.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          close();
          A.removeFromContinue(item.Id);
        });
        row.appendChild(rm);
      }

      /* Spacer, native item menu (its entries follow the user's rights), more info */
      row.appendChild(A.el('span', 'amb-nfp-spacer'));
      (function () {
        var menu = roundBtn('more_vert', A.t('nfpMenu'), 'amb-nfp-menu');
        menu.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          openItemMenu(card, menu);
        });
        row.appendChild(menu);
      })();
      var more = A.el('a', 'amb-nfp-btn amb-nfp-more');
      more.href = A.detailsHref(item);
      more.title = tr('more', A.t('nfpMore'));
      more.setAttribute('aria-label', more.title);
      more.appendChild(A.icon('expand_more'));
      row.appendChild(more);
      // Continue Watching adds a remove button: keep the row inside the card
      // by turning Play / Resume into a round icon button.
      if (row.querySelector('.amb-nfp-remove')) {
        row.classList.add('is-crowded');
        play.title = play.textContent.trim();
        play.setAttribute('aria-label', play.title);
      }
      body.appendChild(row);

      if (item.Type === 'Episode') {
        body.appendChild(A.el('div', 'amb-nfp-title', A.t('nfpEp', item.ParentIndexNumber || 0).replace('{1}', item.IndexNumber || '') + ' ' + item.Name));
      }
      body.appendChild(metaRow(item));

      if (isResume && item.RunTimeTicks) {
        var pr = A.el('div', 'amb-nfp-progress');
        var bar = A.el('div', 'amb-nfp-bar');
        var fill = A.el('span');
        fill.style.width = Math.min(100, ud.PlaybackPositionTicks / item.RunTimeTicks * 100).toFixed(1) + '%';
        bar.appendChild(fill);
        pr.appendChild(bar);
        pr.appendChild(A.el('span', 'amb-nfp-of', A.t('nfpOf', shortDur(ud.PlaybackPositionTicks)).replace('{1}', shortDur(item.RunTimeTicks))));
        body.appendChild(pr);
      }

      var genres = item.Genres || [];
      if (genres.length) {
        var g = A.el('div', 'amb-nfp-genres');
        genres.slice(0, 3).forEach(function (name, i) {
          if (i) { g.appendChild(A.el('span', 'amb-nfp-sep')); }
          g.appendChild(A.el('span', null, name));
        });
        body.appendChild(g);
      }
      n.appendChild(body);
      place(n, card);
      void n.offsetWidth;
      n.removeAttribute('inert');
      try { n.inert = false; } catch (e) { /* old browser */ }
      n.removeAttribute('aria-hidden');
      n.classList.add('is-open');
      schedulePrefetch(item, seq, card);
    }).catch(function () { /* no preview */ });
  }

  function place(n, card) {
    var target = card.querySelector('.cardScalable, .amb-top10-poster') || card;
    var r = target.getBoundingClientRect();
    var w = Math.round(Math.max(300, Math.min(420, r.width * 1.5)));
    n.style.width = w + 'px';
    n.classList.remove('is-open');
    n.style.visibility = 'hidden';
    var h = n.offsetHeight;
    n.style.visibility = '';
    var vw = document.documentElement.clientWidth;
    var pad = 8;
    var left, ox;
    if (r.left - (w - r.width) / 2 < pad) {
      left = Math.max(pad, r.left);
      ox = 'left';
    } else if (r.right + (w - r.width) / 2 > vw - pad) {
      left = Math.min(vw - pad - w, r.right - w);
      ox = 'right';
    } else {
      left = r.left + r.width / 2 - w / 2;
      ox = 'center';
    }
    var imgH = w * 9 / 16;
    var top = r.top + r.height / 2 - imgH / 2 - 10;
    top = Math.max(pad, Math.min(window.innerHeight - h - pad, top));
    n.style.left = Math.round(left) + 'px';
    n.style.top = Math.round(top) + 'px';
    var oy = Math.round(r.top + r.height / 2 - top);
    n.style.transformOrigin = ox + ' ' + oy + 'px';
    n.style.setProperty('--nfp-from', (r.width / w).toFixed(3));
  }

  document.addEventListener('mouseover', onOver, true);
  /* mouseover only fires when the pointer enters an element, so the preview
     was missed when the pointer was already on a card: before the first
     mouse move set amb-mouse, after a scroll closed it, or when the card was
     re-rendered under a still pointer. A light mousemove check catches up. */
  var moveQueued = false;
  var lastMove = null;
  document.addEventListener('mousemove', function (e) {
    lastMove = e;
    if (moveQueued) { return; }
    moveQueued = true;
    window.requestAnimationFrame(function () {
      moveQueued = false;
      var ev = lastMove;
      if (!ev || !enabled()) { return; }
      var open = st.node && st.node.classList.contains('is-open');
      if (open && st.card && st.card.isConnected) { return; }
      if (st.node && st.node.contains(ev.target)) { return; }
      var card = cardOf(ev.target);
      if (card && card !== st.card) {
        onOver(ev);
      }
    });
  }, { passive: true, capture: true });
  document.addEventListener('mouseout', onOut, true);
  document.addEventListener('focusin', onFocusIn, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) { return; }
    var n = st.node;
    if (!n || !n.classList.contains('is-open')) { return; }
    if (!n.contains(document.activeElement) && st.keyboard && st.card && !st.card.contains(document.activeElement)) { return; }
    e.preventDefault();
    e.stopPropagation();
    var card = st.card;
    close();
    st.dismissed = card;
  }, true);
  /* The preview opened by the keyboard leaves the focus on the card, so Tab
     walks the row; Down goes into its buttons. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowDown' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) { return; }
    var n = st.node;
    if (!n || !st.keyboard || !n.classList.contains('is-open') || !st.card || !st.card.contains(document.activeElement)) { return; }
    var first = previewButtons(n)[0];
    if (!first) { return; }
    e.preventDefault();
    e.stopPropagation();
    try { first.focus({ preventScroll: true }); } catch (err) { first.focus(); }
  }, true);
  window.addEventListener('scroll', function () { close(); }, true);
  window.addEventListener('blur', function () { close(); });

  document.addEventListener('jellyflix:user', function () {
    close();
    clearRouteTimers();
  });
  document.addEventListener('jellyflix:config', function () {
    close();
    clearRouteTimers();
  });

  A.module('nf-preview', {
    /* Its card is gone (search results), or a selection has started. */
    run: function () {
      if (st.card && (!st.card.isConnected || selecting())) { close(); }
    },
    route: function () {
      close();
      clearRouteTimers();
    }
  });
})();
