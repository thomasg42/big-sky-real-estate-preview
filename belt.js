'use strict';
// Lifestyle belt: the tiles travel across the screen by themselves, scrolling the page pushes them along,
// and a finger or mouse can drag them. The three planes in each picture shift as a tile crosses the screen.
(() => {
  const view = find('.belt-window', belt), track = find('.belt-track', belt), first = find('.belt-set', belt);
  const pause = find('.belt-pause', belt);
  let step = 0, tiles = [], x = 0, push = 0, stopped = false, held = false, hover = false, near = false;
  let raf = 0, last = 0, lastY = scrollY, drag = null, dragged = false, wide = innerWidth;

  function measure() {
    wide = belt.clientWidth;
    step = first.getBoundingClientRect().width;
    if (engine.still || !step) return;
    // Enough copies that the belt never shows an empty end. Copies are for the eye only, not for screen readers.
    for (let need = Math.ceil(wide / step) + 1; track.children.length < need;) {
      const copy = first.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      all('a', copy).forEach(link => { link.tabIndex = -1; });
      track.append(copy);
      if (near) all('.scene', copy).forEach(prepareScene);
    }
    tiles = all('.tile', track).map(tile => ({tile, mid:tile.offsetLeft + tile.offsetWidth / 2, shown:9}));
    draw();
  }
  function draw() {
    x = ((x % step) + step) % step;
    track.style.transform = 'translate3d(' + (-x).toFixed(2) + 'px,0,0)';
    for (const item of tiles) {
      const at = Math.max(-1.3, Math.min(1.3, ((item.mid - x) / wide) * 2 - 1));
      if (Math.abs(at - item.shown) > .0004) item.tile.style.setProperty('--x', (item.shown = at).toFixed(4));
    }
  }
  function frame(now) {
    raf = 0;
    if (!near || engine.still || !step) return;
    const dt = Math.min(50, now - last) / 1000;
    last = now;
    const cruise = stopped || held || hover || drag || find('dialog[open]') ? 0 : Math.max(30, Math.min(58, wide * .036));
    if (!drag) {
      x += (cruise + push) * dt;
      push *= Math.pow(.02, dt);
      if (Math.abs(push) < 1) push = 0;
    }
    draw();
    if (cruise || push || drag) go();
  }
  function go() {
    if (raf || !near || document.hidden || engine.still) return;
    if (!last || performance.now() - last > 100) last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  pause.addEventListener('click', () => {
    stopped = !stopped;
    if (stopped) push = 0;
    pause.setAttribute('aria-pressed', String(stopped));
    pause.setAttribute('aria-label', stopped ? 'Start the moving pictures' : 'Pause the moving pictures');
    find('use', pause).setAttribute('href', stopped ? '#i-play' : '#i-pause');
    go();
  });
  view.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') hover = true; });
  view.addEventListener('pointerleave', () => { hover = false; go(); });
  // A keyboard visitor gets a still belt with the focused tile fully on screen.
  view.addEventListener('focusin', event => {
    if (!event.target.matches(':focus-visible') || engine.still) return;
    held = true; push = 0; view.scrollLeft = 0;
    const tile = event.target.closest('.tile');
    x = tile.offsetLeft - Math.max(12, (wide - tile.offsetWidth) / 2);
    draw();
  });
  view.addEventListener('focusout', () => { held = false; go(); });

  view.addEventListener('dragstart', event => event.preventDefault());
  view.addEventListener('pointerdown', event => {
    if (engine.still || event.button) return;
    dragged = false;
    drag = {id:event.pointerId, from:event.clientX, at:event.clientX, time:event.timeStamp, speed:0};
    go();
  });
  view.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!dragged && Math.abs(event.clientX - drag.from) < 7) return;
    if (!dragged) { dragged = true; drag.at = event.clientX; view.setPointerCapture(drag.id); }
    const move = drag.at - event.clientX, time = Math.max(8, event.timeStamp - drag.time);
    x += move;
    drag.speed = drag.speed * .6 + (move / time * 1000) * .4;
    drag.at = event.clientX; drag.time = event.timeStamp;
  });
  const drop = event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (dragged && !stopped && event.timeStamp - drag.time < 90) push = Math.max(-1600, Math.min(1600, drag.speed));
    drag = null;
    go();
  };
  view.addEventListener('pointerup', drop);
  view.addEventListener('pointercancel', drop);
  view.addEventListener('click', event => { if (dragged) { event.preventDefault(); dragged = false; } }, true);
  view.addEventListener('wheel', event => {
    if (engine.still || event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.25) return;
    event.preventDefault();
    x += event.deltaX;
    draw();
  }, {passive:false});

  window.addEventListener('scroll', () => {
    const moved = scrollY - lastY;
    lastY = scrollY;
    if (!near || stopped || engine.still || Math.abs(moved) > innerHeight) return;
    push = Math.max(-420, Math.min(420, push + moved * 1.1));
    go();
  }, {passive:true});
  new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (!near) return;
    all('.scene', belt).forEach(prepareScene);
    last = 0;
    go();
  }, {rootMargin:'30% 0px'}).observe(belt);
  document.addEventListener('visibilitychange', () => { last = 0; go(); });
  all('dialog').forEach(panel => panel.addEventListener('close', go));
  new ResizeObserver(() => { measure(); go(); }).observe(belt);
  engine.onStill(() => { x = 0; track.style.transform = ''; tiles.forEach(item => item.tile.style.removeProperty('--x')); });
  reduce.addEventListener('change', () => setTimeout(() => { measure(); go(); }));
  measure();
  window.lifestyleBelt = {get x() { return x; }, get step() { return step; }, get moving() { return Boolean(raf); }};
})();
