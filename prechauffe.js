// Asphalte & Poussière : préchauffage de la carte graphique avant le départ (anti-freezes).
// Sans ça, Three.js compile un shader et envoie géométries/textures au GPU la PREMIÈRE fois qu'un objet apparaît à l'écran :
// végétation plus loin sur la piste, flammes d'échappement, fumée, pluie, ombres… Sur un PC Windows (ANGLE/Direct3D),
// chaque compilation peut bloquer le jeu plusieurs centaines de ms, d'où des freezes de 1 à 3 s en pleine course.
// Ici, juste après la création de la course (pendant le compte à rebours, écran « Préparation »), on :
//   1. attend que les modèles 3D (voitures, végétation, barrières) soient arrivés ;
//   2. dessine UNE image où tout est visible et rien n'est coupé, mais avec 1 triangle / 1 instance par objet
//      (le GPU ne travaille presque pas) : tous les shaders (y compris ceux des ombres) sont compilés,
//      toutes les géométries et textures sont envoyées ;
//   3. restaure l'état de chaque objet.
// Il ne touche pas à game.js : il suit window.__game (raceId / state) dans sa propre boucle.
(function () {
  'use strict';
  const W = window.Prechauffe = { on: true, last: null, maxWait: 10 };
  let lastRace = -1, job = null;

  function assets() { // promesses des décors communs (résolues même en cas d'échec de chargement)
    const ps = [];
    try { if (window.Decor && Decor.load) ps.push(Decor.load()); } catch (e) {}
    try { if (window.Veg && Veg.CREDITS && Veg.load) for (const k in Veg.CREDITS) if (k !== 'sol') ps.push(Veg.load(k)); } catch (e) {}
    return Promise.all(ps.map(p => Promise.resolve(p).catch(() => null)));
  }
  function carsReady(G) { for (const c of G.cars || []) { const ud = c && c.mesh && c.mesh.userData; if (ud && ud.glbWait) return false; } return true; }

  function warm(G) {
    const r = G.renderer, sc = G.scene(), cam = G.camera; if (!r || !sc || !cam) return null;
    const t0 = performance.now(), p0 = r.info.programs.length, tx0 = r.info.memory.textures, g0 = r.info.memory.geometries;
    const vis = [], cul = [], cnt = [], rng = [], seen = new Set();
    try {
      sc.traverse(o => {
        if (!o.visible) { vis.push(o); o.visible = true; }
        if (o.frustumCulled) { cul.push(o); o.frustumCulled = false; }
        if (o.isInstancedMesh && o.count > 1) { cnt.push([o, o.count]); o.count = 1; }
        const g = o.geometry;
        if (g && g.isBufferGeometry && !seen.has(g) && (o.isMesh || o.isPoints || o.isLine)) { seen.add(g); const d = g.drawRange; rng.push([g, d.start, d.count]); g.setDrawRange(0, o.isMesh ? 3 : o.isLine ? 2 : 1); }
      });
      try { r.compile(sc, cam); } catch (e) { console.warn('préchauffage (compile)', e); }
      const sm = r.shadowMap, au = sm.autoUpdate; sm.needsUpdate = true;
      r.render(sc, cam); // une image « fantôme » sous l'écran de chargement : shaders couleur + ombres, buffers, textures
      sm.autoUpdate = au;
    } catch (e) { console.warn('préchauffage', e); }
    finally {
      for (const o of vis) o.visible = false;
      for (const o of cul) o.frustumCulled = true;
      for (const [o, n] of cnt) o.count = n;
      for (const [g, s, c] of rng) g.setDrawRange(s, c);
    }
    try { r.getContext().finish(); } catch (e) {} // la compilation est finie avant de lâcher le départ
    return { ms: Math.round(performance.now() - t0), programmes: r.info.programs.length - p0, textures: r.info.memory.textures - tx0, geometries: r.info.memory.geometries - g0, objets: seen.size };
  }

  function start(G) {
    const id = G.raceId, online = !!(G.net && G.net.active), t0 = performance.now();
    let assetsOk = false; assets().then(() => { assetsOk = true; });
    let frames = 0, shown = false;
    job = { id };
    (function tick() {
      if (!job || job.id !== id) return;
      if (G.raceId !== id || !(G.state === 'race' || G.state === 'done')) { job = null; if (shown && window.CarLoad) CarLoad.hide(); return; }
      const waited = (performance.now() - t0) / 1000, ready = assetsOk && carsReady(G);
      if (ready) frames++; // 2 images de plus : les flammes et pièces custo s'accrochent une fois le modèle arrivé
      if ((ready && frames > 2) || waited > W.maxWait) {
        W.last = warm(G); if (W.last) W.last.attente = +waited.toFixed(2);
        job = null; if (shown && window.CarLoad) CarLoad.hide();
        return;
      }
      if (!online) G.cdT = Math.max(G.cdT, 3.5); // on retient le départ (hors ligne seulement)
      const box = document.getElementById('carLoad'); if (waited > 0.25 && window.CarLoad && CarLoad.show && !(box && box.classList.contains('on'))) { shown = true; try { CarLoad.show('Préparation des graphismes…', true); const sub = document.getElementById('clSub'), bar = document.getElementById('clBar'); if (sub) sub.textContent = 'Compilation des shaders avant le départ'; if (bar) bar.style.width = '100%'; } catch (e) {} }
      requestAnimationFrame(tick);
    })();
  }

  (function loop() {
    requestAnimationFrame(loop);
    const G = window.__game; if (!G || !W.on) return;
    if (G.raceId !== lastRace && (G.state === 'race' || G.state === 'done')) { lastRace = G.raceId; start(G); }
  })();
})();
