// Site-wide music. The home sidebar has the player UI ([data-player]); every
// other page plays the same audio without it. The song, position and
// play/pause are saved for the visit, so moving between pages carries the
// music on (it picks up where it was, with a brief gap while the page loads).
// The speaker toggle (sound.js) pauses the music when muted and resumes it
// when turned back on. Starts at 70% volume.
(() => {
  const SONGS = [
    { title: 'Motions', artist: 'kerala dust', src: 'assets/music/motions.mp3', art: 'assets/music/disc-motions.webp' },
    { title: 'Minnaminungum', artist: 'my dear kuttichathan', src: 'assets/music/minnaminungum.mp3', art: 'assets/music/disc-minnaminungum.webp' },
  ];
  const VOLUME = 0.7;
  const KEY = 'portfolio-music';

  const root = document.querySelector('[data-player]');
  const audio = (root && root.querySelector('audio')) || new Audio();
  audio.preload = 'none';
  audio.volume = VOLUME;

  // player UI (home only)
  const $ = (s) => (root ? root.querySelector(s) : null);
  const disc = $('.player__disc');
  const art = $('.player__art');
  const title = $('.player__title');
  const artist = $('.player__artist');
  const bar = $('.player__bar');
  const fill = $('.player__fill');
  const playBtn = $('.player__play');
  const [prevBtn, nextBtn] = root ? root.querySelectorAll('.player__skip') : [];

  const soundOn = () => (window.portfolioSoundOn ? window.portfolioSoundOn() : true);

  // saved state: i = song, t = seconds, playing = should be playing,
  // resume = was playing when muted (play again once unmuted)
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch (e) { return null; } };
  let state = Object.assign({ i: 0, t: 0, playing: false, resume: false }, read());
  const save = () => {
    state.i = index;
    if (audio.src) state.t = audio.currentTime || 0;
    try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* not remembered */ }
  };

  let index = ((state.i % SONGS.length) + SONGS.length) % SONGS.length;
  let leaving = false;
  let muting = false;

  /* ---------- UI ---------- */
  const label = () => {
    if (!root) return;
    const s = SONGS[index];
    const verb = audio.paused ? 'Play' : 'Pause';
    playBtn.setAttribute('aria-label', verb);
    disc.setAttribute('aria-label', `${verb} ${s.title} by ${s.artist}`);
  };
  const setProgress = () => {
    if (!root) return;
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    fill.style.width = `${pct}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(pct)));
  };
  const showSong = (animate) => {
    if (!root) return;
    const s = SONGS[index];
    const swap = () => {
      art.src = s.art;
      art.style.animation = 'none';      // new disc starts upright
      void art.offsetWidth;
      art.style.animation = '';
      root.classList.remove('is-switching');
    };
    if (animate) { root.classList.add('is-switching'); setTimeout(swap, 200); } else swap();
    title.textContent = s.title;
    artist.textContent = s.artist;
  };

  /* ---------- playback ---------- */
  // attach a song; optionally jump to a saved position once it can seek
  const attach = (i, at) => {
    index = ((i % SONGS.length) + SONGS.length) % SONGS.length;
    const s = SONGS[index];
    audio.src = s.src;
    audio.volume = VOLUME;
    if (at > 0) {
      audio.addEventListener('loadedmetadata', () => {
        try { audio.currentTime = Math.min(at, (audio.duration || at) - 0.5); } catch (e) { /* not seekable */ }
      }, { once: true });
    }
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: s.title, artist: s.artist,
        artwork: [{ src: s.art, sizes: '200x200', type: 'image/webp' }],
      });
    }
  };

  // autoplay can be blocked on a fresh page: then start on the first tap/key
  const tryPlay = () => audio.play().catch((err) => {
    if (err && err.name !== 'NotAllowedError') return;
    const go = () => {
      off();
      if (state.playing && soundOn() && audio.paused) audio.play().catch(() => {});
    };
    const off = () => ['pointerdown', 'keydown'].forEach((t) => document.removeEventListener(t, go, true));
    ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, go, true));
  });

  // a press on play / the disc: also turns sound back on if it was muted
  const userPlay = () => {
    if (!soundOn() && window.portfolioSetSound) {
      state.resume = false;               // we'll start it ourselves
      window.portfolioSetSound(true);
    }
    if (!audio.src) attach(index, state.t);
    state.playing = true;
    audio.play().catch(() => {});
  };
  const userPause = () => { state.playing = false; state.resume = false; audio.pause(); };

  const skip = (step) => {
    const keepPlaying = !audio.paused || !audio.src;
    attach(index + step, 0);
    state.t = 0;
    showSong(true);
    setProgress();
    if (keepPlaying) userPlay(); else save();
    label();
  };

  audio.addEventListener('play', () => {
    state.playing = true; state.resume = false; save();
    if (root) root.classList.add('is-playing');
    label();
  });
  audio.addEventListener('pause', () => {
    if (root) root.classList.remove('is-playing');
    label();
    if (leaving) return;                  // page is unloading: keep "playing"
    if (muting) { muting = false; save(); return; }   // muted: keep "resume"
    state.playing = false;
    state.resume = false;
    save();
  });
  let lastSave = 0;
  audio.addEventListener('timeupdate', () => {
    setProgress();
    const now = Date.now();
    if (now - lastSave > 1000) { lastSave = now; save(); }
  });
  audio.addEventListener('ended', () => { state.t = 0; skip(1); });

  // save the exact spot when leaving for another page
  addEventListener('pagehide', () => { leaving = true; state.playing = !audio.paused; save(); });
  // coming back through the browser's back/forward cache: catch up
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    leaving = false;
    state = Object.assign(state, read());
    if (state.i !== index || !audio.src) attach(state.i, state.t);
    else try { audio.currentTime = state.t; } catch (err) { /* not seekable */ }
    showSong(false);
    if (state.playing && soundOn()) tryPlay(); else audio.pause();
  });

  // speaker toggle: muting pauses the music, unmuting resumes it
  document.addEventListener('portfolio:sound', (e) => {
    if (!e.detail.enabled) {
      if (!audio.paused) {
        muting = true;                    // the pause handler clears it
        state.playing = false;
        state.resume = true;
        audio.pause();
      }
    } else if (state.resume) {
      state.resume = false;
      state.playing = true;
      if (!audio.src) attach(index, state.t);
      audio.play().catch(() => {});
    }
  });

  /* ---------- controls (home) ---------- */
  if (root) {
    const toggle = () => (audio.paused ? userPlay() : userPause());
    playBtn.addEventListener('click', toggle);
    disc.addEventListener('click', toggle);
    prevBtn.addEventListener('click', () => skip(-1));
    nextBtn.addEventListener('click', () => skip(1));

    const seekTo = (ratio) => {
      if (!audio.duration) return;
      audio.currentTime = Math.min(Math.max(ratio, 0), 1) * audio.duration;
      setProgress();
      save();
    };
    bar.addEventListener('click', (e) => {
      const r = bar.getBoundingClientRect();
      seekTo((e.clientX - r.left) / r.width);
    });
    bar.addEventListener('keydown', (e) => {
      if (!audio.duration || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault();
      seekTo((audio.currentTime + (e.key === 'ArrowRight' ? 5 : -5)) / audio.duration);
    });
  }

  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => skip(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => skip(1));
  }

  /* ---------- start: carry on from the last page ---------- */
  showSong(false);
  if (state.playing && soundOn()) {
    attach(index, state.t);
    tryPlay();
  }
  label();
})();
