// Bloom case study: pinned sideways strip + word-by-word text reveal.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) return;   // strip keeps native sideways scroll, text shows at once

  /* ---------- Text reveal ---------- */
  const texts = document.querySelectorAll(
    '.bl-hero__title, .bl-hero__intro, .bl-copy h2, .bl-copy h3, .bl-copy p'
  );

  // Wrap every word in a span, keeping <em>, <strong> etc. and the spaces
  const split = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let words = [];
    nodes.forEach((node) => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const w = document.createElement('span');
        w.className = 'bl-w';
        w.textContent = part;
        frag.append(w);
        words.push(w);
      });
      node.replaceWith(frag);
    });
    // long paragraphs stagger faster so none takes more than ~0.9s
    const step = Math.min(28, 900 / Math.max(words.length, 1));
    words.forEach((w, i) => w.style.setProperty('--d', `${Math.round(i * step)}ms`));
  };

  texts.forEach(split);

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-shown');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.1 });
    texts.forEach((el) => io.observe(el));
  } else {
    texts.forEach((el) => el.classList.add('is-shown'));
  }

  /* ---------- Pinned sideways tracks ([data-pin] > .bl-pin > .bl-track) ---------- */
  const pins = [...document.querySelectorAll('[data-pin]')].map((sec) => ({
    sec,
    pin: sec.querySelector('.bl-pin'),
    track: sec.querySelector('.bl-track'),
    dist: 0,
    top: 0,
  })).filter((p) => p.pin && p.track);
  if (!pins.length) return;

  let ticking = false;

  const measureOne = (p) => {
    p.sec.classList.add('is-pinned');
    p.track.removeAttribute('tabindex');      // the page scroll drives it now
    p.track.style.transform = 'none';

    // how far the track must travel for its last item to meet the right inset
    const inset = parseFloat(getComputedStyle(p.track).paddingLeft) || 0;
    const last = p.track.lastElementChild.getBoundingClientRect();
    p.dist = Math.max(0, Math.round(last.right + inset - p.track.getBoundingClientRect().right));

    // if the content is taller than the screen, stick with the track in view
    p.top = Math.min(0, innerHeight - p.pin.offsetHeight);
    p.sec.style.setProperty('--bl-pin-top', `${p.top}px`);
    p.sec.style.setProperty('--bl-pin-h', `${p.pin.offsetHeight + p.dist}px`);
  };

  const update = () => {
    ticking = false;
    pins.forEach((p) => {
      if (!p.dist) return;
      const t = Math.min(1, Math.max(0, (p.top - p.sec.getBoundingClientRect().top) / p.dist));
      p.track.style.transform = `translate3d(${(-t * p.dist).toFixed(1)}px, 0, 0)`;
    });
  };

  const measure = () => { pins.forEach(measureOne); update(); };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  measure();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  if (document.fonts) document.fonts.ready.then(measure);
})();
