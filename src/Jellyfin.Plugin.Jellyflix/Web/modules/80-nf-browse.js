/* Jellyflix module: nf-browse
   Browse surfaces in Netflix style: library pages (#/movies, #/tv, #/list,
   favorites), the search page (Netflix empty state, "Explore titles related
   to" line, popular searches grid), person / genre / studio pages, and the
   route classes the stylesheet needs (dialogs, spinner, toasts and admin
   pages are pure CSS). Native nodes are only hidden, never removed. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) {
    return;
  }

  A.addStrings({
    en: {
      nfbNoMatch: 'Your search for "{0}" did not have any matches.', nfbSuggest: 'Suggestions:',
      nfbTip1: 'Try different keywords', nfbTip2: 'Looking for a movie or TV show?', nfbTip3: 'Try using a movie, TV show title, an actor or director',
      nfbTip4: 'Try a genre, like comedy, romance, sports, or drama', nfbExplore: 'Explore titles related to:', nfbPopular: 'Popular searches', nfbRecent: 'Recent searches', nfbClear: 'Clear', nfbGenres: 'Genres',
      nfbListEmpty: 'You haven\u2019t added any titles to your list yet.', nfbListHint: 'Use the + button on any title to save it here. Your list is stored as Jellyfin favorites.', nfbMyListHint: 'My List is your Jellyfin favorites (\u2605), synced across your devices.', nfbBorn: 'Born {0}', nfbTitles: '{0} titles', nfbTitles1: '1 title', nfbNone: 'No titles here.'
    },
    fr: {
      nfbNoMatch: 'Votre recherche de \u00ab\u00a0{0}\u00a0\u00bb n\u2019a donn\u00e9 aucun r\u00e9sultat.', nfbSuggest: 'Suggestions\u00a0:',
      nfbTip1: 'Essayez des mots-cl\u00e9s diff\u00e9rents', nfbTip2: 'Vous cherchez un film ou une s\u00e9rie\u00a0?', nfbTip3: 'Essayez avec le titre d\u2019un film ou d\u2019une s\u00e9rie, le nom d\u2019un acteur ou d\u2019un r\u00e9alisateur',
      nfbTip4: 'Essayez un genre, comme com\u00e9die, romance, sport ou drame', nfbExplore: 'Explorez les titres li\u00e9s \u00e0\u00a0:', nfbPopular: 'Recherches populaires', nfbRecent: 'Recherches r\u00e9centes', nfbClear: 'Effacer', nfbGenres: 'Genres',
      nfbListEmpty: 'Vous n\u2019avez encore ajout\u00e9 aucun titre \u00e0 votre liste.', nfbListHint: 'Utilisez le bouton + d\u2019un titre pour le retrouver ici. Votre liste correspond \u00e0 vos favoris Jellyfin.', nfbMyListHint: 'Ma liste correspond \u00e0 vos favoris Jellyfin (\u2605), synchronis\u00e9s sur tous vos appareils.', nfbBorn: 'N\u00e9(e) le {0}', nfbTitles: '{0} titres', nfbTitles1: '1 titre', nfbNone: 'Aucun titre ici.'
    },
    de: {
      nfbNoMatch: 'Ihre Suche nach \u201e{0}\u201c ergab keine Treffer.', nfbSuggest: 'Vorschl\u00e4ge:',
      nfbTip1: 'Andere Suchbegriffe verwenden', nfbTip2: 'Suchen Sie einen Film oder eine Serie?', nfbTip3: 'Titel, Schauspieler oder Regisseur eingeben',
      nfbTip4: 'Ein Genre wie Kom\u00f6die, Romantik, Sport oder Drama ausprobieren', nfbExplore: 'Titel entdecken zu:', nfbPopular: 'Beliebte Suchanfragen', nfbRecent: 'Letzte Suchen', nfbClear: 'L\u00f6schen', nfbGenres: 'Genres',
      nfbListEmpty: 'Sie haben Ihrer Liste noch keine Titel hinzugef\u00fcgt.', nfbListHint: 'Mit der Schaltfl\u00e4che + speichern Sie Titel hier. Ihre Liste sind Ihre Jellyfin-Favoriten.', nfbMyListHint: 'Meine Liste sind Ihre Jellyfin-Favoriten (\u2605), auf allen Ger\u00e4ten synchron.', nfbBorn: 'Geboren am {0}', nfbTitles: '{0} Titel', nfbTitles1: '1 Titel', nfbNone: 'Keine Titel vorhanden.'
    },
    es: {
      nfbNoMatch: 'Tu b\u00fasqueda de "{0}" no ha dado ning\u00fan resultado.', nfbSuggest: 'Sugerencias:',
      nfbTip1: 'Prueba con otras palabras clave', nfbTip2: '\u00bfBuscas una pel\u00edcula o una serie?', nfbTip3: 'Prueba con el t\u00edtulo, un actor o un director',
      nfbTip4: 'Prueba con un g\u00e9nero, como comedia, romance, deportes o drama', nfbExplore: 'Explora t\u00edtulos relacionados con:', nfbPopular: 'B\u00fasquedas populares', nfbRecent: 'B\u00fasquedas recientes', nfbClear: 'Borrar', nfbGenres: 'G\u00e9neros',
      nfbListEmpty: 'Todav\u00eda no has a\u00f1adido ning\u00fan t\u00edtulo a tu lista.', nfbListHint: 'Usa el bot\u00f3n + de cualquier t\u00edtulo para guardarlo aqu\u00ed. Tu lista corresponde a tus favoritos de Jellyfin.', nfbMyListHint: 'Mi lista son tus favoritos de Jellyfin (\u2605), sincronizados en todos tus dispositivos.', nfbBorn: 'Naci\u00f3 el {0}', nfbTitles: '{0} t\u00edtulos', nfbTitles1: '1 t\u00edtulo', nfbNone: 'No hay t\u00edtulos aqu\u00ed.'
    }
  });

  var root = document.documentElement;
  var ROUTE_CLASSES = {
    'amb-r-library': /^\/(movies|tv|music|livetv|list|favorites|homevideos|books|musicvideos)$/,
    'amb-r-search': /^\/search$/,
    'amb-r-prefs': /^\/(mypreferences|userprofile|userprofiles)/,
    'amb-r-admin': /^\/(dashboard|configurationpage|plugins|users|libraries|networking|devices|activity|logs|tasks|playback|metadata|branding|livetv\/|keys|apikeys|scheduledtasks|encodingsettings|userprofiles|useredit|userparentalcontrol|userlibraryaccess|userpassword|usernew|serveractivity|log)/
  };
  var DETAIL_TYPES = { Person: 'person', Genre: 'genre', MusicGenre: 'genre', Studio: 'studio' };

  function activePage() {
    return document.querySelector('.mainAnimatedPage:not(.hide)') || document.querySelector('.page:not(.hide)');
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

  function setRouteClasses(route) {
    Object.keys(ROUTE_CLASSES).forEach(function (cls) {
      root.classList.toggle(cls, ROUTE_CLASSES[cls].test(route));
    });
  }

  /* ---------------------------------------------------------------------
     Person / genre / studio pages
     --------------------------------------------------------------------- */
  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    } catch (e) {
      return iso.slice(0, 10);
    }
  }

  function titleCount(n) {
    return n === 1 ? A.t('nfbTitles1') : A.t('nfbTitles', n);
  }

  function buildHead(item) {
    var head = A.el('div', 'amb-nfb-head');
    var kind = DETAIL_TYPES[item.Type];
    var tag = item.ImageTags && item.ImageTags.Primary;
    if (kind === 'person') {
      var ph = A.el('div', 'amb-nfb-photo');
      if (tag) {
        var img = A.el('img');
        img.alt = '';
        img.loading = 'lazy';
        img.addEventListener('error', function () {
          if (img.parentNode) {
            img.replaceWith(A.icon('person'));
          }
        });
        img.src = A.imageUrl(item.Id, 'Primary', tag, 320);
        ph.appendChild(img);
      } else {
        ph.appendChild(A.icon('person'));
      }
      head.appendChild(ph);
    }
    var txt = A.el('div', 'amb-nfb-headtext');
    txt.appendChild(A.el('h1', 'amb-nfb-name', item.Name));
    var sub = [];
    if (kind === 'person' && item.PremiereDate) {
      sub.push(A.t('nfbBorn', formatDate(item.PremiereDate)));
    }
    if (item.ProductionLocations && item.ProductionLocations[0]) {
      sub.push(item.ProductionLocations[0]);
    }
    var n = (item.MovieCount || 0) + (item.SeriesCount || 0);
    if (kind !== 'person' && n) {
      sub.push(titleCount(n));
    }
    if (sub.length) {
      txt.appendChild(A.el('div', 'amb-nfb-sub', sub.join('  \u00b7  ')));
    }
    head.appendChild(txt);
    return head;
  }

  function setupDetail(page, id) {
    page.setAttribute('data-nfb-id', id);
    page.classList.remove('amb-nfb-detail', 'amb-nfb-person', 'amb-nfb-genre', 'amb-nfb-studio');
    var old = page.querySelector('.amb-nfb-head');
    if (old) {
      old.remove();
    }
    A.getItem(id).then(function (item) {
      var kind = item && DETAIL_TYPES[item.Type];
      if (!kind || page.getAttribute('data-nfb-id') !== id) {
        return;
      }
      page.classList.add('amb-nfb-detail', 'amb-nfb-' + kind);
      page._nfbHead = buildHead(item);
      placeHead(page);
    }).catch(function () {
      /* keep stock page */
    });
  }

  function placeHead(page) {
    var head = page._nfbHead;
    var ribbon = page.querySelector('.detailRibbon');
    if (head && ribbon && head.nextSibling !== ribbon) {
      ribbon.parentNode.insertBefore(head, ribbon);
    }
  }

  function runDetail() {
    var page = document.querySelector('.itemDetailPage:not(.hide)');
    var id = A.hashParams().get('id');
    if (!page || !id) {
      return;
    }
    if (page.getAttribute('data-nfb-id') !== id) {
      setupDetail(page, id);
    } else if (page.classList.contains('amb-nfb-detail')) {
      placeHead(page);
    }
  }

  /* ---------------------------------------------------------------------
     Search page
     --------------------------------------------------------------------- */
  function searchPage() {
    var p = activePage();
    return p && p.querySelector('.searchResults, .searchSuggestions, .noItemsMessage, .searchFields') ? p : null;
  }

  function emptyState(page, query) {
    var box = page.querySelector('.amb-nfb-empty');
    if (box && box.getAttribute('data-q') === query) {
      return;
    }
    if (box) {
      box.remove();
    }
    box = A.el('div', 'amb-nfb-empty padded-left padded-right');
    box.setAttribute('data-q', query);
    box.setAttribute('role', 'status');
    box.appendChild(A.el('p', 'amb-nfb-empty-title', A.t('nfbNoMatch', query)));
    box.appendChild(A.el('p', 'amb-nfb-empty-label', A.t('nfbSuggest')));
    var ul = A.el('ul');
    ['nfbTip1', 'nfbTip2', 'nfbTip3', 'nfbTip4'].forEach(function (k) {
      ul.appendChild(A.el('li', null, A.t(k)));
    });
    box.appendChild(ul);
    var msg = page.querySelector('.noItemsMessage');
    msg.parentNode.insertBefore(box, msg.nextSibling);
  }

  /* "Explore titles related to:" built from the genres of the top results.
     Results are cached per query word (bounded LRU + TTL): going back to a
     previous search never repeats the request. */
  var exploreCache = new Map();
  var EXPLORE_MAX = 24;
  var EXPLORE_TTL = 5 * 60 * 1000;

  function exploreCacheGet(query) {
    var key = String(query || '').trim().toLowerCase();
    if (!key) {
      return null;
    }
    var hit = exploreCache.get(key);
    if (!hit) {
      return null;
    }
    if (Date.now() - hit.at > EXPLORE_TTL) {
      exploreCache.delete(key);
      return null;
    }
    // Refresh recency (Map keeps insertion order).
    exploreCache.delete(key);
    exploreCache.set(key, hit);
    return hit.genres;
  }

  function exploreCacheSet(query, genres) {
    var key = String(query || '').trim().toLowerCase();
    if (!key) {
      return;
    }
    exploreCache.delete(key);
    exploreCache.set(key, { at: Date.now(), genres: genres || [] });
    while (exploreCache.size > EXPLORE_MAX) {
      var oldest = exploreCache.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      exploreCache.delete(oldest);
    }
  }

  function renderExploreLine(line, query, genres) {
    if (!line || line.getAttribute('data-q') !== query || !line.isConnected) {
      return;
    }
    line.textContent = '';
    line.classList.remove('is-ready');
    if (!genres || !genres.length) {
      return;
    }
    var c = A.api();
    var server = c && c.serverId ? c.serverId() : '';
    line.appendChild(A.el('span', 'amb-nfb-explore-label', A.t('nfbExplore')));
    genres.forEach(function (g) {
      var a = A.el('a', 'amb-nfb-explore-link', g.Name);
      a.href = '#/details?id=' + g.Id + '&serverId=' + server;
      line.appendChild(a);
    });
    line.classList.add('is-ready');
  }

  function exploreLine(page, query) {
    var results = page.querySelector('.searchResults');
    if (!results) {
      return;
    }
    var line = page.querySelector('.amb-nfb-explore');
    if (line && line.getAttribute('data-q') === query) {
      if (line.nextSibling !== results.firstChild && line.parentNode === results && results.firstChild !== line) {
        results.insertBefore(line, results.firstChild);
      }
      if (line.classList.contains('is-ready')) {
        return;
      }
      var hitLine = exploreCacheGet(query);
      if (hitLine) {
        renderExploreLine(line, query, hitLine);
      }
      // Either the cached result was just painted or the first request is
      // still in flight: never start a second request for the same word.
      return;
    }
    if (line) {
      line.remove();
    }
    line = A.el('div', 'amb-nfb-explore padded-left padded-right');
    line.setAttribute('data-q', query);
    results.insertBefore(line, results.firstChild);
    var cached = exploreCacheGet(query);
    if (cached) {
      renderExploreLine(line, query, cached);
      return;
    }
    var c = A.api();
    if (!c) {
      return;
    }
    c.getItems(c.getCurrentUserId(), {
      SearchTerm: query, IncludeItemTypes: 'Movie,Series', Recursive: true, Limit: 12, Fields: 'Genres', EnableImages: false
    }).then(function (r) {
      var seen = {};
      var genres = [];
      (r.Items || []).forEach(function (it) {
        (it.GenreItems || []).forEach(function (g) {
          if (!seen[g.Id] && genres.length < 6) {
            seen[g.Id] = 1;
            genres.push(g);
          }
        });
      });
      exploreCacheSet(query, genres);
      if (line.getAttribute('data-q') !== query || !line.isConnected) {
        return;
      }
      renderExploreLine(line, query, genres);
    }).catch(function () {
      /* Remove the failed line so the next run can retry the request. */
      if (line.getAttribute('data-q') === query) {
        line.remove();
      }
    });
  }

  /* Blank search: turn the plain list of suggestion links into a grid of
     landscape cards, like Netflix's "Popular searches". */
  function popularGrid(page) {
    var list = page.querySelector('.searchSuggestions:not(.hide)');
    if (!list || list.querySelector('.amb-nfb-popular')) {
      return;
    }
    var links = Array.prototype.slice.call(list.querySelectorAll('a[href*="id="]'));
    if (!links.length) {
      return;
    }
    var c = A.api();
    if (!c) {
      return;
    }
    var ids = links.map(function (a) {
      return new URLSearchParams(a.getAttribute('href').split('?')[1]).get('id');
    }).filter(Boolean);
    var grid = A.el('div', 'amb-nfb-popular padded-left padded-right');
    grid.appendChild(A.el('h2', 'amb-nfb-popular-title', A.t('nfbPopular')));
    var wrap = A.el('div', 'amb-nfb-popular-grid');
    grid.appendChild(wrap);
    list.appendChild(grid);
    c.getItems(c.getCurrentUserId(), { Ids: ids.join(','), Fields: 'PrimaryImageAspectRatio', EnableImageTypes: 'Backdrop,Thumb,Primary', ImageTypeLimit: 1 }).then(function (r) {
      var byId = {};
      (r.Items || []).forEach(function (it) {
        byId[it.Id] = it;
      });
      ids.forEach(function (id) {
        var it = byId[id];
        if (!it) {
          return;
        }
        var a = A.el('a', 'amb-nfb-pop');
        a.href = A.detailsHref(it);
        a.setAttribute('aria-label', it.Name);
        var img = A.backdropOf ? A.backdropOf(it, 480) : null;
        if (!img && it.ImageTags && it.ImageTags.Primary) {
          img = A.imageUrl(it.Id, 'Primary', it.ImageTags.Primary, 480);
        }
        var pic = A.el('div', 'amb-nfb-pop-img');
        if (img) {
          pic.style.backgroundImage = 'url("' + img + '")';
        }
        a.appendChild(pic);
        a.appendChild(A.el('span', 'amb-nfb-pop-name', it.Name));
        wrap.appendChild(a);
      });
      list.classList.add('amb-nfb-has-popular');
    }).catch(function () {
      grid.remove();
    });
  }

  /* ---- recent searches ----
     Saved when a result is opened, so half-typed words never end up here.
     Kept on this device, per user. */
  var RECENT_MAX = 8;

  function recentKey() {
    var c = A.api();
    return 'jellyflix-recent-' + (c && c.getCurrentUserId ? (c.getCurrentUserId() || 'anon') : 'anon');
  }

  function recent() {
    try {
      var l = JSON.parse(window.localStorage.getItem(recentKey()));
      return Array.isArray(l) ? l.filter(function (q) { return typeof q === 'string'; }) : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecent(list) {
    try {
      window.localStorage.setItem(recentKey(), JSON.stringify(list.slice(0, RECENT_MAX)));
    } catch (e) { /* private mode */ }
  }

  document.addEventListener('click', function (e) {
    if (A.route() !== '/search' || !A.api() || !e.target.closest || !e.target.closest('.searchResults .card')) {
      return;
    }
    var q = (A.hashParams().get('query') || '').trim();
    if (q) {
      saveRecent([q].concat(recent().filter(function (x) {
        return x.toLowerCase() !== q.toLowerCase();
      })));
    }
  }, true);

  function chip(label, href, iconName) {
    var a = A.el('a', 'focusable');
    a.href = href;
    if (iconName) {
      a.appendChild(A.icon(iconName));
    }
    a.appendChild(A.el('span', null, label));
    return a;
  }

  function recentBlock(page) {
    var host = page.querySelector('.searchSuggestions:not(.hide)');
    if (!host || host.querySelector('.nf-recent')) {
      return;
    }
    var box = A.el('div', 'nf-recent padded-left padded-right');
    // The first child is the stock title, hidden once our grid is in.
    host.insertBefore(box, host.firstElementChild ? host.firstElementChild.nextSibling : null);
    var list = recent();
    if (list.length) {
      var head = A.el('div', 'nf-recent-head');
      head.appendChild(A.el('h2', null, A.t('nfbRecent')));
      var clear = A.el('button', 'nf-recent-clear focusable', A.t('nfbClear'));
      clear.type = 'button';
      head.appendChild(clear);
      var chips = A.el('div', 'nf-recent-list');
      list.forEach(function (q) {
        chips.appendChild(chip(q, '#/search?query=' + encodeURIComponent(q), 'history'));
      });
      clear.addEventListener('click', function () {
        saveRecent([]);
        head.remove();
        chips.remove();
      });
      box.appendChild(head);
      box.appendChild(chips);
    }
    if (typeof A.genreList !== 'function') {
      return;
    }
    Promise.resolve(A.genreList()).then(function (g) {
      if (!g || !g.length) {
        return;
      }
      var h = A.el('div', 'nf-recent-head');
      h.appendChild(A.el('h2', null, A.t('nfbGenres')));
      box.appendChild(h);
      var l = A.el('div', 'nf-recent-list');
      g.slice(0, 14).forEach(function (x) {
        l.appendChild(chip(x.Name, '#/details?id=' + x.Id + '&serverId=' + A.api().serverId()));
      });
      box.appendChild(l);
    }).catch(function () { /* no genres */ });
  }

  /* Seerr row (Jellyfin Enhanced). It can be added to the old results just
     before Jellyfin replaces them (its search waits longer), and is then
     dropped with them: the row shows for a moment and never comes back.
     Rescue a row that left with its container. A row Jellyfin Enhanced
     removes itself leaves alone, so it stays removed. */
  function seerrRowIn(node) {
    return node.nodeType === 1 && !node.classList.contains('jellyseerr-section')
      ? node.querySelector('.jellyseerr-section') : null;
  }

  function placeSeerrRow(page) {
    var row = page.querySelector('.jellyseerr-section[data-amb-kept]');
    var results = row && page.querySelector('.searchResults');
    if (!results) {
      return;
    }
    // After the last Movies / Shows section, where Jellyfin Enhanced puts it.
    var after = null;
    Array.prototype.forEach.call(results.querySelectorAll('.verticalSection:not(.jellyseerr-section)'), function (sec) {
      var card = sec.querySelector('[data-type]');
      if (card && /^(movie|series)$/i.test(card.getAttribute('data-type'))) {
        after = sec;
      }
    });
    if (after) {
      if (row.previousElementSibling !== after) {
        after.parentNode.insertBefore(row, after.nextSibling);
      }
    } else if (row.parentNode !== results) {
      results.appendChild(row);
    }
  }

  function watchSeerrRow(page) {
    if (page._ambSeerrWatch || !('MutationObserver' in window)) {
      return;
    }
    page._ambSeerrWatch = new MutationObserver(function (records) {
      var lost = null;
      records.forEach(function (rec) {
        Array.prototype.forEach.call(rec.removedNodes, function (n) {
          lost = (!n.isConnected && seerrRowIn(n)) || lost;
        });
      });
      var input = page.querySelector('.searchfields-txtSearch');
      if (lost && page.isConnected && input && input.value.trim() && !page.querySelector('.jellyseerr-section')) {
        lost.setAttribute('data-amb-kept', '');
        page.appendChild(lost);
      }
      placeSeerrRow(page);
    });
    page._ambSeerrWatch.observe(page, { childList: true, subtree: true });
  }

  /* A recent search, the header box and Back fill the field without an
     "input" event, the only thing Jellyfin Enhanced listens to for its Seerr
     row: send it. Jellyfin itself ignores it, the value is the one it set. */
  function announceQuery(input) {
    if (input._ambHeard === undefined) {
      input._ambHeard = '';
      input.addEventListener('input', function () {
        input._ambHeard = input.value;
      });
    }
    if (input._ambHeard !== input.value) {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function runSearch() {
    var page = searchPage();
    if (!page) {
      return;
    }
    watchSeerrRow(page);
    page.classList.add('amb-nfb-search');
    /* The header search box already holds the query on desktop: hide the
       duplicate field, like Netflix. */
    var hdr = document.querySelector('.amb-search input');
    page.classList.toggle('amb-nfb-hdrsearch', !!(hdr && hdr.offsetParent !== null && hdr.getBoundingClientRect().width > 80 && !A.isTv() && !A.isPhone()));
    var input = page.querySelector('.searchfields-txtSearch');
    if (input) {
      announceQuery(input);
    }
    var query = ((input && input.value) || A.hashParams().get('query') || '').trim();
    var msg = page.querySelector('.noItemsMessage');
    var results0 = page.querySelector('.searchResults');
    // Jellyfin Enhanced / Seerr owns its own results section and no-results
    // message on the search page. Never cover its results with Jellyflix's
    // library-only empty state (searches for titles not in the library are
    // common when the user wants to request them through Seerr).
    var seerrOwnsSearch = !!(page.querySelector(
      '.jellyseerr-section, .jellyseerr-no-results-message, #jellyseerr-search-icon.is-active'
    ));
    var empty = msg && !msg.classList.contains('hide') && msg.textContent.trim() && query &&
      !(results0 && results0.querySelector('.card')) && !seerrOwnsSearch;
    page.classList.toggle('amb-nfb-noresults', !!empty);
    if (empty) {
      emptyState(page, query);
    } else {
      var box = page.querySelector('.amb-nfb-empty');
      if (box) {
        box.remove();
      }
    }
    var results = page.querySelector('.searchResults');
    if (query && results && results.querySelector('.card')) {
      exploreLine(page, query);
    } else {
      var ex = page.querySelector('.amb-nfb-explore');
      if (ex) {
        ex.remove();
      }
    }
    if (!query) {
      recentBlock(page);
      popularGrid(page);
    }
  }

  /* ---------------------------------------------------------------------
     Library pages: the React toolbar lives in the fixed app bar; tag it so
     the stylesheet can target it without relying on emotion class hashes.
     --------------------------------------------------------------------- */
  function runLibrary() {
    var bars = document.querySelectorAll('.MuiAppBar-root .MuiToolbar-root');
    for (var i = 0; i < bars.length; i++) {
      var b = bars[i];
      var isLib = !!b.querySelector('.MuiTypography-h2, .MuiChip-root, .MuiButtonGroup-root');
      b.classList.toggle('amb-nfb-libbar', isLib && !b.querySelector('.nf-nav, .amb-search'));
    }
  }

  /* ---------------------------------------------------------------------
     My List (home favorites tab): Netflix empty state when nothing is saved.
     Wait until the sections have settled (all hidden for 800 ms) so the
     message never flashes while the rows are still loading.
     --------------------------------------------------------------------- */
  /* Total favorites for the My List page heading: comes from the API
     response (EnableTotalRecordCount), never parsed from localized paging
     text. Native paging stays visible so every page is reachable. */
  var mlTotal = null;
  var mlTotalStatus = 'idle';
  var mlTotalGen = 0;
  function fetchMyListTotal() {
    var c = A.api();
    if (!c || mlTotalStatus === 'pending') {
      return;
    }
    if (mlTotalStatus === 'done' && mlTotal !== null) {
      return;
    }
    mlTotalStatus = 'pending';
    var gen = mlTotalGen;
    c.getItems(c.getCurrentUserId(), {
      IsFavorite: true, Recursive: true, IncludeItemTypes: 'Movie,Series',
      Limit: 1, EnableTotalRecordCount: true
    }).then(function (r) {
      if (gen !== mlTotalGen) {
        return;
      }
      mlTotal = r && typeof r.TotalRecordCount === 'number'
        ? r.TotalRecordCount
        : ((r && r.Items && r.Items.length) || 0);
      mlTotalStatus = 'done';
      if (typeof A.schedule === 'function') {
        A.schedule();
      }
    }, function () {
      if (gen !== mlTotalGen) {
        return;
      }
      mlTotal = null;
      mlTotalStatus = 'error';
    });
  }

  function resetListCaches() {
    mlTotal = null;
    mlTotalStatus = 'idle';
    mlTotalGen++;
    mlPending = false;
    mlGen++;
    mlInfo = {};
  }

  function cleanupMyList() {
    document.querySelectorAll('.amb-mylist-page').forEach(function (p) {
      p.classList.remove('amb-mylist-page', 'amb-ml-single', 'amb-ml-none', 'amb-nfb-none');
    });
    document.querySelectorAll('.amb-nfb-listempty').forEach(function (n) { n.remove(); });
    document.querySelectorAll('.amb-mylist-head').forEach(function (h) { h.remove(); });
    document.querySelectorAll('.itemsContainer[data-amb-group]').forEach(function (b) {
      b.removeAttribute('data-amb-group');
    });
    document.querySelectorAll('.amb-ml-group').forEach(function (h) { h.remove(); });
  }

  /* Jellyfin keeps the page while a title is open and shows it again as it
     was: take out what has left the list since. An added title needs its place
     in the sort order, and several pages their numbers: the list is then loaded
     again, at the same scroll position. */
  function refreshMyList(page) {
    var box = page.querySelector('.itemsContainer');
    var c = A.api();
    if (!page._ambListStale || page._ambListBusy || !box || !c) {
      return;
    }
    // Changed from the preview of a card here: wait until it is closed.
    if (page._ambListStale === 'shown' && document.querySelector('.amb-nfp.is-open')) {
      clearTimeout(mlStaleTimer);
      mlStaleTimer = setTimeout(A.schedule, 400);
      return;
    }
    page._ambListStale = false;
    page._ambListBusy = true;
    var gen = mlGen;
    c.getItems(c.getCurrentUserId(), {
      IsFavorite: true, Recursive: true, IncludeItemTypes: 'Movie,Series', EnableImages: false, EnableUserData: false
    }).then(function (r) {
      page._ambListBusy = false;
      if (gen !== mlGen || !box.isConnected) {
        return;
      }
      if (page.classList.contains('hide')) {
        page._ambListStale = 'hidden';
        return;
      }
      var saved = {};
      r.Items.forEach(function (it) { saved[it.Id] = true; });
      var cards = Array.prototype.slice.call(box.querySelectorAll('.card[data-id], .listItem[data-id]'));
      var gone = cards.filter(function (n) { return !saved[n.getAttribute('data-id')]; });
      var whole = page.classList.contains('amb-ml-single') && !page.querySelector('.btnFilter .filterButtonBubble:not(.hide)');
      if (whole && cards.length - gone.length === r.Items.length) {
        gone.forEach(function (n) {
          var next = n.contains(document.activeElement) && cards[cards.indexOf(n) + 1];
          n.remove();
          if (next) { next.focus({ preventScroll: true }); }
        });
        box.removeAttribute('data-amb-group');
        if (!box.querySelector('.card')) {
          box.textContent = '';
        }
      } else if (typeof box.refreshItems === 'function') {
        reloadMyList(box);
      }
      A.schedule();
    }).catch(function () {
      page._ambListBusy = false;
    });
  }

  /* The box keeps its height until the new cards have their text, or the page
     would get shorter and scroll up. */
  function reloadMyList(box) {
    var y = window.scrollY;
    box.style.minHeight = box.offsetHeight + 'px';
    box.removeAttribute('data-amb-group');
    Promise.resolve(box.refreshItems()).catch(function () { /* the old cards stay */ }).then(function () {
      A.schedule();
      setTimeout(function () {
        box.style.minHeight = '';
        if (A.isMyListRoute() && Math.abs(window.scrollY - y) > 1) {
          window.scrollTo(0, y);
        }
      }, 600);
    });
  }

  /* The client focuses the first poster, and a phone on its side then scrolls
     past the title. Until the user touches the page, it stays at the top. */
  function openAtTop() {
    var types = ['touchstart', 'wheel', 'mousedown', 'keydown'];
    var onScroll = function () {
      if (A.isMyListRoute() && window.scrollY) { window.scrollTo(0, 0); }
    };
    var stop = function () {
      window.removeEventListener('scroll', onScroll);
      types.forEach(function (t) { window.removeEventListener(t, stop, true); });
    };
    types.forEach(function (t) { window.addEventListener(t, stop, { capture: true, passive: true }); });
    window.addEventListener('scroll', onScroll, { passive: true });
    setTimeout(stop, 3000);
    onScroll();
  }

  /* My List page (#/list of favorite movies and series): a title and count
     on the left, the toolbar on the right, like the Movies / TV Shows pages. */
  function runMyListPage() {
    var page = document.querySelector('.page.libraryPage:not(.hide)');
    var bar = page && page.querySelector('.itemsViewSettingsContainer');
    if (!bar) {
      return;
    }
    page.classList.add('amb-mylist-page');
    refreshMyList(page);
    var head = bar.querySelector(':scope > .amb-mylist-head');
    if (!head) {
      head = A.el('div', 'amb-mylist-head');
      head.appendChild(A.el('h1', 'amb-mylist-h1', tr('myList', 'My List')));
      head.appendChild(A.el('span', 'amb-mylist-count', ''));
      bar.insertBefore(head, bar.firstChild);
      if (!A.cameBack) { openAtTop(); }
    }
    head.title = A.t('nfbMyListHint');
    if (mlTotalStatus === 'idle' || (mlTotalStatus === 'error' && !mlTotalErrorShown)) {
      if (mlTotalStatus === 'error') {
        mlTotalErrorShown = true;
      }
      fetchMyListTotal();
    }
    var cnt = head.querySelector('.amb-mylist-count');
    /* One total only. The native "1-n of n" says nothing more on a single
       page and does not follow a removal. With a filter on, the favorites
       total is wrong: count the page, or leave it to the native paging. */
    var paging = page.querySelector('.paging .listPaging');
    var single = !!paging && !paging.querySelector('.btnNextPage');
    var filtered = !!bar.querySelector('.btnFilter .filterButtonBubble:not(.hide)');
    var shown = page.querySelectorAll('.itemsContainer .card[data-id], .itemsContainer .listItem[data-id]').length;
    var total = filtered ? (single ? shown : null) : mlTotal;
    page.classList.toggle('amb-ml-single', single);
    var none = single && !filtered && mlTotal === 0 && !shown;
    page.classList.toggle('amb-ml-none', none);
    emptyList(page, none ? 'nfbListEmpty' : zeroPaging(page) ? 'nfbNone' : '', none ? 'nfbListHint' : '');
    var label = total != null ? titleCount(total) : '';
    if (cnt.textContent !== label) {
      cnt.textContent = label;
    }
    if (label) { cnt.setAttribute('aria-label', label); } else { cnt.removeAttribute('aria-label'); }
    // The list page draws bare posters: add title and year under each one,
    // like the library grids.
    groupMyList(page);
    var cards = page.querySelectorAll('.itemsContainer .card[data-id]:not(.amb-ml-text)');
    if (!cards.length) {
      return;
    }
    var need = [];
    Array.prototype.forEach.call(cards, function (c) {
      var info = mlInfo[c.getAttribute('data-id')];
      if (info) {
        addMlText(c, info);
      } else {
        need.push(c.getAttribute('data-id'));
      }
    });
    if (need.length && !mlPending && A.api()) {
      mlPending = true;
      var c = A.api();
      var gen = mlGen;
      c.getItems(c.getCurrentUserId(), { Ids: need.join(','), Fields: 'ProductionYear' }).then(function (r) {
        if (gen !== mlGen) {
          return;
        }
        (r.Items || []).forEach(function (it) {
          mlInfo[it.Id] = { name: it.Name, year: it.ProductionYear || '', type: it.Type };
        });
        mlPending = false;
        A.schedule();
      }, function () {
        if (gen === mlGen) {
          mlPending = false;
        }
      });
    }
  }

  /* A finished request that found nothing: the native "0-0 of 0" is only
     written with the answer, and the spinner covers a new request. */
  function zeroPaging(scope) {
    var paging = scope.querySelector('.paging .listPaging');
    if (!paging || paging.querySelector('button') || !/^\D*0\D+0\D+0\D*$/.test(paging.textContent)) {
      return false;
    }
    return !scope.querySelector('.itemsContainer .card, .itemsContainer .listItem') &&
      !document.querySelector('.docspinner.mdlSpinnerActive');
  }

  function emptyList(scope, title, hint) {
    var box = scope.querySelector('.amb-nfb-listempty');
    if (box && box.getAttribute('data-key') !== title) {
      box.remove();
      box = null;
    }
    scope.classList.toggle('amb-nfb-none', !!title);
    var host = scope.querySelector('.itemsContainer');
    if (!title || box || !host) {
      return;
    }
    box = A.el('div', 'amb-nfb-listempty');
    box.setAttribute('role', 'status');
    box.setAttribute('data-key', title);
    box.appendChild(A.el('p', 'amb-nfb-listempty-title', A.t(title)));
    if (hint) {
      box.appendChild(A.el('p', 'amb-nfb-listempty-hint', A.t(hint)));
    }
    host.parentNode.insertBefore(box, host);
  }

  /* Legacy library pages (#/list, TV tabs) leave an empty library blank; the
     newer grids have their own message and no .paging. */
  var emptyTimer = null;
  function runEmptyLibrary() {
    var page = document.querySelector('.libraryPage:not(.hide)');
    var scope = page && (page.querySelector('.pageTabContent.is-active') || page);
    if (!scope || !scope.querySelector('.paging .listPaging')) {
      return;
    }
    emptyList(scope, zeroPaging(scope) ? 'nfbNone' : '');
    clearTimeout(emptyTimer);
    if (document.querySelector('.docspinner.mdlSpinnerActive')) {
      emptyTimer = setTimeout(A.schedule, 250);
    }
  }

  var mlInfo = {};
  var mlPending = false;
  var mlGen = 0;
  var mlStaleTimer = null;
  var mlTotalErrorShown = false;

  /* Movies first, then series, each under its own heading (the sort chosen
     in the toolbar is kept inside each group). */
  function groupMyList(page) {
    var box = page.querySelector('.itemsContainer');
    if (!box) {
      return;
    }
    var cards = Array.prototype.slice.call(box.querySelectorAll(':scope > .card[data-id]'));
    if (!cards.length || cards.some(function (c) { return !mlInfo[c.getAttribute('data-id')]; })) {
      return;
    }
    var movies = cards.filter(function (c) { return mlInfo[c.getAttribute('data-id')].type !== 'Series'; });
    var shows = cards.filter(function (c) { return mlInfo[c.getAttribute('data-id')].type === 'Series'; });
    var sig = cards.map(function (c) { return c.getAttribute('data-id'); }).join(',');
    if (box.getAttribute('data-amb-group') === sig) {
      return;
    }
    Array.prototype.forEach.call(box.querySelectorAll(':scope > .amb-ml-group'), function (h) { h.remove(); });
    function head(label) {
      return A.el('h2', 'amb-ml-group', label);
    }
    if (movies.length) {
      box.appendChild(head(tr('movies', 'Movies')));
      movies.forEach(function (c) { box.appendChild(c); });
    }
    if (shows.length) {
      box.appendChild(head(tr('series', 'TV Shows')));
      shows.forEach(function (c) { box.appendChild(c); });
    }
    box.setAttribute('data-amb-group', box.querySelectorAll(':scope > .card[data-id]').length ? Array.prototype.map.call(box.querySelectorAll(':scope > .card[data-id]'), function (c) { return c.getAttribute('data-id'); }).join(',') : '');
  }

  function addMlText(card, info) {
    card.classList.add('amb-ml-text');
    var box = card.querySelector('.cardBox') || card;
    if (box.querySelector('.amb-ml-foot')) {
      return;
    }
    var foot = A.el('div', 'amb-ml-foot');
    foot.appendChild(A.el('div', 'amb-ml-name', info.name));
    if (info.year) {
      foot.appendChild(A.el('div', 'amb-ml-year', String(info.year)));
    }
    // Touch layouts draw the menu button over the poster: put it by the year.
    var menu = card.querySelector('.cardScalable > .cardOverlayButton[data-action="menu"]');
    if (menu && !A.isTv()) {
      menu.classList.add('amb-ml-menu');
      foot.classList.add('has-menu');
      foot.appendChild(menu);
    }
    box.appendChild(foot);
  }

  var lastSearchQ = null;
  var oldLinkTimer = null;
  var searchTimers = [];
  function clearSearchTimers() {
    searchTimers.forEach(function (t) { clearTimeout(t); });
    searchTimers = [];
  }
  /* Native unplayed-count bubbles (library grids): 99+ above 99, like home rows. */
  function capCounts() {
    var scope = document.querySelector('.page:not(.hide)');
    if (!scope) { return; }
    scope.querySelectorAll('.countIndicator:not(.nf-count)').forEach(function (c) {
      var n = parseInt(c.textContent, 10);
      if (n > 99 && c.textContent !== '99+') { c.textContent = '99+'; }
      var card = c.closest('.card');
      if (card) { card.classList.toggle('amb-count-wide', c.textContent === '99+'); }
    });
  }

  document.addEventListener('jellyflix:user', function () {
    resetListCaches();
    exploreCache.clear();
    lastSearchQ = null;
    mlTotalErrorShown = false;
    clearSearchTimers();
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  });
  document.addEventListener('jellyflix:stale', function (e) {
    if (((e.detail || {}).reason || '') === 'list') {
      mlTotal = null;
      mlTotalStatus = 'idle';
      mlTotalGen++;
      document.querySelectorAll('.page.libraryPage').forEach(function (p) {
        p._ambListStale = p.classList.contains('hide') ? 'hidden' : 'shown';
      });
      if (typeof A.schedule === 'function') {
        A.schedule();
      }
    }
  });

  A.module('nf-browse', {
    route: function (route) {
      setRouteClasses(route);
      lastSearchQ = null;
      clearSearchTimers();
      clearTimeout(oldLinkTimer);
      clearTimeout(emptyTimer);
      if (!A.isMyListRoute()) {
        mlTotal = null;
        mlTotalStatus = 'idle';
        mlTotalGen++;
        mlTotalErrorShown = false;
        cleanupMyList();
      }
      if (route === '/search') {
        /* the header search box animates open after navigation */
        searchTimers.push(setTimeout(A.schedule, 450));
        searchTimers.push(setTimeout(A.schedule, 1200));
      }
    },
    run: function (route) {
      if (lastSearchQ === null) {
        setRouteClasses(route);
        lastSearchQ = '';
      }
      runLibrary();
      capCounts();
      if (route === '/details') {
        runDetail();
      } else if (route === '/search') {
        runSearch();
      } else if (route === '/home' && A.hashParams().get('tab') === '1') {
        // Old links to the home favorites tab open the My List page. On a cold
        // start the server id is not known yet and the list needs it.
        var c = A.api();
        if (c && c.serverId && c.serverId()) {
          window.location.replace(A.myListHref());
        } else {
          clearTimeout(oldLinkTimer);
          oldLinkTimer = setTimeout(A.schedule, 150);
        }
      } else if (A.isMyListRoute()) {
        runMyListPage();
      } else if (root.classList.contains('amb-r-library')) {
        runEmptyLibrary();
      }
      if (typeof A.applyNextBadges === 'function') {
        A.applyNextBadges(activePage() || document);
      }
    }
  });
})();
