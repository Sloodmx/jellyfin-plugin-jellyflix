/* Jellyflix module: history
   Everything the user has watched, newest first, by day. Several episodes of
   one show on the same day share a line that opens on demand (marking a
   whole season as watched would otherwise fill the page). The check takes a
   title out of the history (unwatched); pressing it again puts it back with
   its original date. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.panel) { return; }

  A.addStrings({
    en: { hiTitle: 'Watch history', hiAll: 'All', hiMovies: 'Movies', hiShows: 'TV Shows', hiToday: 'Today', hiYesterday: 'Yesterday', hiUnknown: 'Date unknown', hiEpisodes: '{0} episodes', hiEmpty: 'Nothing watched yet.', hiFail: 'The history could not be read.', hiUnmark: 'Mark as unwatched', hiMark: 'Mark as watched again', hiActionFail: 'Could not update your watch history. Try again.' },
    fr: { hiTitle: 'D\u00e9j\u00e0 vus', hiAll: 'Tout', hiMovies: 'Films', hiShows: 'S\u00e9ries', hiToday: 'Aujourd\u2019hui', hiYesterday: 'Hier', hiUnknown: 'Date inconnue', hiEpisodes: '{0} \u00e9pisodes', hiEmpty: 'Rien de vu pour l\u2019instant.', hiFail: 'L\u2019historique n\u2019a pas pu \u00eatre lu.', hiUnmark: 'Marquer comme non vu', hiMark: 'Remettre comme vu', hiActionFail: 'Impossible de mettre \u00e0 jour l\u2019historique. R\u00e9essayez.' },
    de: { hiTitle: 'Verlauf', hiAll: 'Alle', hiMovies: 'Filme', hiShows: 'Serien', hiToday: 'Heute', hiYesterday: 'Gestern', hiUnknown: 'Datum unbekannt', hiEpisodes: '{0} Folgen', hiEmpty: 'Noch nichts angesehen.', hiFail: 'Der Verlauf konnte nicht gelesen werden.', hiUnmark: 'Als ungesehen markieren', hiMark: 'Wieder als gesehen markieren', hiActionFail: 'Der Verlauf konnte nicht aktualisiert werden. Bitte erneut versuchen.' },
    es: { hiTitle: 'Historial', hiAll: 'Todo', hiMovies: 'Pel\u00edculas', hiShows: 'Series', hiToday: 'Hoy', hiYesterday: 'Ayer', hiUnknown: 'Fecha desconocida', hiEpisodes: '{0} episodios', hiEmpty: 'Todav\u00eda no has visto nada.', hiFail: 'No se pudo leer el historial.', hiUnmark: 'Marcar como no visto', hiMark: 'Volver a marcar como visto', hiActionFail: 'No se pudo actualizar el historial. Int\u00e9ntalo de nuevo.' }
  });

  var PAGE = 100;

  function dayKey(iso) {
    var d = iso ? new Date(iso) : null;
    return d && !isNaN(d) && d.getFullYear() > 1970 ? d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate() : '';
  }

  function dayLabel(iso) {
    var k = dayKey(iso);
    if (!k) { return A.t('hiUnknown'); }
    var now = new Date();
    if (k === dayKey(now)) { return A.t('hiToday'); }
    if (k === dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) { return A.t('hiYesterday'); }
    var d = new Date(iso);
    var o = { weekday: 'long', day: 'numeric', month: 'long' };
    if (d.getFullYear() !== now.getFullYear()) { o.year = 'numeric'; }
    var s = d.toLocaleDateString(document.documentElement.lang || undefined, o);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function code(it) {
    return A.t('hrEp', it.ParentIndexNumber || 0).replace('{1}', it.IndexNumber || 0);
  }

  function thumb(it) {
    if (it.Type === 'Episode' && it.ImageTags && it.ImageTags.Primary) {
      return A.imageUrl(it.Id, 'Primary', it.ImageTags.Primary, 320);
    }
    return A.backdropOf(it, 320) || (it.ImageTags && it.ImageTags.Primary ? A.imageUrl(it.Id, 'Primary', it.ImageTags.Primary, 320) : null);
  }

  function line(it) {
    var li = A.el('li', 'nf-hi-item');
    var a = A.el('a', 'nf-hi-link');
    a.href = A.detailsHref(it);
    var pic = A.el('span', 'nf-hi-pic');
    var url = thumb(it);
    if (url) { pic.style.backgroundImage = 'url("' + url + '")'; }
    a.appendChild(pic);
    var txt = A.el('span', 'nf-hi-txt');
    txt.appendChild(A.el('b', null, it.Type === 'Episode' ? it.SeriesName || it.Name : it.Name));
    txt.appendChild(A.el('small', null, it.Type === 'Episode' ? code(it) + '  ' + it.Name : [it.ProductionYear, A.duration(it.RunTimeTicks)].filter(Boolean).join(' \u00b7 ')));
    a.appendChild(txt);
    li.appendChild(a);
    var b = A.el('button', 'nf-hi-check is-on');
    b.type = 'button';
    b.appendChild(A.icon('check'));
    var on = true;
    // Keep the original date even after an unmark, so marking it watched
    // again puts the entry back where it was in the history.
    var originalWhen = it.UserData && it.UserData.LastPlayedDate ? new Date(it.UserData.LastPlayedDate) : new Date();
    function paint() {
      li.classList.toggle('is-off', !on);
      b.classList.toggle('is-on', on);
      b.title = A.t(on ? 'hiUnmark' : 'hiMark');
      b.setAttribute('aria-label', b.title);
    }
    paint();
    function markWatchedAgain(c, uid) {
      return c.markPlayed(uid, it.Id, originalWhen).then(function () {
        // Some clients stamp "now" on markPlayed; restore the original
        // LastPlayedDate explicitly with the native UserData endpoint.
        var iso = originalWhen.toISOString();
        if (typeof c.updateUserItemData === 'function') {
          try {
            return Promise.resolve(c.updateUserItemData(uid, it.Id, {
              Played: true,
              LastPlayedDate: iso
            })).catch(function () { return null; });
          } catch (e) { /* fall back to ajax below */ }
        }
        return c.ajax({
          type: 'POST',
          url: c.getUrl('UserItems/' + it.Id + '/UserData', { userId: uid }),
          data: JSON.stringify({ Played: true, LastPlayedDate: iso }),
          contentType: 'application/json'
        }).catch(function () { return null; });
      });
    }
    b.addEventListener('click', function () {
      if (b._busy) { return; }
      b._busy = true;
      var prev = on;
      on = !on;
      paint();
      var c = A.api();
      var uid = c.getCurrentUserId();
      var job = on ? markWatchedAgain(c, uid) : c.markUnplayed(uid, it.Id);
      job.then(function () {
        if (!it.UserData) { it.UserData = {}; }
        it.UserData.Played = on;
        if (on) {
          it.UserData.LastPlayedDate = originalWhen.toISOString();
        }
        A.forgetItem(it.Id);
        A.changed('watched');
      }, function () {
        on = prev;
        paint();
        if (typeof A.nfToast === 'function') {
          A.nfToast(A.t('hiActionFail'), { error: true });
        }
      }).then(function () { b._busy = false; });
    });
    li.appendChild(b);
    return li;
  }

  function group(items) {
    var li = A.el('li', 'nf-hi-group');
    var first = items[0];
    var b = A.el('button', 'nf-hi-link nf-hi-open');
    b.type = 'button';
    b.setAttribute('aria-expanded', 'false');
    var pic = A.el('span', 'nf-hi-pic');
    var url = thumb(first);
    if (url) { pic.style.backgroundImage = 'url("' + url + '")'; }
    b.appendChild(pic);
    var txt = A.el('span', 'nf-hi-txt');
    txt.appendChild(A.el('b', null, first.SeriesName || first.Name));
    var small = A.el('small');
    txt.appendChild(small);
    b.appendChild(txt);
    b.appendChild(A.icon('expand_more'));
    var ul = A.el('ul', 'nf-hi-sub');
    ul.hidden = true;
    b.addEventListener('click', function () {
      ul.hidden = !ul.hidden;
      b.setAttribute('aria-expanded', String(!ul.hidden));
    });
    li.appendChild(b);
    li.appendChild(ul);
    li._add = function (it) {
      ul.appendChild(line(it));
      small.textContent = A.t('hiEpisodes', ul.children.length);
    };
    items.forEach(li._add);
    return li;
  }

  function open() {
    A.panel({
      cls: 'nf-panel-history',
      title: A.t('hiTitle'),
      build: function (body, node) {
        var types = 'Movie,Episode';
        var gen = 0;
        body.appendChild(A.choices([['Movie,Episode', A.t('hiAll')], ['Movie', A.t('hiMovies')], ['Episode', A.t('hiShows')]], types, function (v) { types = v; restart(); }, 'is-chips'));
        var list = A.el('div', 'nf-hi-list');
        body.appendChild(list);
        var foot = A.loadLine(function () { st.done = false; more(); });
        body.appendChild(foot.node);
        var st;

        /* Days and groups keep growing across pages. */
        function add(items) {
          items.forEach(function (it) {
            var iso = it.UserData && it.UserData.LastPlayedDate;
            var k = dayKey(iso);
            if (k !== st.day) {
              st.day = k;
              st.run = null;
              list.appendChild(A.el('h2', 'nf-hi-day', dayLabel(iso)));
              st.ul = A.el('ul', 'nf-hi-ul');
              list.appendChild(st.ul);
            }
            var r = st.run;
            if (r && it.Type === 'Episode' && it.SeriesId && r.series === it.SeriesId) {
              r.items.push(it);
              if (r.group) {
                r.group._add(it);
              } else if (r.items.length > 2) {
                r.group = group(r.items);
                r.nodes[0].replaceWith(r.group);
                r.nodes[1].remove();
              } else {
                r.nodes.push(st.ul.appendChild(line(it)));
              }
              return;
            }
            var n = st.ul.appendChild(line(it));
            st.run = { series: it.Type === 'Episode' ? it.SeriesId : null, items: [it], nodes: [n], group: null };
          });
        }

        function more() {
          if (st.busy || st.done) { return; }
          st.busy = true;
          foot.loading();
          var mine = gen;
          var c = A.api();
          c.getItems(c.getCurrentUserId(), {
            IncludeItemTypes: types, Recursive: true, Filters: 'IsPlayed', SortBy: 'DatePlayed,SortName', SortOrder: 'Descending',
            StartIndex: st.at, Limit: PAGE, Fields: 'PrimaryImageAspectRatio', EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1, EnableTotalRecordCount: false
          }).then(function (r) {
            if (mine !== gen || !node.isConnected) { return; }
            var items = r.Items || [];
            st.busy = false;
            st.at += items.length;
            st.done = items.length < PAGE;
            var links = list.querySelectorAll('.nf-hi-link').length;
            add(items);
            foot.done(function () {
              return list.querySelectorAll('.nf-hi-link')[links] || node.querySelector('.nf-choice.is-on');
            });
            if (!st.at) { list.appendChild(A.el('p', 'nf-hi-empty', A.t('hiEmpty'))); }
            near();
          }).catch(function () {
            if (mine !== gen || !node.isConnected) { return; }
            st.busy = false;
            st.done = true; // until Retry
            foot.failed(A.t('hiFail'));
          });
        }

        function near() {
          if (body.scrollHeight - body.scrollTop - body.clientHeight < 900) { more(); }
        }

        function restart() {
          gen++;
          st = { at: 0, day: null, run: null, ul: null, busy: false, done: false };
          list.textContent = '';
          more();
        }
        body.addEventListener('scroll', near, { passive: true });
        restart();
      }
    });
  }

  document.addEventListener('jellyflix:user', function () {
    // The history panel is per user: close it rather than show the previous
    // account's entries after a user switch.
    var node = document.querySelector('.nf-panel-history');
    if (node && A.panelOpen && A.panelOpen() && A.closePanel) {
      A.closePanel();
    }
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  });

  A.menuItems.push({ icon: 'history', label: 'hiTitle', run: open });
  A.openHistory = open;
})();
