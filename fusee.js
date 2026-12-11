// Asphalte & Poussière : voiture-fusée (catégorie « Fusée », spec.rocket).
// Boost illimité (Maj ou B), saut et double saut (Espace), contrôle en l'air (flèches/ZQSD = tangage/lacet, A/E = tonneau).
// Volontairement surpuissante. Exclue du classement mondial (voir leaderboard.js).
// Chargé après physics.js : enveloppe Car.prototype.step, n'ajoute rien aux autres voitures.
(function () {
  const PH = window.CarPhysics; if (!PH) return;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function qrot(q, x, y, z) { // rotation d'un vecteur par un quaternion
    const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
    return { x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x };
  }
  const BOOST_A = 32, BOOST_VMAX = 125, JUMP_V = 6.4, JUMP2_V = 5.6, DODGE_V = 9, AIR_RATE = 5.5;
  const K = {}; let jumpQ = 0, padJump = false;
  addEventListener('keydown', e => { K[e.code] = true; if (e.code === 'Space' && !e.repeat) jumpQ = 1; }, true);
  addEventListener('keyup', e => { K[e.code] = false; }, true);
  addEventListener('blur', () => { for (const k in K) K[k] = false; });

  function readRocket() {
    const r = { boost: (K.ShiftLeft || K.ShiftRight || K.KeyB) ? 1 : 0, jump: jumpQ, roll: (K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0),
      pitch: ((K.ArrowUp || K.KeyW) ? 1 : 0) - ((K.ArrowDown || K.KeyS) ? 1 : 0), yaw: ((K.ArrowLeft || K.KeyA) ? 1 : 0) - ((K.ArrowRight || K.KeyD) ? 1 : 0) };
    jumpQ = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) { if (!p) continue;
      const bt = i => p.buttons[i] ? (p.buttons[i].pressed || p.buttons[i].value > 0.5) : false;
      const a = bt(0); if (a && !padJump) r.jump = 1; padJump = a;
      if (bt(1) || bt(2)) r.boost = 1; // B ou X = boost
      r.roll = (bt(5) ? 1 : 0) - (bt(4) ? 1 : 0); // LB / RB = vrille
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (Math.abs(ax) > 0.15) r.yaw = -ax; if (Math.abs(ay) > 0.15) r.pitch = -ay;
      break; }
    return r;
  }

  const step0 = PH.Car.prototype.step;
  PH.Car.prototype.step = function (dt, env, opt) {
    if (!this.spec.rocket) return step0.call(this, dt, env, opt);
    const R = this.rk || (this.rk = { jumps: 0, jt: 9, on: 0, air: 0 });
    let c = { boost: 0, jump: 0, roll: 0, pitch: 0, yaw: 0 };
    const G = window.__game, going = !G || G.cdT <= 0;
    if (this.isPlayer && !this.remote && !window.__aiPlayer) {
      c = readRocket(); this.auto = true; this.inp.hb = 0; // Espace = saut, boîte auto (Maj = boost)
      if (!going) { c.boost = 0; c.jump = 0; }
    }
    const q = this.q, v = this.v;
    // ---- saut / double saut / esquive / remise sur les roues ----
    if (c.jump) {
      const ey = qrot(q, 0, 1, 0), ez = qrot(q, 0, 0, 1);
      if (!this.air && ey.y > 0.3) { v.x += ey.x * JUMP_V; v.y += ey.y * JUMP_V; v.z += ey.z * JUMP_V; R.jumps = 1; R.jt = 0; }
      else if (!this.air || (this.air && ey.y < -0.2 && this.speed < 6)) { v.y += 5; const w = qrot(q, 0, 0, 7); this.w.x += w.x; this.w.y += w.y; this.w.z += w.z; R.jumps = 1; R.jt = 0; } // sur le toit : on se retourne
      else if (R.jumps < 2 && R.jt < 1.8) {
        if (Math.abs(c.pitch) + Math.abs(c.yaw) > 0.3) { // esquive : bond dans la direction + salto
          const ex = qrot(q, 1, 0, 0), hx = ez.x * c.pitch + ex.x * c.yaw, hz = ez.z * c.pitch + ex.z * c.yaw, hl = Math.hypot(hx, hz) || 1;
          v.x += hx / hl * DODGE_V; v.z += hz / hl * DODGE_V; v.y = Math.max(v.y, 2);
          const w = qrot(q, c.pitch * 9, 0, -c.yaw * 9); this.w.x += w.x; this.w.y += w.y; this.w.z += w.z;
        } else { v.x += ey.x * JUMP2_V; v.y += ey.y * JUMP2_V; v.z += ey.z * JUMP2_V; }
        R.jumps = 2;
      }
    }
    step0.call(this, dt, env, opt);
    R.jt += dt; if (!this.air && R.jt > 0.3) R.jumps = 0;
    R.air = this.air ? R.air + dt : 0;
    // ---- boost (illimité) ----
    R.on = c.boost ? 1 : 0;
    if (c.boost) { const ez = qrot(q, 0, 0, 1), sp = v.x * ez.x + v.y * ez.y + v.z * ez.z, k = clamp((BOOST_VMAX - sp) / 25, 0, 1) * BOOST_A * dt;
      v.x += ez.x * k; v.y += ez.y * k; v.z += ez.z * k; }
    // ---- contrôle en l'air : on vise une vitesse de rotation (repère de la caisse) ----
    if (this.air && R.air > 0.06) {
      const qi = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, wb = qrot(qi, this.w.x, this.w.y, this.w.z), a = Math.min(1, dt * 9), d = 1 - Math.min(1, dt * 1.6);
      wb.x = c.pitch ? wb.x + (c.pitch * AIR_RATE - wb.x) * a : wb.x * d;
      wb.y = c.yaw ? wb.y + (c.yaw * AIR_RATE - wb.y) * a : wb.y * d;
      wb.z = c.roll ? wb.z + (c.roll * AIR_RATE - wb.z) * a : wb.z * d;
      const w = qrot(q, wb.x, wb.y, wb.z); this.w.x = w.x; this.w.y = w.y; this.w.z = w.z;
    }
    this.updateAliases();
  };

  // ---------------- effets : flammes, son, jauge ----------------
  let flameGeo = null, flameMat = null, flameMat2 = null, snd = null, hud = null, lastRace = -1, hintT = 0;
  function flames(c) {
    const m = c.mesh; if (!m || !window.THREE) return null;
    if (m.userData.rkFl) return m.userData.rkFl;
    const T = THREE;
    if (!flameGeo) { flameGeo = new T.ConeGeometry(0.17, 1, 14, 1, true); flameGeo.translate(0, -0.5, 0); flameGeo.rotateX(-Math.PI / 2); // pointe vers l'arrière (-Z)
      flameMat = new T.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, fog: false });
      flameMat2 = new T.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, fog: false }); }
    const g = new T.Group(), zr = -(c.b + Math.max(0.75, (c.P.L - c.P.wb) / 2) - 0.05), y = Math.max(0.42, c.P.R + 0.12);
    for (const sx of [-1, 1]) { const o = new T.Mesh(flameGeo, flameMat), i = new T.Mesh(flameGeo, flameMat2); i.scale.set(0.55, 0.55, 0.6); o.add(i); o.position.set(sx * 0.36, y, zr); o.renderOrder = 3; g.add(o); }
    g.visible = false; m.add(g); m.userData.rkFl = g; return g;
  }
  function sound(on, sp) {
    const G = window.__game, AU = G && G.au; if (!AU || !AU.ctx || !AU.noise || !AU.master) return;
    if (!snd) { const ctx = AU.ctx, s = ctx.createBufferSource(); s.buffer = AU.noise; s.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const gn = ctx.createGain(); gn.gain.value = 0;
      s.connect(lp); lp.connect(gn); gn.connect(AU.master); s.start(); snd = { gn, lp }; }
    const t = AU.ctx.currentTime; snd.gn.gain.setTargetAtTime(on ? 0.55 : 0, t, on ? 0.04 : 0.12); snd.lp.frequency.setTargetAtTime(700 + Math.min(1, sp / 80) * 1600, t, 0.1);
  }
  function hudEl() {
    if (hud) return hud;
    hud = document.createElement('div'); hud.id = 'rkHud';
    hud.innerHTML = '<b>BOOST</b><i><u></u></i><span>∞</span>';
    const st = document.createElement('style');
    st.textContent = '#rkHud{position:fixed;left:18px;bottom:120px;z-index:6;display:none;align-items:center;gap:8px;font:800 italic 15px "Barlow Condensed",sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none}' +
      '#rkHud i{display:block;width:140px;height:12px;border-radius:6px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.35);overflow:hidden}' +
      '#rkHud u{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff7a1a,#ffd23a);opacity:.55;transition:opacity .1s}#rkHud.on u{opacity:1;box-shadow:0 0 12px #ffb03a}#rkHud.on b{color:#ffd23a}#rkHud span{font-size:20px}';
    document.head.appendChild(st); document.body.appendChild(hud); return hud;
  }
  function loop() {
    requestAnimationFrame(loop);
    const G = window.__game; if (!G) return;
    const st = G.state, list = G.cars, pl = G.player;
    const racing = st === 'race' || st === 'done';
    const h = hudEl(), mine = racing && pl && pl.spec.rocket;
    h.style.display = mine ? 'flex' : 'none';
    if (mine) h.classList.toggle('on', !!(pl.rk && pl.rk.on));
    if (racing && list) for (const c of list) { if (!c.spec.rocket) continue; const g = flames(c); if (!g) continue;
      const on = c.rk && c.rk.on; g.visible = !!on;
      if (on) { const f = 0.85 + Math.random() * 0.35; for (const o of g.children) o.scale.set(1, 1, f * (1.1 + Math.min(1, c.speed / 60) * 0.9)); } }
    sound(mine && pl.rk && pl.rk.on && !G.paused, mine ? pl.speed : 0);
    const rid = G.raceId;
    if (mine && rid !== lastRace) { lastRace = rid; clearTimeout(hintT);
      hintT = setTimeout(() => { try { G.flash('Maj : boost · Espace : saut (×2) · en l\'air : flèches + A/E', 6000); } catch (e) {} }, 4700); }
    if (!racing && snd) sound(false, 0);
  }
  requestAnimationFrame(loop);
})();
