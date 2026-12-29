'use strict';
const find = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const site = 'https://bigskyrealestate.com/';
const media = 'media/';
const viewing = find('#gallery');
const listingPhoto = index => media + 'martingale-' + String(index + 1).padStart(2, '0') + '.jpg';

function openPanel(id, focusId) {
  const panel = document.getElementById(id);
  const old = find('dialog[open]');
  if (old && old !== panel) old.close();
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  if (focusId) {
    const group = document.getElementById(focusId);
    const first = find('a,input,button', group);
    first?.focus({preventScroll: true});
    panel.scrollTop = group.offsetTop - find('.dialog-head', panel).offsetHeight - 12;
  }
}

all('[data-dialog]').forEach(button => {
  button.addEventListener('click', () => openPanel(button.dataset.dialog, button.dataset.focus));
});
all('dialog').forEach(panel => {
  find('[data-close]', panel).addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')) panel.close();
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) panel.close();
  });
});

// A horizontal gesture advances once, even during the inertial tail on a Mac trackpad.
function carousel(element, move) {
  let start = null;
  let delta = 0;
  let used = false;
  let lastWheel = 0;
  element.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.25) return;
    event.preventDefault();
    if (event.timeStamp - lastWheel > 240 || delta * event.deltaX < 0) {
      delta = 0;
      used = false;
    }
    lastWheel = event.timeStamp;
    delta += event.deltaX;
    if (!used && Math.abs(delta) > 38) {
      used = true;
      move(Math.sign(delta));
    }
  }, {passive:false});
  element.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  element.addEventListener('touchend', event => {
    if (!start || event.touches.length || window.visualViewport?.scale > 1.01) return;
    const end = event.changedTouches[0];
    const dx = start.clientX - end.clientX;
    const dy = start.clientY - end.clientY;
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) move(Math.sign(dx));
  }, {passive:true});
  element.addEventListener('touchcancel', () => { start = null; });
  all('[data-step]', element).forEach(button => {
    button.addEventListener('click', () => move(Number(button.dataset.step)));
  });
}

const slides = all('.slide');
const hero = find('.hero-stage');
let current = 0;
let timer;
const film = find('.hero-film');
// Slideshow always runs: the film plays to its end, photo scenes hold 8 s. Arrows just jump.
function schedule() {
  clearTimeout(timer);
  if (reduce.matches) return;
  const active = slides[current];
  if (active.contains(film)) {
    film.currentTime = 0;
    film.play().catch(() => { timer = setTimeout(advance, 8000); });
    return;
  }
  film?.pause();
  timer = setTimeout(advance, 8000);
}
function advance() {
  if (document.hidden || find('dialog[open]') || hero.getBoundingClientRect().bottom < innerHeight / 2) {
    timer = setTimeout(advance, 2000);
    return;
  }
  showScene(1);
}
film?.addEventListener('ended', advance);

function showScene(step) {
  fillSlides();
  current = (current + step + slides.length) % slides.length;
  const active = slides[current];
  if (find('.slide.active').contains(document.activeElement)) find('[data-step="1"]', hero).focus({preventScroll:true});
  for (const slide of slides) {
    slide.inert = slide !== active;
    slide.classList.toggle('active', slide === active);
  }
  find('#current').textContent = String(current + 1).padStart(2, '0');
  find('.track').style.setProperty('--progress', ((current + 1) / slides.length * 100) + '%');
  schedule();
}

carousel(hero, showScene);
reduce.addEventListener('change', schedule);
hero.classList.add('autoplay');
schedule();

// Source-only photo review and high-resolution depth layers share one focal point.
const focalPoints = {exterior:66, golf:28, ski:71, basin:61, turnkey:41, contact:49, brokerage:56};
const shapes = {montage:2.21, river:1.5, golf:1.5, basin:1.5, turnkey:1.5, brokerage:1.5, counter:1.68,
  oneonly:2.12, inn:1.89, contact:2.25};
