'use strict';
// The homes slide sideways: swipe, trackpad, arrow keys or the two buttons. Nothing moves by itself.
(() => {
  const row = find('.properties'), arrows = find('.row-arrows'), buttons = all('button', arrows);
  const cards = all('.property', row);
  arrows.hidden = false;
  const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
  const sync = () => {
    buttons[0].disabled = row.scrollLeft < 4;
    buttons[1].disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 4;
  };
  buttons.forEach(button => button.addEventListener('click', () => {
    const page = Math.max(1, Math.floor((row.clientWidth - 40) / step()));
    row.scrollBy({left:Number(button.dataset.row) * page * step(), behavior:reduce.matches ? 'auto' : 'smooth'});
  }));
  row.addEventListener('scroll', sync, {passive:true});
  new ResizeObserver(sync).observe(row);
  sync();
})();
// The brokerage's own numbers count up once, the first time they are on screen, and always finish on the published figure.
(() => {
  const numbers = all('.numbers strong').map(node => ({node, text:node.textContent, parts:node.textContent.match(/^(\$?)([\d.]+)(.*)$/)}))
    .filter(item => item.parts);
  if (!numbers.length || engine.still || !('IntersectionObserver' in window)) return;
  const show = (item, share) => {
    const [, before, value, after] = item.parts, places = (value.split('.')[1] || '').length;
    item.node.textContent = share >= 1 ? item.text : before + (value * share).toFixed(places) + after;
  };
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    numbers.forEach(item => { item.node.setAttribute('role', 'img'); item.node.setAttribute('aria-label', item.text); });
    const start = performance.now();
    requestAnimationFrame(function tick(now) {
      const time = engine.still ? 1 : Math.min(1, Math.max(0, now - start) / 1400);
      numbers.forEach(item => show(item, 1 - Math.pow(1 - time, 3)));
      if (time < 1) requestAnimationFrame(tick);
    });
  }, {threshold:.45});
  watcher.observe(find('.numbers ul'));
})();
