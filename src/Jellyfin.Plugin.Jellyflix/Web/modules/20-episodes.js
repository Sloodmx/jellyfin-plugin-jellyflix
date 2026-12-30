/* Jellyflix module: episodes
   Netflix/Plex style episode rows on season pages, nicer season cards on
   series pages, optional spoiler blur of unwatched episodes. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: { epTitle: 'Episodes', epLabel: 'Episode {0}', epSpecial: 'Special', epCount: '{0} episodes', epCount1: '1 episode', epLeft: '{0} left', epSeen: 'Watched', epSeasonSeen: 'Mark season as watched', epSeasonDone: 'Season watched', epOf: '{0} watched',
      epRetry: 'Retry', epEmpty: 'No episodes.', epLoadFail: 'The episodes could not be loaded.', epSeasonError: 'The watched state could not be updated.', epWatchError: 'The episode could not be updated.',
      epSeasonConfirmOn: 'Mark all episodes of this season as watched?', epSeasonConfirmOff: 'Mark all episodes of this season as unwatched?',
      epAirs: 'Airs - {0}', epUpcoming: 'UPCOMING', epInDay: 'in 1 day', epInDays: 'in {0} days', epAirsToday: 'airs today', epAired: 'aired', epTba: 'TBA',
      epAiredOn: 'Aired - {0}', epMissing: 'MISSING', epMissingCount: '{0} missing episodes', epRequest: 'Request', epRequestSeason: 'Request season {0}', epRequesting: 'Requesting\u2026', epRequested: 'Requested', epRequestOk: 'Request sent', epRequestFail: 'Request failed. Please try again.', epFold: 'Fold', epExpand: 'Expand' },
    fr: { epTitle: '\u00c9pisodes', epLabel: '\u00c9pisode {0}', epSpecial: 'Sp\u00e9cial', epCount: '{0} \u00e9pisodes', epCount1: '1 \u00e9pisode', epLeft: '{0} \u00e0 voir', epSeen: 'Vu', epSeasonSeen: 'Marquer la saison comme vue', epSeasonDone: 'Saison vue', epOf: '{0} vus',
      epRetry: 'R\u00e9essayer', epEmpty: 'Aucun \u00e9pisode.', epLoadFail: 'Impossible de charger les \u00e9pisodes.', epSeasonError: 'Impossible de mettre \u00e0 jour l\u2019\u00e9tat de visionnage.', epWatchError: 'Impossible de mettre \u00e0 jour l\u2019\u00e9pisode.',
      epSeasonConfirmOn: 'Marquer tous les \u00e9pisodes de cette saison comme vus ?', epSeasonConfirmOff: 'Marquer tous les \u00e9pisodes de cette saison comme non vus ?',
      epAirs: 'Diffusion le {0}', epUpcoming: '\u00c0 VENIR', epInDay: 'dans 1 jour', epInDays: 'dans {0} jours', epAirsToday: 'diffusion aujourd\u2019hui', epAired: 'diffus\u00e9', epTba: '\u00c0 annoncer',
      epAiredOn: 'Diffus\u00e9 le {0}', epMissing: 'MANQUANT', epMissingCount: '{0} \u00e9pisodes manquants', epRequest: 'Demander', epRequestSeason: 'Demander la saison {0}', epRequesting: 'Demande en cours\u2026', epRequested: 'Demand\u00e9', epRequestOk: 'Demande envoy\u00e9e', epRequestFail: '\u00c9chec de la demande. R\u00e9essayez.', epFold: 'Replier', epExpand: 'D\u00e9velopper' },
    de: { epTitle: 'Folgen', epLabel: 'Folge {0}', epSpecial: 'Special', epCount: '{0} Folgen', epCount1: '1 Folge', epLeft: 'noch {0}', epSeen: 'Gesehen', epSeasonSeen: 'Staffel als gesehen markieren', epSeasonDone: 'Staffel gesehen', epOf: '{0} gesehen',
      epRetry: 'Erneut versuchen', epEmpty: 'Keine Folgen.', epLoadFail: 'Die Folgen konnten nicht geladen werden.', epSeasonError: 'Der Wiedergabestatus konnte nicht aktualisiert werden.', epWatchError: 'Die Folge konnte nicht aktualisiert werden.',
      epSeasonConfirmOn: 'Alle Folgen dieser Staffel als gesehen markieren?', epSeasonConfirmOff: 'Alle Folgen dieser Staffel als ungesehen markieren?',
      epAirs: 'Ausstrahlung am {0}', epUpcoming: 'DEMN\u00c4CHST', epInDay: 'in 1 Tag', epInDays: 'in {0} Tagen', epAirsToday: 'Ausstrahlung heute', epAired: 'ausgestrahlt', epTba: 'Noch offen',
      epAiredOn: 'Ausgestrahlt am {0}', epMissing: 'FEHLEND', epMissingCount: '{0} fehlende Folgen', epRequest: 'Anfragen', epRequestSeason: 'Staffel {0} anfragen', epRequesting: 'Wird angefragt\u2026', epRequested: 'Angefragt', epRequestOk: 'Anfrage gesendet', epRequestFail: 'Anfrage fehlgeschlagen. Bitte erneut versuchen.', epFold: 'Einklappen', epExpand: 'Ausklappen' },
    es: { epTitle: 'Episodios', epLabel: 'Episodio {0}', epSpecial: 'Especial', epCount: '{0} episodios', epCount1: '1 episodio', epLeft: 'quedan {0}', epSeen: 'Visto', epSeasonSeen: 'Marcar temporada como vista', epSeasonDone: 'Temporada vista', epOf: '{0} vistos',
      epRetry: 'Reintentar', epEmpty: 'No hay episodios.', epLoadFail: 'No se pudieron cargar los episodios.', epSeasonError: 'No se pudo actualizar el estado de visualizaci\u00f3n.', epWatchError: 'No se pudo actualizar el episodio.',
      epSeasonConfirmOn: '\u00bfMarcar todos los episodios de esta temporada como vistos?', epSeasonConfirmOff: '\u00bfMarcar todos los episodios de esta temporada como no vistos?',
      epAirs: 'Se emite el {0}', epUpcoming: 'PR\u00d3XIMAMENTE', epInDay: 'en 1 d\u00eda', epInDays: 'en {0} d\u00edas', epAirsToday: 'se emite hoy', epAired: 'emitido', epTba: 'Por anunciar',
      epAiredOn: 'Emitido el {0}', epMissing: 'FALTA', epMissingCount: '{0} episodios faltantes', epRequest: 'Solicitar', epRequestSeason: 'Solicitar la temporada {0}', epRequesting: 'Solicitando\u2026', epRequested: 'Solicitado', epRequestOk: 'Solicitud enviada', epRequestFail: 'No se pudo enviar la solicitud. Int\u00e9ntalo de nuevo.', epFold: 'Plegar', epExpand: 'Desplegar' }
  });

  var root = document.documentElement;
  var TTL = 15000;
  var PREFETCH_TTL = 60000;
  var CACHE_MAX = 20;
  var RETRY_BASE = 2000;
  var RETRY_CAP = 30000;
  var UPCOMING_GRACE = 400;

  function now() { return Date.now(); }
  function api() { return A.api ? A.api() : null; }
  function schedule() {
    if (typeof A.schedule === 'function') {
      try { A.schedule(); } catch (e) { /* silent */ }
    }
  }
  function userKey() {
    if (typeof A.userKey === 'function') {
      try {
        var k = A.userKey();
        if (k) { return String(k); }
      } catch (e) { /* fall through */ }
    }
    var c = api();
    if (!c) { return 'anon'; }
    var uid = '', sid = '';
    try { uid = c.getCurrentUserId ? (c.getCurrentUserId() || '') : ''; } catch (e) { uid = ''; }
    try { sid = typeof c.serverId === 'function' ? (c.serverId() || '') : (c.serverId || ''); } catch (e) { sid = ''; }
    return (sid || '') + '|' + (uid || '');
  }
  function retryDelay(fails) {
    var n = Math.max(1, fails | 0);
    return Math.min(RETRY_CAP, RETRY_BASE * Math.pow(2, Math.min(n - 1, 5)));
  }

  /* ---------- bounded LRU caches ---------- */
  function lruGet(map, key) {
    var v = map.get(key);
    if (v === undefined) { return null; }
    map.delete(key);
    map.set(key, v);
    return v;
  }
  function lruSet(map, key, val, max) {
    if (map.has(key)) { map.delete(key); }
    map.set(key, val);
    while (map.size > max) {
      var first = map.keys().next();
      if (first.done) { break; }
      map.delete(first.value);
    }
    return val;
  }

  var childrenCache = new Map(); /* key -> { at, map, gen, pending } */

  function page() {
    return document.querySelector('.itemDetailPage:not(.hide)');
  }
  function pageOf(box) {
    return box && box.closest ? box.closest('.itemDetailPage') : null;
  }

  function childrenKey(parentId, types) {
    return userKey() + '|' + types + '|' + parentId;
  }

  function fetchChildren(parentId, types) {
    var key = childrenKey(parentId, types);
    var c = lruGet(childrenCache, key);
    if (c && (c.pending || now() - c.at < TTL)) { return c; }
    var cApi = api();
    if (!cApi || !cApi.getCurrentUserId()) { return null; }
    c = { at: now(), map: c ? c.map : null, gen: c ? c.gen : 0, pending: true };
    lruSet(childrenCache, key, c, CACHE_MAX);
    try {
      cApi.getItems(cApi.getCurrentUserId(), {
        ParentId: parentId,
        IncludeItemTypes: types,
        Fields: 'UserData,PremiereDate,ChildCount,RecursiveItemCount,RunTimeTicks',
        EnableImages: false
      }).then(function (res) {
        if (childrenCache.get(key) !== c) { return; }
        var map = {};
        ((res && res.Items) || []).forEach(function (it) { map[it.Id] = it; });
        c.map = map;
        c.pending = false;
        c.at = now();
        c.gen = (c.gen || 0) + 1;
        try { decorateAll(); } catch (e) { /* silent */ }
        schedule();
      }, function () {
        if (childrenCache.get(key) === c) {
          c.pending = false;
          c.at = now();
        }
      });
    } catch (e) { c.pending = false; }
    return c;
  }

  /* An air date is a calendar day that Jellyfin sends as midnight UTC: read
     as an instant it falls on the day before anywhere west of UTC. A value
     with a real time stays an instant, shown in local time. */
  function airDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?(?:Z|\+00:00)?)?$/.exec(String(iso || ''));
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso || NaN);
    return isNaN(d) ? null : d;
  }
  A.airDate = airDate;

  function fmtDate(iso) {
    try {
      var d = airDate(iso);
      if (!d) { return ''; }
      return d.toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) { return ''; }
  }

  /* ---------- upcoming (unaired) episodes ---------- */
  function sameId(a, b) {
    return a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();
  }

  function isVirtualLocation(ep) {
    var loc = ep && ep.LocationType;
    return loc === 'Virtual' || loc === 'virtual' || loc === 2 || loc === '2';
  }

  function dateBeforeToday(ep) {
    var d = upcomingDate(ep);
    if (!d) { return false; }
    var t = new Date();
    var a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var b = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
    return a < b;
  }

  function classifyItem(ep) {
    if (!ep) { return ep; }
    if (ep.IsUpcoming === false) {
      ep._missing = true;
      ep._upcoming = false;
      return ep;
    }
    if (ep.IsUpcoming === true) {
      ep._upcoming = true;
      ep._missing = false;
      return ep;
    }
    if (ep._missing === true) {
      ep._upcoming = false;
      return ep;
    }
    if (ep._upcoming === true) {
      ep._missing = false;
      return ep;
    }
    if (isVirtualLocation(ep)) {
      if (dateBeforeToday(ep)) {
        ep._missing = true;
        ep._upcoming = false;
      } else {
        ep._upcoming = true;
        ep._missing = false;
      }
    }
    return ep;
  }

  function isMissingItem(ep) {
    if (!ep) { return false; }
    if (ep.IsUpcoming === false || ep._missing === true) { return true; }
    if (ep.IsUpcoming === true || ep._upcoming === true) { return false; }
    return isVirtualLocation(ep) && dateBeforeToday(ep);
  }

  function isUpcomingItem(ep) {
    if (!ep) { return false; }
    if (isMissingItem(ep)) { return false; }
    if (ep.IsUpcoming === true || ep._upcoming === true) { return true; }
    return isVirtualLocation(ep);
  }

  function upcomingList(res) {
    var arr = Array.isArray(res) ? res : ((res && res.Episodes) || []);
    return arr.filter(function (ep) {
      return ep && ep.Id;
    }).map(function (ep) {
      if (ep.IsUpcoming === false) {
        ep._missing = true;
        ep._upcoming = false;
      } else {
        ep._upcoming = true;
        ep._missing = false;
      }
      return ep;
    });
  }

  function upcomingDate(ep) {
    if (ep && ep.AirDate) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ep.AirDate));
      if (m) { return new Date(+m[1], +m[2] - 1, +m[3]); }
    }
    return ep && ep.PremiereDate ? airDate(ep.PremiereDate) : null;
  }

  function fmtUpcomingDate(ep) {
    var d = upcomingDate(ep);
    if (!d) { return ''; }
    try {
      return d.toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  function upcomingDays(ep) {
    var d = upcomingDate(ep);
    if (!d) { return null; }
    var today = new Date();
    var a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((a - b) / 86400000);
  }

  function upcomingRelative(ep) {
    var n = upcomingDays(ep);
    if (n == null) { return ''; }
    if (n < 0) { return A.t('epAired'); }
    if (n === 0) { return A.t('epAirsToday'); }
    if (n === 1) { return A.t('epInDay'); }
    return A.t('epInDays', n);
  }

  function missingRelative(ep) {
    var n = upcomingDays(ep);
    if (n == null) { return ''; }
    return A.t('epAired');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function episodeLabelCode(ep) {
    if (!ep) { return ''; }
    var s = ep.ParentIndexNumber;
    var e = ep.IndexNumber;
    if (e == null && ep.PremiereDate) {
      var ds = fmtDate(ep.PremiereDate);
      if (ds) { return ds; }
    }
    if (s != null && e != null) {
      var code = 'S' + pad2(s) + 'E' + pad2(e);
      var end = ep.IndexNumberEnd;
      if (end != null && Number(end) > Number(e)) {
        code += '-E' + pad2(end);
      }
      return code;
    }
    return '';
  }

  /* Virtual seasons (future seasons with no file yet) come from the upcoming
     endpoint because Jellyfin hides them by default; append them to the real
     season list so the picker can reach them. */
  function mergeSeasons(seasons, upcoming) {
    var out = (seasons || []).slice();
    var extra = [];
    (upcoming || []).forEach(function (ep) {
      if (!ep) { return; }
      /* TMDb-sourced episodes have no Jellyfin season id: attach them to the
         matching real season by number, or create a virtual season. */
      if (!ep.SeasonId && ep.ParentIndexNumber != null) {
        var real = out.filter(function (s) { return s.IndexNumber === ep.ParentIndexNumber; })[0]
          || extra.filter(function (s) { return s.IndexNumber === ep.ParentIndexNumber; })[0];
        if (real) {
          ep.SeasonId = real.Id;
          if (!ep.SeasonName) { ep.SeasonName = real.Name || ''; }
        } else {
          ep.SeasonId = 'upcoming-season-' + ep.ParentIndexNumber;
        }
      }
      if (!ep.SeasonId) { return; }
      var exists = out.some(function (s) { return sameId(s.Id, ep.SeasonId); })
        || extra.some(function (s) { return sameId(s.Id, ep.SeasonId); });
      if (exists) { return; }
      var n = ep.ParentIndexNumber;
      extra.push({
        Id: ep.SeasonId,
        Name: ep.SeasonName || ((A.t('season') || 'Season') + (n != null ? ' ' + n : '')),
        IndexNumber: n,
        ChildCount: 0,
        RecursiveItemCount: 0,
        UserData: {},
        VirtualUpcoming: true
      });
    });
    extra.sort(function (a, b) {
      var ai = a.IndexNumber == null ? 9999 : a.IndexNumber;
      var bi = b.IndexNumber == null ? 9999 : b.IndexNumber;
      return ai - bi;
    });
    return out.concat(extra);
  }

  function isPlayedDom(row) {
    var b = row.querySelector('[data-played]');
    if (b) { return b.getAttribute('data-played') === 'true'; }
    return !!row.querySelector('.playedIndicator');
  }

  /* ---------- season page: episode rows ---------- */
  function decorateRow(row, item, gen) {
    var key = (item ? item.Id + ':' + gen : 'dom');
    var played = isPlayedDom(row);
    var ud = (item && item.UserData) || {};
    var pct = ud.PlayedPercentage || 0;
    if (!played && ud.Played) { played = true; }
    var inProgress = !played && (pct > 0 || (ud.PlaybackPositionTicks || 0) > 0);

    row.classList.add('amb-ep');
    row.classList.toggle('amb-ep-played', played);
    row.classList.toggle('amb-ep-progress', inProgress);
    row.classList.toggle('amb-ep-unwatched', !played && !inProgress && !!item);

    if (row.getAttribute('data-amb-ep') === key) { return; }
    row.setAttribute('data-amb-ep', key);

    var img = row.querySelector('.listItemImage');
    var body = row.querySelector('.listItemBody');
    if (!body) { return; }

    /* Episode N label */
    var label = body.querySelector('.amb-ep-label');
    if (!label) {
      label = A.el('div', 'amb-ep-label');
      body.insertBefore(label, body.firstChild);
    }
    var title = body.querySelector('.listItemBodyText:not(.secondary) bdi') || body.querySelector('.listItemBodyText bdi');
    if (item) {
      if (item.IndexNumber != null) {
        var epRange = item.IndexNumberEnd != null && Number(item.IndexNumberEnd) > Number(item.IndexNumber)
          ? item.IndexNumber + '-' + item.IndexNumberEnd
          : item.IndexNumber;
        label.textContent = A.t('epLabel', epRange);
      } else {
        label.textContent = episodeLabelCode(item) || A.t('epSpecial');
      }
      if (title && item.Name) { title.textContent = item.Name; }
    } else if (title) {
      var m = /^(\d+)\.\s+(.*)$/.exec(title.textContent);
      if (m) { label.textContent = A.t('epLabel', m[1]); title.textContent = m[2]; }
    }
    if (title && title.parentNode) {
      title.parentNode.classList.add('amb-ep-title');
      /* Netflix: duration right-aligned on the title line */
      var dur = title.parentNode.querySelector('.amb-ep-dur');
      if (!dur) {
        dur = A.el('span', 'amb-ep-dur');
        title.parentNode.appendChild(dur);
      }
      dur.textContent = item && item.RunTimeTicks ? (A.duration(item.RunTimeTicks) || '') : '';
    }
    /* Netflix: large episode index left of the thumbnail */
    var num = row.querySelector('.amb-ep-num');
    if (!num && img && img.parentNode) {
      num = A.el('div', 'amb-ep-num');
      img.parentNode.insertBefore(num, img);
    }
    if (num) {
      if (item) {
        num.textContent = item.IndexNumber != null ? String(item.IndexNumber) : '';
      } else {
        var lm = /(\d+)/.exec(label.textContent || '');
        num.textContent = lm ? lm[1] : '';
      }
    }

    /* Air date in media info line */
    var info = body.querySelector('.listItemMediaInfo');
    if (!info && item && title && title.parentNode) {
      /* Mobile layout renders no media info line: build a small one. */
      info = A.el('div', 'secondary listItemMediaInfo listItemBodyText amb-ep-info');
      if (item.RunTimeTicks) { info.appendChild(A.el('div', 'mediaInfoItem', A.duration(item.RunTimeTicks))); }
      title.parentNode.parentNode.insertBefore(info, title.parentNode.nextSibling);
    }
    if (info && item && item.PremiereDate && !info.querySelector('.amb-ep-date')) {
      var ds = fmtDate(item.PremiereDate);
      if (ds) { info.appendChild(A.el('div', 'mediaInfoItem amb-ep-date', ds)); }
    }

    if (img) {
      img.classList.add('amb-ep-thumb');
      var bar = img.querySelector('.amb-ep-bar');
      if (inProgress && pct > 0) {
        if (!bar) {
          bar = A.el('div', 'amb-ep-bar');
          bar.appendChild(A.el('div', 'amb-ep-bar-fill'));
          img.appendChild(bar);
        }
        bar.firstChild.style.width = Math.max(2, Math.min(100, pct)) + '%';
      } else if (bar) {
        bar.parentNode.removeChild(bar);
      }
    }
  }

  function decorateSeason(p, seasonId) {
    var rows = p.querySelectorAll('#childrenContent .listItem[data-type="Episode"]');
    if (!rows.length) { return; }
    var c = fetchChildren(seasonId, 'Episode');
    var map = (c && c.map) || null;
    var gen = (c && c.gen) || 0;
    for (var i = 0; i < rows.length; i++) {
      var id = rows[i].getAttribute('data-id');
      decorateRow(rows[i], map ? map[id] : null, gen);
    }
  }

  /* ---------- series page: season cards ---------- */
  function decorateSeries(p, seriesId) {
    var cards = p.querySelectorAll('#childrenContent .card[data-type="Season"]');
    if (!cards.length) { return; }
    var c = fetchChildren(seriesId, 'Season');
    var map = (c && c.map) || null;
    var gen = (c && c.gen) || 0;
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      card.classList.add('amb-season-card');
      var it = map && map[card.getAttribute('data-id')];
      if (!it || card.getAttribute('data-amb-season') === String(gen)) { continue; }
      card.setAttribute('data-amb-season', String(gen));
      var footer = card.querySelector('.cardFooter') || card.querySelector('.cardBox');
      if (!footer) { continue; }
      var n = it.ChildCount || it.RecursiveItemCount || 0;
      var unplayed = (it.UserData && it.UserData.UnplayedItemCount) || 0;
      var txt = n === 1 ? A.t('epCount1') : A.t('epCount', n);
      if (unplayed && unplayed < n) { txt += ' \u00b7 ' + A.t('epLeft', unplayed); }
      var sub = footer.querySelector('.amb-season-count');
      if (!sub) {
        sub = A.el('div', 'cardText cardTextCentered cardText-secondary amb-season-count');
        footer.appendChild(sub);
      }
      sub.textContent = n ? txt : '';
    }
  }


  /* ---------- series page: Netflix "Episodes" block ----------
     Header with a season dropdown, then one row per episode (index, 16:9
     still, title, runtime, synopsis, progress). Replaces the native Seasons
     and Next Up sections, which stay in the DOM (hidden) so nothing native
     breaks. The default season is the one holding the Next Up episode, and
     that row is highlighted like Netflix's "current episode". */
  var EP_FIELDS = 'Overview,PrimaryImageAspectRatio,UserData,RunTimeTicks';

  function freshSeries() {
    return {
      id: null, node: null, show: null, seasons: null, cur: null, shown: null, nextId: null,
      upcoming: [], reqs: {}, controlsBuilt: false, failures: 0, seasonFails: {},
      listTimer: null, reloadTimer: null, msgTimer: null, seq: 0, stale: false
    };
  }
  var series = freshSeries();

  function clearSeriesTimers(st) {
    if (!st) { return; }
    if (st.listTimer) { clearTimeout(st.listTimer); st.listTimer = null; }
    if (st.reloadTimer) { clearTimeout(st.reloadTimer); st.reloadTimer = null; }
    if (st.msgTimer) { clearTimeout(st.msgTimer); st.msgTimer = null; }
  }

  function epThumb(ep, show) {
    if (ep.ImageTags && ep.ImageTags.Primary) {
      return A.imageUrl(ep.Id, 'Primary', ep.ImageTags.Primary, 400);
    }
    return show ? A.backdropOf(show, 400) : null;
  }

  function closeMenu(box) {
    var m = box.querySelector('.amb-eps-menu');
    if (m) { m.hidden = true; }
    var b = box.querySelector('.amb-eps-select');
    if (b) { b.setAttribute('aria-expanded', 'false'); }
  }

  /* Open the season list where there is room: the free space stops at the
     fixed top bar and at the phone tab bar. */
  function placeMenu(btn, menu) {
    var r = btn.getBoundingClientRect();
    var top = 0;
    var bottom = window.innerHeight || root.clientHeight;
    var limit = bottom * 0.6;
    document.querySelectorAll('.MuiAppBar-root, .skinHeader, .nf-tv-nav, .nf-tabbar').forEach(function (bar) {
      var b = bar.getBoundingClientRect();
      if (!b.height || window.getComputedStyle(bar).visibility === 'hidden') { return; }
      if (bar.classList.contains('nf-tabbar')) {
        bottom = Math.min(bottom, b.top);
      } else if (b.top <= 0) {
        top = Math.max(top, b.bottom);
      }
    });
    var above = r.top - top - 12;
    var below = bottom - r.bottom - 12;
    var up = below < Math.min(limit, menu.scrollHeight) && above > below;
    menu.classList.toggle('is-up', up);
    menu.style.maxHeight = Math.round(Math.max(96, Math.min(limit, up ? above : below))) + 'px';
  }

  window.addEventListener('resize', function () {
    var menu = document.querySelector('.amb-eps-menu:not([hidden])');
    if (menu && menu.previousElementSibling) { placeMenu(menu.previousElementSibling, menu); }
  });

  /* ---- watched counts: "3/8" on the picker, in its list and by the title ---- */
  function countOf(s) {
    var n = s.ChildCount || s.RecursiveItemCount || 0;
    var left = (s.UserData && s.UserData.UnplayedItemCount) || 0;
    return { n: n, seen: s.UserData && s.UserData.Played ? n : Math.max(0, n - left) };
  }

  function paintCounts(box) {
    var all = { n: 0, seen: 0 };
    (series.seasons || []).forEach(function (s) {
      var c = countOf(s);
      if (s.IndexNumber !== 0) { all.n += c.n; all.seen += c.seen; }
      var txt = c.n ? c.seen + '/' + c.n : '';
      var done = c.n > 0 && c.seen === c.n;
      var o = box.querySelector('.amb-eps-opt[data-id="' + s.Id + '"]');
      if (o) {
        o.classList.toggle('is-done', done);
        o.querySelector('.amb-eps-opt-n').textContent = txt;
        o.querySelector('.amb-eps-opt-fill').style.width = (c.n ? c.seen / c.n * 100 : 0) + '%';
      }
      if (s.Id === series.cur) {
        var n = box.querySelector('.amb-eps-select-n');
        if (n) { n.textContent = txt; }
      }
    });
    var total = box.querySelector('.amb-eps-total');
    if (total) { total.textContent = all.n ? A.t('epOf', all.seen + '/' + all.n) : ''; }
  }

  /* The rows on screen are the truth for the season they show. */
  function countRows(box) {
    var s = (series.seasons || []).filter(function (x) { return x.Id === series.cur; })[0];
    var rows = box.querySelectorAll('.amb-eps-row:not(.is-upcoming):not(.is-missing)');
    if (s && rows.length) {
      var seen = box.querySelectorAll('.amb-eps-row.is-played:not(.is-upcoming):not(.is-missing)').length;
      s.ChildCount = rows.length;
      s.UserData = s.UserData || {};
      s.UserData.UnplayedItemCount = rows.length - seen;
      s.UserData.Played = seen === rows.length;
    }
    paintCounts(box);
  }

  /* Watched state changed elsewhere (hero button, player): new counts, and
     new rows only when the season on screen no longer matches. */
  function reloadSeasons(box, show) {
    var st = series;
    var c = api();
    if (!c || !st || st.node !== box || !c.getCurrentUserId()) { return; }
    Promise.resolve(c.getSeasons(show.Id, { userId: c.getCurrentUserId(), fields: 'ChildCount,RecursiveItemCount' })).then(function (r) {
      if (series !== st || !box.isConnected || !r || !r.Items || !r.Items.length) { return; }
      st.seasons = mergeSeasons(r.Items, st.upcoming);
      var cur = st.seasons.filter(function (s) { return s.Id === st.cur; })[0];
      var rows = box.querySelectorAll('.amb-eps-row:not(.is-upcoming):not(.is-missing)').length;
      if (cur && rows - box.querySelectorAll('.amb-eps-row.is-played:not(.is-upcoming):not(.is-missing)').length !== ((cur.UserData || {}).UnplayedItemCount || 0)) {
        st.reqs = {};
        showSeason(box, show, st.cur, { page: pageOf(box) });
        afterChange(show);
      } else {
        paintCounts(box);
      }
    }).catch(function () { /* keep the old counts */ });
  }

  document.addEventListener('jellyflix:stale', function (e) {
    var reason = e.detail && e.detail.reason;
    if (reason === 'watched' || reason === 'playback' || reason === 'list') {
      childrenCache.clear();
    }
    if (reason === 'watched' || reason === 'playback') {
      invalidatePrefetch(null);
    }
    if (reason !== 'watched' || !series.node || !series.seasons || !series.show) { return; }
    var box = series.node;
    var show = series.show;
    var st = series;
    if (!box.isConnected) { return; }
    reloadSeasons(box, show);
    /* A long series takes the server a few seconds. */
    if (st.reloadTimer) { clearTimeout(st.reloadTimer); }
    st.reloadTimer = setTimeout(function () {
      st.reloadTimer = null;
      if (series === st && box.isConnected) { reloadSeasons(box, show); }
    }, 3000);
  });

  function buildSelect(box, show) {
    var wrap = A.el('div', 'amb-eps-pick');
    var btn = A.el('button', 'amb-eps-select focusable');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.appendChild(A.el('span', 'amb-eps-select-txt'));
    btn.appendChild(A.el('span', 'amb-eps-select-n'));
    btn.appendChild(A.icon('arrow_drop_down'));
    var menu = A.el('div', 'amb-eps-menu');
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    function addOption(s) {
      var o = A.el('button', 'amb-eps-opt focusable');
      o.type = 'button';
      o.setAttribute('role', 'option');
      o.setAttribute('data-id', s.Id);
      o.appendChild(A.el('span', 'amb-eps-opt-name', s.Name));
      o.appendChild(A.icon('check'));
      o.appendChild(A.el('span', 'amb-eps-opt-n'));
      var track = A.el('span', 'amb-eps-opt-bar');
      track.appendChild(A.el('span', 'amb-eps-opt-fill'));
      o.appendChild(track);
      o.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          o.click();
        }
      });
      o.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(box);
        showSeason(box, show, s.Id, { page: pageOf(box) });
        btn.focus();
      });
      menu.appendChild(o);
    }
    /* Called again when seasons that only have upcoming episodes arrive. */
    wrap._fill = function () {
      series.seasons.slice(menu.children.length).forEach(addOption);
      wrap.classList.toggle('is-single', series.seasons.length < 2);
    };
    wrap._fill();
    function isCloseKey(e) {
      return e.key === 'Escape' || e.key === 'Esc' || e.key === 'Backspace'
        || e.keyCode === 27 || e.keyCode === 8 || e.keyCode === 461 || e.keyCode === 10009;
    }
    btn.addEventListener('keydown', function (e) {
      if (!menu.hidden && isCloseKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(box);
        btn.focus();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        btn.click();
      }
    });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (series.seasons.length < 2) { return; }
      /* TV remotes can deliver Enter as two clicks (inputManager + native
         button activation): ignore the echo so the menu does not reclose. */
      var t = Date.now();
      if (t - (btn._amb || 0) < 300) { return; }
      btn._amb = t;
      var open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) {
        placeMenu(btn, menu);
        var sel = menu.querySelector('.is-on') || menu.firstChild;
        if (sel) { sel.focus(); }
      }
    });
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var opts = Array.prototype.slice.call(menu.querySelectorAll('.amb-eps-opt'));
        var i = opts.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
        if (i >= 0 && i < opts.length) { opts[i].focus(); }
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (isCloseKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(box);
        btn.focus();
      }
    });
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    return wrap;
  }

  /* Watched toggle: same check icon in both states (ON = white disc). */
  function setPlayedUi(row, th, btn, played) {
    row.classList.toggle('is-played', played);
    btn.classList.toggle('is-on', played);
    btn.setAttribute('aria-pressed', played ? 'true' : 'false');
    var bar = th.querySelector('.amb-eps-bar');
    if (played) {
      if (!bar) {
        bar = A.el('div', 'amb-eps-bar');
        bar.appendChild(A.el('div', 'amb-eps-bar-fill'));
        th.appendChild(bar);
      }
      bar.firstChild.style.width = '100%';
    } else if (bar) { bar.remove(); }
  }

  function watchBtn(ep, row, th, show) {
    var b = A.el('button', 'amb-eps-seen focusable');
    b.type = 'button';
    b.title = A.t('epSeen');
    b.setAttribute('aria-label', A.t('epSeen'));
    b.appendChild(A.icon('check'));
    var ud = ep.UserData || (ep.UserData = {});
    b.classList.toggle('is-on', !!ud.Played);
    b.setAttribute('aria-pressed', ud.Played ? 'true' : 'false');
    function stop(e) { e.stopPropagation(); }
    b.addEventListener('keydown', stop);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var c = api();
      if (!c || b._busy) { return; }
      var uid = c.getCurrentUserId();
      if (!uid) { return; }
      var want = !ud.Played;
      b._busy = true;
      b.disabled = true;
      var p;
      try {
        p = want ? c.markPlayed(uid, ep.Id, new Date()) : c.markUnplayed(uid, ep.Id);
      } catch (err) {
        b._busy = false;
        b.disabled = false;
        var bx = row.closest('.amb-eps');
        if (bx) { flashSeriesMsg(bx, A.t('epWatchError'), series); }
        return;
      }
      Promise.resolve(p).then(function () {
        ud.Played = want;
        ud.PlayedPercentage = 0;
        if (!want) { ud.PlaybackPositionTicks = 0; }
        setPlayedUi(row, th, b, want);
        if (typeof A.forgetItem === 'function') {
          A.forgetItem(ep.Id);
          A.forgetItem(show.Id);
        }
        document.dispatchEvent(new CustomEvent('jellyflix:played', { detail: { id: ep.Id, played: want, seriesId: show.Id } }));
        afterChange(show);
      }, function () {
        var bx = row.closest('.amb-eps');
        if (bx) { flashSeriesMsg(bx, A.t('epWatchError'), series); }
      }).then(function () { b._busy = false; b.disabled = false; });
    });
    return b;
  }

  /* After a watched change: move the Next Up highlight, relabel the hero
     Play button and refresh the season toggle, without re-rendering rows. */
  function afterChange(show) {
    var st = series;
    var box = st.node;
    if (box) { syncSeasonBtn(box); }
    Promise.resolve(nextUp(show)).then(function (nu) {
      if (series !== st) { return; }
      st.nextId = nu ? nu.Id : null;
      if (box && box.isConnected) {
        box.querySelectorAll('.amb-eps-row').forEach(function (r) {
          r.classList.toggle('is-next', r.getAttribute('data-id') === st.nextId);
        });
      }
      var p = page();
      if (p && A.smartPlayLabel) { A.smartPlayLabel(p, show); }
    }, function () { /* keep the current highlight */ });
  }

  /* Season toggle: marks every episode of the shown season. ON when all are watched. */
  function syncSeasonBtn(box) {
    var b = box.querySelector('.amb-eps-season-seen');
    if (!b) { return; }
    var rows = box.querySelectorAll('.amb-eps-row:not(.is-upcoming):not(.is-missing)');
    var all = rows.length > 0 && box.querySelectorAll('.amb-eps-row.is-played:not(.is-upcoming):not(.is-missing)').length === rows.length;
    b.classList.toggle('is-on', all);
    b.setAttribute('aria-pressed', all ? 'true' : 'false');
    b.hidden = !rows.length;
    var lbl = A.t(all ? 'epSeasonDone' : 'epSeasonSeen');
    b.title = lbl;
    b.setAttribute('aria-label', lbl);
    var span = b.querySelector('.amb-eps-season-lbl');
    if (span) { span.textContent = lbl; }
    countRows(box);
  }

  function setSeriesMsg(box, text) {
    var head = box.querySelector('.amb-eps-head');
    if (!head) { return; }
    var m = head.querySelector('.amb-eps-msg');
    if (!text) {
      if (m) { m.remove(); }
      return;
    }
    if (!m) {
      m = A.el('span', 'amb-eps-msg');
      m.setAttribute('role', 'alert');
      m.setAttribute('aria-live', 'polite');
      head.appendChild(m);
    }
    m.textContent = text;
  }

  function flashSeriesMsg(box, text, st) {
    setSeriesMsg(box, text);
    if (!st) { return; }
    if (st.msgTimer) { clearTimeout(st.msgTimer); }
    st.msgTimer = setTimeout(function () {
      st.msgTimer = null;
      if (series === st && box.isConnected) { setSeriesMsg(box, ''); }
    }, 6000);
  }

  /* Episode by episode, as the server does for a season: marking the season
     itself leaves its cache of single episodes as it was, and their pages then
     show the old state until it restarts. */
  function markEpisodes(c, uid, show, sid, want) {
    var when = new Date();
    return Promise.resolve(series.reqs[sid] || c.getEpisodes(show.Id, { seasonId: sid, userId: uid, fields: EP_FIELDS })).then(function (r) {
      /* A special shown inside a season belongs to the specials. */
      var ids = ((r && r.Items) || []).filter(function (ep) {
        return !isVirtualLocation(ep) && (!ep.SeasonId || sameId(ep.SeasonId, sid));
      }).map(function (ep) { return ep.Id; });
      function next() {
        var id = ids.shift();
        if (!id) { return null; }
        return Promise.resolve(want ? c.markPlayed(uid, id, when) : c.markUnplayed(uid, id)).then(function () {
          if (typeof A.forgetItem === 'function') { A.forgetItem(id); }
          return next();
        });
      }
      /* A few at a time: a long season must not flood the server. */
      return Promise.all([next(), next(), next(), next()]);
    });
  }

  function seasonBtn(box, show) {
    var b = A.el('button', 'amb-eps-season-seen focusable');
    b.type = 'button';
    b.title = A.t('epSeasonSeen');
    b.setAttribute('aria-label', A.t('epSeasonSeen'));
    b.appendChild(A.icon('check'));
    b.appendChild(A.el('span', 'amb-eps-season-lbl', A.t('epSeasonSeen')));
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var c = api();
      var sid = series.cur;
      if (!c || !sid || b._busy || b.disabled || series.node !== box) { return; }
      var uid = c.getCurrentUserId();
      if (!uid) { return; }
      var want = !b.classList.contains('is-on');
      if (typeof window.confirm === 'function' && !window.confirm(A.t(want ? 'epSeasonConfirmOn' : 'epSeasonConfirmOff'))) { return; }
      b._busy = true;
      b.disabled = true;
      b.setAttribute('aria-busy', 'true');
      setSeriesMsg(box, '');
      function done() {
        b._busy = false;
        b.disabled = false;
        b.removeAttribute('aria-busy');
      }
      var p;
      try {
        p = markEpisodes(c, uid, show, sid, want);
      } catch (err) {
        done();
        flashSeriesMsg(box, A.t('epSeasonError'), series);
        return;
      }
      Promise.resolve(p).then(function () {
        var st = series;
        if (series !== st || st.node !== box) { done(); return; }
        delete st.reqs[sid];
        st.seasonFails[sid] = 0;
        st.failures = 0;
        if (typeof A.forgetItem === 'function') {
          A.forgetItem(show.Id);
          A.forgetItem(sid);
        }
        document.dispatchEvent(new CustomEvent('jellyflix:played', { detail: { id: sid, played: want, seriesId: show.Id, wholeSeason: true } }));
        showSeason(box, show, sid, { page: pageOf(box) });
        afterChange(show);
        done();
      }, function () {
        if (series.node === box) {
          flashSeriesMsg(box, A.t('epSeasonError'), series);
          /* Some episodes may have been changed before the error. */
          delete series.reqs[sid];
          if (series.cur === sid) { showSeason(box, show, sid, { page: pageOf(box) }); }
        }
        done();
      });
    });
    return b;
  }

  /* A remote only scrolls to what it can focus: on a TV a row without any
     control is a stop of its own, with nothing to press. */
  function remoteStop(row) {
    if (!A.isTv()) { return; }
    row.tabIndex = 0;
    row.classList.add('focusable');
  }

  /* Upcoming (unaired/metadata-only) episode: not playable, no watched
     toggle; shows its air date and how many days remain, like a release
     schedule. */
  function upcomingRow(ep, show) {
    var row = A.el('div', 'amb-eps-row is-upcoming');
    row.setAttribute('data-id', ep.Id || '');
    row.setAttribute('data-season-id', ep.SeasonId || '');
    row.setAttribute('role', 'group');
    var code = episodeLabelCode(ep);
    var title = (ep.Name || '').trim() || A.t('epTba');
    var titleText = (code ? code + ' \u00b7 ' : '') + title;
    var ds = fmtUpcomingDate(ep);
    var airText = ds ? A.t('epAirs', ds) : '';
    var rel = upcomingRelative(ep);
    var label = titleText;
    if (airText) { label += ' \u00b7 ' + airText; }
    if (rel) { label += ' \u00b7 ' + rel; }
    row.setAttribute('aria-label', label);
    row.title = titleText;
    row.appendChild(A.el('div', 'amb-eps-idx', ep.IndexNumber != null ? String(ep.IndexNumber) : ''));
    var th = A.el('div', 'amb-eps-thumb amb-eps-up-thumb');
    if (ds) {
      var pill = A.el('span', 'amb-eps-air-pill');
      pill.appendChild(A.icon('event'));
      pill.appendChild(A.el('span', null, ds));
      th.appendChild(pill);
    } else {
      th.appendChild(A.el('span', 'amb-eps-up-tba', A.t('epTba')));
    }
    row.appendChild(th);
    var body = A.el('div', 'amb-eps-body amb-eps-up-body');
    var top = A.el('div', 'amb-eps-top');
    var tt = A.el('span', 'amb-eps-title', titleText);
    top.appendChild(tt);
    body.appendChild(top);
    if (airText) { body.appendChild(A.el('div', 'amb-eps-up-date', airText)); }
    var status = A.el('div', 'amb-eps-up-status');
    status.appendChild(A.el('span', 'amb-eps-up-badge', A.t('epUpcoming')));
    if (rel) { status.appendChild(A.el('span', 'amb-eps-up-in', rel)); }
    body.appendChild(status);
    row.appendChild(body);
    remoteStop(row);
    return row;
  }

  /* Missing (aired, absent from the library) episodes: amber notice, not
     playable, with an optional Jellyfin Enhanced request action. */
  function seriesTmdbId(ep, show) {
    var v = ep && ep.SeriesTmdbId;
    if (v == null || v === '') {
      var ids = show && show.ProviderIds;
      v = ids ? (ids.Tmdb != null ? ids.Tmdb : ids.tmdb) : null;
    }
    if (v == null || v === '') { return null; }
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : null;
  }

  function jeRequestTvSeasons() {
    var je = window.JellyfinEnhanced;
    if (!je || !je.jellyseerrAPI) { return null; }
    var api = je.jellyseerrAPI;
    if (typeof api.requestTvSeasons === 'function') {
      return function (tmdbId, seasons) { return api.requestTvSeasons(tmdbId, seasons); };
    }
    if (typeof je.requestTvSeasons === 'function') {
      return function (tmdbId, seasons) { return je.requestTvSeasons(tmdbId, seasons); };
    }
    return null;
  }

  function episodeToast(box, message, opts) {
    if (typeof A.nfToast === 'function') {
      try { A.nfToast(message, opts); return; } catch (e) { /* fall through */ }
    }
    if (typeof A.toast === 'function') {
      try { A.toast(message, opts); return; } catch (e) { /* fall through */ }
    }
    if (box) { flashSeriesMsg(box, message, series); }
  }

  /* Seerr only takes whole seasons: one request answers for every missing
     episode of the season. Kept for the session ('busy' or 'done'), as the
     rows are built again at each season change and each visit. */
  var seasonRequests = Object.create(null);

  function paintRequest(b) {
    var state = seasonRequests[b._reqKey];
    var label = state === 'done' ? A.t('epRequested') : A.t('epRequestSeason', b._reqSeason);
    b.disabled = !!state;
    b.classList.toggle('is-done', state === 'done');
    b.textContent = A.t(state === 'done' ? 'epRequested' : state ? 'epRequesting' : 'epRequest');
    b.title = label;
    b.setAttribute('aria-label', label);
    if (state === 'busy') { b.setAttribute('aria-busy', 'true'); } else { b.removeAttribute('aria-busy'); }
  }

  function setSeasonRequest(key, state) {
    if (state) { seasonRequests[key] = state; } else { delete seasonRequests[key]; }
    document.querySelectorAll('.amb-eps-request').forEach(function (b) {
      if (b._reqKey === key) { paintRequest(b); }
    });
  }

  function requestButton(ep, show) {
    var tmdbId = seriesTmdbId(ep, show);
    if (tmdbId == null) { return null; }
    var b = A.el('button', 'amb-eps-request focusable');
    b.type = 'button';
    b._reqSeason = ep.ParentIndexNumber != null ? ep.ParentIndexNumber : '';
    var key = b._reqKey = userKey() + '|' + tmdbId + '|' + b._reqSeason;
    paintRequest(b);
    function stop(e) { e.stopPropagation(); }
    b.addEventListener('keydown', stop);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (b.disabled) { return; }
      var box = b.closest ? b.closest('.amb-eps') : null;
      var req = jeRequestTvSeasons();
      if (!req) {
        episodeToast(box, A.t('epRequestFail'), { error: true });
        return;
      }
      var seasonNumber = Number(ep.ParentIndexNumber);
      if (ep.ParentIndexNumber == null || !isFinite(seasonNumber)) {
        episodeToast(box, A.t('epRequestFail'), { error: true });
        return;
      }
      setSeasonRequest(key, 'busy');
      var p;
      try {
        p = req(Number(tmdbId), [seasonNumber]);
      } catch (err) {
        p = Promise.reject(err);
      }
      Promise.resolve(p).then(function () {
        setSeasonRequest(key, 'done');
        episodeToast(box, A.t('epRequestOk'));
      }, function () {
        setSeasonRequest(key, null);
        episodeToast(box, A.t('epRequestFail'), { error: true });
      });
    });
    return b;
  }

  function foldButton(onFold) {
    var b = A.el('button', 'amb-eps-fold-btn focusable');
    b.type = 'button';
    b.textContent = A.t('epFold');
    b.title = A.t('epFold');
    b.setAttribute('aria-label', A.t('epFold'));
    function stop(e) { e.stopPropagation(); }
    b.addEventListener('keydown', stop);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof onFold === 'function') { onFold(); }
    });
    return b;
  }

  function missingRow(ep, show, opts) {
    var row = A.el('div', 'amb-eps-row is-missing');
    row.setAttribute('data-id', ep.Id || '');
    row.setAttribute('data-season-id', ep.SeasonId || '');
    row.setAttribute('role', 'group');
    var code = episodeLabelCode(ep);
    var title = (ep.Name || '').trim() || A.t('epTba');
    var titleText = (code ? code + ' \u00b7 ' : '') + title;
    var ds = fmtUpcomingDate(ep);
    var airedText = ds ? A.t('epAiredOn', ds) : '';
    var rel = missingRelative(ep);
    var label = titleText;
    if (airedText) { label += ' \u00b7 ' + airedText; }
    if (rel) { label += ' \u00b7 ' + rel; }
    label += ' \u00b7 ' + A.t('epMissing');
    row.setAttribute('aria-label', label);
    row.title = titleText;
    row.appendChild(A.el('div', 'amb-eps-idx', ep.IndexNumber != null ? String(ep.IndexNumber) : ''));
    var th = A.el('div', 'amb-eps-thumb amb-eps-up-thumb amb-eps-missing-thumb');
    if (ds) {
      var pill = A.el('span', 'amb-eps-air-pill amb-eps-missing-pill');
      pill.appendChild(A.icon('event'));
      pill.appendChild(A.el('span', null, ds));
      th.appendChild(pill);
    } else {
      th.appendChild(A.el('span', 'amb-eps-up-tba', A.t('epTba')));
    }
    row.appendChild(th);
    var body = A.el('div', 'amb-eps-body amb-eps-up-body amb-eps-missing-body');
    var top = A.el('div', 'amb-eps-top');
    top.appendChild(A.el('span', 'amb-eps-title', titleText));
    body.appendChild(top);
    if (airedText) { body.appendChild(A.el('div', 'amb-eps-up-date', airedText)); }
    var status = A.el('div', 'amb-eps-up-status amb-eps-missing-status');
    status.appendChild(A.el('span', 'amb-eps-up-badge amb-eps-missing-badge', A.t('epMissing')));
    if (rel) { status.appendChild(A.el('span', 'amb-eps-up-in', rel)); }
    var req = requestButton(ep, show);
    if (req) { status.appendChild(req); }
    if (opts && opts.fold && typeof opts.onFold === 'function') {
      status.appendChild(foldButton(opts.onFold));
    }
    body.appendChild(status);
    row.appendChild(body);
    if (!row.querySelector('button')) { remoteStop(row); }
    return row;
  }

  function missingStackCard(run, onExpand) {
    var first = run[0];
    var last = run[run.length - 1];
    function codeOf(ep) {
      var c = episodeLabelCode(ep);
      if (c) { return c; }
      return ep && ep.IndexNumber != null ? 'E' + pad2(ep.IndexNumber) : '';
    }
    var firstCode = codeOf(first);
    var lastCode = codeOf(last);
    var range = firstCode && lastCode && lastCode !== firstCode ? firstCode + ' \u2013 ' + lastCode : (firstCode || lastCode);
    var count = A.t('epMissingCount', run.length);
    var stack = A.el('button', 'amb-eps-row is-missing amb-eps-missing-stack focusable');
    stack.type = 'button';
    stack.setAttribute('aria-expanded', 'false');
    stack.setAttribute('aria-label', (range ? range + ' \u00b7 ' : '') + count + ' \u00b7 ' + A.t('epExpand'));
    stack.appendChild(A.el('span', 'amb-eps-idx', first.IndexNumber != null ? String(first.IndexNumber) : ''));
    var th = A.el('span', 'amb-eps-thumb amb-eps-up-thumb amb-eps-missing-thumb amb-eps-missing-stack-thumb');
    var pill = A.el('span', 'amb-eps-air-pill amb-eps-missing-pill');
    pill.appendChild(A.icon('event'));
    pill.appendChild(A.el('span', null, A.t('epMissing')));
    th.appendChild(pill);
    stack.appendChild(th);
    var body = A.el('span', 'amb-eps-body amb-eps-up-body amb-eps-missing-body');
    var top = A.el('span', 'amb-eps-top');
    top.appendChild(A.el('span', 'amb-eps-title', range || count));
    body.appendChild(top);
    body.appendChild(A.el('span', 'amb-eps-up-date', count));
    var status = A.el('span', 'amb-eps-up-status amb-eps-missing-status');
    status.appendChild(A.el('span', 'amb-eps-up-badge amb-eps-missing-badge', A.t('epMissing')));
    var exp = A.el('span', 'amb-eps-stack-expand');
    exp.appendChild(A.el('span', null, A.t('epExpand')));
    exp.appendChild(A.icon('expand_more'));
    status.appendChild(exp);
    body.appendChild(status);
    stack.appendChild(body);
    stack.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        stack.click();
      }
    });
    stack.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof onExpand === 'function') { onExpand(); }
    });
    return stack;
  }

  function missingConsecutive(a, b) {
    if (!a || !b) { return false; }
    if (a.IndexNumber == null || b.IndexNumber == null) { return false; }
    return Number(b.IndexNumber) === Number(a.IndexNumber) + 1;
  }

  function appendMissingRun(frag, run, show) {
    var expanded = false;
    var stack;
    var rows;
    stack = missingStackCard(run, function () {
      if (expanded) { return; }
      expanded = true;
      stack.setAttribute('aria-expanded', 'true');
      stack.hidden = true;
      rows.forEach(function (r) { r.hidden = false; });
      var first = rows[0];
      var target = first ? (first.querySelector('.amb-eps-fold-btn') || first.querySelector('.amb-eps-request')) : null;
      if (target && target.focus) {
        try { target.focus(); } catch (e) { /* silent */ }
      }
    });
    rows = run.map(function (ep, i) {
      var row = missingRow(ep, show, {
        fold: i === 0 || i === run.length - 1,
        onFold: function () {
          if (!expanded) { return; }
          expanded = false;
          rows.forEach(function (r) { r.hidden = true; });
          stack.hidden = false;
          stack.setAttribute('aria-expanded', 'false');
          try { stack.focus(); } catch (e) { /* silent */ }
        }
      });
      row.hidden = true;
      return row;
    });
    frag.appendChild(stack);
    rows.forEach(function (r) { frag.appendChild(r); });
  }

  function appendEpisodeGroups(frag, items, show) {
    var i = 0;
    while (i < items.length) {
      var ep = items[i];
      if (!isMissingItem(ep)) {
        frag.appendChild(epRow(ep, show));
        i++;
        continue;
      }
      var j = i + 1;
      while (j < items.length && isMissingItem(items[j]) && missingConsecutive(items[j - 1], items[j])) {
        j++;
      }
      var run = items.slice(i, j);
      if (run.length > 3) {
        appendMissingRun(frag, run, show);
      } else {
        run.forEach(function (m) { frag.appendChild(missingRow(m, show)); });
      }
      i = j;
    }
  }

  function epRow(ep, show) {
    if (isMissingItem(ep)) { return missingRow(ep, show); }
    if (isUpcomingItem(ep)) { return upcomingRow(ep, show); }
    var row = A.el('div', 'amb-eps-row focusable');
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('data-id', ep.Id);
    var code = episodeLabelCode(ep);
    var epName = (ep.Name || '').trim();
    var titleText = epName ? (code ? code + ' \u00b7 ' : '') + epName : (code || '');
    var epLabelText;
    if (ep.IndexNumber != null) {
      epLabelText = A.t('epLabel', ep.IndexNumber);
      if (code) { epLabelText += ' \u00b7 ' + code; }
    } else {
      epLabelText = code || A.t('epSpecial');
    }
    row.setAttribute('aria-label', epLabelText + (epName ? ': ' + epName : ''));
    var ud = ep.UserData || {};
    if (ep.Id === series.nextId) { row.classList.add('is-next'); }
    row.appendChild(A.el('div', 'amb-eps-idx', ep.IndexNumber != null ? String(ep.IndexNumber) : ''));
    var th = A.el('div', 'amb-eps-thumb');
    var url = epThumb(ep, show);
    if (url) {
      var im = A.el('img');
      im.alt = '';
      im.loading = 'lazy';
      im.src = url;
      im.addEventListener('error', function () { im.remove(); });
      th.appendChild(im);
    }
    var pl = A.el('span', 'amb-eps-play');
    pl.appendChild(A.icon('play_arrow'));
    th.appendChild(pl);
    if (ud.Played) { row.classList.add('is-played'); }
    th.appendChild(watchBtn(ep, row, th, show));
    var pct = ud.Played ? 100 : (ud.PlayedPercentage || 0);
    if (pct > 0) {
      var bar = A.el('div', 'amb-eps-bar');
      var fill = A.el('div', 'amb-eps-bar-fill');
      fill.style.width = Math.max(2, Math.min(100, pct)) + '%';
      bar.appendChild(fill);
      th.appendChild(bar);
    }
    row.appendChild(th);
    var body = A.el('div', 'amb-eps-body');
    var top = A.el('div', 'amb-eps-top');
    var tt = A.el('span', 'amb-eps-title', titleText);
    if (ep.IndexNumber != null && !code) { tt.setAttribute('data-n', ep.IndexNumber + '. '); }
    top.appendChild(tt);
    var side = A.el('span', 'amb-eps-side');
    side.appendChild(A.el('span', 'amb-eps-tag', A.t('epSeen')));
    var d = A.duration(ep.RunTimeTicks);
    if (d) { side.appendChild(A.el('span', 'amb-eps-dur', d)); }
    top.appendChild(side);
    body.appendChild(top);
    if (ep.Overview) { body.appendChild(A.el('p', 'amb-eps-ov', ep.Overview)); }
    row.appendChild(body);
    row.title = titleText;
    /* Still = play (like Netflix); anywhere else on the row = episode page. */
    th.addEventListener('click', function (e) {
      if (e.target.closest('.amb-eps-seen')) { return; }
      e.preventDefault();
      e.stopPropagation();
      A.playVia(ep);
    });
    function open(e) {
      e.preventDefault();
      window.location.hash = A.detailsHref(ep).replace(/^.*#/, '#');
    }
    row.addEventListener('click', open);
    row.addEventListener('keydown', function (e) {
      if (e.target !== row) { return; }
      if (e.key !== 'Enter' && e.key !== ' ') { return; }
      /* A remote cannot aim at the still: on a TV, OK plays the episode. */
      if (A.isTv()) {
        e.preventDefault();
        A.playVia(ep);
      } else {
        open(e);
      }
    });
    return row;
  }

  function removeEpsOn(box) {
    var p = pageOf(box);
    if (p) { p.classList.remove('amb-eps-on'); }
    document.querySelectorAll('.itemDetailPage.amb-eps-on').forEach(function (x) {
      var b = x.querySelector('.amb-eps');
      if (!b || b === box || !b.querySelector('.amb-eps-row')) { x.classList.remove('amb-eps-on'); }
    });
  }

  /* Placeholder rows; the list keeps the height it had, so the page does not
     move while a season loads. */
  function showLoading(list) {
    list.setAttribute('aria-busy', 'true');
    if (list.querySelector('.amb-eps-skel')) { return; }
    var n = Math.min(4, list.querySelectorAll('.amb-eps-row:not([hidden])').length) || 3;
    list.style.minHeight = list.offsetHeight + 'px';
    list.textContent = '';
    while (n--) {
      var row = A.el('div', 'amb-eps-skel');
      row.setAttribute('aria-hidden', 'true');
      row.appendChild(A.el('div', 'amb-eps-skel-thumb amb-skeleton'));
      var body = A.el('div', 'amb-eps-skel-body');
      body.appendChild(A.el('div', 'amb-skeleton'));
      body.appendChild(A.el('div', 'amb-skeleton'));
      row.appendChild(body);
      list.appendChild(row);
    }
  }

  function clearList(list) {
    list.removeAttribute('aria-busy');
    list.style.minHeight = '';
    list.textContent = '';
  }

  function renderListError(box, show, st, seasonId, message) {
    var list = box.querySelector('.amb-eps-list');
    if (!list) { return; }
    clearList(list);
    st.shown = null;
    var err = A.el('div', 'amb-eps-err');
    err.setAttribute('role', 'alert');
    err.appendChild(A.el('span', 'amb-eps-err-txt', message || A.t('epLoadFail')));
    var retry = A.el('button', 'amb-eps-retry focusable');
    retry.type = 'button';
    retry.textContent = A.t('epRetry');
    retry.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (series !== st || st.node !== box) { return; }
      showSeason(box, show, seasonId, { page: pageOf(box), manual: true });
    });
    err.appendChild(retry);
    list.appendChild(err);
    removeEpsOn(box);
  }

  function scheduleSeasonRetry(box, show, st, seasonId) {
    if (st.listTimer) { clearTimeout(st.listTimer); st.listTimer = null; }
    var fails = (st.seasonFails[seasonId] || 0) + 1;
    st.seasonFails[seasonId] = fails;
    var delay = retryDelay(fails);
    st.listTimer = setTimeout(function () {
      st.listTimer = null;
      if (series !== st || !box.isConnected || st.node !== box || st.cur !== seasonId) { return; }
      showSeason(box, show, seasonId, { page: pageOf(box) });
    }, delay);
  }

  function mergeSeasonEpisodes(physical, upcoming, seasonId, season) {
    var up = [];
    (upcoming || []).forEach(function (ep) {
      if (!ep) { return; }
      if (ep.SeasonId && sameId(ep.SeasonId, seasonId)) {
        up.push(ep);
      } else if (!ep.SeasonId && season && ep.ParentIndexNumber === season.IndexNumber) {
        up.push(ep);
      }
    });
    var byId = {};
    up.forEach(function (ep) {
      classifyItem(ep);
      byId[String(ep.Id).toLowerCase()] = ep;
    });
    var physKeys = {};
    var out = (physical || []).map(function (ep) {
      if (ep && ep.Id && byId[String(ep.Id).toLowerCase()]) {
        var src = byId[String(ep.Id).toLowerCase()];
        if (src._missing) {
          ep._missing = true;
          ep._upcoming = false;
        } else if (src._upcoming) {
          ep._upcoming = true;
          ep._missing = false;
        }
      }
      classifyItem(ep);
      if (ep && ep.IndexNumber != null) {
        physKeys[(ep.ParentIndexNumber != null ? ep.ParentIndexNumber : '') + ':' + ep.IndexNumber] = true;
      }
      return ep;
    });
    up.forEach(function (ep) {
      if (out.some(function (x) { return x && x.Id && sameId(x.Id, ep.Id); })) { return; }
      if (ep.IndexNumber != null && physKeys[(ep.ParentIndexNumber != null ? ep.ParentIndexNumber : '') + ':' + ep.IndexNumber]) { return; }
      out.push(ep);
    });
    out.sort(function (a, b) {
      var ai = a && a.IndexNumber != null ? a.IndexNumber : 9999;
      var bi = b && b.IndexNumber != null ? b.IndexNumber : 9999;
      if (ai !== bi) { return ai - bi; }
      var ap = a && a.ParentIndexNumber != null ? a.ParentIndexNumber : 0;
      var bp = b && b.ParentIndexNumber != null ? b.ParentIndexNumber : 0;
      return ap - bp;
    });
    return out;
  }

  function showSeason(box, show, seasonId, opts) {
    if (!box || !show || !seasonId) { return; }
    var st = series;
    if (st.node !== box) { return; }
    if (st.listTimer) { clearTimeout(st.listTimer); st.listTimer = null; }
    st.cur = seasonId;
    st.seq = (st.seq || 0) + 1;
    var token = st.seq;
    var s = (st.seasons || []).filter(function (x) { return x.Id === seasonId; })[0];
    var txt = box.querySelector('.amb-eps-select-txt');
    if (txt && s) { txt.textContent = s.Name || ''; }
    box.querySelectorAll('.amb-eps-opt').forEach(function (o) {
      var on = o.getAttribute('data-id') === seasonId;
      o.classList.toggle('is-on', on);
      o.setAttribute('aria-selected', String(on));
    });
    var list = box.querySelector('.amb-eps-list');
    var c = api();
    if (!list || !c || !c.getCurrentUserId()) {
      renderListError(box, show, st, seasonId, A.t('epLoadFail'));
      scheduleSeasonRetry(box, show, st, seasonId);
      return;
    }
    /* The native sections stay hidden meanwhile: they are far taller than one
       season and showing them for a moment threw the page to its end. The same
       season again (watched state) keeps its rows until the new ones are in. */
    if (st.shown !== seasonId || !list.querySelector('.amb-eps-row')) { showLoading(list); }
    var uid = c.getCurrentUserId();
    var virtualOnly = !!(s && s.VirtualUpcoming);
    var req = st.reqs[seasonId];
    if (!req && virtualOnly) {
      req = st.reqs[seasonId] = Promise.resolve({ Items: [] });
    }
    if (!req) {
      try {
        req = st.reqs[seasonId] = c.getEpisodes(show.Id, { seasonId: seasonId, userId: uid, fields: EP_FIELDS });
      } catch (err) {
        delete st.reqs[seasonId];
        renderListError(box, show, st, seasonId, A.t('epLoadFail'));
        scheduleSeasonRetry(box, show, st, seasonId);
        return;
      }
    }
    Promise.resolve(req).then(function (r) {
      if (series !== st || st.node !== box || !box.isConnected || st.cur !== seasonId || token !== st.seq) { return; }
      var items = mergeSeasonEpisodes((r && r.Items) || [], st.upcoming, seasonId, s);
      var top = box.getBoundingClientRect().top;
      clearList(list);
      st.shown = items.length ? seasonId : null;
      if (!items.length) {
        delete st.reqs[seasonId];
        st.seasonFails[seasonId] = 0;
        removeEpsOn(box);
        var empty = A.el('div', 'amb-eps-empty');
        empty.setAttribute('role', 'status');
        empty.textContent = A.t('epEmpty');
        list.appendChild(empty);
        syncSeasonBtn(box);
        return;
      }
      var frag = document.createDocumentFragment();
      appendEpisodeGroups(frag, items, show);
      list.appendChild(frag);
      var p = pageOf(box) || page();
      if (p && box.isConnected) { p.classList.add('amb-eps-on'); }
      /* A shorter season can shorten the page past the scroll position: keep
         just enough room for the block to stay where it was. */
      var moved = Math.ceil(box.getBoundingClientRect().top - top);
      if (moved > 1) {
        list.style.minHeight = list.offsetHeight + moved + 'px';
        window.scrollBy(0, moved);
      }
      st.seasonFails[seasonId] = 0;
      st.failures = 0;
      syncSeasonBtn(box);
    }, function () {
      if (series !== st || st.node !== box || st.cur !== seasonId || token !== st.seq) { return; }
      delete st.reqs[seasonId];
      renderListError(box, show, st, seasonId, A.t('epLoadFail'));
      syncSeasonBtn(box);
      scheduleSeasonRetry(box, show, st, seasonId);
    });
  }

  /* Upcoming and missing episodes came after the first paint: add them around
     the rows already on screen, which keep their state and the focus. */
  function addUpcoming(box, show, st, eps) {
    if (series !== st || st.node !== box || !box.isConnected || !eps.length || !st.seasons) { return; }
    st.upcoming = eps;
    st.seasons = mergeSeasons(st.seasons, eps);
    var pick = box.querySelector('.amb-eps-pick');
    if (pick && pick._fill) { pick._fill(); }
    paintCounts(box);
    var list = box.querySelector('.amb-eps-list');
    var id = st.cur;
    if (!list || list.querySelector('.amb-eps-skel')) { return; }
    if (st.shown !== id) {
      if (list.querySelector('.amb-eps-empty')) { showSeason(box, show, id, { page: pageOf(box) }); }
      return;
    }
    var token = st.seq;
    Promise.resolve(st.reqs[id]).then(function (r) {
      if (!r || series !== st || !box.isConnected || st.shown !== id || token !== st.seq) { return; }
      var s = st.seasons.filter(function (x) { return x.Id === id; })[0];
      var frag = document.createDocumentFragment();
      appendEpisodeGroups(frag, mergeSeasonEpisodes(r.Items || [], eps, id, s), show);
      patchRows(list, frag);
      syncSeasonBtn(box);
    }, function () { /* the list has its own error state */ });
  }

  function patchRows(list, frag) {
    function own(row) { return !row.classList.contains('is-upcoming') && !row.classList.contains('is-missing'); }
    var kept = {};
    Array.prototype.slice.call(list.children).forEach(function (row) {
      if (own(row)) { kept[row.getAttribute('data-id')] = row; } else { row.remove(); }
    });
    var at = list.firstChild;
    Array.prototype.slice.call(frag.childNodes).forEach(function (row) {
      var id = row.getAttribute('data-id');
      if (own(row) && kept[id]) {
        at = kept[id].nextSibling;
        delete kept[id];
      } else {
        list.insertBefore(row, at);
      }
    });
    Object.keys(kept).forEach(function (id) { kept[id].remove(); });
  }

  /* Warm-up from the hover preview: only the season list and Next Up.
     Episodes are resolved when the series page is actually opened. Kept
     in a bounded LRU, user-scoped, 60 s (watched state stays fresh). */
  var pre = new Map();
  function preKey(id) { return userKey() + '|' + id; }
  function preGet(id) {
    var key = preKey(id);
    var hit = pre.get(key);
    if (!hit) { return null; }
    if (now() - hit.at >= PREFETCH_TTL) {
      pre.delete(key);
      return null;
    }
    pre.delete(key);
    pre.set(key, hit);
    return hit;
  }
  function preSet(id, hit) {
    var t = now();
    pre.forEach(function (v, k) {
      if (!v || t - v.at >= PREFETCH_TTL) { pre.delete(k); }
    });
    return lruSet(pre, preKey(id), hit, CACHE_MAX);
  }
  function invalidatePrefetch(seriesId) {
    if (!seriesId) { pre.clear(); return; }
    var prefix = userKey() + '|';
    pre.delete(prefix + seriesId);
    pre.forEach(function (hit, key) {
      if (hit && (hit.seriesId === seriesId || key === prefix + seriesId)) { pre.delete(key); }
    });
  }
  function prefetchSeries(show) {
    var c = api();
    if (!c || !show || show.Type !== 'Series' || !show.Id) { return null; }
    var uid = '';
    try { uid = c.getCurrentUserId(); } catch (e) { uid = ''; }
    if (!uid) { return null; }
    var hit = preGet(show.Id);
    if (hit) { return hit; }
    hit = { at: now(), seriesId: show.Id, user: userKey() };
    preSet(show.Id, hit);
    function drop() {
      var cur = pre.get(preKey(show.Id));
      if (cur === hit) { pre.delete(preKey(show.Id)); }
    }
    try {
      hit.seasons = Promise.resolve(c.getSeasons(show.Id, { userId: uid, fields: 'ChildCount,RecursiveItemCount' }));
      hit.seasons.catch(drop);
    } catch (e) {
      drop();
      return null;
    }
    try {
      hit.next = Promise.resolve(nextUp(show));
      hit.next.catch(drop);
    } catch (e) {
      hit.next = Promise.resolve(null);
    }
    return hit;
  }
  A.prefetchSeries = prefetchSeries;
  function takePrefetch(id) { return preGet(id); }

  document.addEventListener('jellyflix:played', function (e) {
    var d = e.detail || {};
    childrenCache.clear();
    var id = d.seriesId || null;
    if (!id && d.id && pre.has(preKey(d.id))) { id = d.id; }
    if (id) { invalidatePrefetch(id); } else { invalidatePrefetch(null); }
  });

  function renderSeriesError(box, show, st, p) {
    removeEpsOn(box);
    var list = box.querySelector('.amb-eps-list');
    if (list) {
      clearList(list);
      var err = A.el('div', 'amb-eps-err');
      err.setAttribute('role', 'alert');
      err.appendChild(A.el('span', 'amb-eps-err-txt', A.t('epLoadFail')));
      var retry = A.el('button', 'amb-eps-retry focusable');
      retry.type = 'button';
      retry.textContent = A.t('epRetry');
      retry.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (series !== st || st.node !== box) { return; }
        if (st.listTimer) { clearTimeout(st.listTimer); st.listTimer = null; }
        loadSeries(box, show, st, pageOf(box) || p, true);
      });
      err.appendChild(retry);
      list.appendChild(err);
    }
    st.failures = (st.failures || 0) + 1;
    var delay = retryDelay(st.failures);
    if (st.listTimer) { clearTimeout(st.listTimer); }
    st.listTimer = setTimeout(function () {
      st.listTimer = null;
      if (series !== st || st.node !== box || !box.isConnected) { return; }
      loadSeries(box, show, st, pageOf(box) || p, false);
    }, delay);
  }

  function renderSeriesEmpty(box, st) {
    removeEpsOn(box);
    var list = box.querySelector('.amb-eps-list');
    if (!list) { return; }
    clearList(list);
    var empty = A.el('div', 'amb-eps-empty');
    empty.setAttribute('role', 'status');
    empty.textContent = A.t('epEmpty');
    list.appendChild(empty);
  }

  function loadSeries(box, show, st, p, manual) {
    if (series !== st || st.node !== box) { return; }
    if (st.listTimer) { clearTimeout(st.listTimer); st.listTimer = null; }
    var c = api();
    var list = box.querySelector('.amb-eps-list');
    if (list) {
      list.setAttribute('aria-busy', 'true');
      if (manual || !list.firstChild) { showLoading(list); }
    }
    if (!c || !c.getCurrentUserId()) {
      renderSeriesError(box, show, st, p);
      return;
    }
    var uid = c.getCurrentUserId();
    var warm = takePrefetch(show.Id);
    function freshSeasons() {
      try { return Promise.resolve(c.getSeasons(show.Id, { userId: uid, fields: 'ChildCount,RecursiveItemCount' })); }
      catch (e) { return Promise.reject(e); }
    }
    function freshNext() {
      try { return Promise.resolve(nextUp(show)); }
      catch (e) { return Promise.resolve(null); }
    }
    function freshUpcoming() {
      try {
        if (typeof c.getJSON !== 'function' || typeof c.getUrl !== 'function') { return Promise.resolve([]); }
        return Promise.resolve(c.getJSON(c.getUrl('Jellyflix/Upcoming/' + encodeURIComponent(show.Id), { tzOffset: new Date().getTimezoneOffset() })))
          .then(upcomingList, function () { return []; });
      } catch (e) {
        return Promise.resolve([]);
      }
    }
    var seasonsReq = warm && warm.seasons ? Promise.resolve(warm.seasons).catch(freshSeasons) : freshSeasons();
    var nextReq = warm && warm.next ? Promise.resolve(warm.next).catch(freshNext) : freshNext();
    var upcomingReq = freshUpcoming();
    /* The upcoming list can wait for TMDb: past a short grace period the
       episodes are shown without it and it is added when it comes. */
    var graceReq = new Promise(function (resolve) {
      upcomingReq.then(resolve);
      setTimeout(function () { resolve(null); }, UPCOMING_GRACE);
    });
    Promise.all([seasonsReq, nextReq, graceReq]).then(function (res) {
      /* Nothing in the library yet: only the upcoming list can fill the page. */
      if (res[2] || ((res[0] && res[0].Items) || []).length) { return res; }
      return upcomingReq.then(function (up) { return [res[0], res[1], up]; });
    }).then(function (res) {
      if (series !== st || st.node !== box || !box.isConnected || st.id !== show.Id) { return; }
      st.upcoming = res[2] || [];
      var seasons = mergeSeasons((res[0] && res[0].Items) || [], st.upcoming);
      st.seasons = seasons;
      if (!res[2]) { upcomingReq.then(function (up) { addUpcoming(box, show, st, up); }); }
      if (!seasons.length) {
        if (list) { list.removeAttribute('aria-busy'); }
        renderSeriesEmpty(box, st);
        return;
      }
      st.failures = 0;
      var nu = res[1];
      st.nextId = nu ? nu.Id : null;
      if (!st.controlsBuilt) {
        var head = box.querySelector('.amb-eps-head');
        if (head) {
          head.appendChild(buildSelect(box, show));
          head.appendChild(seasonBtn(box, show));
        }
        st.controlsBuilt = true;
      }
      var first = seasons.filter(function (s) { return s.IndexNumber !== 0; })[0] || seasons[0];
      var start = nu && seasons.some(function (s) { return s.Id === nu.SeasonId; }) ? nu.SeasonId : first.Id;
      showSeason(box, show, start, { page: p });
    }).catch(function () {
      if (series !== st || st.node !== box || !box.isConnected) { return; }
      renderSeriesError(box, show, st, p);
    });
  }

  function seriesBlock(p, show) {
    clearSeriesTimers(series);
    var id = show.Id;
    var box = A.el('div', 'verticalSection detailVerticalSection amb-eps');
    box.setAttribute('data-series', id);
    var st = freshSeries();
    st.id = id;
    st.node = box;
    st.show = show;
    series = st;
    var head = A.el('div', 'amb-eps-head');
    head.appendChild(A.el('h2', 'sectionTitle amb-eps-h', A.t('epTitle')));
    head.appendChild(A.el('span', 'amb-eps-total'));
    box.appendChild(head);
    box.appendChild(A.el('div', 'amb-eps-list'));
    loadSeries(box, show, st, p, false);
    return box;
  }

  /* The episode the Play button starts. The web client asks the server's Next
     Up for a series, and so does the label of the button (smartPlayLabel): the
     highlighted row must not follow another rule. */
  function nextUp(show) {
    var c = api();
    if (!c || !show || !show.Id) { return Promise.resolve(null); }
    var uid = c.getCurrentUserId();
    if (!uid) { return Promise.resolve(null); }
    var first = function (r) { return (r && r.Items && r.Items[0]) || null; };
    if (!c.getNextUpEpisodes) { return Promise.resolve(null); }
    return Promise.resolve(c.getNextUpEpisodes({ SeriesId: show.Id, UserId: uid, Limit: 1, Fields: 'SeasonId' })).then(first, function () { return null; });
  }

  /* Back from the player: new Next Up row and fresh progress bars. */
  function refreshSeries(box, show) {
    var st = series;
    if (!st || st.node !== box) { return; }
    Promise.resolve(nextUp(show)).then(function (nu) {
      if (series !== st || !box.isConnected) { return; }
      st.nextId = nu ? nu.Id : null;
      showSeason(box, show, st.cur, { page: pageOf(box) });
      reloadSeasons(box, show);
    }, function () {
      if (series !== st || !box.isConnected) { return; }
      showSeason(box, show, st.cur, { page: pageOf(box) });
    });
  }

  function placeSeries(p, show) {
    var host = p.querySelector('#childrenCollapsible') || p.querySelector('#childrenContent');
    var sec = host && (host.closest('.verticalSection') || host);
    var box = p.querySelector('.amb-eps');
    if (box && box.getAttribute('data-series') !== show.Id) {
      if (series.node === box) { clearSeriesTimers(series); }
      removeEpsOn(box);
      box.remove();
      box = null;
    }
    if (!box) {
      if (!sec || !sec.parentNode) { return; }
      box = (series.id === show.Id && series.node && series.node.isConnected && p.contains(series.node) && series.seasons)
        ? series.node
        : seriesBlock(p, show);
      sec.parentNode.insertBefore(box, sec);
    } else if (series.stale && box === series.node && series.seasons && p.classList.contains('amb-eps-on')) {
      series.stale = false;
      refreshSeries(box, show);
    }
    /* Hide the native sections only once real rows are on screen. */
    if (box === series.node && box.isConnected && box.querySelector('.amb-eps-list .amb-eps-row')) {
      p.classList.add('amb-eps-on');
    }
    if (sec) { sec.classList.add('amb-eps-native'); }
    var nu = p.querySelector('.nextUpSection');
    if (nu) { nu.classList.add('amb-eps-native'); }
  }

  document.addEventListener('click', function (e) {
    var box = document.querySelector('.amb-eps');
    if (box && !e.target.closest('.amb-eps-pick')) { closeMenu(box); }
  });

  function freshItemBackoff() {
    return { key: null, fails: 0, nextAt: 0, timer: null, pending: false };
  }
  var itemBackoff = freshItemBackoff();
  function resetItemBackoff() {
    if (itemBackoff.timer) { clearTimeout(itemBackoff.timer); }
    itemBackoff = freshItemBackoff();
  }

  function decorateSeriesPage(p, id) {
    var key = userKey() + '|' + id;
    if (itemBackoff.key !== key) {
      resetItemBackoff();
      itemBackoff.key = key;
    }
    if (itemBackoff.pending || now() < itemBackoff.nextAt) { return; }
    itemBackoff.pending = true;
    var b = itemBackoff;
    var req;
    try {
      req = A.getItem(id);
    } catch (e) {
      req = Promise.reject(e);
    }
    Promise.resolve(req).then(function (show) {
      if (itemBackoff === b) {
        b.pending = false;
        b.fails = 0;
        b.nextAt = 0;
      }
      if (!show || show.Type !== 'Series' || A.hashParams().get('id') !== id) { return; }
      placeSeries(p, show);
    }, function () {
      if (itemBackoff !== b) { return; }
      b.pending = false;
      b.fails = (b.fails || 0) + 1;
      var delay = retryDelay(b.fails);
      b.nextAt = now() + delay;
      if (b.timer) { clearTimeout(b.timer); }
      b.timer = setTimeout(function () {
        b.timer = null;
        if (itemBackoff !== b) { return; }
        if (typeof A.schedule === 'function') { schedule(); } else {
          try { decorateAll(); } catch (e) { /* silent */ }
        }
      }, delay);
    });
  }

  function decorateAll() {
    if (!A.cfg || (!A.cfg.EpisodeList && !A.cfg.SpoilerBlur)) { return; }
    if (A.route() !== '/details') { return; }
    var p = page();
    if (!p) { return; }
    var id = A.hashParams().get('id');
    if (!id) { return; }
    if (p.querySelector('#childrenContent .listItem[data-type="Episode"]')) {
      decorateSeason(p, id);
    } else if (A.cfg.EpisodeList && p.querySelector('#childrenContent .card[data-type="Season"]')) {
      decorateSeries(p, id);
      decorateSeriesPage(p, id);
    }
  }

  function removeBlocks() {
    clearSeriesTimers(series);
    document.querySelectorAll('.itemDetailPage.amb-eps-on').forEach(function (p) { p.classList.remove('amb-eps-on'); });
    document.querySelectorAll('.amb-eps').forEach(function (n) { n.remove(); });
    series = freshSeries();
  }

  function applyClasses() {
    var cfg = A.cfg || {};
    root.classList.toggle('amb-episodes', !!cfg.EpisodeList);
    root.classList.toggle('amb-spoiler', !!cfg.SpoilerBlur);
    root.classList.toggle('amb-spoiler-text', !!(cfg.SpoilerBlur && cfg.SpoilerBlurText));
  }

  document.addEventListener('jellyflix:user', function () {
    childrenCache.clear();
    pre.clear();
    resetItemBackoff();
    if (typeof A.forgetItem === 'function') {
      if (series.id) { A.forgetItem(series.id); }
      if (series.show && series.show.Id) { A.forgetItem(series.show.Id); }
    }
    removeBlocks();
    applyClasses();
    schedule();
  });

  document.addEventListener('jellyflix:config', function () {
    applyClasses();
    childrenCache.clear();
    if (A.cfg && !A.cfg.EpisodeList) {
      removeBlocks();
    }
    schedule();
  });

  A.module('episodes', {
    route: function () {
      applyClasses();
      /* Force a refresh of watched state after navigation (e.g. back from player).
         Keep the block (no flash of the native sections while the page
         animates out); mark it stale so it refreshes progress on return. */
      clearSeriesTimers(series);
      resetItemBackoff();
      series.reqs = {};
      series.stale = true;
      childrenCache.clear();
    },
    run: function () {
      applyClasses();
      try { decorateAll(); } catch (e) { /* silent */ }
    }
  });
})();
