(() => {
  const root = document.documentElement;
  const flow = document.querySelector('.swim-flow');
  const copy = document.getElementById('intro-copy');
  const cue = flow.querySelector('.scroll-cue');
  const catalog = flow.querySelector('.catalog');
  const pool = flow.querySelector('.pool-image');
  const motion = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 480px)');
  const desktop = matchMedia('(hover: hover) and (pointer: fine)');
  const gear = document.getElementById('gear');
  const nav = document.querySelector('.site-nav');
  let desktopStops = [0, 0, 0];
  const scenes = ['photo', 'cta', 'shop'];
  let wheel = null;
  let touch = null;
  let frame = 0;

  function show(scene, animate = true) {
    flow.classList.toggle('can-fade', animate);
    flow.dataset.scene = scene;
    cue.inert = scene !== 'photo';
    copy.inert = scene !== 'cta';
    catalog.inert = scene !== 'shop';
    if (!desktop.matches && scene !== 'shop') window.scrollTo({top: 0, behavior: 'instant'});
  }

  function measureDesktopStops() {
    if (!motion.matches || !desktop.matches) return;
    const start = scrollY + flow.getBoundingClientRect().top - nav.offsetHeight;
    desktopStops = [start, start + gear.offsetTop / 2, start + gear.offsetTop];
  }

  function syncDesktopScene(animate = true) {
    const index = scrollY <= desktopStops[0] + 1 ? 0 : scrollY < desktopStops[2] - 1 ? 1 : 2;
    if (!animate || scenes[index] !== flow.dataset.scene) show(scenes[index], animate);
  }

  function step(direction) {
    const index = scenes.indexOf(flow.dataset.scene);
    const next = scenes[index + direction];
    const shopTop = desktop.matches ? desktopStops[2] : 0;
    if (!next || (scenes[index] === 'shop' && scrollY > shopTop + 1)) return false;
    if (desktop.matches) window.scrollTo({top: desktopStops[index + direction], behavior: 'instant'});
    show(next);
    return true;
  }

  function acceptsGestures() {
    return motion.matches && !document.querySelector('dialog[open]');
  }

  // Decide once per wheel burst, at its starting position. Small, delayed momentum
  // events can follow a trackpad swipe even after native scrolling has stopped.
  addEventListener('wheel', event => {
    if (!acceptsGestures() || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const direction = Math.sign(event.deltaY);
    const amount = Math.abs(event.deltaY);
    const now = performance.now();
    const gap = wheel ? now - wheel.time : Infinity;
    const tail = wheel && (!desktop.matches || wheel.last <= 12) && event.deltaMode === 0 && gap < 1200 &&
      amount < wheel.peak * 0.4 && amount <= wheel.last + 1;
    // A rolling mouse wheel can send equal-sized detents with no quiet interval.
    const rollingWheel = desktop.matches && wheel?.stepped && now - wheel.start > 400 &&
      amount === wheel.last && (event.deltaMode !== 0 || amount >= 32);
    if (!wheel || direction !== wheel.direction || (gap >= 240 && !tail) || rollingWheel) {
      const index = scenes.indexOf(flow.dataset.scene);
      const shopTop = desktop.matches ? desktopStops[2] : 0;
      const belowShopTop = scrollY > shopTop + 1;
      const canStep = Boolean(scenes[index + direction]) && !belowShopTop;
      wheel = {direction, start: now, peak: amount, distance: 0, canStep, stepped: false,
        returningToShopTop: desktop.matches && belowShopTop && direction < 0};
    }
    wheel.time = now;
    wheel.last = amount;
    wheel.peak = Math.max(wheel.peak, amount);
    if (wheel.returningToShopTop && event.cancelable) {
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      if (scrollY + event.deltaY * unit <= desktopStops[2] + 1) {
        event.preventDefault();
        window.scrollTo({top: desktopStops[2], behavior: 'instant'});
      }
    } else if (wheel.canStep && event.cancelable) {
      event.preventDefault();
      wheel.distance += amount;
      if (!wheel.stepped && (desktop.matches || event.deltaMode !== 0 || wheel.distance >= 20)) {
        wheel.stepped = step(direction);
      }
    }
  }, {passive: false});

  addEventListener('touchstart', event => {
    touch = null;
    if (desktop.matches || !acceptsGestures() || event.touches.length !== 1 || scrollY > 1) return;
    const point = event.touches[0];
    touch = {x: point.clientX, y: point.clientY, stepped: false};
  }, {passive: true});
  addEventListener('touchmove', event => {
    if (!touch || event.touches.length !== 1 || !event.cancelable) return;
    if (touch.stepped) { event.preventDefault(); return; }
    const dy = touch.y - event.touches[0].clientY;
    if (Math.abs(dy) <= Math.abs(touch.x - event.touches[0].clientX)) return;
    if (flow.dataset.scene === 'shop' && dy > 0) { touch = null; return; }
    event.preventDefault();
    if (Math.abs(dy) >= 16) touch.stepped = step(Math.sign(dy));
  }, {passive: false});
  for (const type of ['touchend', 'touchcancel']) {
    addEventListener(type, () => { touch = null; }, {passive: true});
  }

  addEventListener('keydown', event => {
    if (!acceptsGestures() || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
        event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
    if (event.key === ' ' && event.target.closest('button')) return;
    if (event.key === 'End') { show('shop'); return; }
    const down = ['ArrowDown', 'PageDown', ' '].includes(event.key) && !event.shiftKey;
    const up = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === ' ' && event.shiftKey);
    if ((down || up) && !event.repeat && step(down ? 1 : -1)) event.preventDefault();
  });

  function sceneForHash(hash) {
    if (hash === '#main') return 'photo';
    if (hash === '#intro-copy') return 'cta';
    if (['#gear', '#visit', '#story'].includes(hash)) return 'shop';
  }
  document.addEventListener('click', event => {
    if (!motion.matches) return;
    if (event.target.closest('[data-shop]')) {
      wheel = touch = null;
      show('shop', false);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    if (desktop.matches) {
      if (link === cue) {
        event.preventDefault();
        window.scrollTo({top: desktopStops[1], behavior: 'instant'});
        syncDesktopScene();
        copy.focus({preventScroll: true});
      }
      return;
    }
    const scene = sceneForHash(link.hash);
    if (scene) show(scene);
    if (link === cue) {
      event.preventDefault();
      copy.focus({preventScroll: true});
    }
  }, {capture: true});
  addEventListener('hashchange', () => {
    if (motion.matches && !desktop.matches) show(sceneForHash(location.hash) || (scrollY > 1 ? 'shop' : 'photo'));
  });

  function updatePool() {
    frame = 0;
    if (motion.matches && flow.dataset.scene === 'shop') {
      const start = desktop.matches ? desktopStops[2] : 0;
      const lane = Math.min(100, 100 * Math.max(0, scrollY - start) / catalog.offsetHeight);
      pool.style.setProperty('--lane-position', lane.toFixed(2) + '%');
    }
  }
  addEventListener('scroll', () => {
    if (!frame && motion.matches) frame = requestAnimationFrame(() => {
      if (desktop.matches) syncDesktopScene();
      updatePool();
    });
  }, {passive: true});
  new ResizeObserver(updatePool).observe(catalog);

  function configure() {
    wheel = touch = null;
    flow.classList.remove('can-fade');
    root.classList.toggle('has-swim-motion', motion.matches);
    if (motion.matches) {
      if (desktop.matches) {
        measureDesktopStops();
        syncDesktopScene(false);
      } else show(sceneForHash(location.hash) || (scrollY > 1 ? 'shop' : 'photo'), false);
      updatePool();
    } else {
      cue.inert = copy.inert = catalog.inert = false;
      delete flow.dataset.scene;
      pool.style.removeProperty('--lane-position');
    }
  }
  motion.addEventListener('change', configure);
  desktop.addEventListener('change', configure);
  addEventListener('resize', () => {
    if (!desktop.matches || !motion.matches) return;
    const index = scenes.indexOf(flow.dataset.scene);
    const atStop = index >= 0 && Math.abs(scrollY - desktopStops[index]) <= 1;
    measureDesktopStops();
    if (atStop) window.scrollTo({top: desktopStops[index], behavior: 'instant'});
    syncDesktopScene();
  });
  addEventListener('pageshow', event => {
    if (!event.persisted && scrollY > 1 && motion.matches) {
      if (desktop.matches) syncDesktopScene(false);
      else show('shop', false);
    }
  });
  configure();
})();
