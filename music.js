// Musique de course procédurale, style eurobeat (composition originale, générée en Web Audio).
// API : RaceMusic.start(ctx?), RaceMusic.stop(), RaceMusic.pause(bool), RaceMusic.playing
(function () {
  const BPM = 156, STEP = 60 / BPM / 4, LOOK = 0.18;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  // Accords (fondamentale MIDI, type) : m = mineur, M = majeur
  const CH = { Dm: [50, 'm'], Bb: [46, 'M'], C: [48, 'M'], A: [45, 'M'], Gm: [43, 'm'], F: [41, 'M'] };
  const tones = (c, oct) => { const [r, t] = CH[c], b = r + 12 * oct; return [b, b + (t === 'm' ? 3 : 4), b + 7, b + 12]; };
  // Riff des couplets : arpège en doubles croches sur les notes de l'accord
  const ARP = [0, 3, 2, 3, 1, 3, 2, 3, 0, 3, 2, 3, 1, 2, 3, 2];
  // Refrain : [pas, note, durée en pas]
  const HOOK = [
    [[0, 74, 2], [2, 74, 2], [4, 77, 2], [6, 74, 2], [8, 72, 3], [11, 70, 1], [12, 72, 4]],
    [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 76, 2], [8, 77, 4], [12, 76, 2], [14, 72, 2]],
    [[0, 74, 6], [6, 69, 2], [8, 74, 2], [10, 77, 2], [12, 81, 4]],
    [[0, 79, 2], [2, 77, 2], [4, 76, 2], [6, 77, 2], [8, 74, 8]],
    [[0, 70, 2], [2, 74, 2], [4, 79, 4], [8, 77, 2], [10, 74, 2], [12, 79, 4]],
    [[0, 76, 2], [2, 73, 2], [4, 76, 2], [6, 79, 2], [8, 81, 4], [12, 79, 2], [14, 76, 2]],
    [[0, 77, 4], [4, 76, 2], [6, 74, 2], [8, 73, 2], [10, 74, 6]],
    [[0, 69, 2], [2, 73, 2], [4, 76, 2], [6, 81, 2], [8, 79, 2], [10, 76, 2], [12, 73, 2], [14, 76, 2]]
  ];
  // Plan du morceau : [nom, accords (1 par mesure), pistes]
  const VERSE = ['Dm', 'Bb', 'C', 'A', 'Dm', 'Bb', 'C', 'A'], CHORUS = ['Bb', 'C', 'Dm', 'Dm', 'Gm', 'A', 'Dm', 'A'];
  const SONG = [
    { ch: ['Dm', 'Dm', 'Bb', 'A'], kick: 1, hat: 1, bass: 1, sweep: 1 },
    { ch: VERSE, kick: 1, hat: 1, clap: 1, bass: 1, arp: 1, stab: 1 },
    { ch: CHORUS, kick: 1, hat: 1, clap: 1, bass: 1, hook: 1, pad: 1, arp: 0.45 },
    { ch: ['Gm', 'Bb', 'C', 'A'], bass: 0.6, pad: 1, arp: 0.6 },
    { ch: VERSE, kick: 1, hat: 1, clap: 1, bass: 1, arp: 1, stab: 1, hook2: 1 },
    { ch: CHORUS, kick: 1, hat: 1, clap: 1, bass: 1, hook: 1, pad: 1, arp: 0.45, up: 2 }
  ];
  const LOOP_FROM = 1;

  let ctx = null, own = false, out = null, bus = null, dly = null, noise = null, timer = 0, next = 0, sec = 0, bar = 0, step = 0;
  const M = { playing: false };

  function setup(c) {
    if (ctx === c && out) return;
    ctx = c;
    out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
    bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(comp);
    // Écho au rythme (croche pointée) pour le lead
    dly = ctx.createDelay(1); dly.delayTime.value = STEP * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    const wet = ctx.createGain(); wet.gain.value = 0.35; dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(wet); wet.connect(comp);
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = nb;
  }
  function env(g, t, a, peak, dec, sus, end) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(peak * sus, t + a, dec); g.gain.setTargetAtTime(0.0001, end, 0.03);
  }
  function osc(type, f, t, end, dest, det) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; o.connect(dest); o.start(t); o.stop(end + 0.2); return o; }

  function kick(t) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(1.0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.3); }
  function nz(t, type, f, q, dur, vol) { const s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.8 + Math.random() * 0.4; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
  function bass(t, m, len) { const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(260, t + len * 0.9); f.connect(g); g.connect(bus);
    env(g, t, 0.004, 0.34, 0.05, 0.6, t + len * 0.85); osc('sawtooth', mtof(m), t, t + len, f); osc('square', mtof(m - 12), t, t + len, f, 4); }
  function saw(t, m, len, vol, cut, dest, voices) { const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 1.5; f.connect(g); g.connect(dest || bus);
    env(g, t, 0.006, vol, 0.08, 0.55, t + len); const dt = [-14, 14, 0]; for (let i = 0; i < (voices || 2); i++) osc('sawtooth', mtof(m), t, t + len, f, dt[i]); return g; }
  function lead(t, m, len, vol) { const g = saw(t, m, len, vol, 4200, bus, 3); g.connect(dly);
    const v = ctx.createGain(); v.gain.value = vol * 0.35; v.connect(bus); v.connect(dly); const o = osc('square', mtof(m + 12), t, t + len, v); env(v, t, 0.005, vol * 0.35, 0.1, 0.5, t + len); o.frequency.setValueAtTime(mtof(m + 12), t); }

  function playStep(t) {
    const S = SONG[sec], c = S.ch[bar % S.ch.length], up = S.up || 0, st = step;
    if (S.kick && st % 4 === 0) kick(t);
    if (S.hat && st % 4 === 2) nz(t, 'highpass', 7500, 0.7, 0.09, 0.22);
    if (S.hat && st % 2 === 1) nz(t, 'highpass', 9500, 0.7, 0.03, 0.07);
    if (S.clap && (st === 4 || st === 12)) { nz(t, 'bandpass', 1500, 1.2, 0.16, 0.5); nz(t + 0.012, 'bandpass', 1900, 1.4, 0.1, 0.3); }
    if (S.sweep && bar === S.ch.length - 1 && st >= 8) nz(t, 'bandpass', 800 + (st - 8) * 700, 3, 0.1, 0.1 + (st - 8) * 0.03);
    const tn = tones(c, 0);
    // Basse eurobeat : croches en octaves alternées
    if (S.bass && st % 2 === 0) bass(t, tn[0] + up - 12 + (st % 4 === 2 ? 12 : 0), STEP * 1.8 * S.bass + STEP * (1 - S.bass) * 3);
    if (S.arp) { const a = tones(c, 2); saw(t, a[ARP[st]] + up, STEP * 0.8, 0.07 * S.arp, 3000, bus, 1).connect(dly); }
    if (S.stab && (st % 4 === 2)) for (const n of tones(c, 1).slice(0, 3)) saw(t, n + up, STEP * 1.3, 0.05, 2400);
    if (S.pad && st === 0) for (const n of tones(c, 1).slice(0, 3)) saw(t, n + up, STEP * 15.5, 0.035, 1800, bus, 2);
    const hk = S.hook ? HOOK[bar % 8] : S.hook2 && bar >= 4 ? HOOK[bar % 4 + 4] : null;
    if (hk) for (const [s, m, l] of hk) if (s === st) lead(t, m + up, STEP * l * 0.92, S.hook ? 0.1 : 0.07);
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    while (next < ctx.currentTime + LOOK) {
      if (next < ctx.currentTime - 0.05) next = ctx.currentTime + 0.02; // rattrapage après une pause
      try { playStep(next); } catch (e) {}
      next += STEP;
      if (++step === 16) { step = 0; if (++bar === SONG[sec].ch.length) { bar = 0; if (++sec === SONG.length) sec = LOOP_FROM; } }
    }
  }

  M.start = function (c) {
    try {
      if (!c) { c = ctx && own ? ctx : new (window.AudioContext || window.webkitAudioContext)(); own = true; } else own = false;
      if (c.state === 'suspended') c.resume();
      M.stop(true); setup(c);
      sec = 0; bar = 0; step = 0; next = ctx.currentTime + 0.08;
      out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setValueAtTime(0, ctx.currentTime); out.gain.linearRampToValueAtTime(M.volume, ctx.currentTime + 0.4);
      clearInterval(timer); timer = setInterval(tick, 25); M.playing = true; tick();
    } catch (e) { M.playing = false; }
  };
  M.stop = function (now) {
    clearInterval(timer); timer = 0; M.playing = false;
    if (out && ctx) { const t = ctx.currentTime, o = out; o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + (now ? 0.05 : 0.6)); setTimeout(() => { try { o.disconnect(); } catch (e) {} }, now ? 120 : 800); out = null; }
  };
  M.pause = function (p) { if (own && ctx) p ? ctx.suspend() : ctx.resume(); };
  M.volume = 0.42;
  window.RaceMusic = M;
})();
