/* Neveryon — glass sound: tink on button press, soft key sound while typing (synthesised, no audio files). */
(() => {
  'use strict';
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  let ctx = null;
  let out = null;
  let noise = null;
  let lastPlay = -Infinity;

  function init() {
    if (ctx) return ctx;
    ctx = new AudioCtx({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(comp);
    comp.connect(ctx.destination);

    // 60 ms of white noise = the tiny "tick" at the start of a glass tap.
    const length = Math.floor(ctx.sampleRate * 0.06);
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  // Inharmonic partials of a small glass: ratio, relative level, relative decay.
  const PARTIALS = [
    [1.0, 1.0, 1.0],
    [2.32, 0.55, 0.7],
    [4.25, 0.32, 0.45],
    [6.63, 0.16, 0.3],
  ];

  /**
   * kind 'click' = fuller glass "tink", kind 'key' = shorter, softer, higher.
   */
  function glass(kind) {
    const c = init();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});

    const now = c.currentTime;
    if (now - lastPlay < 0.018) return; // avoid machine-gun stacking
    lastPlay = now;

    const key = kind === 'key';
    const base = (key ? 1950 : 1550) * (1 + (Math.random() - 0.5) * 0.14);
    const ring = key ? 0.085 : 0.2;
    const level = key ? 0.035 : 0.065;

    PARTIALS.forEach(([ratio, amp, decay]) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, now);
      // a hair of pitch fall makes it feel "struck" instead of beeped
      osc.frequency.exponentialRampToValueAtTime(base * ratio * 0.992, now + ring);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(level * amp, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + ring * decay + 0.02);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + ring * decay + 0.05);
    });

    // contact transient
    const src = c.createBufferSource();
    src.buffer = noise;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = key ? 7200 : 5600;
    band.Q.value = 1.1;
    const ng = c.createGain();
    ng.gain.setValueAtTime(key ? 0.016 : 0.028, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + (key ? 0.012 : 0.02));
    src.connect(band);
    band.connect(ng);
    ng.connect(out);
    src.start(now);
    src.stop(now + 0.03);
  }

  window.NeveryonSound = { click: () => glass('click'), key: () => glass('key') };

  // Unlock audio on the very first touch/click (browser autoplay policy).
  const unlock = () => { try { init(); ctx.state === 'suspended' && ctx.resume().catch(() => {}); } catch (_) {} };
  ['pointerdown', 'keydown', 'touchstart'].forEach((t) =>
    document.addEventListener(t, unlock, { once: true, passive: true, capture: true }));

  // Glass "tink" ONLY when a button is pressed (buttons, links, role=button).
  // Taps on empty space, text, images or input fields stay silent.
  const PRESSABLE = 'button, a[href], [role="button"], input[type="button"], input[type="submit"], summary, .btn, .btn-join';
  const pressable = (target) => {
    const el = target && target.closest ? target.closest(PRESSABLE) : null;
    return el && !el.disabled && el.getAttribute('aria-disabled') !== 'true' ? el : null;
  };

  document.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !pressable(e.target)) return;
    try { glass('click'); } catch (_) {}
  }, { passive: true, capture: true });

  // Button activated with the keyboard (Enter/Space) has no pointerdown.
  document.addEventListener('click', (e) => {
    if (e.detail === 0 && pressable(e.target)) { try { glass('click'); } catch (_) {} }
  }, { passive: true, capture: true });

  // Typing: the `input` event also works on phone keyboards, where keydown is unreliable.
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName) && !t.isContentEditable) return;
    try { glass('key'); } catch (_) {}
  }, { passive: true, capture: true });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat) return;
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) { try { glass('key'); } catch (_) {} }
  }, { passive: true, capture: true });
})();
