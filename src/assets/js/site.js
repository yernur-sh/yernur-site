// Small enhancements; every page works fully without this file.
// 1. Mobile menu toggle for the header page links (the links stay visible when JS is off).
// 2. The language switch already opens the same page in the other language; this keeps a #fragment as well,
//    e.g. /en/contact/#request -> /ru/contact/#request.
// Loaded in the <head> without "defer" (iteration 4): the "js" class is set before the first paint, so the mobile
// menu is collapsed in the very first frame and the header never jumps. Everything else waits for DOMContentLoaded.
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  document.addEventListener('DOMContentLoaded', function () {
    var toggle = document.querySelector('.menu-toggle');
    var nav = document.getElementById('site-nav');

    if (toggle && nav) {
      toggle.hidden = false;
      var setOpen = function (open) {
        toggle.setAttribute('aria-expanded', String(open));
        nav.classList.toggle('is-open', open);
      };
      toggle.addEventListener('click', function () {
        setOpen(toggle.getAttribute('aria-expanded') !== 'true');
      });
      nav.addEventListener('click', function (event) {
        if (event.target.closest('a')) setOpen(false);
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
          setOpen(false);
          toggle.focus();
        }
      });
    }

    var links = Array.prototype.slice.call(document.querySelectorAll('[data-lang-link]'));
    var bases = links.map(function (link) { return link.getAttribute('href'); });
    var updateAll = function () {
      var hash = window.location.hash;
      var keep = /^#[A-Za-z][\w-]*$/.test(hash) && hash !== '#content' && hash !== '#top' ? hash : '';
      links.forEach(function (link, i) { link.setAttribute('href', bases[i] + keep); });
    };
    links.forEach(function (link) { link.addEventListener('click', updateAll); });
    window.addEventListener('hashchange', updateAll);
    updateAll();
  });
})();
