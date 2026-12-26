/* Jellyflix module: chapters
   A chapter list in the player. The marks on the seek bar are the web
   client's own (43-chapters.css shows them again); the list drives the seek
   bar, so jumping also works while a file is being transcoded. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A || !A.panel) { return; }

  A.addStrings({
    en: { chTitle: 'Chapters', chN: 'Chapter {0}' }, fr: { chTitle: 'Chapitres', chN: 'Chapitre {0}' }, de: { chTitle: 'Kapitel', chN: 'Kapitel {0}' }, es: { chTitle: 'Cap\u00edtulos', chN: 'Cap\u00edtulo {0}' }
  });

  function tr(jfKey, ourKey) {
    var fb = (typeof A.t === 'function' ? A.t(ourKey) : '') || ourKey;
    if (typeof A.translate === 'function') {
      try { return A.translate(jfKey, fb); } catch (e) { /* fall back */ }
    }
    return fb;
  }

  var activePanel = null;

  function clock(ticks) {
    var s = Math.floor(ticks / 10000000);
    var h = Math.floor(s / 3600);
    var m = Math.floor(s % 3600 / 60);
    var two = function (n) { return ('0' + n).slice(-2); };
    return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
  }

  function slider() {
    return document.querySelector('#videoOsdPage .osdPositionSlider');
  }

  function open(item) {
    if (!item || !item.Chapters || item.Chapters.length < 2 || !item.RunTimeTicks) { return; }
    var list = item.Chapters;
    var s = slider();
    var now = s && item.RunTimeTicks ? parseFloat(s.value) / 100 * item.RunTimeTicks : 0;
    var cur = 0;
    list.forEach(function (c, i) { if (c.StartPositionTicks <= now + 10000000) { cur = i; } });
    activePanel = A.panel({
      cls: 'nf-panel-chapters',
      title: tr('Chapters', 'chTitle'),
      onClose: function () { activePanel = null; },
      build: function (body) {
        list.forEach(function (c, i) {
          var b = A.el('button', 'nf-ch' + (i === cur ? ' is-on' : ''));
          b.type = 'button';
          if (i === cur) { b.setAttribute('data-first', ''); b.setAttribute('aria-current', 'true'); }
          if (c.ImageTag) {
            var pic = A.el('span', 'nf-ch-pic');
            var api = A.api();
            if (api && api.getScaledImageUrl) {
              pic.style.backgroundImage = 'url("' + api.getScaledImageUrl(item.Id, { maxWidth: 320, tag: c.ImageTag, type: 'Chapter', index: i }) + '")';
            }
            b.appendChild(pic);
          }
          // Files without chapter names get a translated numbered label.
          var plain = /^chapter 0*(\d+)$/i.exec(c.Name || String(i + 1));
          b.appendChild(A.el('span', 'nf-ch-name', plain || !c.Name ? A.t('chN', plain ? plain[1] : i + 1) : c.Name));
          b.appendChild(A.el('span', 'nf-ch-time', clock(c.StartPositionTicks)));
          b.addEventListener('click', function () {
            var sl = slider();
            if (sl && item.RunTimeTicks) {
              sl.value = c.StartPositionTicks / item.RunTimeTicks * 100;
              sl.dispatchEvent(new Event('change', { bubbles: true }));
            }
            A.closePanel();
          });
          body.appendChild(b);
        });
      }
    });
  }

  A.module('chapters', {
    route: function (route) {
      if (route !== '/video') {
        var old = document.querySelector('.nf-btn-chapters');
        if (old) { old.remove(); }
        if (activePanel && activePanel.isOpen()) { activePanel.close(); }
      }
    },
    run: function (route) {
      var item = route === '/video' && A.playing ? A.playing() : null;
      var anchor = route === '/video' ? document.querySelector('#videoOsdPage .btnVideoOsdSettings') : null;
      var b = document.querySelector('#videoOsdPage .nf-btn-chapters');
      var want = !!(item && item.Chapters && item.Chapters.length > 1 && item.RunTimeTicks);
      if (!want || !anchor) {
        if (b) { b.remove(); }
        if (!want && activePanel && activePanel.isOpen()) { activePanel.close(); }
        return;
      }
      if (!b) {
        b = A.el('button', 'nf-btn-chapters autoSize paper-icon-button-light show-focus');
        b.type = 'button';
        b.title = tr('Chapters', 'chTitle');
        b.setAttribute('aria-label', b.title);
        var i = A.icon('list');
        i.classList.add('xlargePaperIconButton');
        b.appendChild(i);
        b.addEventListener('click', function () { open(A.playing()); });
        anchor.parentNode.insertBefore(b, anchor);
      }
    }
  });
})();
