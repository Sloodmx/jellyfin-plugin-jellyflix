/* Jellyflix phone extras: edge swipe to go back, search clear button,
   Netflix-style profile pages. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) {
    return;
  }

  A.addStrings({
    en: { clearSearch: 'Clear search' },
    fr: { clearSearch: 'Effacer la recherche' },
    de: { clearSearch: 'Suche l\u00f6schen' },
    es: { clearSearch: 'Borrar b\u00fasqueda' }
  });

  /* ---------- edge swipe back ---------- */
  var EDGE = 28;
  var MIN_DX = 80;
  var start = null;

  function overlayVisible(node) {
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

  function overlayOpen() {
    var nodes = document.querySelectorAll(
      '.nf-panel:not(.is-closing), .nf-profile-menu.is-sheet:not([hidden]), .actionSheet.opened, ' +
      '.MuiDialog-root, .MuiPopover-root, .MuiModal-root, .amb-nf-track-menu:not([hidden]), ' +
      '.amb-eps-menu:not([hidden]), .MuiMenu-paper, .amb-next-screen'
    );
    for (var i = 0; i < nodes.length; i++) {
      if (overlayVisible(nodes[i])) {
        return true;
      }
    }
    return false;
  }

  function swipeAllowed() {
    var r = A.route();
    if (!A.isPhone() || r === '/home' || r === '/login' || r === '/video') {
      return false;
    }
    if (overlayOpen()) {
      return false;
    }
    return !document.querySelector('.dialogContainer .dialog.opened, dialog[open], .videoPlayerContainer:not(.hide)');
  }

  // Capture on window so the web client's own edge swipe (it opens the
  // hidden navigation drawer) never sees the touch while Jellyflix owns the chrome.
  window.addEventListener('touchstart', function (e) {
    start = null;
    if (e.touches.length !== 1 || e.touches[0].clientX > EDGE) {
      return;
    }
    if (document.documentElement.classList.contains('nf-chrome')) {
      e.stopPropagation();
    }
    if (swipeAllowed()) {
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() };
    }
  }, { capture: true, passive: true });

  document.addEventListener('touchmove', function (e) {
    if (start && e.touches.length > 1) {
      start = null;
    }
  }, { capture: true, passive: true });

  document.addEventListener('touchend', function (e) {
    if (!start || e.changedTouches.length !== 1) {
      if (e.changedTouches && e.changedTouches.length > 1) { start = null; }
      return;
    }
    var t = e.changedTouches[0];
    var dx = t.clientX - start.x;
    var dy = Math.abs(t.clientY - start.y);
    var quick = Date.now() - start.at < 700;
    start = null;
    if (dx >= MIN_DX && dy < dx * 0.6 && quick && swipeAllowed()) {
      if (typeof A.back === 'function') {
        A.back();
      } else {
        // Never step out of Jellyfin to an external referrer.
        window.location.replace('#/home');
      }
    }
  }, { passive: true });

  document.addEventListener('touchcancel', function () {
    start = null;
  }, { passive: true });

  /* ---------- search: clear button ---------- */
  function enhanceSearch() {
    var input = document.querySelector('#searchPage:not(.hide) #searchTextInput');
    if (!input || input.parentNode.querySelector('.jf-search-clear')) {
      return;
    }
    var holder = input.parentNode;
    holder.classList.add('jf-search-holder');
    var clear = A.el('button', 'jf-search-clear');
    clear.type = 'button';
    clear.setAttribute('aria-label', A.t('clearSearch'));
    clear.appendChild(A.icon('close'));
    clear.addEventListener('click', function () {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (location.hash.indexOf('query=') > 0) {
        location.hash = '#/search';
      }
      input.focus();
    });
    var sync = function () {
      clear.hidden = !input.value;
    };
    input.addEventListener('input', sync);
    sync();
    holder.appendChild(clear);
    holder.style.setProperty('--jf-search-h', input.offsetHeight + 'px');
  }

  /* ---------- search: let go of the field when tapping elsewhere ----------
     Seerr posters cancel the tap, so the field kept the focus: Android then
     opened the keyboard again and scrolled back up to it. */
  document.addEventListener('touchend', function (e) {
    var input = document.activeElement;
    if (!input || input.id !== 'searchTextInput') {
      return;
    }
    if (!(e.target.closest && e.target.closest('.searchFields'))) {
      input.blur();
    }
  }, { capture: true, passive: true });

  /* ---------- profile menu: avatar header ---------- */
  function enhancePrefsMenu() {
    var page = document.querySelector('.userPreferencesPage:not(.hide) .readOnlyContent, #myPreferencesMenuPage:not(.hide) .readOnlyContent');
    var api = A.api();
    if (!page || !api || page.querySelector('.jf-me')) {
      return;
    }
    var title = page.querySelector('.headerUsername, .sectionTitle');
    if (!title || document.querySelector('#userProfilePage:not(.hide)')) {
      return;
    }
    var me = A.el('div', 'jf-me');
    var av = A.el('div', 'jf-me-avatar');
    var name = (title.textContent || '').trim();
    av.textContent = name.charAt(0).toUpperCase();
    av.style.backgroundColor = A.avatarColor(name);
    api.getCurrentUser().then(function (u) {
      if (u && u.PrimaryImageTag) {
        var url = api.getUserImageUrl(u.Id, { type: 'Primary', tag: u.PrimaryImageTag, height: 240 });
        var probe = new Image();
        probe.onload = function () {
          av.textContent = '';
          av.style.backgroundColor = '';
          av.style.backgroundImage = 'url("' + url + '")';
        };
        probe.onerror = function () {
          av.textContent = name.charAt(0).toUpperCase();
          av.style.backgroundColor = A.avatarColor(name);
          av.style.backgroundImage = '';
        };
        probe.src = url;
      }
    }).catch(function () { /* initial stays */ });
    me.appendChild(av);
    me.appendChild(A.el('div', 'jf-me-name', name));
    page.insertBefore(me, page.firstChild);
    title.classList.add('jf-me-title');
  }

  /* ---------- details: skeleton while the page loads ---------- */
  var skel = null;
  var skelSince = 0;
  var skelTimer = null;
  function detailsReady() {
    var p = document.querySelector('.itemDetailPage:not(.hide)');
    return !!(p && p.querySelector('.itemName, .amb-nf-title, .detailPageContent .nameContainer'));
  }
  function clearSkelTimer() {
    if (skelTimer) {
      clearTimeout(skelTimer);
      skelTimer = null;
    }
  }
  function armSkelTimer() {
    clearSkelTimer();
    var left = Math.max(0, 15000 - (Date.now() - skelSince));
    skelTimer = setTimeout(function () {
      skelTimer = null;
      skelSince = 0;
      if (skel) {
        skel.remove();
        skel = null;
      }
      if (typeof A.schedule === 'function') {
        A.schedule();
      }
    }, left);
  }
  function updateDetailsSkeleton() {
    var want = A.route() === '/details' && !detailsReady() && Date.now() - skelSince < 15000;
    if (want) {
      if (!skel) {
        skel = A.el('div', 'jf-dskel');
        skel.setAttribute('aria-hidden', 'true');
        skel.appendChild(A.el('div', 'jf-dskel-hero amb-skeleton'));
        var body = A.el('div', 'jf-dskel-body');
        ['jf-dskel-title', 'jf-dskel-meta', 'jf-dskel-btn', 'jf-dskel-line', 'jf-dskel-line', 'jf-dskel-line short'].forEach(function (c) {
          body.appendChild(A.el('div', c + ' amb-skeleton'));
        });
        skel.appendChild(body);
        document.body.appendChild(skel);
      }
      if (!skelTimer) { armSkelTimer(); }
    } else {
      clearSkelTimer();
      if (skel) {
        skel.remove();
        skel = null;
      }
    }
  }

  /* ---------- header links: fade the edge that hides more of them ---------- */
  var navNode = null;
  var navWatch = null;
  function paintNavFade() {
    if (!navNode) {
      return;
    }
    var left = navNode.scrollLeft;
    var rest = navNode.scrollWidth - navNode.clientWidth - left;
    navNode.classList.toggle('has-more-before', left > 2);
    navNode.classList.toggle('has-more-after', rest > 2);
  }
  /* A plain mouse wheel has no sideways axis. */
  function onNavWheel(e) {
    if (e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      return;
    }
    var before = navNode ? navNode.scrollLeft : 0;
    if (navNode) {
      navNode.scrollLeft += e.deltaY;
      if (navNode.scrollLeft !== before) {
        e.preventDefault();
      }
    }
  }
  function watchNav() {
    var nav = document.querySelector('.MuiAppBar-root .nf-nav');
    if (nav !== navNode) {
      if (navNode) {
        navNode.removeEventListener('scroll', paintNavFade);
        navNode.removeEventListener('wheel', onNavWheel);
      }
      if (navWatch) {
        navWatch.disconnect();
        navWatch = null;
      }
      navNode = nav;
      if (nav) {
        nav.addEventListener('scroll', paintNavFade, { passive: true });
        nav.addEventListener('wheel', onNavWheel, { passive: false });
        if ('ResizeObserver' in window) {
          navWatch = new ResizeObserver(paintNavFade);
          navWatch.observe(nav);
        }
      }
    }
    paintNavFade();
  }

  /* ---------- rotation with a menu open ----------
     The web client places an action sheet once, next to its button: after a
     rotation it could sit below the screen, with only the dimmed page left. */
  var sheetTimer = null;
  function keepSheetOnScreen() {
    sheetTimer = null;
    document.querySelectorAll('.actionSheet.opened').forEach(function (sheet) {
      var r = sheet.getBoundingClientRect();
      if (!r.width || (r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth)) {
        return;
      }
      var gap = 10;
      sheet.style.maxHeight = (window.innerHeight - 2 * gap) + 'px';
      r = sheet.getBoundingClientRect();
      sheet.style.top = Math.max(gap, Math.min(r.top, window.innerHeight - r.height - gap)) + 'px';
      sheet.style.left = Math.max(gap, Math.min(r.left, window.innerWidth - r.width - gap)) + 'px';
    });
  }
  window.addEventListener('resize', function () {
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(keepSheetOnScreen, 120);
  });

  A.module('mobile', {
    route: function () {
      skelSince = Date.now();
      clearSkelTimer();
      updateDetailsSkeleton();
    },
    run: function () {
      updateDetailsSkeleton();
      watchNav();
      enhanceSearch();
      if (A.isPhone() && /^\/mypreferencesmenu/.test(A.route())) {
        enhancePrefsMenu();
      }
    }
  });
})();
