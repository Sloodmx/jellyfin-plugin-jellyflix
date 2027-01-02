/* Jellyflix module: tv
   Ten-foot interface for the TV layout when the script runs (LG webOS, TV
   browsers, any browser set to the TV layout). The Samsung app ships its own
   copy of the web client and only gets the stylesheet (tv-extra.css).

   1. Top navigation (search, libraries, My List, clock, profile) in place of
      the stock TV header, which had no way to reach a library from home.
   2. Home: the billboard fills the screen; going down turns it into a stage
      that shows the focused title (art, logo, facts, summary) above its row.
      Rows move with transforms, never with scrolling, which stays smooth on
      TV chips and keeps the web client's own focus scrolling out of the way.
   3. Remote control: every row remembers its position, Back goes to the top
      before leaving, Play starts the focused title, and the focus is put back
      on screen when a page loses it. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.chrome) {
    return;
  }

  A.addStrings({
    en: { tvNav: 'Main menu', tvReadMore: 'Read more' },
    fr: { tvNav: 'Menu principal', tvReadMore: 'Lire la suite' },
    de: { tvNav: 'Hauptmen\u00fc', tvReadMore: 'Weiterlesen' },
    es: { tvNav: 'Men\u00fa principal', tvReadMore: 'Leer m\u00e1s' }
  });

  var root = document.documentElement;
  var STAGE_TOP = 30.5; // vw: where the focused row starts
  var HERO_TOP = 45.5; // vw: where the first row peeks under the billboard
  var home = { host: null, mode: '', row: null, stage: null, layer: 0, item: null, timer: null, tabEl: null, scrollHandler: null };
  var last = null; // { row, id }: where to land when coming back to home
  var restore = null;
  var watchdog = null;
  var scrollModeEls = new Set();

  /* The web client's focus scroller listens for data-scroll-mode-x/y.
     Save the previous values so leaving TV/home restores them instead of
     leaving the scroll manager disabled for the rest of the session. */
  function setCustomScrollMode(el) {
    if (!el) {
      return;
    }
    if (!el._ambScrollSaved) {
      el._ambScrollSaved = {
        x: el.hasAttribute('data-scroll-mode-x') ? el.getAttribute('data-scroll-mode-x') : null,
        y: el.hasAttribute('data-scroll-mode-y') ? el.getAttribute('data-scroll-mode-y') : null
      };
    }
    el.setAttribute('data-scroll-mode-x', 'custom');
    el.setAttribute('data-scroll-mode-y', 'custom');
    scrollModeEls.add(el);
  }

  function restoreCustomScrollMode(el) {
    if (!el) {
      return;
    }
    var saved = el._ambScrollSaved;
    if (saved) {
      if (saved.x == null) {
        el.removeAttribute('data-scroll-mode-x');
      } else {
        el.setAttribute('data-scroll-mode-x', saved.x);
      }
      if (saved.y == null) {
        el.removeAttribute('data-scroll-mode-y');
      } else {
        el.setAttribute('data-scroll-mode-y', saved.y);
      }
      delete el._ambScrollSaved;
    }
    scrollModeEls.delete(el);
  }

  function restoreAllScrollModes() {
    Array.prototype.slice.call(scrollModeEls).forEach(restoreCustomScrollMode);
  }

  function on() {
    return A.isTv() && A.chrome.ready() && A.chrome.allowed()
      && !document.querySelector('.videoPlayerContainer:not(.hide)');
  }

  function vw(n) {
    return n * window.innerWidth / 100;
  }

  function shown(n) {
    if (!n || !n.getClientRects().length) {
      return false;
    }
    return window.getComputedStyle(n).visibility !== 'hidden';
  }

  function focus(n) {
    if (!n) {
      return false;
    }
    try {
      n.focus({ preventScroll: true });
    } catch (e) {
      n.focus();
    }
    return document.activeElement === n;
  }

  function dialogVisible(node) {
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

  function dialogOpen() {
    var nodes = document.querySelectorAll(
      '.dialogContainer .dialog.opened, dialog[open], .MuiDialog-root, .MuiPopover-root, ' +
      '.MuiModal-root, .MuiMenu-paper, .nf-panel:not(.is-closing), .amb-nf-track-menu:not([hidden]), ' +
      '.amb-eps-menu:not([hidden]), .actionSheet.opened, .amb-next-screen, .nf-ask-card:not(.is-closing)'
    );
    for (var i = 0; i < nodes.length; i++) {
      if (dialogVisible(nodes[i])) {
        return true;
      }
    }
    return false;
  }

  /* ---------------- top navigation ---------------- */

  var nav = null;
  var clockTimer = null;
  var enterUntil = 0; // a menu entry was chosen: move into its page once ready

  function link(cls, href, key) {
    var a = A.el('a', 'nf-tv-item ' + cls);
    a.href = href;
    if (key) {
      a.setAttribute('data-key', key);
    }
    return a;
  }

  function paintClock() {
    var c = nav && nav.querySelector('.nf-tv-clock');
    if (!c) {
      return;
    }
    var d = new Date();
    var s;
    try {
      s = d.toLocaleTimeString(document.documentElement.lang || undefined, { hour: 'numeric', minute: '2-digit' });
    } catch (e) {
      s = d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
    }
    if (c.textContent !== s) {
      c.textContent = s;
    }
  }

  function buildNav() {
    var key = A.chrome.key() + '|' + A.chrome.customTabs().map(function (c) {
      return c.key + c.label;
    }).join();
    if (nav && nav.isConnected && nav.getAttribute('data-build') === key) {
      return;
    }
    var had = nav && nav.contains(document.activeElement);
    if (nav) {
      nav.remove();
    }
    nav = A.el('nav', 'nf-tv-nav focuscontainer-x');
    nav.setAttribute('data-build', key);
    nav.setAttribute('aria-label', A.t('tvNav'));
    var brand = A.el('span', 'nf-tv-brand');
    A.chrome.brand(brand);
    nav.appendChild(brand);

    var search = link('nf-tv-link nf-tv-search', '#/search', 'search');
    search.appendChild(A.icon('search'));
    search.setAttribute('aria-label', A.t('search'));
    // Only this part moves when there are many libraries: the clock and the
    // profile never leave the screen.
    var links = A.el('div', 'nf-tv-links');
    links.appendChild(search);
    nav.appendChild(links);
    A.chrome.entries().forEach(function (e) {
      if (!e.href && typeof e.click === 'function') {
        // Legacy Custom Tabs entries are buttons, not links: invoke the
        // native button instead of inventing a #/home?tab=... route.
        var b = A.el('button', 'nf-tv-item nf-tv-link');
        b.type = 'button';
        if (e.key) {
          b.setAttribute('data-key', e.key);
        }
        b.appendChild(A.el('span', null, e.label));
        b.addEventListener('click', function (ev) {
          ev.preventDefault();
          enterUntil = Date.now() + 6000;
          e.click();
        });
        links.appendChild(b);
        return;
      }
      var href = e.href;
      var a = link('nf-tv-link', href, e.key);
      a.appendChild(A.el('span', null, e.label));
      if (e.key === 'home') {
        a.addEventListener('click', function (ev) {
          last = null;
          A.chrome.goHome(ev);
          enterTop();
        });
      }
      links.appendChild(a);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('.nf-tv-link')) {
        enterUntil = Date.now() + 6000;
      }
    });
    nav.addEventListener('focusin', function (e) {
      revealNav(e.target);
    });
    nav.appendChild(A.el('span', 'nf-tv-gap'));
    nav.appendChild(A.el('span', 'nf-tv-clock'));
    var me = A.el('button', 'nf-tv-item nf-tv-me');
    me.type = 'button';
    me.setAttribute('aria-haspopup', 'menu');
    me.setAttribute('aria-label', A.t('accountMenu'));
    me.appendChild(A.chrome.avatar(A.chrome.user(), 64));
    me.addEventListener('click', function () {
      A.chrome.openMenu(me);
      var m2 = A.chrome.menu();
      focus(m2 && m2.querySelector('.nf-menu-item'));
    });
    nav.appendChild(me);
    document.body.appendChild(nav);
    paintClock();
    clearInterval(clockTimer);
    clockTimer = setInterval(paintClock, 10000);
    A.chrome.mark();
    if (had) {
      focusNav();
    }
  }

  function navItems() {
    return nav ? Array.prototype.slice.call(nav.querySelectorAll('.nf-tv-item')) : [];
  }

  /* Bring a menu entry into the visible part of the menu, with a bit of its
     neighbour. Works from the last target, not from scrollLeft, which is
     still moving while a direction is held. */
  function revealNav(item) {
    var box = nav && nav.querySelector('.nf-tv-links');
    if (!box || !item || !box.contains(item)) {
      return;
    }
    var peek = vw(4);
    var max = Math.max(0, box.scrollWidth - box.clientWidth);
    var s = Math.min(box._ambS || 0, item.offsetLeft - peek);
    s = Math.max(s, item.offsetLeft + item.offsetWidth + peek - box.clientWidth);
    s = Math.round(Math.max(0, Math.min(max, s)));
    box._ambS = s;
    box.scrollLeft = s;
    box.classList.toggle('is-cut-start', s > 1);
    box.classList.toggle('is-cut-end', s < max - 1);
  }

  function focusNav() {
    if (!nav) {
      return false;
    }
    return focus(nav.querySelector('.nf-tv-link.is-active') || nav.querySelector('.nf-tv-link:not(.nf-tv-search)'));
  }

  /* First thing worth focusing on a page that is not home. */
  function focusContent(skipTabs) {
    var tabs = document.querySelector('.skinHeader .emby-tab-button-active');
    if (!skipTabs && tabs && shown(tabs) && nav && nav.contains(document.activeElement)) {
      return focus(tabs);
    }
    var page = document.querySelector('.page:not(.hide)');
    if (!page) {
      return false;
    }
    var picks = ['.mainDetailButtons .btnResume', '.mainDetailButtons .btnPlay', '.card', '.amb-nfb-pop', '.listItem', 'input:not([type="hidden"])', 'button, a[href]'];
    for (var i = 0; i < picks.length; i++) {
      var list = page.querySelectorAll(picks[i]);
      for (var k = 0; k < list.length && k < 60; k++) {
        if (shown(list[k]) && !list[k].disabled) {
          return focus(list[k]);
        }
      }
    }
    return false;
  }

  /* ---------------- home: model ---------------- */

  function isHome() {
    return A.route() === '/home' && (A.hashParams().get('tab') || '0') === '0';
  }

  function tab() {
    return document.querySelector('.homePage:not(.hide) .tabContent.is-active');
  }

  function heroButtons() {
    var t = tab();
    return t ? Array.prototype.slice.call(t.querySelectorAll('.amb-hero-slide.is-active .amb-hero-actions > a, .amb-hero-slide.is-active .amb-hero-actions > button')) : [];
  }

  function rows() {
    if (!home.host) {
      return [];
    }
    return Array.prototype.filter.call(home.host.children, function (r) {
      return !r.hidden && (r.classList.contains('nf-row') || r.classList.contains('amb-top10'));
    });
  }

  function cards(row) {
    return Array.prototype.slice.call(row.querySelectorAll('.nf-card:not(.nf-skel):not(.is-leaving), .amb-top10-item'));
  }

  function rowKey(row) {
    return row.classList.contains('amb-top10') ? 'top10' : row.getAttribute('data-row') + '|' + (row.querySelector('h2') || {}).textContent;
  }

  /* The rows are clipped, so the lazy loader never sees them coming: load
     the next ones by hand. */
  function warm(from) {
    rows().slice(from, from + 4).forEach(function (r) {
      if (r._ambLoad && r.classList.contains('is-loading')) {
        r._ambLoad();
      }
    });
  }

  function move(node, x, y) {
    node.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }

  function setMode(mode) {
    if (home.mode === mode) {
      return;
    }
    home.mode = mode;
    root.classList.toggle('nf-tv-rows', mode === 'rows');
  }

  function layout() {
    if (!home.host) {
      return;
    }
    var list = rows();
    var at = home.mode === 'rows' ? list.indexOf(home.row) : -1;
    if (home.mode === 'rows' && at < 0) {
      return;
    }
    list.forEach(function (r, i) {
      r.classList.toggle('is-tv-past', at >= 0 && i < at);
      r.classList.toggle('is-tv-focus', i === at);
    });
    if (at >= 0) {
      move(home.host, 0, vw(STAGE_TOP) - home.row.offsetTop);
    } else if (list[0]) {
      move(home.host, 0, vw(HERO_TOP) - list[0].offsetTop);
    }
  }

  function slide(row, card) {
    var track = row.querySelector('.nf-row-track, .amb-top10-track');
    if (!track) {
      return;
    }
    var list = cards(row);
    var first = list[0];
    var lastCard = list[list.length - 1];
    if (!first) {
      return;
    }
    if (list.indexOf(card) < 0) {
      card = first;
    }
    // Rects (not offsetLeft) so cards wrapped for their sibling controls
    // still measure correctly. Taken from the track itself, which may be in
    // the middle of its transition while a direction is held.
    var from = track.getBoundingClientRect().left;
    var firstLeft = first.getBoundingClientRect().left - from;
    var cardLeft = card.getBoundingClientRect().left - from;
    var lastRight = lastCard.getBoundingClientRect().right - from;
    var maxS = Math.max(0, lastRight + firstLeft - window.innerWidth);
    move(track, -Math.min(Math.max(0, cardLeft - firstLeft), maxS), 0);
  }

  // A request that is not in the library has no item.
  function cardId(card) {
    return card.getAttribute('data-id') || (card._request ? card._request.Id : null);
  }

  function focusCard(row, i) {
    var list = cards(row);
    if (!list.length) {
      return false;
    }
    i = Math.max(0, Math.min(list.length - 1, i));
    row._tvIdx = i;
    home.row = row;
    setMode('rows');
    layout();
    slide(row, list[i]);
    if (!focus(list[i])) {
      try { list[i].focus(); } catch (e) { /* not focusable yet */ }
    }
    last = { row: rowKey(row), id: cardId(list[i]) };
    show(list[i]._item || list[i]._stage, list[i + 1] && list[i + 1]._item);
    warm(rows().indexOf(row));
    return true;
  }

  function enterTop() {
    setMode('top');
    home.row = null;
    last = null;
    layout();
    warm(0);
    var b = heroButtons();
    if (b.length) {
      return focus(b[0]);
    }
    return enterRow(0, 1);
  }

  /* Next row in a direction that has titles; still loading ones are skipped
     only when something further is ready. */
  function enterRow(i, dir) {
    var list = rows();
    for (; i >= 0 && i < list.length; i += dir) {
      if (cards(list[i]).length) {
        return focusCard(list[i], list[i]._tvIdx || 0);
      }
    }
    warm(0);
    return false;
  }

  /* ---------------- home: stage ---------------- */

  function buildStage(t) {
    if (home.stage && home.stage.parentNode === t) {
      return;
    }
    var s = A.el('div', 'nf-tv-stage');
    s.setAttribute('aria-hidden', 'true');
    s.appendChild(A.el('div', 'nf-tv-art'));
    s.appendChild(A.el('div', 'nf-tv-art'));
    s.appendChild(A.el('div', 'nf-tv-shade'));
    s.appendChild(A.el('div', 'nf-tv-info'));
    t.insertBefore(s, t.firstChild);
    home.stage = s;
    home.item = null;
  }

  function setArt(url, id) {
    var arts = home.stage.querySelectorAll('.nf-tv-art');
    function swap() {
      if (home.item !== id) {
        return;
      }
      var next = arts[1 - home.layer];
      next.style.backgroundImage = url ? 'url("' + url + '")' : 'none';
      next.classList.add('is-on');
      arts[home.layer].classList.remove('is-on');
      home.layer = 1 - home.layer;
    }
    if (!url) {
      swap();
      return;
    }
    // Decode first: the crossfade then never shows a half-loaded picture.
    var im = new Image();
    im.onload = swap;
    im.onerror = function () {
      url = null;
      swap();
    };
    im.src = url;
  }

  function fillInfo(item) {
    var box = home.stage.querySelector('.nf-tv-info');
    var inner = A.el('div', 'nf-tv-info-in');
    var logo = A.logoOf(item, 700);
    var title = A.el('div', 'nf-tv-title', item.Type === 'Episode' ? item.SeriesName || item.Name : item.Name);
    if (logo) {
      var im = A.el('img', 'nf-tv-logo');
      im.alt = '';
      im.src = logo;
      im.addEventListener('error', function () {
        im.replaceWith(title);
      });
      inner.appendChild(im);
    } else {
      inner.appendChild(title);
    }
    if (item.Type === 'Episode') {
      inner.appendChild(A.el('div', 'nf-tv-ep', A.t('hrEp', item.ParentIndexNumber || 0).replace('{1}', item.IndexNumber || 0) + '  ' + item.Name));
    }
    inner.appendChild(A.metaLine(item, { genres: true }));
    if (item.Overview) {
      inner.appendChild(A.el('p', 'nf-tv-ov', item.Overview));
    }
    box.textContent = '';
    box.appendChild(inner);
  }

  /* Waits for the focus to settle: holding a direction must not download the
     art of every title on the way. */
  function show(item, next) {
    clearTimeout(home.timer);
    if (!item || !home.stage || home.item === item.Id) {
      return;
    }
    if (!item.Id) {
      home.item = null;
      fillInfo(item);
      setArt(null, null);
      home.stage.classList.remove('is-changing');
      return;
    }
    home.stage.classList.add('is-changing');
    home.timer = setTimeout(function () {
      home.item = item.Id;
      A.getItem(item.Id).catch(function () {
        return item;
      }).then(function (full) {
        if (home.item !== item.Id || !home.stage || !home.stage.isConnected || !root.classList.contains('nf-tvhome')) {
          return;
        }
        fillInfo(full);
        setArt(A.backdropOf(full, 1920), item.Id);
        home.stage.classList.remove('is-changing');
        if (next) {
          A.getItem(next.Id).then(function (n) {
            var u = A.backdropOf(n, 1920);
            if (u) {
              new Image().src = u;
            }
          }).catch(function () { /* only a warm-up */ });
        }
      });
    }, home.item ? 220 : 0);
  }

  /* ---------------- home: run ---------------- */

  function runHome() {
    var t = tab();
    var host = t && t.querySelector('.amb-rows');
    if (!t || !host || A.cfg.StreamingHome === false) {
      leaveHome();
      return;
    }
    // Tells the web client's focus scroller to keep its hands off (the
    // previous values are saved and restored by leaveHome).
    attachHomeScroll(t);
    root.classList.add('nf-tvhome');
    buildStage(t);
    if (home.host !== host) {
      home.host = host;
      home.row = null;
      home.mode = '';
      setMode('top');
      warm(0);
      if (last) {
        restore = { row: last.row, id: last.id, until: Date.now() + 5000 };
      }
    }
    if (!home.mode) {
      setMode('top');
    }
    // The menu held the focus while home was loading: hand it over.
    if (parked && nav && nav.contains(document.activeElement) && enterTop()) {
      parked = false;
    }
    if (restore) {
      tryRestore();
    }
    // The focused row was rebuilt (Continue Watching after playback).
    if (home.mode === 'rows' && home.row && (!home.row.isConnected || home.row.hidden)) {
      var a = document.activeElement;
      var r = a && a.closest && a.closest('.nf-row, .amb-top10');
      if (r) {
        focusCard(r, Math.max(0, cards(r).indexOf(a)));
      } else if (!enterRow(0, 1)) {
        enterTop();
      }
    }
    layout();
  }

  function tryRestore() {
    var want = restore;
    var list = rows();
    if (Date.now() > want.until) {
      restore = null;
      return;
    }
    for (var i = 0; i < list.length; i++) {
      if (rowKey(list[i]) === want.row || rowKey(list[i]).split('|')[0] === want.row.split('|')[0] && /^(continue|because)/.test(want.row)) {
        if (!cards(list[i]).length) {
          warm(i);
          return;
        }
        var ids = cards(list[i]).map(function (c) {
          return cardId(c);
        });
        restore = null;
        focusCard(list[i], Math.max(0, ids.indexOf(want.id)));
        return;
      }
    }
    // Genre rows arrive last: ask for everything above them meanwhile.
    list.forEach(function (r) {
      if (r._ambLoad && r.classList.contains('is-loading')) {
        r._ambLoad();
      }
    });
  }

  function attachHomeScroll(t) {
    if (home.tabEl === t) {
      setCustomScrollMode(t);
      return;
    }
    detachHomeScroll();
    home.tabEl = t;
    setCustomScrollMode(t);
    // Older browsers ignore preventScroll and nudge the clipped page.
    home.scrollHandler = function () {
      t.scrollTop = 0;
      t.scrollLeft = 0;
    };
    t.addEventListener('scroll', home.scrollHandler, { passive: true });
  }

  function detachHomeScroll() {
    if (!home.tabEl) {
      return;
    }
    restoreCustomScrollMode(home.tabEl);
    if (home.scrollHandler) {
      home.tabEl.removeEventListener('scroll', home.scrollHandler);
    }
    home.tabEl = null;
    home.scrollHandler = null;
  }

  function leaveHome() {
    parked = false;
    emptySince = 0;
    root.classList.remove('nf-tvhome', 'nf-tv-rows');
    home.mode = '';
    clearTimeout(home.timer);
    home.timer = null;
    home.item = null;
    detachHomeScroll();
    home.host = null;
    home.row = null;
  }

  /* ---------------- remote control ---------------- */

  var KEYS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down', 27: 'back', 461: 'back', 10009: 'back', 415: 'play', 10252: 'play' };

  function navKey(k) {
    var list = navItems();
    var i = list.indexOf(document.activeElement);
    if (k === 'left' || k === 'right') {
      focus(list[Math.max(0, Math.min(list.length - 1, i + (k === 'right' ? 1 : -1)))]);
      return true;
    }
    if (k === 'up') {
      return true;
    }
    if (k === 'down') {
      if (isHome() && home.host) {
        return enterTop() || true;
      }
      return focusContent();
    }
    return false;
  }

  function homeKey(k) {
    var a = document.activeElement;
    var btns = heroButtons();
    var b = btns.indexOf(a);
    if (b >= 0) {
      if (k === 'left' || k === 'right') {
        focus(btns[Math.max(0, Math.min(btns.length - 1, b + (k === 'right' ? 1 : -1)))]);
        return true;
      }
      if (k === 'up') {
        return focusNav();
      }
      if (k === 'down') {
        enterRow(0, 1);
        return true;
      }
      if (k === 'back') {
        return focusNav();
      }
      return false;
    }
    var cardEl = a && a.closest && a.closest('.nf-card, .amb-top10-item');
    var row = cardEl && cardEl.closest ? cardEl.closest('.nf-row, .amb-top10') : null;
    if (!row || !home.host.contains(row)) {
      // Focus is nowhere useful: any direction starts from the top.
      if (k === 'back' || k === 'play' || (a && a !== document.body && shown(a) && !home.host.parentNode.contains(a))) {
        return false;
      }
      if (!enterTop()) {
        focusNav();
      }
      return true;
    }
    var rowCards = cards(row);
    var i = rowCards.indexOf(cardEl);
    if (i < 0) {
      i = 0;
    }
    var at = rows().indexOf(row);
    if (k === 'right' || k === 'left') {
      var targetIdx = Math.max(0, Math.min(rowCards.length - 1, i + (k === 'right' ? 1 : -1)));
      focusCard(row, targetIdx);
      return true;
    }
    if (k === 'down') {
      enterRow(at + 1, 1);
      return true;
    }
    if (k === 'up') {
      if (at <= 0 || !enterRow(at - 1, -1)) {
        enterTop();
      }
      return true;
    }
    if (k === 'back') {
      enterTop();
      return true;
    }
    if (k === 'play' && a._item) {
      A.playVia(a._item);
      return true;
    }
    return false;
  }

  window.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
      return;
    }
    var k = KEYS[e.keyCode];
    if (!k || !root.classList.contains('nf-tv')) {
      return;
    }
    var done = false;
    var menu = A.chrome.menu();
    if (!menu && dialogOpen()) {
      // Let menus, panels and action sheets handle Back/D-pad themselves
      // before the TV layout navigates away from the underlying page.
      return;
    }
    restore = null;
    enterUntil = 0;
    parked = false;
    if (menu) {
      if (k === 'back' || k === 'left' || k === 'right') {
        A.chrome.closeMenu();
        focus(nav && nav.querySelector('.nf-tv-me'));
        done = true;
      }
    } else if (nav && nav.contains(document.activeElement)) {
      done = navKey(k);
    } else if (root.classList.contains('nf-tvhome') && home.host) {
      done = homeKey(k);
    }
    if (!done && !menu && A.route() === '/details') {
      done = episodesKey(k);
    }
    if (!done && k === 'up' && A.route() === '/details') {
      done = detailsUp();
    }
    if (!done && !menu && k === 'right') {
      done = lineEnd();
    }
    if (done) {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) {
        e.stopImmediatePropagation();
      }
    }
  }, true);

  /* Details: the logo, the facts and the buttons fit one screen, so moving
     among them must not scroll it (the web client centers whatever is
     focused, which pushed the title and the menu off screen). */
  function cleanupDetails() {
    Array.prototype.forEach.call(document.querySelectorAll('.itemDetailPage .detailPagePrimaryContainer'), function (box) {
      if (typeof box._ambTvCleanup === 'function') {
        box._ambTvCleanup();
      }
    });
  }

  /* The summary is cut after a few lines so that the buttons stay on the
     first screen: a button opens the rest. */
  function readMore(box) {
    var ov = box.querySelector('.amb-nf-overview');
    if (!ov || !A.panel) {
      return;
    }
    var b = ov.parentNode.querySelector('.nf-tv-more');
    var cut = ov.scrollHeight > ov.clientHeight + 2;
    if (cut === !!b) {
      return;
    }
    if (b) {
      b.remove();
      return;
    }
    b = A.el('button', 'nf-tv-more', A.t('tvReadMore'));
    b.type = 'button';
    b.addEventListener('click', function () {
      var name = box.querySelector('.itemName');
      A.panel({
        cls: 'nf-tv-more-panel',
        title: name ? name.textContent.trim() : '',
        build: function (body) {
          body.appendChild(A.el('p', 'nf-tv-more-text', ov.textContent));
        }
      });
    });
    ov.parentNode.insertBefore(b, ov.nextSibling);
  }

  /* The client skips short scrolls: the last row of a season stayed cut by the
     edge of the screen. */
  var viewTimer = null;
  document.addEventListener('focusin', function (e) {
    clearTimeout(viewTimer);
    if (!on() || A.route() !== '/details') {
      return;
    }
    var row = e.target.closest && e.target.closest('.itemDetailPage .listItem, .itemDetailPage .card');
    if (!row) {
      return;
    }
    viewTimer = setTimeout(function () {
      if (!row.contains(document.activeElement)) {
        return;
      }
      var hidden = row.getBoundingClientRect().bottom + 24 - window.innerHeight;
      if (hidden > 1) {
        window.scrollBy({ top: hidden, behavior: A.reducedMotion ? 'auto' : 'smooth' });
      }
    }, 350);
  });

  function runDetails() {
    var box = document.querySelector('.itemDetailPage:not(.hide) .detailPagePrimaryContainer');
    if (!box) {
      return;
    }
    readMore(box);
    if (box._ambTv) {
      return;
    }
    box._ambTv = true;
    setCustomScrollMode(box);
    var onFocus = function () {
      if (!root.classList.contains('nf-tv')) {
        return;
      }
      var from = window.scrollY || document.documentElement.scrollTop || 0;
      if (from < 1) {
        return;
      }
      if (A.reducedMotion) {
        window.scrollTo(0, 0);
        return;
      }
      var t0 = null;
      window.requestAnimationFrame(function step(ts) {
        t0 = t0 === null ? ts : t0;
        var k = Math.min(1, (ts - t0) / 240);
        window.scrollTo(0, from * Math.pow(1 - k, 3));
        if (k < 1) {
          window.requestAnimationFrame(step);
        }
      });
    };
    box.addEventListener('focusin', onFocus);
    box._ambTvCleanup = function () {
      box.removeEventListener('focusin', onFocus);
      restoreCustomScrollMode(box);
      Array.prototype.forEach.call(box.querySelectorAll('.nf-tv-more'), function (b) {
        b.remove();
      });
      box._ambTv = false;
      delete box._ambTvCleanup;
    };
  }

  /* Up from the first section always lands on Play: by distance alone the
     web client jumped from the season picker to the top menu. */
  function detailsUp() {
    var a = document.activeElement;
    var page = a && a.closest && a.closest('.itemDetailPage');
    var box = page && page.querySelector('.detailPagePrimaryContainer');
    if (!box || box.contains(a)) {
      return false;
    }
    var top = a.getBoundingClientRect().top;
    var above = Array.prototype.some.call(page.querySelectorAll('.detailPageSecondaryContainer a[href], .detailPageSecondaryContainer button, .detailPageSecondaryContainer .focusable'), function (n) {
      return n !== a && !n.contains(a) && !a.contains(n) && shown(n) && n.getBoundingClientRect().bottom <= top + 2;
    });
    if (above) {
      return false;
    }
    var play = Array.prototype.filter.call(box.querySelectorAll('.btnResume, .btnPlay'), shown)[0];
    return focus(play);
  }

  /* Episodes: right on a row reaches its watched check, left comes back.
     The ends of a line hold the focus instead of jumping to another section. */
  function episodesKey(k) {
    var a = document.activeElement;
    if ((k !== 'left' && k !== 'right') || !a || !a.closest) {
      return false;
    }
    var row = a.closest('.amb-eps-row');
    if (row) {
      if (k === 'right') {
        focus(row.querySelector('.amb-eps-seen'));
      } else {
        focus(row);
      }
      return true;
    }
    if (a.closest('.amb-eps-menu')) {
      return true;
    }
    var head = a.closest('.amb-eps-head');
    if (head) {
      focus(head.querySelector(k === 'right' ? '.amb-eps-season-seen' : '.amb-eps-select'));
      return true;
    }
    return false;
  }

  /* The last card of a line holds the focus: with nothing further right the
     web client went looking for a target in the top menu. */
  function lineEnd() {
    var a = document.activeElement;
    var cell = a && a.closest && a.closest('.card, .amb-nf-card, .amb-nfb-pop, .amb-nf-coll-row');
    var grid = cell && cell.parentNode.closest('.itemsContainer, .amb-nf-grid, .amb-nfb-popular-grid, .amb-nf-coll-list');
    if (!grid) {
      return false;
    }
    var r = a.getBoundingClientRect();
    return !Array.prototype.some.call(grid.querySelectorAll('.card, a[href], button'), function (n) {
      if (cell.contains(n)) {
        return false;
      }
      var b = n.getBoundingClientRect();
      return b.width > 0 && b.left >= r.right - 2 && b.top < r.bottom - 2 && b.bottom > r.top + 2;
    });
  }

  /* Follow a menu choice into the page it opened. */
  function enterChosen() {
    if (!enterUntil || dialogOpen()) {
      return;
    }
    if (Date.now() > enterUntil) {
      enterUntil = 0;
      return;
    }
    if (!nav || !nav.contains(document.activeElement)) {
      return;
    }
    var page = document.querySelector('.page:not(.hide)');
    if (isHome()) {
      enterUntil = 0;
      enterTop();
    } else if (page && (page.querySelector('.card[data-id], .noItemsMessage:not(.hide), .searchFields input'))) {
      if (focusContent(true)) {
        enterUntil = 0;
      }
    }
  }

  /* A page that loads late, or a node removed under the focus, leaves the
     remote with nothing to move from. */
  var lostSince = 0;
  var emptySince = 0; // home has had nothing to focus since then
  var parked = false; // the focus waits on the menu for home to get a title

  function watchdogTick() {
    enterChosen();
    if (!root.classList.contains('nf-tv') || document.hidden || dialogOpen() || restore) {
      lostSince = 0;
      return;
    }
    var a = document.activeElement;
    if (a && a !== document.body && a !== root && shown(a)) {
      lostSince = 0;
      return;
    }
    lostSince = lostSince || Date.now();
    if (Date.now() - lostSince < 500) {
      return;
    }
    lostSince = 0;
    if (root.classList.contains('nf-tvhome')) {
      if (home.mode === 'rows' && home.row && home.row.isConnected) {
        focusCard(home.row, home.row._tvIdx || 0);
      } else if (enterTop()) {
        emptySince = 0;
      } else {
        emptySince = emptySince || Date.now();
        if (Date.now() - emptySince > 1500) {
          parked = focusNav();
        }
      }
    } else if (!focusContent() && !document.querySelector('.docspinner.mdlSpinnerActive')) {
      focusNav();
    }
  }

  function startWatchdog() {
    if (watchdog !== null) {
      return;
    }
    watchdog = setInterval(watchdogTick, 250);
  }

  function stopWatchdog() {
    if (watchdog !== null) {
      clearInterval(watchdog);
      watchdog = null;
    }
    lostSince = 0;
  }

  window.addEventListener('resize', function () {
    if (root.classList.contains('nf-tvhome')) {
      layout();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopWatchdog();
    } else if (root.classList.contains('nf-tv') && on()) {
      startWatchdog();
    }
  });
  document.addEventListener('jellyflix:user', function () {
    last = null;
    restore = null;
    enterUntil = 0;
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  });

  A.module('tv', {
    route: function () {
      if (!isHome()) {
        leaveHome();
      } else if (last) {
        // Back from a title: the page is still there, return to the card.
        restore = { row: last.row, id: last.id, until: Date.now() + 5000 };
      }
    },
    run: function () {
      var active = on();
      root.classList.toggle('nf-tv', active);
      root.classList.toggle('nf-tv-flat', active && /^\/(home|details)$/.test(A.route()));
      if (!active) {
        stopWatchdog();
        leaveHome();
        cleanupDetails();
        restoreAllScrollModes();
        if (nav) {
          nav.remove();
          nav = null;
        }
        clearInterval(clockTimer);
        clockTimer = null;
        return;
      }
      startWatchdog();
      buildNav();
      if (!nav.contains(document.activeElement)) {
        revealNav(nav.querySelector('.nf-tv-link.is-active') || nav.querySelector('.nf-tv-item'));
      }
      if (isHome()) {
        cleanupDetails();
        runHome();
      } else {
        leaveHome();
        if (A.route() === '/details') {
          runDetails();
        } else {
          cleanupDetails();
        }
      }
    }
  });
})();
