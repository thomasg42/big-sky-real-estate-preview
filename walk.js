// Built on the same pinned-section engine and horizontal gestures as the hero.
// Only listing photos. Keep the full extent of the source frame at every size.
(() => {
  const views = window.houseRoute;
  if (!views?.length) return;
  const walk = find('#walk');
  const el = selector => find(selector, walk);
  const stage = el('.walk-stage');
  const visual = el('.walk-visual');
  const select = el('select');
  const last = views.length - 1;
  const finish = el('.walk-finish');
  const back = el('.walk-return');
  const sources = new Map();
  const starts = new Map();
  const label = n => String(n).padStart(2,'0');
  let index = -1;
  let seq = 0;
  let active;
  for (const [i, view] of views.entries()) {
    if (starts.has(view.chapter)) continue;
    starts.set(view.chapter,i);
    select.add(new Option(label(view.chapter)+'   '+view.title, i));
  }

  function loadView(i) {
    const id = views[i].photo;
    if (!sources.has(id)) {
      const shot = new Image();
      shot.alt = captions[id-1];
      shot.src = 'media/martingale-'+label(id)+'.jpg';
      shot.decoding = 'async';
      sources.set(id,shot);
    }
    return sources.get(id);
  }
  // Wait for decode before switching so quick scrubs never flash a blank image.
  async function show(i) {
    if (index === i) return;
    index = i;
    const change = ++seq;
    const view = views[i];
    const shot = loadView(i);
    for (const n of [i+1,i-1,i+2]) if (views[n]) loadView(n);
    try { await shot.decode(); } catch { if (change === seq) index = -1; return; }
    if (seq !== change) return;
    if (shot !== active) {
      const prev = active;
      shot.classList.remove('current');
      visual.append(shot);
      // The preceding image stays opaque behind its replacement during a short dissolve.
      if (prev && !engine.still) {
        void shot.offsetWidth;
        setTimeout(() => { if (active !== prev) prev.remove(); },300);
      } else if (prev) prev.remove();
      shot.classList.add('current');
      for (const im of visual.children) im.setAttribute('aria-hidden', String(shot !== im));
      active = shot;
    }
    stage.dataset.walkIndex = String(i+1);
    stage.dataset.walkPhoto = String(view.photo);
    el('.walk-count').textContent = 'View '+label(i+1)+' / '+views.length;
    el('h2').textContent = view.title;
    el('.walk-note').textContent = view.caption;
    el('.walk-track i').style.transform = 'scaleX('+((i+1)/views.length)+')';
    select.value = String(starts.get(view.chapter));
    el('[data-step="-1"]').setAttribute('aria-disabled',String(i===0));
    el('[data-step="1"]').setAttribute('aria-disabled',String(i===last));
    const refocus = [finish,back].includes(document.activeElement);
    finish.hidden = i===last;
    back.hidden = !finish.hidden;
    if (refocus) (i===last ? back : finish).focus({preventScroll:true});
  }
  function go(i) {
    const target = Math.min(last,Math.max(0,i));
    if (!engine.still) {
      const h = walk.offsetHeight - stage.offsetHeight;
      const y = scrollY + walk.getBoundingClientRect().top - engine.hh;
      window.scrollTo({top:y + h * target / last,behavior:'instant'});
    }
    show(target);
  }
  function move(n) { if (index+n>=0 && index+n<=last) go(index+n); }
  select.onchange = () => go(Number(select.value));
  finish.onclick = () => go(last);
  carousel(stage, move);
  stage.addEventListener('keydown', ev => {
    if (ev.target === select || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const action = {ArrowRight:()=>move(1),ArrowLeft:()=>move(-1),End:()=>go(last),Home:()=>go(0)}[ev.key];
    if (typeof action === 'function') {ev.preventDefault();action();}
  });
  function hint() {
    el('.walk-help').textContent = engine.still ? 'Swipe or use the arrows' : 'Scroll or swipe through the home';
  }
  walk.style.setProperty('--steps',last);
  const open = find('.walk-open');
  if (!open) return; // walkthrough is now the film in #tour
  walk.hidden = false;
  open.hidden = false;
  open.addEventListener('click', () => {
    show(0);
    requestAnimationFrame(() => {
      if (!engine.still) go(0);
      visual.focus({preventScroll:true});
    });
  });
  show(0);
  hint();
  engine.pinned(walk,stage,progress=>show(Math.round(progress*last)));
  engine.onStill(hint);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',hint);
  window.matchMedia('(orientation: landscape) and (max-height: 500px)').addEventListener('change',hint);
  engine.layout();
})();
