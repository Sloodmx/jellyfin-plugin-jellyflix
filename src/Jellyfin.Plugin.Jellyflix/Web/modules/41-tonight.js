/* Jellyflix module: tonight
   "What to watch tonight?": pick how much time there is and what kind of
   title, get one suggestion that has not been watched. Works on the whole
   library at once, so another pick is instant. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.panel) { return; }

  A.addStrings({
    en: { tnMenu: 'What to watch?', tnTitle: 'What to watch tonight?', tnTime: 'Time', tnKind: 'Type', tnGenre: 'Genre', tnAny: 'Any', tn30: 'Under 30 min', tn90: 'Under 1 h 30', tn120: 'Under 2 h', tnLong: '2 h and more', tnMovies: 'Movies', tnShows: 'TV Shows', tnAnother: 'Another one', tnMore: 'More Info', tnNone: 'Nothing unwatched matches. Try more time or another genre.', tnLeft: '{0} episodes to watch', tnFail: 'The library could not be read.' },
    fr: { tnMenu: 'Quoi regarder\u00a0?', tnTitle: 'Quoi regarder ce soir\u00a0?', tnTime: 'Temps', tnKind: 'Type', tnGenre: 'Genre', tnAny: 'Peu importe', tn30: 'Moins de 30 min', tn90: 'Moins de 1 h 30', tn120: 'Moins de 2 h', tnLong: '2 h et plus', tnMovies: 'Films', tnShows: 'S\u00e9ries', tnAnother: 'Un autre', tnMore: 'Plus d\u2019infos', tnNone: 'Aucun titre non vu ne correspond. Essayez plus de temps ou un autre genre.', tnLeft: '{0} \u00e9pisodes \u00e0 voir', tnFail: 'La biblioth\u00e8que n\u2019a pas pu \u00eatre lue.' },
    de: { tnMenu: 'Was schauen?', tnTitle: 'Was heute Abend schauen?', tnTime: 'Zeit', tnKind: 'Art', tnGenre: 'Genre', tnAny: 'Egal', tn30: 'Unter 30 Min.', tn90: 'Unter 1,5 Std.', tn120: 'Unter 2 Std.', tnLong: '2 Std. und mehr', tnMovies: 'Filme', tnShows: 'Serien', tnAnother: 'Etwas anderes', tnMore: 'Mehr Infos', tnNone: 'Nichts Ungesehenes passt. Mehr Zeit oder ein anderes Genre versuchen.', tnLeft: '{0} Folgen offen', tnFail: 'Die Bibliothek konnte nicht gelesen werden.' },
    es: { tnMenu: '\u00bfQu\u00e9 ver?', tnTitle: '\u00bfQu\u00e9 ver esta noche?', tnTime: 'Tiempo', tnKind: 'Tipo', tnGenre: 'G\u00e9nero', tnAny: 'Da igual', tn30: 'Menos de 30 min', tn90: 'Menos de 1 h 30', tn120: 'Menos de 2 h', tnLong: '2 h o m\u00e1s', tnMovies: 'Pel\u00edculas', tnShows: 'Series', tnAnother: 'Otra', tnMore: 'M\u00e1s info', tnNone: 'No hay nada sin ver que encaje. Prueba con m\u00e1s tiempo u otro g\u00e9nero.', tnLeft: '{0} episodios por ver', tnFail: 'No se pudo leer la biblioteca.' }
  });

  var MIN = 600000000;
  var KEY = 'jellyflix-tonight';
  var TIMES = { any: [0, Infinity], t30: [0, 30], t90: [0, 90], t120: [0, 120], long: [120, Infinity] };

  function saved() {
    try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }

  /* Series often have no length of their own: without one they only show up
     when any length will do. */
  function matches(it, f) {
    if (f.kind && it.Type !== f.kind) { return false; }
    if (f.genre && (it.Genres || []).indexOf(f.genre) < 0) { return false; }
    if (f.time === 'any') { return true; }
    var min = (it.RunTimeTicks || 0) / MIN;
    var range = TIMES[f.time];
    return min > 0 && min >= range[0] && min < range[1];
  }

  /* Better rated titles come up more often, never always the same ones. */
  function draw(list) {
    var total = 0;
    var w = list.map(function (it) {
      var r = it.CommunityRating || 5.5;
      var v = Math.pow(Math.max(1, r - 3), 2) * (it.UserData && it.UserData.IsFavorite ? 2 : 1);
      total += v;
      return v;
    });
    var x = Math.random() * total;
    for (var i = 0; i < list.length; i++) {
      x -= w[i];
      if (x <= 0) { return list[i]; }
    }
    return list[list.length - 1];
  }

  function open() {
    var f = Object.assign({ time: 'any', kind: '', genre: '' }, saved());
    if (!TIMES[f.time]) { f.time = 'any'; }
    var all = null;
    var shown = [];
    var seq = 0;
    A.panel({
      cls: 'nf-panel-tonight',
      title: A.t('tnTitle'),
      build: function (body, node) {
        var art = A.el('div', 'nf-tn-art');
        node.insertBefore(art, node.firstChild);
        var filters = A.el('div', 'nf-tn-filters');
        var pick = A.el('div', 'nf-tn-pick');
        pick.setAttribute('aria-live', 'polite');
        body.appendChild(filters);
        body.appendChild(pick);

        function group(label, choices, key) {
          var g = A.el('div', 'nf-tn-group');
          g.appendChild(A.el('span', 'nf-tn-label', label));
          g.appendChild(A.choices(choices, f[key], function (v) {
            f[key] = v;
            shown = [];
            try { window.localStorage.setItem(KEY, JSON.stringify(f)); } catch (e) { /* private mode */ }
            next();
          }, 'is-chips'));
          filters.appendChild(g);
          return g;
        }
        group(A.t('tnTime'), [['any', A.t('tnAny')], ['t30', A.t('tn30')], ['t90', A.t('tn90')], ['t120', A.t('tn120')], ['long', A.t('tnLong')]], 'time');
        group(A.t('tnKind'), [['', A.t('tnAny')], ['Movie', A.t('tnMovies')], ['Series', A.t('tnShows')]], 'kind');

        function message(txt) {
          pick.textContent = '';
          art.classList.remove('is-on');
          pick.appendChild(A.el('p', 'nf-tn-none', txt));
        }

        function next(keepFocus) {
          if (!all) { return; }
          var pool = all.filter(function (it) { return matches(it, f); });
          if (!pool.length) { message(A.t('tnNone')); return; }
          var fresh = pool.filter(function (it) { return shown.indexOf(it.Id) < 0; });
          if (!fresh.length) { shown = []; fresh = pool; }
          var it = draw(fresh);
          shown.push(it.Id);
          var mine = ++seq;
          A.getItem(it.Id).then(function (full) {
            if (mine === seq && node.isConnected) { show(full, pool.length, keepFocus); }
          }).catch(function () { if (mine === seq) { message(A.t('tnFail')); } });
        }

        function show(it, count, keepFocus) {
          pick.textContent = '';
          var url = A.backdropOf(it, 1920);
          art.classList.toggle('is-on', !!url);
          if (url) { art.style.backgroundImage = 'url("' + url + '")'; }
          var logo = A.logoOf(it, 700);
          var name = A.el('h2', 'nf-tn-name', it.Name);
          if (logo) {
            var im = A.el('img', 'nf-tn-logo');
            im.alt = it.Name;
            im.addEventListener('error', function () { im.replaceWith(name); });
            im.src = logo;
            pick.appendChild(im);
          } else {
            pick.appendChild(name);
          }
          pick.appendChild(A.metaLine(it, { genres: true }));
          var left = it.Type === 'Series' && it.UserData && it.UserData.UnplayedItemCount;
          var ends = A.endsAt(it) || (left ? A.t('tnLeft', left) : '');
          if (ends) { pick.appendChild(A.el('p', 'nf-tn-ends', ends)); }
          if (it.Overview) { pick.appendChild(A.el('p', 'nf-tn-ov', it.Overview)); }
          var row = A.el('div', 'nf-tn-actions');
          function btn(cls, iconName, label, run) {
            var b = A.el('button', 'amb-btn ' + cls);
            b.type = 'button';
            b.appendChild(A.icon(iconName));
            b.appendChild(A.el('span', null, label));
            b.addEventListener('click', run);
            row.appendChild(b);
            return b;
          }
          btn('amb-btn-primary', 'play_arrow', A.t('play'), function () { A.leavePanel(function () { A.playVia(it); }); });
          var again = btn('nf-tn-again', 'refresh', A.t('tnAnother'), function () { next(true); });
          again.disabled = count < 2;
          btn('nf-tn-more', 'info', A.t('tnMore'), function () { A.leavePanel(function () { window.location.hash = A.detailsHref(it).replace(/^.*#/, '#'); }); });
          pick.appendChild(row);
          if (keepFocus && !again.disabled) { again.focus({ preventScroll: true }); }
        }

        A.genreList().then(function (g) {
          if (!node.isConnected || !g.length) { return; }
          var names = g.slice(0, 12).map(function (x) { return x.Name; });
          if (f.genre && names.indexOf(f.genre) < 0) { f.genre = ''; }
          group(A.t('tnGenre'), [['', A.t('tnAny')]].concat(names.map(function (n) { return [n, n]; })), 'genre');
        }).catch(function () { /* no genre line */ }).then(function () {
          var c = A.api();
          return c.getItems(c.getCurrentUserId(), { IncludeItemTypes: 'Movie,Series', Recursive: true, Filters: 'IsUnplayed', Fields: 'Genres', EnableImages: false, EnableTotalRecordCount: false });
        }).then(function (r) {
          all = (r.Items || []).filter(function (it) { return !A.isDisliked(it); });
          next();
        }).catch(function () { message(A.t('tnFail')); });
      }
    });
  }

  A.menuItems.unshift({ icon: 'casino', label: 'tnMenu', run: open });
  A.setNavExtra({ key: 'tonight', label: 'tnMenu', run: open });
  A.openTonight = open;
})();
