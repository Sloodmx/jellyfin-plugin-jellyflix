/* Jellyflix module: me
   What belongs to one user: playback choices (audio version, "still
   watching?"), thumbs up / down, and the full-screen panel shared by the
   pages Jellyflix adds itself (playback choices, tonight picker, history,
   chapters). */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: {
      meMenu: 'Language and playback', meAudio: 'Audio version', meAudioHint: 'Used for every movie and episode, on all your devices. When a file does not have it, the closest one is played.',
      meAuto: 'Automatic', meAutoSub: 'Jellyfin\u2019s language settings', meVfq: 'Quebec French', meVff: 'France French', meVo: 'Original version', meVoSub: 'The language the title was made in',
      meStill: 'Are you still watching?', meStillHint: 'Asks before the next episode when nobody has touched anything for a long time. This device only.',
      meOff: 'Never', meStill3: 'After 3 episodes', meStill5: 'After 5 episodes', meStill3Sub: 'and at least 1 h 30', meStill5Sub: 'and at least 2 h 30', meSaved: 'Saved', meFailed: 'Could not be saved. Try again.',
      like: 'I like this', dislike: 'Not for me'
    },
    fr: {
      meMenu: 'Langue et lecture', meAudio: 'Version audio', meAudioHint: 'Utilis\u00e9e pour tous les films et \u00e9pisodes, sur tous vos appareils. Si un fichier ne l\u2019a pas, la plus proche est choisie.',
      meAuto: 'Automatique', meAutoSub: 'Les r\u00e9glages de langue de Jellyfin', meVfq: 'Fran\u00e7ais du Qu\u00e9bec', meVff: 'Fran\u00e7ais de France', meVo: 'Version originale', meVoSub: 'La langue d\u2019origine du titre',
      meStill: 'Toujours l\u00e0\u00a0?', meStillHint: 'Demande avant l\u2019\u00e9pisode suivant quand personne n\u2019a rien touch\u00e9 depuis longtemps. Sur cet appareil seulement.',
      meOff: 'Jamais', meStill3: 'Apr\u00e8s 3 \u00e9pisodes', meStill5: 'Apr\u00e8s 5 \u00e9pisodes', meStill3Sub: 'et au moins 1 h 30', meStill5Sub: 'et au moins 2 h 30', meSaved: 'Enregistr\u00e9', meFailed: 'Pas enregistr\u00e9. R\u00e9essayez.',
      like: 'J\u2019aime', dislike: 'Pas pour moi'
    },
    de: {
      meMenu: 'Sprache und Wiedergabe', meAudio: 'Tonfassung', meAudioHint: 'Gilt f\u00fcr alle Filme und Folgen auf allen Ger\u00e4ten. Fehlt sie, wird die \u00e4hnlichste gew\u00e4hlt.',
      meAuto: 'Automatisch', meAutoSub: 'Spracheinstellungen von Jellyfin', meVfq: 'Franz\u00f6sisch (Qu\u00e9bec)', meVff: 'Franz\u00f6sisch (Frankreich)', meVo: 'Originalfassung', meVoSub: 'Die Originalsprache des Titels',
      meStill: 'Noch da?', meStillHint: 'Fragt vor der n\u00e4chsten Folge nach, wenn lange nichts bedient wurde. Nur auf diesem Ger\u00e4t.',
      meOff: 'Nie', meStill3: 'Nach 3 Folgen', meStill5: 'Nach 5 Folgen', meStill3Sub: 'und mindestens 1,5 Std.', meStill5Sub: 'und mindestens 2,5 Std.', meSaved: 'Gespeichert', meFailed: 'Nicht gespeichert. Bitte erneut versuchen.',
      like: 'Gef\u00e4llt mir', dislike: 'Nichts f\u00fcr mich'
    },
    es: {
      meMenu: 'Idioma y reproducci\u00f3n', meAudio: 'Versi\u00f3n de audio', meAudioHint: 'Para todas las pel\u00edculas y episodios, en todos tus dispositivos. Si un archivo no la tiene, se elige la m\u00e1s cercana.',
      meAuto: 'Autom\u00e1tica', meAutoSub: 'Los ajustes de idioma de Jellyfin', meVfq: 'Franc\u00e9s de Quebec', meVff: 'Franc\u00e9s de Francia', meVo: 'Versi\u00f3n original', meVoSub: 'El idioma original del t\u00edtulo',
      meStill: '\u00bfSigues ah\u00ed?', meStillHint: 'Pregunta antes del siguiente episodio si nadie ha tocado nada en mucho tiempo. Solo en este dispositivo.',
      meOff: 'Nunca', meStill3: 'Tras 3 episodios', meStill5: 'Tras 5 episodios', meStill3Sub: 'y al menos 1 h 30', meStill5Sub: 'y al menos 2 h 30', meSaved: 'Guardado', meFailed: 'No se pudo guardar. Int\u00e9ntalo de nuevo.',
      like: 'Me gusta', dislike: 'No es para m\u00ed'
    }
  });

  /* ---------------- full-screen panel ---------------- */

  var panel = null; // { node, opener, opts, pushed }
  var FOCUSABLE = 'a[href], button:not([disabled]), input';
  var DIRS = { 37: [-1, 0], 38: [0, -1], 39: [1, 0], 40: [0, 1] };
  var BACK = { 27: 1, 8: 1, 461: 1, 10009: 1 };

  function visible(n) {
    return n.getClientRects().length > 0 && window.getComputedStyle(n).visibility !== 'hidden';
  }

  function stops() {
    return Array.prototype.filter.call(panel.node.querySelectorAll(FOCUSABLE), visible);
  }

  function focus(n) {
    if (!n) { return; }
    n.focus({ preventScroll: true });
    if (n.scrollIntoView) {
      n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  /* Nearest control in a direction: distance along the way, plus a penalty
     for being off to the side. */
  function step(dir) {
    var from = document.activeElement;
    var list = stops();
    if (list.indexOf(from) < 0) { focus(list[0]); return; }
    var a = from.getBoundingClientRect();
    var best = null;
    var score = Infinity;
    list.forEach(function (n) {
      if (n === from) { return; }
      var b = n.getBoundingClientRect();
      var ahead = dir[0] ? (dir[0] > 0 ? b.left - a.right : a.left - b.right) : (dir[1] > 0 ? b.top - a.bottom : a.top - b.bottom);
      if (ahead < -4) { return; }
      var side = dir[0]
        ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) * 8
        : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)) + Math.abs(a.left - b.left) * 0.1;
      if (dir[0] && side > 0) { return; }
      var s = Math.max(0, ahead) * (dir[0] ? 1 : 3) + side;
      if (s < score) { score = s; best = n; }
    });
    // Coming down to the action buttons: Play first, whatever is above it.
    var bar = best && dir[1] && best.closest('.nf-tn-actions');
    if (bar && !bar.contains(from)) { best = bar.querySelector('button'); }
    if (best) { focus(best); } else if (dir[1] && panel.scroll) { panel.scroll.scrollTop += dir[1] * 120; }
  }

  window.addEventListener('keydown', function (e) {
    if (!panel || e.ctrlKey || e.altKey || e.metaKey) { return; }
    var typing = /^(INPUT|TEXTAREA)$/.test((e.target || {}).tagName || '');
    var handled = false;
    if (BACK[e.keyCode] && !(typing && e.keyCode === 8)) {
      closePanel();
      handled = true;
    } else if (DIRS[e.keyCode]) {
      step(DIRS[e.keyCode]);
      handled = true;
    } else if (e.key === 'Tab') {
      var list = stops();
      var i = list.indexOf(document.activeElement);
      if (list.length) { focus(list[(i + (e.shiftKey ? list.length - 1 : 1) + list.length) % list.length]); }
      handled = true;
    }
    if (handled) { e.preventDefault(); }
    // Nothing behind the panel may react (shortcuts, player keys, TV rows).
    e.stopImmediatePropagation();
  }, true);

  function closePanel(leaving) {
    if (!panel) { return; }
    var p = panel;
    panel = null;
    document.documentElement.classList.remove('nf-panel-open');
    p.node.classList.add('is-closing');
    setTimeout(function () { p.node.remove(); }, A.reducedMotion ? 0 : 180);
    if (p.opts.onClose) { p.opts.onClose(); }
    if (!leaving) {
      if (p.opener && p.opener.isConnected && visible(p.opener)) {
        p.opener.focus({ preventScroll: true });
      }
      dropEntry();
    }
    A.schedule();
  }

  /* opts: cls, title, build(body, node), onClose */
  function openPanel(opts) {
    closePanel(true);
    A.chrome.closeMenu();
    var opener = document.activeElement;
    var node = A.el('div', 'nf-panel ' + (opts.cls || ''));
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', opts.title);
    var head = A.el('div', 'nf-panel-head');
    head.appendChild(A.el('h1', 'nf-panel-title', opts.title));
    var x = A.el('button', 'nf-panel-close');
    x.type = 'button';
    x.setAttribute('aria-label', A.t('close'));
    x.appendChild(A.icon('close'));
    x.addEventListener('click', function () { closePanel(); });
    var body = A.el('div', 'nf-panel-body');
    node.appendChild(head);
    node.appendChild(body);
    node.appendChild(x);
    node.addEventListener('click', function (e) {
      if (e.target === node) { closePanel(); return; }
      var a = e.target.closest('a[href]');
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        var to = a.getAttribute('href').replace(/^.*#/, '#');
        A.leavePanel(function () { window.location.hash = to; });
      }
    });
    document.body.appendChild(node);
    document.documentElement.classList.add('nf-panel-open');
    pushEntry();
    panel = { node: node, opener: opener && opener !== document.body ? opener : null, opts: opts, scroll: body };
    opts.build(body, node);
    if (!node.contains(document.activeElement)) {
      focus(node.querySelector('[data-first]') || body.querySelector(FOCUSABLE) || x);
    }
    return { node: node, body: body, close: closePanel, isOpen: function () { return !!panel && panel.node === node; } };
  }

  /* The panel owns one history entry with the same address, so the Back
     button of a phone or browser closes it instead of leaving the page. The
     web client's router never hears about that entry. */
  var after = null;
  var swallow = false;
  var pushed = false;

  function pushEntry() {
    if (pushed) { return; }
    pushed = true;
    window.history.pushState(window.history.state, '', window.location.href);
  }

  function dropEntry(then) {
    if (!pushed) {
      if (then) { then(); }
      return;
    }
    pushed = false;
    swallow = true;
    after = then || null;
    window.history.back();
  }

  window.addEventListener('popstate', function (e) {
    if (swallow) {
      swallow = false;
      e.stopImmediatePropagation();
      var f = after;
      after = null;
      if (f) { f(); }
    } else if (panel && pushed) {
      pushed = false;
      e.stopImmediatePropagation();
      closePanel();
    }
  }, true);

  /* Leave through the panel: drop its entry first, then go. */
  A.leavePanel = function (go) {
    closePanel(true);
    dropEntry(go);
  };

  window.addEventListener('hashchange', function () {
    if (panel) {
      pushed = false;
      closePanel(true);
    }
  });

  A.panel = openPanel;
  A.closePanel = closePanel;
  A.panelOpen = function () { return !!panel; };

  /* A row of choices where one is on. choices: [value, label, sub] */
  A.choices = function (choices, current, onPick, cls) {
    var box = A.el('div', 'nf-choices ' + (cls || ''));
    box.setAttribute('role', 'radiogroup');
    function paint(v) {
      Array.prototype.forEach.call(box.children, function (b) {
        var on = b._value === v;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(on));
      });
    }
    choices.forEach(function (c) {
      var b = A.el('button', 'nf-choice');
      b.type = 'button';
      b._value = c[0];
      b.setAttribute('role', 'radio');
      b.appendChild(A.el('span', 'nf-choice-label', c[1]));
      if (c[2]) { b.appendChild(A.el('span', 'nf-choice-sub', c[2])); }
      b.addEventListener('click', function () {
        paint(c[0]);
        onPick(c[0], paint);
      });
      box.appendChild(b);
    });
    paint(current);
    return box;
  };

  /* Genres of the library, most common first: [{ Id, Name, n }]. */
  var genreCache = {};
  A.genreList = function () {
    var c = A.api();
    var uid = c.getCurrentUserId();
    if (!genreCache[uid]) {
      genreCache[uid] = c.getItems(uid, { IncludeItemTypes: 'Movie,Series', Recursive: true, Fields: 'Genres', EnableImages: false, EnableUserData: false, EnableTotalRecordCount: false, Limit: 600 }).then(function (r) {
        var by = {};
        (r.Items || []).forEach(function (it) {
          (it.GenreItems || []).forEach(function (g) {
            (by[g.Name] = by[g.Name] || { Id: g.Id, Name: g.Name, n: 0 }).n++;
          });
        });
        return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || a.Name.localeCompare(b.Name); });
      });
      genreCache[uid].catch(function () { delete genreCache[uid]; });
    }
    return genreCache[uid];
  };

  /* ---------------- playback choices ---------------- */

  function stillKey() {
    return A.api().getCurrentUserId() + '-stillWatchingPrompt';
  }

  function read(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function write(key, v) {
    try { window.localStorage.setItem(key, v); } catch (e) { /* private mode */ }
  }

  /* The web client has this prompt but leaves it off: on unless refused. */
  function stillDefault() {
    if (read(stillKey()) === null) { write(stillKey(), 'default'); }
  }

  function openChoices() {
    A.panel({
      cls: 'nf-panel-me',
      title: A.t('meMenu'),
      build: function (body, node) {
        var c = A.api();
        var url = c.getUrl('Jellyflix/Me');
        var note = A.el('p', 'nf-panel-note');
        note.setAttribute('role', 'status');
        function section(title, hint) {
          var s = A.el('section', 'nf-me-sec');
          s.appendChild(A.el('h2', null, title));
          s.appendChild(A.el('p', 'nf-me-hint', hint));
          body.appendChild(s);
          return s;
        }
        var audio = section(A.t('meAudio'), A.t('meAudioHint'));
        var still = section(A.t('meStill'), A.t('meStillHint'));
        still.appendChild(A.choices([
          ['disabled', A.t('meOff')],
          ['default', A.t('meStill3'), A.t('meStill3Sub')],
          ['long', A.t('meStill5'), A.t('meStill5Sub')]
        ], read(stillKey()) || 'disabled', function (v) {
          write(stillKey(), v);
          note.textContent = A.t('meSaved');
        }));
        body.appendChild(note);
        c.getJSON(url).then(function (me) {
          if (!node.isConnected) { return; }
          var saved = (me && me.Audio) || '';
          audio.appendChild(A.choices([
            ['', A.t('meAuto'), A.t('meAutoSub')],
            ['VFQ', A.t('meVfq'), 'VFQ'],
            ['VFF', A.t('meVff'), 'VFF'],
            ['VO', A.t('meVo'), A.t('meVoSub')]
          ], saved, function (v, paint) {
            note.textContent = '';
            c.ajax({ type: 'POST', url: url, data: JSON.stringify({ Audio: v }), contentType: 'application/json' }).then(function () {
              saved = v;
              note.textContent = A.t('meSaved');
              A.changed('audio');
            }).catch(function () {
              paint(saved);
              note.textContent = A.t('meFailed');
            });
          }));
          focus(audio.querySelector('.is-on'));
        }).catch(function () { note.textContent = A.t('meFailed'); });
      }
    });
  }

  A.menuItems.push({ icon: 'tune', label: 'meMenu', run: openChoices });

  /* ---------------- thumbs ----------------
     Jellyfin's own per-user rating (likes: true / false / none), so nothing
     new is stored. */
  A.isDisliked = function (it) {
    return !!(it && it.UserData && it.UserData.Likes === false);
  };

  function setLike(item, value) {
    var c = A.api();
    var q = { userId: c.getCurrentUserId() };
    if (value !== null) { q.likes = value; }
    return c.ajax({ type: value === null ? 'DELETE' : 'POST', url: c.getUrl('UserItems/' + item.Id + '/Rating', q) }).then(function () {
      if (value === false) {
        // Gone from the suggestions at once; other rows are the user's own.
        document.querySelectorAll('.nf-row[data-row="because"] .nf-card[data-id="' + item.Id + '"], .nf-row[data-row="liked"] .nf-card[data-id="' + item.Id + '"], .nf-row[data-row="genre"] .nf-card[data-id="' + item.Id + '"]').forEach(function (n) { n.remove(); });
      }
      A.forgetItem(item.Id);
      document.dispatchEvent(new CustomEvent('jellyflix:stale', { detail: { reason: 'liked' } }));
    });
  }

  A.setLike = setLike;

  A.thumbs = function (item) {
    var now = item.UserData && typeof item.UserData.Likes === 'boolean' ? item.UserData.Likes : null;
    var btns = [[true, 'thumb_up', 'like'], [false, 'thumb_down', 'dislike']].map(function (d) {
      var b = A.el('button', 'button-flat detailButton emby-button show-focus focusable nf-thumb nf-thumb-' + (d[0] ? 'up' : 'down'));
      b.type = 'button';
      b.title = A.t(d[2]);
      b.setAttribute('aria-label', b.title);
      var i = A.icon(d[1]);
      i.classList.add('detailButton-icon');
      b.appendChild(i);
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var old = now;
        now = now === d[0] ? null : d[0];
        paint();
        setLike(item, now).catch(function () { now = old; paint(); });
      });
      b._is = d[0];
      return b;
    });
    function paint() {
      btns.forEach(function (b) {
        b.classList.toggle('is-on', now === b._is);
        b.setAttribute('aria-pressed', String(now === b._is));
      });
    }
    paint();
    return btns;
  };

  function placeThumbs() {
    var page = document.querySelector('.itemDetailPage:not(.hide)');
    var id = A.hashParams().get('id');
    var bar = page && page.querySelector('.mainDetailButtons');
    if (!bar || !id || bar.getAttribute('data-thumbs') === id) { return; }
    bar.setAttribute('data-thumbs', id);
    bar.querySelectorAll('.nf-thumb').forEach(function (n) { n.remove(); });
    A.getItem(id).then(function (item) {
      if (bar.getAttribute('data-thumbs') !== id || (item.Type !== 'Movie' && item.Type !== 'Series')) { return; }
      bar.querySelectorAll('.nf-thumb').forEach(function (n) { n.remove(); });
      A.thumbs(item).forEach(function (b) { bar.appendChild(b); });
    }).catch(function () { bar.removeAttribute('data-thumbs'); });
  }

  A.module('me', {
    run: function (route) {
      if (!A.api()) { return; }
      stillDefault();
      if (route === '/details') { placeThumbs(); }
    }
  });
})();
