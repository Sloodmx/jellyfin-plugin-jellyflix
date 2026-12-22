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
      nfbListEmpty: 'You haven\u2019t added any titles to your list yet.', nfbListHint: 'Use the + button on any title to save it here.', nfbBorn: 'Born {0}', nfbTitles: '{0} titles'
    },
    fr: {
      nfbNoMatch: 'Votre recherche de \u00ab\u00a0{0}\u00a0\u00bb n\u2019a donn\u00e9 aucun r\u00e9sultat.', nfbSuggest: 'Suggestions\u00a0:',
      nfbTip1: 'Essayez des mots-cl\u00e9s diff\u00e9rents', nfbTip2: 'Vous cherchez un film ou une s\u00e9rie\u00a0?', nfbTip3: 'Essayez avec le titre d\u2019un film ou d\u2019une s\u00e9rie, le nom d\u2019un acteur ou d\u2019un r\u00e9alisateur',
      nfbTip4: 'Essayez un genre, comme com\u00e9die, romance, sport ou drame', nfbExplore: 'Explorez les titres li\u00e9s \u00e0\u00a0:', nfbPopular: 'Recherches populaires', nfbRecent: 'Recherches r\u00e9centes', nfbClear: 'Effacer', nfbGenres: 'Genres',
      nfbListEmpty: 'Vous n\u2019avez encore ajout\u00e9 aucun titre \u00e0 votre liste.', nfbListHint: 'Utilisez le bouton + d\u2019un titre pour le retrouver ici.', nfbBorn: 'N\u00e9(e) le {0}', nfbTitles: '{0} titres'
    },
    de: {
      nfbNoMatch: 'Ihre Suche nach \u201e{0}\u201c ergab keine Treffer.', nfbSuggest: 'Vorschl\u00e4ge:',
      nfbTip1: 'Andere Suchbegriffe verwenden', nfbTip2: 'Suchen Sie einen Film oder eine Serie?', nfbTip3: 'Titel, Schauspieler oder Regisseur eingeben',
      nfbTip4: 'Ein Genre wie Kom\u00f6die, Romantik, Sport oder Drama ausprobieren', nfbExplore: 'Titel entdecken zu:', nfbPopular: 'Beliebte Suchanfragen', nfbRecent: 'Letzte Suchen', nfbClear: 'L\u00f6schen', nfbGenres: 'Genres',
      nfbListEmpty: 'Sie haben Ihrer Liste noch keine Titel hinzugef\u00fcgt.', nfbListHint: 'Mit der Schaltfl\u00e4che + speichern Sie Titel hier.', nfbBorn: 'Geboren am {0}', nfbTitles: '{0} Titel'
    },
    es: {
      nfbNoMatch: 'Tu b\u00fasqueda de "{0}" no ha dado ning\u00fan resultado.', nfbSuggest: 'Sugerencias:',
      nfbTip1: 'Prueba con otras palabras clave', nfbTip2: '\u00bfBuscas una pel\u00edcula o una serie?', nfbTip3: 'Prueba con el t\u00edtulo, un actor o un director',
      nfbTip4: 'Prueba con un g\u00e9nero, como comedia, romance, deportes o drama', nfbExplore: 'Explora t\u00edtulos relacionados con:', nfbPopular: 'B\u00fasquedas populares', nfbRecent: 'B\u00fasquedas recientes', nfbClear: 'Borrar', nfbGenres: 'G\u00e9neros',
      nfbListEmpty: 'Todav\u00eda no has a\u00f1adido ning\u00fan t\u00edtulo a tu lista.', nfbListHint: 'Usa el bot\u00f3n + de cualquier t\u00edtulo para guardarlo aqu\u00ed.', nfbBorn: 'Naci\u00f3 el {0}', nfbTitles: '{0} t\u00edtulos'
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
      sub.push(A.t('nfbTitles', n));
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

  /* "Explore titles related to:" built from the genres of the top results. */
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
      return;
    }
    if (line) {
      line.remove();
    }
    line = A.el('div', 'amb-nfb-explore padded-left padded-right');
    line.setAttribute('data-q', query);
    results.insertBefore(line, results.firstChild);
    var c = A.api();
    if (!c) {
      return;
    }
    c.getItems(c.getCurrentUserId(), {
      SearchTerm: query, IncludeItemTypes: 'Movie,Series', Recursive: true, Limit: 12, Fields: 'Genres', EnableImages: false
    }).then(function (r) {
      if (line.getAttribute('data-q') !== query || !line.isConnected) {
        return;
      }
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
      if (!genres.length) {
        return;
      }
      line.appendChild(A.el('span', 'amb-nfb-explore-label', A.t('nfbExplore')));
      genres.forEach(function (g) {
        var a = A.el('a', 'amb-nfb-explore-link', g.Name);
        a.href = '#/details?id=' + g.Id + '&serverId=' + c.serverId();
        line.appendChild(a);
      });
      line.classList.add('is-ready');
    }).catch(function () {
      /* line stays empty and hidden */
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
    return 'jellyflix-recent-' + A.api().getCurrentUserId();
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
    if (!host || host.querySelector('.nf-recent') || !A.genreList) {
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
    A.genreList().then(function (g) {
      if (!g.length) {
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

  function runSearch() {
    var page = searchPage();
    if (!page) {
      return;
    }
    page.classList.add('amb-nfb-search');
    /* The header search box already holds the query on desktop: hide the
       duplicate field, like Netflix. */
    var hdr = document.querySelector('.amb-search input');
    page.classList.toggle('amb-nfb-hdrsearch', !!(hdr && hdr.offsetParent !== null && hdr.getBoundingClientRect().width > 80 && !A.isTv() && !A.isPhone()));
    var input = page.querySelector('.searchfields-txtSearch');
    var query = ((input && input.value) || A.hashParams().get('query') || '').trim();
    var msg = page.querySelector('.noItemsMessage');
    var results0 = page.querySelector('.searchResults');
    var empty = msg && !msg.classList.contains('hide') && msg.textContent.trim() && query &&
      !(results0 && results0.querySelector('.card'));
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
  // Ask the server whether the list is empty instead of guessing from the
  // native sections, which stay hidden while they load.
  var listCount = null;
  var listFetching = false;
  function fetchListCount() {
    var api = A.api();
    if (listFetching || !api) {
      return;
    }
    listFetching = true;
    api.getItems(api.getCurrentUserId(), { IsFavorite: true, Recursive: true, Limit: 1, EnableTotalRecordCount: true })
      .then(function (r) {
        listCount = (r && r.TotalRecordCount) || 0;
      }, function () {
        listCount = 1;
      })
      .then(function () {
        listFetching = false;
        A.schedule();
      });
  }

  function listSkeleton() {
    var sk = A.el('div', 'amb-nfb-listskel padded-left padded-right');
    sk.setAttribute('aria-hidden', 'true');
    for (var r = 0; r < 2; r++) {
      sk.appendChild(A.el('div', 'amb-nfb-listskel-title amb-skeleton'));
      var row = A.el('div', 'amb-nfb-listskel-row');
      for (var i = 0; i < 7; i++) {
        row.appendChild(A.el('div', 'amb-nfb-listskel-card amb-skeleton'));
      }
      sk.appendChild(row);
    }
    return sk;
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
    var head = bar.querySelector(':scope > .amb-mylist-head');
    if (!head) {
      head = A.el('div', 'amb-mylist-head');
      head.appendChild(A.el('h1', 'amb-mylist-h1', A.t('myList')));
      head.appendChild(A.el('span', 'amb-mylist-count', ''));
      bar.insertBefore(head, bar.firstChild);
    }
    var paging = bar.querySelector('.listPaging span');
    var m = paging && /of\s+(\d+)|\/\s*(\d+)|(\d+)\s*$/.exec(paging.textContent || '');
    var n = m ? (m[1] || m[2] || m[3]) : '';
    var cnt = head.querySelector('.amb-mylist-count');
    if (cnt.textContent !== n) {
      cnt.textContent = n;
    }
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
      c.getItems(c.getCurrentUserId(), { Ids: need.join(','), Fields: 'ProductionYear' }).then(function (r) {
        (r.Items || []).forEach(function (it) {
          mlInfo[it.Id] = { name: it.Name, year: it.ProductionYear || '', type: it.Type };
        });
        mlPending = false;
        A.schedule();
      }, function () { mlPending = false; });
    }
  }

  var mlInfo = {};
  var mlPending = false;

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
      box.appendChild(head(A.t('movies')));
      movies.forEach(function (c) { box.appendChild(c); });
    }
    if (shows.length) {
      box.appendChild(head(A.t('series')));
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
    box.appendChild(foot);
  }

  function runMyList() {
    var tab = document.querySelector('.homePage:not(.hide) .tabContent.is-active');
    if (!tab) {
      return;
    }
    if (!tab.classList.contains('amb-mylist')) {
      tab.classList.add('amb-mylist');
    }
    // Page title, as on Netflix ("My List" above the grid).
    if (!tab.querySelector(':scope > .amb-mylist-title')) {
      tab.insertBefore(A.el('h1', 'amb-mylist-title padded-left padded-right', A.t('myList')), tab.firstChild);
    }
    if (listCount === null) {
      fetchListCount();
    }
    var sections = tab.querySelectorAll('.sections > .verticalSection');
    var anyShown = Array.prototype.some.call(sections, function (s) {
      return !s.classList.contains('hide');
    });
    var msg = tab.querySelector('.amb-nfb-listempty');
    var skel = tab.querySelector('.amb-nfb-listskel');
    if (anyShown || listCount === 0) {
      if (skel) {
        skel.remove();
      }
    } else if (!skel) {
      tab.appendChild(listSkeleton());
    }
    if (listCount !== 0 || anyShown) {
      if (msg) {
        msg.remove();
      }
      return;
    }
    if (msg) {
      return;
    }
    msg = A.el('div', 'amb-nfb-listempty padded-left padded-right');
    msg.setAttribute('role', 'status');
    msg.appendChild(A.el('p', 'amb-nfb-listempty-title', A.t('nfbListEmpty')));
    msg.appendChild(A.el('p', 'amb-nfb-listempty-hint', A.t('nfbListHint')));
    tab.appendChild(msg);
  }

  var lastSearchQ = null;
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

  A.module('nf-browse', {
    route: function (route) {
      setRouteClasses(route);
      lastSearchQ = null;
      listCount = null;
      if (route === '/search') {
        /* the header search box animates open after navigation */
        setTimeout(A.schedule, 450);
        setTimeout(A.schedule, 1200);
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
        // Old links to the home favorites tab open the My List page.
        window.location.replace(A.myListHref());
      } else if (A.isMyListRoute()) {
        runMyListPage();
      }
    }
  });
})();
