/* Rio "Working with Rio" section - standalone script (from assets/js/animations.js)
   - splits the heading into words and reveals it, fades in the eyebrow
   - pinned scroll scene: one point per scroll step, the photo wheel turns with scroll */
(function () {
  'use strict';
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!window.gsap || reduced) { root.classList.remove('has-motion'); return; }

  var gsap = window.gsap;
  if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
  var ST = window.ScrollTrigger;
  // phones: the address bar hides / shows while scrolling and changes the viewport height;
  // re-measuring the pinned sections then makes the page jump (white flash at the top) - ignore those
  if (ST) ST.config({ ignoreMobileResize: true });
  var isTouch = matchMedia('(pointer: coarse)').matches;
  var EASE = 'expo.out';
  // ---------------------------------------------------------------- split headings into word masks
  function splitWords(el) {
    var out = document.createDocumentFragment();
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { out.appendChild(document.createTextNode(' ')); return; }
          out.appendChild(mask(document.createTextNode(part)));
        });
      } else if (node.nodeType === 1 && !node.classList.contains('line-mask')) {
        var words = node.textContent.split(/\s+/).filter(Boolean);
        words.forEach(function (w, i) {
          var clone = node.cloneNode(false); clone.textContent = w;
          out.appendChild(mask(clone));
          if (i < words.length - 1) out.appendChild(document.createTextNode(' '));
        });
      } else { out.appendChild(node); }
    });
    el.textContent = '';
    el.appendChild(out);
  }
  function mask(child) {
    var m = document.createElement('span'); m.className = 'line-mask is-word';
    var i = document.createElement('span'); i.className = 'line-inner';
    i.appendChild(child); m.appendChild(i); return m;
  }
  document.querySelectorAll('[data-split]').forEach(function (el) {
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    splitWords(el);
    Array.prototype.forEach.call(el.children, function (c) { c.setAttribute('aria-hidden', 'true'); });
    gsap.to(el.querySelectorAll('.line-inner'), {
      yPercent: 0, y: 0, transform: 'translateY(0%)', duration: 1.1, ease: EASE, stagger: 0.045,
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  // ---------------------------------------------------------------- generic reveals (blur → focus)
  document.querySelectorAll('[data-reveal]').forEach(function (el) {
    gsap.to(el, { opacity: 1, y: 0, transform: 'none', filter: 'blur(0px)', duration: 1, ease: EASE,
      scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });

  // ---------------------------------------------------------------- working with Rio: pinned scene, one point per scroll step, photo wheel turns
  var jx = document.querySelector('[data-jx]');
  if (jx) {
    var jxSteps = jx.querySelectorAll('[data-jx-step]'), jxChips = jx.querySelectorAll('[data-jx-go]'),
        jxWheel = jx.querySelector('[data-jx-wheel]'), jxLabel = jx.querySelector('[data-jx-label]'),
        jxN = jxSteps.length, jxCur = -1, jxST = null, jxLT = 0;
    var jxSet = function (i) {
      if (i === jxCur) return;
      var first = jxCur < 0; jxCur = i;
      jxSteps.forEach(function (s, k) { s.classList.toggle('is-on', k === i); s.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
      jxChips.forEach(function (s, k) { s.classList.toggle('is-on', k === i); if (k === i) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current'); });
      if (jxLabel) {
        var txt = jxSteps[i].querySelector('.jx__title').textContent;
        if (first) jxLabel.textContent = txt;
        else { var lp = jxLabel.parentNode; lp.classList.add('is-swap'); clearTimeout(jxLT); jxLT = setTimeout(function () { jxLabel.textContent = txt; lp.classList.remove('is-swap'); }, 280); }
      }
    };
    jxSet(0);
    // reveal the wheel the first time the section scrolls into view
    if (ST && !reduced) {
      jx.classList.add('has-reveal');
      ST.create({ trigger: jx, start: 'top 65%', once: true, onEnter: function () { jx.classList.add('is-in'); } });
    }
    if (ST && !reduced) {
      jx.classList.add('is-scrolly');
      // the wheel turns smoothly with scroll: one photo slot per quarter of the steps, plus a little drift
      var jxRot = 0, jxTo = 0, jxRaf = 0;
      var jxTick = function () {
        jxRot += (jxTo - jxRot) * 0.08;
        jxWheel.style.setProperty('--rot', jxRot.toFixed(3) + 'deg');
        jxRaf = Math.abs(jxTo - jxRot) > 0.01 ? requestAnimationFrame(jxTick) : 0;
      };
      jxST = ST.create({ trigger: jx, start: 'top bottom', end: 'bottom top',
        onUpdate: function (self) {
          jxTo = -self.progress * 150;
          if (!jxRaf) jxRaf = requestAnimationFrame(jxTick);
        } });
      var jxPin = ST.create({ trigger: jx, start: 'top top', end: 'bottom bottom',
        onUpdate: function (self) {
          jx.style.setProperty('--jp', self.progress.toFixed(4));
          jxSet(Math.min(jxN - 1, Math.floor(self.progress * jxN * 0.999 + 0.0001)));
        } });
      jxST = jxPin;
      ST.refresh();
    }
    jxChips.forEach(function (c, i) {
      c.addEventListener('click', function () {
        if (!jxST) { jxSet(i); return; }
        var y = jxST.start + (jxST.end - jxST.start) * ((i + 0.5) / jxN);
        if (window.RIO && RIO.lenis) RIO.lenis.scrollTo(y, { duration: 1.2 }); else window.scrollTo({ top: y, behavior: 'smooth' });
      });
    });
  }

  window.addEventListener('load', function () { if (ST) ST.refresh(); });
})();
