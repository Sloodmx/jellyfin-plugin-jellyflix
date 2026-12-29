/* Jellyflix module: home-rows
   Streaming-style home page. When A.cfg.StreamingHome is on, the native home
   sections are hidden and replaced by rows built here, all with the same
   16:9 card (backdrop + title logo), so every row reads the same way:
   Continue Watching, My List, Recently added (per library), Because you
   watched, New episodes, hand-picked, genres. The Top 10 row and the
   billboard are built by the core; the Top 10 row is moved here, right
   after Continue Watching, as on Netflix. A "Recently added" ribbon marks
   at most two new titles per row. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) {
    return;
  }

  A.addStrings({
    en: { hrSeason_christmas: 'Christmas Movies', hrSeason_valentine: 'Valentine\'s Day Picks', hrSeason_easter: 'Easter Holidays', hrSeason_summer: 'Summer Vibes', hrSeason_halloween: 'Halloween Specials', hrNewEp: 'New Episode', hrContinuePlain: 'Continue Watching', hrContinue: 'Continue Watching for {0}', hrMyList: 'My List', hrLiked: 'Because You Liked {0}', hrBecause: 'Because You Watched {0}', hrNewEps: 'New Episodes', hrStaff: 'Staff Picks', hrNew: 'Recently Added', hrNewSeason: 'New Episodes', hrLatest: 'New in {0}', hrNewMovies: 'New Movies', hrNewShows: 'New TV Shows', hrEp: 'S{0}:E{1}', hrRemove: 'Remove from Continue Watching', hrWatched: 'watched', hrUndo: 'Undo', hrClose: 'Close', hrRemoved: 'Removed from Continue Watching', hrRemoveFail: 'Could not remove it. Try again.', hrRestored: 'Restored to Continue Watching', hrRestoreFail: 'Could not restore it. Try again.' },
    fr: { hrSeason_christmas: 'Films de No\u00ebl', hrSeason_valentine: 'Sp\u00e9cial Saint-Valentin', hrSeason_easter: 'Vacances de P\u00e2ques', hrSeason_summer: 'Un air d\u2019\u00e9t\u00e9', hrSeason_halloween: 'Sp\u00e9cial Halloween', hrNewEp: 'Nouvel \u00e9pisode', hrContinuePlain: 'Continuer \u00e0 regarder', hrContinue: 'Continuer \u00e0 regarder pour {0}', hrMyList: 'Ma liste', hrLiked: 'Parce que vous avez aim\u00e9 {0}', hrBecause: 'Parce que vous avez regard\u00e9 {0}', hrNewEps: 'Nouveaux \u00e9pisodes', hrStaff: 'La s\u00e9lection', hrNew: 'Ajout r\u00e9cent', hrNewSeason: 'Nouv. \u00e9pisodes', hrLatest: 'Nouveaut\u00e9s : {0}', hrNewMovies: 'Nouveaux films', hrNewShows: 'Nouvelles s\u00e9ries', hrEp: 'S{0}:\u00c9{1}', hrRemove: 'Retirer de \u00ab Continuer \u00e0 regarder \u00bb', hrWatched: 'vu', hrUndo: 'Annuler', hrClose: 'Fermer', hrRemoved: 'Retir\u00e9 de \u00ab Continuer \u00e0 regarder \u00bb', hrRemoveFail: 'Impossible de le retirer. R\u00e9essayez.', hrRestored: 'Remis dans \u00ab Continuer \u00e0 regarder \u00bb', hrRestoreFail: 'Impossible de le remettre. R\u00e9essayez.' },
    de: { hrSeason_christmas: 'Weihnachtsfilme', hrSeason_valentine: 'Zum Valentinstag', hrSeason_easter: 'Osterferien', hrSeason_summer: 'Sommergef\u00fchle', hrSeason_halloween: 'Halloween-Special', hrNewEp: 'Neue Folge', hrContinuePlain: 'Weiterschauen', hrContinue: 'Weiterschauen f\u00fcr {0}', hrMyList: 'Meine Liste', hrLiked: 'Weil dir {0} gef\u00e4llt', hrBecause: 'Weil du {0} angesehen hast', hrNewEps: 'Neue Folgen', hrStaff: 'Unsere Auswahl', hrNew: 'Neu hinzugef\u00fcgt', hrNewSeason: 'Neue Folgen', hrLatest: 'Neu in {0}', hrNewMovies: 'Neue Filme', hrNewShows: 'Neue Serien', hrEp: 'S{0}:F{1}', hrRemove: 'Aus Weiterschauen entfernen', hrWatched: 'gesehen', hrUndo: 'R\u00fcckg\u00e4ngig', hrClose: 'Schlie\u00dfen', hrRemoved: 'Aus Weiterschauen entfernt', hrRemoveFail: 'Konnte nicht entfernt werden. Bitte erneut versuchen.', hrRestored: 'Wieder in Weiterschauen', hrRestoreFail: 'Konnte nicht wiederhergestellt werden. Bitte erneut versuchen.' },
    es: { hrSeason_christmas: 'Pel\u00edculas de Navidad', hrSeason_valentine: 'Especial San Valent\u00edn', hrSeason_easter: 'Semana Santa', hrSeason_summer: 'Pel\u00edculas de verano', hrSeason_halloween: 'Especial Halloween', hrNewEp: 'Nuevo episodio', hrContinuePlain: 'Seguir viendo', hrContinue: 'Seguir viendo para {0}', hrMyList: 'Mi lista', hrLiked: 'Porque te gust\u00f3 {0}', hrBecause: 'Porque viste {0}', hrNewEps: 'Nuevos episodios', hrStaff: 'Nuestra selecci\u00f3n', hrNew: 'Reci\u00e9n agregado', hrNewSeason: 'Nuevos episodios', hrLatest: 'Novedades en {0}', hrNewMovies: 'Nuevas pel\u00edculas', hrNewShows: 'Nuevas series', hrEp: 'T{0}:E{1}', hrRemove: 'Quitar de Seguir viendo', hrWatched: 'visto', hrUndo: 'Deshacer', hrClose: 'Cerrar', hrRemoved: 'Quitado de Seguir viendo', hrRemoveFail: 'No se pudo quitar. Int\u00e9ntalo de nuevo.', hrRestored: 'Restaurado en Seguir viendo', hrRestoreFail: 'No se pudo restaurar. Int\u00e9ntalo de nuevo.' }
  });

  A.addStrings({
    en: {
      hrComingSoon: 'Coming Soon', hrSeeAll: 'See all', hrToday: 'Today', hrTomorrow: 'Tomorrow', hrTba: 'TBA', hrNextEpisode: 'Next episode: {0}',
      hrRec4k: '4K & HDR', hrRecDv: 'Dolby Vision', hrRecHidden: 'Hidden Gems', hrRecShort: 'Short & Sweet', hrRecReturning: 'Returning Shows', hrRecNewMonth: 'New This Month', hrRecAcclaimed: 'Critically Acclaimed', hrRecTrending: 'Trending This Week'
    },
    fr: {
      hrComingSoon: '\u00c0 venir cette semaine', hrSeeAll: 'Tout voir', hrToday: 'Aujourd\'hui', hrTomorrow: 'Demain', hrTba: '\u00c0 annoncer', hrNextEpisode: 'Prochain \u00e9pisode : {0}',
      hrRec4k: '4K et HDR', hrRecDv: 'Dolby Vision', hrRecHidden: 'P\u00e9pites cach\u00e9es', hrRecShort: 'Court et sympa', hrRecReturning: 'S\u00e9ries qui reviennent', hrRecNewMonth: 'Nouveaut\u00e9s du mois', hrRecAcclaimed: 'Acclam\u00e9 par la critique', hrRecTrending: 'Tendances de la semaine'
    },
    de: {
      hrComingSoon: 'Demn\u00e4chst', hrSeeAll: 'Alle ansehen', hrToday: 'Heute', hrTomorrow: 'Morgen', hrTba: 'Noch offen', hrNextEpisode: 'N\u00e4chste Folge: {0}',
      hrRec4k: '4K & HDR', hrRecDv: 'Dolby Vision', hrRecHidden: 'Verborgene Sch\u00e4tze', hrRecShort: 'Kurz & s\u00fc\u00df', hrRecReturning: 'Wiederkehrende Serien', hrRecNewMonth: 'Neu in diesem Monat', hrRecAcclaimed: 'Von Kritikern gelobt', hrRecTrending: 'Im Trend dieser Woche'
    },
    es: {
      hrComingSoon: 'Pr\u00f3ximamente esta semana', hrSeeAll: 'Ver todo', hrToday: 'Hoy', hrTomorrow: 'Ma\u00f1ana', hrTba: 'Por anunciar', hrNextEpisode: 'Pr\u00f3ximo episodio: {0}',
      hrRec4k: '4K y HDR', hrRecDv: 'Dolby Vision', hrRecHidden: 'Joyas ocultas', hrRecShort: 'Corto y dulce', hrRecReturning: 'Series que regresan', hrRecNewMonth: 'Novedades del mes', hrRecAcclaimed: 'Aclamado por la cr\u00edtica', hrRecTrending: 'Tendencias de la semana'
    }
  });

  A.addStrings({
    en: { hrEmptyTitle: 'Nothing to show here yet', hrEmptyText: 'Open a library from the menu to browse your titles.', hrRowFail: 'Could not load this row.', hrRetry: 'Try again' },
    fr: { hrEmptyTitle: 'Rien \u00e0 afficher ici pour le moment', hrEmptyText: 'Ouvrez une biblioth\u00e8que depuis le menu pour parcourir vos titres.', hrRowFail: 'Impossible de charger cette rang\u00e9e.', hrRetry: 'R\u00e9essayer' },
    de: { hrEmptyTitle: 'Hier gibt es noch nichts zu sehen', hrEmptyText: '\u00d6ffne eine Bibliothek \u00fcber das Men\u00fc, um deine Titel zu durchst\u00f6bern.', hrRowFail: 'Diese Reihe konnte nicht geladen werden.', hrRetry: 'Erneut versuchen' },
    es: { hrEmptyTitle: 'Todav\u00eda no hay nada que mostrar', hrEmptyText: 'Abre una biblioteca desde el men\u00fa para explorar tus t\u00edtulos.', hrRowFail: 'No se pudo cargar esta fila.', hrRetry: 'Reintentar' }
  });

  function cfgReady() {
    if (typeof A.cfgLoaded !== 'function') {
      return true;
    }
    try {
      return !!A.cfgLoaded();
    } catch (e) {
      return false;
    }
  }

  function cfgRev() {
    return A.cfgRev != null ? String(A.cfgRev) : '0';
  }

  function cfgSignature(cfg) {
    cfg = cfg || {};
    return [
      cfgRev(),
      cfg.StreamingHome !== false ? 1 : 0,
      cfg.ShowTop10 !== false ? 1 : 0,
      cfg.RowContinue !== false ? 1 : 0,
      cfg.RowLatest !== false ? 1 : 0,
      cfg.RowFeatured !== false ? 1 : 0,
      cfg.RowMyList !== false ? 1 : 0,
      cfg.RowBecauseYouWatched !== false ? 1 : 0,
      cfg.RowBecauseYouLiked !== false ? 1 : 0,
      cfg.RowNewEpisodes !== false ? 1 : 0,
      cfg.RowSeasonal !== false ? 1 : 0,
      cfg.RowComing !== false ? 1 : 0,
      cfg.RowGenres !== false ? 1 : 0,
      cfg.GenreRowCount == null ? 3 : (cfg.GenreRowCount | 0),
      cfg.FeaturedTag == null ? 'jellyflix-featured' : String(cfg.FeaturedTag).trim(),
      cfg.FeaturedTitle == null ? '' : String(cfg.FeaturedTitle).trim(),
      String(cfg.RowOrder || ''),
      String(cfg.RowRecipes || ''),
      cfg.NewBadgeDays | 0
    ].join('|');
  }

  function tr(key, fallback) {
    if (typeof A.translate === 'function') {
      try {
        var s = A.translate(key, fallback);
        if (s != null && s !== key) {
          return s;
        }
      } catch (e) { /* fall through */ }
    }
    var v = typeof A.t === 'function' ? A.t(key) : key;
    return v && v !== key ? v : (fallback != null ? fallback : key);
  }

  var MIN_ITEMS = 4;
  // Safety net against request loops, well above a full page (8 genre rows).
  var MAX_CALLS = 48;
  var FIELDS = 'PrimaryImageAspectRatio,ProductionYear,DateCreated,DateLastMediaAdded,UserData,RunTimeTicks,SeriesInfo';
  var IMAGES = 'Primary,Backdrop,Thumb';
  var calls = 0;
  var io = null;
  var observedRows = new Set();

  /* ---------------- toast (shared by our modules through A.nfToast) ---------------- */
  function localToast(message, opts) {
    opts = opts || {};
    if (!document.body) {
      return null;
    }
    var host = document.getElementById('nf-toasts');
    if (!host) {
      host = A.el('div', 'nf-toasts');
      host.id = 'nf-toasts';
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    var item = A.el('div', 'nf-toast' + (opts.error ? ' is-error' : ''));
    item.setAttribute('role', opts.error ? 'alert' : 'status');
    item.appendChild(A.el('span', 'nf-toast-msg', message));
    var timer = null;
    function close() {
      if (!item.isConnected) {
        return;
      }
      clearTimeout(timer);
      item.remove();
      if (host && !host.children.length && host.isConnected) {
        host.remove();
      }
    }
    if (opts.actionLabel && typeof opts.onAction === 'function') {
      var act = A.el('button', 'nf-toast-action', opts.actionLabel);
      act.type = 'button';
      act.addEventListener('click', function () {
        close();
        try {
          opts.onAction();
        } catch (e) { /* action only updates UI */ }
      });
      item.appendChild(act);
    }
    var x = A.el('button', 'nf-toast-close');
    x.type = 'button';
    x.setAttribute('aria-label', A.t ? A.t('hrClose') : 'Close');
    x.appendChild(A.icon('close'));
    x.addEventListener('click', close);
    item.appendChild(x);
    host.appendChild(item);
    if (opts.duration !== 0) {
      timer = setTimeout(close, opts.duration == null ? (opts.actionLabel ? 8000 : 4000) : opts.duration);
    }
    return { close: close, node: item };
  }

  if (typeof A.toast !== 'function' && typeof A.notify !== 'function') {
    A.toast = localToast;
  }
  A.nfToast = function (message, opts) {
    if (typeof A.toast === 'function' && A.toast !== localToast) {
      try {
        return A.toast(message, opts);
      } catch (e) { /* fall back below */ }
    }
    if (typeof A.notify === 'function') {
      try {
        return A.notify(message, opts);
      } catch (e) { /* fall back below */ }
    }
    return localToast(message, opts);
  };

  function uid() {
    return A.api().getCurrentUserId();
  }

  function items(query) {
    if (calls >= MAX_CALLS) {
      return Promise.resolve({ Items: [] });
    }
    calls++;
    var q = Object.assign({ Recursive: true, Fields: FIELDS, EnableImageTypes: IMAGES, ImageTypeLimit: 1, EnableTotalRecordCount: false }, query);
    return A.api().getItems(uid(), q);
  }

  function json(path, query) {
    if (calls >= MAX_CALLS) {
      return Promise.resolve({ Items: [] });
    }
    calls++;
    var c = A.api();
    return c.getJSON(c.getUrl(path, query));
  }

  function activeTab() {
    var page = document.querySelector('.homePage:not(.hide)');
    if (!page || page.offsetParent === null) {
      return null;
    }
    var tab = page.querySelector('.tabContent.is-active') || page;
    var sections = tab.querySelector('.homeSectionsContainer');
    return sections ? { page: page, tab: tab, sections: sections } : null;
  }

  /* ---------------- date helpers ---------------- */
  function pad2(n) {
    n = Number(n) || 0;
    return (n < 10 ? '0' : '') + n;
  }

  function ymd(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function parseDay(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    if (!m) {
      return null;
    }
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }

  function dayDiff(value) {
    var d = parseDay(value);
    if (!d) {
      return null;
    }
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((d.getTime() - today.getTime()) / 86400000);
  }

  function dateLocale() {
    if (typeof A.lang === 'function') {
      try {
        return A.lang();
      } catch (e) { /* fall through */ }
    }
    return document.documentElement.lang || undefined;
  }

  function shortDate(value) {
    var d = parseDay(value);
    if (!d) {
      return String(value || '');
    }
    var opts = { day: 'numeric', month: 'short' };
    // "16 Jan" is clear in December: the year only for far away dates.
    if (Math.abs(dayDiff(value)) > 300) {
      opts.year = 'numeric';
    }
    try {
      return d.toLocaleDateString(dateLocale(), opts);
    } catch (e) {
      return ymd(d);
    }
  }

  function longDate(value) {
    var d = parseDay(value);
    if (!d) {
      return String(value || '');
    }
    try {
      return d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return ymd(d);
    }
  }

  function datePillLabel(value) {
    var diff = dayDiff(value);
    if (diff === 0) {
      return A.t('hrToday');
    }
    if (diff === 1) {
      return A.t('hrTomorrow');
    }
    return shortDate(value);
  }

  function epCode(season, episode) {
    return 'S' + pad2(season) + 'E' + pad2(episode);
  }

  /* ---------------- cards ---------------- */

  /* 16:9 art: a clean backdrop (the title logo is drawn on top), else a
     thumb, which usually has the title baked in, so no logo then. */
  function artOf(item) {
    var t = item.ImageTags || {};
    /* Portrait posters first (title is part of the artwork). Episodes use
       their series poster. */
    if (item.Type !== 'Episode' && t.Primary) {
      return { url: A.imageUrl(item.Id, 'Primary', t.Primary, 360), baked: true, poster: true };
    }
    if (item.Type === 'Episode' && item.SeriesId && item.SeriesPrimaryImageTag) {
      return { url: A.imageUrl(item.SeriesId, 'Primary', item.SeriesPrimaryImageTag, 360), baked: true, poster: true };
    }
    if (item.Type === 'Episode' && t.Primary) {
      return { url: A.imageUrl(item.Id, 'Primary', t.Primary, 480), baked: false };
    }
    if (item.BackdropImageTags && item.BackdropImageTags[0]) {
      return { url: A.imageUrl(item.Id, 'Backdrop', item.BackdropImageTags[0], 480), baked: false };
    }
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags[0]) {
      return { url: A.imageUrl(item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0], 480), baked: false };
    }
    if (t.Thumb) {
      return { url: A.imageUrl(item.Id, 'Thumb', t.Thumb, 480), baked: true };
    }
    if (item.ParentThumbItemId && item.ParentThumbImageTag) {
      return { url: A.imageUrl(item.ParentThumbItemId, 'Thumb', item.ParentThumbImageTag, 480), baked: true };
    }
    return { url: null, baked: false };
  }

  function episodeCode(item) {
    return A.t('hrEp', item.ParentIndexNumber || 0).replace('{1}', item.IndexNumber || 0);
  }

  function card(item, opts) {
    opts = opts || {};
    var wrap = A.el('div', 'nf-card-wrap');
    var a = A.el('a', 'card nf-card focusable');
    a.href = A.detailsHref(item);
    a.setAttribute('data-id', item.Id);
    a.setAttribute('data-type', item.Type);
    a.setAttribute('data-serverid', item.ServerId || A.api().serverId());
    a._item = item;
    var scal = A.el('div', 'cardScalable nf-card-art');
    var art = artOf(item);
    if (art.url) {
      scal.style.backgroundImage = 'url("' + art.url + '")';
    }
    if (item.UserData && item.UserData.Played && item.Type !== 'Episode') {
      scal.appendChild(A.played());
    } else if (item.Type === 'Series' && item.UserData && item.UserData.UnplayedItemCount > 0) {
      /* Series: episodes left to watch, same bubble as library grids */
      scal.appendChild(A.el('div', 'countIndicator indicator nf-count', item.UserData.UnplayedItemCount > 99 ? '99+' : String(item.UserData.UnplayedItemCount)));
    } else if (A.cfg.UnwatchedDots && (item.Type === 'Movie' || item.Type === 'Episode') && item.UserData && !item.UserData.Played
      && !item.UserData.PlaybackPositionTicks) {
      scal.appendChild(A.el('span', 'amb-unwatched-dot'));
    }
    var titleLabel = item.Type === 'Episode' ? (item.SeriesName || item.Name) : item.Name;
    if (art.baked) {
      scal.classList.add('nf-baked');
    } else {
      scal.appendChild(A.el('span', 'nf-card-title', titleLabel));
    }
    remember(item);
    // Every new title gets its ribbon; already watched: the check badge
    // says more than "new".
    var watchedAlready = !!(item.UserData && item.UserData.Played);
    if (isNew(item.Id) && !watchedAlready && !opts.progress && !opts.noRibbon) {
      var ribbonKey = newKinds.get(item.Id) || (item.Type === 'Episode' ? 'hrNewEp' : 'hrNew');
      scal.appendChild(A.el('span', 'nf-ribbon', A.t(ribbonKey)));
    }
    var ud = item.UserData || {};
    a.appendChild(scal);
    var leftTxt = '';
    if (opts.progress && ud.PlayedPercentage) {
      var bar = A.el('div', 'nf-progress');
      var fill = A.el('div', 'nf-progress-fill');
      fill.style.width = Math.max(2, Math.min(100, ud.PlayedPercentage)) + '%';
      bar.appendChild(fill);
      a.appendChild(bar);
      if (item.RunTimeTicks && ud.PlaybackPositionTicks) {
        var minsLeft = Math.max(1, Math.round((item.RunTimeTicks - ud.PlaybackPositionTicks) / 600000000));
        leftTxt = A.t('left', minsLeft + ' ' + A.t('min'));
      } else if (item.Type === 'Episode') {
        leftTxt = episodeCode(item);
      }
    } else if (opts.progress && item.Type === 'Episode') {
      leftTxt = episodeCode(item);
    }
    if (leftTxt) {
      a.appendChild(A.el('div', 'nf-card-sub', leftTxt));
    }
    /* Accessible name: every episode of a show is distinguishable, and the
       progress / watched state is spoken instead of being colour only. */
    var ariaParts = [];
    if (item.Type === 'Episode') {
      var series = item.SeriesName || item.Name || '';
      var code = episodeCode(item);
      var seg = (series + (code ? ' ' + code : '')).trim();
      if (item.Name && item.Name !== series) {
        seg += ' \u2014 ' + item.Name;
      }
      if (seg) {
        ariaParts.push(seg);
      }
    } else if (item.Name) {
      ariaParts.push(item.Name);
    }
    if (leftTxt) {
      ariaParts.push(leftTxt);
    }
    if (watchedAlready) {
      ariaParts.push(A.t('hrWatched'));
    }
    a.setAttribute('aria-label', ariaParts.join(' \u00b7 ') || titleLabel || '');
    wrap.appendChild(a);
    wrap._cardLink = a;
    if (opts.progress && ud.PlayedPercentage) {
      // X is a sibling of the link (no button nested in an anchor), with a
      // 44px hit area positioned over the card by CSS.
      var rm = A.el('button', 'nf-card-remove');
      rm.type = 'button';
      rm.title = A.t('hrRemove');
      rm.setAttribute('aria-label', rm.title);
      rm.appendChild(A.icon('close'));
      rm.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        removeFromContinue(item.Id, a, item);
      });
      wrap.appendChild(rm);
    }
    return wrap;
  }

  /* Coming soon: an episode air-date card built from a calendar event,
     not from a full Jellyfin item (poster as art, dark gradient, date pill). */
  function comingCard(ev) {
    var sid = ev.SeriesId || '';
    var serverId = ev.ServerId || (A.api() && A.api().serverId()) || '';
    var wrap = A.el('div', 'nf-card-wrap');
    var a = A.el('a', 'card nf-card nf-coming-card focusable');
    a.href = A.detailsHref({ Id: sid, ServerId: serverId });
    a.setAttribute('data-id', sid);
    a.setAttribute('data-type', 'Series');
    a.setAttribute('data-serverid', serverId);
    // Enough of an item for the TV layout to show the series above the rows.
    a._item = { Id: sid, ServerId: serverId, Type: 'Series', Name: ev.SeriesName || '' };
    var art = A.el('div', 'cardScalable nf-card-art nf-coming-art');
    if (sid && ev.SeriesPrimaryImageTag) {
      var url = A.imageUrl(sid, 'Primary', ev.SeriesPrimaryImageTag, 480);
      if (url) {
        art.style.backgroundImage = 'url("' + url + '")';
      }
    }
    var dateLabel = datePillLabel(ev.Date);
    var pill = A.el('span', 'nf-coming-date');
    pill.appendChild(A.icon('event'));
    pill.appendChild(A.el('span', null, dateLabel));
    art.appendChild(pill);
    var series = ev.SeriesName || '';
    var code = epCode(ev.SeasonNumber, ev.EpisodeNumber);
    var epName = ev.EpisodeName && ev.EpisodeName !== 'TBA' ? ev.EpisodeName : A.t('hrTba');
    var info = A.el('div', 'nf-coming-info');
    info.appendChild(A.el('div', 'nf-coming-series', series || '\u00a0'));
    info.appendChild(A.el('div', 'nf-coming-ep', code + ' \u00b7 ' + epName));
    art.appendChild(info);
    a.appendChild(art);
    var aria = [series, dateLabel, code, epName].filter(Boolean).join(' \u00b7 ');
    a.setAttribute('aria-label', aria);
    a.title = aria;
    wrap.appendChild(a);
    wrap._cardLink = a;
    return wrap;
  }

  function openCalendar() {
    if (typeof A.openCalendar === 'function') {
      try {
        A.openCalendar();
      } catch (err) { /* panel handles its own errors */ }
    }
  }

  /* TV: the remote only walks the cards of a row, so "See all" is its last
     card there. */
  function seeAllCard() {
    var wrap = A.el('div', 'nf-card-wrap');
    var b = A.el('button', 'card nf-card nf-coming-more focusable');
    b.type = 'button';
    var art = A.el('span', 'cardScalable nf-card-art');
    art.appendChild(A.icon('event'));
    art.appendChild(A.el('span', 'nf-coming-more-label', A.t('hrSeeAll')));
    b.appendChild(art);
    b.addEventListener('click', openCalendar);
    wrap.appendChild(b);
    wrap._cardLink = b;
    return wrap;
  }

  function addComingAction(sec) {
    var head = sec && sec.querySelector ? sec.querySelector('.nf-row-head') : null;
    if (!head || head.querySelector('.nf-coming-all')) {
      return;
    }
    var btn = A.el('button', 'nf-coming-all focusable', A.t('hrSeeAll'));
    btn.type = 'button';
    btn.hidden = typeof A.openCalendar !== 'function';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      openCalendar();
    });
    var dots = head.querySelector('.nf-row-pages');
    head.insertBefore(btn, dots || null);
  }

  function syncComingActions() {
    var show = typeof A.openCalendar === 'function';
    document.querySelectorAll('.nf-coming-all').forEach(function (btn) {
      btn.hidden = !show;
    });
  }

  /* ---------------- row with paging arrows ---------------- */

  var pagingRegistry = new Set();

  function prunePaging() {
    Array.prototype.slice.call(pagingRegistry).forEach(function (rec) {
      if (!rec.sec || !rec.sec.isConnected) {
        try { disposeRow(rec.sec); } catch (e) { /* already disposed */ }
      }
    });
  }

  /* ---------------- failed requests ----------------
     A request lost to the network or to a server error is tried again: a few
     times with growing delays, then only when the connection comes back, on
     the next visit or on "Try again". Nothing runs while the home page is
     not on screen. */
  var RETRY_MAX = 5;
  var retries = new Set();

  function transient(err) {
    var status = err && Number(err.status);
    return !status || status >= 500 || status === 408 || status === 429;
  }

  function makeRetry(owner, run, onGiveUp) {
    return { owner: owner, run: run, onGiveUp: onGiveUp, fails: 0, timer: null, gaveUp: false };
  }

  function dropRetry(task) {
    if (task) {
      clearTimeout(task.timer);
      task.timer = null;
      retries.delete(task);
    }
  }

  function runRetry(task) {
    clearTimeout(task.timer);
    task.timer = null;
    if (task.owner._ambDisposed || !task.owner.isConnected) {
      retries.delete(task);
      return;
    }
    // Left waiting: resumeRetries() picks it up when home is shown again.
    if (!onHome() || document.hidden) {
      return;
    }
    retries.delete(task);
    calls = 0;
    task.run();
  }

  function scheduleRetry(task) {
    clearTimeout(task.timer);
    task.timer = null;
    retries.add(task);
    if (navigator.onLine === false) {
      return;
    }
    task.fails++;
    if (task.fails > RETRY_MAX) {
      task.gaveUp = true;
      if (task.onGiveUp) {
        task.onGiveUp();
      }
      return;
    }
    task.timer = setTimeout(function () {
      runRetry(task);
    }, Math.min(30000, 2000 * Math.pow(2, task.fails - 1)));
  }

  function resumeRetries(fresh) {
    Array.from(retries).forEach(function (task) {
      if (fresh) {
        task.fails = 0;
        task.gaveUp = false;
      }
      if (fresh || (!task.timer && !task.gaveUp && navigator.onLine !== false)) {
        runRetry(task);
      }
    });
  }

  function pauseRetries() {
    retries.forEach(function (task) {
      clearTimeout(task.timer);
      task.timer = null;
    });
  }

  window.addEventListener('online', function () {
    resumeRetries(true);
  });

  /* Every listener/timer created for one row is released by disposeRow():
     removed rows must not keep a window resize listener, an observer entry
     or a running glide animation alive. */
  function disposeRow(node) {
    if (!node || node._ambDisposed) {
      return;
    }
    node._ambDisposed = true;
    dropRetry(node._ambRetry);
    try {
      if (node._ambIoUnobserve) {
        node._ambIoUnobserve();
        node._ambIoUnobserve = null;
      }
    } catch (e) { /* observer already gone */ }
    try {
      if (node._ambPagingDispose) {
        node._ambPagingDispose();
        node._ambPagingDispose = null;
      }
    } catch (e) { /* already disposed */ }
    try {
      if (node._ambDispose) {
        node._ambDispose();
        node._ambDispose = null;
      }
    } catch (e) { /* already disposed */ }
    if (node._ambTimers && node._ambTimers.length) {
      node._ambTimers.forEach(function (t) { clearTimeout(t); });
      node._ambTimers = [];
    }
  }

  function removeRow(sec) {
    if (!sec) {
      return;
    }
    disposeRow(sec);
    if (sec.parentNode) {
      sec.remove();
    }
  }

  /* Paging arrows, page dots, Shift+wheel for a horizontal track that sits
     in a .nf-row-wrap. Shared by the rows built here, the Top 10 row and
     Seerr rows. Returns the paint function (updates dots, has-prev /
     has-next and exposes .dispose()). */
  function attachPaging(sec, track, dots) {
    var prev = A.el('button', 'nf-row-arrow nf-prev');
    prev.type = 'button';
    prev.disabled = true;
    prev.tabIndex = -1;
    prev.setAttribute('aria-label', tr('prev', 'Previous'));
    prev.appendChild(A.icon('chevron_left'));
    var next = A.el('button', 'nf-row-arrow nf-next');
    next.type = 'button';
    next.disabled = true;
    next.tabIndex = -1;
    next.setAttribute('aria-label', tr('next', 'Next'));
    next.appendChild(A.icon('chevron_right'));
    track.parentNode.insertBefore(prev, track);
    track.parentNode.insertBefore(next, track.nextSibling);

    var gone = false;
    var rafPaint = null;
    var anim = null;
    var snapTimer = null;

    // One page = the visible cards: the track width minus its gutters,
    // plus one gap so the next page starts exactly on a card.
    function pageWidth() {
      var cs = window.getComputedStyle(track);
      var inner = track.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return Math.max(1, inner + (parseFloat(cs.columnGap) || 0));
    }
    // Netflix paging: the last card shown (even cut) becomes the first one,
    // and back. Eased glide with the snap off while it runs, so the browser
    // does not fight the animation.
    function cardsOf() {
      var inner = track.querySelector(':scope > .itemsContainer');
      var list = inner ? inner.children : track.children;
      return Array.prototype.filter.call(list, function (c) {
        return c.offsetWidth > 0;
      });
    }
    function targetFor(dir) {
      var max = track.scrollWidth - track.clientWidth;
      var tl = track.getBoundingClientRect().left;
      var S = track.scrollLeft;
      // card x in scroll coordinates
      var pos = cardsOf().map(function (c) {
        var r = c.getBoundingClientRect();
        return { l: r.left - tl + S, r: r.right - tl + S };
      });
      if (!pos.length) {
        return Math.max(0, Math.min(max, S + dir * pageWidth()));
      }
      // Gutters measured from the cards themselves: the padding may sit on
      // the track (home rows) or on an inner container (Seerr rows).
      var padL = Math.max(0, pos[0].l);
      var padR = Math.max(0, track.scrollWidth - pos[pos.length - 1].r);
      var viewL = S + padL;
      var viewR = S + track.clientWidth - padR;
      var i;
      if (dir > 0) {
        // the last card shown (fully or cut) becomes the first one
        var last = -1;
        for (i = 0; i < pos.length; i++) {
          if (pos[i].l < viewR - 1) {
            last = i;
          }
        }
        if (last <= 0) {
          return Math.min(max, S + pageWidth());
        }
        return Math.min(max, pos[last].l - padL);
      }
      // back: the first card shown (even cut) becomes the last one
      var first = 0;
      for (i = 0; i < pos.length; i++) {
        if (pos[i].r > viewL + 1) { first = i; break; }
      }
      // the first card shown becomes the last one
      var want = pos[first].r - (track.clientWidth - padR);
      for (i = 0; i < pos.length; i++) {
        if (pos[i].l - padL >= want - 1) {
          return Math.max(0, Math.min(max, pos[i].l - padL));
        }
      }
      return 0;
    }
    function stopGlide(restoreSnap) {
      if (anim !== null) {
        window.cancelAnimationFrame(anim);
        anim = null;
      }
      if (snapTimer !== null) {
        clearTimeout(snapTimer);
        snapTimer = null;
      }
      track.classList.remove('is-gliding');
      if (restoreSnap) {
        track.style.scrollSnapType = '';
      }
    }
    function glide(to) {
      if (gone || !track.isConnected) {
        return;
      }
      if (A.reducedMotion) {
        track.scrollLeft = to;
        return;
      }
      if (anim !== null) {
        window.cancelAnimationFrame(anim);
        anim = null;
      }
      var from = track.scrollLeft;
      var dist = to - from;
      if (Math.abs(dist) < 1) {
        return;
      }
      var dur = Math.min(900, Math.max(520, Math.abs(dist) * 0.55));
      var t0 = null;
      track.style.scrollSnapType = 'none';
      track.classList.add('is-gliding');
      function step(ts) {
        if (gone || !track.isConnected) {
          stopGlide(true);
          return;
        }
        if (t0 === null) {
          t0 = ts;
        }
        var k = Math.min(1, (ts - t0) / dur);
        // easeInOutCubic
        var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        track.scrollLeft = from + dist * e;
        if (k < 1) {
          anim = window.requestAnimationFrame(step);
        } else {
          anim = null;
          track.classList.remove('is-gliding');
          snapTimer = window.setTimeout(function () {
            snapTimer = null;
            if (anim === null && !gone && track.isConnected) {
              track.style.scrollSnapType = '';
            }
          }, 60);
        }
      }
      anim = window.requestAnimationFrame(step);
    }
    function page(dir) {
      glide(targetFor(dir));
    }
    function onPrev() {
      page(-1);
    }
    function onNext() {
      page(1);
    }
    prev.addEventListener('click', onPrev);
    next.addEventListener('click', onNext);
    function paint() {
      if (gone) {
        return;
      }
      if (!sec.isConnected || !track.isConnected) {
        disposePaging();
        return;
      }
      var w = pageWidth();
      var total = track.scrollWidth - track.clientWidth;
      var pages = Math.max(1, Math.ceil(total / w - 0.05) + 1);
      var cur = Math.min(pages - 1, Math.round(track.scrollLeft / w));
      if (dots && dots.childElementCount !== pages) {
        dots.textContent = '';
        for (var k = 0; k < pages && pages > 1; k++) {
          dots.appendChild(A.el('span'));
        }
      }
      Array.prototype.forEach.call(dots ? dots.children : [], function (d, k) {
        d.classList.toggle('is-on', k === cur);
      });
      var hasPrev = track.scrollLeft > 4;
      var hasNext = track.scrollLeft < total - 4;
      sec.classList.toggle('has-prev', hasPrev);
      sec.classList.toggle('has-next', hasNext);
      prev.disabled = !hasPrev;
      next.disabled = !hasNext;
      prev.tabIndex = hasPrev ? 0 : -1;
      next.tabIndex = hasNext ? 0 : -1;
    }
    // Mouse wheel: Shift+wheel or a sideways trackpad swipe scrolls the row.
    function onWheel(e) {
      if (gone) {
        return;
      }
      var dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (!dx || Math.abs(dx) < Math.abs(e.shiftKey ? 0 : e.deltaY)) {
        return;
      }
      var total = track.scrollWidth - track.clientWidth;
      if ((dx < 0 && track.scrollLeft <= 0) || (dx > 0 && track.scrollLeft >= total - 1)) {
        return;
      }
      e.preventDefault();
      track.scrollLeft += dx;
    }
    // Coalesce scroll events into one paint per frame.
    function onScroll() {
      if (gone || rafPaint !== null) {
        return;
      }
      rafPaint = window.requestAnimationFrame(function () {
        rafPaint = null;
        paint();
      });
    }
    track.addEventListener('wheel', onWheel, { passive: false });
    track.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', paint);

    function disposePaging() {
      if (gone) {
        return;
      }
      gone = true;
      if (rafPaint !== null) {
        window.cancelAnimationFrame(rafPaint);
        rafPaint = null;
      }
      stopGlide(false);
      window.removeEventListener('resize', paint);
      prev.removeEventListener('click', onPrev);
      next.removeEventListener('click', onNext);
      track.removeEventListener('wheel', onWheel);
      track.removeEventListener('scroll', onScroll);
      pagingRegistry.delete(record);
    }
    var record = { sec: sec, dispose: disposePaging };
    pagingRegistry.add(record);
    var prevDispose = sec._ambPagingDispose;
    sec._ambPagingDispose = function () {
      disposePaging();
      if (typeof prevDispose === 'function') {
        prevDispose();
      }
    };
    paint.dispose = disposePaging;
    return paint;
  }

  function makeRow(key, title, loader, opts) {
    opts = opts || {};
    var sec = A.el('section', 'nf-row is-loading');
    sec.setAttribute('data-row', key);
    var head = A.el('div', 'nf-row-head');
    var h = A.el('h2', 'nf-row-title', title || '\u00a0');
    head.appendChild(h);
    var dots = A.el('div', 'nf-row-pages');
    head.appendChild(dots);
    sec.appendChild(head);
    var wrap = A.el('div', 'nf-row-wrap');
    var track = A.el('div', 'nf-row-track');
    for (var i = 0; i < 7; i++) {
      track.appendChild(A.el('div', 'nf-card nf-skel amb-skeleton'));
    }
    wrap.appendChild(track);
    sec.appendChild(wrap);
    var paint = attachPaging(sec, track, dots);

    var failBox = null;
    function clearFail() {
      if (!failBox) {
        return;
      }
      var hadFocus = failBox.contains(document.activeElement);
      failBox.remove();
      failBox = null;
      wrap.hidden = false;
      if (hadFocus) {
        focusNode(h);
      }
    }
    sec._ambRetry = makeRetry(sec, function () {
      clearFail();
      sec._ambStarted = null;
      sec._ambLoad();
    }, function () {
      if (failBox) {
        return;
      }
      if (!h.textContent.trim()) {
        h.textContent = opts.fallbackTitle || '';
      }
      failBox = A.el('div', 'nf-row-fail');
      failBox.appendChild(A.el('span', null, A.t('hrRowFail')));
      var again = A.el('button', 'nf-row-fail-btn', A.t('hrRetry'));
      again.type = 'button';
      again.addEventListener('click', function () {
        resumeRetries(true);
      });
      failBox.appendChild(again);
      wrap.hidden = true;
      sec.appendChild(failBox);
    });

    sec._ambLoad = function () {
      if (sec._ambDisposed) {
        return Promise.resolve('empty');
      }
      if (sec._ambStarted) {
        return sec._ambStarted;
      }
      var p;
      try {
        p = loader();
      } catch (e) {
        p = Promise.reject(e);
      }
      sec._ambStarted = Promise.resolve(p).then(function (res) {
        if (sec._ambDisposed || !sec.isConnected) {
          return 'empty';
        }
        var list = (res && res.items) || [];
        if (list.length < ((res && res.min) || MIN_ITEMS)) {
          removeRow(sec);
          return 'empty';
        }
        if (res.title) {
          h.textContent = res.title;
        }
        track.textContent = '';
        var seen = {};
        list.forEach(function (it) {
          var key = it.Id != null ? String(it.Id) : [it.SeriesId, it.Date, it.SeasonNumber, it.EpisodeNumber].join('|');
          if (!seen[key]) {
            seen[key] = 1;
            var node = typeof opts.renderItem === 'function' ? opts.renderItem(it) : card(it, opts);
            if (node) {
              track.appendChild(node);
            }
          }
        });
        if (typeof opts.lastCard === 'function') {
          track.appendChild(opts.lastCard());
        }
        sec.classList.remove('is-loading');
        sec.hidden = false;
        paint();
        if (typeof A.applyNextBadges === 'function') {
          A.applyNextBadges(sec);
        }
        A.schedule();
        return 'ok';
      }).catch(function (err) {
        if (!sec._ambDisposed) {
          if (transient(err)) {
            // The remote only walks cards: a row without any would block it.
            sec.hidden = A.isTv();
            scheduleRetry(sec._ambRetry);
          } else {
            removeRow(sec);
          }
        }
        return 'error';
      });
      return sec._ambStarted;
    };
    sec._ambPaint = paint;
    return sec;
  }

  function focusNeighbor(link) {
    var row = link.closest('.nf-row');
    var list = row ? Array.prototype.slice.call(row.querySelectorAll('.nf-row-track .nf-card:not(.nf-skel):not(.is-leaving)')) : [];
    var idx = list.indexOf(link);
    if (idx >= 0) {
      if (list[idx + 1]) {
        return list[idx + 1];
      }
      if (list[idx - 1]) {
        return list[idx - 1];
      }
    }
    if (row) {
      var parent = row.parentNode;
      if (parent) {
        var siblings = Array.prototype.slice.call(parent.children);
        var ri = siblings.indexOf(row);
        var order = siblings.slice(ri + 1).concat(siblings.slice(0, ri).reverse());
        for (var i = 0; i < order.length; i++) {
          var s = order[i];
          if (!s || s.hidden || !s.matches) {
            continue;
          }
          if (s.matches('.nf-row, .amb-top10')) {
            var heading = s.querySelector('.nf-row-title, .amb-top10-title');
            if (heading) {
              return heading;
            }
            var cardNode = s.querySelector('.nf-card:not(.nf-skel), .amb-top10-item');
            if (cardNode) {
              return cardNode;
            }
          }
        }
      }
      var own = row.querySelector('.nf-row-title');
      if (own) {
        return own;
      }
    }
    return null;
  }

  function focusNode(node) {
    if (!node || !node.isConnected) {
      return false;
    }
    if (/^H[1-6]$/.test(node.tagName || '')) {
      node.setAttribute('tabindex', '-1');
    }
    try {
      node.focus({ preventScroll: false });
    } catch (e) {
      try { node.focus(); } catch (e2) { return false; }
    }
    return document.activeElement === node;
  }

  function dropCard(cardNode, opts) {
    opts = opts || {};
    var link = cardNode && cardNode.closest ? (cardNode.closest('.nf-card') || cardNode) : cardNode;
    if (!link) {
      return;
    }
    var wrap = link.closest('.nf-card-wrap') || link;
    var sec = link.closest('.nf-row');
    var hadFocus = wrap.contains(document.activeElement) || document.activeElement === wrap;
    var target = (hadFocus || opts.focus) ? focusNeighbor(link) : null;
    wrap.classList.add('is-leaving');
    link.classList.add('is-leaving');
    setTimeout(function () {
      wrap.remove();
      var rowGone = false;
      if (sec && !sec.querySelector('.nf-card:not(.nf-skel):not(.is-leaving)')) {
        removeRow(sec);
        rowGone = true;
      }
      if (target && target.isConnected && !(rowGone && sec && sec.contains(target))) {
        focusNode(target);
      } else if (rowGone && (opts.focus || hadFocus)) {
        var fallback = document.querySelector('.amb-hero-slide.is-active .amb-hero-actions a, .amb-hero-slide.is-active .amb-hero-actions button, .nf-row-title, .amb-top10-title');
        if (fallback) {
          focusNode(fallback);
        }
      }
    }, A.reducedMotion ? 0 : 220);
  }

  function refreshResume() {
    if (typeof A.changed === 'function') {
      try {
        A.changed('playback');
        return;
      } catch (e) { /* fall through */ }
    }
    document.dispatchEvent(new CustomEvent('jellyflix:stale', { detail: { reason: 'playback' } }));
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  }

  function removeFromContinue(id, cardNode, item) {
    var c = A.api();
    if (!c) {
      A.nfToast(A.t('hrRemoveFail'), { error: true });
      return Promise.resolve(false);
    }
    var card = cardNode && cardNode.closest ? (cardNode.closest('.nf-card') || cardNode) : cardNode;
    if (!item && card && card._item) {
      item = card._item;
    }
    var wrap = card && card.closest ? card.closest('.nf-card-wrap') : null;
    var rm = wrap ? wrap.querySelector('.nf-card-remove') : null;
    var prevTicks = item && item.UserData ? (item.UserData.PlaybackPositionTicks || 0) : 0;
    var url = c.getUrl('UserItems/' + id + '/UserData', { userId: uid() });
    function write(ticks) {
      return c.ajax({
        type: 'POST',
        url: url,
        data: JSON.stringify({ PlaybackPositionTicks: ticks }),
        contentType: 'application/json'
      });
    }
    if (rm) {
      rm.disabled = true;
      rm.setAttribute('aria-busy', 'true');
    }
    return write(0).then(function () {
      if (item) {
        if (!item.UserData) {
          item.UserData = {};
        }
        item.UserData.PlaybackPositionTicks = 0;
      }
      A.forgetItem(id);
      if (card && card.isConnected) {
        dropCard(card, { focus: true });
      }
      A.nfToast(A.t('hrRemoved'), {
        actionLabel: A.t('hrUndo'),
        duration: 8000,
        onAction: function () {
          write(prevTicks).then(function () {
            if (item) {
              if (!item.UserData) {
                item.UserData = {};
              }
              item.UserData.PlaybackPositionTicks = prevTicks;
            }
            A.forgetItem(id);
            refreshResume();
            A.nfToast(A.t('hrRestored'), { duration: 3000 });
          }, function () {
            A.nfToast(A.t('hrRestoreFail'), { error: true });
          });
        }
      });
      return true;
    }, function () {
      if (rm && rm.isConnected) {
        rm.disabled = false;
        rm.removeAttribute('aria-busy');
      }
      A.nfToast(A.t('hrRemoveFail'), { error: true });
      return false;
    });
  }

  A.removeFromContinue = function (id) {
    var cardNode = document.querySelector('.nf-row[data-row="continue"] .nf-card[data-id="' + id + '"]');
    return removeFromContinue(id, cardNode, cardNode && cardNode._item);
  };

  // Marked as watched elsewhere (hover card): it leaves Continue Watching.
  document.addEventListener('jellyflix:played', function (e) {
    var d = e.detail || {};
    Array.prototype.forEach.call(document.querySelectorAll('.nf-card[data-id="' + d.id + '"] .nf-card-art, .amb-top10-item[data-id="' + d.id + '"] .amb-top10-poster'), function (art) {
      var b = art.querySelector('.amb-played');
      var cnt = art.querySelector('.nf-count');
      if (d.played && cnt) { cnt.remove(); }
      if (d.played && !b) {
        art.appendChild(A.played());
      } else if (!d.played && b) {
        b.remove();
      }
    });
  });
  /* New episode counts after a series changed (preview watched button):
     home cards follow the home rule (started series only), library cards
     the native one (any series with unwatched episodes). */
  document.addEventListener('jellyflix:counts', function (e) {
    var d = e.detail || {};
    var txt = d.unplayed > 99 ? '99+' : String(d.unplayed);
    document.querySelectorAll('.nf-card[data-id="' + d.id + '"] .nf-card-art').forEach(function (art) {
      var b = art.querySelector('.nf-count');
      var want = !d.played && d.unplayed > 0;
      if (want && !b) { b = A.el('div', 'countIndicator indicator nf-count'); art.appendChild(b); }
      if (want) { b.textContent = txt; } else if (b) { b.remove(); }
    });
    document.querySelectorAll('.card[data-id="' + d.id + '"]:not(.nf-card) .cardScalable').forEach(function (sc) {
      var b = sc.querySelector('.countIndicator');
      var want = !d.played && d.unplayed > 0;
      if (want && !b) {
        b = A.el('div', 'countIndicator indicator amb-count-own');
        (sc.querySelector('.cardIndicators') || sc).appendChild(b);
      }
      if (want) { b.textContent = txt; } else if (b) { b.remove(); }
      var card = sc.closest('.card');
      if (card) { card.classList.toggle('amb-count-wide', want && txt === '99+'); }
    });
  });

  /* Native library cards: Jellyfin redraws them only when its websocket
     says so (late on big series), so mirror the change right away. */
  document.addEventListener('jellyflix:played', function (e) {
    var d = e.detail || {};
    document.querySelectorAll('.card[data-id="' + d.id + '"]:not(.nf-card) .cardScalable').forEach(function (sc) {
      var own = sc.querySelector('.amb-played');
      var nat = sc.querySelector('.playedIndicator');
      var cnt = sc.querySelector('.countIndicator');
      if (d.played) {
        if (cnt) { cnt.remove(); }
        if (!own && !nat) { sc.appendChild(A.played()); }
      } else {
        if (own) { own.remove(); }
        if (nat) { nat.remove(); }
      }
    });
  });
  document.addEventListener('jellyflix:played', function (e) {
    var d = e.detail || {};
    if (d.played) {
      document.querySelectorAll('.nf-row[data-row="continue"] .nf-card[data-id="' + d.id + '"]').forEach(dropCard);
    }
    // The next episode takes its place, once the card has faded out.
    setTimeout(function () {
      stale.continue = true;
      A.schedule();
    }, 300);
  });

  /* ---------------- row loaders ---------------- */

  /* Jellyfin's own setting (Display > Max days in Next Up), same default. */
  function nextUpCutoff() {
    var days = NaN;
    try {
      days = parseInt(localStorage.getItem(uid() + '-maxDaysForNextUp'), 10);
    } catch (e) { /* storage blocked */ }
    return new Date(Date.now() - (days >= 0 ? days : 365) * 86400000).toISOString();
  }

  /* The next episode of each started series, last watched series first, each
     with the time (`at`) the series was last played. */
  function loadNextUp() {
    return Promise.all([
      json('Shows/NextUp', { userId: uid(), limit: 24, fields: FIELDS, enableImageTypes: IMAGES, imageTypeLimit: 1, enableTotalRecordCount: false, enableResumable: false, nextUpDateCutoff: nextUpCutoff() }),
      items({ IncludeItemTypes: 'Episode', IsPlayed: true, SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 100, Fields: '', EnableImages: false }).catch(function () {
        return null;
      })
    ]).then(function (res) {
      var at = {};
      ((res[1] && res[1].Items) || []).forEach(function (ep) {
        if (ep.SeriesId && !at[ep.SeriesId]) {
          at[ep.SeriesId] = playedAt(ep);
        }
      });
      return ((res[0] && res[0].Items) || []).map(function (ep) {
        return { item: ep, at: at[ep.SeriesId] || 0 };
      });
    });
  }

  function playedAt(item) {
    return Date.parse((item.UserData && item.UserData.LastPlayedDate) || '') || 0;
  }

  /* Titles in progress and next episodes in one list, last watched first. A
     series with an episode in progress only shows that one. */
  function mergeContinue(resume, next) {
    var started = {};
    resume.forEach(function (it) {
      if (it.SeriesId) {
        started[it.SeriesId] = true;
      }
    });
    var queue = next.filter(function (n) {
      return !started[n.item.SeriesId];
    });
    var out = [];
    resume.forEach(function (it) {
      while (queue.length && queue[0].at > playedAt(it)) {
        out.push(queue.shift().item);
      }
      out.push(it);
    });
    return out.concat(queue.map(function (n) {
      return n.item;
    })).slice(0, 24);
  }

  function loadContinue() {
    var nextError = null;
    var next = loadNextUp().catch(function (err) {
      nextError = err;
      return [];
    });
    return json('UserItems/Resume', { userId: uid(), limit: 16, fields: FIELDS, mediaTypes: 'Video', enableImageTypes: IMAGES, imageTypeLimit: 1, enableTotalRecordCount: false })
      .catch(function () {
        return json('Users/' + uid() + '/Items/Resume', { limit: 16, fields: FIELDS, mediaTypes: 'Video', enableImageTypes: IMAGES, imageTypeLimit: 1 });
      })
      .then(function (r) {
        return next.then(function (eps) {
          return mergeContinue((r && r.Items) || [], eps);
        });
      })
      .then(function (list) {
        if (!list.length && nextError) {
          throw nextError;
        }
        var c = A.api();
        var who = c.getCurrentUser ? c.getCurrentUser().catch(function () {
          return null;
        }) : Promise.resolve(null);
        return who.then(function (u) {
          return { items: list, min: 1, title: u && u.Name ? A.t('hrContinue', u.Name) : A.t('hrContinuePlain') };
        });
      });
  }

  function loadMyList() {
    return items({ IncludeItemTypes: 'Movie,Series', Filters: 'IsFavorite', SortBy: 'DateCreated,SortName', SortOrder: 'Descending', Limit: 24 })
      .then(function (r) {
        return { items: r.Items || [], min: 1 };
      });
  }

  function loadLatest(view) {
    var types = view.CollectionType === 'tvshows' ? 'Series' : 'Movie';
    return items({ ParentId: view.Id, IncludeItemTypes: types, SortBy: types === 'Series' ? 'DateLastContentAdded,DateCreated' : 'DateCreated', SortOrder: 'Descending', Limit: 24 })
      .then(function (r) {
        return { items: wanted(r), min: 1 };
      });
  }

  function loadBecause() {
    return items({ IncludeItemTypes: 'Movie,Episode', Filters: 'IsPlayed', SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 12, EnableImageTypes: 'None' })
      .then(function (r) {
        var seen = {};
        var cands = [];
        (r.Items || []).forEach(function (it) {
          var id = it.Type === 'Episode' ? it.SeriesId : it.Id;
          if (id && !seen[id] && cands.length < 3) {
            seen[id] = 1;
            cands.push({ id: id, name: it.Type === 'Episode' ? it.SeriesName : it.Name });
          }
        });
        function next(i) {
          if (i >= cands.length) {
            return { items: [] };
          }
          return json('Items/' + cands[i].id + '/Similar', { userId: uid(), limit: 16, fields: FIELDS, enableImageTypes: IMAGES, imageTypeLimit: 1 }).then(function (res) {
            var list = wanted(res);
            return list.length >= MIN_ITEMS ? { title: A.t('hrBecause', cands[i].name), items: list } : next(i + 1);
          });
        }
        return next(0);
      });
  }

  /* Suggestions never bring back a title with a thumbs down. */
  function wanted(res) {
    return ((res && res.Items) || []).filter(function (it) {
      return !A.isDisliked(it);
    });
  }

  /* Titles like one the user gave a thumbs up, a different one each visit;
     only what has not been watched. */
  function loadLiked() {
    return items({ IncludeItemTypes: 'Movie,Series', Filters: 'Likes', SortBy: 'Random', Limit: 3, EnableImageTypes: 'None' }).then(function (r) {
      var cands = r.Items || [];
      function next(i) {
        if (i >= cands.length) {
          return { items: [] };
        }
        return json('Items/' + cands[i].Id + '/Similar', { userId: uid(), limit: 24, fields: FIELDS, enableImageTypes: IMAGES, imageTypeLimit: 1 }).then(function (res) {
          var list = wanted(res).filter(function (it) {
            return !(it.UserData && it.UserData.Played);
          }).slice(0, 16);
          return list.length >= MIN_ITEMS ? { title: A.t('hrLiked', cands[i].Name), items: list } : next(i + 1);
        });
      }
      return next(0);
    });
  }

  function loadNewEpisodes() {
    return items({ IncludeItemTypes: 'Episode', SortBy: 'DateCreated', SortOrder: 'Descending', IsPlayed: false, Limit: 60 })
      .then(function (r) {
        var seen = {};
        var out = [];
        wanted(r).forEach(function (ep) {
          var k = ep.SeriesId || ep.Id;
          if (!seen[k] && out.length < 16) {
            seen[k] = 1;
            out.push(ep);
          }
        });
        return { items: out, min: 2 };
      });
  }

  function loadFeatured(tag) {
    return items({ IncludeItemTypes: 'Movie,Series', Tags: tag, SortBy: 'SortName', Limit: 24 }).then(function (r) {
      return { items: wanted(r), min: 1 };
    });
  }

  function loadGenre(name) {
    return items({ IncludeItemTypes: 'Movie,Series', Genres: name, SortBy: 'Random', Limit: 20 })
      .then(function (r) {
        return { items: wanted(r) };
      });
  }

  function loadComing() {
    var start = ymd(new Date());
    return json('Jellyflix/Calendar', { start: start, days: 7, filter: 'following', tzOffset: new Date().getTimezoneOffset() }).then(function (res) {
      var list = Array.isArray(res) ? res : ((res && (res.Items || res.Events)) || []);
      list = list.filter(function (ev) {
        return ev && ev.SeriesId && ev.Date;
      }).sort(function (a, b) {
        return String(a.Date).localeCompare(String(b.Date));
      });
      return { items: list, min: 1 };
    });
  }

  function loadRecipe4k() {
    return items({
      IncludeItemTypes: 'Movie,Series',
      Recursive: true,
      Is4K: true,
      SortBy: 'DateCreated',
      SortOrder: 'Descending',
      Limit: 20,
      ImageTypeLimit: 1,
      Fields: 'Genres,ProductionYear,CommunityRating,OfficialRating'
    }).then(function (r) {
      return { items: wanted(r), min: 1 };
    });
  }

  function loadRecipeHidden() {
    return items({
      IncludeItemTypes: 'Movie,Series',
      Recursive: true,
      MinCommunityRating: 7.5,
      IsPlayed: false,
      SortBy: 'CommunityRating',
      SortOrder: 'Descending',
      Limit: 24,
      ImageTypeLimit: 1,
      Fields: 'Genres,ProductionYear,CommunityRating,OfficialRating'
    }).then(function (r) {
      return { items: wanted(r), min: 1 };
    });
  }

  function loadRecipeShort() {
    return items({
      IncludeItemTypes: 'Movie',
      Recursive: true,
      SortBy: 'Random',
      Limit: 80,
      Fields: 'RunTimeTicks,Genres,ProductionYear,CommunityRating'
    }).then(function (r) {
      var list = wanted(r).filter(function (it) {
        return it.RunTimeTicks > 0 && it.RunTimeTicks <= 6000000000;
      }).slice(0, 20);
      return { items: list, min: 1 };
    });
  }

  function loadRecipeReturning() {
    return items({
      IncludeItemTypes: 'Series',
      Recursive: true,
      Limit: 80,
      Fields: 'Genres,CommunityRating,ProductionYear,Status,DateLastMediaAdded,DateCreated,OfficialRating'
    }).then(function (r) {
      var list = wanted(r).filter(function (it) {
        var status = String(it.Status || '');
        if (/ended/i.test(status)) {
          return false;
        }
        return /continuing|returning/i.test(status) || !status;
      }).sort(function (a, b) {
        var ta = Date.parse(a.DateLastMediaAdded || a.DateCreated) || 0;
        var tb = Date.parse(b.DateLastMediaAdded || b.DateCreated) || 0;
        return tb - ta;
      }).slice(0, 20);
      return { items: list, min: 1 };
    });
  }

  function loadRecipeNewMonth() {
    return items({
      IncludeItemTypes: 'Movie,Series',
      Recursive: true,
      SortBy: 'DateCreated',
      SortOrder: 'Descending',
      Limit: 60,
      Fields: 'DateCreated,Genres,ProductionYear,CommunityRating,OfficialRating'
    }).then(function (r) {
      var cutoff = Date.now() - 30 * 86400000;
      var list = wanted(r).filter(function (it) {
        var t = Date.parse(it.DateCreated);
        return !isNaN(t) && t >= cutoff;
      }).slice(0, 20);
      return { items: list, min: 1 };
    });
  }

  function loadRecipeDv() {
    return items({
      IncludeItemTypes: 'Movie',
      Recursive: true,
      SortBy: 'DateCreated',
      SortOrder: 'Descending',
      Limit: 120,
      ImageTypeLimit: 1,
      Fields: 'PrimaryImageAspectRatio,ProductionYear,DateCreated,DateLastMediaAdded,UserData,RunTimeTicks,SeriesInfo,Genres,CommunityRating,OfficialRating,MediaStreams'
    }).then(function (r) {
      var list = wanted(r).filter(function (it) {
        var streams = it.MediaStreams || [];
        return streams.some(function (s) {
          if (!s || s.Type !== 'Video') { return false; }
          var range = String(s.VideoRangeType || '') + ' ' + String(s.VideoRange || '');
          return /dovi|dolby\s*vision/i.test(range);
        });
      }).slice(0, 20);
      return { items: list, min: 1 };
    });
  }

  function loadRecipeTrending() {
    return json('Jellyflix/Top10').then(function (ids) {
      if (!Array.isArray(ids) || !ids.length) {
        return { items: [], min: 1 };
      }
      var wantedIds = ids.slice(0, 20);
      return items({
        Ids: wantedIds.join(','),
        IncludeItemTypes: 'Movie,Series',
        Limit: wantedIds.length,
        Fields: 'PrimaryImageAspectRatio,ProductionYear,DateCreated,DateLastMediaAdded,UserData,RunTimeTicks,SeriesInfo',
        ImageTypeLimit: 1
      }).then(function (r) {
        var byId = {};
        wanted(r).forEach(function (it) { byId[String(it.Id)] = it; });
        var list = wantedIds.map(function (id) { return byId[String(id)]; }).filter(Boolean);
        return { items: list, min: 1 };
      });
    });
  }

  function loadRecipeAcclaimed() {
    return items({
      IncludeItemTypes: 'Movie,Series',
      Recursive: true,
      MinCommunityRating: 7.5,
      SortBy: 'CommunityRating',
      SortOrder: 'Descending',
      Limit: 20,
      ImageTypeLimit: 1,
      Fields: 'Genres,ProductionYear,CommunityRating,OfficialRating'
    }).then(function (r) {
      return { items: wanted(r), min: 1 };
    });
  }

  /* Optional home row recipes selected in settings (comma-separated keys). */
  var RECIPE_KEYS = ['4k', 'dv', 'hidden', 'short', 'returning', 'newmonth', 'acclaimed', 'trending'];
  var RECIPES = {
    '4k': { title: 'hrRec4k', load: loadRecipe4k },
    dv: { title: 'hrRecDv', load: loadRecipeDv },
    hidden: { title: 'hrRecHidden', load: loadRecipeHidden },
    short: { title: 'hrRecShort', load: loadRecipeShort },
    returning: { title: 'hrRecReturning', load: loadRecipeReturning },
    newmonth: { title: 'hrRecNewMonth', load: loadRecipeNewMonth },
    acclaimed: { title: 'hrRecAcclaimed', load: loadRecipeAcclaimed },
    trending: { title: 'hrRecTrending', load: loadRecipeTrending }
  };

  function recipeKeys(cfg) {
    var out = [];
    String((cfg && cfg.RowRecipes) || '').split(',').forEach(function (raw) {
      var key = raw.trim();
      if (RECIPE_KEYS.indexOf(key) >= 0 && out.indexOf(key) < 0) {
        out.push(key);
      }
    });
    return out;
  }

  function topGenres(n) {
    return items({ IncludeItemTypes: 'Movie,Series', Fields: 'Genres', EnableImageTypes: 'None', Limit: 400 }).then(function (r) {
      var count = {};
      (r.Items || []).forEach(function (it) {
        (it.Genres || []).forEach(function (g) {
          count[g] = (count[g] || 0) + 1;
        });
      });
      return Object.keys(count).filter(function (g) {
        return count[g] >= MIN_ITEMS;
      }).sort(function (a, b) {
        return count[b] - count[a] || a.localeCompare(b);
      }).slice(0, n);
    });
  }

  /* ---------------- seasonal row ----------------
     One themed row while a holiday is near (Halloween all October,
     Christmas all December, ...). Titles come from metadata tags (TMDb
     keywords), with a genre fallback for the broad themes. For a preview,
     localStorage 'jellyflix-season' forces a theme key. */

  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    return new Date(y, month - 1, ((h + l - 7 * m + 114) % 31) + 1);
  }

  function day(y, m, d) {
    return new Date(y, m - 1, d);
  }

  function addDays(date, n) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  var SEASONS = [
    { key: 'christmas', from: function (y) { return day(y, 12, 1); }, to: function (y) { return day(y, 12, 31); },
      tags: ['christmas', 'xmas', 'christmas eve', 'christmas party', 'christmas tree', 'santa claus', 'santa', 'christmas spirit', 'holiday season', 'holiday', 'north pole', 'elf', 'snowman', 'no\u00ebl', 'saving christmas', 'christmas wish', 'letter to santa claus', 'holiday comedy', 'reindeer', 'grinch'],
      title: /no[e\u00eb]l|christmas|xmas|santa|grinch|sapin|scrooge/i },
    { key: 'valentine', from: function (y) { return day(y, 2, 1); }, to: function (y) { return day(y, 2, 14); },
      tags: ['valentine\'s day', 'romantic comedy', 'love at first sight', 'romance', 'true love', 'saint valentin'],
      title: /valentin/i,
      genres: ['Romance'] },
    { key: 'easter', from: function (y) { return addDays(easter(y), -10); }, to: function (y) { return addDays(easter(y), 1); },
      tags: ['easter', 'easter bunny', 'easter egg', 'bunny', 'rabbit', 'p\u00e2ques'] },
    { key: 'summer', from: function (y) { return day(y, 7, 1); }, to: function (y) { return day(y, 8, 31); },
      tags: ['summer', 'summer vacation', 'summer camp', 'beach', 'road trip', 'vacation', 'surfing', '\u00e9t\u00e9'] },
    { key: 'halloween', from: function (y) { return day(y, 10, 1); }, to: function (y) { return day(y, 10, 31); },
      tags: ['halloween', 'haunted house', 'ghost', 'witch', 'zombie', 'vampire', 'werewolf', 'monster', 'trick or treating', 'pumpkin', 'slasher', 'possession'],
      title: /halloween/i,
      genres: ['Horror', 'Horreur', 'Horror Film', 'Terror'] }
  ];

  function currentSeason(now) {
    now = now || new Date();
    var forced = '';
    try {
      forced = window.localStorage.getItem('jellyflix-season') || '';
    } catch (e) {
      forced = '';
    }
    if (forced) {
      return SEASONS.filter(function (s) {
        return s.key === forced;
      })[0] || null;
    }
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var y = now.getFullYear();
    return SEASONS.filter(function (s) {
      return today >= s.from(y).getTime() && today <= s.to(y).getTime();
    })[0] || null;
  }

  /* A single keyword is not enough: TMDb tags Harry Potter or Iron Man 3
     "christmas" because one scene happens then. A title needs two of the
     season's tags, or the holiday in its name; titles from the genre
     fallback (Horror, Romance) always count. */
  function seasonal(season, it) {
    if (season.title && season.title.test(it.Name || '')) {
      return true;
    }
    var want = {};
    season.tags.forEach(function (t) {
      want[t.toLowerCase()] = 1;
    });
    var hits = (it.Tags || []).filter(function (t) {
      return want[String(t).toLowerCase()];
    }).length;
    return hits >= 2;
  }

  function loadSeason(season) {
    var list = [];
    var seen = {};
    function take(r, check) {
      wanted(r).forEach(function (it) {
        if (!seen[it.Id] && (!check || seasonal(season, it))) {
          seen[it.Id] = 1;
          list.push(it);
        }
      });
    }
    var base = { IncludeItemTypes: 'Movie,Series', SortBy: 'Random', Limit: 60 };
    return items(Object.assign({ Tags: season.tags.join('|'), Fields: FIELDS + ',Tags' }, base)).then(function (r) {
      take(r, true);
      if (list.length >= 12 || !season.genres) {
        return null;
      }
      return items(Object.assign({ Genres: season.genres.join('|') }, base, { Limit: 24 })).then(function (g) {
        take(g, false);
      });
    }).then(function () {
      return { items: list.slice(0, 24), min: 3 };
    });
  }

  /* ---------------- build ---------------- */

  function unobserveRow(sec) {
    observedRows.delete(sec);
    try {
      if (io) {
        io.unobserve(sec);
      }
    } catch (e) { /* observer gone */ }
    if (!observedRows.size && io) {
      try {
        io.disconnect();
      } catch (e) { /* already disconnected */ }
      io = null;
    }
  }

  function observeRow(sec) {
    if (!('IntersectionObserver' in window)) {
      sec._ambLoad();
      return;
    }
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            var target = e.target;
            if (target._ambIoUnobserve) {
              target._ambIoUnobserve();
              target._ambIoUnobserve = null;
            }
            if (!target._ambDisposed && target.isConnected && target._ambLoad) {
              target._ambLoad();
            }
          }
        });
      }, { rootMargin: '600px 0px' });
    }
    io.observe(sec);
    observedRows.add(sec);
    sec._ambIoUnobserve = function () {
      unobserveRow(sec);
    };
  }

  function build(ctx, rev, sig) {
    var cfg = A.cfg || {};
    var host = A.el('div', 'amb-rows nf-rows');
    host.setAttribute('data-cfg-rev', rev);
    host._ambCfgSig = sig;
    host._ambBusy = 1;
    ctx.sections.insertAdjacentElement('afterend', host);
    calls = 0;
    /* Row order comes from the RowOrder setting: one hidden slot per row
       kind, and each row is inserted just before its slot, so rows that
       load late (genres) and the core's Top 10 still land in place. */
    var order = rowOrder(cfg);
    order.forEach(function (key) {
      var slot = A.el('i', 'nf-slot');
      slot.hidden = true;
      slot.setAttribute('data-slot', key);
      host.appendChild(slot);
    });
    var add = function (r, key) {
      if (!r) {
        return;
      }
      if (host._ambDisposed || !host.isConnected) {
        disposeRow(r);
        return;
      }
      var slot = host.querySelector(':scope > [data-slot="' + key + '"]');
      host.insertBefore(r, slot);
      observeRow(r);
    };
    /* Rows that follow the user's activity can be rebuilt on their own. */
    host._ambLive = {};
    var live = function (key, make) {
      host._ambLive[key] = make;
      add(make(), key);
    };
    /* One of the lists the rows are made from; asked for again after a
       network or server error. */
    var fetchList = function (ask, done) {
      host._ambBusy++;
      var task = makeRetry(host, function () {
        ask().then(function (list) {
          if (host._ambDisposed || !host.isConnected) {
            return;
          }
          host._ambBusy--;
          done(list);
          syncEmpty(host);
        }).catch(function (err) {
          if (host._ambDisposed || !host.isConnected) {
            return;
          }
          if (transient(err)) {
            scheduleRetry(task);
            return;
          }
          host._ambBusy--;
          syncEmpty(host);
        });
      });
      task.run();
    };
    var latest = function (views) {
      var libs = views.filter(function (v) {
        return v.CollectionType === 'movies' || v.CollectionType === 'tvshows';
      }).sort(function (x, y) {
        return (x.CollectionType === 'movies' ? 0 : 1) - (y.CollectionType === 'movies' ? 0 : 1);
      });
      libs.forEach(function (v) {
        // "New Movies" / "New TV Shows"; the library name only when two
        // libraries of the same kind would share a title.
        var twins = libs.filter(function (o) {
          return o.CollectionType === v.CollectionType;
        }).length > 1;
        var title = twins ? A.t('hrLatest', v.Name) : A.t(v.CollectionType === 'tvshows' ? 'hrNewShows' : 'hrNewMovies');
        add(makeRow('latest-' + v.Id, title, function () {
          return loadLatest(v);
        }), 'latest');
      });
    };
    var rest = function () {
      if (host._ambDisposed || !host.isConnected) {
        return;
      }
      if (cfg.RowContinue !== false) {
        live('continue', function () {
          return makeRow('continue', '', loadContinue, { progress: true, thumb: false, fallbackTitle: A.t('hrContinuePlain') });
        });
      }
      var season = cfg.RowSeasonal !== false ? currentSeason() : null;
      if (season) {
        add(makeRow('season-' + season.key, A.t('hrSeason_' + season.key), function () {
          return loadSeason(season);
        }), 'seasonal');
      }
      if (cfg.RowMyList !== false) {
        live('mylist', function () {
          return makeRow('mylist', A.t('hrMyList'), loadMyList, { thumb: false });
        });
      }
      if (cfg.RowBecauseYouWatched !== false) {
        live('because', function () {
          return makeRow('because', '', loadBecause);
        });
      }
      if (cfg.RowBecauseYouLiked !== false) {
        live('liked', function () {
          return makeRow('liked', '', loadLiked);
        });
      }
      if (cfg.RowNewEpisodes !== false) {
        live('neweps', function () {
          return makeRow('neweps', A.t('hrNewEps'), loadNewEpisodes);
        });
      }
      if (cfg.RowFeatured !== false) {
        var tag = (cfg.FeaturedTag == null ? 'jellyflix-featured' : String(cfg.FeaturedTag || '')).trim();
        if (tag) {
          add(makeRow('featured', String(cfg.FeaturedTitle || '').trim() || A.t('hrStaff'), function () {
            return loadFeatured(tag);
          }), 'featured');
        }
      }
      if (cfg.RowComing !== false) {
        var comingRow = makeRow('coming', A.t('hrComingSoon'), loadComing, {
          renderItem: comingCard,
          lastCard: A.isTv() && typeof A.openCalendar === 'function' ? seeAllCard : null
        });
        addComingAction(comingRow);
        add(comingRow, 'coming');
      }
      recipeKeys(cfg).forEach(function (key) {
        var recipe = RECIPES[key];
        if (!recipe) {
          return;
        }
        add(makeRow('recipe-' + key, A.t(recipe.title), recipe.load), 'genres');
      });
      var nRaw = cfg.GenreRowCount == null ? 3 : (cfg.GenreRowCount | 0);
      var n = Math.max(0, Math.min(8, nRaw));
      if (cfg.RowGenres !== false && n) {
        fetchList(function () {
          return topGenres(n);
        }, function (genres) {
          genres.forEach(function (g) {
            add(makeRow('genre', g, function () {
              return loadGenre(g);
            }), 'genres');
          });
        });
      }
      placeTop10(ctx, host);
    };

    var client = A.api();
    if (!client) {
      return;
    }
    // Rows show up as they are taken out, hidden or added: look again then.
    if ('MutationObserver' in window) {
      host._ambWatch = new MutationObserver(function () {
        syncEmpty(host);
      });
      host._ambWatch.observe(host, { childList: true });
      host._ambWatch.observe(host.parentNode, { childList: true });
    }
    var first = true;
    var start = function () {
      if (first) {
        first = false;
        host._ambBusy--;
        rest();
      }
    };
    if (cfg.RowLatest === false) {
      start();
      syncEmpty(host);
      return;
    }
    fetchList(function () {
      return Promise.resolve(client.getUserViews({}, uid())).then(function (r) {
        return (r && r.Items) || [];
      }).catch(function (err) {
        // The other rows do not need the libraries.
        start();
        throw err;
      });
    }, function (views) {
      start();
      latest(views);
    });
  }

  /* ---------------- nothing to show ----------------
     Once every row and the billboard have answered and none is left, say so
     instead of leaving a black page. */
  function hasContent(host) {
    if (host.querySelector(':scope > .nf-row:not([hidden]), :scope > .amb-top10:not([hidden])')) {
      return true;
    }
    return Array.prototype.some.call(host.parentNode.children, function (n) {
      if (n === host || n.matches('.homeSectionsContainer, .nf-tv-stage, .amb-hero.amb-skeleton, .amb-top10[hidden]')) {
        return false;
      }
      // The billboard, or something another plugin put on the page.
      return n.offsetHeight > 1 && !!(n.textContent.trim() || n.querySelector('img, canvas, video, iframe, .card'));
    });
  }

  function syncEmpty(host) {
    if (!host || host._ambDisposed || !host.isConnected) {
      return;
    }
    var box = host.querySelector(':scope > .nf-home-empty');
    if (host._ambBusy > 0 || hasContent(host)) {
      if (box) {
        box.remove();
      }
      return;
    }
    // First answer still on its way. Later on the core asks again on every
    // pass: the message then stays.
    if (box || host.parentNode.querySelector(':scope > .amb-hero.amb-skeleton, :scope > .amb-top10[hidden]:not(.is-empty)')) {
      return;
    }
    box = A.el('div', 'nf-home-empty');
    box.setAttribute('role', 'status');
    box.appendChild(A.el('h2', 'nf-home-empty-title', A.t('hrEmptyTitle')));
    box.appendChild(A.el('p', 'nf-home-empty-text', A.t('hrEmptyText')));
    host.appendChild(box);
  }

  /* The home page stays in memory while a title is played, so Continue
     Watching kept its old state until F5. The fresh row is loaded aside and
     swapped in, so nothing blinks; a failed request keeps the old row. */
  var stale = {};
  var staleTimers = {};
  var staleFails = {};
  var LIVE_BY_REASON = {
    playback: ['continue', 'because', 'neweps'],
    watched: ['continue', 'neweps'],
    list: ['mylist'],
    liked: ['liked']
  };
  document.addEventListener('jellyflix:stale', function (e) {
    (LIVE_BY_REASON[(e.detail || {}).reason] || []).forEach(function (k) {
      stale[k] = true;
    });
  });

  function clearStaleRetry(key) {
    if (staleTimers[key]) {
      clearTimeout(staleTimers[key]);
      delete staleTimers[key];
    }
  }

  function scheduleStaleRetry(host, key) {
    if (staleTimers[key] || !host || !host.isConnected || host._ambDisposed) {
      return;
    }
    var fails = (staleFails[key] || 0) + 1;
    staleFails[key] = fails;
    var delay = Math.min(30000, 2000 * Math.pow(2, Math.min(fails - 1, 4)));
    staleTimers[key] = setTimeout(function () {
      delete staleTimers[key];
      if (!host.isConnected || host._ambDisposed) {
        return;
      }
      stale[key] = true;
      A.schedule();
    }, delay);
  }

  function refreshStaleRows(host) {
    var keys = Object.keys(stale);
    if (!keys.length || !host._ambLive) {
      return;
    }
    stale = {};
    calls = 0;
    keys.forEach(function (key) {
      var make = host._ambLive[key];
      var slot = host.querySelector(':scope > [data-slot="' + key + '"]');
      var old = host.querySelector(':scope > .nf-row[data-row="' + key + '"]:not([hidden])');
      if (!make || !slot || (old && old.classList.contains('is-loading'))) {
        return;
      }
      if (!host.isConnected || host._ambDisposed) {
        return;
      }
      var fresh = make();
      fresh.hidden = true;
      host.insertBefore(fresh, old || slot);
      fresh._ambLoad().then(function (state) {
        var oldTrack = old && old.querySelector('.nf-row-track');
        var x = oldTrack ? oldTrack.scrollLeft : 0;
        var hadFocus = !!(old && old.contains(document.activeElement));
        if (state === 'empty') {
          clearStaleRetry(key);
          delete staleFails[key];
          if (fresh.isConnected) {
            removeRow(fresh);
          }
          if (old) {
            disposeRow(old);
            old.remove();
          }
          if (hadFocus) {
            var fallback = host.querySelector('.nf-row .nf-card') ||
              document.querySelector('.amb-hero-slide.is-active .amb-btn-primary');
            if (fallback && fallback.focus) {
              try { fallback.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
            }
          }
          A.schedule();
          return;
        }
        if (state !== 'ok' || fresh._ambDisposed) {
          if (fresh.isConnected) {
            removeRow(fresh);
          }
          if (state === 'error') {
            // A real request failure: keep the old row on screen and retry
            // it later with backoff.
            scheduleStaleRetry(host, key);
          }
          return;
        }
        clearStaleRetry(key);
        delete staleFails[key];
        if (old) {
          disposeRow(old);
          old.remove();
        }
        fresh.hidden = false;
        if (key !== 'continue') {
          var nt = fresh.querySelector('.nf-row-track');
          if (nt) {
            nt.scrollLeft = x;
          }
        }
        if (fresh._ambPaint) {
          fresh._ambPaint();
        }
        if (hadFocus) {
          var first = fresh.querySelector('.nf-card');
          if (first) {
            first.focus({ preventScroll: true });
          }
        }
        A.schedule();
      });
    });
  }

  function disposeHost(host) {
    if (!host) {
      return;
    }
    if (host._ambDisposed) {
      return;
    }
    host._ambDisposed = true;
    if (host._ambWatch) {
      host._ambWatch.disconnect();
      host._ambWatch = null;
    }
    retries.forEach(function (task) {
      if (task.owner === host) {
        dropRetry(task);
      }
    });
    // The Top 10 row belongs to the core: move it out before the host goes
    // so a rebuild can put it back in the right slot.
    var top = host.querySelector(':scope > .amb-top10');
    if (top && host.parentNode) {
      host.parentNode.insertBefore(top, host);
    }
    Array.prototype.forEach.call(host.querySelectorAll('.nf-row'), disposeRow);
    host._ambLive = null;
    host.remove();
  }

  function ensureRows() {
    if (!cfgReady()) {
      // Config is not in yet: do not build rows or hide the native sections.
      return;
    }
    var cfg = A.cfg || {};
    var streaming = cfg.StreamingHome !== false;
    document.documentElement.classList.toggle('nf-home', streaming);
    var ctx = activeTab();
    if (!ctx || !A.api() || A.hashParams().get('tab') === '1') {
      return;
    }
    if (!streaming) {
      var oldHost = ctx.tab.querySelector('.amb-rows');
      if (oldHost) {
        disposeHost(oldHost);
      }
      stale = {};
      return;
    }
    var rev = cfgRev();
    var sig = cfgSignature(cfg);
    var host = ctx.tab.querySelector('.amb-rows');
    if (host && (host._ambDisposed || host._ambCfgSig !== sig || host.getAttribute('data-cfg-rev') !== rev)) {
      disposeHost(host);
      host = null;
      stale = {};
    }
    if (host) {
      if (host.previousElementSibling !== ctx.sections && host.parentNode === ctx.sections.parentNode) {
        ctx.sections.insertAdjacentElement('afterend', host);
      }
      refreshStaleRows(host);
      resumeRetries(false);
      syncEmpty(host);
    } else {
      stale = {};
      build(ctx, rev, sig);
      host = ctx.tab.querySelector('.amb-rows');
    }
    placeTop10(ctx, host);
  }

  /* Order: Continue Watching, New movies, New TV shows, then the Top 10. */
  var ROW_KEYS = ['continue', 'latest', 'top10', 'seasonal', 'mylist', 'because', 'liked', 'neweps', 'featured', 'coming', 'genres'];

  /* Saved order first (unknown keys dropped); a key it lacks (a row added by
     an update) goes right after its neighbour in the default order. */
  function rowOrder(cfg) {
    var saved = String(cfg.RowOrder || '').split(',').map(function (k) {
      return k.trim();
    }).filter(function (k, i, all) {
      return ROW_KEYS.indexOf(k) >= 0 && all.indexOf(k) === i;
    });
    ROW_KEYS.forEach(function (k, i) {
      if (saved.indexOf(k) < 0) {
        saved.splice(i ? saved.indexOf(ROW_KEYS[i - 1]) + 1 : 0, 0, k);
      }
    });
    return saved;
  }

  function placeTop10(ctx, host) {
    if (!cfgReady() || (A.cfg && A.cfg.ShowTop10 === false)) {
      return;
    }
    var top = ctx.tab.querySelector('.amb-top10');
    if (!top || !host || !host.isConnected || host._ambDisposed) {
      return;
    }
    pageTop10(top);
    var slot = host.querySelector(':scope > [data-slot="top10"]');
    if (slot) {
      if (slot.previousElementSibling !== top) {
        host.insertBefore(top, slot);
      }
    } else if (host.firstElementChild !== top) {
      host.insertBefore(top, host.firstElementChild);
    }
  }

  /* Jellyfin Enhanced (Seerr) rows come with two sets of buttons (its own
     round ones and the web client's scroll buttons). Both are hidden and
     the rows get the Jellyflix arrows, so every row on every page pages the
     same way. */
  function pageSeerrRows() {
    var secs = document.querySelectorAll('.je-recommendations-section:not(.amb-paged), .jellyseerr-details-section:not(.amb-paged)');
    Array.prototype.forEach.call(secs, function (sec) {
      var track = sec.querySelector('.emby-scroller');
      if (!track || !track.parentNode || !track.querySelector('.card')) {
        return;
      }
      sec.classList.add('amb-paged', 'nf-row', 'amb-je-row');
      var wrap = A.el('div', 'nf-row-wrap');
      track.parentNode.insertBefore(wrap, track);
      wrap.appendChild(track);
      var paint = attachPaging(sec, track, null);
      var paintAndBadges = function () {
        paint();
        if (typeof A.applyNextBadges === 'function') {
          A.applyNextBadges(sec);
        }
      };
      window.requestAnimationFrame(paintAndBadges);
      sec._ambTimers = (sec._ambTimers || []).concat([window.setTimeout(paintAndBadges, 800)]);
    });
  }

  /* The core builds the Top 10 track; give it the same arrows as the rows. */
  function pageTop10(top) {
    var track = top.querySelector(':scope > .amb-top10-track');
    if (!track || top._ambPaged || track.closest('.nf-row-wrap')) {
      return;
    }
    top._ambPaged = true;
    var wrap = A.el('div', 'nf-row-wrap');
    top.insertBefore(wrap, track);
    wrap.appendChild(track);
    var paint = attachPaging(top, track, null);
    window.requestAnimationFrame(paint);
  }

  /* ---------------- "Recently added" ribbon ---------------- */

  var dates = new Map();
  var newKinds = new Map();
  var pending = new Set();
  var badgeTimer = null;

  function remember(item) {
    var created = Date.parse(item.DateCreated) || 0;
    var added = item.Type === 'Series' ? (Date.parse(item.DateLastMediaAdded) || 0) : 0;
    var ts = Math.max(created, added);
    if (ts || !dates.has(item.Id)) {
      dates.set(item.Id, ts);
    }
    var kind = 'hrNew';
    if (item.Type === 'Episode') {
      kind = 'hrNewEp';
    } else if (item.Type === 'Series' && created > 0 && added > created + 60000) {
      kind = 'hrNewSeason';
    }
    newKinds.set(item.Id, kind);
  }

  function isNewTs(ts) {
    var days = A.cfg.NewBadgeDays | 0;
    return days > 0 && ts > 0 && Date.now() - ts < days * 86400000;
  }

  function isNew(id) {
    return isNewTs(dates.get(id));
  }

  function applyBadge(cardNode) {
    var id = cardNode.getAttribute('data-id');
    var scal = cardNode.querySelector('.cardScalable');
    if (!scal || scal.querySelector('.nf-ribbon') || cardNode.querySelector('.playedIndicator, .amb-played')) {
      return;
    }
    if (isNew(id)) {
      scal.appendChild(A.el('span', 'nf-ribbon', A.t(newKinds.get(id) || 'hrNew')));
    }
  }

  function flush() {
    badgeTimer = null;
    var ids = Array.from(pending);
    pending.clear();
    if (!ids.length || !A.api()) {
      return;
    }
    for (var i = 0; i < ids.length; i += 60) {
      (function (chunk) {
        A.api().getItems(uid(), { Ids: chunk.join(','), Fields: 'DateCreated,DateLastMediaAdded', EnableImageTypes: 'None', EnableTotalRecordCount: false })
          .then(function (r) {
            chunk.forEach(function (id) {
              if (!dates.has(id)) {
                dates.set(id, 0);
              }
            });
            (r.Items || []).forEach(remember);
            A.schedule();
          }).catch(function () {
            chunk.forEach(function (id) {
              dates.set(id, 0);
            });
          });
      })(ids.slice(i, i + 60));
    }
  }

  var BADGE_SEL = '.card[data-id][data-type="Movie"]:not(.nf-card), .card[data-id][data-type="Series"]:not(.nf-card)';

  function ensureBadges() {
    if (!cfgReady()) {
      return;
    }
    var on = (A.cfg.NewBadgeDays | 0) > 0;
    document.documentElement.classList.toggle('amb-newbadges', on);
    if (!on) {
      return;
    }
    var scope = document.querySelector('.page:not(.hide)');
    if (!scope) {
      return;
    }
    scope.querySelectorAll(BADGE_SEL).forEach(function (c) {
      if (c.classList.contains('amb-nb') || c.closest('.amb-login-card') || c.querySelector('.itemProgressBar, .cardProgressBar')) {
        return;
      }
      var id = c.getAttribute('data-id');
      if (dates.has(id)) {
        c.classList.add('amb-nb');
        applyBadge(c);
      } else {
        pending.add(id);
      }
    });
    if (pending.size && !badgeTimer) {
      badgeTimer = setTimeout(flush, 600);
    }
  }

  /* ---------------- next-episode badges ---------------- */
  var NEXT_TTL = 5 * 60 * 1000;
  var nextCacheUser = null;
  var nextCache = new Map();
  var nextInflight = new Map();

  function resetNextCache() {
    nextCacheUser = null;
    nextCache.clear();
    nextInflight.clear();
  }

  function nextEnsureUser() {
    var uk = typeof A.userKey === 'function' ? A.userKey() : '';
    if (nextCacheUser === null || nextCacheUser !== uk) {
      nextCacheUser = uk;
      nextCache.clear();
      nextInflight.clear();
    }
    return uk;
  }

  function nextCached(id) {
    var hit = nextCache.get(id);
    if (!hit) {
      return null;
    }
    if (Date.now() - hit.at > NEXT_TTL) {
      nextCache.delete(id);
      return null;
    }
    return hit;
  }

  /* Upcoming episode for each series id (only series with a known one).
     Batches of at most 30 ids, cached per user for 5 minutes. */
  A.nextEpisodes = function (ids) {
    var out = {};
    var list = [];
    var raw = typeof ids === 'string' ? ids.split(',') : (ids && typeof ids.length === 'number' ? Array.prototype.slice.call(ids) : []);
    raw.forEach(function (id) {
      id = String(id == null ? '' : id).trim();
      if (id && list.indexOf(id) < 0) {
        list.push(id);
      }
    });
    if (!list.length || !A.api()) {
      return Promise.resolve(out);
    }
    var uk = nextEnsureUser();
    var need = [];
    list.forEach(function (id) {
      var hit = nextCached(id);
      if (hit) {
        if (hit.ep) {
          out[id] = hit.ep;
        }
      } else {
        need.push(id);
      }
    });
    if (!need.length) {
      return Promise.resolve(out);
    }
    var client = A.api();
    var reqs = [];
    for (var i = 0; i < need.length; i += 30) {
      (function (chunk) {
        var key = uk + '|' + chunk.join(',');
        var inflight = nextInflight.get(key);
        if (inflight) {
          reqs.push(inflight);
          return;
        }
        var req;
        try {
          req = client.getJSON(client.getUrl('Jellyflix/NextEpisodes', { ids: chunk.join(','), tzOffset: new Date().getTimezoneOffset() }));
        } catch (e) {
          req = null;
        }
        var p = Promise.resolve(req).then(function (res) {
          if (nextCacheUser !== uk || (typeof A.userKey === 'function' && A.userKey() !== uk)) {
            return null;
          }
          var arr = Array.isArray(res) ? res : ((res && (res.Items || res.Events)) || []);
          var found = {};
          arr.forEach(function (ep) {
            if (ep && ep.SeriesId && ep.Date && !ep.IsMissing) {
              var copy = Object.assign({}, ep, { SeriesId: String(ep.SeriesId) });
              found[copy.SeriesId] = copy;
              nextCache.set(copy.SeriesId, { at: Date.now(), ep: copy });
            }
          });
          var at = Date.now();
          chunk.forEach(function (id) {
            if (!found[id]) {
              nextCache.set(id, { at: at, ep: null });
            }
          });
          return found;
        }).catch(function () {
          return null;
        }).then(function (found) {
          nextInflight.delete(key);
          return found;
        });
        nextInflight.set(key, p);
        reqs.push(p);
      })(need.slice(i, i + 30));
    }
    return Promise.all(reqs).then(function (results) {
      if (nextCacheUser !== uk || (typeof A.userKey === 'function' && A.userKey() !== uk)) {
        return {};
      }
      results.forEach(function (res) {
        if (!res) {
          return;
        }
        Object.keys(res).forEach(function (id) {
          out[id] = res[id];
        });
      });
      return out;
    });
  };

  var NEXT_CARD_SEL = '.card[data-type="Series"][data-id]:not(.nf-coming-card)';

  function nextCards(root) {
    var out = [];
    if (!root) {
      return out;
    }
    if (root.nodeType === 1 && root.matches && root.matches(NEXT_CARD_SEL)) {
      out.push(root);
    }
    if (root.querySelectorAll) {
      Array.prototype.forEach.call(root.querySelectorAll(NEXT_CARD_SEL), function (c) {
        out.push(c);
      });
    }
    return out;
  }

  function addNextBadge(cardNode, ep) {
    if (!cardNode || !ep) {
      return;
    }
    if (cardNode.querySelector('.nf-next-badge')) {
      cardNode.setAttribute('data-nf-next', 'ok');
      return;
    }
    var art = cardNode.querySelector('.nf-card-art') || cardNode.querySelector('.cardScalable') || cardNode;
    if (art.classList) {
      art.classList.add('nf-next-host');
    }
    var badge = A.el('span', 'nf-next-badge');
    badge.appendChild(A.icon('event'));
    badge.appendChild(A.el('span', 'nf-next-badge-text', datePillLabel(ep.Date)));
    var code = epCode(ep.SeasonNumber, ep.EpisodeNumber);
    var name = ep.EpisodeName || '';
    var detail = longDate(ep.Date) + (code ? ' \u2014 ' + code : '') + (name ? ' ' + name : '');
    var label = A.t('hrNextEpisode', detail);
    badge.title = label;
    badge.setAttribute('aria-label', label);
    art.appendChild(badge);
    cardNode.setAttribute('data-nf-next', 'ok');
  }

  function paintNextCache(root) {
    nextCards(root).forEach(function (card) {
      if (card.querySelector('.nf-next-badge')) {
        card.setAttribute('data-nf-next', 'ok');
        return;
      }
      if (card.getAttribute('data-nf-next') === 'none') {
        return;
      }
      var hit = nextCached(card.getAttribute('data-id'));
      if (!hit) {
        return;
      }
      if (hit.ep) {
        addNextBadge(card, hit.ep);
      } else {
        card.setAttribute('data-nf-next', 'none');
      }
    });
  }

  A.applyNextBadges = function (root) {
    root = root || document;
    var uk = nextEnsureUser();
    var cards = nextCards(root);
    if (!cards.length) {
      return Promise.resolve();
    }
    var need = [];
    cards.forEach(function (card) {
      if (card.querySelector('.nf-next-badge')) {
        card.setAttribute('data-nf-next', 'ok');
        return;
      }
      var state = card.getAttribute('data-nf-next');
      if (state === 'none' || state === 'pending') {
        return;
      }
      var id = card.getAttribute('data-id');
      if (!id) {
        return;
      }
      var hit = nextCached(id);
      if (hit) {
        if (hit.ep) {
          addNextBadge(card, hit.ep);
        } else {
          card.setAttribute('data-nf-next', 'none');
        }
        return;
      }
      if (state === 'ok') {
        card.removeAttribute('data-nf-next');
      }
      card.setAttribute('data-nf-next', 'pending');
      if (need.indexOf(id) < 0) {
        need.push(id);
      }
    });
    if (!need.length) {
      return Promise.resolve();
    }
    return A.nextEpisodes(need).then(function () {
      if (nextCacheUser !== uk || (typeof A.userKey === 'function' && A.userKey() !== uk)) {
        return;
      }
      paintNextCache(root);
      nextCards(root).forEach(function (card) {
        if (card.getAttribute('data-nf-next') === 'pending' && !nextCached(card.getAttribute('data-id'))) {
          card.removeAttribute('data-nf-next');
        }
      });
    });
  };

  function clearNextBadges() {
    if (!document.querySelectorAll) {
      return;
    }
    Array.prototype.forEach.call(document.querySelectorAll('.nf-next-badge'), function (b) {
      b.remove();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-nf-next]'), function (c) {
      c.removeAttribute('data-nf-next');
    });
  }

  /* ---------------- scroll restoration on Back ---------------- */

  var homeY = 0;
  var backNav = false;
  var restoreTimer = null;

  function onHome() {
    return /^\/home/.test(A.route()) && A.hashParams().get('tab') !== '1';
  }

  window.addEventListener('scroll', function () {
    if (onHome() && !restoreTimer) {
      homeY = window.scrollY || document.documentElement.scrollTop || 0;
    }
  }, { passive: true });
  window.addEventListener('popstate', function () {
    backNav = true;
  });

  /* Rows load lazily, so the page may be too short at first: retry until
     the old position exists (or give up after ~3 s). */
  function restoreScroll() {
    var target = homeY;
    var tries = 0;
    clearInterval(restoreTimer);
    if (target < 50) {
      restoreTimer = null;
      return;
    }
    restoreTimer = setInterval(function () {
      if (!onHome()) {
        clearInterval(restoreTimer);
        restoreTimer = null;
        return;
      }
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target - 4 || ++tries > 30) {
        clearInterval(restoreTimer);
        restoreTimer = null;
        window.scrollTo(0, Math.min(target, max));
        homeY = window.scrollY;
      }
    }, 100);
  }

  document.addEventListener('jellyflix:config', function () {
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  });
  document.addEventListener('jellyflix:user', function () {
    dates.clear();
    newKinds.clear();
    pending.clear();
    if (badgeTimer) {
      clearTimeout(badgeTimer);
      badgeTimer = null;
    }
    resetNextCache();
    clearNextBadges();
    stale = {};
    pauseRetries();
    var h = document.querySelector('.amb-rows');
    if (h) {
      h._ambCfgSig = null;
    }
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  });

  A.module('home-rows', {
    route: function () {
      if (backNav && onHome()) {
        restoreScroll();
      }
      backNav = false;
      if (onHome()) {
        resumeRetries(true);
      } else {
        pauseRetries();
      }
    },
    run: function (r) {
      prunePaging();
      if (!cfgReady()) {
        return;
      }
      if (/^\/home/.test(r)) {
        ensureRows();
      }
      syncComingActions();
      ensureBadges();
      pageSeerrRows();
    }
  });
})();
