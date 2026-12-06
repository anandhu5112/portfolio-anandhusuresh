/* ==========================================================================
   Activity board — a contribution-style graph that spells a message on hover.

   Usage:
     <div class="activity-board" data-year="2026"></div>
     ActivityBoard.mount(el, { year, data, text })   → returns { destroy }

   Every element with [data-activity-board] / .activity-board is mounted
   automatically on load.

   Real data: pass `data` as an array of { date: 'YYYY-MM-DD', count: n }.
   Without it, a seeded pseudo-random pattern is used (same on every load).
   ========================================================================== */
(() => {
  const WEEKS = 53;
  const DAYS = 7;
  const DAY_MS = 86400000;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const HOLD_MS = 500;      // text sits still before it starts moving
  const STEP_MS = 90;       // one column per step
  const TRAIL_COLS = 8;     // blank columns after the text before it loops

  // 5 × 7 pixel font (rows top → bottom)
  const GLYPHS = {
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
    I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
    N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
    Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  };

  /** Text → array of columns, each an array of 7 booleans. */
  function textColumns(text) {
    const cols = [];
    const blank = () => Array(DAYS).fill(false);
    const chars = text.toUpperCase().split('');
    chars.forEach((ch, i) => {
      if (ch === ' ') { cols.push(blank(), blank(), blank()); return; }
      const g = GLYPHS[ch];
      if (!g) return;
      for (let x = 0; x < 5; x++) cols.push(g.map((row) => row[x] === '1'));
      const next = chars[i + 1];
      if (next && next !== ' ') cols.push(blank());   // 1 blank column between letters
    });
    for (let i = 0; i < TRAIL_COLS; i++) cols.push(blank());
    return cols;
  }

  /** Seeded generator (Park–Miller) → levels 0–4 for each day. */
  function seededLevels(count, seed = 7) {
    let s = seed;
    const out = [];
    for (let i = 0; i < count; i++) {
      s = (s * 16807) % 2147483647;
      const r = s / 2147483647;
      out.push(r > 0.93 ? 4 : r > 0.86 ? 3 : r > 0.78 ? 2 : r > 0.68 ? 1 : 0);
    }
    return out;
  }

  /** Default count → level mapping for real data. */
  const countToLevel = (n) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 9 ? 3 : 4);

  const iso = (t) => new Date(t).toISOString().slice(0, 10);

  function mount(root, opts = {}) {
    const year = Number(opts.year || root.dataset.year || new Date().getFullYear());
    const message = opts.text || root.dataset.text || 'DESIGN EVERYDAY';
    const toLevel = opts.toLevel || countToLevel;

    // Grid starts on the Sunday on or before Jan 1 (UTC, so DST never shifts a day)
    const jan1 = Date.UTC(year, 0, 1);
    const start = jan1 - new Date(jan1).getUTCDay() * DAY_MS;
    const yearEnd = Date.UTC(year + 1, 0, 1);

    // Levels for in-year days
    const daysInYear = Math.round((yearEnd - jan1) / DAY_MS);
    let levels;
    if (Array.isArray(opts.data)) {
      const byDate = new Map(opts.data.map((d) => [d.date, d.count]));
      levels = Array.from({ length: daysInYear }, (_, i) => toLevel(byDate.get(iso(jan1 + i * DAY_MS)) || 0));
    } else {
      levels = seededLevels(daysInYear);
    }

    // ---- Build markup once ----
    root.classList.add('activity-board');
    root.innerHTML = '';

    const scroller = document.createElement('div');
    scroller.className = 'ab__scroll';
    const inner = document.createElement('div');
    inner.className = 'ab__inner';

    const months = document.createElement('div');
    months.className = 'ab__months';
    months.setAttribute('aria-hidden', 'true');
    for (let m = 0; m < 12; m++) {
      const week = Math.floor((Date.UTC(year, m, 1) - start) / DAY_MS / 7);
      const label = document.createElement('span');
      label.textContent = MONTHS[m];
      label.style.gridColumn = `${week + 1} / span 4`;
      months.appendChild(label);
    }

    const days = document.createElement('div');
    days.className = 'ab__days';
    days.setAttribute('aria-hidden', 'true');
    ['', 'Mon', '', 'Wed', '', 'Fri', ''].forEach((d) => {
      const s = document.createElement('span');
      s.textContent = d;
      days.appendChild(s);
    });

    const grid = document.createElement('div');
    grid.className = 'ab__grid';
    grid.setAttribute('role', 'img');
    grid.setAttribute('aria-label', `Activity graph for ${year}`);

    const cells = [];   // cells[col][row]
    for (let c = 0; c < WEEKS; c++) {
      cells.push([]);
      for (let r = 0; r < DAYS; r++) {
        const t = start + (c * 7 + r) * DAY_MS;
        const cell = document.createElement('span');
        cell.className = 'ab__cell';
        if (t < jan1 || t >= yearEnd) {
          cell.classList.add('is-out');
        } else {
          const lvl = levels[Math.round((t - jan1) / DAY_MS)];
          cell.classList.add(`lv${lvl}`);
          cell.title = `${iso(t)}`;
        }
        grid.appendChild(cell);   // DOM order = column by column (grid-auto-flow: column)
        cells[c].push(cell);
      }
    }

    const body = document.createElement('div');
    body.className = 'ab__body';
    body.append(days, grid);
    inner.append(months, body);
    scroller.appendChild(inner);

    const foot = document.createElement('div');
    foot.className = 'ab__foot';
    foot.innerHTML =
      '<span class="ab__hint">Hover the board ✦</span>' +
      '<span class="ab__legend" aria-hidden="true">Less' +
      [0, 1, 2, 3, 4].map((l) => `<i class="ab__cell lv${l}"></i>`).join('') +
      'More</span>';

    root.append(scroller, foot);

    // ---- Hover: scrolling text ----
    const pattern = textColumns(message);
    const L = pattern.length;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let startedAt = 0;
    let shown = -1;

    // Column c shows pattern[(c - 1 + offset) mod L] → text starts 1 column in
    const paint = (offset) => {
      if (offset === shown) return;
      shown = offset;
      for (let c = 0; c < WEEKS; c++) {
        const col = pattern[(((c - 1 + offset) % L) + L) % L];
        for (let r = 0; r < DAYS; r++) cells[c][r].classList.toggle('is-on', col[r]);
      }
    };

    const tick = (now) => {
      const elapsed = now - startedAt - HOLD_MS;
      paint(elapsed > 0 ? Math.floor(elapsed / STEP_MS) % L : 0);
      raf = requestAnimationFrame(tick);
    };

    const enter = () => {
      shown = -1;
      root.classList.add('is-text');
      paint(0);                                    // text appears immediately
      if (reduceMotion.matches) return;            // static text only
      cancelAnimationFrame(raf);
      startedAt = performance.now();
      raf = requestAnimationFrame(tick);
    };

    const leave = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      root.classList.remove('is-text');            // cells fade back to their levels
    };

    grid.addEventListener('mouseenter', enter);
    grid.addEventListener('mouseleave', leave);

    return {
      stop: leave,
      destroy() {
        leave();
        grid.removeEventListener('mouseenter', enter);
        grid.removeEventListener('mouseleave', leave);
        root.innerHTML = '';
      },
    };
  }

  window.ActivityBoard = { mount };

  // Auto-mount, and stop any running animation when the page goes away
  const boards = [];
  document.querySelectorAll('[data-activity-board], .activity-board').forEach((el) => boards.push(mount(el)));
  window.addEventListener('pagehide', () => boards.forEach((b) => b.stop()));
})();
