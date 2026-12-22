/* Jellyflix module: episodes
   Netflix/Plex style episode rows on season pages, nicer season cards on
   series pages, optional spoiler blur of unwatched episodes. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: { epTitle: 'Episodes', epLabel: 'Episode {0}', epSpecial: 'Special', epCount: '{0} episodes', epCount1: '1 episode', epLeft: '{0} left', epSeen: 'Watched', epSeasonSeen: 'Mark season as watched', epSeasonDone: 'Season watched', epOf: '{0} watched' },
    fr: { epTitle: '\u00c9pisodes', epLabel: 'Épisode {0}', epSpecial: 'Spécial', epCount: '{0} épisodes', epCount1: '1 épisode', epLeft: '{0} \u00e0 voir', epSeen: 'Vu', epSeasonSeen: 'Marquer la saison comme vue', epSeasonDone: 'Saison vue', epOf: '{0} vus' },
    de: { epTitle: 'Folgen', epLabel: 'Folge {0}', epSpecial: 'Special', epCount: '{0} Folgen', epCount1: '1 Folge', epLeft: 'noch {0}', epSeen: 'Gesehen', epSeasonSeen: 'Staffel als gesehen markieren', epSeasonDone: 'Staffel gesehen', epOf: '{0} gesehen' },
    es: { epTitle: 'Episodios', epLabel: 'Episodio {0}', epSpecial: 'Especial', epCount: '{0} episodios', epCount1: '1 episodio', epLeft: 'quedan {0}', epSeen: 'Visto', epSeasonSeen: 'Marcar temporada como vista', epSeasonDone: 'Temporada vista', epOf: '{0} vistos' }
  });

  var root = document.documentElement;
  var cache = {}; /* parentId -> { at: ms, map: {id: item}, pending: bool } */
  var TTL = 15000;

  function page() {
    return document.querySelector('.itemDetailPage:not(.hide)');
  }

  function fetchChildren(parentId, types) {
    var c = cache[parentId];
    if (c && (c.pending || Date.now() - c.at < TTL)) { return c; }
    var api = A.api();
    if (!api) { return null; }
    c = cache[parentId] = { at: Date.now(), map: c ? c.map : null, gen: c ? c.gen : 0, pending: true };
    try {
      api.getItems(api.getCurrentUserId(), {
        ParentId: parentId,
        IncludeItemTypes: types,
        Fields: 'UserData,PremiereDate,ChildCount,RecursiveItemCount,RunTimeTicks',
        EnableImages: false
      }).then(function (res) {
        var map = {};
        ((res && res.Items) || []).forEach(function (it) { map[it.Id] = it; });
        c.map = map;
        c.pending = false;
        c.at = Date.now();
        c.gen = (c.gen || 0) + 1;
        try { decorateAll(); } catch (e) { /* silent */ }
        if (A.schedule) { A.schedule(); }
      }, function () { c.pending = false; });
    } catch (e) { c.pending = false; }
    return c;
  }

  function fmtDate(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d)) { return ''; }
      return d.toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) { return ''; }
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
      label.textContent = item.IndexNumber != null ? A.t('epLabel', item.IndexNumber) : A.t('epSpecial');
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
      var n = item ? item.IndexNumber : null;
      if (n == null) {
        var lm = /(\d+)/.exec(label.textContent || '');
        n = lm ? lm[1] : '';
      }
      num.textContent = n != null ? String(n) : '';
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
  var series = { id: null, node: null, seasons: null, cur: null, nextId: null, reqs: {} };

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
    var rows = box.querySelectorAll('.amb-eps-row');
    if (s && rows.length) {
      var seen = box.querySelectorAll('.amb-eps-row.is-played').length;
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
    var api = A.api();
    if (!api) { return; }
    api.getSeasons(show.Id, { userId: api.getCurrentUserId(), fields: 'ChildCount,RecursiveItemCount' }).then(function (r) {
      if (series !== st || !box.isConnected || !r || !r.Items || !r.Items.length) { return; }
      st.seasons = r.Items;
      var cur = r.Items.filter(function (s) { return s.Id === st.cur; })[0];
      var rows = box.querySelectorAll('.amb-eps-row').length;
      if (cur && rows - box.querySelectorAll('.amb-eps-row.is-played').length !== ((cur.UserData || {}).UnplayedItemCount || 0)) {
        st.reqs = {};
        showSeason(box, show, st.cur);
        afterChange(show);
      } else {
        paintCounts(box);
      }
    }).catch(function () { /* keep the old counts */ });
  }

  document.addEventListener('jellyflix:stale', function (e) {
    if (!e.detail || e.detail.reason !== 'watched' || !series.node || !series.seasons || !series.show) { return; }
    var box = series.node;
    var show = series.show;
    reloadSeasons(box, show);
    /* A long series takes the server a few seconds. */
    setTimeout(function () { if (series.node === box) { reloadSeasons(box, show); } }, 3000);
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
    series.seasons.forEach(function (s) {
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
        showSeason(box, show, s.Id);
        btn.focus();
      });
      menu.appendChild(o);
    });
    btn.addEventListener('keydown', function (e) {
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
      var now = Date.now();
      if (now - (btn._amb || 0) < 300) { return; }
      btn._amb = now;
      var open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) {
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
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(box);
        btn.focus();
      }
    });
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    if (series.seasons.length < 2) { wrap.classList.add('is-single'); }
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
      var api = A.api();
      if (!api || b.disabled) { return; }
      var want = !ud.Played;
      b.disabled = true;
      var p = want ? api.markPlayed(api.getCurrentUserId(), ep.Id, new Date()) : api.markUnplayed(api.getCurrentUserId(), ep.Id);
      Promise.resolve(p).then(function () {
        ud.Played = want;
        ud.PlayedPercentage = 0;
        setPlayedUi(row, th, b, want);
        afterChange(show);
      }).catch(function () { /* silent */ }).then(function () { b.disabled = false; });
    });
    return b;
  }

  /* After a watched change: move the Next Up highlight, relabel the hero
     Play button and refresh the season toggle, without re-rendering rows. */
  function afterChange(show) {
    var st = series;
    var box = st.node;
    if (box) { syncSeasonBtn(box); }
    nextUp(show).then(function (nu) {
      if (series !== st) { return; }
      st.nextId = nu ? nu.Id : null;
      if (box) {
        box.querySelectorAll('.amb-eps-row').forEach(function (r) {
          r.classList.toggle('is-next', r.getAttribute('data-id') === st.nextId);
        });
      }
      var p = page();
      if (p && A.smartPlayLabel) { A.smartPlayLabel(p, show); }
    });
  }

  /* Season toggle: marks every episode of the shown season. ON when all are watched. */
  function syncSeasonBtn(box) {
    var b = box.querySelector('.amb-eps-season-seen');
    if (!b) { return; }
    var rows = box.querySelectorAll('.amb-eps-row');
    var all = rows.length > 0 && box.querySelectorAll('.amb-eps-row.is-played').length === rows.length;
    b.classList.toggle('is-on', all);
    b.setAttribute('aria-pressed', all ? 'true' : 'false');
    b.hidden = !rows.length;
    var lbl = A.t(all ? 'epSeasonDone' : 'epSeasonSeen');
    b.title = lbl;
    b.setAttribute('aria-label', lbl);
    b.querySelector('.amb-eps-season-lbl').textContent = lbl;
    countRows(box);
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
      var api = A.api();
      var sid = series.cur;
      if (!api || !sid || b.disabled) { return; }
      var want = !b.classList.contains('is-on');
      var uid = api.getCurrentUserId();
      b.disabled = true;
      var p = want ? api.markPlayed(uid, sid, new Date()) : api.markUnplayed(uid, sid);
      Promise.resolve(p).then(function () {
        delete series.reqs[sid];
        showSeason(box, show, sid);
        afterChange(show);
      }).catch(function () { /* silent */ }).then(function () { b.disabled = false; });
    });
    return b;
  }

  function epRow(ep, show) {
    var row = A.el('div', 'amb-eps-row focusable');
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('data-id', ep.Id);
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
    var tt = A.el('span', 'amb-eps-title', ep.Name || '');
    if (ep.IndexNumber != null) { tt.setAttribute('data-n', ep.IndexNumber + '. '); }
    top.appendChild(tt);
    var side = A.el('span', 'amb-eps-side');
    side.appendChild(A.el('span', 'amb-eps-tag', A.t('epSeen')));
    var d = A.duration(ep.RunTimeTicks);
    if (d) { side.appendChild(A.el('span', 'amb-eps-dur', d)); }
    top.appendChild(side);
    body.appendChild(top);
    if (ep.Overview) { body.appendChild(A.el('p', 'amb-eps-ov', ep.Overview)); }
    row.appendChild(body);
    row.title = ep.Name || '';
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

  function showSeason(box, show, seasonId) {
    series.cur = seasonId;
    var s = series.seasons.filter(function (x) { return x.Id === seasonId; })[0];
    var txt = box.querySelector('.amb-eps-select-txt');
    if (txt && s) { txt.textContent = s.Name; }
    box.querySelectorAll('.amb-eps-opt').forEach(function (o) {
      var on = o.getAttribute('data-id') === seasonId;
      o.classList.toggle('is-on', on);
      o.setAttribute('aria-selected', String(on));
    });
    var list = box.querySelector('.amb-eps-list');
    var api = A.api();
    if (!list || !api) { return; }
    list.setAttribute('aria-busy', 'true');
    var req = series.reqs[seasonId] || (series.reqs[seasonId] = api.getEpisodes(show.Id, { seasonId: seasonId, userId: api.getCurrentUserId(), fields: EP_FIELDS }));
    req.then(function (r) {
      if (series.cur !== seasonId || !list.isConnected) { return; }
      list.textContent = '';
      ((r && r.Items) || []).forEach(function (ep) { list.appendChild(epRow(ep, show)); });
      list.removeAttribute('aria-busy');
      syncSeasonBtn(box);
    }, function () {
      delete series.reqs[seasonId];
      list.removeAttribute('aria-busy');
    });
  }

  /* Warm-up from the hover preview: seasons, Next Up and the start season's
     episodes are fetched while the user still looks at the preview, then
     reused by seriesBlock (kept 60 s, so watched state stays fresh). */
  var pre = {};
  function prefetchSeries(show) {
    var api = A.api();
    if (!api || !show || show.Type !== 'Series') { return null; }
    var hit = pre[show.Id];
    if (hit && Date.now() - hit.at < 60000) { return hit; }
    var uid = api.getCurrentUserId();
    hit = pre[show.Id] = { at: Date.now() };
    hit.seasons = api.getSeasons(show.Id, { userId: uid, fields: 'ChildCount,RecursiveItemCount' });
    hit.next = nextUp(show);
    hit.eps = Promise.all([hit.seasons, hit.next]).then(function (res) {
      var ss = (res[0] && res[0].Items) || [];
      if (!ss.length) { return null; }
      var nu = res[1];
      var first = ss.filter(function (s) { return s.IndexNumber !== 0; })[0] || ss[0];
      var sid = nu && ss.some(function (s) { return s.Id === nu.SeasonId; }) ? nu.SeasonId : first.Id;
      return { seasonId: sid, req: api.getEpisodes(show.Id, { seasonId: sid, userId: uid, fields: EP_FIELDS }) };
    });
    hit.eps.catch(function () { delete pre[show.Id]; });
    return hit;
  }
  A.prefetchSeries = prefetchSeries;
  document.addEventListener('jellyflix:played', function (e) {
    if (e.detail && e.detail.id) { delete pre[e.detail.id]; }
  });

  function takePrefetch(id) {
    var hit = pre[id];
    delete pre[id];
    return hit && Date.now() - hit.at < 60000 ? hit : null;
  }

  function seriesBlock(p, show) {
    var api = A.api();
    var id = show.Id;
    var box = A.el('div', 'verticalSection detailVerticalSection amb-eps');
    box.setAttribute('data-series', id);
    series = { id: id, node: box, seasons: null, cur: null, nextId: null, reqs: {} };
    var st = series;
    var head = A.el('div', 'amb-eps-head');
    series.show = show;
    head.appendChild(A.el('h2', 'sectionTitle amb-eps-h', A.t('epTitle')));
    head.appendChild(A.el('span', 'amb-eps-total'));
    box.appendChild(head);
    box.appendChild(A.el('div', 'amb-eps-list'));
    var uid = api.getCurrentUserId();
    var warm = takePrefetch(id);
    if (warm) {
      warm.eps.then(function (e) { if (e && series === st) { st.reqs[e.seasonId] = e.req; } }, function () { /* refetch */ });
    }
    Promise.all([
      warm ? warm.seasons : api.getSeasons(id, { userId: uid, fields: 'ChildCount,RecursiveItemCount' }),
      warm ? warm.next : nextUp(show),
      warm ? warm.eps.catch(function () { return null; }) : null
    ]).then(function (res) {
      if (series !== st) { return; }
      st.seasons = (res[0] && res[0].Items) || [];
      if (!st.seasons.length) { box.remove(); return; }
      var nu = res[1];
      st.nextId = nu ? nu.Id : null;
      head.appendChild(buildSelect(box, show));
      head.appendChild(seasonBtn(box, show));
      var first = st.seasons.filter(function (s) { return s.IndexNumber !== 0; })[0] || st.seasons[0];
      var start = nu && st.seasons.some(function (s) { return s.Id === nu.SeasonId; }) ? nu.SeasonId : first.Id;
      showSeason(box, show, start);
      p.classList.add('amb-eps-on');
    }).catch(function () {
      box.remove();
    });
    return box;
  }

  /* The episode the Play button will start: an unfinished one first (as
     "Resume S1:E2" does), else the server's Next Up. */
  function nextUp(show) {
    var api = A.api();
    if (!api) { return Promise.resolve(null); }
    var uid = api.getCurrentUserId();
    var first = function (r) { return (r && r.Items && r.Items[0]) || null; };
    var resume = api.getResumableItems ? api.getResumableItems(uid, { ParentId: show.Id, IncludeItemTypes: 'Episode', Recursive: true, Limit: 1, Fields: 'SeasonId', EnableImages: false }).then(first, function () { return null; }) : Promise.resolve(null);
    return resume.then(function (ep) {
      if (ep || !api.getNextUpEpisodes) { return ep; }
      return api.getNextUpEpisodes({ SeriesId: show.Id, UserId: uid, Limit: 1, Fields: 'SeasonId' }).then(first, function () { return null; });
    });
  }

  /* Back from the player: new Next Up row and fresh progress bars. */
  function refreshSeries(box, show) {
    var st = series;
    nextUp(show).then(function (nu) {
      if (series !== st || !box.isConnected) { return; }
      st.nextId = nu ? nu.Id : null;
      showSeason(box, show, st.cur);
      reloadSeasons(box, show);
    });
  }

  function placeSeries(p, show) {
    var host = p.querySelector('#childrenCollapsible') || p.querySelector('#childrenContent');
    var sec = host && (host.closest('.verticalSection') || host);
    var box = p.querySelector('.amb-eps');
    if (box && box.getAttribute('data-series') !== show.Id) { box.remove(); box = null; }
    if (!box) {
      if (!sec || !sec.parentNode) { return; }
      box = (series.id === show.Id && series.node && series.seasons) ? series.node : seriesBlock(p, show);
      sec.parentNode.insertBefore(box, sec);
    } else if (series.stale && box === series.node && series.seasons && p.classList.contains('amb-eps-on')) {
      series.stale = false;
      refreshSeries(box, show);
    }
    /* The block may have moved here from a cached page: hide this page's
       native sections too, but only once we know there is something to show. */
    if (box === series.node && series.seasons && series.seasons.length) { p.classList.add('amb-eps-on'); }
    if (sec) { sec.classList.add('amb-eps-native'); }
    var nu = p.querySelector('.nextUpSection');
    if (nu) { nu.classList.add('amb-eps-native'); }
  }

  document.addEventListener('click', function (e) {
    var box = document.querySelector('.amb-eps');
    if (box && !e.target.closest('.amb-eps-pick')) { closeMenu(box); }
  });

  function decorateSeriesPage(p, id) {
    A.getItem(id).then(function (show) {
      if (!show || show.Type !== 'Series' || A.hashParams().get('id') !== id) { return; }
      placeSeries(p, show);
    }).catch(function () { /* keep stock */ });
  }

  function decorateAll() {
    if (!A.cfg.EpisodeList && !A.cfg.SpoilerBlur) { return; }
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

  function applyClasses() {
    root.classList.toggle('amb-episodes', !!A.cfg.EpisodeList);
    root.classList.toggle('amb-spoiler', !!A.cfg.SpoilerBlur);
    root.classList.toggle('amb-spoiler-text', !!(A.cfg.SpoilerBlur && A.cfg.SpoilerBlurText));
  }

  A.module('episodes', {
    route: function () {
      applyClasses();
      /* Force a refresh of watched state after navigation (e.g. back from player). */
      /* Keep the block (no flash of the native sections while the page
         animates out); mark it stale so it refreshes progress on return. */
      series.reqs = {};
      series.stale = true;
      Object.keys(cache).forEach(function (k) { if (!cache[k].pending) { cache[k].at = 0; } });
    },
    run: function () {
      applyClasses();
      try { decorateAll(); } catch (e) { /* silent */ }
    }
  });
})();
