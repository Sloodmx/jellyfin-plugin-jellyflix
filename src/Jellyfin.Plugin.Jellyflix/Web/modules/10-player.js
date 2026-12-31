/* Jellyflix module: player (OSD skin, skip button, Up Next card, pause screen) */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: { plOff: 'Off', plAudio: 'Audio', plSubs: 'Subtitles', close: 'Close', plWatching: 'You\u2019re watching', plUpNext: 'Next Episode', plPlayNow: 'Play', plEp: 'S{0}:E{1}', plE: 'E{0}', plSeasonEp: 'Season {0}: Ep. {1}', plPaused: 'Paused', plNextKicker: 'Up next', plNextAir: 'Airs {0}', plNextIn: 'Playing in {0}s', plNextCancel: 'Watch credits', plSettings: 'Settings', plQualityLowered: 'Quality lowered to prevent buffering', plQualityRestore: 'Restore quality', plQualityLimited: 'Quality limited after buffering' },
    fr: { plOff: 'D\u00e9sactiv\u00e9s', plAudio: 'Audio', plSubs: 'Sous-titres', close: 'Fermer', plWatching: 'Vous regardez', plUpNext: '\u00c9pisode suivant', plPlayNow: 'Lecture', plEp: 'S{0}:E{1}', plE: '\u00c9{0}', plSeasonEp: 'Saison {0} : \u00e9p. {1}', plPaused: 'En pause', plNextKicker: '\u00c0 suivre', plNextAir: 'Diffusion {0}', plNextIn: 'Lecture dans {0}s', plNextCancel: 'Voir le g\u00e9n\u00e9rique', plSettings: 'Param\u00e8tres', plQualityLowered: 'Qualit\u00e9 r\u00e9duite pour \u00e9viter le buffering', plQualityRestore: 'R\u00e9tablir', plQualityLimited: 'Qualit\u00e9 limit\u00e9e suite au buffering' },
    de: { plOff: 'Aus', plAudio: 'Audio', plSubs: 'Untertitel', close: 'Schlie\u00dfen', plWatching: 'Sie sehen gerade', plUpNext: 'N\u00e4chste Folge', plPlayNow: 'Abspielen', plEp: 'S{0}:F{1}', plE: 'F{0}', plSeasonEp: 'Staffel {0}: F. {1}', plPaused: 'Pausiert', plNextKicker: 'Als N\u00e4chstes', plNextAir: 'Ausstrahlung {0}', plNextIn: 'Wiedergabe in {0}s', plNextCancel: 'Abspann ansehen', plSettings: 'Einstellungen', plQualityLowered: 'Qualit\u00e4t reduziert, um Puffern zu vermeiden', plQualityRestore: 'Qualit\u00e4t wiederherstellen', plQualityLimited: 'Qualit\u00e4t nach Puffern begrenzt' },
    es: { plOff: 'Desactivados', plAudio: 'Audio', plSubs: 'Subt\u00edtulos', close: 'Cerrar', plWatching: 'Est\u00e1s viendo', plUpNext: 'Siguiente episodio', plPlayNow: 'Reproducir', plEp: 'T{0}:E{1}', plE: 'E{0}', plSeasonEp: 'Temporada {0}: ep. {1}', plPaused: 'En pausa', plNextKicker: 'A continuaci\u00f3n', plNextAir: 'Emisi\u00f3n {0}', plNextIn: 'Reproducci\u00f3n en {0}s', plNextCancel: 'Ver los cr\u00e9ditos', plSettings: 'Configuraci\u00f3n', plQualityLowered: 'Calidad reducida para evitar el buffering', plQualityRestore: 'Restaurar calidad', plQualityLimited: 'Calidad limitada tras el buffering' }
  });

  /* Jellyfin's own translation when available, else our module string. */
  function tr(jfKey, ourKey) {
    var fb = (typeof A.t === 'function' ? A.t(ourKey) : '') || ourKey;
    if (typeof A.translate === 'function') {
      try { return A.translate(jfKey, fb); } catch (e) { /* fall back */ }
    }
    return fb;
  }

  var root = document.documentElement;
  var state = {
    video: null,
    itemId: null,
    item: null,
    nextFor: null,
    next: null,
    timer: null,
    pause: null,
    end: null,
    countMax: 0
  };

  /* Buffering-aware quality fallback state. */
  var STALL_SIGNIFICANT_MS = 1500;
  var STALL_LONG_MS = 8000;
  var STALL_WINDOW_MS = 60000;
  var STALL_COUNT = 2;
  var BUF_LADDER = [800000, 1500000, 3000000, 6000000, 10000000, 20000000];
  var BUFFER_LIMIT_KEY = 'jellyflix-buffer-limit-v1';
  var BUFFER_LIMIT_TTL = 2 * 60 * 60 * 1000;
  var buf = {
    started: false,
    waiting: false,
    waitSince: 0,
    significantSince: 0,
    thresholdTimer: null,
    longTimer: null,
    events: [],
    triggered: false,
    learnedChecked: false,
    itemKey: '',
    token: 0
  };
  var playbackManager = null;
  var itemLoadGen = 0;
  var itemPendingId = null;
  var itemLastId = null;
  var itemRetry = { id: null, fails: 0, until: 0, timer: null };

  /* Full-screen Playing Next overlay state. */
  var nextWatch = null;
  var nextScreen = null;
  var NEXT_WATCH_MS = 250;

  function on(v) {
    return v !== false;
  }

  function cfg() {
    return A.cfg || {};
  }

  function enabled() {
    return cfg().Enabled !== false;
  }

  function inPlayer() {
    return A.route() === '/video';
  }

  function idFromVideo(v) {
    /* The OSD favourite button always carries the playing item's id; the
       video URL only does for direct play (HLS uses a blob: URL). */
    var fav = document.querySelector('#videoOsdPage .btnUserRating[data-id]');
    var fid = fav && fav.getAttribute('data-id');
    if (fid && /^[0-9a-f]{32}$/i.test(fid)) { return fid; }
    var m = v && /\/(?:Videos|Audio)\/([0-9a-f]{32})\//i.exec(v.currentSrc || v.src || '');
    return m ? m[1] : null;
  }

  function epLabel(item) {
    if (!item || item.Type !== 'Episode') { return ''; }
    var s = item.ParentIndexNumber;
    var e = item.IndexNumber;
    if (s == null || e == null) { return item.Name || ''; }
    return A.t('plEp', s).replace('{1}', e) + ' \u00b7 ' + (item.Name || '');
  }

  function titleOf(item) {
    return item ? (item.SeriesName || item.Name || '') : '';
  }

  function currentUserKey() {
    try {
      return typeof A.userKey === 'function' ? String(A.userKey() || '') : '';
    } catch (e) {
      return '';
    }
  }

  function resetItemRetry() {
    if (itemRetry.timer) {
      clearTimeout(itemRetry.timer);
    }
    itemRetry = { id: null, fails: 0, until: 0, timer: null };
  }

  /* ---------------- current item ---------------- */

  function itemLoadFailed(id, uk) {
    itemPendingId = null;
    if (state.itemId === id) {
      state.itemId = null;
    }
    state.item = null;
    state.next = null;
    state.nextFor = null;
    state.countMax = 0;
    hideNextScreen();
    try { fillOsdInfo(); } catch (e) { /* ignore */ }
    if (currentUserKey() !== uk) {
      itemLastId = null;
      return;
    }
    var fails = (itemRetry.id === id ? itemRetry.fails : 0) + 1;
    var delay = Math.min(30000, 2000 * Math.pow(2, Math.min(fails - 1, 4)));
    if (itemRetry.timer) {
      clearTimeout(itemRetry.timer);
    }
    itemRetry = {
      id: id,
      fails: fails,
      until: Date.now() + delay,
      timer: setTimeout(function () {
        if (itemRetry.id !== id) { return; }
        itemRetry.timer = null;
        itemRetry.until = 0;
        if (!inPlayer() || !enabled() || currentUserKey() !== uk) { return; }
        loadItem(id);
      }, delay)
    };
  }

  function loadItem(id) {
    if (!id) { return; }
    if (itemRetry.id === id && itemRetry.until > Date.now()) { return; }
    if (itemPendingId === id) { return; }
    if (id === state.itemId && state.item) { return; }
    var uk = currentUserKey();
    if (!uk) { return; }
    var switched = id !== itemLastId;
    itemLastId = id;
    if (switched && itemRetry.id && itemRetry.id !== id) {
      resetItemRetry();
    }
    var gen = ++itemLoadGen;
    itemPendingId = id;
    state.itemId = id;
    state.item = null;
    state.next = null;
    state.nextFor = null;
    state.countMax = 0;
    if (switched) {
      if (buf.started && !buf.itemKey) {
        /* Playback started before the OSD exposed the item id: keep the
           current playback's buffering tracking instead of resetting it. */
        buf.itemKey = id;
      } else {
        resetBuffering(true);
      }
    }
    hideNextScreen();
    try { fillOsdInfo(); } catch (e) { /* ignore */ }
    var req;
    try {
      req = A.getItem(id);
    } catch (e) {
      req = Promise.reject(e);
    }
    Promise.resolve(req).then(function (item) {
      if (gen !== itemLoadGen || itemPendingId !== id || state.itemId !== id) { return; }
      if (currentUserKey() !== uk) {
        itemPendingId = null;
        if (state.itemId === id) {
          state.itemId = null;
          state.item = null;
          state.next = null;
          state.nextFor = null;
          try { fillOsdInfo(); } catch (e) { /* ignore */ }
        }
        itemLastId = null;
        return;
      }
      itemPendingId = null;
      if (itemRetry.id === id) { resetItemRetry(); }
      state.item = item;
      fillOsdInfo();
      loadNext(item);
    }, function () {
      if (gen !== itemLoadGen || itemPendingId !== id || state.itemId !== id) { return; }
      if (currentUserKey() !== uk) {
        itemPendingId = null;
        if (state.itemId === id) { state.itemId = null; }
        state.item = null;
        itemLastId = null;
        try { fillOsdInfo(); } catch (e) { /* ignore */ }
        return;
      }
      itemLoadFailed(id, uk);
    });
  }

  function loadNext(item) {
    var api = A.api();
    if (!api || !item || item.Type !== 'Episode' || !item.SeriesId || state.nextFor === item.Id) { return; }
    state.nextFor = item.Id;
    state.next = null;
    state.countMax = 0;
    try {
      api.getEpisodes(item.SeriesId, {
        userId: api.getCurrentUserId(),
        StartItemId: item.Id,
        Limit: 2,
        Fields: 'Overview,PremiereDate'
      }).then(function (r) {
        var list = (r && r.Items) || [];
        if (state.nextFor === item.Id && list.length > 1) {
          state.next = list[1];
          decorateUpNext(true);
          syncNextScreen();
        }
      }, function () {});
    } catch (e) { /* ignore */ }
  }

  /* ---------------- OSD skin ---------------- */

  function fillOsdInfo() {
    var page = document.getElementById('videoOsdPage');
    if (!page) { return; }
    var box = page.querySelector('.amb-osd-info');
    if (!box) {
      if (!state.item) { return; }
      box = A.el('div', 'amb-osd-info');
      box.appendChild(A.el('span', 'amb-osd-title'));
      box.appendChild(A.el('span', 'amb-osd-sub'));
    }
    /* Our own node over the header, next to the back arrow: the header itself
       is rendered by React and must not get foreign children. */
    if (box.parentNode !== page) {
      page.appendChild(box);
      placeOsdInfo();
    }
    var item = state.item;
    var key = item ? item.Id : '';
    if (box.getAttribute('data-id') === key) { return; }
    box.setAttribute('data-id', key);
    box.querySelector('.amb-osd-title').textContent = titleOf(item);
    var sub = '';
    if (item && item.Type === 'Episode') {
      sub = (item.IndexNumber != null ? A.t('plE', item.IndexNumber) + ' ' : '') + (item.Name || '');
    }
    box.querySelector('.amb-osd-sub').textContent = sub;
    // Phones have room for its name (10-player.css).
    var next = page.querySelector('.videoOsdBottom .btnNextTrack');
    if (next) {
      if (item && item.Type === 'Episode') { next.setAttribute('data-amb-label', tr('NextEpisode', 'plUpNext')); }
      else { next.removeAttribute('data-amb-label'); }
    }
  }

  /* The title stops before the first button on the right of the header. */
  function placeOsdInfo() {
    var box = document.querySelector('#videoOsdPage .amb-osd-info');
    if (!box) { return; }
    var edge = window.innerWidth;
    document.querySelectorAll('.MuiAppBar-root button, .skinHeader button, .skinHeader .headerClock').forEach(function (b) {
      var rect = b.getBoundingClientRect();
      if (rect.width && rect.left > window.innerWidth / 2) { edge = Math.min(edge, rect.left); }
    });
    box.style.right = (window.innerWidth - edge + 8) + 'px';
  }

  /* ---------------- Up Next ---------------- */

  function decorateUpNext(force) {
    var dlg = document.querySelector('#videoOsdPage .upNextDialog');
    if (!dlg) { return; }
    var next = state.next;
    var card = dlg.querySelector('.amb-un-thumb');
    if (!card) {
      card = A.el('div', 'amb-un-thumb');
      card.appendChild(A.el('div', 'amb-un-bar'));
      dlg.insertBefore(card, dlg.firstChild);
      force = true;
    }
    if (force) {
      var img = next && next.ImageTags && next.ImageTags.Primary ?
        A.imageUrl(next.Id, 'Primary', next.ImageTags.Primary, 480) :
        (next ? A.backdropOf(next, 480) : null);
      card.style.backgroundImage = img ? 'url("' + img + '")' : '';
      card.classList.toggle('has-img', !!img);
      var sub = dlg.querySelector('.amb-un-ep');
      if (!sub) {
        sub = A.el('div', 'amb-un-ep');
        var title = dlg.querySelector('.upNextDialog-title');
        if (title && title.parentNode) { title.parentNode.insertBefore(sub, title.nextSibling); }
      }
      sub.textContent = next ? epLabel(next) : '';
      var ov = dlg.querySelector('.amb-un-ov');
      if (!ov && sub.parentNode) {
        ov = A.el('p', 'amb-un-ov');
        var mi = dlg.querySelector('.upNextDialog-mediainfo');
        sub.parentNode.insertBefore(ov, mi ? mi.nextSibling : sub.nextSibling);
      }
      if (ov) { ov.textContent = (next && next.Overview) || ''; }
    }
    var start = dlg.querySelector('.btnStartNow');
    if (start && !start.classList.contains('amb-un-start')) {
      start.classList.add('amb-un-start');
      start.textContent = '';
      start.appendChild(A.icon('play_arrow'));
      start.appendChild(A.el('span', null, tr('Play', 'plPlayNow')));
    }
    var hide = dlg.querySelector('.btnHide');
    if (hide) { hide.classList.add('amb-un-hide'); }

    /* countdown bar from the native seconds text */
    var cd = dlg.querySelector('.upNextDialog-countdownText');
    var bar = card.querySelector('.amb-un-bar');
    if (dlg.classList.contains('upNextDialog-hidden') || dlg.classList.contains('hide')) {
      state.countMax = 0;
    }
    if (cd && bar) {
      var secs = parseInt((cd.textContent || '').replace(/[^0-9]/g, ''), 10);
      if (!isNaN(secs)) {
        if (secs > state.countMax) { state.countMax = secs; }
        bar.style.width = (state.countMax ? Math.max(0, Math.min(1, secs / state.countMax)) * 100 : 0) + '%';
        bar.parentNode.classList.add('has-count');
      }
    }
  }

  /* ---------------- Full-screen Playing Next overlay ---------------- */

  function stopNextWatch() {
    if (nextWatch) {
      clearInterval(nextWatch);
      nextWatch = null;
    }
  }

  function startNextWatch() {
    if (nextWatch) { return; }
    nextWatch = setInterval(syncNextScreen, NEXT_WATCH_MS);
  }

  function hideNextScreen() {
    root.classList.remove('amb-next-open');
    if (nextScreen) {
      if (nextScreen.keyHandler) {
        document.removeEventListener('keydown', nextScreen.keyHandler, true);
      }
      if (nextScreen.el && nextScreen.el.parentNode) {
        nextScreen.el.parentNode.removeChild(nextScreen.el);
      }
      nextScreen = null;
    }
  }

  function clickNativeUpNext(selector) {
    var dlg = document.querySelector('#videoOsdPage .upNextDialog');
    if (!dlg) { return; }
    var btn = dlg.querySelector(selector);
    if (!btn) { return; }
    try { btn.click(); } catch (e) { /* ignore */ }
    if (selector !== '.btnHide') { return; }
    /* The client ends the hiding (and gives the controls back) on
       "transitionend", which never comes for a card we keep invisible. */
    setTimeout(function () {
      if (dlg.isConnected && dlg.classList.contains('upNextDialog-hidden') && !dlg.classList.contains('hide')) {
        dlg.dispatchEvent(new Event('transitionend'));
      }
    }, 400);
  }

  /* Seconds left, null when unknown (live). */
  function timeLeft() {
    var v = state.video;
    return v && v.duration && isFinite(v.duration) ? v.duration - v.currentTime : null;
  }

  /* Seconds left at which Playing Next starts: the client's own rule (30 to
     40 s by length), or earlier when the end credits opened it. */
  function endZone(left) {
    var d = state.video.duration;
    var lead = d >= 3000 ? 40 : (d >= 2400 ? 35 : 30);
    return Math.max(lead, Math.min(left, d * 0.2));
  }

  function dismissNext() {
    state.end = null;
    clickNativeUpNext('.btnHide');
    hideNextScreen();
  }

  function formatAirDate(value) {
    if (!value) { return ''; }
    var d = new Date(value);
    if (isNaN(d.getTime())) { return ''; }
    var lang = typeof A.lang === 'function' ? A.lang() : undefined;
    try {
      return d.toLocaleDateString(lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) {
      try { return d.toLocaleDateString(); } catch (e2) { return ''; }
    }
  }

  function nextBackdrop(next) {
    var url = null;
    try {
      url = A.backdropOf(next, 1280);
      if (!url && next.ImageTags && next.ImageTags.Primary) {
        url = A.imageUrl(next.Id, 'Primary', next.ImageTags.Primary, 960);
      }
      if (!url && state.item) {
        url = A.backdropOf(state.item, 1280);
        if (!url && state.item.ImageTags && state.item.ImageTags.Primary) {
          url = A.imageUrl(state.item.Id, 'Primary', state.item.ImageTags.Primary, 960);
        }
      }
    } catch (e) { url = null; }
    return url;
  }

  function focusOverlayButton(btn) {
    if (!btn) { return; }
    try { btn.focus({ preventScroll: true }); } catch (e) {
      try { btn.focus(); } catch (e2) { /* ignore */ }
    }
  }

  function buildNextScreen() {
    var ov = A.el('div', 'amb-next-screen');
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'amb-next-heading');
    var bg = A.el('div', 'amb-next-bg');
    bg.setAttribute('aria-hidden', 'true');
    var shade = A.el('div', 'amb-next-shade');
    shade.setAttribute('aria-hidden', 'true');
    var content = A.el('div', 'amb-next-content');
    var kicker = A.el('div', 'amb-next-kicker', A.t('plNextKicker'));
    var heading = A.el('h2', 'amb-next-series');
    heading.id = 'amb-next-heading';
    var ep = A.el('div', 'amb-next-ep');
    var meta = A.el('div', 'amb-next-meta');
    var desc = A.el('p', 'amb-next-ov');
    var count = A.el('div', 'amb-next-count');
    var countText = A.el('div', 'amb-next-count-text');
    var countBar = A.el('div', 'amb-next-count-bar');
    var fill = A.el('span');
    countBar.appendChild(fill);
    count.appendChild(countText);
    count.appendChild(countBar);
    var actions = A.el('div', 'amb-next-actions');
    var play = A.el('button', 'amb-next-btn amb-next-play focusable');
    play.type = 'button';
    play.appendChild(A.icon('play_arrow'));
    play.appendChild(A.el('span', null, tr('Play', 'plPlayNow')));
    var cancel = A.el('button', 'amb-next-btn amb-next-cancel focusable', A.t('plNextCancel'));
    cancel.type = 'button';
    actions.appendChild(play);
    actions.appendChild(cancel);
    content.appendChild(kicker);
    content.appendChild(heading);
    content.appendChild(ep);
    content.appendChild(meta);
    content.appendChild(desc);
    content.appendChild(count);
    content.appendChild(actions);
    ov.appendChild(bg);
    ov.appendChild(shade);
    ov.appendChild(content);
    play.addEventListener('click', function () {
      clickNativeUpNext('.btnStartNow');
    });
    cancel.addEventListener('click', function () {
      dismissNext();
    });
    var keyHandler = function (e) {
      /* A panel or a menu above keeps its own keys. */
      if (menuOpen()) { return; }
      var key = e.key;
      var code = e.keyCode;
      var buttons = [play, cancel];
      if (key === 'Escape' || key === 'Esc' || code === 27 || code === 461 || code === 10009) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) { e.stopImmediatePropagation(); }
        dismissNext();
        return;
      }
      /* Enter is ours too: the client may answer it by showing its controls
         and moving the focus there. Up and Down have nowhere to go. */
      if (key === 'Enter' || code === 13) {
        var active = buttons.indexOf(document.activeElement);
        if (active < 0) { return; }
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) { e.stopImmediatePropagation(); }
        if (!e.repeat) { buttons[active].click(); }
        return;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown' || code === 38 || code === 40) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) { e.stopImmediatePropagation(); }
        return;
      }
      if (key === 'Tab' || code === 9) {
        var i = buttons.indexOf(document.activeElement);
        var next = e.shiftKey
          ? (i <= 0 ? buttons.length - 1 : i - 1)
          : (i < 0 || i >= buttons.length - 1 ? 0 : i + 1);
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) { e.stopImmediatePropagation(); }
        focusOverlayButton(buttons[next]);
        return;
      }
      if (key === 'ArrowLeft' || key === 'ArrowRight' || code === 37 || code === 39) {
        var cur = buttons.indexOf(document.activeElement);
        var delta = (key === 'ArrowLeft' || code === 37) ? -1 : 1;
        var ni = cur < 0 ? (delta < 0 ? buttons.length - 1 : 0) : (cur + delta + buttons.length) % buttons.length;
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) { e.stopImmediatePropagation(); }
        focusOverlayButton(buttons[ni]);
      }
    };
    document.addEventListener('keydown', keyHandler, true);
    return {
      el: ov,
      bg: bg,
      heading: heading,
      ep: ep,
      meta: meta,
      desc: desc,
      count: count,
      countText: countText,
      fill: fill,
      play: play,
      cancel: cancel,
      nextId: null,
      countMax: 0,
      keyHandler: keyHandler
    };
  }

  function fillNextScreen(ui, next) {
    if (ui.nextId === next.Id) { return; }
    ui.nextId = next.Id;
    ui.countMax = 0;
    var url = nextBackdrop(next);
    ui.bg.style.backgroundImage = url ? 'url("' + url + '")' : '';
    ui.bg.classList.toggle('has-img', !!url);
    var series = next.SeriesName || (state.item && state.item.SeriesName) || next.Name || '';
    ui.heading.textContent = series;
    var ep = epLabel(next) || next.Name || '';
    ui.ep.textContent = ep;
    ui.ep.style.display = ep ? '' : 'none';
    ui.meta.textContent = '';
    var parts = [];
    var air = formatAirDate(next.PremiereDate);
    if (air) { parts.push(A.t('plNextAir').replace('{0}', air)); }
    var rt = typeof A.duration === 'function' ? A.duration(next.RunTimeTicks) : null;
    if (rt) { parts.push(rt); }
    parts.forEach(function (p, i) {
      if (i) { ui.meta.appendChild(A.el('span', 'amb-next-sep', '\u00b7')); }
      ui.meta.appendChild(A.el('span', null, p));
    });
    ui.meta.style.display = parts.length ? '' : 'none';
    var overview = next.Overview || '';
    ui.desc.textContent = overview;
    ui.desc.style.display = overview ? '' : 'none';
  }

  function updateNextCountdown(ui, dlg, left) {
    var cd = dlg && dlg.querySelector('.upNextDialog-countdownText');
    var secs = null;
    if (left != null) {
      secs = Math.max(0, Math.round(left));
    } else if (cd) {
      var digits = (cd.textContent || '').replace(/[^0-9]/g, '');
      if (digits) { secs = parseInt(digits, 10); }
    }
    if (secs == null || isNaN(secs)) {
      ui.count.style.display = 'none';
      return;
    }
    ui.count.style.display = '';
    if (secs > ui.countMax) { ui.countMax = secs; }
    if (secs > state.countMax) { state.countMax = secs; }
    var max = Math.max(ui.countMax || 0, secs, 1);
    var pct = Math.max(0, Math.min(100, (secs / max) * 100));
    ui.fill.style.width = pct + '%';
    ui.countText.textContent = A.t('plNextIn').replace('{0}', secs);
  }

  function syncNextScreen() {
    if (!enabled() || !on(cfg().PlayerSkin) || !inPlayer()) {
      hideNextScreen();
      return;
    }
    var dlg = document.querySelector('#videoOsdPage .upNextDialog');
    var next = state.next;
    var visible = !!(dlg && dlg.isConnected && !dlg.classList.contains('hide') && !dlg.classList.contains('upNextDialog-hidden'));
    var left = timeLeft();
    if (state.end && state.end.id !== state.itemId) { state.end = null; }
    if (visible && next && left != null && !state.end) {
      state.end = { id: state.itemId, zone: endZone(left), back: false };
    }
    var end = state.end;
    if (end && visible) { end.count = !!dlg.querySelector('.upNextDialog-countdownText'); }
    if (visible && end && left > end.zone + 2) {
      /* Moved back out of the ending. The client shows its card only once per
         episode, so from here on the screen follows the time left. */
      end.back = true;
      hideNextScreen();
      clickNativeUpNext('.btnHide');
      return;
    }
    var again = !visible && !!end && end.back && left != null && left <= end.zone && !state.video.ended;
    if (!next || (!visible && !again)) {
      hideNextScreen();
      return;
    }
    if (nextScreen && (!nextScreen.el || !nextScreen.el.isConnected)) {
      hideNextScreen();
    }
    if (!nextScreen) {
      if (!document.body) { return; }
      nextScreen = buildNextScreen();
      document.body.appendChild(nextScreen.el);
    }
    var ui = nextScreen;
    fillNextScreen(ui, next);
    updateNextCountdown(ui, dlg, again && end.count ? left : null);
    root.classList.add('amb-next-open');
    /* Checked on every tick: the client also moves the focus when its own card
       or controls appear, and a panel above gives it back when it closes. */
    var ae = document.activeElement;
    var typing = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable));
    if (!ui.el.contains(ae) && !(typing && ae.type !== 'range') && !menuOpen()) { focusOverlayButton(ui.play); }
  }

  /* ---------------- Audio / subtitle sheets ----------------
     The native action sheets keep doing the switching; we only mark them so
     the CSS can draw the Netflix panel. Known-language tracks get a readable
     label from our stream metadata; the others keep Jellyfin's own cleaned
     text as-is (no hardcoded word deletion). */
  var sheetWatch = null;

  function stopSheetWatch() {
    if (sheetWatch) {
      clearInterval(sheetWatch);
      sheetWatch = null;
    }
  }

  /* Several versions: only the one whose id is in the stream address. */
  function playingSource() {
    var list = (state.item && state.item.MediaSources) || [];
    var src = list[0];
    if (list.length > 1) {
      var url = (state.video && (state.video.currentSrc || state.video.src)) || '';
      src = list.filter(function (s) { return url.indexOf(s.Id) !== -1; })[0];
    }
    return src || null;
  }

  function playingLabels(type) {
    var src = playingSource();
    return src ? A.trackLabels(src, type) : {};
  }

  /* Audio and subtitles live in the settings sheet: their buttons are hidden
     (10-player.css) and these rows press them. */
  function currentTrack(kind) {
    var pm = findPlaybackManager();
    var get = pm && (kind === 'audio' ? pm.getAudioStreamIndex : pm.getSubtitleStreamIndex);
    if (typeof get !== 'function') { return ''; }
    try {
      var index = get.call(pm, pm.getCurrentPlayer());
      if (kind === 'subs' && (index === null || index === undefined || index < 0)) { return tr('Off', 'plOff'); }
      return playingLabels(kind === 'audio' ? 'Audio' : 'Subtitle')[index] || '';
    } catch (e) { return ''; }
  }

  /* Same as a click outside the panel, which the web client's dialog helper
     treats as "close". */
  function dismissSheet(sheet) {
    ['mousedown', 'click'].forEach(function (type) {
      sheet.parentNode.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    });
  }

  function addTrackRows(sheet) {
    var first = sheet.querySelector('.actionSheetMenuItem');
    var settings = document.querySelector('#videoOsdPage .btnVideoOsdSettings');
    if (!first || !settings) { return; }
    var focused = document.activeElement === first;
    var added = [];
    [['audio', '.btnAudio', tr('Audio', 'plAudio')], ['subs', '.btnSubtitles', tr('Subtitles', 'plSubs')]].forEach(function (d) {
      var btn = document.querySelector('#videoOsdPage ' + d[1]);
      if (!btn || btn.classList.contains('hide')) { return; }
      var row = A.el('button', first.className);
      row.type = 'button';
      row.setAttribute('data-id', 'amb-' + d[0]);
      var body = A.el('div', 'listItemBody actionsheetListItemBody');
      body.appendChild(A.el('div', 'listItemBodyText actionSheetItemText', d[2]));
      row.appendChild(body);
      var now = currentTrack(d[0]);
      if (now) { row.appendChild(A.el('div', 'listItemAside actionSheetItemAsideText', now)); }
      // The web client does not know this row: it must not see the click.
      row.addEventListener('click', function (e) {
        e.stopPropagation();
        sheet.addEventListener('close', function () {
          // A hidden button has no position: the sheet opens where this one was.
          btn.getBoundingClientRect = function () { return settings.getBoundingClientRect(); };
          setTimeout(function () { btn.click(); }, 0);
        }, { once: true });
        dismissSheet(sheet);
      });
      first.parentNode.insertBefore(row, first);
      added.push(row);
    });
    if (focused && added.length) { added[0].focus(); }
  }

  function decorateSheet(kind, title) {
    var sheet = document.querySelector('.actionSheet.opened:not([data-amb-sheet])');
    if (!sheet) { return false; }
    sheet.setAttribute('data-amb-sheet', kind);
    sheet.classList.add('amb-sheet', 'amb-sheet-' + kind);
    var container = sheet.parentNode;
    if (container && container.classList.contains('dialogContainer') && !sheet.querySelector('.jf-sheet-close')) {
      var x = A.el('button', 'jf-sheet-close');
      x.type = 'button';
      x.setAttribute('aria-label', tr('Close', 'close'));
      x.appendChild(A.icon('close'));
      x.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        dismissSheet(sheet);
      });
      sheet.appendChild(x);
    }
    if (kind === 'settings') {
      labelQualityRow(sheet);
      addTrackRows(sheet);
    }
    var content = sheet.querySelector('.actionSheetContent');
    if (title && content && !content.querySelector('.actionSheetTitle')) {
      content.insertBefore(A.el('h1', 'actionSheetTitle', title), content.firstChild);
    }
    if (kind === 'audio' || kind === 'subs') {
      var names = playingLabels(kind === 'audio' ? 'Audio' : 'Subtitle');
      sheet.querySelectorAll('.actionSheetItemText').forEach(function (t) {
        if (!t.getAttribute('title')) { t.setAttribute('title', t.textContent); }
        var row = t.closest('[data-id]');
        var label = row && names[row.getAttribute('data-id')];
        if (label) { t.textContent = label; }
      });
    }
    placeSheet(sheet);
    return true;
  }

  /* The client placed the sheet before its content changed. Measured from the
     left edge, where its width is not limited by the room left on its right
     (offsetWidth: the opening animation still scales it). */
  function placeSheet(sheet) {
    var top = parseFloat(sheet.style.top);
    var left = parseFloat(sheet.style.left);
    if (left >= 0) { sheet.style.left = '10px'; }
    /* The quality menu lost most of its rows: centred on its button again, as
       the client does. */
    var btn = sheet.hasAttribute('data-amb-q') && document.querySelector('#videoOsdPage .btnVideoOsdSettings');
    var r = btn && btn.getBoundingClientRect();
    if (r && r.width) {
      if (left >= 0) { left = Math.max(0, r.left + (r.width - sheet.offsetWidth) / 2); }
      if (top >= 0) { top = Math.max(0, r.top + (r.height - sheet.offsetHeight) / 2); }
    }
    if (left >= 0) { sheet.style.left = Math.max(10, Math.min(left, window.innerWidth - sheet.offsetWidth - 10)) + 'px'; }
    if (top >= 0) { sheet.style.top = Math.max(10, Math.min(top, window.innerHeight - sheet.offsetHeight - 10)) + 'px'; }
  }

  function watchSheet(kind, title) {
    stopSheetWatch();
    var n = 0;
    sheetWatch = setInterval(function () {
      if (decorateSheet(kind, title) || ++n > 40) {
        stopSheetWatch();
      }
    }, 50);
  }

  document.addEventListener('click', function (e) {
    if (!enabled() || !on(cfg().PlayerSkin) || !inPlayer() || !e.target || !e.target.closest) { return; }
    var row = e.target.closest('.actionSheet.amb-sheet-settings .actionSheetMenuItem');
    if (row) {
      if (/^amb-/.test(row.getAttribute('data-id') || '')) { return; }
      var name = row.querySelector('.actionSheetItemText');
      watchSheet('option', name ? name.textContent.trim() : '');
      return;
    }
    var b = e.target.closest('.videoOsdBottom button');
    if (!b) { return; }
    if (b.classList.contains('btnSubtitles')) { watchSheet('subs'); }
    else if (b.classList.contains('btnAudio')) { watchSheet('audio'); }
    else if (b.classList.contains('btnVideoOsdSettings')) { watchSheet('settings', tr('Settings', 'plSettings')); }
  }, true);

  /* ---------------- Pause screen ---------------- */

  function menuOpen() {
    // Some plugins (GetAvatar) keep a closed dialog in the page for good:
    // only an open one counts, or the pause screen never shows.
    return !!document.querySelector('.actionSheet.opened, .dialog.opened, .nf-panel');
  }

  function clearTimer() {
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  }

  function hidePause() {
    clearTimer();
    root.classList.remove('amb-pause-on');
    if (state.pause) {
      state.pause.classList.remove('is-on');
    }
  }

  function armPause() {
    clearTimer();
    var v = state.video;
    if (!v || !v.paused || !enabled() || !on(cfg().PauseScreen)) { return; }
    var d = parseInt(cfg().PauseScreenDelay, 10);
    if (isNaN(d) || d < 0) { d = 10; }
    state.timer = setTimeout(function () {
      state.timer = null;
      var vv = state.video;
      if (!vv || !vv.paused || vv.seeking || vv.ended || !inPlayer() || !enabled() || !on(cfg().PauseScreen)) { return; }
      if (menuOpen()) { armPause(); return; }
      showPause();
    }, Math.max(1, d) * 1000);
  }

  function buildPause(host) {
    var ov = A.el('div', 'amb-pause');
    ov.setAttribute('aria-hidden', 'true');
    var inner = A.el('div', 'amb-pause-inner');
    inner.appendChild(A.el('div', 'amb-pause-kicker', A.t('plWatching')));
    inner.appendChild(A.el('div', 'amb-pause-brand'));
    inner.appendChild(A.el('div', 'amb-pause-ep'));
    inner.appendChild(A.el('div', 'amb-pause-meta'));
    inner.appendChild(A.el('p', 'amb-pause-overview'));
    ov.appendChild(inner);
    ov.appendChild(A.el('div', 'amb-pause-flag', A.t('plPaused')));
    host.appendChild(ov);
    return ov;
  }

  function fillPause(ov) {
    var item = state.item;
    if (!item || ov.getAttribute('data-id') === item.Id) { return; }
    ov.setAttribute('data-id', item.Id);
    var brand = ov.querySelector('.amb-pause-brand');
    brand.textContent = '';
    var logo = null;
    if (item.Type !== 'Episode') {
      try { logo = A.logoOf(item, 600); } catch (e) { logo = null; }
    } else if (item.ParentLogoItemId && item.ParentLogoImageTag) {
      logo = A.imageUrl(item.ParentLogoItemId, 'Logo', item.ParentLogoImageTag, 600);
    }
    if (logo) {
      var img = A.el('img', 'amb-pause-logo');
      img.alt = titleOf(item);
      img.src = logo;
      img.onerror = function () {
        brand.textContent = '';
        brand.appendChild(A.el('h1', 'amb-pause-title', titleOf(item)));
      };
      brand.appendChild(img);
    } else {
      brand.appendChild(A.el('h1', 'amb-pause-title', titleOf(item)));
    }
    var ep = '';
    if (item.Type === 'Episode') {
      ep = (item.ParentIndexNumber != null && item.IndexNumber != null ?
        A.t('plSeasonEp', item.ParentIndexNumber).replace('{1}', item.IndexNumber) + ' ' : '') +
        '\u201c' + (item.Name || '') + '\u201d';
    }
    ov.querySelector('.amb-pause-ep').textContent = ep;
    var meta = ov.querySelector('.amb-pause-meta');
    meta.textContent = '';
    var parts = [];
    if (item.ProductionYear) { parts.push(String(item.ProductionYear)); }
    if (item.OfficialRating) { parts.push(item.OfficialRating); }
    var dur = A.duration(item.RunTimeTicks);
    if (dur) { parts.push(dur); }
    var v = state.video;
    var ends = v && v.duration && isFinite(v.duration) ? A.endsAt(item, (v.duration - v.currentTime) * 10000000) : A.endsAt(item);
    if (ends) { parts.push(ends); }
    parts.forEach(function (p, i) {
      if (i) { meta.appendChild(A.el('span', 'amb-pause-dot', '\u00b7')); }
      meta.appendChild(A.el('span', null, p));
    });
    ov.querySelector('.amb-pause-overview').textContent = item.Overview || '';
  }

  /* Jellyfin Enhanced has a pause screen too, on by default: both would be drawn
     one over the other. Ours is on: put theirs away for this pause. */
  function dropOtherPause() {
    if (!root.classList.contains('pause-screen-active') || !root.classList.contains('amb-pause-screen')) { return; }
    var je = window.JellyfinEnhanced;
    var other = je && je.pauseScreenInstance;
    if (other && typeof other.hideOverlay === 'function') {
      try { other.hideOverlay(true); } catch (e) { /* hidden by the CSS */ }
    }
  }
  new MutationObserver(dropOtherPause).observe(root, { attributes: true, attributeFilter: ['class'] });

  function showPause() {
    var v = state.video;
    if (!v || !state.item || !enabled() || !on(cfg().PauseScreen)) { return; }
    var host = v.parentNode;
    if (!host) { return; }
    var ov = host.querySelector(':scope > .amb-pause');
    if (!ov) { ov = buildPause(host); }
    state.pause = ov;
    fillPause(ov);
    ov.classList.add('is-on');
    root.classList.add('amb-pause-on');
  }

  function onInteract() {
    if (!inPlayer() || !enabled()) { return; }
    if (!state.pause || !state.pause.classList.contains('is-on')) {
      if (state.timer && state.video && state.video.paused) { armPause(); }
      return;
    }
    hidePause();
    armPause();
  }

  var boundVideo = null;
  var boundListeners = [];

  function unbindVideo() {
    if (boundVideo) {
      boundListeners.forEach(function (pair) {
        try { boundVideo.removeEventListener(pair[0], pair[1]); } catch (e) { /* ignore */ }
      });
      try { boundVideo.removeAttribute('data-amb-player'); } catch (e2) { /* ignore */ }
    }
    boundVideo = null;
    boundListeners = [];
  }

  function bindVideo(v) {
    if (v.getAttribute('data-amb-player')) { return; }
    if (boundVideo && boundVideo !== v) {
      var nextKey = idFromVideo(v) || state.itemId || '';
      var sameItem = !!(nextKey && buf.itemKey && nextKey === buf.itemKey);
      unbindVideo();
      resetBuffering(!sameItem);
    }
    v.setAttribute('data-amb-player', '1');
    boundVideo = v;
    boundListeners = [];
    function listen(target, ev, fn) {
      target.addEventListener(ev, fn);
      boundListeners.push([ev, fn]);
    }
    listen(v, 'pause', armPause);
    listen(v, 'play', hidePause);
    listen(v, 'playing', hidePause);
    listen(v, 'seeking', function () {
      hidePause();
      if (v.paused) { armPause(); }
    });
    listen(v, 'emptied', hidePause);
    listen(v, 'playing', onBufPlaying);
    listen(v, 'canplay', onBufCanPlay);
    listen(v, 'waiting', onBufWaiting);
    listen(v, 'pause', abortBufStall);
    listen(v, 'ended', abortBufStall);
    listen(v, 'emptied', onBufEmptied);
    /* Usually already playing by the time we find it. */
    if (!v.paused && v.readyState > 2) { onBufPlaying(); }
  }

  /* ---------------- Buffering-aware quality fallback ----------------
     Two significant stalls (>= 1.5 s each) in a rolling 60 s window, or a
     single stall longer than 8 s, lower the streaming bitrate one step when
     Jellyfin is in automatic quality mode. It never runs before the first
     playing event, while paused, on other routes, or when skins are off. */

  function clearBufTimers() {
    if (buf.thresholdTimer) {
      clearTimeout(buf.thresholdTimer);
      buf.thresholdTimer = null;
    }
    if (buf.longTimer) {
      clearTimeout(buf.longTimer);
      buf.longTimer = null;
    }
  }

  function resetBuffering(full) {
    clearBufTimers();
    buf.waiting = false;
    buf.waitSince = 0;
    buf.significantSince = 0;
    buf.events = [];
    buf.started = false;
    if (full) {
      buf.triggered = false;
      buf.learnedChecked = false;
      buf.itemKey = '';
      buf.token++;
    }
  }

  function bufferTrackingAllowed() {
    var v = state.video;
    return !!(v && buf.started && enabled() && inPlayer() && !v.paused && !v.ended && !buf.triggered);
  }

  function onBufWaiting() {
    if (!bufferTrackingAllowed()) { return; }
    clearBufTimers();
    buf.waiting = true;
    buf.waitSince = Date.now();
    buf.significantSince = 0;
    buf.thresholdTimer = setTimeout(function () {
      buf.thresholdTimer = null;
      if (!bufferTrackingAllowed() || !buf.waiting) { return; }
      buf.significantSince = Date.now();
    }, STALL_SIGNIFICANT_MS);
    buf.longTimer = setTimeout(function () {
      buf.longTimer = null;
      if (!bufferTrackingAllowed() || !buf.waiting) { return; }
      tryTriggerQuality();
    }, STALL_LONG_MS);
  }

  function finishBufStall() {
    if (!buf.waiting) { return; }
    clearBufTimers();
    var wasSignificant = buf.significantSince > 0;
    var now = Date.now();
    var waitDur = buf.waitSince ? now - buf.waitSince : 0;
    buf.waiting = false;
    buf.waitSince = 0;
    buf.significantSince = 0;
    if (!wasSignificant || buf.triggered) { return; }
    buf.events.push(now);
    buf.events = buf.events.filter(function (t) { return now - t <= STALL_WINDOW_MS; });
    if (waitDur >= STALL_LONG_MS || buf.events.length >= STALL_COUNT) {
      tryTriggerQuality();
    }
  }

  function abortBufStall() {
    clearBufTimers();
    buf.waiting = false;
    buf.waitSince = 0;
    buf.significantSince = 0;
  }

  function onBufPlaying() {
    var v = state.video;
    if (!v) { return; }
    var first = !buf.started;
    if (first) {
      buf.started = true;
      buf.itemKey = idFromVideo(v) || state.itemId || '';
      if (!buf.triggered) { buf.events = []; }
    }
    finishBufStall();
    if (first && !buf.learnedChecked) {
      buf.learnedChecked = true;
      announceLearnedLimit();
    }
  }

  function onBufCanPlay() {
    if (!buf.waiting) { return; }
    finishBufStall();
  }

  function onBufEmptied() {
    var v = state.video;
    var key = (v && idFromVideo(v)) || state.itemId || '';
    var sameItem = !!(key && buf.itemKey && key === buf.itemKey);
    resetBuffering(!sameItem);
  }

  function toBitrate(value) {
    if (typeof value === 'number' && isFinite(value)) { return value; }
    if (value && typeof value === 'object' && typeof value.maxBitrate === 'number' && isFinite(value.maxBitrate)) {
      return value.maxBitrate;
    }
    return 0;
  }

  function lowerBitrate(cur) {
    if (!(cur > 800000)) { return 0; }
    var cap = cur * 0.6;
    var target = 0;
    for (var i = 0; i < BUF_LADDER.length; i++) {
      if (BUF_LADDER[i] < cap && BUF_LADDER[i] > target) { target = BUF_LADDER[i]; }
    }
    if (!target || target < 800000) { target = 800000; }
    return target < cur ? target : 0;
  }

  /* Jellyfin 12.4 has neither window.playbackManager nor require(). The
     webpack runtime hands its loader to any chunk that asks for it, and the
     manager's module is always loaded while something plays: find it by the
     methods it defines. Anything unexpected means no manager and no fallback. */
  function isManager(o) {
    return !!o && typeof o.getMaxStreamingBitrate === 'function' && typeof o.setMaxStreamingBitrate === 'function' &&
      typeof o.enableAutomaticBitrateDetection === 'function' && typeof o.getCurrentPlayer === 'function';
  }

  function findPlaybackManager() {
    if (playbackManager) { return playbackManager; }
    if (isManager(window.playbackManager)) { return (playbackManager = window.playbackManager); }
    var chunks = window.webpackChunk;
    if (!chunks || typeof chunks.push !== 'function' || chunks.push === Array.prototype.push) { return null; }
    try {
      var load = null;
      chunks.push([['jellyflix-' + Date.now()], {}, function (r) { load = r; }]);
      if (!load || !load.m) { return null; }
      Object.keys(load.m).some(function (id) {
        var src = Function.prototype.toString.call(load.m[id]);
        if (!/\.setMaxStreamingBitrate\s*=/.test(src) || !/\.enableAutomaticBitrateDetection\s*=/.test(src)) { return false; }
        var mod = load(id);
        return Object.keys(mod || {}).some(function (k) {
          if (!isManager(mod[k])) { return false; }
          playbackManager = mod[k];
          return true;
        });
      });
    } catch (e) { /* no manager */ }
    return playbackManager;
  }

  function setMaxBitrate(pm, options) {
    if (!pm || typeof pm.setMaxStreamingBitrate !== 'function') { return; }
    try {
      var result = pm.setMaxStreamingBitrate(options);
      if (result && typeof result.catch === 'function') {
        result.catch(function () { /* ignore */ });
      } else if (result && typeof result.then === 'function') {
        result.then(null, function () { /* ignore */ });
      }
    } catch (e) { /* ignore */ }
  }

  /* '' until the client has signed in. */
  function bufferUserId() {
    try { return A.api().getCurrentUserId() || ''; } catch (e) { return ''; }
  }

  function readBufferLimit() {
    try {
      var raw = window.localStorage.getItem(BUFFER_LIMIT_KEY);
      if (!raw) { return null; }
      var rec = JSON.parse(raw);
      if (!rec || typeof rec.bitrate !== 'number' || !(rec.bitrate > 0)) { return null; }
      return rec;
    } catch (e) { return null; }
  }

  /* Jellyfin saves a bitrate choice in this browser: automatic mode off plus
     the rate. Without care our temporary limit would last forever. */
  function savedQuality(net) {
    return { auto: 'enableautobitratebitrate-Video-' + net, max: 'maxbitrate-Video-' + net };
  }

  /* Is the saved quality still the one we set? If not, the viewer chose
     another one since and it is not ours to change. */
  function limitInPlace(rec) {
    try {
      var k = savedQuality(rec.net);
      return window.localStorage.getItem(k.auto) === 'false' && Number(window.localStorage.getItem(k.max)) === rec.bitrate;
    } catch (e) { return false; }
  }

  function storeBufferLimit(bitrate) {
    try {
      var net = String((A.api().getSavedEndpointInfo() || {}).IsInNetwork);
      window.localStorage.setItem(BUFFER_LIMIT_KEY, JSON.stringify({
        userId: bufferUserId(),
        bitrate: bitrate,
        net: net,
        prev: window.localStorage.getItem(savedQuality(net).max),
        until: Date.now() + BUFFER_LIMIT_TTL
      }));
      return true;
    } catch (e) { return false; }
  }

  /* Forget the limit and put the saved quality back to automatic. */
  function clearBufferLimit() {
    var rec = readBufferLimit();
    if (!rec) { return; }
    try {
      window.localStorage.removeItem(BUFFER_LIMIT_KEY);
      if (!limitInPlace(rec)) { return; }
      var k = savedQuality(rec.net);
      window.localStorage.setItem(k.auto, 'true');
      if (rec.prev) { window.localStorage.setItem(k.max, rec.prev); }
    } catch (e) { /* ignore */ }
  }

  /* Expired, or another account signed in. */
  function dropStaleLimit() {
    var rec = readBufferLimit();
    var uid = rec && bufferUserId();
    if (rec && (!(rec.until > Date.now()) || (uid && rec.userId !== uid))) { clearBufferLimit(); }
  }

  function playerToast(message, actionLabel, onAction) {
    if (!document.body) { return; }
    var host = document.getElementById('amb-ptoasts');
    if (!host) {
      host = A.el('div', 'amb-ptoasts');
      host.id = 'amb-ptoasts';
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    var item = A.el('div', 'amb-ptoast');
    item.setAttribute('role', 'status');
    item.appendChild(A.el('span', 'amb-ptoast-msg', message));
    var timer = null;
    function close() {
      clearTimeout(timer);
      if (item.parentNode) { item.parentNode.removeChild(item); }
      if (host && !host.children.length && host.parentNode) { host.parentNode.removeChild(host); }
    }
    if (actionLabel && typeof onAction === 'function') {
      var act = A.el('button', 'amb-ptoast-action', actionLabel);
      act.type = 'button';
      act.addEventListener('click', function () {
        close();
        try { onAction(); } catch (e) { /* ignore */ }
      });
      item.appendChild(act);
    }
    var x = A.el('button', 'amb-ptoast-close');
    x.type = 'button';
    x.setAttribute('aria-label', tr('Close', 'close'));
    x.appendChild(A.icon('close'));
    x.addEventListener('click', close);
    item.appendChild(x);
    host.appendChild(item);
    timer = setTimeout(close, 15000);
  }

  function notifyQuality(msgKey, onRestore) {
    var message = A.t(msgKey);
    var label = A.t('plQualityRestore');
    var opts = {
      duration: 15000,
      actionLabel: label,
      onAction: function () {
        try { onRestore(); } catch (e) { /* ignore */ }
      }
    };
    try {
      if (typeof A.nfToast === 'function') {
        A.nfToast(message, opts);
        return;
      }
      if (typeof A.toast === 'function') {
        A.toast(message, opts);
        return;
      }
    } catch (e2) { /* fall through */ }
    playerToast(message, label, opts.onAction);
  }

  function restoreQuality() {
    clearBufferLimit();
    var pm = inPlayer() && findPlaybackManager();
    if (pm) { setMaxBitrate(pm, { enableAutomaticBitrateDetection: true, maxBitrate: 0 }); }
  }

  /* What the stream really needs: a limit above the file's own bitrate would
     only reload the same direct-play stream. */
  function streamBitrate(pm) {
    var cur = toBitrate(pm.getMaxStreamingBitrate());
    var src = null;
    try { src = pm.currentMediaSource(pm.getCurrentPlayer()); } catch (e) { /* unknown */ }
    return src && src.Bitrate > 0 ? Math.min(cur, src.Bitrate) : cur;
  }

  function tryTriggerQuality() {
    if (buf.triggered || !buf.started || !enabled() || !inPlayer()) { return; }
    var v = state.video;
    if (!v || v.paused || v.ended) { return; }
    buf.triggered = true;
    var token = buf.token;
    var pm = findPlaybackManager();
    var target = 0;
    try {
      if (!pm || !pm.enableAutomaticBitrateDetection()) { return; }
      target = lowerBitrate(streamBitrate(pm));
      if (!(target > 0)) { return; }
      /* Below the file's bitrate the server has to transcode. Same condition
         as the client's own quality menu: without the right, the player would
         stop with an error. */
      A.api().getCurrentUser().then(function (user) {
        if (token !== buf.token || !inPlayer() || !enabled() || !pm.enableAutomaticBitrateDetection()) { return; }
        if (!user || !user.Policy || !user.Policy.EnableVideoPlaybackTranscoding) { return; }
        if (!storeBufferLimit(target)) { return; }
        setMaxBitrate(pm, { enableAutomaticBitrateDetection: false, maxBitrate: target });
        notifyQuality('plQualityLowered', restoreQuality);
      }).catch(function () { /* keep the current quality */ });
    } catch (e) { /* keep the current quality */ }
  }

  /* A limit set earlier is still the saved quality, so this playback already
     uses it: only say so, and offer the way back. */
  function announceLearnedLimit() {
    if (!enabled() || !inPlayer()) { return; }
    dropStaleLimit();
    var rec = readBufferLimit();
    if (!rec) { return; }
    if (!limitInPlace(rec)) { clearBufferLimit(); return; }
    buf.triggered = true;
    var pm = findPlaybackManager();
    try {
      var src = pm && pm.currentMediaSource(pm.getCurrentPlayer());
      if (src && src.Bitrate > 0 && src.Bitrate <= rec.bitrate) { return; }
    } catch (e) { /* unknown bitrate */ }
    notifyQuality('plQualityLimited', restoreQuality);
  }

  ['mousemove', 'pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, onInteract, { passive: true, capture: true });
  });

  /* ---------------- subtitles clear the controls ----------------
     Netflix lifts the captions while the controls are up; mirror the OSD
     visibility on <html> so the CSS can do the same. */
  var osdObs = null;
  var osdNode = null;

  function syncOsd() {
    var b = osdNode;
    var was = root.classList.contains('amb-osd-up');
    var up = !!(enabled() && on(cfg().PlayerSkin) && b && b.isConnected && inPlayer() && !b.classList.contains('videoOsdBottom-hidden') && !b.classList.contains('hide'));
    root.classList.toggle('amb-osd-up', up);
    if (up) {
      fitOsdRow();
      liftSubtitles();
    } else {
      restoreCues();
    }
    if (up && !was) { placeOsdInfo(); }
  }

  /* Captions go right above the seek bar, whatever the height of the controls
     (the 120px used before put them under the Pause button of a phone held
     sideways). Those placed at the top of the picture stay there. */
  function liftSubtitles() {
    var controls = osdNode.querySelector('.osdControls');
    if (!controls) { return; }
    var bar = osdNode.offsetHeight - controls.offsetTop;
    var lift = lowerCues() ? bar + 6 : 0;
    var box = document.querySelector('.videoPlayerContainer .videoSubtitles');
    if (box) {
      // Drawn by the client. Empty between two lines: the room below is then only in the margin.
      var inner = box.querySelector('.videoSubtitlesInner');
      var free = window.innerHeight - box.offsetTop - box.offsetHeight +
        (inner ? parseFloat(getComputedStyle(inner).marginBottom) || 0 : 0);
      lift = box.style.top && box.style.top !== 'auto' ? 0 : bar + 12 - free; // 12: the scrim starts there
    }
    root.style.setProperty('--amb-cue-lift', Math.max(0, Math.round(lift)) + 'px');
  }

  /* Captions drawn by the browser: the client leaves two empty lines below
     them. Not while the controls are up: at the very bottom, the same lift suits
     every text size. False when they are at the top of the picture. */
  var loweredCues = [];

  function lowerCues() {
    var bottom = true;
    if (!state.video || !root.classList.contains('amb-osd-up')) { return bottom; }
    Array.prototype.forEach.call(state.video.textTracks || [], function (t) {
      if (t.mode !== 'showing') { return; }
      t.addEventListener('cuechange', lowerCues); // the same function is added once
      var first = t.cues && t.cues[0];
      if (first && first.line >= 0 && (first.snapToLines || first.line < 50)) { bottom = false; }
      Array.prototype.forEach.call(t.activeCues || [], function (c) {
        if (c.snapToLines && c.line < 0) {
          loweredCues.push([c, c.line]);
          c.line = 'auto';
        }
      });
    });
    return bottom;
  }

  function restoreCues() {
    loweredCues.forEach(function (p) { p[0].line = p[1]; });
    loweredCues = [];
  }

  /* Jellyfin Enhanced adds buttons: rather than leave the last one alone on a
     second row, hide the end time, then the name of the "next" button. */
  var rowKey = '';

  function fitOsdRow() {
    var row = osdNode.querySelector('.buttons');
    if (!row) { return; }
    var kids = Array.prototype.slice.call(row.children);
    var key = row.clientWidth + '|' + row.textContent.length + '|' + kids.map(function (k) {
      return k.className + (k.getAttribute('data-amb-label') || '');
    }).join('|');
    if (key === rowKey) { return; }
    rowKey = key;
    function wraps() {
      // offsetParent: not the buttons moved to the middle of the picture.
      var mids = kids.filter(function (k) { return k.offsetParent && k.offsetWidth; })
        .map(function (k) { return k.offsetTop + k.offsetHeight / 2; });
      return Math.max.apply(null, mids) - Math.min.apply(null, mids) > 22;
    }
    row.classList.remove('amb-no-time', 'amb-no-label');
    if (wraps()) { row.classList.add('amb-no-time'); }
    if (wraps()) { row.classList.add('amb-no-label'); }
  }

  window.addEventListener('resize', syncOsd);

  function watchOsd() {
    var b = (enabled() && inPlayer()) ? document.querySelector('#videoOsdPage .videoOsdBottom') : null;
    if (b === osdNode) { syncOsd(); return; }
    if (osdObs) { osdObs.disconnect(); }
    osdNode = b;
    if (b) {
      osdObs = osdObs || new MutationObserver(syncOsd);
      osdObs.observe(b, { attributes: true, attributeFilter: ['class'] });
    }
    syncOsd();
  }

  /* ---------------- wiring ---------------- */

  /* Quality menu: Jellyfin lists bare bitrates ("8 Mbps") in BOTH the video
     and the audio quality sheet. The video one becomes one row per
     resolution, which picks the highest bitrate of that resolution. Audio
     options use rates that are not in the video list: left untouched. */
  /* Bitrates of the Jellyfin 12.4 client (qualityOptions). */
  var VIDEO_OPTIONS = [
    120000000, 80000000, 60000000, 40000000, 20000000, 15000000, 10000000,
    8000000, 6000000, 4000000, 3000000, 1500000, 720000, 420000
  ];
  /* Widths the Jellyfin 12.4 server encodes to, by H.264 bitrate at 30 fps
     (ResolutionNormalizer). */
  var SERVER_WIDTHS = [
    [365000, 416], [730000, 640], [1100000, 768], [3000000, 960],
    [6000000, 1280], [13500000, 1920], [28000000, 2560], [50000000, 3840]
  ];
  var AUDIO_OPTIONS = [2000000, 1500000, 1000000, 320000, 256000, 192000, 128000, 96000, 64000];

  function nearRate(rate, target) {
    return Math.abs(rate - target) <= 1;
  }

  function inRates(map, bps) {
    for (var k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k) && nearRate(Number(k), bps)) { return true; }
    }
    return false;
  }

  function isVideoQualityMenu(rates) {
    var videoMap = {};
    var audioMap = {};
    VIDEO_OPTIONS.forEach(function (r) { videoMap[r] = 1; });
    AUDIO_OPTIONS.forEach(function (r) { audioMap[r] = 1; });
    var videoOnly = false;
    for (var i = 0; i < rates.length; i++) {
      if (!inRates(videoMap, rates[i])) { return false; }
      if (!inRates(audioMap, rates[i])) { videoOnly = true; }
    }
    return videoOnly;
  }

  /* Class from the width too, so letterboxed films (1920x800) still count as
     1080p. 0 when unknown. */
  function heightClass(w, h) {
    if (!w && !h) { return 0; }
    if (w >= 3200 || h >= 2000) { return 2160; }
    if (w >= 2200 || h >= 1300) { return 1440; }
    if (w >= 1700 || h >= 1000) { return 1080; }
    if (w >= 1100 || h >= 700) { return 720; }
    if (w >= 700 || h >= 470) { return 480; }
    return 360;
  }

  function sourceVideo() {
    var src = playingSource() || state.item || {};
    var v = (src.MediaStreams || []).filter(function (m) { return m.Type === 'Video'; })[0] || {};
    var it = state.item || {};
    return {
      height: heightClass(v.Width || it.Width || 0, v.Height || it.Height || 0),
      rate: src.Bitrate || v.BitRate || 0,
      fps: v.RealFrameRate || v.AverageFrameRate || 30
    };
  }

  /* What the server makes of a bitrate limit: the file as it is when it fits,
     else a smaller picture, with the server's own scale for low rates. */
  function videoHeightFor(bps, src) {
    if (src.rate && bps >= src.rate) { return src.height; }
    var rate = bps - Math.min(bps * 0.3, 192000); // the sound's share
    if (rate <= 500000) { rate *= 4; }
    else if (rate <= 1000000) { rate *= 3; }
    else if (rate <= 2000000) { rate *= 2.5; }
    else if (rate <= 3000000) { rate *= 2; }
    rate *= src.fps <= 30 ? 30 / src.fps : 1 / Math.sqrt(src.fps / 30);
    var fit = SERVER_WIDTHS.filter(function (p) { return rate <= p[0]; })[0];
    var height = heightClass(fit ? fit[1] : 3840, 0);
    return src.height ? Math.min(height, src.height) : height;
  }

  function resLabel(h) {
    return h >= 2160 ? '4K' : h + 'p';
  }

  function labelQualityMenu() {
    var sheet = document.querySelector('.actionSheet.opened:not([data-amb-q])');
    if (!sheet) { return; }
    var texts = Array.prototype.slice.call(sheet.querySelectorAll('.actionSheetItemText'));
    var rx = /^\s*(\d+(?:\.\d+)?)\s*(Mbps|kbps)\s*$/;
    var hits = [];
    texts.forEach(function (t) {
      var m = rx.exec(t.textContent || '');
      if (!m) { return; }
      hits.push({ node: t, m: m, bps: parseFloat(m[1]) * (m[2] === 'Mbps' ? 1000000 : 1000) });
    });
    if (!hits.length || !isVideoQualityMenu(hits.map(function (h) { return h.bps; }))) { return; }
    sheet.setAttribute('data-amb-q', '1');
    var src = sourceVideo();
    var v = state.video;
    var shown = v ? heightClass(v.videoWidth, v.videoHeight) : 0;
    var cap = Infinity;
    var now = -1;
    var rows = hits.map(function (h) { return h.node.closest('.actionSheetMenuItem'); });
    var checkOf = function (i) { return rows[i].querySelector('.actionsheetMenuItemIcon'); };
    var heights = hits.map(function (h, i) {
      // A lower bitrate never announces a larger picture than the one above.
      cap = Math.min(cap, videoHeightFor(h.bps, src));
      var icon = checkOf(i);
      if (icon && icon.style.visibility !== 'hidden') { now = i; }
      return cap;
    });
    // The option in use: no estimate, the size of the picture on screen.
    if (now >= 0 && shown) {
      heights = heights.map(function (h, i) {
        return i === now ? shown : i < now ? Math.max(h, shown) : Math.min(h, shown);
      });
    }
    hits.forEach(function (h, i) {
      var top = heights.indexOf(heights[i]); // highest bitrate first
      if (top === i) {
        h.node.textContent = resLabel(heights[i]);
        return;
      }
      // A lower bitrate chosen earlier: its tick and focus go to the row left.
      if (i === now && checkOf(top)) { checkOf(top).style.visibility = ''; }
      if (rows[i] === document.activeElement) { rows[top].focus(); }
      rows[i].hidden = true;
    });
    placeSheet(sheet);
  }

  /* Settings sheet: "Quality" says the resolution too, not a bitrate. */
  function labelQualityRow(sheet) {
    var aside = sheet.querySelector('[data-id="quality"] .actionSheetItemAsideText');
    var v = state.video;
    var shown = v ? heightClass(v.videoWidth, v.videoHeight) : 0;
    if (aside && shown) {
      aside.textContent = aside.textContent.replace(/\d+(\.\d+)?\s*[Mk]bps/, resLabel(shown));
    }
  }

  function resetPlayer() {
    stopSheetWatch();
    stopNextWatch();
    hideNextScreen();
    clearTimer();
    hidePause();
    resetBuffering(true);
    unbindVideo();
    itemLoadGen++;
    itemPendingId = null;
    itemLastId = null;
    resetItemRetry();
    state.pause = null;
    state.video = null;
    state.itemId = null;
    state.item = null;
    state.nextFor = null;
    state.next = null;
    state.end = null;
    state.countMax = 0;
  }

  A.playing = function () { return inPlayer() ? state.item : null; };

  A.module('player', {
    route: function () {
      root.classList.toggle('amb-in-player', enabled() && inPlayer());
      watchOsd();
      if (!inPlayer()) {
        resetPlayer();
        dropStaleLimit();
      }
    },
    run: function () {
      var c = cfg();
      var active = enabled();
      var player = active && inPlayer();
      root.classList.toggle('amb-player-skin', active && on(c.PlayerSkin));
      root.classList.toggle('amb-pause-screen', active && on(c.PauseScreen));
      root.classList.toggle('amb-in-player', player);
      if (!active) {
        resetPlayer();
        watchOsd();
        return;
      }
      if (inPlayer()) {
        if (on(c.PlayerSkin)) { labelQualityMenu(); }
      }
      watchOsd();
      if (!inPlayer()) {
        if (state.itemId || state.item || state.video || state.timer || sheetWatch || nextWatch || nextScreen || boundVideo || buf.started || buf.triggered || buf.waiting) {
          resetPlayer();
        }
        return;
      }
      var v = document.querySelector('.videoPlayerContainer video, video.htmlvideoplayer');
      if (v) {
        state.video = v;
        bindVideo(v);
        loadItem(idFromVideo(v));
      }
      if (on(c.PlayerSkin)) {
        if (state.item) { fillOsdInfo(); }
        decorateUpNext(false);
        startNextWatch();
        syncNextScreen();
      } else {
        stopNextWatch();
        hideNextScreen();
      }
    }
  });
})();
