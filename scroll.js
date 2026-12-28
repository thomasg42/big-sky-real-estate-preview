// Pinned section and resize loop adapted from FGA scroll-engine.js (Platinum Peak, rev 7b).
(function (W) {
  'use strict';
  var D = document, html = D.documentElement;
  function $(s, r) { return (r || D).querySelector(s); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function band(p, a, b) { return clamp((p - a) / (b - a), 0, 1); }
  function ease(t) { return t * t * (3 - 2 * t); }
  var SE = W.SE = { clamp: clamp, band: band, ease: ease };

  SE.create = function (o) {
    o = o || {};
    var E = { still: true, hh: 64, parts: [] }, stillFns = [], layoutFns = [];
    var header = $(o.header || 'header'), hero = o.hero ? $(o.hero) : null, demo = o.demo ? $(o.demo) : null;
    var mq = W.matchMedia(o.reduce || '(prefers-reduced-motion: reduce)');
    var shortMq = W.matchMedia(o.short || '(orientation: landscape) and (max-height: 500px)');
    var dirty = true, ticking = false, lastY = -1, solid = null;
    function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
    E.req = req;
    E.touch = function () { dirty = true; req(); };
    // 0 when the section's top meets `top`, 1 when its sticky stage reaches the section's end
    E.pin = function (sec, stage, top) {
      var sp = sec.offsetHeight - stage.offsetHeight;
      return sp < 2 ? 0 : clamp((top - sec.getBoundingClientRect().top) / sp, 0, 1);
    };
    // a part: { read(vh) -> state, or null to skip this frame; write(state, now); reset(); resize() }
    E.add = function (part) { E.parts.push(part); return part; };
    E.pinned = function (sec, stage, fn, opt) {
      sec = typeof sec === 'string' ? $(sec) : sec;
      stage = typeof stage === 'string' ? $(stage, sec) : stage;
      opt = opt || {};
      var last = -1;
      return E.add({
        read: function (vh) {
          var r = sec.getBoundingClientRect();
          if (r.top > vh * (opt.ahead || 2.5) || r.bottom < -vh) return null; // far away: skip the work
          return E.pin(sec, stage, opt.top == null ? E.hh : opt.top);
        },
        write: function (p, now) { if (p !== last) { last = p; fn(p, now); } },
        reset: function () { last = -1; if (opt.reset) opt.reset(); },
        resize: function () { last = -1; } // the toolbar changed the stage height: draw again
      });
    };
    E.onStill = function (fn) { stillFns.push(fn); };
    function frame(now) {
      ticking = false;
      var vh = W.innerHeight, t = now || performance.now();
      if (hero && header) {
        var s = hero.getBoundingClientRect().bottom < E.hh + vh * (o.solidAt == null ? 0.2 : o.solidAt);
        if (s !== solid) { solid = s; header.classList.toggle('solid', s); }
      }
      if (E.still) return;
      if (W.visualViewport && W.visualViewport.scale > 1.01) return;
      var y = W.scrollY;
      if (y === lastY && !dirty) return;
      lastY = y; dirty = false;
      var states = E.parts.map(function (p) { return p.read ? p.read(vh) : true; });           // read everything,
      E.parts.forEach(function (p, i) { if (states[i] !== null && p.write) p.write(states[i], t); }); // then write
    }
    function layout() {
      if (header) { E.hh = header.offsetHeight; html.style.setProperty('--h', E.hh + 'px'); }
      if (demo) html.style.setProperty('--demo', demo.offsetHeight + 'px');
      layoutFns.forEach(function (f) { f(); });
      E.parts.forEach(function (p) { if (p.reset) p.reset(); });
      dirty = true; req();
    }
    function apply() {
      E.still = mq.matches || shortMq.matches;
      html.classList.toggle('motion', !E.still);
      if (E.still) stillFns.forEach(function (f) { f(); });
      layout();
    }
    E.layout = layout;
    E.start = function () {
      [mq, shortMq].forEach(function (m) { if (m.addEventListener) m.addEventListener('change', apply); else if (m.addListener) m.addListener(apply); });
      W.addEventListener('scroll', req, { passive: true });
      var rz = 0, lw0 = W.innerWidth, lh0 = W.innerHeight;
      W.addEventListener('resize', function () {
        var w = W.innerWidth, h = W.innerHeight;
        if (w === lw0 && Math.abs(h - lh0) < 160) { E.parts.forEach(function (p) { if (p.resize) p.resize(); }); dirty = true; req(); return; }
        lw0 = w; lh0 = h; clearTimeout(rz); rz = setTimeout(layout, 120);
      });
      if (W.visualViewport) W.visualViewport.addEventListener('resize', req);
      W.addEventListener('pageshow', function () { dirty = true; req(); });
      apply();
      return E;
    };
    return E;
  };

})(window);
