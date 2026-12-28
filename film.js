'use strict';
// Open house: the scroll position walks one continuous film of 117 Martingale Fork.
// Frame player from FGA's Triple Creek walkthrough: it decodes the film's own frames ahead and draws
// them on a canvas, because seeking inside a video stutters on phones. A plain <video> is the backup.
(() => {
  const FPS = 24, LENGTH = 3058 / FPS, FIRST = .7, LAST = LENGTH - .06;
  const ROOMS = [[0,'Front entry'],[4,'Entry hall'],[8,'Great room'],[10,'Kitchen and dining'],[13,'Great room'],[15.5,'Suite hall'],
    [18,'Suite bath'],[22,'Suite hall'],[25,'Main-level suite'],[29,'Upper deck'],[37,'Dining and great room'],[45,'Stairs up'],
    [52,'Upstairs bedroom'],[59,'Stairs down'],[64,'Great room'],[66.5,'Entry hall'],[70,'Stairs to the lower level'],[75,'Lower lounge'],
    [79,'Wet bar'],[82,'Lower hall'],[85,'Bunk room'],[88,'Guest bedroom'],[92.5,'Lower hall'],[99,'Lower lounge'],
    [106,'Patio bedroom'],[111.5,'Hot tub and patio'],[120,'Backyard'],[123,'The home at dusk']];
  // A phone shows only part of the film's width. For each second, this is where the thing worth seeing sits,
  // in percent from the left, so the kitchen island, fire pit, hot tub and house stay in view.
  const FOLLOW = [49,49,49,50,48,52,56,55,49,54,66,60,58,47,50,42,42,45,45,47,64,48,56,46,45,33,42,44,42,36,56,66,
    57,47,54,47,43,55,46,58,63,62,55,42,34,30,38,45,48,52,45,48,43,40,37,57,41,40,58,52,50,52,51,58,
    53,53,62,52,45,41,50,64,60,51,53,66,60,47,56,54,54,42,45,44,47,48,39,38,44,60,60,46,38,60,51,48,
    60,66,53,53,56,54,64,61,52,40,52,50,39,46,56,63,57,38,58,50,45,47,51,58,54,62,72,74,66,56,50];
  const oh = find('#open-house');
  if (!oh) return;
  const el = s => find(s, oh);
  const stage = el('.oh-stage'), screen = el('.oh-screen'), video = el('.oh-film'), canvas = el('.oh-frames');
  const bar = el('.oh-bar span'), room = el('.oh-room'), help = el('.oh-help'), play = el('.oh-play');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let cur = FIRST, near = false, auto = false, raf = 0, last = 0, late = 0, file = '', player = null, plain = false, name = '';

  function frames(url, dead) {
    const q = {at:0, on:-1}, stop = new AbortController(), keep = new Map(), busy = new Set();
    let buf = new Uint8Array(0), have = 0, X = null, dec = null, cfg = null, fed = -99, dir = 1, quiet = 0, fails = 0, gone = false, flushing = false;
    const ctx = canvas.getContext('2d', {alpha:false});
    const bad = e => { if (!gone) { q.close(); dead(e); } };
    // Reads the frame table at the front of the file, so frames can be decoded while the rest downloads.
    const parse = () => {
      const D = new DataView(buf.buffer, 0, have), tag = o => String.fromCharCode(buf[o], buf[o+1], buf[o+2], buf[o+3]);
      const kid = (a, b, n) => { for (let o = a; o + 8 <= b;) { const z = D.getUint32(o); if (z < 8) return null; if (tag(o+4) === n) return o + z <= b ? [o+8, o+z] : null; o += z; } return null; };
      let m = kid(0, have, 'moov');
      if (!m) return null;
      for (const n of ['trak','mdia','minf','stbl']) m = kid(m[0], m[1], n);
      const g = n => kid(m[0], m[1], n)[0], u = o => D.getUint32(o);
      const e = g('stsd') + 8, w = D.getUint16(e+32), h = D.getUint16(e+34), c = kid(e+86, e+u(e), 'avcC');
      const z = g('stsz'), n = u(z+8), k = g('stss'), t = g('stsc'), o = g('stco'), size = [], off = [], key = new Uint8Array(n);
      for (let i = 0; i < n; i++) size.push(u(z+4) || u(z+12+i*4));
      for (let i = 0; i < u(k+4); i++) key[u(k+8+i*4)-1] = 1;
      for (let j = 0, i = 0, row = 0; j < u(o+4); j++) {
        while (row + 1 < u(t+4) && u(t+8+(row+1)*12) <= j + 1) row++;
        let a = u(o+8+j*4);
        for (let r = u(t+12+row*12); r-- && i < n; i++) { off.push(a); a += size[i]; }
      }
      if (off.length !== n || !key[0]) throw Error('film layout');
      return {w, h, n, size, off, key, avc:buf.slice(c[0], c[1])};
    };
    const start = () => {
      busy.clear(); fed = -99; flushing = false;
      dec = new VideoDecoder({output:made, error:e => { if (gone) return; if (++fails > 3) return bad(e); start(); kick(); }});
      dec.configure(cfg);
    };
    const made = f => {
      const i = Math.round(f.timestamp * FPS / 1e6);
      busy.delete(i); quiet = 0;
      if (!gone && !keep.has(i)) {
        let c = null;
        if (keep.size >= 18) { // frames behind the direction of travel go first
          const cost = k => Math.abs(k - q.at) * ((k - q.at) * dir < 0 ? 3 : 1);
          let far = -1, d = cost(i);
          for (const k of keep.keys()) { const x = cost(k); if (x > d) { d = x; far = k; } }
          if (far >= 0) { c = keep.get(far); keep.delete(far); }
        } else { c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; }
        if (c) { c.getContext('2d', {alpha:false}).drawImage(f, 0, 0, c.width, c.height); keep.set(i, c); }
      }
      f.close();
      if (!gone) { pump(); kick(); }
    };
    const pump = () => {
      if (!dec || flushing || dec.state !== 'configured') return;
      while (dec.decodeQueueSize < 6 && busy.size < 14) {
        let d = -1;
        for (let j = 0; j < 12; j++) { const i = q.at + j * dir; if (i < 0 || i >= X.n) break; if (!keep.has(i) && !busy.has(i)) { d = i; break; } }
        if (d < 0) return;
        let a = d;
        while (!X.key[a]) a--;
        if (fed < d && fed + 1 >= a) a = fed + 1;
        if (X.off[d] + X.size[d] > have) return;
        for (let i = a; i <= d; i++) {
          busy.add(i);
          dec.decode(new EncodedVideoChunk({type:X.key[i] ? 'key' : 'delta', timestamp:Math.round(i*1e6/FPS), duration:Math.round(1e6/FPS), data:buf.subarray(X.off[i], X.off[i]+X.size[i])}));
        }
        fed = d;
      }
    };
    // Show the wanted frame, or the closest one ready on the way to it.
    q.want = (t, dt) => {
      if (!X || !dec) return false;
      const n = clamp(Math.round(t * FPS), 0, X.n - 1);
      if (n !== q.at) dir = n > q.at ? 1 : -1;
      q.at = n;
      let b = -1;
      for (const k of keep.keys()) if (b < 0 || Math.abs(k-n) < Math.abs(b-n)) b = k;
      if (b >= 0 && b !== q.on && (b === n || q.on < 0 || Math.abs(b-n) < Math.abs(q.on-n))) { ctx.drawImage(keep.get(b), 0, 0); q.on = b; canvas.hidden = false; }
      pump();
      quiet = q.on === n ? 0 : quiet + dt;
      if (quiet > 250 && busy.size && !flushing) {
        quiet = 0; flushing = true;
        const me = dec;
        me.flush().catch(() => {}).then(() => { if (me === dec) { flushing = false; fed = -99; busy.clear(); pump(); kick(); } });
      }
      return q.on === n;
    };
    q.near = t => q.on >= 0 && Math.abs(Math.round(t * FPS) - q.on) < 4;
    q.close = () => { gone = true; stop.abort(); try { dec && dec.close(); } catch {} keep.clear(); };
    (async () => {
      const a = await fetch(url, {signal:stop.signal});
      if (!a.ok || !a.body) throw Error('film');
      buf = new Uint8Array(+a.headers.get('content-length') || 1 << 22);
      const rd = a.body.getReader();
      for (;;) {
        const {done, value} = await rd.read();
        if (gone) return;
        if (done) break;
        if (have + value.length > buf.length) { const b = new Uint8Array(Math.max(buf.length*2, have+value.length)); b.set(buf.subarray(0, have)); buf = b; }
        buf.set(value, have); have += value.length;
        if (!X && (X = parse())) {
          canvas.width = X.w; canvas.height = X.h;
          cfg = {codec:'avc1.' + [1,2,3].map(i => X.avc[i].toString(16).padStart(2,'0')).join(''), description:X.avc, codedWidth:X.w, codedHeight:X.h, optimizeForLatency:true};
          if (!(await VideoDecoder.isConfigSupported(cfg)).supported) throw Error('codec');
          if (gone) return;
          start();
        }
        if (X) kick();
      }
      if (!X) throw Error('film');
      kick();
    })().catch(bad);
    return q;
  }

  const span = () => Math.max(1, oh.offsetHeight - stage.offsetHeight);
  const top = () => scrollY + oh.getBoundingClientRect().top - engine.hh;
  const goal = () => FIRST + clamp((scrollY - top()) / span(), 0, 1) * (LAST - FIRST);
  const place = t => window.scrollTo({top:top() + span() * (t - FIRST) / (LAST - FIRST), behavior:'instant'});

  let share = 1, spot = '';
  const aim = t => {
    let a = 0, b = 0;
    for (let i = Math.max(0, Math.floor(t) - 3); i <= Math.min(FOLLOW.length - 1, Math.floor(t) + 4); i++) {
      const w = Math.exp(-(((t - i) / .7) ** 2) / 2);
      a += w * FOLLOW[i]; b += w;
    }
    return a / b / 100;
  };
  // Slides the visible part of the film smoothly toward that spot. Wide screens show it all and never move.
  function look(t) {
    const now = share > .99 ? '' : (clamp((aim(t) - share / 2) / (1 - share), 0, 1) * 100).toFixed(2) + '% 50%';
    if (now !== spot) canvas.style.objectPosition = video.style.objectPosition = spot = now;
  }
  new ResizeObserver(() => {
    share = Math.min(1, screen.clientWidth / Math.max(1, screen.clientHeight) * 9 / 16);
    look(cur);
    kick();
  }).observe(screen);

  function pick() {
    const want = 'media/walk.mp4';
    if (want === file) return;
    file = want;
    if (player) { player.close(); player = null; }
    canvas.hidden = true;
    if (!plain && 'VideoDecoder' in window) {
      player = frames(want, () => { player = null; plain = true; file = ''; if (near) pick(); });
      return;
    }
    video.src = want;
    video.load();
  }
  function label() {
    let now = ROOMS[0][1];
    for (const [t, n] of ROOMS) if (t <= cur) now = n;
    if (now !== name) room.textContent = name = now;
    bar.style.transform = 'scaleX(' + ((cur - FIRST) / (LAST - FIRST)).toFixed(4) + ')';
    help.textContent = late > 600 ? 'Loading the film' : auto ? 'Scroll or tap to take over' : 'Scroll to walk through the home';
  }
  function setAuto(on) {
    auto = on;
    if (!on && !player && !engine.still) video.pause();
    play.setAttribute('aria-pressed', String(on));
    find('span', play).textContent = on ? 'Pause' : 'Play it for me';
    find('use', play).setAttribute('href', on ? '#i-pause' : '#i-play');
    last = performance.now();
    kick();
  }
  function frame(now) {
    raf = 0;
    if (!near || engine.still) return;
    const dt = clamp(now - last || 16, 1, 60);
    last = now;
    let more = false;
    // A scrollbar drag, a menu link or a jump moves the page away from the film: the visitor takes over.
    if (auto && Math.abs(goal() - cur) > 1.5) setAuto(false);
    if (auto) {
      if (player) { if (player.near(cur)) cur = Math.min(LAST, cur + dt / 1000); }
      else if (video.readyState > 1 && !video.seeking) {
        // The backup video really plays here, which is smoother than jumping it frame by frame.
        if (video.paused) {
          if (Math.abs(video.currentTime - cur) > .1) video.currentTime = cur;
          video.play().catch(() => {});
        } else cur = clamp(video.currentTime, FIRST, LAST);
      }
      place(cur);
      more = true;
      if (cur >= LAST) setAuto(false);
    } else {
      const to = goal();
      cur += (to - cur) * (1 - Math.pow(.0009, dt / 1000));
      if (Math.abs(to - cur) < .01) cur = to; else more = true;
    }
    if (player) {
      const ok = player.want(cur, dt);
      late = ok || player.near(cur) ? 0 : late + dt;
      if (!ok) more = true;
    } else {
      if (!auto && video.readyState && !video.seeking && Math.abs(cur - video.currentTime) > .02) { video.currentTime = cur; }
      late = video.readyState ? 0 : late + dt;
      if (!video.readyState || video.seeking) more = true;
    }
    look(player && player.on >= 0 ? player.on / FPS : cur);
    label();
    if (more) kick();
  }
  function kick() { if (near && !raf && !document.hidden) raf = requestAnimationFrame(frame); }

  // Reduced motion and short sideways phones get the plain film with its own controls.
  function mode() {
    if (engine.still) {
      setAuto(false);
      if (player) { player.close(); player = null; }
      file = ''; canvas.hidden = true;
      video.controls = true; video.preload = 'none'; video.src = 'media/walk.mp4';
      name = room.textContent = '117 Martingale Fork'; help.textContent = 'Press play to walk through the home';
    } else {
      if (video.controls) { video.controls = false; video.removeAttribute('src'); video.load(); }
      name = '';
      if (near) pick();
      label(); kick();
    }
  }
  play.addEventListener('click', () => {
    if (auto) return setAuto(false);
    cur = goal() > LAST - .3 ? FIRST : goal();
    place(cur);
    setAuto(true);
  });
  const halt = () => { if (auto) setAuto(false); };
  for (const e of ['wheel','touchmove']) window.addEventListener(e, halt, {passive:true});
  window.addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End)/.test(e.key) || (e.key === ' ' && e.target !== play)) halt(); });
  el('.oh-skip').addEventListener('click', halt);
  window.addEventListener('scroll', kick, {passive:true});
  document.addEventListener('visibilitychange', () => { halt(); kick(); });
  video.addEventListener('seeked', kick);
  video.addEventListener('loadeddata', kick);
  // The film only downloads once a visitor is within about two screens of it.
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near && !engine.still) { last = performance.now(); pick(); kick(); } else if (!near) halt(); }, {rootMargin:'200% 0px'}).observe(oh);
  window.addEventListener('resize', () => { if (near && !engine.still) { pick(); kick(); } });
  engine.onStill(mode);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => setTimeout(mode));
  matchMedia('(orientation: landscape) and (max-height: 500px)').addEventListener('change', () => setTimeout(mode));
  mode();
  window.openHouse = {get t() { return cur; }, get frame() { return player ? player.on : Math.round(video.currentTime * FPS); }, get player() { return player ? 'frames' : 'video'; }, get auto() { return auto; }, place, step(ms) { frame((last || 0) + ms); }};
})();