// Phones get lighter copies made by build/phone.py. Full-height photos are cut to the strip a phone shows, at ratio .83.
const phones = matchMedia('(max-width:560px) and (max-aspect-ratio:7/10) and (prefers-reduced-motion:no-preference)');
const wide = ['contact'];
function frameShape(scene) {
  const cut = phones.matches && find('source[srcset*="-tall"], source[data-srcset*="-tall"], source[data-full]', scene);
  scene.style.setProperty('--ratio', cut ? .83 : shapes[scene.dataset.scene] || 16/9);
}
// The phone hero opens on a light copy. The full copy loads after it and swaps in once ready, so nothing competes.
const sharper = find('.hero source[data-full]');
function fillSlides() { // the hidden hero slides wait their turn too
  for (const s of all('.hero source[data-srcset]')) { s.srcset = s.dataset.srcset; s.removeAttribute('data-srcset'); }
  for (const i of all('.hero img[data-src]')) { i.src = i.dataset.src; i.removeAttribute('data-src'); }
}
function sharpen() {
  fillSlides();
  for (const v of all('video[data-poster]')) v.poster = v.dataset.poster;
  if (!sharper || !phones.matches) return;
  const full = new Image();
  full.src = sharper.dataset.full;
  full.decode().then(() => { sharper.srcset = sharper.dataset.full; }, () => {});
}
if (document.readyState === 'complete') setTimeout(sharpen, 300);
else addEventListener('load', () => setTimeout(sharpen, 300));
function prepareScene(scene) {
  const name = scene.dataset.scene;
  const master = window.plates[name];
  const camera = find('.camera', scene);
  if (!master || camera.dataset.loading || scene.closest('.hero')) return;
  camera.dataset.loading = 'true';
  const tile = scene.closest('.tile');
  const planes = ['back','middle','front'].map((role, index) => {
    const img = new Image();
    img.alt = '';
    img.className = role;
    img.decoding = 'async';
    const file = media + name + '-' + index;
    // Belt tiles are small and there are many of them, so they use lighter copies of the same planes.
    img.srcset = tile ? file + '-xs.webp 800w, ' + file + '-sm.webp 1280w' : file + '-sm.webp 1280w, ' + file + '.webp ' + master.width + 'w';
    img.sizes = tile ? '(max-width:760px) 62vw, 27vw' : master.compact ? '(max-width:720px) 96vw, 46vw' : '100vw';
    if (phones.matches && !tile) {
      img.removeAttribute('srcset');
      img.src = wide.includes(name) ? 'phone/' + name + '-' + index + '.webp' : file + '-sm.webp';
    } else img.src = file + (tile ? '-xs.webp' : '.webp');
    img.draggable = false;
    return img;
  });
  Promise.all(planes.map(img => img.decode())).then(() => {
    planes[0].alt = find('img', camera).alt;
    if (name === 'exterior') planes[2].dataset.depthSubject = '';
    camera.style.setProperty('--ratio', master.width / master.height);
    if (scene.classList.contains('deep')) camera.classList.add('layered');
    if (scene.classList.contains('pop')) {
      // The sky stays in the picture frame. The building and trees sit in a second scene that may rise above it.
      const above = scene.cloneNode(false);
      const lens = camera.cloneNode(false);
      above.classList.add('over');
      lens.append(planes[1], planes[2]);
      above.append(lens);
      scene.after(above);
      camera.replaceChildren(planes[0]);
    } else camera.replaceChildren(...planes);
  }).catch(() => { camera.dataset.loading = ''; });
}

const engine = SE.create({header:'.mast',hero:'#top',solidAt:.82});
// A tiny shift gives the closest trees more travel while keeping the horizon fixed.
const pointer = matchMedia('(hover:hover) and (pointer:fine)');
let pendingCursor;
hero.addEventListener('pointermove', event => {
  if (!pointer.matches || engine.still || event.pointerType !== 'mouse') return;
  cancelAnimationFrame(pendingCursor);
  pendingCursor = requestAnimationFrame(() => {
    const x = 1 - 2 * event.clientX / innerWidth;
    const y = 1 - 2 * event.clientY / innerHeight;
    hero.style.setProperty('--px',x.toFixed(3));
    hero.style.setProperty('--py',y.toFixed(3));
  });
});
hero.addEventListener('pointerleave', () => {
  cancelAnimationFrame(pendingCursor);
  hero.style.removeProperty('--px');
  hero.style.removeProperty('--py');
});
for (const item of all('.property,.tour-picture')) {
  engine.add({
    read(height) {
      const top = item.getBoundingClientRect().top;
      return SE.ease(SE.band(height-top, 0, Math.min(300, height*.42)));
    },
    write(value) { item.style.setProperty('--arrive',value); }
  });
}
const belt = find('.belt');
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const scene = entry.target;
    if (!scene.closest('.slide:not(.active)')) prepareScene(scene);
    observer.unobserve(scene);
  }
}, {rootMargin:'40% 0px'});
for (const scene of all('.scene')) {
  const name = scene.dataset.scene;
  scene.style.setProperty('--anchor', (focalPoints[name] || 50) + '%');
  frameShape(scene);
  if (!scene.closest('.tile')) observer.observe(scene); // belt.js loads its own pictures
  if (scene.closest('.hero,.feature,.tile')) continue;
  const mover = scene.classList.contains('pop') ? scene.parentElement : scene;
  engine.add({
    read(height) {
      const box = scene.getBoundingClientRect();
      if (box.bottom < -height * .5 || box.top > height * 1.5) return null;
      return SE.band(height - box.top, 0, height + box.height);
    },
    write(value) { mover.style.setProperty('--depth', value.toFixed(4)); }
  });
}
phones.addEventListener('change', () => all('.scene').forEach(frameShape));
// The header shows which part of the page is on screen.
const places = all('.mast nav a[href^="#"]').map(link => [link, find(link.hash)]);
const whereabouts = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const link = places.find(([, section]) => section === entry.target)[0];
    if (entry.isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}, {rootMargin:'-45% 0px -54% 0px'});
