(() => {
  // Soft UI sounds, synthesised live with Web Audio (no audio files).
  //  · hover  → a tiny high sine tick with a faint wooden knock
  //  · press  → a warmer, slightly longer tone with wood + a light chime
  // Plays on links and buttons. Muted when the visitor prefers reduced motion.
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const VOLUME = 0.3;
  const TARGETS = 'a[href], button, [role="tab"], [role="button"]';
  let ctx = null;
  let master = null;
  let lastHover = 0;

  // on/off, remembered across pages (falls back to "on" if storage is blocked)
  const KEY = 'portfolio-sound';
  let enabled = true;
  try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* keep default */ }

  const audio = () => {
    if (!ctx) {
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain();
      master.gain.value = VOLUME;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  // one decaying partial: sine at `freq`, peak `gain`, gone after `len` s
  const partial = (t, freq, gain, len, { glideTo, attack = 0.003 } = {}) => {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + len);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(amp).connect(master);
    osc.start(t);
    osc.stop(t + len + 0.02);
  };

  // short dry knock: two low inharmonic sines that die fast
  const wood = (t, f, gain, len) => {
    partial(t, f * 0.31, gain, len, { attack: 0.002 });
    partial(t, f * 0.47, gain * 0.34, len * 0.8, { attack: 0.002 });
  };

  const sounds = {
    hover() {
      const t = audio().currentTime;
      const f = hz(72);
      partial(t, f, 0.09, 0.03, { glideTo: f * 0.95 });
      wood(t, f, 0.05, 0.05);
    },
    press() {
      const t = audio().currentTime;
      const f = hz(77);
      partial(t, f, 0.16, 0.11);
      partial(t, f * 2.01, 0.012, 0.09);
      wood(t, f, 0.09, 0.09);
      partial(t, f * 2.01, 0.02, 0.2, { attack: 0.002 }); // chime tail
    },
  };

  // controls that are already "where you are" stay silent
  const target = (el) => {
    const hit = el?.closest?.(TARGETS);
    if (!hit) return null;
    if (hit.classList.contains('is-active') || hit.getAttribute('aria-current') === 'page') return null;
    if (hit.disabled || hit.getAttribute('aria-disabled') === 'true') return null;
    return hit;
  };

  const play = (name) => {
    if (!enabled || reduce.matches) return;
    try { sounds[name](); } catch { /* audio unavailable: stay silent */ }
  };

  // sound toggle in the nav: pressing it handles its own sound below
  const TOGGLE = '.sound-toggle';
  const isToggle = (el) => !!el?.closest?.(TOGGLE);

  const render = () => {
    document.querySelectorAll(TOGGLE).forEach((b) => {
      b.setAttribute('aria-pressed', String(enabled));
      b.title = enabled ? 'Turn sound off' : 'Turn sound on';
    });
  };

  const setEnabled = (on) => {
    enabled = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
    render();
    play('press'); // confirms "on"; silent when turning off
  };

  const init = () => {
    render();
    document.querySelectorAll(TOGGLE).forEach((b) =>
      b.addEventListener('click', () => setEnabled(!enabled)));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const hit = target(e.target);
    if (!hit || target(e.relatedTarget) === hit) return; // moving inside the same control
    const now = performance.now();
    if (now - lastHover < 40) return;
    lastHover = now;
    play('hover');
  }, true);

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // the first press anywhere also unlocks audio, so hovers work afterwards
    if (target(e.target) && !isToggle(e.target)) play('press');
    else if (!reduce.matches) audio();
  }, true);

  document.addEventListener('keydown', (e) => {
    const el = document.activeElement;
    if ((e.key === 'Enter' || e.key === ' ') && target(el) && !isToggle(el)) play('press');
  }, true);
})();
