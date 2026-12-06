(() => {
  // Tabs: interactions ↔ case studies. Both groups are listed.
  //  · Scrolling: the active tab follows the group in view.
  //  · Tapping the lower group: it rises to the top while the other sinks down
  //    behind it (their order swaps). Tapping the top group scrolls back to it.
  const tabs = [...document.querySelectorAll('.tab')];
  const panelsWrap = document.querySelector('.panels');
  const tabsBar = document.querySelector('.tabs');
  const panelOf = (t) => document.getElementById(t.getAttribute('aria-controls'));
  const tabOf = (p) => tabs.find((t) => panelOf(t) === p);
  const SWAP_MS = 700;
  let swapping = false;

  const setActive = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
    });
  };

  // where the list starts once the sticky tab bar is accounted for
  const listTop = () => {
    const y = panelsWrap.getBoundingClientRect().top + scrollY - tabsBar.offsetHeight - 16;
    return Math.max(0, Math.round(y));
  };

  const bringToTop = (tab, animate = true) => {
    const target = panelOf(tab);
    setActive(tab);
    // every card in both groups is shown; the groups move as blocks
    panelsWrap.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (panelsWrap.firstElementChild === target) {                  // already on top
      if (animate) window.scrollTo({ top: listTop(), behavior: still ? 'auto' : 'smooth' });
      return;
    }
    const other = panelsWrap.firstElementChild;
    if (!animate || still) {
      panelsWrap.prepend(target);
      if (animate) window.scrollTo({ top: listTop() });
      return;
    }

    // FLIP: remember where both groups are on screen, swap their order, jump to
    // the list top, then animate each group from its old screen spot to the new one.
    swapping = true;
    const before = new Map([target, other].map((p) => [p, p.getBoundingClientRect().top]));
    panelsWrap.prepend(target);
    window.scrollTo({ top: listTop(), behavior: 'instant' });
    const ease = 'cubic-bezier(.22, .61, .36, 1)';
    const dyT = before.get(target) - target.getBoundingClientRect().top;
    const dyO = before.get(other) - other.getBoundingClientRect().top;

    target.classList.add('is-front');
    other.classList.add('is-back');
    target.animate(
      [{ transform: `translateY(${dyT}px)` }, { transform: 'none' }],
      { duration: SWAP_MS, easing: ease }
    );
    other.animate(
      [
        { transform: `translateY(${dyO}px)`, opacity: 1 },
        { transform: `translateY(${dyO * 0.45}px) scale(.94)`, opacity: .35, offset: .55 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: SWAP_MS, easing: ease }
    ).finished.finally(() => {
      target.classList.remove('is-front');
      other.classList.remove('is-back');
      swapping = false;
    });
  };

  // scroll-spy: a group becomes active once its top passes 45% of the screen
  let spyQueued = false;
  const spy = () => {
    spyQueued = false;
    if (swapping) return;
    const line = Math.max(tabsBar.getBoundingClientRect().bottom + 40, innerHeight * 0.45);
    const groups = [...panelsWrap.children];
    let active = groups[0];
    groups.forEach((g) => { if (!g.hidden && g.getBoundingClientRect().top <= line) active = g; });
    const t = tabOf(active);
    if (t && !t.classList.contains('is-active')) setActive(t);
  };

  if (tabs.length && panelsWrap && tabsBar) {
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => bringToTop(tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        bringToTop(next);
        next.focus();
      });
    });
    window.addEventListener('scroll', () => {
      if (!spyQueued) { spyQueued = true; requestAnimationFrame(spy); }
    }, { passive: true });

    // arriving via index.html#case-studies (e.g. "go back"): put that group on top
    const tabForHash = () => tabs.find((t) => '#' + t.getAttribute('aria-controls') === location.hash);
    const initial = tabForHash();
    if (initial) bringToTop(initial, false); else setActive(tabOf(panelsWrap.firstElementChild));
    window.addEventListener('hashchange', () => { const t = tabForHash(); if (t) bringToTop(t); });
  }

  // Interaction videos: play on hover (mouse), play while in view (touch)
  const videos = [...document.querySelectorAll('.shot video')];
  const play = (v) => { const p = v.play(); if (p) p.catch(() => {}); };
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (canHover) {
    videos.forEach((v) => {
      const card = v.closest('.shot');
      card.addEventListener('mouseenter', () => play(v));
      card.addEventListener('mouseleave', () => v.pause());
    });
  } else if (!reduceMotion && 'IntersectionObserver' in window) {
    // Observe the card, not the <video>: the video is larger than its clipped screen.
    const vio = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        const v = target.querySelector('video');
        isIntersecting ? play(v) : v.pause();
      });
    }, { threshold: 0.6 });
    videos.forEach((v) => vio.observe(v.closest('.shot')));
  }

  // Interaction lightbox: click / Enter on a card → it grows to the centre,
  // the page blurs, and its animation loops. Esc, backdrop or ✕ closes it.
  const shots = [...document.querySelectorAll('.shots .shot')];
  if (shots.length) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.hidden = true;
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Interaction preview');
    lb.innerHTML =
      '<div class="lightbox__backdrop"></div>' +
      '<button class="lightbox__close" type="button" aria-label="Close preview">✕</button>' +
      '<div class="lightbox__stage"></div>';
    document.body.appendChild(lb);
    const stage = lb.querySelector('.lightbox__stage');
    const closeBtn = lb.querySelector('.lightbox__close');
    const DUR = 450;
    let clone = null;
    let opener = null;

    // transform that makes `el` (at its centred spot) sit exactly over `rect`
    const fromRect = (el, rect) => {
      const r = el.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - (r.left + r.width / 2);
      const dy = rect.top + rect.height / 2 - (r.top + r.height / 2);
      return `translate(${dx}px, ${dy}px) scale(${rect.width / r.width})`;
    };

    const open = (shot) => {
      if (clone) return;
      opener = shot;
      clone = shot.cloneNode(true);
      clone.classList.remove('reveal');
      clone.classList.add('lightbox__card');
      clone.removeAttribute('tabindex');
      clone.removeAttribute('role');
      clone.removeAttribute('aria-label');
      stage.appendChild(clone);
      lb.hidden = false;
      document.documentElement.classList.add('lb-open');

      // the enlarged copy loops; it picks up where the card's video was
      const src = shot.querySelector('video');
      const vid = clone.querySelector('video');
      if (vid) {
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        const t = src ? src.currentTime : 0;
        vid.addEventListener('loadedmetadata', () => { try { vid.currentTime = t; } catch (e) {} }, { once: true });
        play(vid);
        if (src) src.pause();
      }

      if (!reduceMotion) {
        clone.style.transition = 'none';
        clone.style.transform = fromRect(clone, shot.getBoundingClientRect());
        clone.getBoundingClientRect();            // commit the start position
        clone.style.transition = '';
      }
      requestAnimationFrame(() => {
        lb.classList.add('is-open');
        clone.style.transform = '';
      });
      closeBtn.focus({ preventScroll: true });
    };

    const close = () => {
      if (!clone) return;
      const c = clone;
      clone = null;
      lb.classList.remove('is-open');
      if (!reduceMotion) c.style.transform = fromRect(c, opener.getBoundingClientRect());
      setTimeout(() => {
        c.remove();
        lb.hidden = true;
        document.documentElement.classList.remove('lb-open');
      }, reduceMotion ? 0 : DUR);
      opener.focus({ preventScroll: true });
    };

    shots.forEach((shot) => {
      const media = shot.querySelector('video, img');
      const label = media && (media.getAttribute('aria-label') || media.getAttribute('alt'));
      shot.tabIndex = 0;
      shot.setAttribute('role', 'button');
      shot.setAttribute('aria-label', 'Open preview' + (label ? ': ' + label : ''));
      shot.addEventListener('click', () => open(shot));
      shot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(shot); }
      });
    });
    lb.querySelector('.lightbox__backdrop').addEventListener('click', close);
    closeBtn.addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (!clone) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); }   // keep focus inside
    });
  }

  // Archives folder: leans toward the pointer (mouse only)
  if (canHover && !reduceMotion) {
    document.querySelectorAll('.archive').forEach((card) => {
      const folder = card.querySelector('.folder');
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        folder.style.setProperty('--ry', (x * 14).toFixed(2) + 'deg');
        folder.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', () => {
        folder.style.setProperty('--rx', '0deg');
        folder.style.setProperty('--ry', '0deg');
      });
    });
  }

  // About: career accordion. Mouse → CSS :hover. Touch → tap to open (one at
  // a time, first open by default, as in the mobile design). Keyboard → focus.
  const exps = [...document.querySelectorAll('.exp[data-expandable]')];
  const setOpen = (el, on) => {
    el.classList.toggle('is-open', on);
    el.querySelector('.exp__head').setAttribute('aria-expanded', String(on));
  };
  if (exps.length) {
    if (!canHover) {
      setOpen(exps[0], true);
      exps.forEach((el) => {
        el.querySelector('.exp__head').addEventListener('click', () => {
          const on = !el.classList.contains('is-open');
          exps.forEach((other) => setOpen(other, other === el && on));
        });
      });
    } else {
      // keep aria-expanded in sync with the hover/focus expansion
      exps.forEach((el) => {
        const head = el.querySelector('.exp__head');
        const sync = (on) => head.setAttribute('aria-expanded', String(on));
        el.addEventListener('mouseenter', () => sync(true));
        el.addEventListener('mouseleave', () => sync(head.matches(':focus-visible')));
        head.addEventListener('focus', () => sync(true));
        head.addEventListener('blur', () => sync(el.matches(':hover')));
      });
    }
  }

  // Floating top back button: rides over the glass panel; hides once the panel's
  // bottom edge scrolls past it or the bottom back button is on screen
  // (and comes back when scrolling up)
  const floatBack = document.querySelector('.cs-back--float');
  const panel = document.querySelector('[data-float-panel]');
  const endBack = document.querySelector('.cs-back--end');
  if (floatBack && panel) {
    const link = floatBack.querySelector('a');
    let ticking = false;
    const update = () => {
      ticking = false;
      const pastPanel = panel.getBoundingClientRect().bottom < floatBack.getBoundingClientRect().bottom + 24;
      const atEnd = endBack && endBack.getBoundingClientRect().top < window.innerHeight;
      const hide = pastPanel || atEnd;
      floatBack.classList.toggle('is-hidden', hide);
      if (link) link.tabIndex = hide ? -1 : 0;
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  // Download my CV ([data-cv]): fetch the file first, hand it to the browser
  // to save, and only then turn the button into a tick. If the file can't be
  // fetched nothing changes. The tick is remembered for the visit (all pages).
  const cv = document.querySelector('[data-cv]');
  if (cv) {
    const KEY = 'cv-downloaded';
    const status = cv.querySelector('[data-cv-status]');
    const markDone = (announce) => {
      cv.classList.add('is-done');
      cv.setAttribute('aria-label', 'CV downloaded. Download again');
      if (announce && status) status.textContent = 'CV downloaded';
    };
    try { if (sessionStorage.getItem(KEY)) markDone(false); } catch (e) { /* storage blocked */ }

    let busy = false;
    cv.addEventListener('click', async (e) => {
      if (!window.fetch || !URL.createObjectURL) return;   // let the plain link download it
      e.preventDefault();
      if (busy) return;
      busy = true;
      cv.classList.add('is-busy');
      try {
        const res = await fetch(cv.href);
        if (!res.ok) throw new Error(`CV ${res.status}`);
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = cv.getAttribute('download') || 'cv.pdf';
        document.body.append(a);
        a.click();                                           // sent to download
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        markDone(true);
        try { sessionStorage.setItem(KEY, '1'); } catch (err) { /* storage blocked */ }
      } catch (err) {
        console.warn('CV download failed', err);
      } finally {
        busy = false;
        cv.classList.remove('is-busy');
      }
    });
  }

  // Case study lock: [data-lock="<dialog id>"] links open a 4 digit code
  // popup. Right code → green tick, success sound, then on to the case study.
  // Wrong code → red cross, error sound, shake, cleared for another go.
  // Unlocking is remembered for the visit (case-bloom.html checks it too).
  // Note: this keeps casual visitors out; it is not real security.
  const lock = document.getElementById('bloom-lock');
  if (lock && lock.showModal) {
    const CODE = '2255';
    const KEY = 'case-unlock:bloom';
    const form = lock.querySelector('form');
    const digits = [...lock.querySelectorAll('.lock__digit')];
    const status = lock.querySelector('[data-lock-status]');
    const sound = (name) => window.portfolioSound && window.portfolioSound(name);
    let dest = 'case-bloom.html';
    let settled = false;   // a result is showing; ignore input until reset

    const unlocked = () => { try { return !!sessionStorage.getItem(KEY); } catch (e) { return false; } };
    const reset = () => {
      settled = false;
      lock.classList.remove('is-success', 'is-error');
      digits.forEach((d) => { d.value = ''; d.disabled = false; });
      status.textContent = '';
    };
    const open = (href) => {
      dest = href || dest;
      reset();
      lock.showModal();
      digits[0].focus();
    };

    document.querySelectorAll('[data-lock="bloom-lock"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        if (unlocked()) return;            // already unlocked this visit
        e.preventDefault();
        open(a.href);
      });
    });
    // sent back here from the locked page itself
    if (new URLSearchParams(location.search).get('unlock') === 'bloom' && !unlocked()) open();

    const check = () => {
      if (settled) return;
      const code = digits.map((d) => d.value).join('');
      if (code.length < digits.length) {
        (digits.find((d) => !d.value) || digits[0]).focus();
        return;
      }
      settled = true;
      if (code === CODE) {
        lock.classList.add('is-success');
        digits.forEach((d) => { d.disabled = true; });
        status.textContent = 'Code accepted. Opening the case study.';
        sound('success');
        try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* not remembered */ }
        setTimeout(() => { location.href = dest; }, 800);
      } else {
        lock.classList.remove('is-error');
        void lock.offsetWidth;             // restart the shake
        lock.classList.add('is-error');
        status.textContent = 'Wrong code. Try again.';
        sound('error');
        setTimeout(() => { reset(); digits[0].focus(); }, 1200);
      }
    };

    form.addEventListener('submit', (e) => { e.preventDefault(); check(); });

    digits.forEach((d, i) => {
      d.addEventListener('input', () => {
        const v = d.value.replace(/\D/g, '');
        d.value = v.slice(-1);
        if (!d.value) return;
        if (i < digits.length - 1) digits[i + 1].focus();
        else check();                      // fourth digit in: try it
      });
      d.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !d.value && i > 0) {
          digits[i - 1].value = '';
          digits[i - 1].focus();
          e.preventDefault();
        } else if (e.key === 'ArrowLeft' && i > 0) {
          digits[i - 1].focus();
        } else if (e.key === 'ArrowRight' && i < digits.length - 1) {
          digits[i + 1].focus();
        }
      });
      d.addEventListener('paste', (e) => {
        const text = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (!text) return;
        e.preventDefault();
        digits.forEach((box, j) => { if (j >= i) box.value = text[j - i] || box.value; });
        const next = digits.find((box) => !box.value);
        if (next) next.focus(); else check();
      });
      d.addEventListener('focus', () => d.select());
    });

    // click on the blurred page closes it
    lock.addEventListener('click', (e) => { if (e.target === lock && !lock.classList.contains('is-success')) lock.close(); });
    lock.addEventListener('close', reset);
  }

  // Back button that follows the scroll ([data-back-float]): once the page's
  // own back button passes the top, a glass copy pins at the same spot. Both
  // dissolve near the bottom of the page (or once the end back button shows).
  const ownBack = document.querySelector('[data-back-float]');
  if (ownBack) {
    const fl = document.createElement('nav');
    fl.className = 'back-float is-hidden';
    fl.setAttribute('aria-label', 'Back');
    const copy = ownBack.cloneNode(true);     // back pill + speaker toggle
    copy.removeAttribute('data-back-float');
    [copy, ...copy.querySelectorAll('*')].forEach((el) =>
      el.classList.remove('back-pill--light', 'sound-toggle--light'));
    fl.append(copy);
    fl.inert = true;
    document.body.append(fl);

    const endBtn = document.querySelector('.cs-back--end');
    let ticking = false;
    const update = () => {
      ticking = false;
      const r = ownBack.getBoundingClientRect();
      const doc = document.documentElement;
      const atEnd = (endBtn && endBtn.getBoundingClientRect().top < innerHeight) ||
        scrollY + innerHeight >= doc.scrollHeight - 120;
      const show = r.top < 16 && !atEnd;
      fl.style.left = `${Math.round(r.left)}px`;
      fl.classList.toggle('is-hidden', !show);
      fl.inert = !show;
      // a back button that stays on screen (pinned sidebar) dissolves too
      ownBack.classList.toggle('is-dissolved', atEnd && scrollY > 0);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  // Before / after comparison slider
  document.querySelectorAll('.compare__stage').forEach((stage) => {
    const range = stage.querySelector('.compare__range');
    if (!range) return;
    const set = () => stage.style.setProperty('--pos', `${range.value}%`);
    range.addEventListener('input', set);
    set();
  });

  // Animated banners: pause the drift while off screen
  const banners = [...document.querySelectorAll('.bn')];
  if (banners.length && 'IntersectionObserver' in window) {
    const bio = new IntersectionObserver((entries) => {
      entries.forEach((e) => e.target.classList.toggle('is-paused', !e.isIntersecting));
    }, { threshold: 0 });
    banners.forEach((b) => bio.observe(b));
  }

  // Fade-in on scroll
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  items.forEach((el) => io.observe(el));

  /* ---------- Design system closing animation: pause offscreen + halftone particles ---------- */
  const afs = [...document.querySelectorAll('.af')];
  afs.forEach((af) => {
    const cv = af.querySelector('.af__dots');
    const ctx = cv && cv.getContext('2d');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, dpr = 1, on = false, raf = 0, last = 0;
    const motes = [];
    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      motes.length = 0;
      for (let i = 0; i < Math.round(W * H / 900); i++) motes.push({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 22, s: 1.5 + Math.random() * 2, p: Math.random() * 6.28 });
    };
    const draw = (t) => {
      t /= 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#fd7149';   /* orange dots, same orange as the line */
      const k = W / 42;                        /* 1 design px */
      const step = 6 * k;
      const cy = H * (308.5 / 618);
      for (let y = step / 2; y < H; y += step) {
        const ys = y / k, dy = Math.abs(y - cy) / k;
        for (let x = step / 2; x < W; x += step) {
          const xs = x / k;
          /* same flare as the glow: half-height 193.5 at the line, growing ~0.57 per design px to the right */
          const ry = 193.5 + xs * .57;
          const fy = Math.min(1, Math.max(0, (ry + 30 - dy) / 90));
          /* wavy right edge: the edge itself rolls between 28 and 42px along slow waves, and dots
             shrink smoothly to nothing as they reach it, so it moves like the rest of the field */
          const edge = 28 + 14 * (.5 + .5 * Math.sin(ys * .04 + t * 1.1 + Math.sin(ys * .013 - t * .5) * 2.2));
          const fx = Math.min(1, Math.max(0, (edge - xs) / 12));
          const f = fx * fy;
          if (f < .03) continue;
          const n = Math.sin(xs * .045 - t * 1.6 + Math.sin(ys * .028 + t * .6) * 1.6) * .5
                  + Math.sin(ys * .06 + xs * .02 + t * 1.1) * .3
                  + Math.sin((xs + ys) * .024 - t * .8) * .2;
          const a = Math.min(1, Math.max(0, (n * .5 + .5) * 1.4 - .2)) * f;
          if (a < .04) continue;
          const d = Math.min((.6 + a * 5.4) * k, 2 * (W - x));  /* halftone dot: grows/shrinks smoothly, never past 42px */
          ctx.globalAlpha = .55 + a * .45;
          ctx.beginPath(); ctx.arc(x, y, d / 2, 0, 6.2832); ctx.fill();
        }
      }
      const ry0 = H * (193.5 / 618);
      for (const m of motes) {                  /* a few loose specks drifting right, out of the line */
        const x = (m.x + t * m.v * k) % W;
        const fx = Math.min(1, (W - x) / (W * .4)), dy = (m.y - cy) / (ry0 + x * .57);
        const a = fx * Math.max(0, 1 - dy * dy) * (.55 + .45 * Math.sin(t * 2.2 + m.p));
        if (a < .04) continue;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(x, m.y, m.s * k / 2, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 33) return;                /* ~30fps is plenty for dots this small */
      last = t; draw(t);
    };
    const start = () => { if (!ctx || on) return; on = true; if (still) draw(0); else raf = requestAnimationFrame(loop); };
    const stop = () => { on = false; cancelAnimationFrame(raf); };
    if (ctx) { size(); window.addEventListener('resize', () => { size(); if (still || !on) draw(performance.now()); }); }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => es.forEach((e) => {
        af.classList.toggle('is-paused', !e.isIntersecting);
        e.isIntersecting ? start() : stop();
      }), { threshold: 0 }).observe(af);
    } else start();
  });
})();
