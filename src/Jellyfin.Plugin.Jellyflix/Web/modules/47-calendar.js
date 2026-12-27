/* Jellyflix module: calendar
   A week of episodes airing for followed series (or everything in the
   library), grouped Monday to Sunday in the full-screen panel shared by the
   other Jellyflix panels (40-me.js). Dates are local calendar dates, so no
   UTC shift can move an episode to the previous day. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.el || !A.panel) { return; }

  if (typeof A.addStrings === 'function') {
    A.addStrings({
      en: {
        calTitle: 'Calendar', calMenu: 'Calendar', calPrev: 'Previous week', calNext: 'Next week',
        calToday: 'Today', calFollowing: 'Following', calTrending: 'Trending', calAll: 'All',
        calLibrary: 'Library', calAllLibraries: 'All libraries',
        calEmpty: 'No episodes scheduled this week.', calTrendingOff: 'Trending needs a TMDb API key in the Jellyflix settings. Showing local suggestions instead.', calError: 'Could not load the calendar.',
        calRetry: 'Retry', calLoading: 'Loading\u2026', calTba: 'TBA'
      },
      fr: {
        calTitle: 'Calendrier', calMenu: 'Calendrier', calPrev: 'Semaine pr\u00e9c\u00e9dente', calNext: 'Semaine suivante',
        calToday: 'Aujourd\u2019hui', calFollowing: 'Abonnements', calTrending: 'Tendances', calAll: 'Tout',
        calLibrary: 'Biblioth\u00e8que', calAllLibraries: 'Toutes les biblioth\u00e8ques',
        calEmpty: 'Aucun \u00e9pisode pr\u00e9vu cette semaine.', calTrendingOff: 'Tendances n\u00e9cessite une cl\u00e9 API TMDb dans les param\u00e8tres Jellyflix.', calError: 'Impossible de charger le calendrier.',
        calRetry: 'R\u00e9essayer', calLoading: 'Chargement\u2026', calTba: '\u00c0 annoncer'
      },
      de: {
        calTitle: 'Kalender', calMenu: 'Kalender', calPrev: 'Vorherige Woche', calNext: 'N\u00e4chste Woche',
        calToday: 'Heute', calFollowing: 'Abonniert', calTrending: 'Im Trend', calAll: 'Alle',
        calLibrary: 'Mediathek', calAllLibraries: 'Alle Mediatheken',
        calEmpty: 'Diese Woche sind keine Folgen geplant.', calTrendingOff: 'Im Trend ben\u00f6tigt einen TMDb-API-Schl\u00fcssel in den Jellyflix-Einstellungen.', calError: 'Der Kalender konnte nicht geladen werden.',
        calRetry: 'Erneut versuchen', calLoading: 'Wird geladen\u2026', calTba: 'Noch offen'
      },
      es: {
        calTitle: 'Calendario', calMenu: 'Calendario', calPrev: 'Semana anterior', calNext: 'Semana siguiente',
        calToday: 'Hoy', calFollowing: 'Siguiendo', calTrending: 'Tendencias', calAll: 'Todo',
        calLibrary: 'Biblioteca', calAllLibraries: 'Todas las bibliotecas',
        calEmpty: 'No hay episodios programados esta semana.', calTrendingOff: 'Tendencias necesita una clave API de TMDb en los ajustes de Jellyflix.', calError: 'No se pudo cargar el calendario.',
        calRetry: 'Reintentar', calLoading: 'Cargando\u2026', calTba: 'Por anunciar'
      }
    });
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function localISO(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) { return null; }
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function mondayOf(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  }

  function locale() {
    return document.documentElement.lang || 'en';
  }

  function fmtDate(d, opts) {
    try {
      return d.toLocaleDateString(locale(), opts);
    } catch (e) {
      try { return d.toLocaleDateString('en', opts); } catch (e2) { return ''; }
    }
  }

  function cap(s) {
    s = String(s || '');
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  function epCode(ev) {
    var s = ev && ev.SeasonNumber;
    var e = ev && ev.EpisodeNumber;
    if (s !== null && s !== undefined && e !== null && e !== undefined && s !== '' && e !== '' && isFinite(Number(s)) && isFinite(Number(e))) {
      return 'S' + pad2(Math.max(0, Math.floor(Number(s)))) + 'E' + pad2(Math.max(0, Math.floor(Number(e))));
    }
    var d = parseISO(ev && ev.Date);
    if (d) {
      return fmtDate(d, { year: 'numeric', month: 'short', day: 'numeric' });
    }
    return '';
  }

  function serverId() {
    var c = A.api();
    try {
      return (c && typeof c.serverId === 'function' && c.serverId()) || '';
    } catch (e) {
      return '';
    }
  }

  function openCalendar() {
    if (typeof A.panelOpen === 'function' && A.panelOpen() && typeof A.closePanel === 'function') {
      try { A.closePanel(true); } catch (e) { /* ignore */ }
    }
    var state = { start: mondayOf(new Date()), filter: 'following', library: '', gen: 0, closed: false, timer: null };
    A.panel({
      cls: 'nf-cal-panel',
      title: A.t('calTitle'),
      onClose: function () {
        state.closed = true;
        state.gen++;
        if (state.timer) {
          clearTimeout(state.timer);
          state.timer = null;
        }
      },
      build: function (body, node) {
        build(body, node, state);
      }
    });
  }

  function build(body, node, state) {
    var root = A.el('div', 'nf-cal');
    var bar = A.el('div', 'nf-cal-toolbar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', A.t('calTitle'));

    var nav = A.el('div', 'nf-cal-nav');

    function iconButton(cls, iconName, label) {
      var b = A.el('button', 'nf-cal-btn ' + cls);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.appendChild(A.icon(iconName));
      return b;
    }

    var prev = iconButton('nf-cal-prev', 'chevron_left', A.t('calPrev'));
    var range = A.el('span', 'nf-cal-range');
    range.setAttribute('aria-live', 'polite');
    var next = iconButton('nf-cal-next', 'chevron_right', A.t('calNext'));
    nav.appendChild(prev);
    nav.appendChild(range);
    nav.appendChild(next);

    var today = A.el('button', 'nf-cal-btn nf-cal-today', A.t('calToday'));
    today.type = 'button';
    today.title = A.t('calToday');
    today.setAttribute('aria-label', A.t('calToday'));

    var filters = A.el('div', 'nf-cal-filters');
    filters.setAttribute('role', 'group');
    var tmdbAvailable = !(A.cfg && A.cfg.HasTmdb === false);

    function chip(filter, label) {
      var b = A.el('button', 'nf-cal-chip', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.filter === filter));
      b.addEventListener('click', function () {
        if (state.filter === filter || state.closed || !node.isConnected) { return; }
        state.filter = filter;
        paintFilters();
        load();
      });
      return b;
    }

    var follow = chip('following', A.t('calFollowing'));
    var trending = chip('trending', A.t('calTrending'));
    if (!tmdbAvailable) {
      trending.title = A.t('calTrendingOff');
      trending.setAttribute('aria-description', A.t('calTrendingOff'));
    }
    var all = chip('all', A.t('calAll'));
    filters.appendChild(follow);
    filters.appendChild(trending);
    filters.appendChild(all);

    var library = A.el('select', 'nf-cal-library');
    library.setAttribute('aria-label', A.t('calLibrary'));
    library.title = A.t('calLibrary');
    var allLibs = A.el('option', null, A.t('calAllLibraries'));
    allLibs.value = '';
    library.appendChild(allLibs);
    library.hidden = true;
    library.addEventListener('change', function () {
      if (state.closed || !node.isConnected) { return; }
      state.library = library.value || '';
      load();
    });

    var retry = A.el('button', 'nf-cal-btn nf-cal-retry');
    retry.type = 'button';
    retry.title = A.t('calRetry');
    retry.setAttribute('aria-label', A.t('calRetry'));
    retry.appendChild(A.icon('refresh'));
    retry.appendChild(A.el('span', 'nf-cal-retry-label', A.t('calRetry')));
    retry.hidden = true;
    retry.addEventListener('click', function () {
      if (state.closed || !node.isConnected) { return; }
      load();
    });

    bar.appendChild(nav);
    bar.appendChild(today);
    // One group: on a phone it is a single line that scrolls sideways.
    var pick = A.el('div', 'nf-cal-pick');
    pick.appendChild(filters);
    pick.appendChild(library);
    bar.appendChild(pick);
    bar.appendChild(retry);

    var loading = A.el('p', 'nf-cal-state nf-cal-loading', A.t('calLoading'));
    loading.setAttribute('role', 'status');
    loading.setAttribute('aria-live', 'polite');
    loading.hidden = true;

    var empty = A.el('p', 'nf-cal-state nf-cal-empty', A.t('calEmpty'));
    empty.setAttribute('role', 'status');
    empty.hidden = true;

    var error = A.el('div', 'nf-cal-state nf-cal-error');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    error.appendChild(A.el('p', 'nf-cal-error-msg', A.t('calError')));

    var grid = A.el('div', 'nf-cal-grid');
    grid.setAttribute('role', 'region');
    grid.setAttribute('aria-label', A.t('calTitle'));

    root.appendChild(bar);
    root.appendChild(loading);
    root.appendChild(empty);
    root.appendChild(error);
    root.appendChild(grid);
    body.appendChild(root);

    var days = [];

    function paintFilters() {
      var map = { following: follow, trending: trending, all: all };
      Array.prototype.forEach.call(filters.children, function (b) {
        var on = b === (map[state.filter] || follow);
        b.setAttribute('aria-pressed', String(on));
      });
    }

    function loadLibraries() {
      var c = A.api();
      if (!c || typeof c.getUserViews !== 'function' || typeof c.getCurrentUserId !== 'function') { return; }
      var req;
      try {
        req = c.getUserViews({}, c.getCurrentUserId());
      } catch (e) { return; }
      Promise.resolve(req).then(function (res) {
        if (state.closed || !node.isConnected) { return; }
        var items = (res && Array.isArray(res.Items)) ? res.Items : (Array.isArray(res) ? res : []);
        items = items.filter(function (v) {
          if (!v || !v.Id || !v.Name) { return false; }
          var t = String(v.CollectionType || '').toLowerCase();
          return !t || t === 'tvshows' || t === 'mixed';
        });
        if (items.length === 0) {
          library.hidden = true;
          return;
        }
        items.forEach(function (v) {
          var opt = A.el('option', null, v.Name);
          opt.value = String(v.Id);
          library.appendChild(opt);
        });
        library.hidden = false;
      }, function () { /* optional filter */ });
    }

    function paintRange() {
      var end = addDays(state.start, 6);
      var from = { day: 'numeric', month: 'short' };
      var to = { day: 'numeric', month: 'short' };
      if (end.getFullYear() !== state.start.getFullYear()) { from.year = 'numeric'; }
      if (from.year || end.getFullYear() !== new Date().getFullYear()) { to.year = 'numeric'; }
      // Narrow screens break the line after the dash, never inside a date.
      var text = (fmtDate(state.start, from) + ' \u2013').replace(/ /g, '\u00a0') + ' ' + fmtDate(end, to).replace(/ /g, '\u00a0');
      range.textContent = text;
      range.title = text;
    }

    function renderDays() {
      grid.textContent = '';
      days = [];
      var todayIso = localISO(new Date());
      paintRange();
      for (var i = 0; i < 7; i++) {
        var d = addDays(state.start, i);
        var iso = localISO(d);
        var isToday = iso === todayIso;
        var dayEl = A.el('section', 'nf-cal-day' + (isToday ? ' is-today' : ''));
        var weekday = cap(fmtDate(d, { weekday: 'long' }));
        var dateText = fmtDate(d, { day: 'numeric', month: 'short' });
        var fullLabel = (weekday ? weekday + ' ' : '') + dateText;
        dayEl.setAttribute('aria-label', fullLabel);
        if (isToday) { dayEl.setAttribute('aria-current', 'date'); }
        var head = A.el('h2', 'nf-cal-day-head');
        head.appendChild(A.el('span', 'nf-cal-dow', weekday));
        head.appendChild(A.el('span', 'nf-cal-date', dateText));
        dayEl.appendChild(head);
        var list = A.el('div', 'nf-cal-day-events');
        dayEl.appendChild(list);
        grid.appendChild(dayEl);
        days.push({ date: iso, node: dayEl, list: list });
      }
    }

    function eventCard(ev) {
      var sid = ev.SeriesId || '';
      var seriesName = ev.SeriesName || '';
      var code = epCode(ev);
      var epName = String(ev.EpisodeName || '').trim();
      if (!epName || epName === 'TBA') { epName = A.t('calTba'); }
      var tag = ev.SeriesPrimaryImageTag || '';
      var card = A.el(sid ? 'a' : 'div', 'nf-cal-ev');
      if (sid) {
        card.href = '#/details?id=' + sid + '&serverId=' + serverId();
      }
      var bits = [];
      if (seriesName) { bits.push(seriesName); }
      if (code) { bits.push(code); }
      bits.push(epName);
      var label = bits.join(' \u2014 ');
      card.setAttribute('aria-label', label);
      card.title = label;

      var poster = A.el('span', 'nf-cal-poster');
      var url = null;
      if (tag && sid && typeof A.imageUrl === 'function') {
        try { url = A.imageUrl(sid, 'Primary', tag, 240); } catch (e) { url = null; }
      }
      if (url) {
        var img = A.el('img', 'nf-cal-poster-img');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = url;
        img.addEventListener('error', function () {
          if (img.parentNode === poster) {
            poster.removeChild(img);
            poster.appendChild(A.icon('tv'));
          }
        });
        poster.appendChild(img);
      } else {
        poster.appendChild(A.icon('tv'));
      }
      card.appendChild(poster);

      var txt = A.el('span', 'nf-cal-ev-txt');
      txt.appendChild(A.el('span', 'nf-cal-ev-title', seriesName || '\u2014'));
      var sub = A.el('span', 'nf-cal-ev-sub');
      if (code) { sub.appendChild(A.el('span', 'nf-cal-code', code)); }
      sub.appendChild(A.el('span', 'nf-cal-epname', epName));
      txt.appendChild(sub);
      card.appendChild(txt);
      return card;
    }

    function showLoading() {
      retry.hidden = true;
      empty.hidden = true;
      error.hidden = true;
      loading.hidden = false;
      grid.hidden = true;
      grid.classList.add('is-loading');
      grid.setAttribute('aria-busy', 'true');
    }

    function showError() {
      loading.hidden = true;
      empty.hidden = true;
      error.hidden = false;
      grid.hidden = true;
      grid.classList.remove('is-loading');
      grid.removeAttribute('aria-busy');
      retry.hidden = false;
    }

    function showEvents(events) {
      loading.hidden = true;
      error.hidden = true;
      retry.hidden = true;
      grid.classList.remove('is-loading');
      grid.removeAttribute('aria-busy');

      var byDay = {};
      events.forEach(function (ev) {
        if (!ev || typeof ev !== 'object') { return; }
        var key = String(ev.Date || '').slice(0, 10);
        if (!key) { return; }
        if (!byDay[key]) { byDay[key] = []; }
        byDay[key].push(ev);
      });

      renderDays();
      var total = 0;
      days.forEach(function (day) {
        var evs = byDay[day.date] || [];
        if (!evs.length) {
          var none = A.el('span', 'nf-cal-day-none', '\u2014');
          none.setAttribute('aria-hidden', 'true');
          day.list.appendChild(none);
          return;
        }
        total += evs.length;
        day.node.classList.add('has-events');
        evs.forEach(function (ev) {
          day.list.appendChild(eventCard(ev));
        });
      });

      if (!total) {
        empty.textContent = state.filter === 'trending' && !tmdbAvailable
          ? A.t('calTrendingOff')
          : A.t('calEmpty');
        grid.hidden = true;
        empty.hidden = false;
      } else {
        grid.hidden = false;
        empty.hidden = true;
        showToday();
      }
    }

    /* Stacked days (phones, narrow windows): start at today, under the bar. */
    function showToday() {
      var day = grid.querySelector('.is-today');
      if (!day) { return; }
      var box = body.getBoundingClientRect();
      var r = day.getBoundingClientRect();
      var top = box.top + bar.offsetHeight;
      if (r.top < top || r.bottom > box.bottom) { body.scrollTop += r.top - top - 8; }
    }

    function load() {
      if (state.closed || !node.isConnected) { return; }
      state.gen++;
      var gen = state.gen;
      var start = localISO(state.start);
      var filter = state.filter;
      showLoading();
      var c = A.api();
      if (!c || typeof c.getJSON !== 'function' || typeof c.getUrl !== 'function') {
        showError();
        return;
      }
      var params = { start: start, days: 7, filter: filter, tzOffset: new Date().getTimezoneOffset() };
      if (state.library) { params.library = state.library; }
      var req;
      try {
        req = c.getJSON(c.getUrl('Jellyflix/Calendar', params));
      } catch (e) {
        showError();
        return;
      }
      Promise.resolve(req).then(function (data) {
        if (state.closed || gen !== state.gen || !node.isConnected) { return; }
        var list = Array.isArray(data)
          ? data
          : (data && Array.isArray(data.Items) ? data.Items : (data && Array.isArray(data.Events) ? data.Events : []));
        showEvents(list);
      }, function () {
        if (state.closed || gen !== state.gen || !node.isConnected) { return; }
        showError();
      });
    }

    function shiftWeek(delta) {
      if (state.closed || !node.isConnected) { return; }
      state.start = addDays(state.start, delta);
      renderDays();
      load();
    }

    prev.addEventListener('click', function () { shiftWeek(-7); });
    next.addEventListener('click', function () { shiftWeek(7); });
    today.addEventListener('click', function () {
      if (state.closed || !node.isConnected) { return; }
      var m = mondayOf(new Date());
      if (localISO(m) === localISO(state.start)) { showToday(); return; }
      state.start = m;
      renderDays();
      load();
    });

    paintFilters();
    loadLibraries();
    renderDays();
    load();
  }

  A.openCalendar = openCalendar;
  if (Array.isArray(A.menuItems) && !A.menuItems.some(function (m) { return m && m.label === 'calMenu'; })) {
    A.menuItems.push({ icon: 'event', label: 'calMenu', run: openCalendar });
  }
})();