places.forEach(([, section]) => whereabouts.observe(section));

// Full-screen views sit above the page, so the phone bar moves into them and back out again.
const phoneBar = find('.phone-bar');
const barHome = phoneBar.nextSibling;
new MutationObserver(() => {
  const full = find('#gallery[open],#open-house[open]');
  if (full && phoneBar.parentElement !== full) full.append(phoneBar);
  else if (!full && phoneBar.parentElement !== document.body) document.body.insertBefore(phoneBar, barHome);
}).observe(document.body, {subtree:true, attributes:true, attributeFilter:['open']});

engine.pinned('#top', '.hero-stage', progress => {
  hero.style.setProperty('--depth', progress);
  hero.style.setProperty('--disappear', SE.ease(SE.band(progress, .05, .79)));
}, {top:0});

const inn = find('#inn');
const insideButtons = all('[data-view]');
function showInn(value) {
  inn.style.setProperty('--inside', value);
  insideButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === Math.round(value))));
}
engine.pinned(inn, '.feature-stage', progress => {
  inn.style.setProperty('--depth', progress);
  showInn(SE.ease(SE.band(progress, .34, .67)));
});
insideButtons.forEach((button,i) => button.addEventListener('click', () => {
  if (engine.still) return showInn(i);
  const range = inn.offsetHeight - find('.feature-stage').offsetHeight;
  const target = inn.getBoundingClientRect().top + scrollY - engine.hh + range * (i ? .84 : .12);
  window.scrollTo({top:target,behavior:'smooth'});
}));
engine.onStill(() => showInn(0));
engine.start();

const prices = [['','Any'], ...[1,3,5,7,10].map(n=>[String(n * 1000000),'$' + n + 'M'])];
const counts = [['','Any'], ...[1,2,3,4,5].map(n=>[String(n), n + '+'])];
const groups = [
  ['priceMin','Minimum price','min_price','radio',prices],
  ['priceMax','Maximum price','max_price','radio',prices],
  ['area','Neighborhoods','neighborhood[]','checkbox',[
    ['spanish-peaks','Spanish Peaks'],['moonlight-basin','Moonlight Basin'],['mountain-village','Mountain'],
    ['meadow-village','Meadow'],['gallatin-canyon','Gallatin Canyon'],['beyond-big-sky','Beyond Big Sky']]],
  ['type','Property types','property_type[]','checkbox',[
    ['home','Home'],['condo','Condo'],['fractional','Fractional'],['land','Land'],['commercial','Commercial']]],
  ['rooms','Bedrooms','beds','radio',counts],
  ['baths','Bathrooms','baths','radio',counts],
  ['more','Listing options',null,'checkbox',[
    ['exclusive_listing','Exclusive listings'],['active','Active'],['under_contract','Under contract']]],
  ['life','Lifestyle','lifestyles','radio',[
    ['','Any'],['turnkey-properties','Move-in ready'],['lakefront','Lakefront'],['log-homes','Log homes'],
    ['ski-in-ski-out','Ski-in, ski-out'],['golf','Golf'],['riverfront','Riverfront']]]
];
const filters = find('#filters');
const options = find('.filter-options');
for (const [id,title,name,type,choices] of groups) {
  const fieldset = document.createElement('fieldset');
  fieldset.id = id;
  fieldset.innerHTML = '<legend>' + title + '</legend><div class="choices"></div>';
  for (const [value,label] of choices) {
    const wrapper = document.createElement('label');
    const input = document.createElement('input');
    input.type = type;
    input.name = name || value;
    input.value = name ? value : '1';
    input.defaultChecked = value === '';
    const text = document.createElement('span');
    text.textContent = label;
    wrapper.append(input,text);
    find('.choices', fieldset).append(wrapper);
  }
  options.append(fieldset);
}

