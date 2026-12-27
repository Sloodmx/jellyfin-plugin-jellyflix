/* Jellyflix module: taste seed
   "Refine my recommendations": pick at least 3 favourite titles from the
   library and rate them with Jellyfin's own thumbs up (A.setLike), so the
   server's suggestions follow what the user actually likes. Opened on
   demand from the profile menu, never automatically. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.el || !A.panel) { return; }

  if (typeof A.addStrings === 'function') {
    A.addStrings({
      en: {
        meTaste: 'Refine my recommendations', tsTitle: 'What do you like?',
        tsIntro: 'Pick at least 3 titles you enjoy. They will seed your recommendations.',
        tsPick: 'Pick at least {0} titles ({1} selected)', tsMore: 'Show more titles',
        tsSave: 'Save my taste', tsSaving: 'Saving\u2026', tsDone: 'Recommendations updated',
        tsFail: 'Some choices could not be saved. Try again.', tsClose: 'Not now',
        tsNoItems: 'No titles available to choose from.', tsAlready: 'Already liked',
        tsLoading: 'Loading\u2026', tsLoadFail: 'Could not load titles. Try again.', tsRetry: 'Retry'
      },
      fr: {
        meTaste: 'Affiner mes recommandations', tsTitle: 'Qu\u2019est-ce que vous aimez ?',
        tsIntro: 'Choisissez au moins 3 titres que vous aimez. Ils serviront de base \u00e0 vos recommandations.',
        tsPick: 'Choisissez au moins {0} titres ({1} s\u00e9lectionn\u00e9s)', tsMore: 'Afficher plus de titres',
        tsSave: 'Enregistrer mes go\u00fbts', tsSaving: 'Enregistrement\u2026', tsDone: 'Recommandations mises \u00e0 jour',
        tsFail: 'Certains choix n\u2019ont pas pu \u00eatre enregistr\u00e9s. R\u00e9essayez.', tsClose: 'Plus tard',
        tsNoItems: 'Aucun titre disponible pour le choix.', tsAlready: 'D\u00e9j\u00e0 aim\u00e9',
        tsLoading: 'Chargement\u2026', tsLoadFail: 'Impossible de charger les titres. R\u00e9essayez.', tsRetry: 'R\u00e9essayer'
      },
      de: {
        meTaste: 'Meine Empfehlungen verfeinern', tsTitle: 'Was gef\u00e4llt Ihnen?',
        tsIntro: 'W\u00e4hlen Sie mindestens 3 Titel aus, die Ihnen gefallen. Sie bilden die Grundlage f\u00fcr Ihre Empfehlungen.',
        tsPick: 'Mindestens {0} Titel ausw\u00e4hlen ({1} ausgew\u00e4hlt)', tsMore: 'Mehr Titel anzeigen',
        tsSave: 'Meinen Geschmack speichern', tsSaving: 'Wird gespeichert\u2026', tsDone: 'Empfehlungen aktualisiert',
        tsFail: 'Einige Auswahlen konnten nicht gespeichert werden. Bitte erneut versuchen.', tsClose: 'Nicht jetzt',
        tsNoItems: 'Keine Titel zur Auswahl verf\u00fcgbar.', tsAlready: 'Bereits gef\u00e4llt mir',
        tsLoading: 'Wird geladen\u2026', tsLoadFail: 'Titel konnten nicht geladen werden. Bitte erneut versuchen.', tsRetry: 'Erneut versuchen'
      },
      es: {
        meTaste: 'Afina mis recomendaciones', tsTitle: '\u00bfQu\u00e9 te gusta?',
        tsIntro: 'Elige al menos 3 t\u00edtulos que te gusten. Ser\u00e1n la base de tus recomendaciones.',
        tsPick: 'Elige al menos {0} t\u00edtulos ({1} seleccionados)', tsMore: 'Mostrar m\u00e1s t\u00edtulos',
        tsSave: 'Guardar mis gustos', tsSaving: 'Guardando\u2026', tsDone: 'Recomendaciones actualizadas',
        tsFail: 'No se pudieron guardar algunas elecciones. Int\u00e9ntalo de nuevo.', tsClose: 'Ahora no',
        tsNoItems: 'No hay t\u00edtulos disponibles para elegir.', tsAlready: 'Ya te gusta',
        tsLoading: 'Cargando\u2026', tsLoadFail: 'No se pudieron cargar los t\u00edtulos. Int\u00e9ntalo de nuevo.', tsRetry: 'Reintentar'
      }
    });
  }

  var MIN_PICK = 3;
  var BATCH = 12;
  var MAX_CONCURRENT = 3;
  var gridSeq = 0;

  function userKey() {
    try {
      if (typeof A.userKey === 'function') {
        var k = A.userKey();
        if (k) { return String(k); }
      }
    } catch (e) { /* fall back below */ }
    var c = A.api();
    if (!c) { return ''; }
    var sid = '', uid = '';
    try { sid = typeof c.serverId === 'function' ? (c.serverId() || '') : (c.serverId || ''); } catch (e2) { sid = ''; }
    try { uid = typeof c.getCurrentUserId === 'function' ? (c.getCurrentUserId() || '') : ''; } catch (e3) { uid = ''; }
    return sid + ':' + uid;
  }

  function notify(message, opts) {
    if (typeof A.nfToast === 'function') {
      try { return A.nfToast(message, opts); } catch (e) { /* ignore */ }
    }
    if (typeof A.toast === 'function') {
      try { return A.toast(message, opts); } catch (e) { /* ignore */ }
    }
    return null;
  }

  function formatPick(n) {
    var s = String(A.t('tsPick'));
    return s.replace('{0}', String(MIN_PICK)).replace('{1}', String(n));
  }

  function isLiked(it) {
    return !!(it && it.UserData && it.UserData.Likes === true);
  }

  function isDisliked(it) {
    if (typeof A.isDisliked === 'function') {
      try { return !!A.isDisliked(it); } catch (e) { /* fall back below */ }
    }
    return !!(it && it.UserData && it.UserData.Likes === false);
  }

  function typeLabel(it) {
    if (it && it.Type === 'Series') {
      return typeof A.translate === 'function' ? A.translate('typeSeries', 'Series') : A.t('typeSeries');
    }
    return typeof A.translate === 'function' ? A.translate('typeFilm', 'Film') : A.t('typeFilm');
  }

  function likeOne(item, expectedUk) {
    var uk = expectedUk || userKey();
    if (!uk || (expectedUk && userKey() !== expectedUk)) {
      return Promise.reject(new Error('user changed'));
    }
    if (isLiked(item)) { return Promise.resolve(true); }
    if (typeof A.setLike === 'function') {
      if (!A.api() || userKey() !== uk) {
        return Promise.reject(new Error('user changed'));
      }
      try {
        return Promise.resolve(A.setLike(item, true)).then(function (res) {
          if (userKey() !== uk) { throw new Error('user changed'); }
          return res;
        });
      } catch (e) {
        return Promise.reject(e);
      }
    }
    var c = A.api();
    if (!c || !item || !item.Id || typeof c.ajax !== 'function' || typeof c.getUrl !== 'function' || userKey() !== uk) {
      return Promise.reject(new Error('no api'));
    }
    var uid = typeof c.getCurrentUserId === 'function' ? c.getCurrentUserId() : '';
    if (!uid) {
      return Promise.reject(new Error('no api'));
    }
    var q = { userId: uid, likes: true };
    var req;
    try {
      req = c.ajax({
        type: 'POST',
        url: c.getUrl('UserItems/' + item.Id + '/Rating', q)
      });
    } catch (e) {
      return Promise.reject(e);
    }
    return Promise.resolve(req).then(function () {
      if (userKey() !== uk || !A.api()) { throw new Error('user changed'); }
      if (!item.UserData) { item.UserData = {}; }
      item.UserData.Likes = true;
      if (typeof A.forgetItem === 'function') { A.forgetItem(item.Id); }
      return true;
    });
  }

  /* Bounded concurrency: at most `max` promises in flight at once, keeping
     results in the original order. Never rejects; each slot is { ok, error }.
     shouldStop aborts pending launches (panel closed or account switched). */
  function runPool(list, worker, max, shouldStop) {
    return new Promise(function (resolve) {
      var results = new Array(list.length);
      var next = 0;
      var active = 0;
      var done = 0;
      var settled = false;
      function finish() {
        if (settled) { return; }
        settled = true;
        resolve(results);
      }
      function stops() {
        return !!(shouldStop && shouldStop());
      }
      if (!list.length) {
        finish();
        return;
      }
      function launch() {
        if (settled) { return; }
        if (stops()) {
          finish();
          return;
        }
        while (active < max && next < list.length) {
          (function (i) {
            active++;
            next++;
            Promise.resolve().then(function () {
              if (stops()) {
                results[i] = { ok: false, error: new Error('stopped'), stopped: true };
                return;
              }
              return worker(list[i], i);
            }).then(function (val) {
              if (!results[i]) { results[i] = { ok: true, value: val }; }
            }, function (err) {
              results[i] = { ok: false, error: err };
            }).then(function () {
              active--;
              done++;
              if (settled) { return; }
              if (stops()) {
                finish();
              } else if (done === list.length) {
                finish();
              } else {
                launch();
              }
            });
          })(next);
        }
      }
      launch();
    });
  }

  function openTaste() {
    var state = { closed: false, gen: 0, handle: null, uk: userKey() };
    state.handle = A.panel({
      cls: 'nf-taste-panel',
      title: A.t('tsTitle'),
      onClose: function () {
        state.closed = true;
        state.gen++;
      },
      build: function (body, node) {
        build(body, node, state);
      }
    });
  }

  function build(body, node, state) {
    var root = A.el('div', 'nf-taste');
    root.appendChild(A.el('p', 'nf-taste-intro', A.t('tsIntro')));

    var status = A.el('p', 'nf-taste-status');
    status.setAttribute('role', 'alert');
    status.hidden = true;
    root.appendChild(status);

    var loading = A.el('p', 'nf-taste-state nf-taste-loading', A.t('tsLoading'));
    loading.setAttribute('role', 'status');
    root.appendChild(loading);

    var errorBox = A.el('div', 'nf-taste-state nf-taste-error');
    errorBox.setAttribute('role', 'alert');
    errorBox.hidden = true;
    errorBox.appendChild(A.el('p', 'nf-taste-error-msg', A.t('tsLoadFail')));
    var retry = A.el('button', 'nf-taste-btn nf-taste-retry', A.t('tsRetry'));
    retry.type = 'button';
    errorBox.appendChild(retry);
    root.appendChild(errorBox);

    var empty = A.el('p', 'nf-taste-state nf-taste-empty', A.t('tsNoItems'));
    empty.setAttribute('role', 'status');
    empty.hidden = true;
    root.appendChild(empty);

    gridSeq++;
    var grid = A.el('div', 'nf-taste-grid');
    grid.id = 'nf-taste-grid-' + gridSeq;
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', A.t('tsTitle'));
    root.appendChild(grid);

    var moreWrap = A.el('div', 'nf-taste-more-wrap');
    var more = A.el('button', 'nf-taste-more', A.t('tsMore'));
    more.type = 'button';
    more.setAttribute('aria-controls', grid.id);
    more.hidden = true;
    moreWrap.hidden = true;
    moreWrap.appendChild(more);
    root.appendChild(moreWrap);

    var foot = A.el('div', 'nf-taste-foot');
    var count = A.el('p', 'nf-taste-count');
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    var actions = A.el('div', 'nf-taste-actions');
    var cancel = A.el('button', 'nf-taste-btn nf-taste-cancel', A.t('tsClose'));
    cancel.type = 'button';
    var save = A.el('button', 'nf-taste-btn nf-taste-save', A.t('tsSave'));
    save.type = 'button';
    save.disabled = true;
    actions.appendChild(cancel);
    actions.appendChild(save);
    foot.appendChild(count);
    foot.appendChild(actions);
    root.appendChild(foot);

    body.appendChild(root);

    var all = [];
    var shown = 0;
    var picked = new Set();
    var saving = false;

    function paintCount() {
      count.textContent = formatPick(picked.size);
      save.textContent = A.t(saving ? 'tsSaving' : 'tsSave');
      save.disabled = saving || picked.size < MIN_PICK;
    }

    function syncBusy() {
      Array.prototype.forEach.call(grid.children, function (c) {
        if (c && 'disabled' in c) { c.disabled = saving; }
      });
      more.disabled = saving;
      cancel.disabled = saving;
      if (saving) {
        root.setAttribute('aria-busy', 'true');
      } else {
        root.removeAttribute('aria-busy');
      }
      root.classList.toggle('is-saving', saving);
      paintCount();
    }

    function setView(mode) {
      loading.hidden = mode !== 'loading';
      errorBox.hidden = mode !== 'error';
      empty.hidden = mode !== 'empty';
      grid.hidden = mode !== 'grid';
      moreWrap.hidden = mode !== 'grid';
      if (mode === 'grid') {
        more.hidden = true;
      }
    }

    function toggleCard(item, card) {
      if (saving || state.closed || !node.isConnected) { return; }
      if (state.uk && userKey() !== state.uk) { return; }
      if (picked.has(item)) {
        picked.delete(item);
      } else {
        picked.add(item);
      }
      var on = picked.has(item);
      card.classList.toggle('is-picked', on);
      card.setAttribute('aria-pressed', String(on));
      paintCount();
    }

    function makeCard(item) {
      var card = A.el('button', 'nf-taste-card');
      card.type = 'button';
      card.setAttribute('aria-pressed', 'false');

      var poster = A.el('span', 'nf-taste-poster');
      var tag = item.ImageTags && item.ImageTags.Primary;
      var url = null;
      if (tag && typeof A.imageUrl === 'function') {
        try { url = A.imageUrl(item.Id, 'Primary', tag, 300); } catch (e) { url = null; }
      }
      var fallbackIcon = item.Type === 'Series' ? 'tv' : 'movie';
      if (url) {
        var img = A.el('img', 'nf-taste-poster-img');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = url;
        img.addEventListener('error', function () {
          if (img.parentNode === poster) {
            poster.removeChild(img);
            var ph = A.el('span', 'nf-taste-ph');
            ph.appendChild(A.icon(fallbackIcon));
            poster.appendChild(ph);
          }
        });
        poster.appendChild(img);
      } else {
        var ph = A.el('span', 'nf-taste-ph');
        ph.appendChild(A.icon(fallbackIcon));
        poster.appendChild(ph);
      }

      var check = A.el('span', 'nf-taste-check');
      check.setAttribute('aria-hidden', 'true');
      check.appendChild(A.icon('check'));
      poster.appendChild(check);
      card.appendChild(poster);

      var info = A.el('span', 'nf-taste-info');
      info.appendChild(A.el('span', 'nf-taste-name', item.Name || ''));
      var meta = A.el('span', 'nf-taste-meta');
      meta.appendChild(A.el('span', 'nf-taste-type', typeLabel(item)));
      if (item.ProductionYear) {
        meta.appendChild(A.el('span', 'nf-taste-year', String(item.ProductionYear)));
      }
      if (isLiked(item)) {
        meta.appendChild(A.el('span', 'nf-taste-liked', A.t('tsAlready')));
      }
      info.appendChild(meta);
      card.appendChild(info);

      card.addEventListener('click', function () {
        toggleCard(item, card);
      });
      card.addEventListener('keydown', function (e) {
        var key = e.key;
        if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
          e.preventDefault();
          if (!e.repeat) { toggleCard(item, card); }
        }
      });
      return card;
    }

    function appendBatch(focusFirst) {
      if (!all.length) { return; }
      var end = Math.min(all.length, shown + BATCH);
      var firstNew = null;
      for (var i = shown; i < end; i++) {
        var card = makeCard(all[i]);
        grid.appendChild(card);
        if (!firstNew) { firstNew = card; }
      }
      shown = end;
      more.hidden = shown >= all.length;
      moreWrap.hidden = more.hidden;
      if (focusFirst && firstNew && firstNew.isConnected) {
        try { firstNew.focus({ preventScroll: true }); } catch (e) { try { firstNew.focus(); } catch (e2) { /* ignore */ } }
        if (firstNew.scrollIntoView) {
          try { firstNew.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e3) { /* ignore */ }
        }
      }
    }

    function load() {
      if (state.closed || !node.isConnected || saving) { return; }
      var loadUk = userKey();
      if (!loadUk || (state.uk && loadUk !== state.uk)) { return; }
      state.gen++;
      var gen = state.gen;
      all = [];
      shown = 0;
      picked.clear();
      grid.textContent = '';
      status.hidden = true;
      status.textContent = '';
      setView('loading');
      paintCount();
      more.hidden = true;
      moreWrap.hidden = true;

      var c = A.api();
      var uid = c && typeof c.getCurrentUserId === 'function' ? c.getCurrentUserId() : '';
      if (!c || !uid || typeof c.getItems !== 'function') {
        setView('error');
        return;
      }
      var query = {
        IncludeItemTypes: 'Movie,Series',
        Recursive: true,
        SortBy: 'Random',
        Limit: 48,
        Fields: 'Genres,ProductionYear,CommunityRating,Overview',
        ImageTypeLimit: 1,
        EnableImageTypes: 'Primary',
        EnableUserData: true
      };
      var req;
      try {
        req = c.getItems(uid, query);
      } catch (e) {
        req = Promise.reject(e);
      }
      Promise.resolve(req).then(function (res) {
        if (state.closed || gen !== state.gen || !node.isConnected || userKey() !== loadUk) { return; }
        var raw = Array.isArray(res) ? res : ((res && Array.isArray(res.Items)) ? res.Items : []);
        raw = raw.filter(function (it) { return !!(it && it.Id); });
        var filtered = raw.filter(function (it) { return !isDisliked(it) && !isLiked(it); });
        all = filtered;
        if (!all.length) {
          setView('empty');
          paintCount();
          return;
        }
        setView('grid');
        appendBatch(false);
        paintCount();
      }, function () {
        if (state.closed || gen !== state.gen || !node.isConnected || userKey() !== loadUk) { return; }
        setView('error');
        paintCount();
      });
    }

    function startSave() {
      if (saving || state.closed || picked.size < MIN_PICK) { return; }
      var uk = userKey();
      if (!uk || !A.api() || (state.uk && uk !== state.uk)) { return; }
      var chosen = [];
      picked.forEach(function (it) { chosen.push(it); });
      if (!chosen.length) { return; }
      saving = true;
      status.hidden = true;
      status.textContent = '';
      status.classList.remove('is-error');
      syncBusy();

      runPool(chosen, function (item) {
        return likeOne(item, uk);
      }, MAX_CONCURRENT, function () {
        return state.closed || !node.isConnected || userKey() !== uk;
      }).then(function (results) {
        saving = false;
        if (state.closed || !node.isConnected || userKey() !== uk) { return; }
        var failed = [];
        results.forEach(function (r, i) {
          if (!r || !r.ok) { failed.push(chosen[i]); }
        });
        if (failed.length) {
          syncBusy();
          status.textContent = A.t('tsFail');
          status.hidden = false;
          status.classList.add('is-error');
          try { if (!save.disabled) { save.focus({ preventScroll: true }); } } catch (e) { /* ignore */ }
          notify(A.t('tsFail'), { error: true });
          if (typeof A.schedule === 'function') { A.schedule(); }
          return;
        }
        notify(A.t('tsDone'), { duration: 3000 });
        if (typeof A.schedule === 'function') { A.schedule(); }
        if (state.handle && typeof state.handle.isOpen === 'function' && state.handle.isOpen()) {
          state.handle.close();
        } else if (typeof A.closePanel === 'function' && node.isConnected) {
          A.closePanel();
        }
      });
    }

    more.addEventListener('click', function () {
      if (saving || state.closed || !node.isConnected) { return; }
      appendBatch(true);
    });
    retry.addEventListener('click', function () {
      if (saving || state.closed || !node.isConnected) { return; }
      load();
    });
    save.addEventListener('click', startSave);
    cancel.addEventListener('click', function () {
      if (saving || state.closed) { return; }
      if (state.handle && typeof state.handle.isOpen === 'function' && state.handle.isOpen()) {
        state.handle.close();
      } else if (typeof A.closePanel === 'function') {
        A.closePanel();
      }
    });

    paintCount();
    load();
  }

  A.openTaste = openTaste;
  if (Array.isArray(A.menuItems) && !A.menuItems.some(function (m) { return m && m.label === 'meTaste'; })) {
    A.menuItems.push({ icon: 'auto_awesome', label: 'meTaste', run: openTaste });
  }
})();
