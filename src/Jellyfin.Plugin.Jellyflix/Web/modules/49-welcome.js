/* Jellyflix module: welcome guide
   Pages written by the administrator (settings, Guide tab), shown in a pop-up
   the first time a user reaches Home, on whichever device that is. The server
   remembers who has closed it. It stays available in the profile menu. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.panel) { return; }

  A.addStrings({
    en: { wgMenu: 'Guide', wgNext: 'Next', wgBack: 'Back', wgDone: 'Get started', wgStep: 'Page {0} of {1}', wgLoadFail: 'The guide could not be loaded. Try again.' },
    fr: { wgMenu: 'Guide', wgNext: 'Suivant', wgBack: 'Retour', wgDone: 'C\u2019est parti', wgStep: 'Page {0} sur {1}', wgLoadFail: 'Impossible de charger le guide. R\u00e9essayez.' },
    de: { wgMenu: 'Anleitung', wgNext: 'Weiter', wgBack: 'Zur\u00fcck', wgDone: 'Los geht\u2019s', wgStep: 'Seite {0} von {1}', wgLoadFail: 'Die Anleitung konnte nicht geladen werden. Bitte erneut versuchen.' },
    es: { wgMenu: 'Gu\u00eda', wgNext: 'Siguiente', wgBack: 'Atr\u00e1s', wgDone: 'Empezar', wgStep: 'P\u00e1gina {0} de {1}', wgLoadFail: 'No se pudo cargar la gu\u00eda. Int\u00e9ntalo de nuevo.' }
  });

  var RETRY_MS = 60 * 1000;
  var askedFor = ''; // user already checked on this page load
  var nextAt = 0;

  function onHome() { return /^#\/home(\.html)?([?#]|$)/.test(window.location.hash); }

  /* The server checks addresses too, but a preview comes straight from the form. */
  function safeUrl(u) {
    u = String(u || '').trim();
    return /^https?:\/\/[^\s]+$/i.test(u) || /^\/[^/\\\s][^\\\s]*$/.test(u) ? u : '';
  }

  function serverAddress() {
    var c = A.api();
    var url = c && typeof c.serverAddress === 'function' ? c.serverAddress() : '';
    return String(url || window.location.origin).replace(/\/+$/, '');
  }

  function link(url, label, cls) {
    var a = A.el('a', cls, label);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  /* One paragraph per blank line. A remote cannot do much with a link: on a
     TV, addresses stay text. */
  function writeText(box, text) {
    text.replace(/\{server\}/gi, serverAddress).split(/\n\s*\n/).forEach(function (part) {
      if (!part.trim()) { return; }
      var p = A.el('p');
      part.trim().split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]\u00bb])/i).forEach(function (bit, i) {
        p.appendChild(i % 2 && !A.isTv() ? link(bit, bit) : document.createTextNode(bit));
      });
      box.appendChild(p);
    });
  }

  function buttons(page) {
    var box = A.el('div', 'nf-wg-links');
    [[page.Link1Label, page.Link1Url], [page.Link2Label, page.Link2Url]].forEach(function (l) {
      var url = safeUrl(l[1]);
      if (!url) { return; }
      if (A.isTv()) {
        var line = A.el('p', 'nf-wg-address');
        if (l[0]) { line.appendChild(A.el('b', null, l[0])); }
        line.appendChild(A.el('span', null, url.charAt(0) === '/' ? window.location.origin + url : url));
        box.appendChild(line);
        return;
      }
      box.appendChild(link(url, l[0] || url.replace(/^https?:\/\//i, ''), 'nf-wg-link'));
    });
    return box;
  }

  function show(pages, onClose) {
    var at = 0;
    var mainButton = null;

    /* Home is still loading behind and, on a TV, takes the focus once its rows
       are in: OK would then open a title under the guide. */
    function keepFocus(e) {
      var node = mainButton && mainButton.closest('.nf-panel');
      if (node && node.isConnected && !node.contains(e.target)) { mainButton.focus({ preventScroll: true }); }
    }

    document.addEventListener('focusin', keepFocus, true);
    var handle = A.panel({
      cls: 'nf-wg-panel',
      popup: true,
      title: A.t('wgMenu'),
      onClose: function () {
        document.removeEventListener('focusin', keepFocus, true);
        if (onClose) { onClose(); }
      },
      build: function (body) {
        var stage = A.el('div', 'nf-wg-stage');
        stage.setAttribute('aria-live', 'polite');
        var foot = A.el('div', 'nf-wg-foot');
        var back = A.el('button', 'nf-wg-btn', A.t('wgBack'));
        back.type = 'button';
        var steps = A.el('div', 'nf-wg-steps');
        steps.setAttribute('role', 'img');
        pages.forEach(function () { steps.appendChild(A.el('i')); });
        steps.hidden = pages.length < 2;
        var next = A.el('button', 'nf-wg-btn is-main');
        next.type = 'button';
        next.setAttribute('data-first', '');
        mainButton = next;
        foot.appendChild(back);
        foot.appendChild(steps);
        foot.appendChild(next);
        body.appendChild(stage);
        body.appendChild(foot);

        /* All pages share one cell: the box has the height of the tallest and
           the buttons stay in place from page to page. */
        var nodes = pages.map(function (page, i) {
          var node = A.el('div', 'nf-wg-page');
          var side = A.el('div', 'nf-wg-side');
          var num = A.el('span', 'nf-wg-num', String(i + 1));
          num.setAttribute('aria-hidden', 'true');
          var src = safeUrl(page.ImageUrl);
          if (src) {
            var img = A.el('img', 'nf-wg-img');
            img.alt = '';
            img.addEventListener('error', function () {
              side.replaceChild(num, img);
              node.classList.toggle('is-plain', pages.length < 2);
            });
            img.src = src;
            side.appendChild(img);
          } else {
            side.appendChild(num);
            // Nothing to count with a single page.
            node.classList.toggle('is-plain', pages.length < 2);
          }
          var main = A.el('div', 'nf-wg-main');
          if (page.Title) { main.appendChild(A.el('h1', 'nf-wg-title', page.Title)); }
          var text = A.el('div', 'nf-wg-text');
          writeText(text, String(page.Text || ''));
          main.appendChild(text);
          main.appendChild(buttons(page));
          node.appendChild(side);
          node.appendChild(main);
          stage.appendChild(node);
          return node;
        });

        function paint() {
          nodes.forEach(function (n, i) { n.classList.toggle('is-scroller', i === at); });
          nodes[at].scrollTop = 0;

          // Kept in place so Next does not move under the pointer.
          back.style.visibility = at ? '' : 'hidden';
          next.textContent = A.t(at === pages.length - 1 ? 'wgDone' : 'wgNext');
          steps.setAttribute('aria-label', A.t('wgStep').replace('{0}', at + 1).replace('{1}', pages.length));
          Array.prototype.forEach.call(steps.children, function (s, i) { s.classList.toggle('is-on', i <= at); });
        }

        back.addEventListener('click', function () {
          if (!at) { return; }
          at--;
          if (!at) { next.focus({ preventScroll: true }); }
          paint();
        });
        next.addEventListener('click', function () {
          if (at === pages.length - 1) { handle.close(); return; }
          at++;
          paint();
        });
        paint();
      }
    });
  }

  function load() {
    var c = A.api();
    return Promise.resolve(c.getJSON(c.getUrl('Jellyflix/Welcome')));
  }

  function openFromMenu() {
    var user = A.userKey();
    load().then(function (guide) {
      if (A.userKey() === user && guide.Pages.length) { show(guide.Pages); }
    }).catch(function () {
      if (A.nfToast) { A.nfToast(A.t('wgLoadFail'), { duration: 3000 }); }
    });
  }

  function openFirstTime(guide, user) {
    var hash = window.location.hash;
    show(guide.Pages, function () {
      // Pushed out by a page change: the user has not closed it, show it again later.
      if (window.location.hash !== hash || A.userKey() !== user) {
        askedFor = '';
        return;
      }
      var c = A.api();
      Promise.resolve(c.ajax({ type: 'POST', url: c.getUrl('Jellyflix/Welcome/Seen', { revision: guide.Revision }) }))
        .catch(function () { /* it will simply open once more */ });
    });
  }

  function ready() {
    return onHome() && !document.hidden && !A.panelOpen() && !A.chrome.menu() && A.chrome.ready();
  }

  A.module('welcome', {
    run: function () {
      if (!A.cfg.WelcomeEnabled || !ready() || Date.now() < nextAt) { return; }
      var user = A.userKey();
      if (!user || user === askedFor) { return; }
      askedFor = user;
      load().then(function (guide) {
        if (A.userKey() !== user || !guide.Open || !guide.Pages.length) { return; }
        if (ready()) { openFirstTime(guide, user); } else { askedFor = ''; }
      }).catch(function () {
        askedFor = '';
        nextAt = Date.now() + RETRY_MS;
      });
    }
  });

  A.menuItems.push({ icon: 'help_outline', label: 'wgMenu', run: openFromMenu, when: function () { return A.cfg.WelcomeEnabled; } });

  /* For the settings page: the pages as typed, nothing saved. */
  A.previewWelcome = function (pages) { show(pages); };
})();
