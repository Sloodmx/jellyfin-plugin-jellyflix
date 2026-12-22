/* Jellyflix module: nf-preview - StreamFlix hover mini card
   Adapted from StreamFlix (GPLv3). 12px rounded card, 16:9 image,
   white pill play button, round list/more buttons, meta, genres. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }
  A.hoverOwner = 'nf-preview';

  A.addStrings({
    en: { nfpMenu: 'Options', nfpMore: 'More info', nfpEp: 'S{0}:E{1}', nfpOf: '{0} of {1}', nfpPlay: 'Play', nfpResume: 'Resume' },
    fr: { nfpMenu: 'Options', nfpMore: 'Plus d\u2019infos', nfpEp: 'S{0}:\u00c9{1}', nfpOf: '{0} sur {1}', nfpPlay: 'Lecture', nfpResume: 'Reprendre' },
    de: { nfpMenu: 'Optionen', nfpMore: 'Mehr Infos', nfpEp: 'S{0}:F{1}', nfpOf: '{0} von {1}', nfpPlay: 'Abspielen', nfpResume: 'Fortsetzen' },
    es: { nfpMenu: 'Opciones', nfpMore: 'Mas info', nfpEp: 'T{0}:E{1}', nfpOf: '{0} de {1}', nfpPlay: 'Reproducir', nfpResume: 'Reanudar' }
  });

  var TYPES = { Movie: 1, Series: 1, Episode: 1, Season: 1, BoxSet: 1, MusicVideo: 1, Video: 1 };
  // Row cards open faster than the Top 10 (which lifts on hover, so it
  // already gives instant feedback).
  var OPEN_DELAY = 400;
  var OPEN_DELAY_CARD = 220;
  var st = { node: null, card: null, id: null, enter: null, leave: null };

  function enabled() {
    var c = A.cfg;
    return c.HoverPreview !== false && document.documentElement.classList.contains('amb-mouse') && !A.isTv() && !A.isPhone();
  }

  function cardOf(t) {
    return t && t.closest ? t.closest('.card[data-id], .amb-top10-item[data-id]') : null;
  }

  function onOver(e) {
    if (!enabled()) { return; }
    var card = cardOf(e.target);
    if (!card || (card === st.card && card.isConnected)) { return; }
    if (e.target.closest && e.target.closest('.nf-card-remove')) { return; }
    if (card.closest('.amb-nfp, .amb-nf-more, .detailImageContainer, .dialog, .amb-login-card, .itemDetailPage .personCard')) { return; }
    var type = card.getAttribute('data-type');
    if (type && !TYPES[type]) { return; }
    clearTimeout(st.enter);
    clearTimeout(st.leave);
    st.card = card;
    var quick = st.node && st.node.classList.contains('is-open');
    if (quick) { close(true); st.card = card; }
    st.enter = setTimeout(function () { st.enter = null; open(card); }, quick ? 120 : (card.classList.contains('amb-top10-item') ? OPEN_DELAY : OPEN_DELAY_CARD));
  }

  function scheduleClose() {
    clearTimeout(st.leave);
    st.leave = setTimeout(close, 80);
  }

  function onOut(e) {
    if (!st.card) { return; }
    var to = e.relatedTarget;
    if (to && (st.card.contains(to) || (st.node && st.node.contains(to)))) { return; }
    clearTimeout(st.enter);
    scheduleClose();
  }

  function close() {
    clearTimeout(st.enter);
    st.enter = null;
    clearTimeout(st.leave);
    if (st.card) { st.card.classList.remove('amb-nfp-src'); }
    st.card = null;
    st.id = null;
    if (st.node) {
      st.node.classList.remove('is-open');
      st.node.style.pointerEvents = 'none';
    }
  }

  function node() {
    if (st.node) { return st.node; }
    var n = A.el('div', 'amb-nfp');
    n.setAttribute('role', 'dialog');
    n.addEventListener('mouseleave', function (e) {
      if (st.card && e.relatedTarget && st.card.contains(e.relatedTarget)) { return; }
      scheduleClose();
    });
    n.addEventListener('mouseenter', function () { clearTimeout(st.leave); });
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
  function placeSheet(anchor) {
    var r = anchor.getBoundingClientRect();
    var tries = 0;
    (function look() {
      var sheet = document.querySelector('.actionSheet.opened');
      if (!sheet) {
        if (++tries < 40) { setTimeout(look, 50); }
        return;
      }
      var w = sheet.offsetWidth, h = sheet.offsetHeight;
      var left = Math.min(window.innerWidth - w - 10, Math.max(10, r.left));
      var top = r.bottom + 6;
      if (top + h > window.innerHeight - 10) { top = Math.max(10, r.top - h - 6); }
      sheet.style.left = left + 'px';
      sheet.style.top = top + 'px';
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
      location.hash = A.detailsHref({ Id: id, ServerId: A.api().serverId() });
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
    b.click();
    placeSheet(anchor);
    setTimeout(function () { proxy.remove(); }, 5000);
  }

  /* Series watched from the preview: episodes that were already watched
     before, per series id (only for this page session). */
  var undo = {};

  /* Fresh episodes-left numbers after a series changed; home rows and
     library cards redraw their bubble from them. */
  function refreshCounts(id) {
    var c = A.api();
    if (!c) { return; }
    c.getItem(c.getCurrentUserId(), id).then(function (it) {
      var u = (it && it.UserData) || {};
      document.dispatchEvent(new CustomEvent('jellyflix:counts', { detail: {
        id: id, played: !!u.Played, unplayed: u.UnplayedItemCount || 0, pct: u.PlayedPercentage || 0
      } }));
    }, function () { /* keep what is shown */ });
  }

  function open(card) {
    var id = card.getAttribute('data-id');
    if (!A.api() || !id || !card.isConnected) { return; }
    st.id = id;
    A.getItem(id).then(function (item) {
      if (st.id !== id || st.card !== card || !card.isConnected) { return; }
      var n = node();
      n.textContent = '';
      n.style.pointerEvents = '';
      // Hide the card under the preview: its edges (and badges) peeked out
      // around the zoomed card like a cut white line.
      Array.prototype.forEach.call(document.querySelectorAll('.amb-nfp-src'), function (c) { c.classList.remove('amb-nfp-src'); });
      card.classList.add('amb-nfp-src');
      n.setAttribute('aria-label', item.Name);
      if (item.Type === 'Series' && A.prefetchSeries) { A.prefetchSeries(item); }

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
      var play = pillBtn('play_arrow', isResume ? A.t('nfpResume') : A.t('nfpPlay'));
      play.addEventListener('click', function (e) {
        e.preventDefault();
        close();
        A.playVia(item);
      });
      row.appendChild(play);

      /* Round list button */
      // Always a +: a white disc means the title is in My List (same
      // language as the watched button next to it).
      var list = roundBtn('add', A.t('list'), 'amb-nfp-list');
      A.bindFavorite(list, item);
      row.appendChild(list);

      /* Round watched button: white disc when watched. */
      if (item.Type !== 'BoxSet') {
        var seen = !!ud.Played;
        var watched = roundBtn('check', seen ? A.t('unplayed') : A.t('played'), 'amb-nfp-watched' + (seen ? ' is-on' : ''));
        watched.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var c = A.api();
          var uid = c.getCurrentUserId();
          var next = !seen;
          /* Optimistic: a series with many episodes can take seconds to mark,
             so show the result at once and roll back only if the server fails. */
          function apply(v) {
            seen = v;
            if (item.UserData) {
              item.UserData.Played = v;
              if (v) { item.UserData.PlaybackPositionTicks = 0; item.UserData.PlayedPercentage = 0; }
            }
            watched.classList.toggle('is-on', v);
            watched.title = v ? A.t('unplayed') : A.t('played');
            watched.setAttribute('aria-label', watched.title);
            document.dispatchEvent(new CustomEvent('jellyflix:played', { detail: { id: item.Id, played: v } }));
          }
          watched.disabled = true;
          apply(next);
          var isShow = item.Type === 'Series' || item.Type === 'Season';
          var job;
          if (isShow && next) {
            /* Remember which episodes were already watched, so un-checking
               right after puts the series back as it was (history kept). */
            job = c.getItems(uid, { ParentId: item.Id, Recursive: true, IncludeItemTypes: 'Episode', IsPlayed: true, Fields: 'UserData', EnableImages: false })
              .then(function (res) { undo[item.Id] = ((res && res.Items) || []).map(function (x) { return x.Id; }); }, function () { /* no undo */ })
              .then(function () { return c.markPlayed(uid, item.Id, new Date()); });
          } else if (isShow && !next && undo[item.Id]) {
            var keep = undo[item.Id];
            delete undo[item.Id];
            job = c.markUnplayed(uid, item.Id).then(function () {
              return Promise.all(keep.map(function (eid) { return c.markPlayed(uid, eid, new Date()); }));
            });
          } else {
            job = next ? c.markPlayed(uid, item.Id, new Date()) : c.markUnplayed(uid, item.Id);
          }
          job.then(function () {
            A.forgetItem(item.Id);
            if (isShow) { refreshCounts(item.Id); }
          }).catch(function () {
            apply(!next);
          }).then(function () {
            A.forgetItem(item.Id);
            watched.disabled = false;
          });
        });
        row.appendChild(watched);
      }

      /* From Continue Watching: remove it from the row. */
      if (card.closest('.nf-row[data-row="continue"]') && A.removeFromContinue) {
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
      more.title = A.t('nfpMore');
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
        var a = Math.round(ud.PlaybackPositionTicks / 600000000);
        var b = Math.round(item.RunTimeTicks / 600000000);
        pr.appendChild(A.el('span', 'amb-nfp-of', A.t('nfpOf', a).replace('{1}', b + 'm')));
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
      n.classList.add('is-open');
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
  window.addEventListener('scroll', function () { close(); }, true);
  window.addEventListener('blur', function () { close(); });

  A.module('nf-preview', {
    route: function () { close(); }
  });
})();
