/* Jellyflix module: requests
   Home row "My Requests": what the user asked for in Seerr, how far it is and
   how long is left. The server gives the list, already sorted. While something
   is on its way and Home is on screen, the cards are updated in place every
   minute. No requests, or no answer: no row. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.el) { return; }

  A.addStrings({
    en: {
      rqTitle: 'My Requests', rqPending: 'Waiting for approval', rqSearching: 'Searching', rqUnreleased: 'Not released yet', rqOut: 'Out {0}',
      rqDownloading: 'Downloading', rqImporting: 'Almost ready', rqPartial: 'Partly available', rqAvailable: 'Available', rqDeclined: 'Declined', rqFailed: 'Failed',
      rqLeft: '{0} left', rqMinutes: '{0} min', rqHours: '{0} h', rqHoursMinutes: '{0} h {1} min', rqDays: '{0} d'
    },
    fr: {
      rqTitle: 'Mes demandes', rqPending: 'En attente', rqSearching: 'Recherche en cours', rqUnreleased: 'Pas encore sorti', rqOut: 'Sortie le {0}',
      rqDownloading: 'En cours', rqImporting: 'Bient\u00f4t pr\u00eat', rqPartial: 'Disponible en partie', rqAvailable: 'Disponible', rqDeclined: 'Refus\u00e9e', rqFailed: '\u00c9chec',
      rqLeft: 'reste {0}', rqMinutes: '{0} min', rqHours: '{0} h', rqHoursMinutes: '{0} h {1}', rqDays: '{0} j'
    },
    de: {
      rqTitle: 'Meine Anfragen', rqPending: 'Wartet auf Freigabe', rqSearching: 'Wird gesucht', rqUnreleased: 'Noch nicht erschienen', rqOut: 'Erscheint am {0}',
      rqDownloading: 'Wird geladen', rqImporting: 'Fast fertig', rqPartial: 'Teilweise verf\u00fcgbar', rqAvailable: 'Verf\u00fcgbar', rqDeclined: 'Abgelehnt', rqFailed: 'Fehlgeschlagen',
      rqLeft: 'noch {0}', rqMinutes: '{0} Min.', rqHours: '{0} Std.', rqHoursMinutes: '{0}:{1} Std.', rqDays: '{0} T.'
    },
    es: {
      rqTitle: 'Mis solicitudes', rqPending: 'Pendiente de aprobaci\u00f3n', rqSearching: 'Buscando', rqUnreleased: 'A\u00fan no estrenado', rqOut: 'Se estrena el {0}',
      rqDownloading: 'Descargando', rqImporting: 'Casi listo', rqPartial: 'Disponible en parte', rqAvailable: 'Disponible', rqDeclined: 'Rechazada', rqFailed: 'Error',
      rqLeft: 'quedan {0}', rqMinutes: '{0} min', rqHours: '{0} h', rqHoursMinutes: '{0} h {1} min', rqDays: '{0} d'
    }
  });

  var EVERY_MS = 60 * 1000;
  var FRESH_MS = 3 * 1000;
  var LOOK = {
    pending: ['rqPending', 'hourglass_empty'],
    searching: ['rqSearching', 'search'],
    unreleased: ['rqUnreleased', 'event'],
    downloading: ['rqDownloading', 'file_download'],
    importing: ['rqImporting', 'file_download'],
    partial: ['rqPartial', 'check_circle'],
    available: ['rqAvailable', 'check_circle'],
    declined: ['rqDeclined', 'block'],
    failed: ['rqFailed', 'error']
  };
  // The row of the home page now in memory.
  var st = null;
  var timer = null;

  /* ---------------- texts ---------------- */

  // A number and its unit stay on the same line.
  function glue(s) { return s.replace(/ /g, '\u00a0'); }

  function percent(n) {
    try {
      return (n / 100).toLocaleString(A.lang(), { style: 'percent', maximumFractionDigits: 0 });
    } catch (e) {
      return Math.round(n) + '%';
    }
  }

  function wait(minutes) {
    var m = Math.max(1, Math.round(minutes));
    if (m < 60) { return A.t('rqMinutes', m); }
    if (m >= 1440) { return A.t('rqDays', Math.round(m / 1440)); }
    var rest = m % 60;
    return rest ? A.t('rqHoursMinutes', Math.floor(m / 60)).replace('{1}', (rest < 10 ? '0' : '') + rest) : A.t('rqHours', m / 60);
  }

  function dateText(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
    if (!m) { return ''; }
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    var opts = { day: 'numeric', month: 'short' };
    if (Math.abs(d - Date.now()) > 300 * 86400000) { opts.year = 'numeric'; }
    try {
      return d.toLocaleDateString(document.documentElement.lang || A.lang(), opts);
    } catch (e) {
      return m[0];
    }
  }

  function done(it) {
    return it.Status === 'downloading' && it.Progress != null ? percent(it.Progress) : '';
  }

  function left(it) {
    return it.Status === 'downloading' && it.MinutesLeft != null ? glue(A.t('rqLeft', wait(it.MinutesLeft))) : '';
  }

  function statusText(it) {
    if (it.Status === 'unreleased') {
      var date = dateText(it.ReleaseDate);
      if (date) { return A.t('rqOut', glue(date)); }
    }
    return A.t(LOOK[it.Status][0]);
  }

  /* ---------------- cards ---------------- */

  function posterUrl(it) {
    return it.Poster ? A.api().getUrl('Jellyflix/CalendarPoster/' + encodeURIComponent(it.Poster.replace(/^\//, ''))) : '';
  }

  /* Not in the library: its Seerr page in Jellyfin Enhanced, else the link to
     TMDb, which a TV has no use for. */
  function onClick(e) {
    var it = e.currentTarget._request;
    if (it.ItemId) { return; }
    var je = window.JellyfinEnhanced || {};
    var seerr = je.pluginConfig && je.pluginConfig.JellyseerrEnabled && je.jellyseerrMoreInfo;
    if (seerr && typeof seerr.open === 'function') {
      e.preventDefault();
      seerr.open(Number(it.TmdbId), it.Type);
    } else if (A.isTv()) {
      e.preventDefault();
    }
  }

  function setText(node, text) {
    if (node.textContent !== text) { node.textContent = text; }
  }

  /* Draws a request on its card, new or already on screen. */
  function paint(wrap, it) {
    var a = wrap._cardLink;
    var ui = wrap._ui;
    var look = LOOK[it.Status];
    a._request = it;
    // The TV layout shows the focused title above the rows.
    a._stage = { Name: it.Title || '\u2014', ProductionYear: it.Year, Overview: [statusText(it), done(it), left(it)].filter(Boolean).join(' \u00b7 ') };
    a._item = it.ItemId ? { Id: it.ItemId, Type: it.Type === 'tv' ? 'Series' : 'Movie', Name: it.Title } : null;
    if (it.ItemId) {
      a.href = A.detailsHref({ Id: it.ItemId });
      a.removeAttribute('target');
      a.removeAttribute('rel');
      // What the hover card needs: only for titles it can open.
      a.setAttribute('data-id', it.ItemId);
      a.setAttribute('data-type', it.Type === 'tv' ? 'Series' : 'Movie');
      a.setAttribute('data-serverid', A.api().serverId());
    } else {
      a.href = 'https://www.themoviedb.org/' + it.Type + '/' + Number(it.TmdbId);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      ['data-id', 'data-type', 'data-serverid'].forEach(function (k) { a.removeAttribute(k); });
    }

    var url = posterUrl(it);
    if (ui.url !== url) {
      ui.url = url;
      ui.img.hidden = !url;
      if (url) { ui.img.src = url; } else { ui.img.removeAttribute('src'); }
    }

    var moving = it.Status === 'downloading' || it.Status === 'importing';
    var full = it.Status === 'importing' ? 100 : it.Progress;
    ui.bar.hidden = !moving || full == null;
    ui.fill.style.width = Math.max(2, Math.min(100, full || 0)) + '%';

    var text = statusText(it);
    var title = it.Title || '\u2014';
    wrap.setAttribute('data-status', it.Status);
    ui.sign.className = 'material-icons ' + look[1];
    setText(ui.title, title);
    setText(ui.text, text);
    setText(ui.left, left(it));
    setText(ui.done, done(it));
    // The shade behind the percentage comes with it.
    if (!done(it)) { ui.done.remove(); } else if (!ui.done.parentNode) { ui.bar.parentNode.insertBefore(ui.done, ui.bar); }
    var name = title + (it.Year ? ' (' + it.Year + ')' : '');
    a.title = name;
    a.setAttribute('aria-label', [name, (text + ' ' + done(it)).trim(), left(it)].filter(Boolean).join(' \u00b7 '));
  }

  function card(it) {
    var wrap = A.el('div', 'nf-card-wrap nf-rq');
    var a = A.el('a', 'card nf-card focusable');
    var art = A.el('div', 'cardScalable nf-card-art nf-baked');
    art.appendChild(A.icon(it.Type === 'tv' ? 'tv' : 'movie'));
    var img = A.el('img', 'nf-rq-poster');
    img.alt = '';
    img.decoding = 'async';
    img.addEventListener('error', function () {
      img.hidden = true;
      wrap._ui.url = null; // the next update tries again
    });
    art.appendChild(img);
    var bar = A.el('div', 'nf-progress');
    var fill = A.el('div', 'nf-progress-fill');
    bar.appendChild(fill);
    var pct = A.el('div', 'nf-card-sub');
    art.appendChild(bar);
    a.appendChild(art);
    var title = A.el('div', 'nf-rq-title');
    a.appendChild(title);
    var status = A.el('div', 'nf-rq-status');
    var sign = A.icon('');
    var lines = A.el('div');
    var text = A.el('div');
    var rest = A.el('div');
    lines.appendChild(text);
    lines.appendChild(rest);
    status.appendChild(sign);
    status.appendChild(lines);
    a.appendChild(status);
    a.addEventListener('click', onClick);
    wrap.appendChild(a);
    wrap._cardLink = a;
    wrap._key = it.Id;
    wrap._ui = { img: img, bar: bar, fill: fill, title: title, sign: sign, text: text, left: rest, done: pct, url: null };
    paint(wrap, it);
    return wrap;
  }

  /* ---------------- data ---------------- */

  /* now: the user may just have requested something in Seerr. */
  function ask(now) {
    return Promise.resolve().then(function () {
      var c = A.api();
      return c.getJSON(c.getUrl('Jellyflix/Requests', now ? { refresh: true } : {}));
    }).then(function (data) {
      if (data && data.Failed) { throw new Error('Seerr did not answer'); }
      var seen = {};
      return ((data && data.Enabled !== false && data.Items) || []).filter(function (it) {
        return it && LOOK[it.Status] && (it.Type === 'movie' || it.Type === 'tv');
      }).map(function (it) {
        return Object.assign({}, it, { Id: it.Type + ':' + it.TmdbId });
      }).filter(function (it) {
        var first = !seen[it.Id];
        seen[it.Id] = true;
        return first;
      });
    });
  }

  /* Whether the row was there last time: its place is kept while the answer
     comes, so the rows below do not move. Without it, nothing is shown. */
  function memory() { return 'jellyflix-requests-' + A.userKey(); }

  function hadRow() {
    try { return localStorage.getItem(memory()) === '1'; } catch (e) { return false; }
  }

  function keep(list) {
    try {
      if (list.length) { localStorage.setItem(memory(), '1'); } else { localStorage.removeItem(memory()); }
    } catch (e) { /* storage blocked */ }
  }

  function note(mine, list) {
    mine.at = Date.now();
    mine.moving = list.some(function (it) { return it.Status === 'downloading' || it.Status === 'importing'; });
    keep(list);
  }

  /* ---------------- row ---------------- */

  function show(mine, answer) {
    var row = mine.ctx.make('requests', A.t('rqTitle'), function () {
      return answer.then(function (list) { return { items: list, min: 1 }; });
    }, { renderItem: card });
    row.classList.add('nf-rq-row');
    row.hidden = !hadRow();
    mine.row = row;
    mine.ctx.add(row);
    return row._ambLoad();
  }

  /* arrange: also follow the order of the server. Only when Home opens: cards
     do not move under the eyes of the user. */
  function update(mine, list, arrange) {
    var row = mine.row;
    if (!row || !row.isConnected) {
      if (list.length) { show(mine, Promise.resolve(list)); }
      return;
    }
    var track = row.querySelector('.nf-row-track');
    var old = {};
    Array.prototype.forEach.call(track.querySelectorAll('.nf-rq:not(.is-leaving)'), function (w) { old[w._key] = w; });
    arrange = arrange && !row.contains(document.activeElement);
    var last = null;
    list.forEach(function (it) {
      var w = old[it.Id];
      var fresh = !w;
      if (fresh) { w = card(it); } else { paint(w, it); }
      delete old[it.Id];
      var place = last ? last.nextSibling : track.firstChild;
      if ((fresh || arrange) && place !== w) { track.insertBefore(w, place); }
      last = w;
    });
    Object.keys(old).forEach(function (k) { mine.ctx.drop(old[k]._cardLink); });
    row._ambPaint();
  }

  function visible(mine) {
    return mine === st && mine.ctx.host.isConnected && mine.ctx.onHome() && !document.hidden;
  }

  function arm() {
    clearTimeout(timer);
    timer = null;
    if (st && st.moving && !st.busy && visible(st)) {
      timer = setTimeout(refresh, Math.max(0, st.at + EVERY_MS - Date.now()));
    }
  }

  function refresh(arrange) {
    var mine = st;
    clearTimeout(timer);
    timer = null;
    if (!mine || mine.busy || !visible(mine)) { return; }
    mine.busy = true;
    ask(arrange === true).then(function (list) {
      if (mine !== st || !mine.ctx.host.isConnected) { return; }
      note(mine, list);
      update(mine, list, arrange === true);
    }, function () {
      mine.at = Date.now(); // what is on screen stays, next try in a minute
    }).then(function () {
      mine.busy = false;
      arm();
    });
  }

  /* Called by the home rows each time they are built. */
  A.requestsRow = function (ctx) {
    var mine = st = { ctx: ctx, row: null, at: 0, moving: false, busy: true };
    // Until the answer, Home cannot say that it has nothing to show.
    ctx.host._ambBusy++;
    show(mine, ask(true).then(function (list) {
      if (mine === st) { note(mine, list); }
      return list;
    }, function () {
      mine.at = Date.now();
      mine.moving = true; // tried again in a minute
      return [];
    })).then(function () {
      ctx.host._ambBusy--;
      mine.busy = false;
      A.schedule();
      arm();
    });
  };

  document.addEventListener('visibilitychange', arm);

  A.module('requests', {
    route: function () {
      if (st && !st.busy && visible(st) && Date.now() - st.at > FRESH_MS) {
        refresh(true);
      } else {
        arm();
      }
    }
  });
})();
