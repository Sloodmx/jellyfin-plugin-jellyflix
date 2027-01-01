/* Jellyflix module: me
   What belongs to one user: playback choices (audio version, "still
   watching?"), thumbs up / down, and the full-screen panel shared by the
   pages Jellyflix adds itself (playback choices, history). */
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
      like: 'I like this', dislike: 'Not for me', meNotInterested: 'Not interested', meUndo: 'Undo', meDislikedTitle: 'Not interested', meDislikedHint: 'Titles you marked with a thumbs down. Remove the dislike to show them in suggestions again.', meDislikedEmpty: 'No titles marked as not interested.', meDislikedLoading: 'Loading\u2026', meDislikedRestore: 'Remove thumbs down', meDislikedRestored: 'Restored to suggestions', meDislikedToast: 'Marked as not interested', meDislikeFail: 'Could not update your rating. Try again.', meDislikedShort: 'Remove', meLoadFail: 'Could not be loaded. Try again.', meRetry: 'Retry'
    },
    fr: {
      meMenu: 'Langue et lecture', meAudio: 'Version audio', meAudioHint: 'Utilis\u00e9e pour tous les films et \u00e9pisodes, sur tous vos appareils. Si un fichier ne l\u2019a pas, la plus proche est choisie.',
      meAuto: 'Automatique', meAutoSub: 'Les r\u00e9glages de langue de Jellyfin', meVfq: 'Fran\u00e7ais du Qu\u00e9bec', meVff: 'Fran\u00e7ais de France', meVo: 'Version originale', meVoSub: 'La langue d\u2019origine du titre',
      meStill: 'Toujours l\u00e0\u00a0?', meStillHint: 'Demande avant l\u2019\u00e9pisode suivant quand personne n\u2019a rien touch\u00e9 depuis longtemps. Sur cet appareil seulement.',
      meOff: 'Jamais', meStill3: 'Apr\u00e8s 3 \u00e9pisodes', meStill5: 'Apr\u00e8s 5 \u00e9pisodes', meStill3Sub: 'et au moins 1 h 30', meStill5Sub: 'et au moins 2 h 30', meSaved: 'Enregistr\u00e9', meFailed: 'Pas enregistr\u00e9. R\u00e9essayez.',
      like: 'J\u2019aime', dislike: 'Pas pour moi', meNotInterested: 'Pas int\u00e9ress\u00e9', meUndo: 'Annuler', meDislikedTitle: 'Pas int\u00e9ress\u00e9s', meDislikedHint: 'Titres marqu\u00e9s d\u2019un pouce vers le bas. Retirez le pouce vers le bas pour les revoir dans les suggestions.', meDislikedEmpty: 'Aucun titre marqu\u00e9 comme pas int\u00e9ress\u00e9.', meDislikedLoading: 'Chargement\u2026', meDislikedRestore: 'Retirer le pouce vers le bas', meDislikedRestored: 'De retour dans les suggestions', meDislikedToast: 'Marqu\u00e9 comme pas int\u00e9ress\u00e9', meDislikeFail: 'Impossible de mettre \u00e0 jour votre note. R\u00e9essayez.', meDislikedShort: 'Retirer', meLoadFail: 'Chargement impossible. R\u00e9essayez.', meRetry: 'R\u00e9essayer'
    },
    de: {
      meMenu: 'Sprache und Wiedergabe', meAudio: 'Tonfassung', meAudioHint: 'Gilt f\u00fcr alle Filme und Folgen auf allen Ger\u00e4ten. Fehlt sie, wird die \u00e4hnlichste gew\u00e4hlt.',
      meAuto: 'Automatisch', meAutoSub: 'Spracheinstellungen von Jellyfin', meVfq: 'Franz\u00f6sisch (Qu\u00e9bec)', meVff: 'Franz\u00f6sisch (Frankreich)', meVo: 'Originalfassung', meVoSub: 'Die Originalsprache des Titels',
      meStill: 'Noch da?', meStillHint: 'Fragt vor der n\u00e4chsten Folge nach, wenn lange nichts bedient wurde. Nur auf diesem Ger\u00e4t.',
      meOff: 'Nie', meStill3: 'Nach 3 Folgen', meStill5: 'Nach 5 Folgen', meStill3Sub: 'und mindestens 1,5 Std.', meStill5Sub: 'und mindestens 2,5 Std.', meSaved: 'Gespeichert', meFailed: 'Nicht gespeichert. Bitte erneut versuchen.',
      like: 'Gef\u00e4llt mir', dislike: 'Nichts f\u00fcr mich', meNotInterested: 'Nicht interessiert', meUndo: 'R\u00fcckg\u00e4ngig', meDislikedTitle: 'Nicht interessiert', meDislikedHint: 'Titel, die du mit Daumen runter markiert hast. Entferne die Markierung, um sie wieder in Vorschl\u00e4gen zu sehen.', meDislikedEmpty: 'Keine Titel als nicht interessiert markiert.', meDislikedLoading: 'Wird geladen\u2026', meDislikedRestore: 'Daumen runter entfernen', meDislikedRestored: 'Wieder in den Vorschl\u00e4gen', meDislikedToast: 'Als nicht interessiert markiert', meDislikeFail: 'Bewertung konnte nicht gespeichert werden. Bitte erneut versuchen.', meDislikedShort: 'Entfernen', meLoadFail: 'Konnte nicht geladen werden. Bitte erneut versuchen.', meRetry: 'Erneut versuchen'
    },
    es: {
      meMenu: 'Idioma y reproducci\u00f3n', meAudio: 'Versi\u00f3n de audio', meAudioHint: 'Para todas las pel\u00edculas y episodios, en todos tus dispositivos. Si un archivo no la tiene, se elige la m\u00e1s cercana.',
      meAuto: 'Autom\u00e1tica', meAutoSub: 'Los ajustes de idioma de Jellyfin', meVfq: 'Franc\u00e9s de Quebec', meVff: 'Franc\u00e9s de Francia', meVo: 'Versi\u00f3n original', meVoSub: 'El idioma original del t\u00edtulo',
      meStill: '\u00bfSigues ah\u00ed?', meStillHint: 'Pregunta antes del siguiente episodio si nadie ha tocado nada en mucho tiempo. Solo en este dispositivo.',
      meOff: 'Nunca', meStill3: 'Tras 3 episodios', meStill5: 'Tras 5 episodios', meStill3Sub: 'y al menos 1 h 30', meStill5Sub: 'y al menos 2 h 30', meSaved: 'Guardado', meFailed: 'No se pudo guardar. Int\u00e9ntalo de nuevo.',
      like: 'Me gusta', dislike: 'No es para m\u00ed', meNotInterested: 'No me interesa', meUndo: 'Deshacer', meDislikedTitle: 'No me interesa', meDislikedHint: 'T\u00edtulos que marcaste con un pulgar abajo. Quita la marca para volver a verlos en las sugerencias.', meDislikedEmpty: 'No hay t\u00edtulos marcados como no interesados.', meDislikedLoading: 'Cargando\u2026', meDislikedRestore: 'Quitar pulgar abajo', meDislikedRestored: 'De vuelta en las sugerencias', meDislikedToast: 'Marcado como no interesado', meDislikeFail: 'No se pudo actualizar tu valoraci\u00f3n. Int\u00e9ntalo de nuevo.', meDislikedShort: 'Quitar', meLoadFail: 'No se pudo cargar. Int\u00e9ntalo de nuevo.', meRetry: 'Reintentar'
    }
  });

  /* ---------------- full-screen panel ---------------- */

  var panel = null; // { node, opener, fromMenu, opts, scroll, picker }
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var DIRS = { 37: [-1, 0], 38: [0, -1], 39: [1, 0], 40: [0, 1] };
  var DIR_KEYS = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] };
  var BACK = { 27: 1, 8: 1, 461: 1, 10009: 1 };

  function visible(n) {
    return n.getClientRects().length > 0 && window.getComputedStyle(n).visibility !== 'hidden';
  }

  function stops() {
    return Array.prototype.filter.call((panel.picker ? panel.picker.node : panel.node).querySelectorAll(FOCUSABLE), visible);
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
    if (best) { focus(best); } else if (dir[1]) { (panel.node.querySelector('.is-scroller') || panel.scroll).scrollTop += dir[1] * 120; }
  }

  /* TV: a native select keeps every arrow of the remote. Its choices open as
     a list of buttons instead; the select stays the one source of truth. */
  function openPicker(select) {
    var node = A.el('div', 'nf-pick');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', select.getAttribute('aria-label') || '');
    var list = A.el('div', 'nf-pick-list');
    var current = null;
    Array.prototype.forEach.call(select.options, function (o, i) {
      var b = A.el('button', 'nf-pick-item', o.text);
      b.type = 'button';
      if (i === select.selectedIndex) {
        b.classList.add('is-on');
        b.setAttribute('aria-current', 'true');
        current = b;
      }
      b.addEventListener('click', function () {
        closePicker();
        if (i !== select.selectedIndex) {
          select.selectedIndex = i;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      list.appendChild(b);
    });
    node.appendChild(list);
    node.addEventListener('click', function (e) {
      if (e.target === node) { closePicker(); }
    });
    panel.node.appendChild(node);
    panel.picker = { node: node, select: select };
    focus(current || list.firstChild);
  }

  function closePicker() {
    var p = panel && panel.picker;
    if (!p) { return; }
    panel.picker = null;
    p.node.remove();
    focus(p.select);
  }

  window.addEventListener('keydown', function (e) {
    if (!panel || e.ctrlKey || e.altKey || e.metaKey) { return; }
    var tgt = e.target || {};
    var tag = (tgt.tagName || '').toUpperCase();
    var isField = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || !!tgt.isContentEditable;
    var dir = DIRS[e.keyCode] || DIR_KEYS[e.key || ''];
    var isTab = e.key === 'Tab' || e.keyCode === 9;
    var isBackspace = e.key === 'Backspace' || e.keyCode === 8;
    var isEnter = e.key === 'Enter' || e.keyCode === 13;
    var tvSelect = tag === 'SELECT' && A.isTv();
    if (tvSelect && isEnter) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) { openPicker(tgt); }
      return;
    }
    if (panel.picker && isEnter && e.repeat) {
      // OK still held from opening the list: do not choose with it.
      e.preventDefault();
    }
    if (isField && dir && !tvSelect) {
      // Leave arrows to the native text field / select / editor.
      e.stopImmediatePropagation();
      return;
    }
    var isBack = !!BACK[e.keyCode] || e.key === 'Escape' || e.key === 'Esc' || isBackspace;
    var handled = false;
    if (isBack && !(isField && isBackspace && !tvSelect)) {
      if (panel.picker) { closePicker(); } else { closePanel(); }
      handled = true;
    } else if (dir) {
      step(dir);
      handled = true;
    } else if (isTab) {
      var list = stops();
      var i = list.indexOf(document.activeElement);
      if (list.length) { focus(list[(i + (e.shiftKey ? list.length - 1 : 1) + list.length) % list.length]); }
      handled = true;
    }
    if (handled) { e.preventDefault(); }
    // Nothing behind the panel may react (shortcuts, player keys, TV rows).
    e.stopImmediatePropagation();
  }, true);

  /* The button that opens the profile menu in the layout on screen. */
  function profileButton() {
    var found = null;
    ['.nf-tab-profile', '.nf-tv-me', '.nf-profile-btn'].forEach(function (s) {
      var n = document.querySelector(s);
      if (!found && n && visible(n)) { found = n; }
    });
    return found;
  }

  function closePanel(leaving) {
    if (!panel) { return; }
    var p = panel;
    panel = null;
    document.documentElement.classList.remove('nf-panel-open');
    p.node.classList.add('is-closing');
    setTimeout(function () { p.node.remove(); }, A.reducedMotion ? 0 : 180);
    if (p.opts.onClose) { p.opts.onClose(); }
    if (!leaving) {
      // An entry of the profile menu is hidden again by now.
      var back = p.fromMenu ? profileButton() : p.opener;
      if (back && back.isConnected && visible(back)) {
        back.focus({ preventScroll: true });
      }
      dropEntry();
    }
    A.schedule();
  }

  /* opts: cls, title, build(body, node), onClose, popup (a box over the page;
     a click beside it does nothing, so it is not lost by accident) */
  function openPanel(opts) {
    closePanel(true);
    var opener = document.activeElement;
    var fromMenu = !!(opener && opener.closest && opener.closest('.nf-profile-menu'));
    A.chrome.closeMenu();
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
    var box = opts.popup ? node.appendChild(A.el('div', 'nf-panel-box')) : node;
    node.classList.toggle('is-popup', !!opts.popup);
    box.appendChild(head);
    box.appendChild(body);
    box.appendChild(x);
    node.addEventListener('mousedown', function (e) {
      if (opts.popup && e.target === node) { e.preventDefault(); } // keep the focus in the box
    });
    node.addEventListener('click', function (e) {
      if (e.target === node) {
        if (!opts.popup) { closePanel(); }
        return;
      }
      var a = e.target.closest('a[href]');
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        var rawHref = a.getAttribute('href') || '';
        if (rawHref.charAt(0) === '#') {
          e.preventDefault();
          leavePanelTo(rawHref);
        }
      }
    });
    document.body.appendChild(node);
    document.documentElement.classList.add('nf-panel-open');
    pushEntry();
    panel = { node: node, opener: opener && opener !== document.body ? opener : null, fromMenu: fromMenu, opts: opts, scroll: body, picker: null };
    opts.build(body, node);
    if (!node.contains(document.activeElement)) {
      focus(node.querySelector('[data-first]') || body.querySelector(FOCUSABLE) || x);
    }
    return { node: node, body: body, close: closePanel, isOpen: function () { return !!panel && panel.node === node; } };
  }

  /* The panel owns at most one history entry, tagged with a unique token and
     keeping the same address, so the Back button of a phone or browser
     closes it instead of leaving the page. The entry is removed on close
     (history.back()) or replaced when a title inside the panel is opened,
     never left behind as a duplicate step in the browser history. */
  var after = null;
  var swallow = false;
  var pushed = false;
  var pushedToken = null;
  var panelSeq = 0;

  function cleanHistoryState(state) {
    if (!state || typeof state !== 'object' || !('__jellyflixPanel' in state)) {
      return state;
    }
    var copy = Object.assign({}, state);
    delete copy.__jellyflixPanel;
    return copy;
  }

  function pushEntry() {
    if (pushed) { return; }
    try {
      var prev = window.history.state;
      var base = prev && typeof prev === 'object' ? cleanHistoryState(prev) : prev;
      panelSeq++;
      pushedToken = '__nf_' + Date.now() + '_' + panelSeq;
      var state = base && typeof base === 'object'
        ? Object.assign({}, base, { __jellyflixPanel: pushedToken })
        : { __jellyflixPanel: pushedToken };
      window.history.pushState(state, '', window.location.href);
      pushed = true;
    } catch (e) {
      pushed = false;
      pushedToken = null;
    }
  }

  function dropEntry(then) {
    if (!pushed) {
      if (then) { then(); }
      return;
    }
    var token = pushedToken;
    pushed = false;
    pushedToken = null;
    var cur = window.history.state;
    if (!token || !cur || cur.__jellyflixPanel !== token) {
      if (then) { then(); }
      return;
    }
    swallow = true;
    after = then || null;
    try {
      window.history.back();
    } catch (e) {
      swallow = false;
      after = null;
      if (then) { then(); }
    }
  }

  function leavePanelTo(target) {
    closePanel(true);
    if (pushed) {
      // Replace the panel's history entry with the destination: no stale
      // same-address entry is left behind to press Back through.
      pushed = false;
      pushedToken = null;
      try {
        window.location.replace(target);
      } catch (e) {
        window.location.hash = target;
      }
      setTimeout(function () {
        try {
          if (window.history.state && window.history.state.__jellyflixPanel) {
            window.history.replaceState(cleanHistoryState(window.history.state), '', window.location.href);
          }
        } catch (e) { /* state is optional */ }
      }, 0);
    } else {
      window.location.hash = target;
    }
  }

  window.addEventListener('popstate', function (e) {
    if (swallow) {
      swallow = false;
      e.stopImmediatePropagation();
      var f = after;
      after = null;
      if (f) { f(); }
      if (typeof A.schedule === 'function') { A.schedule(); }
    } else if (panel && pushed) {
      pushed = false;
      pushedToken = null;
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
      if (pushed) {
        pushed = false;
        pushedToken = null;
        try {
          if (window.history.state && window.history.state.__jellyflixPanel) {
            window.history.replaceState(cleanHistoryState(window.history.state), '', window.location.href);
          }
        } catch (e) { /* state is optional */ }
      }
      closePanel(true);
      if (typeof A.schedule === 'function') { A.schedule(); }
    }
  });

  A.panel = openPanel;
  A.closePanel = closePanel;
  A.panelOpen = function () { return !!panel; };

  /* One line under a list: loading, or a failure with a Retry button. The
     button stays while it works, so the keyboard keeps its place. */
  A.loadLine = function (again) {
    var node = A.el('div', 'nf-load');
    var text = A.el('p', 'nf-load-text');
    text.setAttribute('role', 'status');
    var b = A.el('button', 'nf-load-retry', A.t('meRetry'));
    b.type = 'button';
    b.hidden = true;
    b.addEventListener('click', again);
    node.appendChild(text);
    node.appendChild(b);
    return {
      node: node,
      loading: function () {
        node.hidden = false;
        text.textContent = A.t('meDislikedLoading');
        if (document.activeElement !== b) { b.hidden = true; }
      },
      failed: function (message) {
        node.hidden = false;
        text.textContent = message;
        b.hidden = false;
      },
      /* next(): what takes the focus if the button had it */
      done: function (next) {
        var had = document.activeElement === b;
        node.hidden = true;
        text.textContent = '';
        b.hidden = true;
        if (had) { focus(next()); }
      }
    };
  };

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

  function userKey() {
    try {
      return typeof A.userKey === 'function' ? String(A.userKey() || '') : '';
    } catch (e) {
      return '';
    }
  }

  function stillKey() {
    return A.api().getCurrentUserId() + '-stillWatchingPrompt';
  }

  function read(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function write(key, v) {
    try { window.localStorage.setItem(key, v); } catch (e) { /* private mode */ }
  }

  /* The web client has this prompt but leaves it off: on unless refused.
     Only checked when the signed-in user changes, not on every run(). */
  function stillDefault() {
    if (read(stillKey()) === null) { write(stillKey(), 'default'); }
  }

  var stillUser = null;
  function ensureStillDefault() {
    var c = A.api();
    if (!c) { return; }
    var uid = c.getCurrentUserId();
    if (!uid || uid === stillUser) { return; }
    stillUser = uid;
    stillDefault();
  }

  function toast(message, opts) {
    if (typeof A.nfToast === 'function') {
      return A.nfToast(message, opts);
    }
    if (typeof A.toast === 'function') {
      try { return A.toast(message, opts); } catch (e) { /* ignore */ }
    }
    return null;
  }

  function typeLabel(it) {
    if (it.Type === 'Series') {
      return typeof A.translate === 'function' ? A.translate('typeSeries', 'TV Shows') : A.t('typeSeries');
    }
    return typeof A.translate === 'function' ? A.translate('typeFilm', 'Movie') : A.t('typeFilm');
  }

  /* "Not interested" list in the panel, so every accidental thumbs down can
     be reviewed and undone. The server's Dislikes filter means "not liked"
     and returns unrated titles too: go through all of it, one page at a time
     while the panel is open, and keep the real thumbs down as they come. */
  var DISLIKED_PAGE = 500;

  function dislikedList(node, sectionEl) {
    var box = A.el('div', 'nf-me-disliked');
    var empty = A.el('p', 'nf-me-hint', A.t('meDislikedEmpty'));
    empty.hidden = true;
    var line = A.loadLine(scan);
    sectionEl.appendChild(box);
    sectionEl.appendChild(empty);
    sectionEl.appendChild(line.node);
    var at = 0;
    var seen = Object.create(null);
    var busy = false;
    var complete = false;

    function paintEmpty() {
      empty.hidden = !complete || !!box.firstChild;
    }

    function restoreRow(it, row, btn) {
      if (btn.disabled) { return; }
      btn.disabled = true;
      setLike(it, null).then(function () {
        delete dislikedNow[it.Id];
        row.remove();
        paintEmpty();
        toast(A.t('meDislikedRestored'), { duration: 3000 });
      }, function () {
        btn.disabled = false;
      });
    }

    function addRow(it) {
      dislikedNow[it.Id] = true;
      var row = A.el('div', 'nf-me-disliked-row');
      var pic = A.el('span', 'nf-me-disliked-pic');
      var url = A.backdropOf ? A.backdropOf(it, 240) : null;
      if (!url && it.ImageTags && it.ImageTags.Primary) {
        url = A.imageUrl(it.Id, 'Primary', it.ImageTags.Primary, 240);
      }
      if (url) {
        pic.style.backgroundImage = 'url("' + url + '")';
      }
      row.appendChild(pic);
      var txt = A.el('span', 'nf-me-disliked-txt');
      txt.appendChild(A.el('b', null, it.Name || ''));
      var sub = [typeLabel(it), it.ProductionYear].filter(Boolean).join(' \u00b7 ');
      if (sub) {
        txt.appendChild(A.el('small', null, sub));
      }
      row.appendChild(txt);
      var btn = A.el('button', 'nf-me-restore');
      btn.type = 'button';
      btn.setAttribute('aria-label', A.t('meDislikedRestore') + (it.Name ? ' \u2014 ' + it.Name : ''));
      btn.appendChild(A.el('span', 'nf-me-restore-long', A.t('meDislikedRestore')));
      btn.appendChild(A.el('span', 'nf-me-restore-short', A.t('meDislikedShort')));
      btn.addEventListener('click', function () { restoreRow(it, row, btn); });
      row.appendChild(btn);
      box.appendChild(row);
      return btn;
    }

    function scan() {
      if (busy || complete) { return; }
      busy = true;
      line.loading();
      var uk = userKey();
      var first = null;
      function page() {
        var c = A.api();
        if (!c) { return Promise.reject(new Error('signed out')); }
        return c.getItems(c.getCurrentUserId(), {
          Filters: 'Dislikes', Recursive: true, IncludeItemTypes: 'Movie,Series',
          SortBy: 'SortName', SortOrder: 'Ascending', StartIndex: at, Limit: DISLIKED_PAGE,
          EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1,
          EnableUserData: true, EnableTotalRecordCount: false
        }).then(function (r) {
          if (!node.isConnected || userKey() !== uk) { return; }
          var batch = (r && r.Items) || [];
          var fresh = 0;
          at += batch.length;
          batch.forEach(function (it) {
            if (!it || seen[it.Id]) { return; }
            seen[it.Id] = true;
            fresh++;
            if (A.isDisliked(it)) {
              var btn = addRow(it);
              first = first || btn;
            }
          });
          if (batch.length >= DISLIKED_PAGE && fresh) { return page(); }
          busy = false;
          complete = true;
          line.done(function () { return first || node.querySelector('.nf-panel-close'); });
          paintEmpty();
        });
      }
      Promise.resolve().then(page).catch(function () {
        busy = false;
        if (node.isConnected && userKey() === uk) { line.failed(A.t('meLoadFail')); }
      });
    }

    scan();
  }

  function openChoices() {
    var cleanupPanel = null;
    A.panel({
      cls: 'nf-panel-me',
      title: A.t('meMenu'),
      onClose: function () {
        if (cleanupPanel) { cleanupPanel(); }
      },
      build: function (body, node) {
        var c = A.api();
        if (!c) { return; }
        var url = c.getUrl('Jellyflix/Me');
        var uk = userKey();
        var uid = typeof c.getCurrentUserId === 'function' ? (c.getCurrentUserId() || '') : '';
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
        var disliked = section(A.t('meDislikedTitle'), A.t('meDislikedHint'));
        dislikedList(node, disliked);
        body.appendChild(note);

        var focusMoved = false;
        var loadingFocus = true;
        var focusTimer = null;
        function onUserEvent() { focusMoved = true; }
        function onFocusIn() {
          if (!loadingFocus) { focusMoved = true; }
        }
        node.addEventListener('pointerdown', onUserEvent, true);
        node.addEventListener('mousedown', onUserEvent, true);
        node.addEventListener('touchstart', onUserEvent, true);
        node.addEventListener('keydown', onUserEvent, true);
        node.addEventListener('focusin', onFocusIn, true);
        focusTimer = setTimeout(function () {
          focusTimer = null;
          loadingFocus = false;
        }, 0);
        function cleanupFocusWatch() {
          if (focusTimer) {
            clearTimeout(focusTimer);
            focusTimer = null;
          }
          node.removeEventListener('pointerdown', onUserEvent, true);
          node.removeEventListener('mousedown', onUserEvent, true);
          node.removeEventListener('touchstart', onUserEvent, true);
          node.removeEventListener('keydown', onUserEvent, true);
          node.removeEventListener('focusin', onFocusIn, true);
        }
        cleanupPanel = cleanupFocusWatch;

        var savedAudio = '';
        var audioPaint = null;
        var audioSeq = 0;
        var audioChain = Promise.resolve();

        function reconcileAudio(seq) {
          if (userKey() !== uk || !node.isConnected) { return; }
          var req;
          try {
            req = c.getJSON(url);
          } catch (e) {
            return;
          }
          Promise.resolve(req).then(function (me) {
            if (userKey() !== uk || !node.isConnected || seq !== audioSeq) { return; }
            savedAudio = (me && me.Audio) || '';
            if (audioPaint) { audioPaint(savedAudio); }
          }).catch(function () { /* keep last known state */ });
        }

        function onPickAudio(v, paint) {
          if (userKey() !== uk || !node.isConnected) {
            if (paint) { paint(savedAudio); }
            return;
          }
          note.textContent = '';
          audioPaint = paint;
          var seq = ++audioSeq;
          var prev = audioChain;
          var run = prev.then(function () {
            var cc = A.api();
            if (!cc || userKey() !== uk || !node.isConnected) {
              return { aborted: true };
            }
            var uidNow = typeof cc.getCurrentUserId === 'function' ? (cc.getCurrentUserId() || '') : '';
            if (!uidNow || (uid && uidNow !== uid)) {
              return { aborted: true };
            }
            return Promise.resolve(cc.ajax({
              type: 'POST',
              url: url,
              data: JSON.stringify({ Audio: v }),
              contentType: 'application/json'
            })).then(function () {
              return { ok: true };
            });
          }).then(function (res) {
            if (res && res.aborted) {
              if (seq === audioSeq && userKey() === uk && node.isConnected && paint) {
                paint(savedAudio);
              }
              return;
            }
            if (userKey() !== uk || !node.isConnected) { return; }
            savedAudio = v;
            if (seq === audioSeq) {
              note.textContent = A.t('meSaved');
              A.changed('audio');
            }
          }, function () {
            if (userKey() !== uk || !node.isConnected) { return; }
            if (seq !== audioSeq) { return; }
            if (paint) { paint(savedAudio); }
            note.textContent = A.t('meFailed');
            // Conflicting or unknown server state: read the saved choice again.
            reconcileAudio(seq);
          });
          audioChain = run.then(function () {}, function () {});
        }

        if (!uid || !uk) {
          note.textContent = A.t('meFailed');
          cleanupFocusWatch();
          return;
        }
        var readReq;
        try {
          readReq = c.getJSON(url);
        } catch (e) {
          readReq = Promise.reject(e);
        }
        Promise.resolve(readReq).then(function (me) {
          if (userKey() !== uk || !node.isConnected) {
            cleanupFocusWatch();
            return;
          }
          savedAudio = (me && me.Audio) || '';
          audio.appendChild(A.choices([
            ['', A.t('meAuto'), A.t('meAutoSub')],
            ['VFQ', A.t('meVfq'), 'VFQ'],
            ['VFF', A.t('meVff'), 'VFF'],
            ['VO', A.t('meVo'), A.t('meVoSub')]
          ], savedAudio, onPickAudio));
          cleanupFocusWatch();
          if (!focusMoved && node.contains(document.activeElement)) {
            focus(audio.querySelector('.is-on'));
          }
        }).catch(function () {
          cleanupFocusWatch();
          if (userKey() !== uk || !node.isConnected) { return; }
          note.textContent = A.t('meLoadFail');
        });
      }
    });
  }

  A.menuItems.push({ icon: 'tune', label: 'meMenu', run: openChoices });

  /* ---------------- thumbs ----------------
     Jellyfin's own per-user rating (likes: true / false / none), so nothing
     new is stored. Disliking hides the title from recommendation rows,
     search/library cards in the current session and lists it in the panel
     above; Undo (or the panel button) restores the previous rating via the
     native DELETE / POST Rating endpoint. */
  A.isDisliked = function (it) {
    return !!(it && it.UserData && it.UserData.Likes === false);
  };

  var hiddenCards = {};
  var dislikedNow = {};
  var likeOps = Object.create(null);

  A.isDislikedId = function (id) {
    return !!dislikedNow[id];
  };

  function syncThumbs(id) {
    document.querySelectorAll('.nf-thumb[data-thumb-id="' + id + '"]').forEach(function (b) {
      if (typeof b._paintThumb === 'function') {
        b._paintThumb();
      }
    });
  }

  function hideFocusTarget(node) {
    var row = node.closest && node.closest('.nf-row');
    if (row) {
      var wraps = Array.prototype.slice.call(row.querySelectorAll('.nf-card-wrap, .nf-row-track > .nf-card'));
      var i = wraps.indexOf(node);
      if (i >= 0) {
        return wraps[i + 1] || wraps[i - 1] || row.querySelector('.nf-row-title');
      }
    }
    var container = node.closest && node.closest('.itemsContainer, .searchResults, .verticalSection, .listView');
    if (container) {
      var cards = Array.prototype.slice.call(container.querySelectorAll('.card[data-id]:not(.nf-disliked-hidden), .amb-nf-card'));
      var card = node.closest && node.closest('.card[data-id]');
      var j = cards.indexOf(card || node);
      if (j >= 0) {
        return cards[j + 1] || cards[j - 1];
      }
    }
    return null;
  }

  function focusNodeEl(node) {
    if (!node || !node.isConnected) { return; }
    var target = node.matches && node.matches('.nf-card-wrap') ? node.querySelector('.nf-card') : node;
    if (!target) { return; }
    if (/^H[1-6]$/.test(target.tagName || '')) {
      target.setAttribute('tabindex', '-1');
    }
    try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  function hideDislikedCards(id) {
    if (!hiddenCards[id]) {
      hiddenCards[id] = [];
    }
    var sel = '.nf-row:not([data-row="continue"]):not([data-row="requests"]):not([data-row="mylist"]) .nf-card[data-id="' + id + '"], ' +
      '.amb-top10-item[data-id="' + id + '"], ' +
      '.card[data-id="' + id + '"]:not(.nf-card):not(.amb-login-card)';
    var focusTarget = null;
    Array.prototype.forEach.call(document.querySelectorAll(sel), function (node) {
      var hide = node.closest('.nf-card-wrap') || node;
      if (hide.classList.contains('nf-disliked-hidden')) {
        return;
      }
      if (hide.contains(document.activeElement)) {
        focusTarget = hideFocusTarget(hide) || focusTarget;
      }
      hide.classList.add('nf-disliked-hidden');
      if (hiddenCards[id].indexOf(hide) < 0) {
        hiddenCards[id].push(hide);
      }
    });
    if (focusTarget) {
      focusNodeEl(focusTarget);
    }
  }

  function restoreDislikedCards(id) {
    var nodes = hiddenCards[id] || [];
    nodes.forEach(function (n) {
      if (n && n.classList) {
        n.classList.remove('nf-disliked-hidden');
      }
    });
    delete hiddenCards[id];
  }

  /* opts.quiet: the caller reports a failure itself. */
  function setLike(item, value, opts) {
    var quiet = !!(opts && opts.quiet);
    var c = A.api();
    if (!c || !item || !item.Id) {
      if (!quiet) { toast(A.t('meDislikeFail'), { error: true }); }
      return Promise.reject(new Error('no item'));
    }
    var id = item.Id;
    var uk = userKey();
    var uid = typeof c.getCurrentUserId === 'function' ? (c.getCurrentUserId() || '') : '';
    if (!uk || !uid) {
      if (!quiet) { toast(A.t('meDislikeFail'), { error: true }); }
      return Promise.reject(new Error('signed out'));
    }
    var key = uk + '|' + id;
    var initial = item.UserData && typeof item.UserData.Likes === 'boolean' ? item.UserData.Likes : null;
    var state = likeOps[key];
    if (!state) {
      state = { tail: Promise.resolve(), seq: 0, active: 0, confirmed: initial };
      likeOps[key] = state;
    }
    state.seq++;
    state.active++;
    var seq = state.seq;
    function apply(v) {
      if (!item.UserData) { item.UserData = {}; }
      if (v === null) {
        delete item.UserData.Likes;
      } else {
        item.UserData.Likes = v;
      }
      syncThumbs(id);
    }
    function applyDisliked(v) {
      if (v === false) {
        dislikedNow[id] = true;
        hideDislikedCards(id);
      } else {
        delete dislikedNow[id];
        restoreDislikedCards(id);
      }
    }
    function cleanup() {
      state.active--;
      if (state.active <= 0 && likeOps[key] === state) {
        delete likeOps[key];
      }
    }
    function userChangedError() {
      var err = new Error('user changed');
      err.userChanged = true;
      return err;
    }
    apply(value);
    var prevTail = state.tail;
    var run = prevTail.then(function () {
      if (userKey() !== uk || !A.api()) {
        throw userChangedError();
      }
      var cc = A.api();
      var uidNow = typeof cc.getCurrentUserId === 'function' ? (cc.getCurrentUserId() || '') : '';
      if (!uidNow || uidNow !== uid) {
        throw userChangedError();
      }
      var q = { userId: uidNow };
      if (value !== null) { q.likes = value; }
      return cc.ajax({
        type: value === null ? 'DELETE' : 'POST',
        url: cc.getUrl('UserItems/' + id + '/Rating', q)
      });
    }).then(function () {
      if (userKey() !== uk || !A.api()) {
        cleanup();
        throw userChangedError();
      }
      var confirmedBefore = state.confirmed;
      state.confirmed = value;
      A.forgetItem(id);
      if (seq === state.seq) {
        apply(value);
        applyDisliked(value);
        if (value === false) {
          toast(A.t('meDislikedToast'), {
            actionLabel: A.t('meUndo'),
            duration: 8000,
            onAction: function () {
              if (userKey() !== uk || !A.api()) { return; }
              setLike(item, confirmedBefore).then(function () {
                if (userKey() !== uk) { return; }
                A.schedule();
                toast(A.t('meDislikedRestored'), { duration: 3000 });
              }, function () { /* setLike already showed the error */ });
            }
          });
        }
        document.dispatchEvent(new CustomEvent('jellyflix:stale', { detail: { reason: 'liked' } }));
        if (typeof A.schedule === 'function') {
          A.schedule();
        }
      }
      cleanup();
      return value;
    }, function (err) {
      cleanup();
      var changed = !!(err && err.userChanged);
      if (userKey() !== uk) {
        throw changed ? err : userChangedError();
      }
      if (seq === state.seq) {
        apply(state.confirmed);
        applyDisliked(state.confirmed);
        if (!changed && !quiet) {
          toast(A.t('meDislikeFail'), { error: true });
        }
        document.dispatchEvent(new CustomEvent('jellyflix:stale', { detail: { reason: 'liked' } }));
        if (typeof A.schedule === 'function') {
          A.schedule();
        }
      }
      throw err;
    });
    state.tail = run.then(function () {}, function () {});
    return run;
  }

  A.setLike = setLike;

  /* Rating buttons live on the movie/series details page (A.thumbs); cards
     stay clean and never show a hover-only thumb control. */
  A.thumbs = function (item) {
    var btns = [[true, 'thumb_up', 'like'], [false, 'thumb_down', 'dislike']].map(function (d) {
      // show-focus enlarges the focused button: the web client sets it on TV only.
      var b = A.el('button', 'button-flat detailButton emby-button ' + (A.isTv() ? 'show-focus ' : '') + 'focusable nf-thumb nf-thumb-' + (d[0] ? 'up' : 'down'));
      b.type = 'button';
      b.title = A.t(d[2]);
      b.setAttribute('aria-label', b.title);
      b.setAttribute('data-thumb-id', item.Id);
      var i = A.icon(d[1]);
      i.classList.add('detailButton-icon');
      b.appendChild(i);
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (b._busy) { return; }
        var current = item.UserData && typeof item.UserData.Likes === 'boolean' ? item.UserData.Likes : null;
        var next = current === d[0] ? null : d[0];
        setLike(item, next).catch(function () { /* rolled back in setLike */ });
      });
      b._is = d[0];
      return b;
    });
    function paint() {
      var now = item.UserData && typeof item.UserData.Likes === 'boolean' ? item.UserData.Likes : null;
      btns.forEach(function (b) {
        b.classList.toggle('is-on', now === b._is);
        b.setAttribute('aria-pressed', String(now === b._is));
      });
    }
    btns.forEach(function (b) { b._paintThumb = paint; });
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

  document.addEventListener('jellyflix:user', function () {
    genreCache = {};
    stillUser = null;
    hiddenCards = {};
    dislikedNow = {};
    likeOps = Object.create(null);
    if (panel) {
      closePanel();
    }
    if (typeof A.schedule === 'function') {
      A.schedule();
    }
  });

  A.module('me', {
    run: function (route) {
      if (!A.api()) { return; }
      ensureStillDefault();
      if (route === '/details') { placeThumbs(); }
    }
  });
})();