const segments = all('.segment');
for (const button of segments) button.dataset.label = find('span', button).textContent;
function updateSearch() {
  const query = new URLSearchParams();
  const selected = all('input:checked', options).filter(input => input.value);
  for (const input of selected) query.append(input.name,input.value);
  if (query.has('active') || query.has('under_contract')) query.set('status','1');
  const invalid = query.has('max_price') && +query.get('min_price') > +query.get('max_price');
  find('[role="alert"]', filters).textContent = invalid ? 'Choose a maximum at or above the minimum.' : '';
  for (const link of all('.search-link')) {
    const url = new URL('real-estate/', site);
    url.search = query;
    // Even a native "open in new tab" must never run an inverted price range.
    if (invalid) {
      link.removeAttribute('href');
      link.tabIndex = 0;
    } else {
      link.href = url.href;
      link.removeAttribute('tabindex');
    }
    link.setAttribute('aria-disabled', String(invalid));
  }
  for (const button of segments) {
    const id = button.dataset.filter;
    const names = {rooms:['rooms','baths'],more:['more','life']}[id] || [id];
    const picks = selected.filter(el => names.includes(el.closest('fieldset').id));
    let label = button.dataset.label;
    if (picks.length) {
      label = picks[0].nextElementSibling.textContent;
      if (id === 'rooms') label = picks.map(input => input.value + '+ ' + input.name).join(', ');
      else if (id === 'priceMin') label = 'From ' + label;
      else if (id === 'priceMax') label = 'To ' + label;
      else if (picks.length > 1) label += ' +' + (picks.length - 1);
    }
    find('span', button).textContent = label;
    button.classList.toggle('selected', Boolean(picks.length));
    button.setAttribute('aria-label', button.dataset.label + (picks.length ? ', ' + label : ''));
  }
  find('.mobile-filters span').textContent = selected.length ? 'Filters (' + selected.length + ')' : 'Filters';
}
all('.search-link').forEach(link => {
  function correctRange(event) {
    if (!link.hasAttribute('href')) {
      event.preventDefault();
      openPanel('filters','priceMin');
    }
  }
  link.addEventListener('click',correctRange);
  link.addEventListener('keydown', event => {
    if (event.key === 'Enter') correctRange(event);
  });
});
all('[data-filter]').forEach(button => button.addEventListener('click', () => {
  const target = button.dataset.filter;
  openPanel('filters',target === 'all' ? null : target);
}));
all('.reset').forEach(button => button.addEventListener('click', () => {
  for (const input of all('input', options)) input.checked = input.defaultChecked;
  updateSearch();
}));
options.addEventListener('change',updateSearch);
window.addEventListener('pageshow',updateSearch);
const keyword = find('#keyword input');
const keywordLink = find('#keyword .button');
function updateKeyword() {
  const address = keyword.value.trim();
  const url = new URL(site);
  url.searchParams.set('s',address);
  url.searchParams.set('post_type','properties');
  keywordLink.href = address ? url.href : site + 'real-estate/';
}
keyword.addEventListener('input',updateKeyword);
keyword.addEventListener('keydown',event => {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    keyword.closest('dialog').close();
    return;
  }
  if (event.key === 'Enter' && !event.isComposing) {
    updateKeyword();
    keywordLink.click();
  }
});

const favorites = find('#favorites');
const savedList = find('.saved-list');
const cards = all('.property');
const storageKey = 'big-sky-preview-saved';
let saved = new Set();
try {
  const keys = JSON.parse(localStorage.getItem(storageKey) || '[]');
  saved = new Set(cards.map(card => card.dataset.key).filter(key => keys.includes(key)));
} catch { /* Session-only saves when storage is unavailable. */ }

