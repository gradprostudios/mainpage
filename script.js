(() => {
  // ===== Theme (dark / light) =====
  const THEME_KEY = 'gps-theme';
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  let themeButton = null;
  const getSavedTheme = () => { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } };
  const saveTheme = theme => { try { localStorage.setItem(THEME_KEY, theme); } catch (e) {} };
  const clearTheme = () => { try { localStorage.removeItem(THEME_KEY); } catch (e) {} };
  // The device's light/dark setting is the default; a toggle click only overrides it when it differs.
  const deviceLight = window.matchMedia('(prefers-color-scheme: light)');
  const deviceTheme = () => deviceLight.matches ? 'light' : 'dark';
  const savedOrDevice = () => { const saved = getSavedTheme(); return saved === 'light' || saved === 'dark' ? saved : deviceTheme(); };
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    themeMeta?.setAttribute('content', theme === 'light' ? '#f6f4f1' : '#050505');
    if (themeButton) {
      const label = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
      themeButton.setAttribute('aria-label', label);
      themeButton.setAttribute('title', label);
      themeButton.setAttribute('aria-pressed', String(theme === 'light'));
    }
  }
  applyTheme(savedOrDevice());
  // Follow the device live (e.g. phone switching to dark at night) unless the visitor picked a theme.
  deviceLight.addEventListener?.('change', () => { if (!getSavedTheme()) applyTheme(deviceTheme()); });

  const menuButton = document.querySelector('.menu-toggle');
  const nav = document.querySelector('#primary-nav');
  const closeMenu = () => {
    menuButton?.setAttribute('aria-expanded', 'false');
    menuButton?.setAttribute('aria-label', 'Open navigation');
    nav?.classList.remove('is-open');
  };
  menuButton?.addEventListener('click', () => {
    const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-expanded', String(!isOpen));
    menuButton.setAttribute('aria-label', isOpen ? 'Open navigation' : 'Close navigation');
    nav?.classList.toggle('is-open', !isOpen);
  });
  nav?.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));

  // Create the theme toggle button inside the nav (no HTML change needed).
  if (nav) {
    themeButton = document.createElement('button');
    themeButton.type = 'button';
    themeButton.className = 'theme-toggle';
    themeButton.innerHTML = '<svg class="icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
    nav.append(themeButton);
    themeButton.addEventListener('click', () => {
      const nextTheme = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(nextTheme);
      // Picking the same theme as the device goes back to following the device.
      if (nextTheme === deviceTheme()) clearTheme(); else saveTheme(nextTheme);
    });
    applyTheme(root.getAttribute('data-theme') || savedOrDevice());
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });

  // Fanned carousel: the active photo sits in the center, two on each side overlap behind it.
  // Positions/scales live in style.css under [data-slot]; this only decides which card goes where.
  const shell = document.querySelector('#graduation-carousel');
  const viewport = document.querySelector('#carousel-viewport');
  const track = document.querySelector('#portrait-gallery');
  const prev = document.querySelector('#gallery-prev');
  const next = document.querySelector('#gallery-next');
  const pagination = document.querySelector('#carousel-pagination');
  const count = document.querySelector('#carousel-count');
  if (viewport && track) {
    const cards = [...track.querySelectorAll('.portrait')];
    const total = cards.length;
    // One dot per photo, so adding/removing photos in index.html needs no other change.
    pagination?.replaceChildren(...cards.map((_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel-dot';
      dot.setAttribute('aria-label', `Go to portrait ${i + 1}`);
      return dot;
    }));
    const dots = [...document.querySelectorAll('.carousel-dot')];
    let index = Math.min(2, total - 1); // Start on the third sample.
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function paint() {
      cards.forEach((card, i) => {
        // Shortest signed distance from the center photo (wraps around = loop).
        let d = ((i - index) % total + total) % total;
        if (d > total / 2) d -= total;
        const visible = Math.abs(d) <= 2;
        card.dataset.slot = visible ? String(d) : (d > 0 ? 'out-right' : 'out-left');
        card.classList.toggle('is-active', d === 0);
        card.setAttribute('aria-label', `Portrait ${i + 1} of ${total}`);
        if (visible) card.removeAttribute('aria-hidden');
        else card.setAttribute('aria-hidden', 'true');
      });
      dots.forEach((dot, i) => {
        const selected = i === index;
        dot.classList.toggle('is-active', selected);
        if (selected) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      if (count) count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    }
    const status = document.querySelector('#carousel-status');
    function goTo(nextIndex, fromUser = true) {
      index = ((nextIndex % total) + total) % total;
      paint();
      // Announce only slides the visitor chose; autoplay steps stay silent for screen readers.
      if (fromUser && status) status.textContent = `Portrait ${index + 1} of ${total}`;
      scheduleAuto();
    }
    const step = (amount, fromUser = true) => goTo(index + amount, fromUser);

    // ===== Autoplay =====
    const AUTOPLAY_MS = 2500; // time each photo stays in the center (change this to speed up / slow down)
    let autoTimer = null;
    let paused = false;      // temporary: hover, focus or touch
    let userPaused = false;  // the visitor pressed the pause button
    function stopAuto() { clearTimeout(autoTimer); autoTimer = null; }
    function scheduleAuto() {
      stopAuto();
      if (paused || userPaused || reducedMotion.matches || document.hidden || total < 2) return;
      autoTimer = setTimeout(() => step(1, false), AUTOPLAY_MS);
    }
    const pause = () => { paused = true; stopAuto(); };
    const resume = () => { paused = false; scheduleAuto(); };

    // Pause / play button for the slideshow
    const pauseBtn = document.querySelector('#carousel-pause');
    pauseBtn?.addEventListener('click', () => {
      userPaused = !userPaused;
      pauseBtn.classList.toggle('is-paused', userPaused);
      pauseBtn.setAttribute('aria-label', userPaused ? 'Play slideshow' : 'Pause slideshow');
      if (userPaused) stopAuto(); else scheduleAuto();
    });

    prev?.addEventListener('click', () => step(-1));
    next?.addEventListener('click', () => step(1));
    dots.forEach((dot, i) => dot.addEventListener('click', () => goTo(i)));
    viewport.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      if (event.key === 'Home') { event.preventDefault(); goTo(0); }
      if (event.key === 'End') { event.preventDefault(); goTo(total - 1); }
    });

    // Swipe / mouse drag: a short horizontal flick moves one photo.
    let dragStartX = null;
    let dragged = false;
    viewport.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragStartX = event.clientX; dragged = false;
      viewport.classList.add('is-dragging');
    });
    window.addEventListener('pointerup', event => {
      if (dragStartX === null) return;
      const delta = event.clientX - dragStartX;
      dragStartX = null;
      viewport.classList.remove('is-dragging');
      if (Math.abs(delta) > 40) { dragged = true; step(delta < 0 ? 1 : -1); }
    });
    window.addEventListener('pointercancel', () => { dragStartX = null; viewport.classList.remove('is-dragging'); });
    // Clicking a side photo brings it to the center.
    viewport.addEventListener('click', event => {
      if (dragged) { dragged = false; return; }
      const card = event.target.closest('.portrait');
      const cardIndex = cards.indexOf(card);
      if (cardIndex >= 0 && cardIndex !== index) goTo(cardIndex);
    });
    // Horizontal trackpad swipes only; vertical wheel keeps scrolling the page.
    let wheelCooldown = false;
    viewport.addEventListener('wheel', event => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 12) return;
      event.preventDefault();
      if (wheelCooldown) return;
      step(event.deltaX > 0 ? 1 : -1);
      wheelCooldown = true;
      setTimeout(() => { wheelCooldown = false; }, 450);
    }, { passive: false });
    track.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
      img.closest('.portrait')?.classList.add('asset-missing');
    }, { once: true }));

    // Autoplay pauses while hovering / focused / touching, and when the browser tab is hidden.
    const hoverTarget = shell || viewport;
    hoverTarget.addEventListener('mouseenter', pause);
    hoverTarget.addEventListener('mouseleave', resume);
    hoverTarget.addEventListener('focusin', pause);
    hoverTarget.addEventListener('focusout', resume);
    hoverTarget.addEventListener('touchstart', pause, { passive: true });
    hoverTarget.addEventListener('touchend', resume, { passive: true });
    hoverTarget.addEventListener('touchcancel', resume, { passive: true });
    document.addEventListener('visibilitychange', () => { document.hidden ? stopAuto() : scheduleAuto(); });
    reducedMotion.addEventListener?.('change', scheduleAuto);

    paint();
    scheduleAuto();
  }

  // ===== Frame styles: frames hanging on a wall =====
  // Tap a frame (or a chip under the room) to zoom in on it; arrows / swipe move along the wall.
  // Names, sizes and prices come from data-* on each .fw-frame in index.html.
  const fwStage = document.querySelector('#fw-stage');
  const fwRoom = document.querySelector('#fw-room');
  const fwLayer = document.querySelector('#fw-layer');
  const fwFrames = [...document.querySelectorAll('.fw-frame')];
  if (fwStage && fwRoom && fwFrames.length) {
    const byId = id => document.getElementById(id);
    const pad2 = n => String(n).padStart(2, '0');
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    let current = -1;   // -1 = whole wall
    let panX = null;    // sideways slide when the room is wider than the box
    let startX = null, startY = 0, lastX = 0, lastY = 0, startPan = 0, moved = false;

    const chips = []; // frame picker buttons removed; frames are picked on the wall

    // Room-sized things: shadow/glow scale (em) and the wall light lined up on each frame.
    function sizeRoomParts() {
      const W = fwRoom.clientWidth, H = fwRoom.clientHeight;
      fwRoom.style.fontSize = (W * 0.012) + 'px';
      fwFrames.forEach(f => {
        const art = f.querySelector('.fw-art');
        art.style.setProperty('--bgw', W + 'px'); art.style.setProperty('--bgh', H + 'px');
        art.style.setProperty('--bgx', -f.offsetLeft + 'px'); art.style.setProperty('--bgy', -f.offsetTop + 'px');
      });
    }
    function layout() {
      unbake();
      sizeRoomParts();
      if (panX === null) panX = (fwStage.clientWidth - fwRoom.clientWidth) / 2;
      camera();
    }

    // Sharp zoom: the zoom animates with a CSS scale (smooth, but the browser stretches what it already drew,
    // so photos look blurry). When the zoom finishes, the room is re-laid out at its real zoomed size
    // ("baked") so the frame photos are drawn sharp. Before the next move it is put back the way it was.
    let cam = { k: 1, tx: 0, ty: 0 }, baked = false, bakeTimer = null;
    const noAnim = fn => { fwRoom.classList.add('fw-no-anim'); fn(); void fwRoom.offsetWidth; fwRoom.classList.remove('fw-no-anim'); };
    function bake() {
      if (baked || current < 0 || cam.k === 1) return;
      noAnim(() => {
        fwRoom.style.height = (fwStage.clientHeight * cam.k) + 'px';
        sizeRoomParts();
        fwRoom.style.transform = `translate(${cam.tx}px, ${cam.ty}px)`;
      });
      baked = true;
    }
    function unbake() {
      clearTimeout(bakeTimer);
      if (!baked) return;
      noAnim(() => {
        fwRoom.style.height = '';
        sizeRoomParts();
        fwRoom.style.transform = `translate(${cam.tx}px, ${cam.ty}px) scale(${cam.k})`;
      });
      baked = false;
    }

    // Camera: zoom/slide the room. Never shows past the photo's edges.
    function camera() {
      unbake();
      const Ws = fwStage.clientWidth, Hs = fwStage.clientHeight, Wr = fwRoom.clientWidth, Hr = fwRoom.clientHeight;
      let k = 1, tx, ty = 0;
      if (current < 0) {
        tx = clamp(panX, Math.min(0, Ws - Wr), 0);
        panX = tx;
      } else {
        const f = fwFrames[current];
        const fx = f.offsetLeft, fy = f.offsetTop, fw = f.offsetWidth, fh = f.offsetHeight;
        // Desktop: the details card sits over the right side of the room, so the frame is centred in the
        // space left of it. A frame too far right to fit there (Ruby on a laptop screen) gets the card on
        // the left side instead and is centred in the space right of it.
        const panel = document.querySelector('.fw-panel');
        const desk = window.matchMedia('(min-width:1001px)').matches;
        const sr = fwStage.getBoundingClientRect(), wall = fwStage.parentElement;
        const wallRight = wall.getBoundingClientRect().right - parseFloat(getComputedStyle(wall).paddingRight);
        const pw = panel.offsetWidth;
        const fit = (x0, Wv) => {
          let kk = Math.min(Wv * 0.9 / fw, Hs * 0.78 / fh); // close-up: only a little wall left around the frame
          let t = clamp(x0 + Wv / 2 - kk * (fx + fw / 2), Ws - kk * Wr, 0);
          const k0 = kk, t0 = t;
          const clear = () => t + kk * fx >= x0 + 12 && t + kk * (fx + fw) <= x0 + Wv - 12;
          for (let n = 0; desk && n < 12 && !clear() && kk > 1; n++) { kk = Math.max(1, kk * 0.94); t = clamp(x0 + Wv / 2 - kk * (fx + fw / 2), Ws - kk * Wr, 0); }
          return clear() ? { kk, t, ok: true } : { kk: k0, t: t0, ok: false }; // can't clear it: the normal close-up
        };
        const sideR = desk ? clamp(sr.right - (wallRight - 72 - pw) + 24, 0, Ws / 2) : 0;
        let r = fit(0, Ws - sideR), left = false;
        if (desk && !r.ok) {
          const wallLeft = wall.getBoundingClientRect().left + parseFloat(getComputedStyle(wall).paddingLeft);
          const sideL = clamp(wallLeft + 72 + pw - sr.left + 24, 0, Ws / 2);
          const l = fit(sideL, Ws - sideL);
          if (l.ok) { r = l; left = true; }
        }
        panel.classList.toggle('is-left', left);
        k = r.kk; tx = r.t;
        ty = clamp(Hs * 0.5 - k * (fy + fh / 2), Hs - k * Hr, 0);
      }
      fwRoom.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
      cam = { k, tx, ty };
      if (current >= 0) bakeTimer = setTimeout(bake, 1150); // just after the 1.1s zoom
    }

    function render() {
      const zoomed = current >= 0;
      fwStage.classList.toggle('is-zoomed', zoomed);
      fwFrames.forEach((f, i) => {
        f.classList.toggle('is-selected', i === current);
        f.style.removeProperty('--tx'); f.style.removeProperty('--ty');
        f.tabIndex = zoomed ? -1 : 0;
      });
      chips.forEach((c, i) => c.setAttribute('aria-current', String(i === current)));
      const wallText = byId('fw-wall-text'); if (wallText) wallText.hidden = zoomed;
      byId('fw-detail').hidden = !zoomed;
      byId('fw-meta').hidden = !zoomed;
      if (zoomed) {
        const d = fwFrames[current].dataset;
        const n = `${pad2(current + 1)} / ${pad2(fwFrames.length)}`;
        byId('fw-zoom-count').textContent = n; byId('fw-detail-count').textContent = n;
        byId('fw-zoom-name').textContent = d.name || ''; byId('fw-detail-name').textContent = d.name || '';
        byId('fw-detail-desc').textContent = d.desc || ''; byId('fw-size').textContent = d.size || ''; byId('fw-price').textContent = d.price || '';
      }
      if (fwLayer) fwLayer.style.translate = '';
      camera();
      roomParallax();
    }
    function zoomTo(i) { current = ((i % fwFrames.length) + fwFrames.length) % fwFrames.length; render(); }
    function backToWall() {
      unbake(); // read frame positions at normal size
      const f = fwFrames[current];
      if (f) panX = fwStage.clientWidth / 2 - (f.offsetLeft + f.offsetWidth / 2);
      current = -1; render();
    }

    fwFrames.forEach((f, i) => f.addEventListener('click', () => { if (current < 0 && !moved) { askGyro(); zoomTo(i); } }));
    byId('fw-back')?.addEventListener('click', backToWall);
    byId('fw-prev')?.addEventListener('click', () => zoomTo(current - 1));
    byId('fw-next')?.addEventListener('click', () => zoomTo(current + 1));
    document.addEventListener('keydown', e => {
      if (current < 0) return;
      if (e.key === 'Escape') backToWall();
      if (e.key === 'ArrowLeft') zoomTo(current - 1);
      if (e.key === 'ArrowRight') zoomTo(current + 1);
    });
    window.addEventListener('resize', layout);
    window.matchMedia('(max-width:760px)').addEventListener?.('change', () => { panX = null; layout(); });
    fwRoom.querySelector('.fw-photo')?.addEventListener('load', layout);

    // Zoomed in: the glare on the glass follows the pointer. The frame itself stays still.
    fwStage.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || startX !== null) return;
      const r = fwStage.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width * 2 - 1, py = (e.clientY - r.top) / r.height * 2 - 1;
      if (current >= 0) {
        const f = fwFrames[current];
        f.style.setProperty('--tx', clamp(px * 1.2, -1, 1).toFixed(3));
        f.style.setProperty('--ty', clamp(py * 1.2, -1, 1).toFixed(3));
      }
    });
    fwStage.addEventListener('pointerleave', () => {
      if (fwLayer) fwLayer.style.translate = '';
      if (current >= 0) { fwFrames[current].style.removeProperty('--tx'); fwFrames[current].style.removeProperty('--ty'); }
    });

    // Phones/tablets: tilting the device moves the glare on the glass (the frame itself stays still).
    // iPhone/iPad only allow motion access after a tap, so we ask the first time a frame is tapped.
    let gyroOn = false, gyroBase = null;
    const touchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    function startGyro() {
      if (gyroOn) return;
      gyroOn = true;
      window.addEventListener('deviceorientation', e => {
        if (current < 0 || e.gamma == null || e.beta == null) { gyroBase = null; return; }
        if (gyroBase === null) gyroBase = e.beta; // how the phone is held when the frame opens = centre
        const f = fwFrames[current];
        f.style.setProperty('--tx', clamp(e.gamma / 25, -1, 1).toFixed(3));
        f.style.setProperty('--ty', clamp((e.beta - gyroBase) / 25, -1, 1).toFixed(3));
      });
    }
    function askGyro() {
      if (!touchDevice || gyroOn || !('DeviceOrientationEvent' in window)) return;
      const ask = DeviceOrientationEvent.requestPermission;
      if (typeof ask === 'function') ask.call(DeviceOrientationEvent).then(r => { if (r === 'granted') startGyro(); }).catch(() => {});
      else startGyro();
    }
    fwFrames.forEach(f => f.addEventListener('click', () => { gyroBase = null; }));
    byId('fw-back')?.addEventListener('click', () => { gyroBase = null; });

    // Drag: zoomed = swipe left/right to the next frame; wall view = slide along the wall if it's wider than the box.
    // Only a mostly sideways swipe counts, so scrolling the page up or down never changes the frame.
    const sideways = (dx, dy) => Math.abs(dx) > Math.abs(dy) * 1.5;
    fwStage.addEventListener('pointerdown', e => {
      if (e.target.closest('.fw-zoom-ui button')) return;
      startX = lastX = e.clientX; startY = lastY = e.clientY; startPan = panX; moved = false;
    });
    window.addEventListener('pointermove', e => {
      if (startX === null) return;
      lastX = e.clientX; lastY = e.clientY;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) > 8 && sideways(dx, dy)) moved = true;
      if (moved && current < 0 && fwRoom.clientWidth > fwStage.clientWidth + 1) {
        fwStage.classList.add('is-panning');
        panX = startPan + dx; camera();
      }
    });
    const endDrag = e => {
      if (startX === null) return;
      if (e.type === 'pointerup') { lastX = e.clientX; lastY = e.clientY; }
      // pointercancel = the browser took over to scroll the page: never a swipe.
      const dx = lastX - startX, dy = lastY - startY; startX = null;
      fwStage.classList.remove('is-panning');
      if (e.type === 'pointerup' && current >= 0 && Math.abs(dx) > 45 && sideways(dx, dy)) zoomTo(current + (dx < 0 ? 1 : -1));
      setTimeout(() => { moved = false; }, 0);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // Parallax: on the wall view the room sits a little bigger than its box and drifts as the page scrolls,
    // like looking through a window into a real room. Zoomed in, it goes back to normal so the camera maths stays exact.
    const ROOM_ZOOM = 1.08;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function roomParallax() {
      if (reduceMotion.matches || current >= 0) { fwRoom.style.scale = ''; fwRoom.style.translate = ''; return; }
      const r = fwStage.getBoundingClientRect(), vh = window.innerHeight;
      if (r.bottom < -200 || r.top > vh + 200) return;
      const p = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1); // 1 = below the middle of the screen, -1 = above
      const extra = (ROOM_ZOOM - 1) / 2;
      fwRoom.style.scale = String(ROOM_ZOOM);
      fwRoom.style.translate = `${-extra * fwRoom.clientWidth}px ${(-extra - p * extra) * fwRoom.clientHeight}px`;
    }
    let roomTick = false;
    window.addEventListener('scroll', () => {
      if (roomTick) return;
      roomTick = true;
      requestAnimationFrame(() => { roomTick = false; roomParallax(); });
    }, { passive: true });
    window.addEventListener('resize', roomParallax);

    layout();
    render();
  }

  // ===== Scroll reveal: sections animate in as they come into view =====
  // Headings and text rise in, cards come in one after another, side-by-side items slide in from the left and right,
  // and the frame wall zooms in. It plays every time an element comes into view, scrolling down or back up
  // (scrolling up, things drop in from above). Phones and computers both get it; with "reduce motion" turned on
  // the CSS turns it into a plain fade. Old browsers without IntersectionObserver just show everything.
  if ('IntersectionObserver' in window) {
    const DIRS = ['rv-left', 'rv-right', 'rv-zoom', 'rv-above'];
    const items = [];
    // Hidden "before" state for one element; fromAbove = it left through the top, so it comes back down from above.
    const arm = (el, fromAbove) => {
      el.classList.remove('rv-in', 'rv-above');
      el.classList.add('rv');
      if (el.dataset.rvDir) el.classList.add(el.dataset.rvDir);
      else if (fromAbove) el.classList.add('rv-above');
      if (el.dataset.rvD) el.style.setProperty('--rv-d', el.dataset.rvD + 's');
    };
    // Put everything in its "before" state instantly (no fade-out), then turn transitions back on.
    document.documentElement.classList.add('rv-setup');
    const add = (els, dir, step = 0.1) => [...els].forEach((el, i) => {
      if (!el || el.dataset.rv) return;
      el.dataset.rv = '1';
      if (dir) el.dataset.rvDir = typeof dir === 'function' ? dir(i) : dir;
      if (step) el.dataset.rvD = String(Math.min(i * step, 0.6));
      arm(el, false);
      items.push(el);
    });
    const $$ = sel => document.querySelectorAll(sel);
    // Hero: text rises in line by line, the photo carousel slides in from the right.
    add($$('.hero-copy > *'), null, 0.12);
    add($$('.gallery-wrap'), 'rv-right', 0);
    // Section labels and headings
    $$('main section:not(.hero)').forEach(sec => add(sec.querySelectorAll('.eyebrow, .section-title, #testimonials-title'), null, 0.1));
    add($$('.stat'), null, 0.1);
    add($$('.feature'), null, 0.12);
    add($$('.price-card'), null, 0.12);
    add($$('.price-scope, .price-note, .pricing-actions'), null, 0.1);
    add($$('.fw-stage'), 'rv-zoom', 0);
    add($$('.schools > div'), 'rv-left', 0);
    add($$('.schools > .cta'), 'rv-right', 0);
    add($$('.testimonial'), i => (i % 3 === 0 ? 'rv-left' : i % 3 === 2 ? 'rv-right' : 'rv-zoom'), 0.1);
    add($$('.about > p'), null, 0.1);
    add($$('.about-mv .mv-card'), i => (i % 2 ? 'rv-right' : 'rv-left'), 0);
    add($$('.svc-card'), null, 0);
    add($$('.service-list li'), null, 0.05);
    add($$('.branch'), null, 0.1);
    add($$('.faq-item'), null, 0.06);
    void document.body.offsetHeight; // apply the "before" state now
    document.documentElement.classList.remove('rv-setup');

    // After it has animated in, take the classes off so the element's own hover/transition styles apply again.
    const timers = new Map();
    const settle = el => { el.classList.remove('rv', 'rv-in', ...DIRS); el.style.removeProperty('--rv-d'); };
    // Comes into view → animate in.
    const showIO = new IntersectionObserver(entries => entries.forEach(e => {
      const el = e.target;
      if (!e.isIntersecting || !el.classList.contains('rv') || el.classList.contains('rv-in')) return;
      el.classList.add('rv-in');
      clearTimeout(timers.get(el));
      timers.set(el, setTimeout(() => settle(el), ((parseFloat(el.dataset.rvD) || 0) + 1.1) * 1000));
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    // Completely off screen → reset it, so it animates again next time it scrolls into view (down or up).
    const hideIO = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) return;
      clearTimeout(timers.get(e.target));
      arm(e.target, e.boundingClientRect.top < 0);
    }), { threshold: 0 });
    items.forEach(el => { showIO.observe(el); hideIO.observe(el); });
  }

  // ===== Parallax on scroll: the hero glow and text drift, section headings float a little =====
  // Kept small on purpose, and switched off for visitors who turned on "reduce motion".
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const heroEl = document.querySelector('.hero');
    const glow = document.querySelector('.hero-glow');
    const heroCopy = document.querySelector('.hero-copy');
    const floaters = [
      ...[...document.querySelectorAll('main section:not(.hero) .eyebrow')].map(el => ({ el, f: 0.08 })),
      ...[...document.querySelectorAll('.section-title, #testimonials-title')].map(el => ({ el, f: 0.05 }))
    ];
    floaters.forEach(o => { o.y = 0; });
    let ticking = false;
    function parallax() {
      ticking = false;
      const y = window.scrollY, vh = window.innerHeight;
      if (heroEl && y < heroEl.offsetHeight + 200) {
        if (glow) glow.style.translate = `0 ${y * 0.35}px`;
        if (heroCopy) heroCopy.style.translate = `0 ${y * 0.12}px`;
      }
      floaters.forEach(o => {
        const r = o.el.getBoundingClientRect();
        const top = r.top - o.y; // where it would be without the parallax
        if (top > vh + 100 || top + r.height < -100) return;
        o.y = Math.max(-28, Math.min(28, (top + r.height / 2 - vh / 2) * o.f));
        o.el.style.translate = `0 ${o.y.toFixed(1)}px`;
      });
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(parallax); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    parallax();
  }

  // Open mailto links in Gmail compose (desktop only; phones keep the default mail app)
  const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  document.querySelectorAll('a[href^="mailto:"]').forEach(link => {
    link.addEventListener('click', event => {
      if (!desktopPointer.matches) return;
      event.preventDefault();
      const url = new URL(link.href);
      const params = new URLSearchParams({ view: 'cm', fs: '1', to: decodeURIComponent(url.pathname) });
      const subject = url.searchParams.get('subject');
      if (subject) params.set('su', subject);
      window.open(`https://mail.google.com/mail/?${params}`, '_blank', 'noopener');
    });
  });

  const year = document.querySelector('#year');
  if (year) year.textContent = new Date().getFullYear();

  // Student Login modal (Google only). Its button goes to /login?google=1, where the portal starts Google sign-in.
  const loginModal = document.querySelector('#loginModal');
  if (loginModal && typeof loginModal.showModal === 'function') {
    let lastFocus = null;
    const google = loginModal.querySelector('.lm-google');
    // One modal, two modes: "login" and "register" swap the texts and show that mode's extra lines.
    // Both use the same Google button: the portal signs in old students and creates the account for new ones.
    const setMode = (mode) => {
      loginModal.dataset.mode = mode;
      loginModal.querySelectorAll('[data-login-text]').forEach((el) => {
        el.textContent = el.dataset[mode === 'register' ? 'registerText' : 'loginText'];
      });
      loginModal.querySelectorAll('[data-pane]').forEach((el) => { el.hidden = el.dataset.pane !== mode; });
      // Register goes to /register?google=1 (Google, then the details form at /register); login to /login?google=1
      if (google) google.href = google.dataset[mode === 'register' ? 'registerHref' : 'loginHref'];
      // While registering, the address bar shows gradprostudios.com/register
      setPath(mode === 'register' ? '/register' : '/');
    };
    // Only swaps between "/" and "/register" so other addresses (and the #section part) are left alone.
    const setPath = (path) => {
      const here = window.location.pathname;
      if ((here === '/' || here === '/register') && here !== path) history.replaceState(null, '', path + window.location.hash);
    };
    const openModal = (event, mode) => {
      if (event) event.preventDefault();
      lastFocus = document.activeElement;
      if (menuButton && menuButton.getAttribute('aria-expanded') === 'true') menuButton.click();
      setMode(mode);
      loginModal.showModal();
      document.body.classList.add('lm-lock');
      if (google) google.focus();
    };
    document.querySelectorAll('[data-login-open]').forEach((link) => link.addEventListener('click', (event) => openModal(event, 'login')));
    document.querySelectorAll('[data-register-open]').forEach((link) => link.addEventListener('click', (event) => openModal(event, 'register')));
    // "Create an account" / "Log in" links inside the modal switch modes without closing it
    loginModal.querySelectorAll('[data-lm-mode]').forEach((btn) => btn.addEventListener('click', () => {
      setMode(btn.dataset.lmMode);
      if (google) google.focus();
    }));
    loginModal.querySelectorAll('[data-login-close]').forEach((btn) => btn.addEventListener('click', () => loginModal.close()));
    // Click on the dimmed area outside the card closes it
    loginModal.addEventListener('click', (event) => { if (event.target === loginModal) loginModal.close(); });
    loginModal.addEventListener('close', () => {
      document.body.classList.toggle('lm-lock', false);
      setPath('/');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    });
    // gradprostudios.com/register (sent here by the portal as /?register) opens the register modal
    const params = new URLSearchParams(window.location.search);
    if (params.has('register') || window.location.pathname === '/register') {
      history.replaceState(null, '', '/' + window.location.hash);
      openModal(null, 'register');
    }
  }
})();