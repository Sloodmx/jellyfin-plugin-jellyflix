/* Jellyflix module: engines without the CSS :has() selector (before Chromium 105:
   LG webOS 22 and 23, old Android WebViews). A rule that uses it is dropped
   whole, so the few that decide what is on the page are written again in
   97-old-engines.css with a class, set here. Nothing runs on other engines. */
(function () {
  'use strict';
  var A = window.Jellyflix;
  var css = window.CSS;
  if (!A || !css || !css.supports || css.supports('selector(:has(a))')) { return; }

  /* LG webOS 6 (Chromium 79) has no gap between flex items either. */
  function flexGap() {
    var box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    box.appendChild(document.createElement('i'));
    box.appendChild(document.createElement('i'));
    document.documentElement.appendChild(box);
    var ok = box.scrollHeight === 1;
    document.documentElement.removeChild(box);
    return ok;
  }
  if (!flexGap()) { document.documentElement.classList.add('nh-nogap'); }

  function mark(selector, name, test) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (n) {
      var on = !!test(n);
      if (n.classList.contains(name) !== on) { n.classList.toggle(name, on); }
    });
  }
  function holds(selector) {
    return function (n) { return n.querySelector(selector); };
  }
  function followedBy(name) {
    return function (n) {
      for (var s = n.nextElementSibling; s; s = s.nextElementSibling) {
        if (s.classList.contains(name)) { return s; }
      }
      return null;
    };
  }
  var rowsAfter = followedBy('nf-rows');

  function fields() {
    mark('.amb-login-card .amb-float', 'nh-filled', function (n) {
      var input = n.querySelector('.emby-input');
      return input && input.value;
    });
  }
  document.addEventListener('input', fields, true);
  document.addEventListener('change', fields, true);

  function run() {
    mark('.homePage .homeSectionsContainer', 'nh-rows', rowsAfter);
    mark('.homePage .section0', 'nh-media', holds('.overflowBackdropCard[data-type="CollectionFolder"], .overflowBackdropCard[data-type="UserView"]'));
    mark('.nf-rows', 'nh-empty', holds('.nf-home-empty'));
    mark('.amb-hero.amb-skeleton', 'nh-empty', function (n) {
      var rows = rowsAfter(n);
      return rows && rows.querySelector('.nf-home-empty');
    });
    mark('.nf-card', 'nh-sub', holds('.nf-card-sub'));
    mark('.itemDetailPage.amb-nf', 'nh-tracks', holds('.amb-nf-tracks'));
    mark('.itemDetailPage.amb-nf', 'nh-files', holds('.amb-nf-files'));
    mark('.amb-nf-files', 'nh-none', function (n) { return !n.querySelector('.amb-nf-track:not([hidden])'); });
    mark('.itemDetailPage.amb-nf .btnUserRating', 'nh-on', holds('.ratingbutton-icon-withrating'));
    mark('body', 'nh-login', function () { return document.querySelector('#loginPage:not(.hide)'); });
    fields();
  }

  A.module('old-engines', { run: run, route: run });
})();