function renderSaved() {
  savedList.replaceChildren();
  const count = find('.count');
  count.hidden = saved.size === 0;
  count.textContent = saved.size;
  find('p', favorites).hidden = saved.size !== 0;
  for (const card of cards) {
    const key = card.dataset.key;
    const name = find('h3', card).textContent;
    const button = find('.save',card);
    button.setAttribute('aria-pressed',String(saved.has(key)));
    button.setAttribute('aria-label',(saved.has(key) ? 'Unsave ' : 'Save ') + name);
    if (!saved.has(key)) continue;
    const item = document.createElement('article');
    const link = document.createElement('a');
    link.setAttribute('href',find('a',card).getAttribute('href'));
    link.append(find('h3',card).cloneNode(true),find('.property-line b',card).cloneNode(true));
    const remove = document.createElement('button');
    remove.setAttribute('aria-label','Remove ' + name);
    remove.append(find('.close svg',favorites).cloneNode(true));
    remove.addEventListener('click', () => {
      toggleSaved(key);
      (find('.saved-list button') || find('[data-close]', favorites)).focus();
    });
    item.append(find('img', card).cloneNode(),link,remove);
    savedList.append(item);
  }
}
function toggleSaved(key) {
  if (saved.has(key)) saved.delete(key);
  else saved.add(key);
  try { localStorage.setItem(storageKey,JSON.stringify([...saved])); } catch { /* In-memory list still works. */ }
  renderSaved();
}
cards.forEach(card => find('.save',card).addEventListener('click', () => toggleSaved(card.dataset.key)));
renderSaved();

const captions = [
  'Rear elevation at dusk','Backyard, roof and Cabin Lift','Spanish Peaks from above','The approach through Spanish Peaks',
  'Chairlift above the drive','Wet bar and hallway','Wet bar countertop','Lower lounge and stairs',
  'Dining table facing the kitchen','Dining area facing the fireplace','Front door and open staircase',
  'Game table beside the wet bar','Kitchen sink and range','Kitchen island and seating','Island facing the cabinetry',
  'Countertops toward the living room','Dining area and kitchen','Dining area and deck doors','Lower lounge',
  'Bedroom opening to the patio','Fireplace and staircase','Great room facing the windows','Great room and deck',
  'Guest bedroom','Guest bath','Bath leading to the bunk room','Bunk room','Fire table on the deck',
  'Outdoor dining','Entry console and sidelights','Front door beneath the lift','Spa below the deck',
  'Laundry worktop','Laundry and storage','Great room looking back to the front door','Vaulted bedroom',
  'Bedroom and doorway','Bedroom seating','Bedroom windows','Wardrobe','Bath vanity','Soaking tub and shower',
  'Bench and hooks','Bedroom with fireplace','Bedroom facing the hallway','Bedroom and adjoining bathroom',
  'Storage lockers','Garage side and balcony','Sauna','Mountain view','Covered patio','Patio and lift chairs'
];
let photo = 0;
const strip = find('.thumbnails');
function displayPhoto(index) {
  photo = (index + captions.length) % captions.length;
  const full = find('.large-photo');
  full.src = listingPhoto(photo);
  full.alt = captions[photo];
  find('.gallery-head span').textContent = (photo + 1) + ' / ' + captions.length;
  find('.caption').textContent = captions[photo];
  for (const [i,button] of Array.from(strip.children).entries()) {
    button.setAttribute('aria-current',String(i === photo));
  }
  const thumb = strip.children[photo];
  strip.scrollLeft = thumb.offsetLeft - strip.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2;
}
function openGallery(index) {
  if (!strip.children.length) {
    captions.forEach((label,i) => {
      const thumb = document.createElement('button');
      thumb.setAttribute('aria-label',(i + 1) + '. ' + label);
      const img = new Image();
      img.loading = 'lazy';
      img.src = listingPhoto(i);
      img.alt = '';
      thumb.append(img);
      thumb.addEventListener('click', () => displayPhoto(i));
      strip.append(thumb);
    });
  }
  openPanel('gallery');
  displayPhoto(index);
}
all('[data-photo]').forEach(button => button.addEventListener('click', () => openGallery(Number(button.dataset.photo))));
carousel(find('.gallery-stage'), step => displayPhoto(photo + step));
document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const step = {ArrowLeft:-1, ArrowRight:1}[event.key];
  if (!step) return;
  if (viewing.open) {
    event.preventDefault();
    displayPhoto(photo + step);
    if (strip.contains(document.activeElement)) strip.children[photo].focus({preventScroll:true});
  } else if (!find('dialog[open]') && hero.getBoundingClientRect().bottom > innerHeight * .6 &&
             (event.target === document.body || hero.contains(event.target))) {
    event.preventDefault();
    showScene(step);
  }
});

const request = find('#estimate');
const previewMessage = find('[role=status]', request);
request.addEventListener('input', () => { previewMessage.hidden = true; });
request.addEventListener('submit', event => {
  event.preventDefault();
  if (request.reportValidity()) previewMessage.hidden = false;
});
find('[type=submit]',request).disabled = false;
