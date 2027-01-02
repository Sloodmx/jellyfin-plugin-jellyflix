/* Jellyflix: a Netflix-style skin for jellyfin-web.
   Loaded by the Jellyflix server plugin through a <script> tag injected into
   index.html. It only adds classes and a few DOM nodes and never patches the
   web client's own code, so a jellyfin-web update degrades to the stock UI
   instead of breaking it. Every injected node is idempotent (marker classes),
   because the web client is a single-page app that re-renders often. */
(function () {
  'use strict';

  if (window.__jellyflixLoaded) {
    return;
  }
  window.__jellyflixLoaded = true;

  var script = document.currentScript;
  var base = script && script.src ? script.src.replace(/Jellyflix\/jellyflix\.js.*$/, '') : '/';
  var assetV = ((script && script.src && /[?&]v=([^&]+)/.exec(script.src)) || [])[1] || '';
  function defaultJellyfinLogoUrl() {
    return base + 'Jellyflix/jellyfin-logo.png' + (assetV ? '?v=' + encodeURIComponent(assetV) : '');
  }
  var root = document.documentElement;
  var defaults = {
    Enabled: true,
    AccentColor: '#e50914',
    BrandName: '',
    BrandLogoUrl: '',
    BrandLogoSize: 44,
    TvLogoUrl: '',
    StreamingHome: true,
    ShowSearchBox: true,
    ShowHero: true,
    HeroItemCount: 8,
    HeroIntervalSeconds: 9,
    HeroSource: 'Latest',
    HeroTrailers: false,
    ShowTop10: true,
    HasTmdb: false,
    Top10Source: 'Trending',
    HoverPreview: true,
    UnwatchedDots: false,
    HideMyMediaRow: true,
    HeroOnPhone: false,
    NewBadgeDays: 7,
    LoginBackdrops: false,
    LoginBackground: 'Jellyfin',
    ForgotPasswordUrl: '',
    ShowProfilePicker: false,
    HideAvatarChange: false,
    PlayerSkin: true,
    PauseScreen: true,
    PauseScreenDelay: 10,
    DefaultAudio: '',
    EpisodeList: true,
    SpoilerBlur: false,
    SpoilerBlurText: false,
    RowBecauseYouWatched: true,
    RowBecauseYouLiked: true,
    RowNewEpisodes: true,
    RowSeasonal: true,
    RowComing: true,
    RowContinue: true,
    RowRequests: true,
    RowLatest: true,
    RowFeatured: true,
    RowOrder: 'continue,requests,latest,top10,seasonal,mylist,because,liked,neweps,featured,coming,genres',
    RowGenres: true,
    GenreRowCount: 3,
    RowMyList: true,
    RowRecipes: '',
    FeaturedTag: 'jellyflix-featured',
    FeaturedTitle: '',
    MyListButton: true,
    CardSize: 'Medium',
    WelcomeEnabled: false
  };
  var cfg = Object.assign({}, defaults);
  var cfgRev = 0;
  var cfgLoaded = false;
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reducedMotion = !!(mqReduce && mqReduce.matches);
  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  root.classList.add('jellyflix');
  root.classList.toggle('amb-reduced-motion', reducedMotion);

  /* Hover effects follow the device actually in use: a real mouse move
     (not the synthetic one browsers fire after a tap) turns them on. */
  var lastTouch = 0;
  document.addEventListener('touchstart', function () {
    lastTouch = Date.now();
    if (finePointer) {
      return;
    }
    root.classList.remove('amb-mouse');
  }, { passive: true, capture: true });
  document.addEventListener('mousemove', function (e) {
    if (Date.now() - lastTouch > 1000 && (e.movementX || e.movementY || !('ontouchstart' in window))) {
      finePointer = true;
      root.classList.add('amb-mouse');
    }
  }, { passive: true, capture: true });
  if (finePointer) {
    root.classList.add('amb-mouse');
  }

  /* =======================================================================
     Helpers
     ======================================================================= */

  function hexToRgbChannels(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) {
      return null;
    }
    var n = parseInt(m[1], 16);
    return ((n >> 16) & 255) + ' ' + ((n >> 8) & 255) + ' ' + (n & 255);
  }

  function hexLuminance(hex) {
    var ch = hexToRgbChannels(hex);
    if (!ch) {
      return null;
    }
    var parts = ch.split(' ').map(function (v) {
      var c = +v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
  }

  /* Relative addresses from the settings (for example "Jellyflix/BrandLogo")
     are served by this plugin, so resolve them against the script base. */
  function resolveBrandLogoUrl(raw) {
    raw = String(raw || '').trim();
    if (!raw) {
      return '';
    }
    if (/^(data:|blob:|#)/i.test(raw)) {
      return raw;
    }
    if (/^\/\//.test(raw)) {
      raw = location.protocol + raw;
    }
    try {
      var u = new URL(raw, base || location.href);
      return /^(https?|data|blob):$/i.test(u.protocol) ? u.href : '';
    } catch (e) {
      return '';
    }
  }

  var adminCache = { key: null, admin: null, pending: false };

  function applyAvatarEditClass() {
    var c = api();
    var hide = false;
    if (c && cfg.HideAvatarChange) {
      var k = userKey();
      var known = null;
      if (viewsCache && viewsCache.user && viewsCache.user.Policy
        && typeof viewsCache.user.Policy.IsAdministrator === 'boolean') {
        known = !!viewsCache.user.Policy.IsAdministrator;
        adminCache.key = k;
        adminCache.admin = known;
      } else if (adminCache.key !== k) {
        adminCache.key = k;
        adminCache.admin = null;
        adminCache.pending = false;
        try {
          var r = c.getCurrentUser && c.getCurrentUser();
          if (r && typeof r.then === 'function') {
            adminCache.pending = true;
            var keyAt = k;
            r.then(function (u) {
              if (adminCache.key === keyAt) {
                adminCache.pending = false;
                if (u && u.Policy && typeof u.Policy.IsAdministrator === 'boolean') {
                  adminCache.admin = u.Policy.IsAdministrator;
                }
                applyAvatarEditClass();
              }
            }).catch(function () {
              if (adminCache.key === keyAt) {
                adminCache.pending = false;
              }
            });
          } else if (r && r.Policy && typeof r.Policy.IsAdministrator === 'boolean') {
            known = r.Policy.IsAdministrator;
          }
        } catch (e) {
          /* unknown: do not hide */
        }
        if (known !== null) {
          adminCache.admin = known;
        }
      }
      // Only hide when we know the user is not an administrator.
      hide = adminCache.admin === false;
    } else {
      adminCache.key = null;
      adminCache.admin = null;
      adminCache.pending = false;
    }
    root.classList.toggle('amb-hide-avatar-edit', !!hide);
  }

  function applyConfig() {
    var rgb = hexToRgbChannels(cfg.AccentColor);
    if (rgb) {
      // Netflix look: the brand colour (red by default) is only used for the
      // logo, progress bars and badges; buttons and focus stay white.
      root.style.setProperty('--amb-brand', cfg.AccentColor);
      root.style.setProperty('--amb-brand-rgb', rgb);
      var lum = hexLuminance(cfg.AccentColor);
      root.style.setProperty('--amb-on-brand', lum != null && lum > 0.179 ? '#000000' : '#ffffff');
    }
    if (cfg.BrandLogoUrl) {
      var resolved = resolveBrandLogoUrl(cfg.BrandLogoUrl);
      if (resolved !== cfg.BrandLogoUrl) {
        cfg.BrandLogoUrl = resolved;
      }
    }
    root.classList.toggle('jellyflix', cfg.Enabled !== false);
    root.style.setProperty('--nf-logo-h', Math.max(20, Math.min(100, cfg.BrandLogoSize | 0 || 44)) + 'px');
    root.style.setProperty('--amb-hero-interval', Math.max(4, cfg.HeroIntervalSeconds | 0 || 9) + 's');
    root.classList.toggle('amb-hero-phone', !!cfg.HeroOnPhone);
    root.classList.toggle('amb-hide-mymedia', !!cfg.HideMyMediaRow);
    applyAvatarEditClass();
    root.classList.remove('amb-size-small', 'amb-size-large');
    root.classList.toggle('amb-no-preview', cfg.HoverPreview === false);
    if (cfg.CardSize === 'Small' || cfg.CardSize === 'Large') {
      root.classList.add('amb-size-' + cfg.CardSize.toLowerCase());
    }
    var meta = document.getElementById('themeColor');
    if (meta) {
      meta.setAttribute('content', '#141414');
    }
    cardsDirty = true;
  }

  applyConfig();

  fetch(base + 'Jellyflix/Config', { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) {
        throw new Error('config ' + r.status);
      }
      return r.json();
    })
    .then(function (data) {
      // Mutate the existing object: modules and closures keep the same reference.
      Object.assign(cfg, defaults, data || {});
      cfgRev++;
      applyConfig();
      cfgLoaded = true;
      emit('jellyflix:config', { rev: cfgRev });
      schedule();
    })
    .catch(function () {
      Object.assign(cfg, defaults);
      cfgRev++;
      applyConfig();
      cfgLoaded = true;
      emit('jellyflix:config', { rev: cfgRev });
      schedule();
    });

  function api() {
    return window.ApiClient && window.ApiClient.getCurrentUserId && window.ApiClient.getCurrentUserId()
      ? window.ApiClient
      : null;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) {
      e.className = cls;
    }
    if (text != null) {
      e.textContent = text;
    }
    e.setAttribute('data-jf', '');
    return e;
  }

  function icon(name) {
    var i = el('span', 'material-icons ' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function route() {
    var h = location.hash || '';
    return h.replace(/^#!?/, '').split('?')[0] || '/';
  }

  function hashParams() {
    return new URLSearchParams(location.hash.split('?')[1] || '');
  }

  /* Route identity for modules: ignore the search query so typing in the
     search box does not look like a new page, but keep ids/tabs/library. */
  function routeKey() {
    var r = route();
    var p = hashParams();
    var parts = [];
    var keys = [];
    p.forEach(function (v, k) {
      if (k !== 'query' && k !== 'serverId') {
        keys.push(k);
      }
    });
    keys.sort();
    keys.forEach(function (k) {
      var all = p.getAll(k);
      all.sort();
      parts.push(encodeURIComponent(k) + '=' + all.map(encodeURIComponent).join(','));
    });
    return location.pathname + '#' + r + (parts.length ? '?' + parts.join('&') : '');
  }

  function isTv() {
    return root.classList.contains('layout-tv');
  }

  function isPhone() {
    if (window.innerWidth <= 800) {
      return true;
    }
    if (window.matchMedia) {
      try {
        return window.matchMedia('(max-height: 500px) and (orientation: landscape) and (pointer: coarse)').matches;
      } catch (e) { /* fall through */ }
    }
    return window.innerHeight <= 500 && window.innerWidth > window.innerHeight
      && (('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0);
  }

  /* A phone or tablet, not a narrow desktop window. */
  function isTouch() {
    return !isTv() && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  }

  function isTouchPhone() {
    return isTouch() && isPhone();
  }

  /* The web client sets <html lang> from the user's display language once
     it has loaded; before that, read the same per-user setting it uses. */
  function lang() {
    var l = document.documentElement.lang;
    if (!l) {
      var c = window.ApiClient;
      var uid = c && c.getCurrentUserId && c.getCurrentUserId();
      try {
        l = uid && localStorage.getItem(uid + '-language');
      } catch (e) {
        l = null;
      }
    }
    return (l || navigator.language || 'en').slice(0, 2).toLowerCase();
  }

  var strings = {
    en: {
      search: 'Search', play: 'Play', resume: 'Resume', more: 'More info', season: 'Season', seasons: 'Seasons',
      home: 'Home', myList: 'My List', favorites: 'Favorites', libraries: 'Libraries', admin: 'Administration', dashboard: 'Dashboard',
      metadata: 'Metadata', newly: 'Recently added', featured: 'Featured', top10: 'Top 10 on {0}',
      left: '{0} left', min: 'min', h: 'h', mute: 'Unmute', unmute: 'Mute', played: 'Mark as watched',
      unplayed: 'Mark as unwatched', fav: 'Add to favorites', unfav: 'Remove from favorites', episode: 'E{0}', list: 'Add to My List', unlist: 'Remove from My List', showpw: 'Show password', hidepw: 'Hide password', caps: 'Caps Lock is on', who: 'Who\u2019s watching?', manual: 'Sign in with a password', back: 'Back',
      pause: 'Pause', nfdRank: 'No. {0}'
    },
    fr: {
      search: 'Rechercher', play: 'Lecture', resume: 'Reprendre', more: 'Plus d\u2019infos', season: 'Saison', seasons: 'Saisons',
      home: 'Accueil', myList: 'Ma liste', favorites: 'Favoris', libraries: 'Biblioth\u00e8ques', admin: 'Administration', dashboard: 'Tableau de bord',
      metadata: 'M\u00e9tadonn\u00e9es', newly: 'Ajout r\u00e9cent', featured: '\u00c0 la une', top10: 'Top 10 sur {0}',
      left: '{0} restantes', min: 'min', h: 'h', mute: 'Activer le son', unmute: 'Couper le son', played: 'Marquer comme vu',
      unplayed: 'Marquer comme non vu', fav: 'Ajouter aux favoris', unfav: 'Retirer des favoris', episode: '\u00c9{0}', list: 'Ajouter \u00e0 ma liste', unlist: 'Retirer de ma liste', showpw: 'Afficher le mot de passe', hidepw: 'Masquer le mot de passe', caps: 'Verr. Maj activ\u00e9', who: 'Qui regarde ?', manual: 'Se connecter avec un mot de passe', back: 'Retour',
      pause: 'Pause', nfdRank: 'N\u00b0{0}'
    },
    de: {
      search: 'Suchen', play: 'Abspielen', resume: 'Fortsetzen', more: 'Mehr Infos', season: 'Staffel', seasons: 'Staffeln',
      home: 'Startseite', myList: 'Meine Liste', favorites: 'Favoriten', libraries: 'Bibliotheken', admin: 'Verwaltung', dashboard: 'Dashboard',
      metadata: 'Metadaten', newly: 'Neu hinzugef\u00fcgt', featured: 'Empfohlen', top10: 'Top 10 auf {0}',
      left: 'noch {0}', min: 'Min.', h: 'Std.', mute: 'Ton an', unmute: 'Ton aus', played: 'Als gesehen markieren',
      unplayed: 'Als ungesehen markieren', fav: 'Zu Favoriten', unfav: 'Aus Favoriten entfernen', episode: 'F{0}', list: 'Zu Meiner Liste', unlist: 'Aus Meiner Liste entfernen', showpw: 'Passwort anzeigen', hidepw: 'Passwort verbergen', caps: 'Feststelltaste ist aktiv', who: 'Wer schaut gerade?', manual: 'Mit Passwort anmelden', back: 'Zur\u00fcck',
      pause: 'Pause', nfdRank: 'Nr. {0}'
    },
    es: {
      search: 'Buscar', play: 'Reproducir', resume: 'Reanudar', more: 'M\u00e1s info', season: 'Temporada', seasons: 'Temporadas',
      home: 'Inicio', myList: 'Mi lista', favorites: 'Favoritos', libraries: 'Bibliotecas', admin: 'Administraci\u00f3n', dashboard: 'Panel',
      metadata: 'Metadatos', newly: 'A\u00f1adido recientemente', featured: 'Destacado', top10: 'Top 10 en {0}',
      left: 'quedan {0}', min: 'min', h: 'h', mute: 'Activar sonido', unmute: 'Silenciar', played: 'Marcar como visto',
      unplayed: 'Marcar como no visto', fav: 'A\u00f1adir a favoritos', unfav: 'Quitar de favoritos', episode: 'E{0}', list: 'A\u00f1adir a Mi lista', unlist: 'Quitar de Mi lista', showpw: 'Mostrar contrase\u00f1a', hidepw: 'Ocultar contrase\u00f1a', caps: 'Bloq May\u00fas activado', who: '\u00bfQui\u00e9n est\u00e1 viendo?', manual: 'Iniciar sesi\u00f3n con contrase\u00f1a', back: 'Atr\u00e1s',
      pause: 'Pausa', nfdRank: 'N.\u00b0{0}'
    }
  };

  [
    ['en', { endsAt: 'Ends at {0}', top10Plain: 'Top 10 Most Watched', series: 'TV Shows', movies: 'Movies', profile: 'Profile', settings: 'Settings', switchProfile: 'Switch Profile', signOut: 'Sign out', accountMenu: 'Account menu', prev: 'Previous', next: 'Next', newPopular: 'New & Popular' }],
    ['fr', { endsAt: 'Se termine \u00e0 {0}', top10Plain: 'Top 10 des plus regard\u00e9s', series: 'S\u00e9ries', movies: 'Films', profile: 'Profil', settings: 'Param\u00e8tres', switchProfile: 'Changer de profil', signOut: 'Se d\u00e9connecter', accountMenu: 'Menu du compte', prev: 'Pr\u00e9c\u00e9dent', next: 'Suivant', newPopular: 'Nouveaut\u00e9s' }],
    ['de', { endsAt: 'Endet um {0}', top10Plain: 'Top 10 der meistgesehenen Titel', series: 'Serien', movies: 'Filme', profile: 'Profil', settings: 'Einstellungen', switchProfile: 'Profil wechseln', signOut: 'Abmelden', accountMenu: 'Kontomen\u00fc', prev: 'Zur\u00fcck', next: 'Weiter', newPopular: 'Neu und beliebt' }],
    ['es', { endsAt: 'Termina a las {0}', top10Plain: 'Top 10 m\u00e1s vistos', series: 'Series', movies: 'Pel\u00edculas', profile: 'Perfil', settings: 'Ajustes', switchProfile: 'Cambiar de perfil', signOut: 'Cerrar sesi\u00f3n', accountMenu: 'Men\u00fa de la cuenta', prev: 'Anterior', next: 'Siguiente', newPopular: 'Novedades', typeFilm: 'Pel\u00edcula', typeSeries: 'Serie', typeEpisode: 'Episodio', typeCollection: 'Colecci\u00f3n', today: 'hoy' }],
    ['fr', { typeFilm: 'Film', typeSeries: 'S\u00e9rie', typeEpisode: '\u00c9pisode', typeCollection: 'Collection', today: 'aujourd\u2019hui' }],
    ['en', { typeFilm: 'Film', typeSeries: 'Series', typeEpisode: 'Episode', typeCollection: 'Collection', today: 'today' }],
    ['de', { typeFilm: 'Film', typeSeries: 'Serie', typeEpisode: 'Folge', typeCollection: 'Sammlung', today: 'heute' }]
  ].forEach(function (pair) {
    Object.assign(strings[pair[0]], pair[1]);
  });

  var SUPPORTED_LANGS = { en: 1, fr: 1, de: 1, es: 1 };
  function hasOwnStrings(l) {
    return !!(strings[l] && SUPPORTED_LANGS[l]);
  }

  function t(key, arg) {
    var s = (strings[lang()] || strings.en)[key] || strings.en[key] || key;
    return arg != null ? s.replace('{0}', arg) : s;
  }

  /* Jellyfin's own translations (globalize) cover every language the web
     client supports. Loaded lazily through require and cached; until it is
     ready, callers get their existing fallback string. */
  var globalizeState = { loaded: false, loading: false, g: null };
  function loadGlobalize() {
    if (globalizeState.loaded || globalizeState.loading) {
      return globalizeState.g;
    }
    if (!window.require) {
      return null;
    }
    globalizeState.loading = true;
    try {
      window.require(['globalize'], function (g) {
        globalizeState.loading = false;
        globalizeState.loaded = true;
        globalizeState.g = g || null;
        schedule();
      }, function () {
        globalizeState.loading = false;
        globalizeState.loaded = true;
        globalizeState.g = null;
      });
    } catch (e) {
      globalizeState.loading = false;
      globalizeState.loaded = true;
    }
    return globalizeState.g;
  }

  function translate(textOrKey, fallback) {
    var g = loadGlobalize();
    if (g && g.translate) {
      try {
        var out = g.translate(textOrKey);
        if (out && out !== textOrKey) {
          return out;
        }
      } catch (e) {
        /* fall back to our tables */
      }
    }
    var cur = strings[lang()];
    if (cur && Object.prototype.hasOwnProperty.call(cur, textOrKey)) {
      return cur[textOrKey];
    }
    if (strings.en && Object.prototype.hasOwnProperty.call(strings.en, textOrKey)) {
      return strings.en[textOrKey];
    }
    if (fallback != null) {
      return fallback;
    }
    return textOrKey;
  }

  /* Generic labels: Jellyfin's translation when available, else our table. */
  function jt(jfKey, ourKey, arg) {
    return translate(jfKey, t(ourKey, arg));
  }

  function duration(ticks) {
    if (!ticks) {
      return null;
    }
    var min = Math.round(ticks / 600000000);
    if (min < 1) {
      return null;
    }
    var h = Math.floor(min / 60);
    var rem = min % 60;
    if (!h) {
      return min + ' ' + t('min');
    }
    return h + ' ' + t('h') + (rem ? ' ' + rem + ' ' + t('min') : '');
  }

  /* "Ends at 22:45" like stock Jellyfin: now + what is left to watch.
     Movies and episodes only; remaining ticks may be passed explicitly. */
  function endsAt(item, remainingTicks) {
    if (!item || item.Type === 'Series' || item.Type === 'Season' || item.Type === 'BoxSet') {
      return null;
    }
    var left = remainingTicks;
    if (left == null) {
      var ud = item.UserData || {};
      left = (item.RunTimeTicks || 0) - (ud.PlaybackPositionTicks || 0);
    }
    if (!left || left < 600000000) {
      return null;
    }
    var end = new Date(Date.now() + left / 10000);
    var time;
    try {
      time = end.toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      time = String(end.getHours()).padStart(2, '0') + ':' + String(end.getMinutes()).padStart(2, '0');
    }
    return t('endsAt', time);
  }

  function imageUrl(itemId, type, tag, width) {
    if (!tag) {
      return null;
    }
    return api().getScaledImageUrl(itemId, { type: type, maxWidth: width, tag: tag, quality: 90 });
  }

  function backdropOf(item, width) {
    if (item.BackdropImageTags && item.BackdropImageTags[0]) {
      return imageUrl(item.Id, 'Backdrop', item.BackdropImageTags[0], width);
    }
    if (item.ParentBackdropImageTags && item.ParentBackdropImageTags[0]) {
      return imageUrl(item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0], width);
    }
    if (item.ImageTags && item.ImageTags.Thumb) {
      return imageUrl(item.Id, 'Thumb', item.ImageTags.Thumb, width);
    }
    return null;
  }

  function logoOf(item, width) {
    if (item.ImageTags && item.ImageTags.Logo) {
      return imageUrl(item.Id, 'Logo', item.ImageTags.Logo, width);
    }
    if (item.ParentLogoImageTag && item.ParentLogoItemId) {
      return imageUrl(item.ParentLogoItemId, 'Logo', item.ParentLogoImageTag, width);
    }
    return null;
  }

  function detailsHref(item) {
    return '#/details?id=' + item.Id + '&serverId=' + (item.ServerId || api().serverId());
  }

  /* Builds "2021 · PG-13 · 2 h 35 · ★ 7.8" as separate spans. */
  function metaLine(item, opts) {
    opts = opts || {};
    var meta = el('div', 'amb-meta');
    var hasPart = false;
    function add(node, chip) {
      if (!chip && hasPart) {
        node.classList.add('amb-dot');
      }
      meta.appendChild(node);
      hasPart = true;
    }
    if (item.ProductionYear) {
      add(el('span', null, String(item.ProductionYear)));
    }
    if (item.OfficialRating) {
      add(el('span', 'amb-chip', item.OfficialRating), true);
    }
    var rt = item.Type === 'Series'
      ? (item.ChildCount ? item.ChildCount + ' ' + (item.ChildCount > 1 ? jt('Seasons', 'seasons') : jt('Season', 'season')).toLowerCase() : null)
      : duration(item.RunTimeTicks);
    if (rt) {
      add(el('span', null, rt));
    }
    var ends = endsAt(item);
    if (ends) {
      add(el('span', 'amb-ends', ends));
    }
    if (item.CommunityRating) {
      var r = el('span');
      r.appendChild(el('span', 'amb-star', '\u2605 '));
      r.appendChild(document.createTextNode(item.CommunityRating.toFixed(1)));
      add(r);
    }
    if (opts.genres && item.Genres && item.Genres.length) {
      add(el('span', null, item.Genres.slice(0, 3).join(', ')));
    }
    return meta;
  }

  /* Items carry the user's progress, so they are only kept for a minute and
     dropped after playback: a cached copy hid "Resume" on the details page
     and showed an old progress bar in the previews. */
  var ITEM_TTL = 60000;
  var itemCache = new Map();

  /* Server + user identity: every per-user cache is scoped by it. */
  function userKey() {
    var c = window.ApiClient;
    var sid = (c && c.serverId && c.serverId()) || '';
    var uid = (c && c.getCurrentUserId && c.getCurrentUserId()) || '';
    return sid + ':' + uid;
  }

  function cacheKey(id) {
    return userKey() + '|' + id;
  }

  function getItem(id) {
    var k = cacheKey(id);
    var hit = itemCache.get(k);
    if (hit && Date.now() - hit.at < ITEM_TTL) {
      return hit.p;
    }
    if (itemCache.size > 200) {
      itemCache.clear();
    }
    var p = api().getItem(api().getCurrentUserId(), id).catch(function (e) {
      itemCache.delete(k);
      throw e;
    });
    itemCache.set(k, { p: p, at: Date.now() });
    return p;
  }

  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
  }

  /* Watch state changed outside our own buttons (player, native details
     buttons): forget cached items and let the pages redraw. */
  function watchStateChanged(reason) {
    itemCache.clear();
    cardsDirty = true;
    document.querySelectorAll('.itemDetailPage').forEach(function (p) {
      p.removeAttribute('data-amb-id');
      if (reason === 'playback') {
        p.removeAttribute('data-nf-id');
      }
    });
    emit('jellyflix:stale', { reason: reason });
    schedule();
  }

  /* Leaving the player: the server gets the final position a moment after
     the page changes, so wait for it before reading anything again. */
  var wasInPlayer = false;
  function trackPlayer() {
    var now = route() === '/video';
    if (wasInPlayer && !now) {
      setTimeout(function () {
        watchStateChanged('playback');
      }, 900);
    }
    wasInPlayer = now;
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.mainDetailButtons .btnUserRating, .mainDetailButtons .btnPlaystate');
    if (b) {
      setTimeout(function () {
        watchStateChanged(b.classList.contains('btnUserRating') ? 'list' : 'watched');
      }, 700);
    }
  }, true);

  /* My List: one entry point for every + button. The change shows at once on
     every button of that title and is rolled back if the server refuses. */
  var favOps = Object.create(null);

  function setFavorite(item, on) {
    var c = api();
    var id = item && item.Id;
    if (!c || !id) {
      return Promise.reject(new Error('signed out'));
    }
    var uk = userKey();
    var uid = typeof c.getCurrentUserId === 'function' ? (c.getCurrentUserId() || '') : '';
    if (!uk || !uid) {
      return Promise.reject(new Error('signed out'));
    }
    var onVal = !!on;
    var key = uk + '|' + id;
    var state = favOps[key];
    if (!state) {
      state = {
        tail: Promise.resolve(),
        seq: 0,
        active: 0,
        confirmed: !!(item.UserData && item.UserData.IsFavorite)
      };
      favOps[key] = state;
    }
    state.seq++;
    state.active++;
    var seq = state.seq;
    function apply(v) {
      if (!item.UserData) { item.UserData = {}; }
      item.UserData.IsFavorite = v;
      document.querySelectorAll('[data-fav-id="' + id + '"]').forEach(function (n) {
        if (n._paintFav) {
          n._paintFav(v);
        }
      });
    }
    function cleanup() {
      state.active--;
      if (state.active <= 0 && favOps[key] === state) {
        delete favOps[key];
      }
    }
    function userChangedError() {
      var err = new Error('user changed');
      err.userChanged = true;
      return err;
    }
    apply(onVal);
    var prev = state.tail;
    var run = prev.then(function () {
      if (userKey() !== uk || !api()) {
        throw userChangedError();
      }
      var cc = api();
      var uidNow = typeof cc.getCurrentUserId === 'function' ? (cc.getCurrentUserId() || '') : '';
      if (!uidNow || uidNow !== uid) {
        throw userChangedError();
      }
      return cc.updateFavoriteStatus(uidNow, id, onVal);
    }).then(function () {
      if (userKey() !== uk || !api()) {
        cleanup();
        throw userChangedError();
      }
      state.confirmed = onVal;
      itemCache.delete(uk + '|' + id);
      if (seq === state.seq) {
        apply(onVal);
        emit('jellyflix:stale', { reason: 'list' });
        schedule();
      }
      cleanup();
      return onVal;
    }, function (e) {
      cleanup();
      var changed = !!(e && e.userChanged);
      if (userKey() !== uk) {
        throw changed ? e : userChangedError();
      }
      if (seq === state.seq) {
        apply(state.confirmed);
        emit('jellyflix:stale', { reason: 'list' });
        schedule();
      }
      throw e;
    });
    state.tail = run.then(function () {}, function () {});
    return run;
  }

  function bindFavorite(b, item, paint) {
    var on = !!(item.UserData && item.UserData.IsFavorite);
    b.setAttribute('data-fav-id', item.Id);
    b._paintFav = function (v) {
      on = v;
      b.title = v ? t('unlist') : t('list');
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', v ? 'true' : 'false');
      b.classList.toggle('is-on', v);
      if (paint) {
        paint(v);
      }
    };
    b._paintFav(on);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      setFavorite(item, !on).catch(function () {
        /* rolled back */
      });
    });
  }

  /* "My List" is Jellyfin's favorites: the same list the native heart
     button and the Favorites tab use, so nothing new is stored. */
  function myListButton(item, cls, withLabel) {
    var b = el('button', cls);
    b.type = 'button';
    // Always a +: a white fill means "in My List".
    b.appendChild(icon('add'));
    if (withLabel) {
      b.appendChild(el('span', 'amb-label', t('myList')));
    }
    bindFavorite(b, item);
    return b;
  }

  /* "Play" from our own widgets: prefer the web client's playback manager so
     playback starts directly, with the browser's code path. If it is not
     available, fall back to the details page and press its native Play
     button - only for the same item loaded under the same route. */
  var autoplayPending = null;

  function clearAutoplay() {
    if (autoplayPending) {
      clearInterval(autoplayPending.timer);
      autoplayPending = null;
    }
  }

  function startAutoplayFallback(item) {
    clearAutoplay();
    var id = item.Id;
    if (route() !== '/details' || hashParams().get('id') !== id) {
      location.hash = detailsHref(item);
    }
    var st = { id: id, tries: 0, timer: null };
    autoplayPending = st;
    st.timer = setInterval(function () {
      if (autoplayPending !== st) {
        clearInterval(st.timer);
        return;
      }
      if (route() !== '/details' || hashParams().get('id') !== id) {
        clearAutoplay();
        return;
      }
      if (++st.tries > 50) {
        clearAutoplay();
        return;
      }
      var page = document.querySelector('.itemDetailPage:not(.hide)');
      if (!page) {
        return;
      }
      var nativeId = page.getAttribute('data-id');
      if (nativeId && nativeId !== id) {
        return;
      }
      var pageId = page.getAttribute('data-amb-id') || nativeId;
      if (pageId !== id) {
        return;
      }
      var btn = page.querySelector('.mainDetailButtons .btnResume:not(.hide)') || page.querySelector('.mainDetailButtons .btnPlay:not(.hide)');
      if (btn) {
        clearAutoplay();
        btn.click();
      }
    }, 120);
  }

  function maybeAutoplay() {
    if (autoplayPending && (route() !== '/details' || hashParams().get('id') !== autoplayPending.id)) {
      clearAutoplay();
    }
  }

  function playableItem(item) {
    if (!item || (item.MediaSources && item.MediaSources.length)) {
      return Promise.resolve(item);
    }
    var c = api();
    if (!c || !item.Id) {
      return Promise.resolve(item);
    }
    return c.getItem(c.getCurrentUserId(), item.Id).then(function (full) {
      return full || item;
    }).catch(function () {
      return item;
    });
  }

  function playVia(item) {
    if (!item || !item.Id) {
      return Promise.resolve(false);
    }
    return playableItem(item).then(function (full) {
      return new Promise(function (resolve) {
        var done = false;
        function finish(ok) {
          if (!done) {
            done = true;
            resolve(ok);
          }
        }
        function tryPm(pm) {
          if (pm && typeof pm.play === 'function') {
            try {
              var res = pm.play({ items: [full] });
              if (res && typeof res.then === 'function') {
                res.then(function () {
                  finish(true);
                }, function () {
                  startAutoplayFallback(full);
                  finish(false);
                });
              } else {
                finish(true);
              }
              return true;
            } catch (e) {
              /* fall back below */
            }
          }
          return false;
        }
        if (tryPm(window.playbackManager)) {
          return;
        }
        if (window.require) {
          try {
            window.require(['playbackManager'], function (pm) {
              if (!tryPm(pm)) {
                startAutoplayFallback(full);
                finish(false);
              }
            }, function () {
              startAutoplayFallback(full);
              finish(false);
            });
            return;
          } catch (e) {
            /* fall through */
          }
        }
        startAutoplayFallback(full);
        finish(false);
      });
    });
  }

  /* =======================================================================
     Header: brand, top navigation, profile menu; phone chips and tab bar.
     Our nodes live inside the web client's MUI app bar; its own buttons are
     hidden by CSS (html.nf-chrome) and come back whenever we step aside
     (dashboard, TV layout, player, sign-in).
     ======================================================================= */

  var noChromeRoutes = /^\/(login|selectserver|addserver|wizard|forgotpassword|forgotpasswordpin|video|queue|dashboard|metadata|configurationpage)/;
  var loginRoutes = /^\/(login|forgotpassword|forgotpasswordpin|selectserver|addserver)/;
  var viewsCache = null;
  var viewsUser = null;
  var viewsLoading = false;
  var avatarPalette = ['#0071eb', '#e50914', '#2f9e44', '#8e4ec6', '#d6409f', '#12a594', '#c2410c', '#4b5563'];

  function viewHref(v) {
    var ct = v.CollectionType || '';
    var q = '?topParentId=' + v.Id + (ct ? '&collectionType=' + ct : '');
    switch (ct) {
      case 'movies': return '#/movies' + q;
      case 'tvshows': return '#/tv' + q;
      case 'music': return '#/music' + q;
      case 'livetv': return '#/livetv?collectionType=livetv';
      case 'homevideos':
      case 'photos': return '#/homevideos' + q;
      case 'books': return '#/books' + q;
      case 'musicvideos': return '#/musicvideos' + q;
      default: return '#/list?parentId=' + v.Id;
    }
  }

  function loadViews() {
    var client = api();
    if (!client || viewsLoading) {
      return;
    }
    var uid = client.getCurrentUserId();
    var uk = userKey();
    if (viewsCache && viewsUser === uk) {
      return;
    }
    viewsLoading = true;
    Promise.all([
      client.getUserViews({}, uid),
      client.getCurrentUser ? client.getCurrentUser() : Promise.resolve(null)
    ]).then(function (res) {
      if (userKey() !== uk) {
        return;
      }
      viewsLoading = false;
      viewsCache = { views: (res[0] && res[0].Items) || [], user: res[1] };
      viewsUser = uk;
      applyAvatarEditClass();
      schedule();
    }).catch(function () {
      if (userKey() === uk) {
        viewsLoading = false;
      }
    });
  }

  /* A container id or a bare host name ("d973474de651") is not a brand. */
  function isMachineName(n) {
    return !n || /^[0-9a-f]{8,}$/i.test(n) || /^(localhost|jellyfin|[a-z0-9]+(-[a-z0-9]+)*-\d+)$/i.test(n);
  }

  function serverName() {
    var c = window.ApiClient;
    var n = ((c && c._serverInfo && c._serverInfo.Name) || '').trim();
    return isMachineName(n) ? '' : n;
  }

  function brandName() {
    return String(cfg.BrandName || '').trim() || serverName();
  }

  function brandLogoUrl() {
    var raw = String((isTv() && cfg.TvLogoUrl) || cfg.BrandLogoUrl || '').trim();
    if (!raw) {
      return '';
    }
    return resolveBrandLogoUrl(raw);
  }

  function brandKey() {
    return [brandLogoUrl() || '', brandName(), cfg.BrandLogoSize | 0].join('|');
  }

  function fnv1a(str) {
    var h = 0x811c9dc5;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16);
  }

  function brandHash(url) {
    return fnv1a(url + '|' + (cfg.BrandLogoSize | 0));
  }

  /* Logos are often drawn in the middle of a large transparent canvas
     (1920x1080 with the mark in the centre): at header height the mark
     itself would be a few pixels tall. Crop the transparent margins once.
     External images go through the plugin so their pixels are readable. */
  var trimmed = {};
  function logoSource(url) {
    url = String(url || '');
    var proxy = base + 'Jellyflix/BrandLogo';
    var v = 'v=' + brandHash(url);
    var path = url.split('?')[0];
    if (path === proxy || path === base + 'Jellyflix/TvLogo') {
      return path + '?' + v;
    }
    if (/^https?:/i.test(url)) {
      var sameOrigin = false;
      try {
        sameOrigin = new URL(url, location.href).origin === location.origin;
      } catch (e) {
        sameOrigin = false;
      }
      if (sameOrigin) {
        return url + (url.indexOf('?') < 0 ? '?' : '&') + v;
      }
      return proxy + '?' + v;
    }
    return url;
  }
  function trimLogo(url) {
    var src = logoSource(url);
    if (trimmed[src]) {
      return trimmed[src];
    }
    trimmed[src] = new Promise(function (resolve) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () {
        try {
          var w = im.naturalWidth;
          var h = im.naturalHeight;
          var sc = Math.min(1, 1200 / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * sc));
          var ch = Math.max(1, Math.round(h * sc));
          var cv = document.createElement('canvas');
          cv.width = cw;
          cv.height = ch;
          var cx = cv.getContext('2d');
          cx.drawImage(im, 0, 0, cw, ch);
          var d = cx.getImageData(0, 0, cw, ch).data;
          var x0 = cw, y0 = ch, x1 = -1, y1 = -1;
          for (var y = 0; y < ch; y++) {
            for (var x = 0; x < cw; x++) {
              if (d[(y * cw + x) * 4 + 3] > 12) {
                if (x < x0) { x0 = x; }
                if (x > x1) { x1 = x; }
                if (y < y0) { y0 = y; }
                if (y > y1) { y1 = y; }
              }
            }
          }
          if (x1 < 0 || (x0 < 2 && y0 < 2 && x1 > cw - 3 && y1 > ch - 3)) {
            resolve(null);
            return;
          }
          var out = document.createElement('canvas');
          out.width = x1 - x0 + 1;
          out.height = y1 - y0 + 1;
          out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
          resolve(out.toDataURL('image/png'));
        } catch (e) {
          resolve(null);
        }
      };
      im.onerror = function () {
        resolve(null);
      };
      im.src = logoSource(url);
    });
    return trimmed[src];
  }
  function setTrimmedLogo(img, url) {
    img.src = logoSource(url);
    trimLogo(url).then(function (data) {
      if (data) {
        img.src = data;
      }
    });
  }

  /* A failed logo only falls back to the text brand for this render and is
     retried later with backoff: the configured URL is never discarded. */
  var logoFail = {};
  function logoFailed(url) {
    return !!(logoFail[url] && Date.now() < logoFail[url].until);
  }
  function noteLogoFailure(url) {
    var st = logoFail[url] || { count: 0 };
    st.count++;
    var delay = Math.min(300000, 5000 * Math.pow(2, Math.min(6, st.count - 1)));
    st.until = Date.now() + delay;
    logoFail[url] = st;
    setTimeout(function () {
      if (logoFail[url] && Date.now() >= logoFail[url].until) {
        delete logoFail[url];
      }
      document.querySelectorAll('.nf-brand, .nf-tv-brand, .amb-login-brand').forEach(function (n) {
        n.removeAttribute('data-key');
      });
      schedule();
    }, delay + 50);
  }

  function buildBrand(a) {
    a.textContent = '';
    var logo = brandLogoUrl();
    var name = brandName();
    a.classList.remove('is-logo', 'is-tv-logo', 'is-text', 'is-jellyfin');
    a.setAttribute('aria-label', name || 'Jellyfin');
    if (logo && !logoFailed(logo)) {
      var img = el('img');
      setTrimmedLogo(img, logo);
      img.alt = name || '';
      img.addEventListener('error', function () {
        noteLogoFailure(logo);
        if (a.isConnected) {
          // Fall back to text for this render only, then retry with backoff.
          buildBrand(a);
        }
        a.removeAttribute('data-key');
        schedule();
      });
      a.appendChild(img);
      a.classList.add('is-logo');
      if (isTv() && cfg.TvLogoUrl) {
        a.classList.add('is-tv-logo');
      }
    } else if (name) {
      a.appendChild(el('span', 'nf-brand-text', name));
      a.classList.add('is-text');
    } else {
      // No logo and no brand name: reuse Jellyfin's own default banner logo
      // (bundled by the plugin, so it stays self-origin and CSP-safe).
      var mark = el('span', 'nf-brand-default');
      mark.setAttribute('aria-hidden', 'true');
      mark.style.backgroundImage = 'url("' + defaultJellyfinLogoUrl() + '")';
      a.appendChild(mark);
      a.classList.add('is-jellyfin');
    }
  }

  function avatarColor(name) {
    var h = 0;
    for (var k = 0; k < name.length; k++) {
      h = (h * 31 + name.charCodeAt(k)) >>> 0;
    }
    return avatarPalette[h % avatarPalette.length];
  }

  function avatarNode(user, size) {
    var box = el('span', 'nf-avatar');
    var c = api();
    if (user && user.PrimaryImageTag && c && c.getUserImageUrl) {
      box.style.backgroundImage = 'url("' + c.getUserImageUrl(user.Id, { tag: user.PrimaryImageTag, type: 'Primary', maxWidth: size * 2 }) + '")';
      box.classList.add('has-image');
    } else {
      var label = (user && user.Name) || '?';
      box.style.backgroundColor = avatarColor(label);
      box.textContent = label.charAt(0).toUpperCase();
    }
    box.setAttribute('aria-hidden', 'true');
    return box;
  }

  function signOut() {
    closeProfileMenu();
    function afterSignOut() {
      checkUserChange();
      schedule();
    }
    if (window.Dashboard && window.Dashboard.logout) {
      window.Dashboard.logout();
      setTimeout(afterSignOut, 100);
      setTimeout(afterSignOut, 900);
    } else if (api()) {
      api().logout().then(function () {
        location.hash = '#/login';
        afterSignOut();
      }, afterSignOut);
    }
  }

  var profileMenu = null;
  var profileMenuAnchor = null;
  var profileHoverTimer = null;
  var profileMenuHovered = false; // opened by the pointer resting on the avatar
  var menuBackdrop = null;
  var menuItems = []; // added by modules: { icon, label (string key), run, when? }

  function clearProfileHoverTimer() {
    if (profileHoverTimer) {
      clearTimeout(profileHoverTimer);
      profileHoverTimer = null;
    }
  }

  function scheduleProfileClose(delay) {
    clearProfileHoverTimer();
    profileHoverTimer = setTimeout(function () {
      profileHoverTimer = null;
      if (profileMenu && !profileMenu.hidden && profileMenu.matches && profileMenu.matches(':hover')) {
        return;
      }
      if (document.querySelector('.nf-profile:hover, .nf-tv-me:hover')) {
        return;
      }
      closeProfileMenu();
    }, delay == null ? 200 : delay);
  }

  function focusProfileOpener(opener) {
    var target = opener && opener.isConnected ? opener : null;
    if (!target) {
      if (isPhone()) {
        target = document.querySelector('.nf-tab-profile');
      }
      if (!target && isTv()) {
        target = document.querySelector('.nf-tv-me');
      }
      if (!target) {
        target = document.querySelector('.nf-profile-btn');
      }
    }
    if (target && typeof target.focus === 'function') {
      try { target.focus({ preventScroll: true }); } catch (e) {
        try { target.focus(); } catch (e2) { /* ignore */ }
      }
    }
  }

  /* Phone sheet: a real layer over the page takes the outside tap, so the
     card under the finger never sees any part of it. */
  function dropMenuBackdrop() {
    if (menuBackdrop) {
      menuBackdrop.remove();
      menuBackdrop = null;
    }
  }

  function closeProfileMenu() {
    clearProfileHoverTimer();
    profileMenuHovered = false;
    dropMenuBackdrop();
    if (profileMenu && !profileMenu.hidden) {
      profileMenu.hidden = true;
      document.querySelectorAll('.nf-profile-btn, .nf-tab-profile, .nf-tv-me').forEach(function (b) {
        b.setAttribute('aria-expanded', 'false');
      });
      root.classList.remove('nf-menu-open');
    }
    profileMenuAnchor = null;
  }

  function openProfileMenu(anchor) {
    var m = ensureProfileMenu();
    if (!m) {
      return;
    }
    clearProfileHoverTimer();
    profileMenuAnchor = anchor || null;
    m.hidden = false;
    root.classList.add('nf-menu-open');
    anchor.setAttribute('aria-expanded', 'true');
    m.classList.toggle('is-sheet', isPhone());
    if (!isPhone()) {
      var r = anchor.getBoundingClientRect();
      m.style.top = Math.round(r.bottom + 10) + 'px';
      m.style.right = Math.round(window.innerWidth - r.right) + 'px';
    } else {
      m.style.top = '';
      m.style.right = '';
      if (!menuBackdrop) {
        menuBackdrop = el('div', 'nf-menu-backdrop');
        menuBackdrop.setAttribute('aria-hidden', 'true');
        document.body.insertBefore(menuBackdrop, m);
      }
    }
    var first = m.querySelector('a, button');
    if (first && anchor.matches(':focus-visible')) {
      first.focus();
    }
  }

  function ensureProfileMenu() {
    if (!viewsCache || !api()) {
      return null;
    }
    if (profileMenu && profileMenu.getAttribute('data-user') === viewsUser && profileMenu.getAttribute('data-lang') === lang()) {
      return profileMenu;
    }
    if (profileMenu) {
      clearProfileHoverTimer();
      profileMenu.remove();
    }
    var u = viewsCache.user || {};
    var m = el('div', 'nf-profile-menu');
    m.hidden = true;
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', t('accountMenu'));
    m.setAttribute('data-user', viewsUser);
    m.setAttribute('data-lang', lang());
    var who = el('div', 'nf-menu-user');
    who.appendChild(avatarNode(u, 32));
    who.appendChild(el('span', null, u.Name || ''));
    m.appendChild(who);
    function item(iconName, label, href, onClick) {
      var a = el(href ? 'a' : 'button', 'nf-menu-item');
      a.setAttribute('role', 'menuitem');
      if (href) {
        a.href = href;
      } else {
        a.type = 'button';
      }
      a.appendChild(icon(iconName));
      a.appendChild(el('span', null, label));
      a.addEventListener('click', function (e) {
        closeProfileMenu();
        if (onClick) {
          e.preventDefault();
          onClick();
        }
      });
      m.appendChild(a);
      return a;
    }
    item('person', t('profile'), '#/userprofile?userId=' + encodeURIComponent(u.Id || viewsUser));
    menuItems.forEach(function (x) {
      if (!x.when || x.when()) {
        item(x.icon, t(x.label), null, x.run);
      }
    });
    item('settings', t('settings'), '#/mypreferencesmenu');
    if (u.Policy && u.Policy.IsAdministrator) {
      item('dashboard', t('dashboard'), '#/dashboard');
    }
    if (cfg.ShowProfilePicker) {
      item('swap_horiz', t('switchProfile'), null, signOut);
    }
    m.appendChild(el('div', 'nf-menu-sep'));
    var out = item('logout', t('signOut'), null, signOut);
    out.classList.add('nf-menu-signout');
    m.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(m.querySelectorAll('.nf-menu-item'));
      var i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var n = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
        if (n) {
          n.focus();
        }
      }
    });
    m.addEventListener('mouseenter', function () {
      clearProfileHoverTimer();
    });
    m.addEventListener('mouseleave', function (e) {
      if (finePointer && !isPhone() && !(e.relatedTarget && e.relatedTarget.closest && (e.relatedTarget.closest('.nf-profile') || e.relatedTarget.closest('.nf-tv-me')))) {
        scheduleProfileClose(200);
      }
    });
    document.body.appendChild(m);
    profileMenu = m;
    return m;
  }

  document.addEventListener('click', function (e) {
    if (profileMenu && !profileMenu.hidden && !profileMenu.contains(e.target) && !e.target.closest('.nf-profile-btn, .nf-tab-profile')) {
      closeProfileMenu();
    }
  }, true);
  window.addEventListener('hashchange', closeProfileMenu);
  document.addEventListener('keydown', function (e) {
    if (!profileMenu || profileMenu.hidden) {
      return;
    }
    if (!(e.key === 'Escape' || e.key === 'Esc' || e.keyCode === 27)) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    var opener = profileMenuAnchor;
    closeProfileMenu();
    focusProfileOpener(opener);
  }, true);
  window.addEventListener('resize', closeProfileMenu);
  window.addEventListener('orientationchange', closeProfileMenu);

  function buildProfileButton(tb) {
    var wrap = tb.querySelector(':scope > .nf-profile');
    if (wrap && wrap.getAttribute('data-user') === viewsUser && wrap.getAttribute('data-lang') === lang()) {
      if (wrap !== tb.lastElementChild) {
        tb.appendChild(wrap);
      }
      return;
    }
    if (wrap) {
      wrap.remove();
    }
    wrap = el('div', 'nf-profile');
    wrap.setAttribute('data-user', viewsUser);
    wrap.setAttribute('data-lang', lang());
    var b = el('button', 'nf-profile-btn');
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'menu');
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', t('accountMenu'));
    b.appendChild(avatarNode(viewsCache.user, 32));
    b.appendChild(icon('arrow_drop_down'));
    b.addEventListener('click', function (e) {
      var open = profileMenu && !profileMenu.hidden;
      if (open && profileMenuHovered && e.detail > 0) {
        // The pointer already opened it on its way here: this click means
        // "open", the next one closes. Keyboard clicks (detail 0) toggle.
        profileMenuHovered = false;
      } else if (open) {
        closeProfileMenu();
      } else {
        openProfileMenu(b);
      }
    });
    wrap.addEventListener('mouseenter', function () {
      if (finePointer && !isPhone()) {
        clearProfileHoverTimer();
        if (!profileMenu || profileMenu.hidden) {
          openProfileMenu(b);
          profileMenuHovered = true;
        }
      }
    });
    wrap.addEventListener('mouseleave', function (e) {
      if (finePointer && !isPhone() && !(e.relatedTarget && profileMenu && profileMenu.contains(e.relatedTarget))) {
        scheduleProfileClose(200);
      }
    });
    wrap.appendChild(b);
    tb.appendChild(wrap);
  }

  /* The libraries shown as top links: movies first, then TV shows, then
     "My List", then the rest (collections excluded). */
  function myListHref() {
    var c = api();
    var sid = c && c.serverId ? c.serverId() : '';
    return '#/list?type=Movie,Series&IsFavorite=true' + (sid ? '&serverId=' + sid : '');
  }

  function isMyListRoute() {
    return /^\/list/.test(route()) && hashParams().get('IsFavorite') === 'true' && !hashParams().get('parentId');
  }

  var tvTabs = [];
  /* Plugin tabs of Home, remembered (also after a reload) for the pages that do
     not hold Home's tab strip. */
  var homeTabs = [];
  var homeTabsUser = null;
  var homeTabsGone = 0;

  function rememberHomeTabs(live, strip) {
    var c = api();
    var user = (c && c.getCurrentUserId && c.getCurrentUserId()) || '';
    var store = 'jellyflix-home-tabs-' + user;
    if (homeTabsUser !== user) {
      homeTabsUser = user;
      homeTabsGone = 0;
      try { homeTabs = JSON.parse(sessionStorage.getItem(store)) || []; } catch (e) { homeTabs = []; }
    }
    if (live.length) {
      homeTabsGone = 0;
    } else if (strip && homeTabs.length && route() === '/home') {
      // Plugins add their tabs a moment after Home is shown.
      if (!homeTabsGone) {
        homeTabsGone = Date.now();
        setTimeout(schedule, 5100);
      }
      if (Date.now() - homeTabsGone < 5000) {
        return homeTabs;
      }
    } else {
      return homeTabs;
    }
    if (JSON.stringify(live) !== JSON.stringify(homeTabs)) {
      homeTabs = live;
      try { sessionStorage.setItem(store, JSON.stringify(live)); } catch (e) { /* this page only */ }
    }
    return homeTabs;
  }

  /* Home and the library pages share one tab strip, rebuilt by each page. Only
     home's holds plugin tabs; a library's own tabs (Genres, Collections...)
     are not navigation entries. A strip first seen on another page stays
     foreign, even while home is taking over. */
  var homeStrip = null;
  var foreignStrip = null;
  function nativeHomeStrip() {
    var strip = document.querySelector('.emby-tabs-slider');
    if (strip && strip !== homeStrip && strip !== foreignStrip) {
      if (route() === '/home' || route() === '/') {
        homeStrip = strip;
      } else {
        foreignStrip = strip;
      }
    }
    return strip && strip === homeStrip ? strip : null;
  }

  /* A plugin tab picked away from home: go home, then press its button once
     the plugin has added it back. Home breaks on ?tab= for a tab that does
     not exist yet. */
  var homeTabTimer = null;
  function openHomeTab(selector) {
    clearInterval(homeTabTimer);
    var tries = 0;
    location.hash = '#/home';
    homeTabTimer = setInterval(function () {
      var strip = route() === '/home' ? nativeHomeStrip() : null;
      var btn = strip && strip.querySelector(selector);
      if (btn || ++tries > 40 || (tries > 5 && route() !== '/home')) {
        clearInterval(homeTabTimer);
        homeTabTimer = null;
      }
      if (btn) {
        btn.click();
      }
    }, 150);
  }

  function customTabs() {
    var found = [];
    var seen = {};
    function cleanLabel(n) {
      return n ? String(n.textContent || '').replace(/\s+/g, ' ').trim() : '';
    }
    function addEntry(entry) {
      if (!entry || !entry.label) {
        return;
      }
      var labelKey = 'label:' + entry.label.toLowerCase();
      var sig = entry.key || entry.href || labelKey;
      if (seen[sig] || seen[labelKey]) {
        return;
      }
      seen[sig] = 1;
      seen[labelKey] = 1;
      found.push(entry);
    }

    // Below 900px the web client swaps its header links for a drawer, so
    // Custom Tabs only adds its links there. Same tab: same key.
    var touch = isTouch();
    var customSel = '[id^="customTabButton_"]' + (touch ? ', [id^="customTabDrawerButton_"]' : '');
    Array.prototype.forEach.call(document.querySelectorAll(customSel), function (a) {
      var href = a.getAttribute('href');
      if (!href && a.querySelector) {
        var inner = a.querySelector('a[href]');
        if (inner) {
          href = inner.getAttribute('href');
        }
      }
      var c = { href: href || '', label: cleanLabel(a), key: a.id.replace('DrawerButton_', 'Button_'), plugin: true };
      if (!c.href) {
        // Custom Tabs also renders plain buttons without href: click the
        // native control instead of inventing a #/home link.
        c.click = function () {
          var n = document.getElementById(c.key);
          if (!n) {
            openHomeTab('[id="' + c.key + '"]');
            return;
          }
          var h = n.getAttribute && n.getAttribute('href');
          if (h) {
            location.hash = h;
          } else if (typeof n.click === 'function') {
            n.click();
          }
        };
      }
      addEntry(c);
    });

    // Native Home tabs added by other plugins (for example Jellyfin Enhanced's
    // Recommendations tab). Their buttons live in Jellyfin's own tab strip,
    // which Jellyflix hides on desktop but still exposes in the DOM.
    var strip = nativeHomeStrip();
    var live = [];
    Array.prototype.forEach.call(
      strip ? strip.querySelectorAll('.emby-tab-button[data-index], .emby-tab-button[id]') : [],
      function (btn) {
        var idx = parseInt(btn.getAttribute('data-index') || '', 10);
        var id = btn.id || '';
        if (isNaN(idx) || idx < 2 || /^customTabButton_/.test(id)) {
          return;
        }
        var label = cleanLabel(btn.querySelector('.emby-button-foreground') || btn);
        if (!label) {
          return;
        }
        live.push({ id: id, idx: idx, label: label });
      }
    );
    rememberHomeTabs(live, strip).forEach(function (tab) {
      var id = tab.id;
      var sel = id ? '[id="' + id + '"]' : '[data-index="' + tab.idx + '"]';
      addEntry({
        key: id || ('nativeTab_' + tab.idx),
        label: tab.label,
        plugin: true,
        click: function () {
          var s = nativeHomeStrip();
          var btn = s && s.querySelector(sel);
          // Only Home opens its tabs, even when its strip is still in the page.
          if (!btn || (route() !== '/home' && !isTouchPhone())) {
            openHomeTab(sel);
            return;
          }
          if (isTouchPhone()) {
            // Through the address: the back button and gesture leave the tab.
            var own = /^je-native-tab-btn-(.+)$/.exec(id);
            location.hash = '#/home?tab=' + btn.getAttribute('data-index') + (own ? '&jeTab=' + encodeURIComponent(own[1]) : '');
            return;
          }
          try { btn.click(); } catch (e) { location.hash = '#/home?tab=' + tab.idx; }
        }
      });
    });

    // Plugin pages exposed as sidebar entries (Jellyfin Enhanced standalone
    // pages, Plugin Pages links). Jellyflix hides the stock drawer, so surface
    // those pages in the top navigation and phone chips as well.
    Array.prototype.forEach.call(
      document.querySelectorAll('.jellyfinEnhancedSection a.navMenuOption, .jellyfinEnhancedSection button.navMenuOption, .mainDrawer-scrollContainer a[data-itemid^="Jellyfin.Plugin."]'),
      function (n) {
        if (n.hidden || (n.style && n.style.display === 'none')) {
          return;
        }
        // Touch: Jellyfin Enhanced puts its page links in the closed drawer,
        // where everything is invisible. The class names the page's route; the
        // settings link next to them has none.
        var inDrawer = touch && !!n.closest('.MuiDrawer-root');
        var page = inDrawer && /(?:^|\s)je-nav-([\w-]+)-item(?:\s|$)/.exec(n.className);
        if (inDrawer && !page) {
          return;
        }
        try {
          var cs = window.getComputedStyle(n);
          if (cs.display === 'none' || (cs.visibility === 'hidden' && !inDrawer)) {
            return;
          }
        } catch (e) { /* ignore */ }
        var label = cleanLabel(n.querySelector('.sectionName') || n);
        if (!label) {
          return;
        }
        var id = n.id || n.getAttribute('data-itemid') || n.getAttribute('href') || label;
        var key = /^customTabButton_/.test(id) ? id : ('pluginTab_' + (page ? '/' + page[1] : id));
        addEntry({
          key: key,
          label: label,
          plugin: true,
          click: function () {
            if (page) {
              // A click that bubbles would open the drawer.
              n.dispatchEvent(new MouseEvent('click', { cancelable: true }));
              return;
            }
            try { n.click(); } catch (e) { /* ignore */ }
          }
        });
      }
    );

    // The TV header only holds these buttons while home is open.
    if (isTv()) {
      if (found.length && (strip || !tvTabs.length)) {
        tvTabs = found;
      }
      return tvTabs;
    }
    return found;
  }
  function navEntries() {
    var views = viewsCache.views;
    var order = ['movies', 'tvshows'];
    var out = [{ href: '#/home', label: jt('Home', 'home'), key: 'home' }];
    order.forEach(function (ct) {
      views.filter(function (v) {
        return v.CollectionType === ct;
      }).forEach(function (v) {
        out.push({ href: viewHref(v), label: v.Name, key: v.Id, ct: ct });
      });
    });
    // My List opens a real list page (favorite movies and series) so it
    // looks and works like the Movies / TV Shows pages: sort, filter, grid.
    out.push({ href: myListHref(), label: jt('My List', 'myList'), key: 'favorites' });
    // Tabs added by the Custom Tabs plugin (anchors it puts in the stock
    // toolbar, which Jellyflix hides): list them in the nav too.
    customTabs().forEach(function (c) {
      out.push(c);
    });
    // Collections are left out of the navigation on every device.
    views.filter(function (v) {
      return order.indexOf(v.CollectionType) < 0 && v.CollectionType !== 'boxsets';
    }).forEach(function (v) {
      out.push({ href: viewHref(v), label: v.Name, key: v.Id });
    });
    return out;
  }

  /* The browser knows the real list of pages, whatever opened them (link,
     pushState of the web client, Jellyfin Enhanced): use it when it is there. */
  var pages = window.navigation && window.navigation.currentEntry && window.navigation.entries ? window.navigation : null;
  // Entries before this one belong to the user who was signed in before.
  var pagesFloor = -1;

  /* Internal back stack for older browsers: never rely on history.length
     (browser chrome and previous sites count), and never leave the app on back. */
  var navStack = [];
  var lastNavHash = location.hash || '#/';
  var replacedHashTarget = null;
  var steppingBack = false;

  function replaceHash(hash) {
    replacedHashTarget = hash;
    try {
      location.replace(location.pathname + location.search + hash);
    } catch (e) {
      location.replace(hash);
    }
  }

  /* Typing a search or switching a Home tab only rewrites the address. */
  function samePlace(a, b) {
    var ra = a.split(/[?#]/)[1];
    return ra === b.split(/[?#]/)[1] && /^\/(home|search)$/.test(ra)
      && a.indexOf('#jeCategory=') < 0 && b.indexOf('#jeCategory=') < 0;
  }

  function noteNavigation() {
    var h = location.hash || '#/';
    var stepped = steppingBack;
    steppingBack = false;
    if (lastNavHash === null) {
      lastNavHash = h;
      replacedHashTarget = null;
      return;
    }
    if (h === lastNavHash) {
      replacedHashTarget = null;
      return;
    }
    if (replacedHashTarget !== null && h === replacedHashTarget) {
      replacedHashTarget = null;
      lastNavHash = h;
      if (stepped && !pages) {
        restoreScroll();
      } else if (!pages) {
        scrollSpots.delete(h);
      }
      return;
    }
    replacedHashTarget = null;
    var idx = navStack.lastIndexOf(h);
    if (idx >= 0) {
      navStack.length = idx;
      lastNavHash = h;
      if (!pages) {
        restoreScroll();
      }
      return;
    }
    if (samePlace(h, lastNavHash)) {
      lastNavHash = h;
      return;
    }
    navStack.push(lastNavHash);
    if (navStack.length > 50) {
      navStack.shift();
    }
    lastNavHash = h;
    if (!pages) {
      // Positions are kept by address here: a new visit starts at the top.
      scrollSpots.delete(h);
    }
  }

  /* How many pages back the last one worth showing is: the player and the
     sign-in pages are skipped. 0 when the app was opened on this page. */
  function stepsBack() {
    var list = pages.entries();
    var at = pages.currentEntry.index;
    var app = location.href.split('#')[0];
    for (var i = at - 1; i >= Math.max(0, pagesFloor); i--) {
      var url = list[i] && list[i].url;
      if (!url || url.split('#')[0] !== app) {
        return 0;
      }
      var r = url.slice(app.length).replace(/^#!?/, '');
      if (loginRoutes.test(r)) {
        return 0;
      }
      // A menu or a panel leaves an entry with the same address behind it.
      if (!/^\/video/.test(r) && url !== location.href) {
        return at - i;
      }
    }
    return 0;
  }

  function goBack() {
    if (pages) {
      var steps = stepsBack();
      if (steps) {
        // The same as the browser's Back: same page, same scroll position.
        history.go(-steps);
      } else if (location.hash !== '#/home') {
        replaceHash('#/home');
      }
      return;
    }
    // The last page may have been opened without any event.
    noteNavigation();
    var current = location.hash || '#/';
    var target = null;
    while (navStack.length) {
      var t = navStack.pop();
      if (t && t !== current) {
        target = t;
        break;
      }
    }
    if (!target) {
      target = '#/home';
    }
    if (target === current) {
      return;
    }
    steppingBack = true;
    replaceHash(target);
  }

  /* ---------------- scroll position on Back ----------------
     Pages fill in after they are shown, so the browser often finds them too
     short to scroll. Each page's position is kept, and set again on a real
     Back or Forward only: a link, the logo or a tab opens at the top. */
  var scrollSpots = new Map();
  var restoreTimer = null;

  function pageKey() {
    return pages && pages.currentEntry ? pages.currentEntry.key : (location.hash || '#/');
  }

  function keepScroll() {
    if (restoreTimer) {
      return;
    }
    var k = pageKey();
    scrollSpots.delete(k);
    scrollSpots.set(k, window.scrollY || document.documentElement.scrollTop || 0);
    if (scrollSpots.size > 60) {
      scrollSpots.delete(scrollSpots.keys().next().value);
    }
  }

  function stopRestore() {
    clearInterval(restoreTimer);
    restoreTimer = null;
  }

  /* Retry until the old position exists (or give up after ~3 s). */
  function restoreScroll() {
    stopRestore();
    var key = pageKey();
    var target = scrollSpots.get(key) || 0;
    var tries = 0;
    // On TV the focused element leads the scroll, except on Home.
    if (target < 50 || (isTv() && !/^\/home/.test(route()))) {
      return;
    }
    restoreTimer = setInterval(function () {
      if (pageKey() !== key) {
        stopRestore();
        return;
      }
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target - 4 || ++tries > 30) {
        window.scrollTo(0, Math.min(target, max));
        stopRestore();
      }
    }, 100);
  }

  window.addEventListener('scroll', keepScroll, { passive: true });
  // The user takes over: never pull the page away.
  ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach(function (type) {
    window.addEventListener(type, stopRestore, { capture: true, passive: true });
  });
  if (pages) {
    pages.addEventListener('currententrychange', function (e) {
      if (!e.navigationType) {
        return;
      }
      if (e.from && e.from.url === location.href) {
        // A panel or a menu closed over the same page.
        keepScroll();
      } else if (e.navigationType === 'traverse') {
        window.Jellyflix.cameBack = true;
        restoreScroll();
      } else {
        window.Jellyflix.cameBack = false;
        stopRestore();
      }
    });
  }

  function chromeOn() {
    return !!(api() && viewsCache && !isTv() && !noChromeRoutes.test(route())
      && !document.querySelector('.MuiDrawer-docked'));
  }

  function buildHeader() {
    var tb = document.querySelector('.MuiAppBar-root > .MuiToolbar-root:first-child')
      || document.querySelector('.MuiAppBar-root .MuiToolbar-root');
    var on = chromeOn() && !!tb;
    root.classList.toggle('nf-chrome', on);
    if (!on) {
      document.querySelectorAll('.nf-brand, .nf-nav, .nf-profile, .nf-chips').forEach(function (n) {
        n.remove();
      });
      // The TV layout opens this menu from its own bar.
      if (!isTv()) {
        closeProfileMenu();
      }
      return;
    }
    var key = viewsUser + '|' + lang() + '|' + brandKey();
    var brand = tb.querySelector(':scope > .nf-brand');
    if (!brand || brand.getAttribute('data-key') !== key) {
      if (!brand) {
        brand = el('a', 'nf-brand');
        brand.href = '#/home';
        brand.addEventListener('click', goHome);
      }
      brand.setAttribute('data-key', key);
      buildBrand(brand);
    }
    // Chromium starts an image drag on a tiny mouse move, which cancels the
    // click: the logo must never be draggable.
    brand.setAttribute('draggable', 'false');
    brand.querySelectorAll('img').forEach(function (img) {
      img.setAttribute('draggable', 'false');
    });

    // The experimental layout has no back button; phones have no other way back.
    var back = tb.querySelector(':scope > .nf-back');
    if (!back) {
      back = el('button', 'nf-back');
      back.type = 'button';
      back.setAttribute('aria-label', jt('Back', 'back'));
      back.appendChild(icon('arrow_back'));
      back.addEventListener('click', function () {
        goBack();
      });
    }
    // Order: back, brand. Only touch the DOM when it is wrong: moving a node on
    // every pass would cancel clicks in Chromium (the press and the release
    // must hit the same, unmoved element) and keep the observer looping.
    if (tb.firstElementChild !== back) {
      tb.insertBefore(back, tb.firstElementChild);
    }
    if (back.nextElementSibling !== brand) {
      back.insertAdjacentElement('afterend', brand);
    }
    back.hidden = isHomeTab0();
    var nav = tb.querySelector(':scope > .nf-nav');
    var navKey = key + '|' + customTabs().map(function (c) { return c.key + ':' + c.label + ':' + (c.href || ''); }).join(',');
    if (!nav || nav.getAttribute('data-key') !== navKey) {
      if (nav) {
        nav.remove();
      }
      nav = el('nav', 'nf-nav');
      nav.setAttribute('aria-label', t('libraries'));
      nav.setAttribute('data-key', navKey);
      navEntries().forEach(function (e) {
        // The logo is the home button: no separate "Home" link in the bar.
        if (e.key === 'home') {
          return;
        }
        var a;
        if (e.click && !e.href) {
          a = el('button', 'nf-nav-link', e.label);
          a.type = 'button';
          a.addEventListener('click', function (ev) {
            ev.preventDefault();
            e.click();
          });
        } else {
          a = el('a', 'nf-nav-link', e.label);
          a.href = e.href;
        }
        a.setAttribute('data-key', e.key);
        nav.appendChild(a);
      });
    }
    if (brand.nextElementSibling !== nav) {
      brand.insertAdjacentElement('afterend', nav);
    }
    buildProfileButton(tb);
    buildChips(tb, navKey);
  }

  /* Phone: plugin tabs come right after the first movie and TV libraries, or a
     long list of libraries would leave them far off the screen's edge. */
  function pluginTabsFirst(entries) {
    var plugins = entries.filter(function (e) { return e.plugin; });
    var head = ['movies', 'tvshows'].map(function (ct) {
      return entries.filter(function (e) { return e.ct === ct; })[0];
    }).filter(Boolean);
    if (!plugins.length) {
      return entries;
    }
    return head.concat(plugins, entries.filter(function (e) {
      return !e.plugin && head.indexOf(e) < 0;
    }));
  }

  /* Phone: library chips under the bar. Every library stays reachable,
     deduplicated by library id (not collection type), including music,
     live TV, photos/books and a second movie or TV library. */
  function buildChips(tb, key) {
    var bar = tb.parentNode;
    var phone = isTouchPhone();
    key += phone ? '|phone' : '';
    var chips = bar.querySelector(':scope > .nf-chips');
    if (chips && chips.getAttribute('data-key') === key) {
      // Always right under the top bar, whatever the page adds to it later.
      if (tb.nextElementSibling !== chips) {
        tb.insertAdjacentElement('afterend', chips);
      }
      return;
    }
    if (chips) {
      chips.remove();
    }
    chips = el('nav', 'nf-chips');
    chips.setAttribute('data-key', key);
    chips.setAttribute('aria-label', jt('Libraries', 'libraries'));
    var entries = navEntries();
    if (phone) {
      entries = pluginTabsFirst(entries);
    }
    var typeCount = {};
    entries.forEach(function (e) {
      if (e.ct) {
        typeCount[e.ct] = (typeCount[e.ct] || 0) + 1;
      }
    });
    var seen = {};
    entries.forEach(function (e) {
      if (e.key === 'home' || seen[e.key]) {
        return;
      }
      seen[e.key] = 1;
      var label = e.label;
      if (e.key === 'favorites') {
        label = jt('My List', 'myList');
      } else if (e.ct === 'tvshows' && typeCount.tvshows === 1) {
        label = jt('Shows', 'series');
      } else if (e.ct === 'movies' && typeCount.movies === 1) {
        label = jt('Movies', 'movies');
      }
      if (!label) {
        return;
      }
      var a;
      if (e.click && !e.href) {
        a = el('button', 'nf-chip', label);
        a.type = 'button';
        a.addEventListener('click', function (ev) {
          ev.preventDefault();
          e.click();
        });
      } else {
        a = el('a', 'nf-chip', label);
        a.href = e.href;
      }
      a.setAttribute('data-key', e.key);
      chips.appendChild(a);
    });
    tb.insertAdjacentElement('afterend', chips);
  }

  /* Phone: bottom tab bar (Home, Search, My List, profile). */
  function buildTabbar() {
    var bar = document.querySelector('.nf-tabbar');
    var on = root.classList.contains('nf-chrome');
    if (!on) {
      if (bar) {
        bar.remove();
      }
      root.classList.remove('nf-has-tabbar');
      return;
    }
    var key = viewsUser + '|' + lang();
    if (bar && bar.getAttribute('data-key') === key) {
      root.classList.add('nf-has-tabbar');
      return;
    }
    if (bar) {
      bar.remove();
    }
    bar = el('nav', 'nf-tabbar');
    bar.setAttribute('data-key', key);
    function tab(href, iconName, label, tabKey) {
      var a = el('a', 'nf-tab');
      a.href = href;
      a.setAttribute('data-key', tabKey);
      a.appendChild(icon(iconName));
      a.appendChild(el('span', null, label));
      if (tabKey === 'home') {
        a.addEventListener('click', goHome);
      }
      bar.appendChild(a);
    }
    tab('#/home', 'home', jt('Home', 'home'), 'home');
    tab('#/search', 'search', jt('Search', 'search'), 'search');
    tab(myListHref(), 'check', jt('My List', 'myList'), 'favorites');
    var me = el('button', 'nf-tab nf-tab-profile');
    me.type = 'button';
    me.setAttribute('aria-haspopup', 'menu');
    me.setAttribute('aria-expanded', 'false');
    me.appendChild(avatarNode(viewsCache.user, 24));
    me.appendChild(el('span', null, t('profile')));
    me.addEventListener('click', function () {
      if (profileMenu && !profileMenu.hidden) {
        closeProfileMenu();
      } else {
        openProfileMenu(me);
      }
    });
    bar.appendChild(me);
    document.body.appendChild(bar);
    root.classList.add('nf-has-tabbar');
  }

  function markActive() {
    var r = route();
    var params = hashParams();
    var parent = params.get('topParentId') || params.get('parentId');
    var key = null;
    if (parent) {
      key = parent;
    } else if (/^\/home/.test(r) || r === '/') {
      var tabN = parseInt(params.get('tab') || '0', 10) || 0;
      var activeTabBtn = document.querySelector('.emby-tabs-slider .emby-tab-button-active[data-index]');
      if (!tabN && activeTabBtn) {
        tabN = parseInt(activeTabBtn.getAttribute('data-index') || '0', 10) || 0;
      }
      key = tabN === 1 ? 'favorites' : tabN >= 2
        ? ((activeTabBtn && activeTabBtn.id) || ('customTabButton_' + (tabN - 2)))
        : 'home';
    } else if (/^\/search/.test(r)) {
      key = 'search';
    } else if (isTouch() && /^\/[\w-]+$/.test(r) && document.querySelector('.nf-chip[data-key="pluginTab_' + r + '"]')) {
      key = 'pluginTab_' + r;
    }
    if (isMyListRoute()) {
      key = 'favorites';
    }
    root.classList.toggle('nf-route-home', key === 'home');
    var libraryRoute = /^\/(movies|tv|music|livetv|homevideos|books|musicvideos|list)/.test(r) || isMyListRoute();
    var pluginTab = !!(key && (/^(customTabButton_|nativeTab_|pluginTab_)/.test(key) || /^je-native-tab-btn-/.test(key)));
    root.classList.toggle('nf-chips-on', key === 'home' || key === 'favorites' || libraryRoute || pluginTab);
    document.querySelectorAll('.nf-nav-link, .nf-chip, .nf-tab[data-key], .nf-tv-link').forEach(function (a) {
      var on = a.getAttribute('data-key') === key;
      a.classList.toggle('is-active', on);
      if (on) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });
    revealActiveChip(key);
  }

  /* Bring the current library's chip into view once per page: after that the
     row stays where the user swipes it. */
  function revealActiveChip(key) {
    var chips = document.querySelector('.nf-chips');
    if (!chips || !chips.clientWidth || chips.getAttribute('data-shown') === key) {
      return;
    }
    chips.setAttribute('data-shown', key || '');
    var chip = chips.querySelector('.nf-chip.is-active');
    if (chip) {
      var c = chip.getBoundingClientRect();
      var r = chips.getBoundingClientRect();
      chips.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
    }
  }

  function onScrollChrome() {
    var y = window.scrollY || document.documentElement.scrollTop || 0;
    var sc = document.querySelector('.page:not(.hide) .scrollY, .mainAnimatedPage:not(.hide).scrollY');
    if (sc && sc.scrollTop > y) {
      y = sc.scrollTop;
    }
    root.classList.toggle('nf-scrolled', y > 8);
  }
  window.addEventListener('scroll', onScrollChrome, { passive: true, capture: true });

  function headerHeight() {
    var h = document.querySelector('.MuiAppBar-root .MuiToolbar-root') || document.querySelector('.skinHeader');
    var px = h ? Math.round(h.getBoundingClientRect().height) : 0;
    if (px > 0) {
      root.style.setProperty('--amb-top-px', px + 'px');
    }
  }

  /* Home is tab 0 of #/home; "My List" is tab 1 of the same page, and the web
     client keeps the active tab when the hash goes back to plain #/home. */
  function isHomeTab0() {
    return route() === '/home' && (hashParams().get('tab') || '0') === '0';
  }

  function goHome(e) {
    if (e) {
      e.preventDefault();
    }
    if (route() === '/home') {
      var tab0 = document.querySelector('.homePage:not(.hide) ~ * .emby-tab-button[data-index="0"], .emby-tab-button[data-index="0"]');
      if (tab0) {
        tab0.click();
      }
      if (location.hash !== '#/home') {
        history.replaceState(history.state, '', '#/home');
      }
      lastNavHash = '#/home';
      window.scrollTo(0, 0);
      schedule();
      return;
    }
    replaceHash('#/home');
  }

  function updateChrome() {
    var r = route();
    var loggedIn = !!api();
    if (!loggedIn) {
      viewsCache = null;
      viewsUser = null;
      viewsLoading = false;
    } else if (!noChromeRoutes.test(r)) {
      loadViews();
    }
    document.body.classList.toggle('amb-login', loginRoutes.test(r));
    buildHeader();
    buildTabbar();
    headerHeight();
    markActive();
    onScrollChrome();
  }

  /* =======================================================================
     Header search
     ======================================================================= */

  /* Netflix search: an icon that opens into a box; typing searches live. */
  function ensureSearch() {
    var nav = document.querySelector('.MuiAppBar-root .nf-nav');
    var box = document.querySelector('.amb-search');
    if (!cfg.ShowSearchBox || !nav || !root.classList.contains('nf-chrome')) {
      if (box) {
        clearTimeout(box._ambTimer);
        box._ambTimer = null;
        box.remove();
      }
      return;
    }
    if (!box) {
      box = el('div', 'amb-search');
      box._ambTimer = null;
      var btn = el('button', 'amb-search-btn');
      btn.type = 'button';
      btn.appendChild(icon('search'));
      var input = el('input');
      input.type = 'search';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.tabIndex = -1;
      var cancelTimer = function () {
        clearTimeout(box._ambTimer);
        box._ambTimer = null;
      };
      var open = function () {
        cancelTimer();
        searchEscapedHash = null;
        box.classList.add('is-open');
        input.tabIndex = 0;
        input.focus();
      };
      btn.addEventListener('click', function () {
        if (box.classList.contains('is-open') && input.value.trim()) {
          cancelTimer();
          goSearch(input.value);
        } else {
          open();
        }
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          cancelTimer();
          goSearch(input.value);
        } else if (e.key === 'Escape' || e.key === 'Esc' || e.keyCode === 27) {
          e.preventDefault();
          e.stopPropagation();
          cancelTimer();
          searchTypingUntil = 0;
          searchEscapedHash = location.hash;
          input.value = '';
          box.classList.remove('is-open');
          input.tabIndex = -1;
          input.blur();
          try { btn.focus({ preventScroll: true }); } catch (e2) {
            try { btn.focus(); } catch (e3) { /* ignore */ }
          }
        }
      });
      input.addEventListener('input', function () {
        searchEscapedHash = null;
        searchTypingUntil = Date.now() + 3000;
        cancelTimer();
        box._ambTimer = setTimeout(function () {
          box._ambTimer = null;
          if (!box.isConnected || document.querySelector('.amb-search') !== box) {
            return;
          }
          if (!root.classList.contains('nf-chrome') || noChromeRoutes.test(route())) {
            return;
          }
          if (input.value.trim().length >= 2 || route() === '/search') {
            goSearch(input.value);
          }
        }, 500);
      });
      input.addEventListener('blur', function () {
        if (searchEscapedHash && searchEscapedHash === location.hash) {
          box.classList.remove('is-open');
          input.tabIndex = -1;
          return;
        }
        // The search page mounts its own field (autofocus) and then hides
        // it, which drops the focus to <body> while the user is typing:
        // take it back.
        if (Date.now() < searchTypingUntil) {
          setTimeout(function () {
            if (!(searchEscapedHash && searchEscapedHash === location.hash)) {
              reclaimSearchFocus(input);
            }
          }, 0);
          return;
        }
        if (!input.value.trim() && route() !== '/search') {
          box.classList.remove('is-open');
          input.tabIndex = -1;
        }
      });
      box.appendChild(btn);
      box.appendChild(input);
    }
    var input2 = box.querySelector('input');
    var btn2 = box.querySelector('.amb-search-btn');
    if (box.getAttribute('data-lang') !== lang()) {
      box.setAttribute('data-lang', lang());
      input2.placeholder = jt('Search', 'search');
      input2.setAttribute('aria-label', jt('Search', 'search'));
      btn2.setAttribute('aria-label', jt('Search', 'search'));
    }
    if (nav.nextElementSibling !== box) {
      nav.insertAdjacentElement('afterend', box);
    }
    var onSearch = route() === '/search';
    if (!onSearch) {
      searchEscapedHash = null;
    }
    // Back from the search page: the box still has the focus and the old text.
    if (!onSearch && searchFocused && document.activeElement === input2) {
      clearTimeout(box._ambTimer);
      box._ambTimer = null;
      searchTypingUntil = 0;
      input2.blur();
    }
    var dismissed = onSearch && searchEscapedHash === location.hash;
    if (onSearch && !dismissed && Date.now() < searchTypingUntil && document.activeElement !== input2) {
      reclaimSearchFocus(input2);
    }
    if (document.activeElement !== input2) {
      if (dismissed) {
        box.classList.remove('is-open');
        input2.tabIndex = -1;
      } else {
        var q = onSearch ? (hashParams().get('query') || '') : '';
        input2.value = q;
        box.classList.toggle('is-open', onSearch);
        input2.tabIndex = onSearch ? 0 : -1;
        // Arriving on the search page: type straight into the header box.
        if (onSearch && !searchFocused && !isPhone()) {
          var act = document.activeElement;
          if (!act || act === document.body || (act.closest && act.closest('.searchPage'))) {
            input2.focus({ preventScroll: true });
          }
        }
      }
    }
    searchFocused = onSearch && !dismissed;
  }

  var searchFocused = false;
  var searchTypingUntil = 0;
  var searchEscapedHash = null;

  /* "/" opens the header search from anywhere, as on most video sites. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) {
      return;
    }
    var a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) {
      return;
    }
    var b = document.querySelector('.amb-search-btn');
    if (b && b.offsetParent !== null && !document.querySelector('.dialogContainer .dialog.opened, dialog[open], .MuiDialog-root:not(.MuiModal-hidden), .MuiModal-root:not(.MuiModal-hidden), [role="dialog"][aria-modal="true"]:not([aria-hidden="true"])')) {
      e.preventDefault();
      if (!b.parentNode.classList.contains('is-open')) {
        b.click();
      } else {
        b.parentNode.querySelector('input').focus();
      }
    }
  });

  function reclaimSearchFocus(input) {
    var act = document.activeElement;
    if (act === input || !input.isConnected || input.offsetParent === null) {
      return;
    }
    if (act && act !== document.body && !(act.closest && act.closest('.searchPage'))) {
      return;
    }
    input.focus({ preventScroll: true });
    var end = input.value.length;
    try {
      input.setSelectionRange(end, end);
    } catch (e) { /* type=search may refuse */ }
  }

  function goSearch(q) {
    q = (q || '').trim();
    searchEscapedHash = null;
    var target = '#/search' + (q ? '?query=' + encodeURIComponent(q) : '');
    if (location.hash === target) {
      return;
    }
    if (route() === '/search') {
      // Query updates replace the current entry: no history per debounce.
      replaceHash(target);
    } else {
      location.hash = target;
    }
  }

  /* =======================================================================
     Home: spotlight
     ======================================================================= */

  var hero = {
    timer: null, node: null, slides: [], current: 0, trailerTimer: null,
    cleanupTimer: null, frame: null, onMessage: null,
    cfgRev: null, phone: false, top10Ids: null, mute: null,
    seg: null, rating: null, muted: true
  };
  var heroLoadGen = 0;
  var heroRetryTimer = null;
  var heroRetryAt = 0;
  var heroRetries = 0;

  function clearHeroRetry() {
    if (heroRetryTimer) {
      clearTimeout(heroRetryTimer);
      heroRetryTimer = null;
    }
  }

  function resetHeroRetry() {
    clearHeroRetry();
    heroRetryAt = 0;
    heroRetries = 0;
  }

  function scheduleHeroRetry(gen) {
    clearHeroRetry();
    heroRetries = Math.min(6, heroRetries + 1);
    var delay = Math.min(30000, 3000 * Math.pow(2, Math.min(heroRetries - 1, 4)));
    heroRetryAt = Date.now() + delay;
    heroRetryTimer = setTimeout(function () {
      heroRetryTimer = null;
      heroRetryAt = 0;
      if (gen !== heroLoadGen) {
        return;
      }
      schedule();
    }, delay);
  }

  function activeHomeTab() {
    var page = document.querySelector('.homePage:not(.hide)');
    if (!page || page.offsetParent === null) {
      return null;
    }
    var tab = page.querySelector('.tabContent.is-active') || page;
    var sections = tab.querySelector('.homeSectionsContainer');
    return sections ? { page: page, tab: tab, sections: sections } : null;
  }

  function stopTrailer() {
    clearTimeout(hero.trailerTimer);
    clearTimeout(hero.cleanupTimer);
    hero.trailerTimer = null;
    hero.cleanupTimer = null;
    if (hero.onMessage) {
      window.removeEventListener('message', hero.onMessage);
      hero.onMessage = null;
    }
    if (hero.frame) {
      var frame = hero.frame;
      hero.frame = null;
      try {
        ytCommand(frame, 'pauseVideo');
      } catch (e) { /* frame may be gone */ }
      try {
        frame.src = 'about:blank';
      } catch (e) { /* ignore */ }
      try {
        frame.remove();
      } catch (e) { /* ignore */ }
    }
    if (hero.node) {
      hero.node.querySelectorAll('.amb-hero-video').forEach(function (f) {
        try {
          ytCommand(f, 'pauseVideo');
          f.src = 'about:blank';
        } catch (e) { /* ignore */ }
        f.remove();
      });
      hero.node.classList.remove('has-trailer');
    }
    if (hero.slides) {
      hero.slides.forEach(function (s) {
        s.classList.remove('is-trailer');
      });
    }
  }

  function stopHero() {
    clearInterval(hero.timer);
    hero.timer = null;
    clearHeroRetry();
    heroRetryAt = 0;
    stopTrailer();
  }

  function onReducedMotionChange(e) {
    reducedMotion = !!(e && typeof e.matches === 'boolean' ? e.matches : (mqReduce && mqReduce.matches));
    root.classList.toggle('amb-reduced-motion', reducedMotion);
    if (reducedMotion) {
      stopHero();
    } else if (hero.node && hero.node.isConnected) {
      restartHero();
    }
  }

  if (mqReduce) {
    if (mqReduce.addEventListener) {
      mqReduce.addEventListener('change', onReducedMotionChange);
    } else if (mqReduce.addListener) {
      mqReduce.addListener(onReducedMotionChange);
    }
  }

  function ensureHome() {
    var ctx = activeHomeTab();
    if (!ctx || !api() || hashParams().get('tab') === '1') {
      stopHero();
      return;
    }
    var rev = String(cfgRev);
    var heroHere = cfg.ShowHero && !(isPhone() && !cfg.HeroOnPhone);
    var existingHero = ctx.tab.querySelector('.amb-hero');
    if (!heroHere) {
      if (existingHero) {
        stopHero();
        heroLoadGen++;
        existingHero.remove();
        hero.node = null;
        hero.slides = [];
        hero.current = 0;
      }
      ctx.page.classList.remove('amb-with-hero');
      heroRetries = 0;
    } else {
      if (existingHero && existingHero.getAttribute('data-cfg-rev') !== rev) {
        stopHero();
        heroLoadGen++;
        existingHero.remove();
        hero.node = null;
        hero.slides = [];
        hero.current = 0;
        existingHero = null;
      }
      if (!existingHero) {
        if (heroRetryAt > Date.now()) {
          // A failed load already scheduled a retry with backoff.
        } else {
          var node = el('section', 'amb-hero amb-skeleton');
          node.setAttribute('data-cfg-rev', rev);
          node.setAttribute('aria-roledescription', 'carousel');
          node.setAttribute('aria-label', jt('Featured', 'featured'));
          ctx.sections.parentNode.insertBefore(node, ctx.sections);
          ctx.page.classList.add('amb-with-hero');
          loadHero(node);
        }
      } else {
        ctx.page.classList.add('amb-with-hero');
      }
    }
    var top10Row = ctx.tab.querySelector('.amb-top10');
    if (!cfg.ShowTop10) {
      if (top10Row) {
        top10Row.remove();
      }
    } else {
      if (top10Row && top10Row.getAttribute('data-cfg-rev') !== rev) {
        top10Row.remove();
        top10Row = null;
      }
      if (!top10Row) {
        var row = el('section', 'amb-top10');
        row.setAttribute('data-cfg-rev', rev);
        row.hidden = true;
        ctx.sections.parentNode.insertBefore(row, ctx.sections);
        loadTop10(row);
      }
    }
    if (hero.node && hero.node.isConnected) {
      if (hero.phone !== isPhone()) {
        showSlide(hero.current);
      }
      if (!hero.timer && hero.slides.length > 1 && !hero.node.classList.contains('is-paused') && !reducedMotion) {
        restartHero();
      }
    }
  }

  function heroQuery() {
    var q = {
      IncludeItemTypes: 'Movie,Series',
      Recursive: true,
      Limit: Math.max(1, Math.min(20, cfg.HeroItemCount | 0 || 8)),
      ImageTypes: 'Backdrop',
      HasOverview: true,
      Fields: 'Overview,Genres,OfficialRating,CommunityRating,RunTimeTicks,ProductionYear,ChildCount,UserData,RemoteTrailers,DateCreated',
      EnableImageTypes: 'Backdrop,Logo,Primary,Thumb',
      EnableTotalRecordCount: false
    };
    if (cfg.HeroSource === 'Random') {
      q.SortBy = 'Random';
    } else if (cfg.HeroSource === 'Unwatched') {
      q.SortBy = 'Random';
      q.IsPlayed = false;
    } else {
      q.SortBy = 'DateCreated,SortName';
      q.SortOrder = 'Descending';
    }
    return q;
  }

  function loadHero(node) {
    var client = api();
    if (!client) {
      return;
    }
    var gen = ++heroLoadGen;
    var uk = userKey();
    client.getItems(client.getCurrentUserId(), heroQuery()).then(function (res) {
      // A newer load, a user switch or a detached node wins: never render
      // stale slides into the page.
      if (gen !== heroLoadGen || !node.isConnected || userKey() !== uk) {
        return;
      }
      resetHeroRetry();
      var items = ((res && res.Items) || []).filter(function (it) {
        // Thumbs down: never put forward.
        return !(it.UserData && it.UserData.Likes === false);
      });
      if (!items.length) {
        node.remove();
        if (hero.node === node) {
          hero.node = null;
          hero.slides = [];
          hero.current = 0;
        }
        var ctx = activeHomeTab();
        if (ctx) {
          ctx.page.classList.remove('amb-with-hero');
        }
        return;
      }
      node.classList.remove('amb-skeleton');
      renderHero(node, items, gen);
    }).catch(function () {
      if (gen !== heroLoadGen || !node.isConnected || userKey() !== uk) {
        return;
      }
      stopHero();
      node.remove();
      if (hero.node === node) {
        hero.node = null;
        hero.slides = [];
        hero.current = 0;
      }
      var ctx = activeHomeTab();
      if (ctx) {
        ctx.page.classList.remove('amb-with-hero');
      }
      scheduleHeroRetry(gen);
    });
  }

  function youtubeId(item) {
    var list = item.RemoteTrailers || [];
    for (var i = 0; i < list.length; i++) {
      var m = /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/.exec(list[i].Url || '');
      if (m) {
        return m[1];
      }
    }
    return null;
  }

  function trailersAllowed() {
    return cfg.HeroTrailers && !isTv() && !isPhone() && !reducedMotion && finePointer
      && !(navigator.connection && navigator.connection.saveData);
  }

  /* StreamFlix style badge row: type chip, TOP 10 chip and today's rank. */
  function rankLabel(n) {
    return t('nfdRank', String(n));
  }

  function paintHeroBadges(node, item) {
    if (!node) {
      return;
    }
    node.textContent = '';
    node.appendChild(el('span', 'amb-badge-type', item.Type === 'Series' ? t('typeSeries') : t('typeFilm')));
    var ids = hero.top10Ids || [];
    var rank = ids.indexOf(item.Id);
    if (rank >= 0) {
      node.appendChild(el('span', 'amb-badge-top', 'TOP 10'));
      node.appendChild(el('span', 'amb-badge-rank', rankLabel(rank + 1)));
    }
  }

  function refreshHeroBadges() {
    Array.prototype.forEach.call(document.querySelectorAll('.amb-hero-badges'), function (n) {
      var slide = n.closest('.amb-hero-slide');
      if (slide && slide._item) {
        paintHeroBadges(n, slide._item);
      }
    });
  }

  function renderHero(node, items, gen) {
    if (gen != null && gen !== heroLoadGen) {
      return;
    }
    if (!node || !node.isConnected) {
      return;
    }
    stopHero();
    // Same titles, new order on every visit: the newest title is not
    // always the one on top.
    items = items.slice();
    for (var k = items.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var tmp = items[k];
      items[k] = items[j];
      items[j] = tmp;
    }
    hero.node = node;
    hero.slides = [];
    hero.current = 0;
    hero.muted = true;
    hero.mute = null;
    hero.seg = null;
    hero.rating = null;
    items.forEach(function (item) {
      var s = el('div', 'amb-hero-slide');
      s.setAttribute('role', 'group');
      s.setAttribute('aria-label', item.Name);
      var bg = el('div', 'amb-hero-bg');
      s._bg = backdropOf(item, 1920);
      s._poster = imageUrl(item.Id, 'Primary', item.ImageTags && item.ImageTags.Primary, 720);
      s.appendChild(bg);
      s.appendChild(el('div', 'amb-hero-shade'));

      var body = el('div', 'amb-hero-body');
      var badges = el('div', 'amb-hero-badges');
      badges.setAttribute('data-id', item.Id);
      body.appendChild(badges);
      paintHeroBadges(badges, item);
      var titleNode = el('h2', 'amb-hero-title', item.Name);
      var logoUrl = logoOf(item, 800);
      if (logoUrl) {
        // Real title art first, like every streaming service; the text title
        // stays for screen readers and comes back if the image fails.
        var logoImg = el('img', 'amb-hero-logo');
        logoImg.alt = '';
        logoImg.decoding = 'async';
        logoImg.src = logoUrl;
        titleNode.classList.add('amb-sr');
        logoImg.addEventListener('error', function () {
          logoImg.remove();
          titleNode.classList.remove('amb-sr');
        });
        body.appendChild(logoImg);
      }
      body.appendChild(titleNode);
      body.appendChild(metaLine(item, { genres: true }));
      if (item.Genres && item.Genres.length) {
        // Phones: "Drama \u2022 Thriller" under the poster, like the app.
        body.appendChild(el('div', 'amb-hero-genres', item.Genres.slice(0, 3).join(' \u2022 ')));
      }
      body.appendChild(el('p', 'amb-hero-overview', item.Overview || ''));

      var userData = item.UserData || {};
      if (userData.PlaybackPositionTicks > 0 && item.RunTimeTicks) {
        var pos = el('div', 'amb-hero-progress');
        var track = el('div', 'amb-hero-progress-track');
        var fill = el('div', 'amb-hero-progress-fill');
        fill.style.width = Math.min(100, Math.max(1, userData.PlaybackPositionTicks / item.RunTimeTicks * 100)) + '%';
        track.appendChild(fill);
        pos.appendChild(track);
        var minsLeft = Math.max(1, Math.round((item.RunTimeTicks - userData.PlaybackPositionTicks) / 600000000));
        pos.appendChild(el('span', 'amb-hero-left', t('left', minsLeft + ' ' + t('min'))));
        body.appendChild(pos);
      }

      var actions = el('div', 'amb-hero-actions');
      var resumable = item.UserData && item.UserData.PlaybackPositionTicks > 0;
      var play = el('button', 'amb-btn amb-btn-primary focusable');
      play.type = 'button';
      play.appendChild(icon('play_arrow'));
      play.appendChild(document.createTextNode(resumable ? jt('Resume', 'resume') : jt('Play', 'play')));
      play.addEventListener('click', function () {
        playVia(item);
      });
      var info = el('a', 'amb-btn amb-btn-ghost focusable');
      info.href = detailsHref(item);
      info.appendChild(icon('info_outline'));
      info.appendChild(document.createTextNode(jt('More', 'more')));
      actions.appendChild(play);
      actions.appendChild(info);
      if (cfg.MyListButton !== false) {
        actions.appendChild(myListButton(item, 'amb-btn amb-hero-round focusable', false));
      }
      body.appendChild(actions);
      s.appendChild(body);

      s._item = item;
      s._yt = youtubeId(item);
      node.appendChild(s);
      hero.slides.push(s);
    });

    var side = el('div', 'amb-hero-side');
    var mute = el('button', 'amb-icon-btn amb-hero-mute');
    mute.type = 'button';
    // Fixed toggle label ("Mute"), aria-pressed reflects whether it is muted.
    mute.setAttribute('aria-label', t('unmute'));
    mute.setAttribute('aria-pressed', 'true');
    mute.appendChild(icon('volume_off'));
    mute.addEventListener('click', function () {
      hero.muted = !hero.muted;
      var m = hero.muted;
      mute.setAttribute('aria-pressed', m ? 'true' : 'false');
      mute.querySelector('.material-icons').className = 'material-icons ' + (m ? 'volume_off' : 'volume_up');
      var frame = hero.frame || node.querySelector('.amb-hero-slide.is-active iframe');
      ytCommand(frame, m ? 'mute' : 'unMute');
    });
    side.appendChild(mute);
    hero.mute = mute;
    var rating = el('span', 'nf-maturity');
    side.appendChild(rating);
    hero.rating = rating;

    node.appendChild(side);

    if (items.length > 1 && !isPhone()) {
      var nav = el('div', 'amb-hero-nav');
      var prev = el('button', 'amb-hero-arrow');
      prev.type = 'button';
      prev.setAttribute('aria-label', t('prev'));
      prev.appendChild(icon('chevron_left'));
      prev.addEventListener('click', function () {
        showSlide(hero.current - 1);
        restartHero();
      });
      var seg = el('div', 'amb-hero-seg');
      items.forEach(function () {
        seg.appendChild(el('span'));
      });
      var next = el('button', 'amb-hero-arrow');
      next.type = 'button';
      next.setAttribute('aria-label', t('next'));
      next.appendChild(icon('chevron_right'));
      next.addEventListener('click', function () {
        showSlide(hero.current + 1);
        restartHero();
      });
      nav.appendChild(prev);
      nav.appendChild(seg);
      nav.appendChild(next);
      node.appendChild(nav);
      hero.seg = seg;
    }

    node.addEventListener('mouseenter', function () {
      node.classList.add('is-paused');
      stopHero();
    });
    node.addEventListener('mouseleave', function () {
      if (node.contains(document.activeElement) && isTv()) {
        return;
      }
      node.classList.remove('is-paused');
      restartHero();
    });
    // Remote or keyboard focus inside the spotlight holds the slide.
    node.addEventListener('focusin', function () {
      node.classList.add('is-paused');
      stopHero();
    });
    node.addEventListener('focusout', function (e) {
      if (e.relatedTarget && node.contains(e.relatedTarget)) {
        return;
      }
      node.classList.remove('is-paused');
      restartHero();
    });
    showSlide(0);
    restartHero();

    // TV remotes: the web client focused the first row before the spotlight
    // existed; start on the spotlight's Play button instead.
    if (isTv()) {
      var act = document.activeElement;
      if (!act || act === document.body || (act.closest && act.closest('.homeSectionsContainer'))) {
        var first = node.querySelector('.amb-hero-slide.is-active .amb-btn-primary');
        if (first) {
          first.focus({ preventScroll: true });
          var scroller = node.closest('.scrollY') || document.scrollingElement;
          if (scroller) {
            scroller.scrollTop = 0;
          }
          window.scrollTo(0, 0);
        }
      }
    }
  }

  function ytCommand(frame, func) {
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: [] }), '*');
    }
  }

  function showSlide(i) {
    var slides = hero.slides;
    if (!slides.length) {
      return;
    }
    var focused = document.activeElement;
    var focusIndex = -1;
    if (focused && hero.node && hero.node.contains(focused)) {
      focusIndex = Array.prototype.indexOf.call(focused.parentNode.children, focused);
    }
    hero.current = (i + slides.length) % slides.length;
    hero.phone = isPhone();
    stopTrailer();
    slides.forEach(function (s, k) {
      var active = k === hero.current;
      var next = k === (hero.current + 1) % slides.length;
      if (active || next) {
        // Phones show the poster (a card, like the app), larger screens the backdrop.
        var src = hero.phone ? (s._poster || s._bg) : (s._bg || s._poster);
        if (src && s._src !== src) {
          s._src = src;
          s.querySelector('.amb-hero-bg').style.backgroundImage = 'url("' + src + '")';
        }
      }
      s.classList.toggle('is-active', active);
      s.setAttribute('aria-hidden', active ? 'false' : 'true');
      s.querySelectorAll('a,button').forEach(function (b) {
        b.tabIndex = active ? 0 : -1;
        // The TV focus manager only walks elements with this class.
        b.classList.toggle('focusable', active);
      });
      if (!active) {
        var f = s.querySelector('iframe');
        if (f) {
          f.remove();
        }
        s.classList.remove('is-trailer');
      }
    });
    var slide = slides[hero.current];
    if (hero.rating) {
      hero.rating.textContent = slide._item.OfficialRating || '';
      hero.rating.hidden = !slide._item.OfficialRating;
    }
    if (focusIndex >= 0 && focused.closest('.amb-hero-actions')) {
      var target = slide.querySelector('.amb-hero-actions').children[focusIndex];
      if (target) {
        target.focus({ preventScroll: true });
      }
    }
    if (hero.node) {
      hero.node.classList.remove('has-trailer');
    }
    if (hero.seg) {
      Array.prototype.forEach.call(hero.seg.children, function (d, k) {
        d.classList.toggle('is-on', k === hero.current);
      });
    }
    if (slide._yt && trailersAllowed() && !reducedMotion && hero.node && !hero.node.classList.contains('is-paused')) {
      hero.trailerTimer = setTimeout(function () {
        startTrailer(slide);
      }, 3000);
    }
  }

  function startTrailer(slide) {
    if (!slide || !slide.classList.contains('is-active') || !hero.node || !hero.node.isConnected
      || document.hidden || !trailersAllowed() || reducedMotion || hero.node.classList.contains('has-trailer')) {
      return;
    }
    if (hero.node.classList.contains('is-paused')) {
      return;
    }
    stopTrailer();
    var muted = hero.muted !== false;
    var f = el('iframe', 'amb-hero-video');
    f.title = slide._item.Name;
    f.allow = 'autoplay; encrypted-media';
    f.setAttribute('tabindex', '-1');
    f.setAttribute('aria-hidden', 'true');
    f.referrerPolicy = 'no-referrer';
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.src = 'https://www.youtube-nocookie.com/embed/' + slide._yt
      + '?autoplay=1&mute=' + (muted ? 1 : 0) + '&controls=0&playsinline=1&loop=1&playlist=' + slide._yt
      + '&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
    hero.frame = f;
    // Only reveal the video once YouTube reports it is really playing:
    // an error page, an age gate or a "confirm you're not a bot" screen
    // must never replace the artwork.
    f.addEventListener('load', function () {
      if (f.contentWindow && hero.frame === f) {
        f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'jellyflix' }), '*');
      }
    });
    var onMessage = function (e) {
      if (e.source !== f.contentWindow) {
        return;
      }
      var host = '';
      try {
        host = new URL(e.origin).hostname;
      } catch (err) {
        return;
      }
      if (!/youtube(-nocookie)?\.com$/.test(host)) {
        return;
      }
      var data;
      try {
        data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      } catch (err) {
        return;
      }
      // Reveal after ~3 s of real playback: by then YouTube has faded out
      // its title bar and start-up controls.
      var info = data && data.info;
      var playing = info && typeof info === 'object' && info.currentTime > 2.8;
      if (playing && f.isConnected && hero.frame === f) {
        slide.classList.add('is-trailer');
        hero.node.classList.add('has-trailer');
        window.removeEventListener('message', onMessage);
        if (hero.onMessage === onMessage) {
          hero.onMessage = null;
        }
      }
    };
    hero.onMessage = onMessage;
    window.addEventListener('message', onMessage);
    hero.cleanupTimer = setTimeout(function () {
      // No playback after 12 s: drop the frame, keep the artwork, resume rotation.
      if (hero.frame === f && !slide.classList.contains('is-trailer')) {
        stopTrailer();
        if (slide.classList.contains('is-active') && hero.node && hero.node.isConnected) {
          restartHero();
        }
      }
    }, 12000);
    slide.insertBefore(f, slide.querySelector('.amb-hero-shade'));
    // Let the trailer play: hold the carousel for 40 s, then move on.
    clearInterval(hero.timer);
    hero.timer = null;
    clearTimeout(hero.trailerTimer);
    hero.trailerTimer = setTimeout(function () {
      if (!reducedMotion && hero.node && hero.node.isConnected
        && !hero.node.classList.contains('is-paused')) {
        showSlide(hero.current + 1);
        restartHero();
      }
    }, 40000);
  }

  function restartHero() {
    clearInterval(hero.timer);
    hero.timer = null;
    if (!hero.node || !hero.node.isConnected) {
      return;
    }
    // Phones keep one billboard, as the app does: no auto-advance.
    // Reduced motion, the mouse or the focus on the billboard stop it too.
    if (isPhone() || reducedMotion || hero.node.classList.contains('is-paused')
      || hero.node.classList.contains('has-trailer')) {
      return;
    }
    if (hero.slides.length > 1) {
      hero.timer = setInterval(function () {
        if (!hero.node || !hero.node.isConnected) {
          stopHero();
          return;
        }
        if (reducedMotion || hero.node.classList.contains('is-paused')
          || hero.node.classList.contains('has-trailer')) {
          return;
        }
        if (!document.hidden) {
          showSlide(hero.current + 1);
        }
      }, Math.max(4, cfg.HeroIntervalSeconds | 0 || 9) * 1000);
    }
  }

  /* =======================================================================
     Home: Top 10
     ======================================================================= */

  /* Small "watched" badge for our own cards (home rows, Top 10). */
  function played() {
    var b = el('span', 'amb-played');
    b.setAttribute('aria-hidden', 'true');
    b.appendChild(icon('check'));
    return b;
  }

  /* Top 10 titles: this week's TMDb trends found in the library (server
     side, cached), in trend order, topped up with the most played titles.
     The ids are fetched with the user's token, so access rules apply. */
  function top10Items() {
    var client = api();
    var uid = client.getCurrentUserId();
    var base = {
      IncludeItemTypes: 'Movie,Series',
      Recursive: true,
      ImageTypes: 'Primary',
      Fields: 'PrimaryImageAspectRatio',
      EnableImageTypes: 'Primary',
      EnableTotalRecordCount: false
    };
    var local = function (n) {
      return client.getItems(uid, Object.assign({ Limit: n, SortBy: 'PlayCount,CommunityRating,SortName', SortOrder: 'Descending' }, base))
        .then(function (r) {
          return (r && r.Items) || [];
        });
    };
    if (cfg.Top10Source !== 'Trending') {
      return local(10);
    }
    return client.getJSON(client.getUrl('Jellyflix/Top10')).then(function (ids) {
      ids = Array.isArray(ids) ? ids : [];
      if (!ids.length) {
        return [];
      }
      return client.getItems(uid, Object.assign({ Ids: ids.join(',') }, base)).then(function (r) {
        var byId = {};
        ((r && r.Items) || []).forEach(function (it) {
          byId[it.Id] = it;
        });
        return ids.map(function (id) {
          return byId[id];
        }).filter(Boolean).slice(0, 10);
      });
    }).catch(function () {
      return [];
    }).then(function (trend) {
      if (trend.length >= 10) {
        return trend;
      }
      return local(30).then(function (more) {
        var seen = {};
        trend.forEach(function (it) {
          seen[it.Id] = 1;
        });
        return trend.concat(more.filter(function (it) {
          return !seen[it.Id];
        })).slice(0, 10);
      });
    });
  }

  /* Shared by the billboard, the Top 10 row and the details page, so a title
     has the same rank everywhere. Kept ten minutes. */
  var top10Cache = null;
  function top10() {
    var uk = userKey();
    if (!top10Cache || top10Cache.key !== uk || Date.now() - top10Cache.at > 600000) {
      var entry = { key: uk, at: Date.now(), p: top10Items() };
      top10Cache = entry;
      entry.p.catch(function () {
        if (top10Cache === entry) {
          top10Cache = null;
        }
      });
    }
    return top10Cache.p;
  }

  function top10Ids() {
    if (!cfg.ShowTop10 || !api()) {
      return Promise.resolve([]);
    }
    return top10().then(function (list) {
      return list.length < 5 ? [] : list.map(function (it) {
        return it.Id;
      });
    });
  }

  function loadTop10(row) {
    var uk = userKey();
    var rev = String(cfgRev);
    top10().then(function (items) {
      if (!row.isConnected || userKey() !== uk || row.getAttribute('data-cfg-rev') !== rev) {
        return;
      }
      items = items || [];
      if (items.length < 5) {
        // Stays hidden: removing it would only make the next pass add it again.
        row.classList.add('is-empty');
        return;
      }
      row.appendChild(el('h2', 'amb-top10-title', brandName() ? t('top10', brandName()) : t('top10Plain')));
      var track = el('div', 'amb-top10-track');
      items.forEach(function (item, i) {
        var a = el('a', 'amb-top10-item focusable');
        a.href = detailsHref(item);
        a.setAttribute('aria-label', (i + 1) + '. ' + item.Name);
        a.setAttribute('data-id', item.Id);
        a._item = item;
        a.appendChild(el('span', 'amb-top10-num', String(i + 1)));
        var poster = el('span', 'amb-top10-poster');
        var url = imageUrl(item.Id, 'Primary', item.ImageTags && item.ImageTags.Primary, 300);
        if (url) {
          poster.style.backgroundImage = 'url("' + url + '")';
        }
        if (item.UserData && item.UserData.Played) {
          poster.appendChild(played());
        }
        a.appendChild(poster);
        track.appendChild(a);
      });
      row.appendChild(track);
      hero.top10Ids = items.map(function (it) {
        return it.Id;
      });
      refreshHeroBadges();
      row.classList.remove('is-empty');
      row.hidden = false;
    }).catch(function () {
      // Keep the hidden row and ask again later, less and less often.
      var tries = (row._ambTries || 0) + 1;
      row._ambTries = tries;
      row.classList.add('is-empty');
      setTimeout(function () {
        if (row.isConnected && userKey() === uk) {
          loadTop10(row);
        }
      }, Math.min(300000, 5000 * Math.pow(2, tries - 1)));
    });
  }

  /* =======================================================================
     Cards: unwatched dot, time left on Continue Watching
     ======================================================================= */

  var pendingLeft = new Set();
  var leftTimer = null;
  var cardsDirty = true;
  var lastCardsScope = null;

  function decorateCards() {
    var scope = document.querySelector('.page:not(.hide)');
    if (!scope) {
      cardsDirty = true;
      return;
    }
    if (!cardsDirty && scope === lastCardsScope) {
      return;
    }
    cardsDirty = false;
    lastCardsScope = scope;
    // One progress-bar query per pass; each bar maps back to its card.
    var progressCards = new Set();
    scope.querySelectorAll('.itemProgressBar, .cardProgressBar').forEach(function (pb) {
      var c = pb.closest && pb.closest('.card');
      if (c) {
        progressCards.add(c);
      }
    });
    if (cfg.UnwatchedDots) {
      scope.querySelectorAll('.card[data-type="Movie"]:not(.amb-dec), .card[data-type="Episode"]:not(.amb-dec)').forEach(function (card) {
        card.classList.add('amb-dec');
        card.setAttribute('data-amb-card', 'seen');
        var ps = card.querySelector('[is="emby-playstatebutton"]');
        if (ps && ps.getAttribute('data-played') === 'false' && !progressCards.has(card) && !card.closest('.amb-login-card')) {
          var scal = card.querySelector('.cardScalable');
          if (scal && !scal.querySelector('.amb-unwatched-dot')) {
            scal.appendChild(el('span', 'amb-unwatched-dot'));
          }
        }
      });
    }
    progressCards.forEach(function (card) {
      if (!card.classList.contains('amb-left')) {
        card.classList.add('amb-left');
        card.classList.remove('amb-noleft');
      }
      card.setAttribute('data-amb-card', 'progress');
      var id = card.getAttribute('data-id');
      if (id && card._ambLeftId !== id && !card.querySelector('.amb-time-left')) {
        card._ambLeftId = id;
        pendingLeft.add(id);
      }
    });
    // Cards without progress are marked too, so they are not rescanned on
    // every DOM mutation.
    scope.querySelectorAll('.card:not(.amb-left):not(.amb-noleft)').forEach(function (card) {
      card.classList.add('amb-noleft');
      if (!card.hasAttribute('data-amb-card')) {
        card.setAttribute('data-amb-card', 'none');
      }
    });
    if (pendingLeft.size && !leftTimer) {
      leftTimer = setTimeout(flushLeft, 120);
    }
  }

  /* Watched state changed from a hover card or an episode list. */
  document.addEventListener('jellyflix:played', function (e) {
    var d = e.detail || {};
    document.querySelectorAll('.card[data-id="' + d.id + '"]').forEach(function (card) {
      var dot = card.querySelector('.amb-unwatched-dot');
      if (d.played && dot) {
        dot.remove();
      } else if (!d.played && !dot && cfg.UnwatchedDots && card.matches('.nf-card[data-type="Movie"], .nf-card[data-type="Episode"]')
        && !card.querySelector('.nf-progress')) {
        card.querySelector('.cardScalable').appendChild(el('span', 'amb-unwatched-dot'));
      }
    });
  });

  function flushLeft() {
    leftTimer = null;
    var ids = Array.from(pendingLeft);
    pendingLeft.clear();
    var client = api();
    if (!client || !ids.length) {
      return;
    }
    client.getItems(client.getCurrentUserId(), { Ids: ids.join(','), Fields: 'UserData', EnableImageTypes: 'Primary', EnableTotalRecordCount: false }).then(function (res) {
      ((res && res.Items) || []).forEach(function (item) {
        var ud = item.UserData || {};
        if (!item.RunTimeTicks || !ud.PlaybackPositionTicks) {
          return;
        }
        var left = duration(item.RunTimeTicks - ud.PlaybackPositionTicks);
        if (!left) {
          return;
        }
        document.querySelectorAll('.card.amb-left[data-id="' + item.Id + '"]').forEach(function (card) {
          if (card.querySelector('.amb-time-left')) {
            return;
          }
          var texts = card.querySelectorAll('.cardText');
          var host = texts[texts.length - 1];
          if (host) {
            var span = el('div', 'cardText cardText-secondary amb-time-left', t('left', left));
            host.insertAdjacentElement('afterend', span);
          }
        });
      });
    }).catch(function () {
      /* decoration only */
    });
  }

  /* =======================================================================
     Details page
     ======================================================================= */

  var detailsLoadGen = 0;
  var detailsBackoff = { key: '', fails: 0, until: 0 };

  function ensureDetails() {
    if (route() !== '/details') {
      return;
    }
    var page = document.querySelector('.itemDetailPage:not(.hide)');
    var client = api();
    var id = hashParams().get('id');
    if (!page || !client || !id) {
      return;
    }
    labelPlayButtons(page);
    if (page.getAttribute('data-amb-id') === id) {
      // The web client re-renders parts of the page after load: put our
      // nodes back if they were dropped.
      if (page._amb && page._amb.id === id) {
        placeDetailExtras(page, page._amb);
      }
      return;
    }
    var uk = userKey();
    var dkey = uk + '|' + id;
    if (detailsBackoff.key === dkey && Date.now() < detailsBackoff.until) {
      return;
    }
    if (detailsBackoff.key !== dkey) {
      detailsBackoff = { key: dkey, fails: 0, until: 0 };
    }
    page.setAttribute('data-amb-id', id);
    page.classList.remove('amb-has-logo', 'amb-has-parent-logo');
    page.querySelectorAll('.amb-detail-logo, .amb-detail-chips').forEach(function (n) {
      n.remove();
    });
    var gen = ++detailsLoadGen;
    var req;
    try {
      req = getItem(id);
    } catch (e) {
      req = Promise.reject(e);
    }
    Promise.resolve(req).then(function (item) {
      if (gen !== detailsLoadGen || userKey() !== uk || !page.isConnected || page.getAttribute('data-amb-id') !== id) {
        return;
      }
      if (detailsBackoff.key === dkey) {
        detailsBackoff = { key: '', fails: 0, until: 0 };
      }
      var band = page.querySelector('.itemBackdrop');
      if (band && getComputedStyle(band).backgroundImage === 'none') {
        var url = backdropOf(item, 1920)
          || (isTv() && item.Type === 'Episode' ? imageUrl(item.Id, 'Primary', item.ImageTags && item.ImageTags.Primary, 1920) : null);
        if (url) {
          band.style.backgroundImage = 'url("' + url + '")';
        }
      }
      page._amb = {
        id: id,
        logo: item.Type !== 'Episode' && item.Type !== 'Person' ? logoOf(item, 960) : null,
        name: item.Name,
        // Seasons inherit the series logo: keep their own "Season 1" title.
        logoClass: item.Type === 'Season' ? 'amb-has-parent-logo' : 'amb-has-logo',
        chips: qualityChips(item)
      };
      placeDetailExtras(page, page._amb);
      smartPlayLabel(page, item);
    }).catch(function () {
      if (gen !== detailsLoadGen || userKey() !== uk || page.getAttribute('data-amb-id') !== id) {
        return;
      }
      // Let the stock page show and retry with backoff instead of staying
      // stuck on data-amb-id forever.
      page.removeAttribute('data-amb-id');
      var fails = detailsBackoff.key === dkey ? detailsBackoff.fails : 0;
      fails++;
      var delay = Math.min(30000, 2000 * Math.pow(2, Math.min(fails - 1, 4)));
      detailsBackoff = { key: dkey, fails: fails, until: Date.now() + delay };
      schedule();
      setTimeout(function () {
        if (detailsBackoff.key !== dkey || Date.now() < detailsBackoff.until) {
          return;
        }
        detailsBackoff.until = 0;
        schedule();
      }, delay);
    });
  }

  function placeDetailExtras(page, st) {
    var name = page.querySelector('.detailRibbon .nameContainer') || page.querySelector('.nameContainer');
    if (st.logo && name && !name.querySelector('.amb-detail-logo')) {
      var img = el('img', 'amb-detail-logo');
      img.alt = st.name;
      img.src = st.logo;
      img.addEventListener('load', function () {
        page.classList.add(st.logoClass || 'amb-has-logo');
      });
      img.addEventListener('error', function () {
        st.logo = null;
        img.remove();
        page.classList.remove('amb-has-logo', 'amb-has-parent-logo');
      });
      name.insertBefore(img, name.firstChild);
    }
    var misc = page.querySelector('.detailRibbon .itemMiscInfo-primary') || page.querySelector('.itemMiscInfo-primary');
    if (st.chips && misc && !page.querySelector('.amb-detail-chips')) {
      misc.insertAdjacentElement('afterend', st.chips.cloneNode(true));
    }
  }

  function qualityChips(item) {
    var src = item.MediaSources && item.MediaSources[0];
    if (!src || !src.MediaStreams) {
      return null;
    }
    var v = src.MediaStreams.filter(function (s) {
      return s.Type === 'Video';
    })[0];
    var a = src.MediaStreams.filter(function (s) {
      return s.Type === 'Audio';
    });
    var out = [];
    if (v) {
      var w = v.Width || 0;
      out.push(w >= 3200 ? '4K' : w >= 1900 ? 'HD' : w >= 1200 ? '720p' : 'SD');
      if (v.VideoRangeType && /DOVI/i.test(v.VideoRangeType)) {
        out.push('DOLBY VISION');
      } else if (v.VideoRange === 'HDR') {
        out.push('HDR');
      }
    }
    var best = a.reduce(function (m, s) {
      return (s.Channels || 0) > (m.Channels || 0) ? s : m;
    }, {});
    if (a.some(function (s) {
      return /atmos/i.test((s.Profile || '') + (s.DisplayTitle || ''));
    })) {
      out.push('ATMOS');
    } else if (best.Channels >= 8) {
      out.push('7.1');
    } else if (best.Channels >= 6) {
      out.push('5.1');
    }
    if (src.MediaStreams.some(function (s) {
      return s.Type === 'Subtitle';
    })) {
      out.push('CC');
    }
    if (!out.length) {
      return null;
    }
    var box = el('div', 'amb-detail-chips');
    out.forEach(function (c) {
      box.appendChild(el('span', 'amb-chip', c));
    });
    return box;
  }

  function labelPlayButtons(page) {
    // The web client reuses one details page for every item: reset the
    // label when the item changes, or a series' "Play S2:E2" sticks to a film.
    var id = hashParams().get('id') || '';
    page.querySelectorAll('.mainDetailButtons .btnPlay, .mainDetailButtons .btnResume').forEach(function (b) {
      var text = b.classList.contains('btnResume') ? jt('Resume', 'resume') : jt('Play', 'play');
      var lbl = b.querySelector('.amb-label');
      if (lbl && lbl.getAttribute('data-for') === id) {
        return;
      }
      if (!lbl) {
        lbl = el('span', 'amb-label');
        (b.querySelector('.detailButton-content') || b).appendChild(lbl);
      }
      lbl.setAttribute('data-for', id);
      lbl.textContent = text;
    });
  }

  function setPlayLabel(page, text) {
    page.querySelectorAll('.mainDetailButtons .btnPlay .amb-label, .mainDetailButtons .btnResume .amb-label').forEach(function (lbl) {
      lbl.textContent = text;
    });
  }

  function smartPlayLabel(page, item) {
    if (item.Type !== 'Series') {
      // The web client's Play button resumes a started title: say so.
      if (item.Type === 'Movie' || item.Type === 'Episode' || item.Type === 'Video') {
        var ud = item.UserData || {};
        setPlayLabel(page, ud.PlaybackPositionTicks > 0 ? jt('Resume', 'resume') : jt('Play', 'play'));
      }
      return;
    }
    var client = api();
    client.getJSON(client.getUrl('Shows/NextUp', {
      SeriesId: item.Id,
      UserId: client.getCurrentUserId(),
      Limit: 1,
      EnableTotalRecordCount: false,
      DisableFirstEpisode: false
    })).then(function (res) {
      var ep = res && res.Items && res.Items[0];
      if (page.getAttribute('data-amb-id') !== item.Id) {
        return;
      }
      if (!ep) {
        /* Nothing left (all watched): back to the plain label. */
        setPlayLabel(page, jt('Play', 'play'));
        return;
      }
      var code = 'S' + (ep.ParentIndexNumber || 1) + ':' + t('episode', ep.IndexNumber || 1);
      var started = ep.UserData && ep.UserData.PlaybackPositionTicks > 0;
      setPlayLabel(page, (started ? jt('Resume', 'resume') : jt('Play', 'play')) + ' ' + code);
    }).catch(function () {
      /* keep the plain label */
    });
  }

  /* =======================================================================
     Sign-in page
     ======================================================================= */

  var loginBg = null;
  var loginTiles = null;
  var loginTilesObserver = null;

  function ensureLogin() {
    var page = document.querySelector('#loginPage:not(.hide)');
    if (!page) {
      if (loginTilesObserver) {
        loginTilesObserver.disconnect();
        loginTilesObserver = null;
        loginTiles = null;
      }
      if (loginBg) {
        loginBg.remove();
        loginBg = null;
      }
      return;
    }
    var card = page.firstElementChild;
    if (card && !card.classList.contains('amb-login-card')) {
      card.classList.add('amb-login-card');
    }
    var visual = page.querySelector('.visualLoginForm');
    // Account tiles stay off unless the admin opts in: by default the page
    // always shows the username/password form.
    if (!cfg.ShowProfilePicker && visual && !visual.classList.contains('hide')) {
      var manual = page.querySelector('.btnManual');
      if (manual) {
        manual.click();
      }
    }
    document.body.classList.toggle('amb-no-profiles', !cfg.ShowProfilePicker);
    if (card) {
      var showTiles = function () {
        card.classList.toggle('amb-login-profiles', !!(visual && !visual.classList.contains('hide')));
      };
      showTiles();
      // Picking a tile or going back only flips a class on the form, which the
      // page observer does not report.
      if (visual && loginTiles !== visual) {
        loginTiles = visual;
        if (loginTilesObserver) {
          loginTilesObserver.disconnect();
        }
        loginTilesObserver = new MutationObserver(showTiles);
        loginTilesObserver.observe(visual, { attributes: true, attributeFilter: ['class'] });
      }
    }
    var ownLang = hasOwnStrings(lang());
    var vTitle = visual && visual.querySelector('h1');
    if (vTitle && !vTitle.classList.contains('amb-who')) {
      vTitle.classList.add('amb-who');
      if (ownLang) {
        vTitle.textContent = t('who');
      }
    }
    // Profiles without a picture get a coloured tile with their initial,
    // like streaming services, instead of the grey person icon.
    var palette = ['#0071eb', '#e50914', '#2f9e44', '#8e4ec6', '#d6409f', '#12a594', '#c2410c', '#4b5563'];
    page.querySelectorAll('#divUsers .card:not(.amb-avatar)').forEach(function (u) {
      u.classList.add('amb-avatar');
      var iconNode = u.querySelector('.cardImageIcon');
      var box = u.querySelector('.cardImage, .cardImageContainer');
      var nameNode = u.querySelector('.cardText');
      var label = (nameNode && nameNode.textContent.trim()) || '?';
      if (iconNode && box) {
        var h = 0;
        for (var k = 0; k < label.length; k++) {
          h = (h * 31 + label.charCodeAt(k)) >>> 0;
        }
        // The card theme paints this box with !important.
        box.style.setProperty('background-color', palette[h % palette.length], 'important');
        box.style.position = 'absolute';
        box.style.inset = '0';
        iconNode.remove();
        box.appendChild(el('span', 'amb-avatar-letter', label.charAt(0).toUpperCase()));
      }
    });
    var manualBtn = page.querySelector('.btnManual:not(.hide)');
    if (manualBtn && !manualBtn.classList.contains('amb-manual')) {
      manualBtn.classList.add('amb-manual');
      if (ownLang) {
        var span = manualBtn.querySelector('span');
        if (span) {
          span.textContent = t('manual');
        }
      }
    }
    if (card) {
      var brand = card.querySelector('.amb-login-brand');
      var loginLogo = brandLogoUrl();
      var useLogo = !!(loginLogo && !logoFailed(loginLogo));
      var bkey = (loginLogo || '') + '|' + String(cfg.BrandName || '').trim() + '|' + (cfg.BrandLogoSize | 0) + '|' + (useLogo ? '1' : '0') + '|' + lang();
      if (brand && brand.getAttribute('data-key') !== bkey) {
        brand.remove();
        brand = null;
      }
      if (!brand) {
        brand = el('div', 'amb-login-brand');
        brand.setAttribute('data-key', bkey);
        var name = el('span', 'amb-login-name', '');
        brand.appendChild(name);
        card.insertBefore(brand, card.firstChild);
        if (useLogo) {
          var limg = el('img', 'amb-login-logo');
          setTrimmedLogo(limg, loginLogo);
          limg.alt = String(cfg.BrandName || '').trim();
          limg.addEventListener('load', function () {
            brand.classList.add('has-logo');
          });
          limg.addEventListener('error', function () {
            limg.remove();
            noteLogoFailure(loginLogo);
            brand.removeAttribute('data-key');
            schedule();
          });
          brand.insertBefore(limg, name);
        }
        function paintLoginName(serverName) {
          var custom = String(cfg.BrandName || '').trim();
          var text = custom || (isMachineName(serverName) ? 'Jellyfin' : serverName);
          if (!useLogo && text === 'Jellyfin') {
            // Same default Jellyfin banner logo as the header, top-left.
            brand.classList.add('has-default-logo');
            name.remove();
            var def = brand.querySelector('.amb-login-default');
            if (!def) {
              def = el('span', 'amb-login-default');
              def.setAttribute('role', 'img');
              def.setAttribute('aria-label', 'Jellyfin');
              def.style.backgroundImage = 'url("' + defaultJellyfinLogoUrl() + '")';
              brand.appendChild(def);
            }
          } else {
            name.textContent = text;
            name.title = text;
          }
        }
        fetch(base + 'System/Info/Public').then(function (r) {
          return r.ok ? r.json() : {};
        }).then(function (info) {
          paintLoginName(((info && info.ServerName) || '').trim());
        }).catch(function () {
          paintLoginName('');
        });
      }
    }
    var mode = loginMode();
    document.body.classList.toggle('amb-login-own-bg', mode !== 'Jellyfin');
    enhanceLoginForm(page);
    if (!loginBg && mode !== 'Jellyfin') {
      loginBg = el('div', 'amb-login-bg');
      loginBg.setAttribute('aria-hidden', 'true');
      document.body.appendChild(loginBg);
      if (mode === 'PosterWall') {
        fetch(base + 'Jellyflix/LoginBackdrops').then(function (r) {
          return r.ok ? r.json() : [];
        }).then(function (ids) {
          if (loginBg && ids && ids.length) {
            buildPosterWall(loginBg, ids);
          }
        }).catch(function () {
          /* plain background */
        });
      }
    }
  }

  function loginMode() {
    var m = cfg.LoginBackground;
    if (m === 'PosterWall' || m === 'Plain' || m === 'Jellyfin') {
      return m;
    }
    return cfg.LoginBackdrops ? 'PosterWall' : 'Jellyfin';
  }

  function safeUrl(u) {
    var raw = String(u || '').trim();
    // Absolute http(s) links only: an empty or relative value would resolve
    // against the page itself.
    if (!/^https?:\/\//i.test(raw)) {
      return null;
    }
    try {
      var url = new URL(raw);
      return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch (e) {
      return null;
    }
  }

  /* Password field extras (show/hide, Caps Lock hint) and the optional
     external "Forgot password" link. Without a link set in the settings the
     web client's own reset flow runs untouched. */
  function enhanceLoginForm(page) {
    var pw = page.querySelector('#txtManualPassword');
    if (pw && !pw.parentNode.querySelector('.amb-pw-toggle')) {
      var holder = pw.parentNode;
      holder.classList.add('amb-pw-field');
      var toggle = el('button', 'amb-pw-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-label', t('showpw'));
      toggle.appendChild(icon('visibility'));
      toggle.addEventListener('click', function () {
        var show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        toggle.setAttribute('aria-label', show ? t('hidepw') : t('showpw'));
        toggle.querySelector('.material-icons').className = 'material-icons ' + (show ? 'visibility_off' : 'visibility');
        pw.focus();
      });
      holder.appendChild(toggle);
      var caps = el('div', 'amb-caps', t('caps'));
      caps.hidden = true;
      holder.appendChild(caps);
      var onKey = function (e) {
        if (e.getModifierState) {
          caps.hidden = !e.getModifierState('CapsLock');
        }
      };
      pw.addEventListener('keydown', onKey);
      pw.addEventListener('keyup', onKey);
      pw.addEventListener('blur', function () {
        caps.hidden = true;
      });
    }
    // Netflix heading: reuse the localized "Sign In" button label.
    var head = page.querySelector('.manualLoginForm .sectionTitle');
    var submitLabel = page.querySelector('.manualLoginForm .button-submit span');
    if (head && submitLabel && !head.classList.contains('amb-login-title') && submitLabel.textContent.trim()) {
      head.classList.add('amb-login-title');
      head.textContent = submitLabel.textContent.trim();
    }
    // Password managers (Bitwarden, iOS/Android autofill) key on name/id and
    // a form they recognise as a login form; jellyfin-web sets neither.
    var form = page.querySelector('.manualLoginForm');
    if (form && !form.hasAttribute('name')) {
      form.setAttribute('name', 'login');
      form.setAttribute('autocomplete', 'on');
      form.setAttribute('method', 'post');
      var u = form.querySelector('#txtManualName');
      if (u) {
        u.setAttribute('name', 'username');
        u.setAttribute('autocomplete', 'username');
        u.setAttribute('autocorrect', 'off');
        u.setAttribute('spellcheck', 'false');
      }
      if (pw) {
        pw.setAttribute('name', 'password');
        pw.setAttribute('autocomplete', 'current-password');
      }
    }
    // A blank placeholder lets the CSS float the labels (:placeholder-shown).
    page.querySelectorAll('.manualLoginForm .emby-input').forEach(function (inp) {
      if (!inp.hasAttribute('placeholder')) {
        inp.setAttribute('placeholder', ' ');
        if (inp.parentNode) {
          inp.parentNode.classList.add('amb-float');
        }
      }
    });
    var forgot = page.querySelector('.btnForgotPassword');
    if (forgot && !forgot.classList.contains('amb-forgot')) {
      forgot.classList.add('amb-forgot');
      forgot.addEventListener('click', function (e) {
        var url = safeUrl(cfg.ForgotPasswordUrl);
        if (!url) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        window.open(url, '_blank', 'noopener');
      }, true);
    }
  }

  function buildPosterWall(host, ids) {
    var wall = el('div', 'amb-login-wall');
    // Same geometry as .amb-login-wall: 124% of the screen, columns of at
    // least 150px, 6px gaps, 2:3 posters. Sized for the whole screen, so
    // enlarging the window later leaves no hole.
    var w = Math.max(window.innerWidth, window.screen.width || 0) * 1.24;
    var h = Math.max(window.innerHeight, window.screen.height || 0) * 1.24;
    var cols = Math.max(1, Math.floor((w + 6) / 156));
    var rows = Math.ceil(h / (((w + 6) / cols - 6) * 1.5 + 6)) + 1;
    // Each row starts further in the list: repeats never line up.
    var shift = Math.max(1, Math.round(ids.length * 0.38));
    for (var i = 0; i < cols * rows; i++) {
      var id = ids[(i % cols + Math.floor(i / cols) * shift) % ids.length];
      var s = el('span');
      s.style.backgroundImage = 'url("' + base + 'Items/' + encodeURIComponent(id) + '/Images/Primary?maxWidth=300&quality=80")';
      wall.appendChild(s);
    }
    host.insertBefore(wall, host.firstChild);
    var probe = new Image();
    probe.onload = probe.onerror = function () {
      wall.classList.add('is-ready');
    };
    probe.src = base + 'Items/' + encodeURIComponent(ids[0]) + '/Images/Primary?maxWidth=300&quality=80';
  }

  /* =======================================================================
     Page transitions
     ======================================================================= */

  var lastPage = null;

  function animatePage() {
    if (reducedMotion) {
      return;
    }
    var page = document.querySelector('.mainAnimatedPage:not(.hide)');
    if (!page || page === lastPage) {
      return;
    }
    lastPage = page;
    page.classList.remove('amb-page-enter');
    void page.offsetWidth;
    page.classList.add('amb-page-enter');
    setTimeout(function () {
      page.classList.remove('amb-page-enter');
    }, 400);
  }

  /* =======================================================================
     Public API for feature modules (Web/modules/*.js)
     Modules call Jellyflix.module(name, { run: fn, route: fn }) and read
     settings from Jellyflix.cfg at run time (it changes once /Config loads).
     ======================================================================= */

  var modules = [];

  /* A.cfgRev() returns the revision; String(A.cfgRev) also works for
     modules that interpolate it directly. */
  function cfgRevGetter() {
    return cfgRev;
  }
  cfgRevGetter.toString = function () {
    return String(cfgRev);
  };
  cfgRevGetter.valueOf = function () {
    return cfgRev;
  };

  window.Jellyflix = {
    version: 2,
    base: base,
    get cfg() {
      return cfg;
    },
    api: api,
    el: el,
    icon: icon,
    played: played,
    t: t,
    addStrings: function (table) {
      Object.keys(table).forEach(function (l) {
        strings[l] = Object.assign(strings[l] || {}, table[l]);
      });
    },
    lang: lang,
    route: route,
    hashParams: hashParams,
    isTv: isTv,
    isPhone: isPhone,
    isMouse: function () {
      return finePointer;
    },
    get reducedMotion() {
      return reducedMotion;
    },
    cfgLoaded: function () {
      return cfgLoaded;
    },
    cfgRev: cfgRevGetter,
    userKey: userKey,
    back: goBack,
    translate: translate,
    emit: emit,
    rankLabel: rankLabel,
    duration: duration,
    isMyListRoute: isMyListRoute,
    myListHref: myListHref,
    endsAt: endsAt,
    imageUrl: imageUrl,
    avatarColor: avatarColor,
    brandName: brandName,
    backdropOf: backdropOf,
    logoOf: logoOf,
    detailsHref: detailsHref,
    serverName: serverName,
    metaLine: metaLine,
    getItem: getItem,
    setFavorite: setFavorite,
    menuItems: menuItems,
    changed: watchStateChanged,
    bindFavorite: bindFavorite,
    top10Ids: top10Ids,
    /* Top bar parts, reused by the TV layout (96-tv.js). */
    chrome: {
      ready: function () {
        return !!(api() && viewsCache);
      },
      user: function () {
        return viewsCache && viewsCache.user;
      },
      key: function () {
        return viewsUser + '|' + lang() + '|' + brandKey();
      },
      allowed: function () {
        return !noChromeRoutes.test(route());
      },
      entries: navEntries,
      customTabs: customTabs,
      brand: buildBrand,
      avatar: avatarNode,
      goHome: goHome,
      openMenu: openProfileMenu,
      closeMenu: closeProfileMenu,
      menu: function () {
        return profileMenu && !profileMenu.hidden ? profileMenu : null;
      },
      mark: markActive
    },
    forgetItem: function (id) {
      itemCache.delete(cacheKey(id));
    },
    playVia: playVia,
    smartPlayLabel: smartPlayLabel,
    schedule: function () {
      schedule();
    },
    module: function (name, def) {
      if (modules.some(function (m) {
        return m.name === name;
      })) {
        return;
      }
      def.name = name;
      modules.push(def);
      schedule();
    }
  };

  function runModules(changedRoute) {
    modules.forEach(function (m) {
      try {
        if (changedRoute && m.route) {
          m.route(route());
        }
        if (m.run) {
          m.run(route());
        }
      } catch (e) {
        if (window.console) {
          console.warn('Jellyflix module ' + m.name + ':', e);
        }
      }
    });
  }

  /* =======================================================================
     Wiring
     ======================================================================= */

  var scheduled = false;
  var lastRouteKey = null;
  var lastRunCfgRev = null;
  var lastUserKey = null;

  function checkUserChange() {
    var k = userKey();
    if (lastUserKey === null) {
      lastUserKey = k;
      return false;
    }
    if (lastUserKey === k) {
      return false;
    }
    // Not after a reload, where the user only shows up a moment later.
    if (pages && pages.currentEntry && (!/:$/.test(lastUserKey) || loginRoutes.test(route()))) {
      pagesFloor = pages.currentEntry.index;
    }
    lastUserKey = k;
    itemCache.clear();
    favOps = Object.create(null);
    top10Cache = null;
    viewsCache = null;
    viewsUser = null;
    viewsLoading = false;
    adminCache.key = null;
    adminCache.admin = null;
    adminCache.pending = false;
    clearAutoplay();
    stopHero();
    heroRetries = 0;
    heroLoadGen++;
    hero.node = null;
    hero.slides = [];
    hero.current = 0;
    hero.top10Ids = null;
    document.querySelectorAll('.amb-hero, .amb-top10').forEach(function (n) {
      n.remove();
    });
    document.querySelectorAll('.page').forEach(function (p) {
      p.classList.remove('amb-with-hero');
    });
    document.querySelectorAll('.itemDetailPage').forEach(function (p) {
      p.removeAttribute('data-amb-id');
      p.removeAttribute('data-nf-id');
    });
    if (profileMenu) {
      clearProfileHoverTimer();
      dropMenuBackdrop();
      profileMenu.remove();
      profileMenu = null;
      profileMenuAnchor = null;
    }
    cardsDirty = true;
    lastCardsScope = null;
    lastRouteKey = null;
    navStack.length = 0;
    scrollSpots.clear();
    lastNavHash = location.hash || '#/';
    replacedHashTarget = null;
    var c = window.ApiClient;
    emit('jellyflix:user', {
      serverId: (c && c.serverId && c.serverId()) || '',
      userId: (c && c.getCurrentUserId && c.getCurrentUserId()) || ''
    });
    return true;
  }

  function schedule() {
    checkUserChange();
    if (scheduled) {
      return;
    }
    scheduled = true;
    requestAnimationFrame(run);
  }

  function run() {
    scheduled = false;
    checkUserChange();
    // pushState fires no event: catch up here.
    noteNavigation();
    if (!cfgLoaded) {
      return;
    }
    var changedRoute = false;
    try {
      var rk = routeKey();
      if (lastRouteKey === null || rk !== lastRouteKey) {
        lastRouteKey = rk;
        changedRoute = true;
        cardsDirty = true;
      }
      if (lastRunCfgRev !== cfgRev) {
        lastRunCfgRev = cfgRev;
        cardsDirty = true;
      }
      trackPlayer();
      updateChrome();
      ensureSearch();
      if (/^\/home/.test(route())) {
        ensureHome();
      } else {
        stopHero();
      }
      ensureDetails();
      ensureLogin();
      decorateCards();
      animatePage();
      maybeAutoplay();
    } catch (e) {
      if (window.console) {
        console.warn('Jellyflix:', e);
      }
    }
    runModules(changedRoute);
    lift();
  }

  /* Lift the boot curtain once the first page is dressed: settings are in,
     a page is visible and, on skinned routes, our header exists. */
  function lift() {
    if (root.classList.contains('amb-ready') || !cfgLoaded) {
      return;
    }
    var page = document.querySelector('.page:not(.hide)');
    if (!page) {
      return;
    }
    var skinned = /^\/(home|details|movies|tv|list|search|mypreferences)/.test(route());
    if (skinned && api() && !document.querySelector(isTv() ? '.nf-tv-nav' : '.nf-brand')) {
      return;
    }
    root.classList.add('amb-ready');
  }
  setTimeout(function () {
    root.classList.add('amb-ready');
  }, 2500);

  document.addEventListener('viewshow', function () {
    cardsDirty = true;
    schedule();
  }, true);
  window.addEventListener('hashchange', function () {
    noteNavigation();
    closeProfileMenu();
    schedule();
  });
  window.addEventListener('popstate', function () {
    noteNavigation();
    closeProfileMenu();
    schedule();
  });
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopHero();
    }
    schedule();
  });

  /* The web client builds the header, the drawer and the rows lazily.
     Ignore mutations inside our own injected nodes and coalesce bursts
     into one trailing schedule so row building does not run per frame. */
  var NATIVE_MARKER = /^amb-(dec$|left$|noleft$|with-hero$|has-|avatar|login|float$|manual$|forgot$|pw-field$|page-enter$|r-|nf$|nf-|nfb-|nfp-|ready$|size-|mouse$|reduced-motion$|hide-|no-preview$|hero-phone$|episodes$|spoiler|sr$|ep$|ep-|eps-|season-|ml$|ml-|mylist|count-|un-|paged$|je-|nb$|sheet|osd-|in-player$|player-skin$|pause-screen$|card-)/;
  var PLUGIN_ROOTS = '.amb-hero, .amb-top10, .amb-search, .amb-rows, .amb-login-bg, .amb-login-wall, .amb-login-brand, .amb-detail-logo, .amb-detail-chips, .nf-brand, .nf-nav, .nf-chips, .nf-profile, .nf-profile-menu, .nf-tabbar, .nf-rows, .nf-row, .nf-card, .nf-tv-nav, .nf-tv-stage, .nf-tv-home, .nf-me, .jf-me';

  function isPluginOwned(node) {
    var e = node && node.nodeType === 1 ? node : (node && node.parentElement);
    if (!e || !e.closest) {
      return false;
    }
    if (e.closest('[data-jf]') || e.closest(PLUGIN_ROOTS)) {
      return true;
    }
    for (var cur = e; cur && cur !== document.body; cur = cur.parentElement) {
      if (cur.id && /^(amb|nf|jf)-/.test(cur.id)) {
        return true;
      }
      if (cur.classList) {
        for (var i = 0; i < cur.classList.length; i++) {
          var tok = cur.classList[i];
          if (/^(amb|nf|jf)-/.test(tok) && !NATIVE_MARKER.test(tok)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function hasCardish(node) {
    if (!node || node.nodeType !== 1) {
      return false;
    }
    if (node.matches && node.matches('.card, .itemProgressBar, .cardProgressBar')) {
      return true;
    }
    return !!(node.querySelector && node.querySelector('.card, .itemProgressBar, .cardProgressBar'));
  }

  var moTimer = null;
  function onMutations(records) {
    var relevant = false;
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      if (isPluginOwned(rec.target)) {
        continue;
      }
      var added = rec.addedNodes || [];
      var removed = rec.removedNodes || [];
      var hasNative = false;
      var j;
      for (j = 0; j < added.length; j++) {
        if (!isPluginOwned(added[j])) {
          hasNative = true;
          if (hasCardish(added[j])) {
            cardsDirty = true;
          }
        }
      }
      for (j = 0; j < removed.length; j++) {
        if (!isPluginOwned(removed[j])) {
          hasNative = true;
          if (hasCardish(removed[j])) {
            cardsDirty = true;
          }
        }
      }
      if (hasNative) {
        relevant = true;
      }
    }
    if (!relevant) {
      return;
    }
    clearTimeout(moTimer);
    moTimer = setTimeout(function () {
      moTimer = null;
      schedule();
    }, 60);
  }

  var mo = new MutationObserver(onMutations);
  function observe() {
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true });
      schedule();
    } else {
      document.addEventListener('DOMContentLoaded', observe);
    }
  }
  observe();
})();
