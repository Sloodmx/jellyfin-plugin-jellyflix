/* Jellyflix module: player (OSD skin, skip button, Up Next card, pause screen) */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: { close: 'Close', plWatching: 'You\u2019re watching', plUpNext: 'Next Episode', plPlayNow: 'Play', plEp: 'S{0}:E{1}', plE: 'E{0}', plSeasonEp: 'Season {0}: Ep. {1}', plPaused: 'Paused' },
    fr: { close: 'Fermer', plWatching: 'Vous regardez', plUpNext: '\u00c9pisode suivant', plPlayNow: 'Lecture', plEp: 'S{0}:E{1}', plE: '\u00c9{0}', plSeasonEp: 'Saison {0} : \u00e9p. {1}', plPaused: 'En pause' },
    de: { close: 'Schlie\u00dfen', plWatching: 'Sie sehen gerade', plUpNext: 'N\u00e4chste Folge', plPlayNow: 'Abspielen', plEp: 'S{0}:F{1}', plE: 'F{0}', plSeasonEp: 'Staffel {0}: F. {1}', plPaused: 'Pausiert' },
    es: { close: 'Cerrar', plWatching: 'Est\u00e1s viendo', plUpNext: 'Siguiente episodio', plPlayNow: 'Reproducir', plEp: 'T{0}:E{1}', plE: 'E{0}', plSeasonEp: 'Temporada {0}: ep. {1}', plPaused: 'En pausa' }
  });

  var root = document.documentElement;
  var state = {
    video: null,
    itemId: null,
    item: null,
    nextFor: null,
    next: null,
    timer: null,
    pause: null,
    countMax: 0
  };

  function on(v) {
    return v !== false;
  }

  function cfg() {
    return A.cfg || {};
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

  /* ---------------- current item ---------------- */

  function loadItem(id) {
    if (!id || id === state.itemId) { return; }
    state.itemId = id;
    state.item = null;
    try {
      A.getItem(id).then(function (item) {
        if (state.itemId !== id) { return; }
        state.item = item;
        fillOsdInfo();
        loadNext(item);
      }, function () {});
    } catch (e) { /* ignore */ }
  }

  function loadNext(item) {
    var api = A.api();
    if (!api || !item || item.Type !== 'Episode' || !item.SeriesId || state.nextFor === item.Id) { return; }
    state.nextFor = item.Id;
    state.next = null;
    try {
      api.getEpisodes(item.SeriesId, {
        userId: api.getCurrentUserId(),
        StartItemId: item.Id,
        Limit: 2,
        Fields: 'Overview'
      }).then(function (r) {
        var list = (r && r.Items) || [];
        if (state.nextFor === item.Id && list.length > 1) {
          state.next = list[1];
          decorateUpNext(true);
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
      box = A.el('div', 'amb-osd-info');
      box.appendChild(A.el('span', 'amb-osd-title'));
      box.appendChild(A.el('span', 'amb-osd-sub'));
    }
    /* Sit in the control row as the flexible middle cell so the title can
       never run under the right-hand buttons; ellipsis when tight. */
    var spacer = page.querySelector('.videoOsdBottom .buttons .osdTimeText');
    if (spacer && spacer.nextSibling !== box) {
      spacer.parentNode.insertBefore(box, spacer.nextSibling);
    } else if (!spacer && !box.parentNode) {
      page.appendChild(box);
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
      start.appendChild(A.el('span', null, A.t('plPlayNow')));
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

  /* ---------------- Audio / subtitle sheets ----------------
     The native action sheets keep doing the switching; we only mark them so
     the CSS can draw the Netflix panel, and drop codec noise from labels
     ("English - Default - SUBRIP" becomes "English"). */
  var NOISE = /^(default|forced|external|sdh|subrip|srt|ass|ssa|pgssub|pgs|dvdsub|dvbsub|vtt|webvtt|mov_text|ttml|aac|ac3|eac3|e-ac-3|dts|dts-hd ma|truehd|flac|opus|mp3|vorbis|pcm_s16le|pcm_s24le|stereo|mono|[0-9]\.[0-9]|[0-9]+ ?ch|[0-9]+ ?kbps)$/i;
  var sheetWatch = null;

  function cleanLabel(txt) {
    var parts = String(txt || '').split(' - ');
    var keep = parts.filter(function (p) { return !NOISE.test(p.trim()); });
    if (!keep.length) { return txt; }
    /* "English - English" from title + language: say it once */
    keep = keep.filter(function (p, i) { return keep.indexOf(p) === i; });
    return keep.join(' \u00b7 ');
  }

  /* Several versions: only the one whose id is in the stream address. */
  function playingLabels(type) {
    var list = (state.item && state.item.MediaSources) || [];
    var src = list[0];
    if (list.length > 1) {
      var url = (state.video && (state.video.currentSrc || state.video.src)) || '';
      src = list.filter(function (s) { return url.indexOf(s.Id) !== -1; })[0];
    }
    return src ? A.trackLabels(src, type) : {};
  }

  function decorateSheet(kind) {
    var sheet = document.querySelector('.actionSheet.opened');
    if (!sheet || sheet.getAttribute('data-amb-sheet')) { return !!sheet; }
    sheet.setAttribute('data-amb-sheet', kind);
    sheet.classList.add('amb-sheet', 'amb-sheet-' + kind);
    // Visible close button: same as a click outside the panel, which the
    // web client's dialog helper treats as "close".
    var container = sheet.parentNode;
    if (container && container.classList.contains('dialogContainer') && !sheet.querySelector('.jf-sheet-close')) {
      var x = A.el('button', 'jf-sheet-close');
      x.type = 'button';
      x.setAttribute('aria-label', A.t('close'));
      x.appendChild(A.icon('close'));
      x.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        container.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        container.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      sheet.appendChild(x);
    }
    if (kind === 'audio' || kind === 'subs') {
      var names = playingLabels(kind === 'audio' ? 'Audio' : 'Subtitle');
      sheet.querySelectorAll('.actionSheetItemText').forEach(function (t) {
        if (!t.getAttribute('title')) { t.setAttribute('title', t.textContent); }
        var row = t.closest('[data-id]');
        t.textContent = (row && names[row.getAttribute('data-id')]) || cleanLabel(t.textContent);
      });
    }
    return true;
  }

  function watchSheet(kind) {
    if (sheetWatch) { clearInterval(sheetWatch); }
    var n = 0;
    sheetWatch = setInterval(function () {
      if (decorateSheet(kind) || ++n > 40) {
        clearInterval(sheetWatch);
        sheetWatch = null;
      }
    }, 50);
  }

  document.addEventListener('click', function (e) {
    if (!inPlayer() || !e.target || !e.target.closest) { return; }
    var b = e.target.closest('.videoOsdBottom button');
    if (!b) { return; }
    if (b.classList.contains('btnSubtitles')) { watchSheet('subs'); }
    else if (b.classList.contains('btnAudio')) { watchSheet('audio'); }
    else if (b.classList.contains('btnVideoOsdSettings')) { watchSheet('settings'); }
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
    if (state.pause) {
      state.pause.classList.remove('is-on');
    }
  }

  function armPause() {
    clearTimer();
    var v = state.video;
    if (!v || !v.paused || !on(cfg().PauseScreen)) { return; }
    var d = parseInt(cfg().PauseScreenDelay, 10);
    if (isNaN(d) || d < 0) { d = 10; }
    state.timer = setTimeout(function () {
      state.timer = null;
      var vv = state.video;
      if (!vv || !vv.paused || vv.seeking || vv.ended || !inPlayer() || menuOpen() || !on(cfg().PauseScreen)) { return; }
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

  function showPause() {
    var v = state.video;
    if (!v || !state.item) { return; }
    var host = v.parentNode;
    if (!host) { return; }
    var ov = host.querySelector(':scope > .amb-pause');
    if (!ov) { ov = buildPause(host); }
    state.pause = ov;
    fillPause(ov);
    ov.classList.add('is-on');
  }

  function onInteract() {
    if (!state.pause || !state.pause.classList.contains('is-on')) {
      if (state.timer && state.video && state.video.paused) { armPause(); }
      return;
    }
    hidePause();
    armPause();
  }

  function bindVideo(v) {
    if (v.getAttribute('data-amb-player')) { return; }
    v.setAttribute('data-amb-player', '1');
    v.addEventListener('pause', armPause);
    v.addEventListener('play', hidePause);
    v.addEventListener('playing', hidePause);
    v.addEventListener('seeking', function () {
      hidePause();
      if (v.paused) { armPause(); }
    });
    v.addEventListener('emptied', hidePause);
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
    root.classList.toggle('amb-osd-up', !!(b && b.isConnected && inPlayer() && !b.classList.contains('videoOsdBottom-hidden') && !b.classList.contains('hide')));
  }

  function watchOsd() {
    var b = inPlayer() ? document.querySelector('#videoOsdPage .videoOsdBottom') : null;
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

  /* Quality menu: Jellyfin lists bare bitrates ("8 Mbps"). Prefix each with
     the resolution it targets (Jellyfin's own bitrate ladder), capped at the
     source height, e.g. "1080p - 8 Mbps". */
  var LADDER = [[20000000, 2160], [10000000, 1440], [6000000, 1080], [1500000, 720], [720000, 480], [0, 360]];

  /* Source class from the width, so letterboxed films (1920x800) still
     count as 1080p. Returns a height on the ladder, 0 when unknown. */
  function sourceHeight() {
    var it = state.item;
    if (!it) { return 0; }
    var w = it.Width || 0;
    var h = it.Height || 0;
    (it.MediaStreams || (it.MediaSources && it.MediaSources[0] && it.MediaSources[0].MediaStreams) || []).forEach(function (m) {
      if (m.Type === 'Video' && m.Width) { w = Math.max(w, m.Width); h = Math.max(h, m.Height || 0); }
    });
    if (!w && !h) { return 0; }
    if (w >= 3200 || h >= 2000) { return 2160; }
    if (w >= 2200 || h >= 1300) { return 1440; }
    if (w >= 1700 || h >= 1000) { return 1080; }
    if (w >= 1100 || h >= 700) { return 720; }
    if (w >= 700 || h >= 470) { return 480; }
    return 360;
  }

  function resLabel(h) {
    return h >= 2160 ? '4K' : h + 'p';
  }

  function labelQualityMenu() {
    var sheet = document.querySelector('.actionSheet.opened:not([data-amb-q])');
    if (!sheet) { return; }
    var texts = Array.prototype.slice.call(sheet.querySelectorAll('.actionSheetItemText'));
    var rx = /^\s*(\d+(?:\.\d+)?)\s*(Mbps|kbps)\s*$/;
    var hits = texts.filter(function (t) { return rx.test(t.textContent); });
    if (hits.length < 2) { return; }
    sheet.setAttribute('data-amb-q', '1');
    var src = sourceHeight();
    hits.forEach(function (t) {
      var m = rx.exec(t.textContent);
      var bps = parseFloat(m[1]) * (m[2] === 'Mbps' ? 1000000 : 1000);
      var h = 360;
      for (var i = 0; i < LADDER.length; i++) {
        if (bps >= LADDER[i][0]) { h = LADDER[i][1]; break; }
      }
      if (src) { h = Math.min(h, src); }
      t.textContent = resLabel(h) + ' \u00b7 ' + m[1] + ' ' + m[2];
    });
  }

  A.playing = function () { return inPlayer() ? state.item : null; };

  A.module('player', {
    route: function () {
      root.classList.toggle('amb-in-player', inPlayer());
      watchOsd();
      if (!inPlayer()) {
        hidePause();
        state.video = null;
      }
    },
    run: function () {
      if (inPlayer()) { labelQualityMenu(); }
      var c = cfg();
      root.classList.toggle('amb-player-skin', on(c.PlayerSkin));
      root.classList.toggle('amb-pause-screen', on(c.PauseScreen));
      root.classList.toggle('amb-in-player', inPlayer());
      watchOsd();
      if (!inPlayer()) { return; }
      var v = document.querySelector('.videoPlayerContainer video, video.htmlvideoplayer');
      if (v) {
        state.video = v;
        bindVideo(v);
        loadItem(idFromVideo(v));
      }
      if (on(c.PlayerSkin)) {
        if (state.item) { fillOsdInfo(); }
        decorateUpNext(false);
      }
    }
  });
})();
