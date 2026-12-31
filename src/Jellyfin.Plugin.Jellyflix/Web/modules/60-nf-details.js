/* Jellyflix module: nf-details - StreamFlix detail page
   Full-bleed hero over the top, badge row, red progress bar, action row,
   two-column info block, audio/subtitle track pickers, similar titles. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: { nfdCast: 'Cast:', nfdGenres: 'Genres:', nfdDirector: 'Director:',
          nfdWriter: 'Writers:', nfdStudio: 'Studio:', nfdMore: 'More Like This',
          nfdMoreCast: 'more', nfdAudio: 'Audio', nfdSubtitles: 'Subtitles', nfdVersion: 'Version', nfdVideo: 'Video',
          nfdRestantes: '{0} left', nfdTop10: 'TOP 10', nfdRank: 'No. {0}',
          nfdResume: 'Resume', nfdPlay: 'Play', nfdPlusInfos: 'More Info',
          nfdFilms: '{0} films', nfdFilm1: '1 film', nfdWatched: '{0} of {1} watched', nfdTimeline: 'In order of release', nfdTracksUnavailable: 'Track selection is not available' },
    fr: { nfdCast: 'Distribution :', nfdGenres: 'Genres :',
          nfdDirector: 'R\u00e9alisation :', nfdWriter: 'Sc\u00e9nario :',
          nfdStudio: 'Studio :', nfdMore: 'Titres similaires',
          nfdMoreCast: 'plus', nfdAudio: 'Audio', nfdSubtitles: 'Sous-titres', nfdVersion: 'Version', nfdVideo: 'Vid\u00e9o',
          nfdRestantes: '{0} restantes', nfdTop10: 'TOP 10',
          nfdRank: 'N\u00b0{0}', nfdResume: 'Reprendre',
          nfdPlay: 'Lecture', nfdPlusInfos: 'Plus d\u2019infos',
          nfdFilms: '{0} films', nfdFilm1: '1 film', nfdWatched: '{0} sur {1} vus', nfdTimeline: 'Dans l\u2019ordre de sortie', nfdTracksUnavailable: 'La s\u00e9lection des pistes n\u2019est pas disponible' },
    de: { nfdCast: 'Besetzung:', nfdGenres: 'Genres:',
          nfdDirector: 'Regie:', nfdWriter: 'Drehbuch:', nfdStudio: 'Studio:',
          nfdMore: '\u00c4hnliche Titel', nfdMoreCast: 'mehr',
          nfdAudio: 'Audio', nfdSubtitles: 'Untertitel', nfdVersion: 'Version', nfdVideo: 'Video',
          nfdRestantes: '{0} verbleiben', nfdTop10: 'TOP 10',
          nfdRank: 'Nr. {0}', nfdResume: 'Fortsetzen',
          nfdPlay: 'Wiedergabe', nfdPlusInfos: 'Mehr Infos',
          nfdFilms: '{0} Filme', nfdFilm1: '1 Film', nfdWatched: '{0} von {1} gesehen', nfdTimeline: 'In Reihenfolge der Ver\u00f6ffentlichung', nfdTracksUnavailable: 'Die Spurauswahl ist nicht verf\u00fcgbar' },
    es: { nfdCast: 'Reparto:', nfdGenres: 'G\u00e9neros:',
          nfdDirector: 'Direcci\u00f3n:', nfdWriter: 'Guion:', nfdStudio: 'Estudio:',
          nfdMore: 'T\u00edtulos similares', nfdMoreCast: 'm\u00e1s',
          nfdAudio: 'Audio', nfdSubtitles: 'Subt\u00edtulos', nfdVersion: 'Versi\u00f3n', nfdVideo: 'V\u00eddeo',
          nfdRestantes: 'quedan {0}', nfdTop10: 'TOP 10',
          nfdRank: 'N.\u00ba{0}', nfdResume: 'Reanudar',
          nfdPlay: 'Reproducir', nfdPlusInfos: 'M\u00e1s info',
          nfdFilms: '{0} pel\u00edculas', nfdFilm1: '1 pel\u00edcula', nfdWatched: '{0} de {1} vistas', nfdTimeline: 'Por orden de estreno', nfdTracksUnavailable: 'La selecci\u00f3n de pistas no est\u00e1 disponible' }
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

  function durationText(ticks) {
    if (typeof A.duration === 'function') {
      try {
        var d = A.duration(ticks);
        if (d) { return d; }
      } catch (e) { /* silent */ }
    }
    var mins = Math.max(1, Math.round((ticks || 0) / 600000000));
    return mins + ' ' + tr('min', 'min');
  }

  var TYPES = { Movie: 1, Series: 1, Episode: 1, Video: 1, MusicVideo: 1, BoxSet: 1 };
  var CARD_FIELDS = 'Overview,ProductionYear,RunTimeTicks,OfficialRating,ChildCount,UserData,PrimaryImageAspectRatio';

  function activePage() {
    return document.querySelector('.itemDetailPage:not(.hide)');
  }

  /* ---- tech specs from MediaSources ---- */
  /* A 4K file is not always HDR: only trust the range Jellyfin detected
     (SDR, HDR10, HDR10Plus, HLG, DOVI, DOVIWithHDR10...). */
  function hdrLabel(video) {
    if (!video) { return null; }
    var type = String(video.VideoRangeType || '');
    if (/^DOVI/i.test(type)) { return 'Dolby Vision'; }
    if (/^HDR10Plus/i.test(type)) { return 'HDR10+'; }
    if (/^HDR10/i.test(type)) { return 'HDR10'; }
    if (/^HLG/i.test(type)) { return 'HLG'; }
    return video.VideoRange === 'HDR' ? 'HDR' : null;
  }
  A.hdrLabel = hdrLabel;

  function selectedMediaSource(item) {
    var page = activePage();
    var srcSel = page && page.querySelector('.trackSelections .selectSource');
    var sources = (item && item.MediaSources) || [];
    return sources.filter(function (s) { return srcSel && s.Id === srcSel.value; })[0] || sources[0] || null;
  }

  function techSpecs(item, source) {
    var src = source || (item.MediaSources && item.MediaSources[0]);
    if (!src) { return []; }
    var streams = src.MediaStreams || [];
    var video = streams.filter(function (s) { return s.Type === 'Video'; })[0];
    var audio = streams.filter(function (s) { return s.Type === 'Audio'; });
    var subs = streams.filter(function (s) { return s.Type === 'Subtitle'; });
    var out = [];

    /* resolution */
    if (video) {
      var w = video.Width || 0;
      if (w >= 3200) { out.push({ kind: 'res', label: '4K' }); }
      else if (w >= 1900) { out.push({ kind: 'res', label: 'HD' }); }
    }
    /* HDR */
    var hdr = hdrLabel(video);
    if (hdr) { out.push({ kind: 'hdr', label: hdr }); }
    /* audio codec */
    /* Only audio worth advertising: Atmos, DTS:X / DTS-HD, TrueHD, 5.1 / 7.1. */
    audio.forEach(function (a) {
      var t = ((a.DisplayTitle || '') + ' ' + (a.Profile || '') + ' ' + (a.Codec || '')).toLowerCase();
      if (/atmos/.test(t)) { out.push({ kind: 'audio', label: 'Dolby Atmos' }); }
      else if (/dts[:-]?x/.test(t)) { out.push({ kind: 'audio', label: 'DTS:X' }); }
      else if (/truehd/.test(t)) { out.push({ kind: 'audio', label: 'TrueHD' }); }
      else if (/dts-hd|dts hd/.test(t)) { out.push({ kind: 'audio', label: 'DTS-HD' }); }
    });
    /* Only the best layout: "7.1" and "5.1" side by side say nothing more. */
    var ch = audio.reduce(function (m, a) { return Math.max(m, a.Channels || 0); }, 0);
    if (ch >= 8) { out.push({ kind: 'audio', label: '7.1' }); }
    else if (ch >= 6) { out.push({ kind: 'audio', label: '5.1' }); }
    /* French dubs in the file: VFQ, VFF, VFI */
    A.dubs(src).forEach(function (v) { out.push({ kind: 'dub', label: v }); });
    /* closed captions */
    if (subs.length) { out.push({ kind: 'cc', label: 'CC' }); }
    /* One badge per label (two AAC tracks show a single AAC). */
    var seen = {};
    return out.filter(function (b) {
      if (seen[b.label]) { return false; }
      seen[b.label] = 1;
      return true;
    });
  }

  /* ---- audio / subtitle tracks ---- */
  function audioTracks(item) {
    var src = item.MediaSources && item.MediaSources[0];
    if (!src) { return []; }
    return (src.MediaStreams || []).filter(function (s) { return s.Type === 'Audio'; });
  }

  function subtitleTracks(item) {
    var src = item.MediaSources && item.MediaSources[0];
    if (!src) { return []; }
    return (src.MediaStreams || []).filter(function (s) { return s.Type === 'Subtitle'; });
  }

  /* Jellyfin's own DisplayTitle is already clean; drop only the localized
     "Default" suffix so the pill stays short like the stock select. */
  function cleanLabel(text) {
    var d = tr('Default', 'Default');
    var re = new RegExp('\\s*-\\s*(?:' + String(d || 'Default').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\b', 'gi');
    return String(text || '')
      .replace(re, '')
      .replace(/\s*\(UND\)/gi, '')
      .trim();
  }

  function trackName(track) {
    return cleanLabel(track.DisplayTitle || track.Title || (track.Language || '').toUpperCase() || (track.Codec || '').toUpperCase());
  }

  /* The pickers drive Jellyfin's own track selects, so the choice is what
     the Play button actually uses. kind: 'Audio', 'Subtitles', 'Source'
     (the versions of a film) or 'Video'. */
  function nativeSelect(kind) {
    var page = activePage();
    return page && page.querySelector('.trackSelections .select' + kind);
  }

  function optionsFor(kind, tracks, item) {
    var sel = nativeSelect(kind);
    /* Several versions of a film: the tracks are those of the chosen one. */
    var src = selectedMediaSource(item);
    if (kind === 'Source' || kind === 'Video') {
      return Array.prototype.map.call((sel && sel.options) || [], function (o) {
        return { value: o.value, label: o.text, selected: o.value === sel.value };
      });
    }
    var names = A.trackLabels(src, kind === 'Audio' ? 'Audio' : 'Subtitle');
    if (sel && sel.options.length) {
      return Array.prototype.map.call(sel.options, function (o) {
        return { value: o.value, label: names[o.value] || cleanLabel(o.text), selected: o.value === sel.value };
      });
    }
    var srcTracks = ((src && src.MediaStreams) || []).filter(function (s) {
      return s.Type === (kind === 'Audio' ? 'Audio' : 'Subtitle');
    });
    if (srcTracks.length) { tracks = srcTracks; }
    return tracks.map(function (t, i) {
      return { value: String(t.Index), label: names[t.Index] || trackName(t), selected: i === 0 };
    });
  }

  /* One listener for every picker (one per picker piled up at each page). */
  document.addEventListener('click', function (e) {
    document.querySelectorAll('.amb-nf-track').forEach(function (w) {
      if (w._close && !w.contains(e.target)) { w._close(); }
    });
  });

  /* Resync the custom labels from the native selects; Jellyfin fills and
     changes them after the page renders and when the source/version changes. */
  var syncTimers = {};
  function clearSyncTimers() {
    Object.keys(syncTimers).forEach(function (k) { clearTimeout(syncTimers[k]); });
    syncTimers = {};
  }
  function syncPickers() {
    updateTechMeta();
    document.querySelectorAll('.amb-nf-track').forEach(function (w) {
      if (typeof w._sync === 'function') {
        try { w._sync(); } catch (e) { /* silent */ }
      }
    });
  }
  function scheduleSync(delay) {
    if (syncTimers[delay]) { clearTimeout(syncTimers[delay]); }
    syncTimers[delay] = setTimeout(function () {
      delete syncTimers[delay];
      syncPickers();
    }, delay);
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('.trackSelections')) {
      syncPickers();
      scheduleSync(0);
      scheduleSync(150);
      scheduleSync(600);
    }
  });
  document.addEventListener('viewshow', function () {
    syncPickers();
    scheduleSync(0);
    scheduleSync(300);
  }, true);
  window.addEventListener('pageshow', function () {
    syncPickers();
    scheduleSync(0);
    scheduleSync(300);
  });

  function trackPicker(label, tracks, kind, item) {
    var wrap = A.el('div', 'amb-nf-track');
    var least = kind === 'Source' ? 2 : kind === 'Video' ? 1 : 0;
    var btn = A.el('button', 'amb-nf-track-btn focusable');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.appendChild(A.el('span', 'amb-nf-track-label', label));
    var val = A.el('span', 'amb-nf-track-val', '');
    btn.appendChild(val);
    btn.appendChild(A.icon('arrow_drop_down'));
    var menu = A.el('div', 'amb-nf-track-menu');
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;

    function current() {
      var opts = optionsFor(kind, tracks, item);
      var cur = opts.filter(function (o) { return o.selected; })[0] || opts[0];
      val.textContent = cur ? cur.label : '';
      wrap.classList.toggle('is-single', opts.length < 2);
      /* No choice of file here (player without it): nothing to show. */
      if (least) { wrap.hidden = opts.length < least; }
      var missing = !nativeSelect(kind);
      wrap.classList.toggle('is-unavailable', missing);
      btn.disabled = missing;
      btn.setAttribute('aria-disabled', missing ? 'true' : 'false');
      if (missing) {
        var unavailable = tr('nfdTracksUnavailable', A.t('nfdTracksUnavailable'));
        btn.title = unavailable;
        btn.setAttribute('aria-label', unavailable);
      } else {
        btn.removeAttribute('title');
        btn.removeAttribute('aria-label');
      }
      return opts;
    }

    function close() {
      menu.hidden = true;
      menu.classList.remove('is-down');
      btn.setAttribute('aria-expanded', 'false');
    }

    function positionMenu() {
      menu.classList.remove('is-down');
      menu.style.maxHeight = '';
      var r = btn.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var gap = 8;
      var above = r.top - gap;
      var below = vh - r.bottom - gap;
      var down = above < 180 && below > above;
      menu.classList.toggle('is-down', down);
      var avail = down ? below : above;
      menu.style.maxHeight = Math.max(0, Math.min(vh * 0.5, avail)) + 'px';
    }

    function closeOtherPickers() {
      document.querySelectorAll('.amb-nf-track').forEach(function (w) {
        if (w !== wrap && typeof w._close === 'function') { w._close(); }
      });
    }

    function fill(opts) {
      menu.textContent = '';
      opts.forEach(function (o) {
        var b = A.el('button', 'amb-nf-track-opt focusable' + (o.selected ? ' is-on' : ''));
        b.type = 'button';
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', o.selected ? 'true' : 'false');
        b.textContent = o.label;
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var sel = nativeSelect(kind);
          if (!sel) {
            current();
            close();
            return;
          }
          sel.value = o.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          val.textContent = o.label;
          close();
          btn.focus();
        });
        menu.appendChild(b);
      });
    }

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var opts = current();
      if (opts.length < 2 || !nativeSelect(kind)) { return; }
      if (!menu.hidden) { close(); return; }
      closeOtherPickers();
      fill(opts);
      menu.hidden = false;
      positionMenu();
      btn.setAttribute('aria-expanded', 'true');
      var first = menu.querySelector('.is-on') || menu.firstChild;
      if (first) { first.focus(); }
    });
    wrap._close = close;
    wrap.addEventListener('keydown', function (e) {
      if (!menu.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        var opts = Array.prototype.slice.call(menu.children);
        var i = opts.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
        if (i >= 0 && i < opts.length) { opts[i].focus(); }
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Escape' || e.key === 'Esc' || e.key === 'Backspace'
        || e.keyCode === 27 || e.keyCode === 8 || e.keyCode === 461 || e.keyCode === 10009) {
        e.preventDefault();
        e.stopPropagation();
        close();
        btn.focus();
      }
    });
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    wrap._sync = current;
    /* Jellyfin filled its select after our last look at it. */
    wrap._late = function () { return wrap.hidden && optionsFor(kind, tracks, item).length >= least; };
    current();
    // The native selects are filled after the page renders: refresh once.
    scheduleSync(1200);
    return wrap;
  }

  /* ---- metadata helpers ---- */
  function appendTechBadges(m, item, source) {
    techSpecs(item, source).forEach(function (s) {
      m.appendChild(A.el('span', 'amb-nf-tech-badge amb-nf-tech-' + s.kind, s.label));
    });
  }

  function updateTechMeta() {
    var page = activePage();
    var s = page && page._nf;
    var item = s && s.item;
    if (!page || !item) { return; }
    var m = page.querySelector('.amb-nf-info .amb-nf-main-col > .amb-nf-meta') || page.querySelector('.amb-nf-main-col > .amb-nf-meta');
    if (!m) { return; }
    m.querySelectorAll('.amb-nf-tech-badge').forEach(function (b) { b.remove(); });
    appendTechBadges(m, item, selectedMediaSource(item));
  }

  function runtime(item) {
    if (item.Type === 'Series') {
      var n = item.ChildCount;
      return n ? n + ' ' + (n > 1 ? A.t('seasons') : A.t('season')).toLowerCase() : null;
    }
    return A.duration(item.RunTimeTicks);
  }

  function meta(item, withQuality) {
    var m = A.el('div', 'amb-nf-meta');
    if (item.ProductionYear) {
      m.appendChild(A.el('span', 'amb-nf-year', String(item.ProductionYear) + (item.Type === 'Series' && item.Status === 'Continuing' ? '\u2013' : '')));
    }
    if (item.OfficialRating) {
      m.appendChild(A.el('span', 'amb-nf-box', item.OfficialRating));
    }
    var rt = runtime(item);
    if (rt) {
      m.appendChild(A.el('span', 'amb-nf-rt', rt));
    }
    var ends = A.endsAt(item);
    if (ends) {
      m.appendChild(A.el('span', 'amb-nf-ends', ends));
    }
    /* The TV page has no side column: its genres go here. */
    if (withQuality && A.isTv() && item.Genres && item.Genres.length) {
      m.appendChild(A.el('span', 'amb-nf-genres', item.Genres.slice(0, 3).join(', ')));
    }
    if (withQuality) { appendTechBadges(m, item, selectedMediaSource(item)); }
    if (withQuality && item.Type !== 'Series' && item.UserData) {
      var w = A.el('span', 'amb-nf-watched');
      w.appendChild(A.icon('check'));
      w.appendChild(A.el('span', null, A.t('epSeen')));
      w.hidden = !item.UserData.Played;
      m.insertBefore(w, m.firstChild);
    }
    return m;
  }

  /* The check button of the page was used: show it next to the year too. */
  document.addEventListener('jellyflix:stale', function (e) {
    var page = activePage();
    var w = page && page.querySelector('.amb-nf-watched');
    var id = A.hashParams().get('id');
    if (!w || !id || !e.detail || e.detail.reason !== 'watched') { return; }
    A.getItem(id).then(function (it) {
      w.hidden = !(it.UserData && it.UserData.Played);
    }).catch(function () { /* unchanged */ });
  });

  function link(text, href) {
    var a = A.el('a', 'amb-nf-link', text);
    a.href = href;
    return a;
  }

  function labelRow(label, nodes) {
    var p = A.el('div', 'amb-nf-row');
    p.appendChild(A.el('span', 'amb-nf-label', label + ' '));
    nodes.forEach(function (n, i) {
      if (i) { p.appendChild(document.createTextNode(', ')); }
      p.appendChild(n);
    });
    return p;
  }

  function personHref(p, item) {
    return '#/details?id=' + p.Id + '&serverId=' + (item.ServerId || A.api().serverId());
  }

  /* ---- hero badge row ---- */
  function buildBadgeRow(item) {
    var row = A.el('div', 'amb-nf-badge-row');
    /* type badge */
    if (item.Type) {
      row.appendChild(A.el('span', 'amb-nf-type-badge', item.Type === 'Series' ? A.t('typeSeries') : item.Type === 'Episode' ? A.t('typeEpisode') : item.Type === 'BoxSet' ? A.t('typeCollection') : A.t('typeFilm')));
    }
    /* red TOP 10 badge and rank: the same list as the home row */
    A.top10Ids().then(function (list) {
      var rank = list.indexOf(item.Id);
      if (rank < 0 || !row.isConnected) {
        return;
      }
      var badge = A.el('span', 'amb-nf-top10-badge', A.t('nfdTop10'));
      var label = A.el('span', 'amb-nf-rank', A.t('nfdRank', String(rank + 1)));
      row.insertBefore(label, row.children[1] || null);
      row.insertBefore(badge, label);
    }).catch(function () { /* no badge */ });
    return row;
  }

  /* ---- hero progress bar ---- */
  function buildProgress(item) {
    var ud = item.UserData || {};
    /* A watched title can be started again: it still has a position. */
    if (!ud.PlaybackPositionTicks) { return null; }
    var pct = item.RunTimeTicks ? Math.min(100, ud.PlaybackPositionTicks / item.RunTimeTicks * 100) : 0;
    if (pct <= 0) { return null; }
    var wrap = A.el('div', 'amb-nf-progress');
    var bar = A.el('div', 'amb-nf-progress-bar');
    var fill = A.el('span');
    fill.style.width = pct.toFixed(1) + '%';
    bar.appendChild(fill);
    wrap.appendChild(bar);
    var leftTicks = item.RunTimeTicks ? Math.max(0, item.RunTimeTicks - ud.PlaybackPositionTicks) : 0;
    var rest = leftTicks ? Math.ceil(leftTicks / 600000000) : 0;
    if (rest > 0 && leftTicks > 0) {
      wrap.appendChild(A.el('span', 'amb-nf-progress-txt', A.t('nfdRestantes', durationText(leftTicks))));
    }
    return wrap;
  }

  /* ---- hero info block ---- */
  function buildInfo(item) {
    var box = A.el('div', 'amb-nf-info');
    var left = A.el('div', 'amb-nf-main-col');

    /* badge row */
    left.appendChild(buildBadgeRow(item));

    /* progress bar */
    var prog = buildProgress(item);
    if (prog) { left.appendChild(prog); }

    /* meta + tech badges */
    left.appendChild(meta(item, true));

    /* tagline */
    if (item.Taglines && item.Taglines[0]) {
      left.appendChild(A.el('p', 'amb-nf-tagline', item.Taglines[0]));
    }
    /* synopsis */
    if (item.Overview) {
      left.appendChild(A.el('p', 'amb-nf-overview', item.Overview));
    }

    /* audio / subtitle track pickers */
    var audTracks = audioTracks(item);
    var subTracks = subtitleTracks(item);
    var tracksRow = A.el('div', 'amb-nf-tracks');
    if (audTracks.length) {
      tracksRow.appendChild(trackPicker(tr('audio', A.t('nfdAudio')), audTracks, 'Audio', item));
    }
    if (subTracks.length) {
      tracksRow.appendChild(trackPicker(tr('subtitles', A.t('nfdSubtitles')), subTracks, 'Subtitles', item));
    }
    if (tracksRow.children.length) { left.appendChild(tracksRow); }
    /* The TV page keeps the native selects, styled for the remote. */
    if (item.MediaSources && item.MediaSources.length && !A.isTv()) {
      var filesRow = A.el('div', 'amb-nf-files');
      filesRow.appendChild(trackPicker(A.t('nfdVersion'), [], 'Source', item));
      filesRow.appendChild(trackPicker(A.t('nfdVideo'), [], 'Video', item));
      left.appendChild(filesRow);
    }

    box.appendChild(left);

    /* right column: Cast, Genres, Director, Studio */
    var right = A.el('div', 'amb-nf-side-col');
    var people = item.People || [];
    var cast = people.filter(function (p) { return p.Type === 'Actor'; });
    if (cast.length) {
      var nodes = cast.slice(0, 4).map(function (p) { return link(p.Name, personHref(p, item)); });
      if (cast.length > 4) {
        var more = A.el('a', 'amb-nf-link amb-nf-morecast', A.t('nfdMoreCast'));
        more.href = '#';
        more.addEventListener('click', function (e) {
          e.preventDefault();
          var sec = activePage() && activePage().querySelector('.personCard');
          if (sec) { sec.closest('.verticalSection').scrollIntoView({ behavior: A.reducedMotion ? 'auto' : 'smooth', block: 'center' }); }
        });
        nodes.push(more);
      }
      right.appendChild(labelRow(A.t('nfdCast'), nodes));
    }
    if (item.Genres && item.Genres.length) {
      right.appendChild(labelRow(A.t('nfdGenres'), (item.GenreItems || item.Genres.map(function (g) { return { Name: g }; })).slice(0, 4).map(function (g) {
        return g.Id ? link(g.Name, '#/list?genreId=' + g.Id + '&serverId=' + (item.ServerId || A.api().serverId())) : A.el('span', null, g.Name);
      })));
    }
    var dir = people.filter(function (p) { return p.Type === 'Director'; });
    if (dir.length) {
      right.appendChild(labelRow(A.t('nfdDirector'), dir.slice(0, 3).map(function (p) { return link(p.Name, personHref(p, item)); })));
    }
    if (item.Studios && item.Studios.length) {
      right.appendChild(labelRow(A.t('nfdStudio'), item.Studios.slice(0, 2).map(function (s) { return A.el('span', null, s.Name); })));
    }
    box.appendChild(right);
    return box;
  }

  /* ---- fav button ---- */
  /* Always a +: a white fill means "in My List". */
  function paintFav(b, on) {
    b.classList.toggle('is-on', !!on);
  }

  function favButton(it) {
    var b = A.el('button', 'amb-nf-round');
    b.type = 'button';
    b.appendChild(A.icon('add'));
    if (typeof A.bindFavorite === 'function') {
      A.bindFavorite(b, it, function (on) { paintFav(b, on); });
    } else {
      paintFav(b, !!(it.UserData && it.UserData.IsFavorite));
    }
    return b;
  }

  /* ---- more like this cards ---- */
  function buildMore(items) {
    var sec = A.el('div', 'amb-nf-more');
    sec.appendChild(A.el('h2', 'amb-nf-h2', A.t('nfdMore')));
    var grid = A.el('div', 'amb-nf-grid');
    items.forEach(function (it) {
      var card = A.el('div', 'amb-nf-card');
      var img = A.el('a', 'amb-nf-card-img');
      img.href = A.detailsHref(it);
      img.setAttribute('aria-label', it.Name);
      var url = A.backdropOf(it, 480);
      if (url) {
        img.style.backgroundImage = 'url("' + url + '")';
      } else if (it.ImageTags && it.ImageTags.Primary) {
        img.style.backgroundImage = 'url("' + A.imageUrl(it.Id, 'Primary', it.ImageTags.Primary, 480) + '")';
        img.classList.add('is-poster');
      }
      /* logo or title */
      var logo = A.logoOf(it, 300);
      if (logo) {
        var l = A.el('img', 'amb-nf-card-logo');
        l.alt = ''; l.src = logo; l.loading = 'lazy';
        l.addEventListener('error', function () { l.replaceWith(A.el('span', 'amb-nf-card-name', it.Name)); });
        img.appendChild(l);
      } else {
        img.appendChild(A.el('span', 'amb-nf-card-name', it.Name));
      }
      var rt = runtime(it);
      if (rt) { img.appendChild(A.el('span', 'amb-nf-card-rt', rt)); }
      card.appendChild(img);

      var body = A.el('div', 'amb-nf-card-body');
      var top = A.el('div', 'amb-nf-card-top');
      var m = A.el('div', 'amb-nf-meta');
      if (it.OfficialRating) { m.appendChild(A.el('span', 'amb-nf-box', it.OfficialRating)); }
      if (it.ProductionYear) { m.appendChild(A.el('span', 'amb-nf-year', String(it.ProductionYear))); }
      top.appendChild(m);
      if (!A.cfg || A.cfg.MyListButton !== false) { top.appendChild(favButton(it)); }
      body.appendChild(top);
      if (it.Overview) { body.appendChild(A.el('p', 'amb-nf-card-ov', it.Overview)); }
      card.appendChild(body);
      grid.appendChild(card);
    });
    sec.appendChild(grid);
    return sec;
  }

  /* ---- collection (BoxSet): summary and chronological timeline ---- */
  function buildCollection(page, item, kids) {
    var films = kids.filter(function (k) { return k.Type === 'Movie' || k.Type === 'Series' || k.Type === 'Video'; });
    if (!films.length) { return null; }
    var ticks = 0;
    var seen = 0;
    films.forEach(function (f) {
      ticks += f.RunTimeTicks || 0;
      if (f.UserData && f.UserData.Played) { seen++; }
    });
    var sec = A.el('div', 'verticalSection amb-nf-coll');
    var head = A.el('div', 'amb-nf-coll-head');
    head.appendChild(A.el('h2', 'amb-nf-coll-title', A.t('nfdTimeline')));
    var sum = [films.length === 1 ? A.t('nfdFilm1') : A.t('nfdFilms', String(films.length))];
    if (ticks) { sum.push(A.duration(ticks)); }
    sum.push(A.t('nfdWatched', String(seen)).replace('{1}', String(films.length)));
    head.appendChild(A.el('div', 'amb-nf-coll-sum', sum.join(' \u00b7 ')));
    var bar = A.el('div', 'amb-nf-coll-bar');
    var fill = A.el('span');
    fill.style.width = Math.round(seen / films.length * 100) + '%';
    bar.appendChild(fill);
    head.appendChild(bar);
    sec.appendChild(head);

    var list = A.el('div', 'amb-nf-coll-list');
    films.forEach(function (f, i) {
      var row = A.el('a', 'amb-nf-coll-row focusable');
      row.href = A.detailsHref(f);
      row.appendChild(A.el('span', 'amb-nf-coll-idx', String(i + 1)));
      var thumb = A.el('span', 'amb-nf-coll-thumb');
      var url = A.backdropOf(f, 480) || A.imageUrl(f.Id, 'Primary', f.ImageTags && f.ImageTags.Primary, 480);
      if (url) { thumb.style.backgroundImage = 'url("' + url + '")'; }
      var ud = f.UserData || {};
      if (ud.Played) {
        thumb.appendChild(A.el('span', 'amb-nf-coll-seen', ''));
        thumb.lastChild.appendChild(A.icon('check'));
      } else if (ud.PlayedPercentage) {
        var pb = A.el('span', 'amb-nf-coll-prog');
        var pf = A.el('span');
        pf.style.width = Math.round(ud.PlayedPercentage) + '%';
        pb.appendChild(pf);
        thumb.appendChild(pb);
      }
      row.appendChild(thumb);
      var body = A.el('span', 'amb-nf-coll-body');
      var top = A.el('span', 'amb-nf-coll-top');
      top.appendChild(A.el('span', 'amb-nf-coll-name', f.Name));
      var meta = [];
      if (f.ProductionYear) { meta.push(String(f.ProductionYear)); }
      var rt = A.duration(f.RunTimeTicks);
      if (rt) { meta.push(rt); }
      top.appendChild(A.el('span', 'amb-nf-coll-meta', meta.join(' \u00b7 ')));
      body.appendChild(top);
      if (f.Overview) { body.appendChild(A.el('span', 'amb-nf-coll-ov', f.Overview)); }
      row.appendChild(body);
      list.appendChild(row);
    });
    sec.appendChild(list);
    return sec;
  }

  function loadCollection(page, item, s) {
    var c = A.api();
    c.getItems(c.getCurrentUserId(), {
      ParentId: item.Id,
      SortBy: 'ProductionYear,PremiereDate,SortName',
      SortOrder: 'Ascending',
      Fields: 'Overview,PrimaryImageAspectRatio,ProductionYear,RunTimeTicks',
      EnableImageTypes: 'Primary,Backdrop,Thumb',
      ImageTypeLimit: 1
    }).then(function (r) {
      if (page.getAttribute('data-nf-id') !== item.Id) { return; }
      s.coll = buildCollection(page, item, (r && r.Items) || []);
      place(page, s);
    }).catch(function () { /* keep the native grid */ });
  }

  /* ---- place content on the page ---- */
  function place(page, s) {
    page.classList.add('amb-nf');
    var content = page.querySelector('.detailPagePrimaryContent');
    if (s.info && content && !content.querySelector('.amb-nf-info')) {
      content.insertBefore(s.info, content.firstChild);
    }
    page.querySelectorAll('.amb-nf-files .amb-nf-track[hidden]').forEach(function (w) {
      if (w._late()) { w._sync(); }
    });
    /* StreamFlix order: badges sit above the title, over the artwork. */
    var badges = s.badges || (s.info && s.info.querySelector('.amb-nf-badge-row'));
    var name = page.querySelector('.nameContainer');
    if (badges && name && badges.nextElementSibling !== name) {
      s.badges = badges;
      badges.classList.add('amb-nf-badge-top');
      name.parentNode.insertBefore(badges, name);
    }
    var similar = page.querySelector('.similarContent');
    var simSec = similar && similar.closest('.verticalSection');
    if (s.more) {
      if (simSec) { simSec.classList.add('amb-nf-hidden'); }
      var host = page.querySelector('.detailPageSecondaryContainer');
      if (host && !host.querySelector('.amb-nf-more')) { host.appendChild(s.more); }
    }
    if (s.coll) {
      var native = page.querySelector('.collectionItems');
      if (native && !page.querySelector('.amb-nf-coll')) {
        native.parentNode.insertBefore(s.coll, native);
      }
      if (native) { native.classList.add('amb-nf-hidden'); }
    }
    var cast = page.querySelector('.personCard');
    var castSec = cast && cast.closest('.verticalSection');
    if (castSec) { castSec.classList.add('amb-nf-cast'); }
  }

  /* Choosing another version of a film gives that version's own item to the
     My List button: it would be saved under an id no list shows. The button
     stays on the item of the page. */
  function keepMainFavorite(page) {
    page.querySelectorAll('.mainDetailButtons .btnUserRating').forEach(function (b) {
      if (b._mainFav || typeof b.setItem !== 'function') { return; }
      b._mainFav = true;
      var setItem = b.setItem;
      b.setItem = function (it) {
        var main = page._nf && page._nf.item;
        var other = main && it && it.Id !== main.Id && (main.MediaSources || []).some(function (s) { return s.Id === it.Id; });
        if (other && b.getAttribute('data-id') === main.Id) { return; }
        setItem.call(b, it);
      };
    });
  }

  function setup(page, id) {
    page.setAttribute('data-nf-id', id);
    page.classList.remove('amb-nf', 'amb-nf-season');
    page.querySelectorAll('.amb-nf-info, .amb-nf-more, .amb-nf-badge-top, .amb-nf-coll').forEach(function (n) { n.remove(); });
    page.querySelectorAll('.amb-nf-hidden').forEach(function (n) { n.classList.remove('amb-nf-hidden'); });
    page._nf = null;
    A.getItem(id).then(function (item) {
      if (page.getAttribute('data-nf-id') !== id) { return; }
      page.classList.toggle('amb-nf-season', item.Type === 'Season');
      if (!TYPES[item.Type]) { return; }
      var s = { id: id, item: item, info: buildInfo(item), more: null };
      page._nf = s;
      keepMainFavorite(page);
      page.classList.toggle('amb-nf-series', item.Type === 'Series');
      place(page, s);
      if (item.Type === 'BoxSet') { loadCollection(page, item, s); }
      var c = A.api();
      return c.getSimilarItems(id, { userId: c.getCurrentUserId(), limit: 12, fields: CARD_FIELDS, EnableImageTypes: 'Primary,Backdrop,Thumb,Logo', ImageTypeLimit: 1 }).then(function (r) {
        if (page.getAttribute('data-nf-id') !== id || !r || !r.Items || !r.Items.length) { return; }
        var like = r.Items.filter(function (x) { return !A.isDisliked(x); });
        if (!like.length) { return; }
        s.more = buildMore(like);
        place(page, s);
      });
    }).catch(function () { /* keep stock */ });
  }

  document.addEventListener('jellyflix:user', function () {
    clearSyncTimers();
    document.querySelectorAll('.amb-nf-track').forEach(function (w) {
      if (w._close) { w._close(); }
    });
    document.querySelectorAll('.itemDetailPage').forEach(function (p) {
      var id = p.getAttribute('data-nf-id');
      if (id && typeof A.forgetItem === 'function') { A.forgetItem(id); }
      p.removeAttribute('data-nf-id');
      p._nf = null;
    });
    if (typeof A.schedule === 'function') { A.schedule(); }
  });
  document.addEventListener('jellyflix:config', function () {
    clearSyncTimers();
    document.querySelectorAll('.itemDetailPage').forEach(function (p) {
      p.removeAttribute('data-nf-id');
      p._nf = null;
    });
    if (typeof A.schedule === 'function') { A.schedule(); }
  });

  A.module('nf-details', {
    route: function () {
      clearSyncTimers();
      document.querySelectorAll('.amb-nf-track').forEach(function (w) {
        if (w._close) { w._close(); }
      });
    },
    run: function (route) {
      if (route !== '/details') { return; }
      var page = activePage();
      var id = A.hashParams().get('id');
      if (!page || !id || !A.api()) { return; }
      if (page.getAttribute('data-nf-id') !== id) { setup(page, id); return; }
      if (page._nf && page._nf.id === id) { place(page, page._nf); }
    }
  });
})();
