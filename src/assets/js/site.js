// Small enhancements; the page works fully without this file.
// 1. Mobile menu toggle (the nav stays visible when JS is off).
// 2. Language switch keeps the current section: /en/#projects -> /ru/#projects.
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
      var keep = /^#[A-Za-z][\w-]*$/.test(hash) ? hash : '';
      links.forEach(function (link, i) { link.setAttribute('href', bases[i] + keep); });
    };
    links.forEach(function (link) { link.addEventListener('click', updateAll); });
    window.addEventListener('hashchange', updateAll);
    updateAll();
  });
})();
