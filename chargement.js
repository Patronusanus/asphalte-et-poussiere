// Asphalte & Poussière : écran de chargement des modèles 3D.
// Les anciennes carrosseries procédurales ne doivent jamais apparaître : tant que le vrai modèle (.glb) n'est pas arrivé,
// la voiture est cachée (garage, décor, course) ; au lancement du jeu et au départ d'une course, un écran de chargement attend les modèles.
// Si un modèle ne peut pas se charger (réseau), on retombe sur la carrosserie procédurale pour ne pas bloquer le jeu.
(function () {
  const CM = window.CarModels; if (!CM || !CM.loadGLB || !CM.GLB) return;
  const has = id => !!CM.GLB[id] && !!(window.THREE && THREE.GLTFLoader);
  const done = {}; // clé id(_lo) → true (chargé) / false (échec)
  function load(id, lo) { const k = id + (lo ? '_lo' : ''); return CM.loadGLB(id, lo).then(d => { done[k] = !!d; return d; }); }

  // ---- 1. carrosserie cachée tant que le modèle n'est pas là ----
  const build0 = CM.build;
  function setProc(root, on) { const ud = root.userData; if (!ud) return; if (ud.body) ud.body.visible = on;
    for (const w of ud.wheels || []) w.piv.traverse(o => { if (o.isMesh && !(w.glbWheel && isIn(o, w.glbWheel))) o.visible = on; }); }
  function isIn(o, g) { for (let p = o; p; p = p.parent) if (p === g) return true; return false; }
  CM.build = function (spec, color, P) {
    const root = build0.apply(this, arguments);
    try { P = P || {};
      if (spec && has(spec.id) && !P.noGlb && root.userData && !root.userData.glb) {
        setProc(root, false); root.userData.glbWait = true;
        load(spec.id, !!P.lo).then(d => { root.userData.glbWait = false; if (!d || !root.userData.glb) setProc(root, true); });
      }
    } catch (e) { console.warn(e); }
    return root;
  };

  // ---- 2. écran de chargement ----
  let box = null;
  function screen() {
    if (box) return box;
    const st = document.createElement('style');
    st.textContent = '#carLoad{position:fixed;inset:0;z-index:60;display:none;place-items:center;background:radial-gradient(ellipse at 50% 40%,#1d2430,#07090d 70%);color:#fff;font-family:"Barlow Condensed",sans-serif}' +
      '#carLoad.on{display:grid}#carLoad.soft{background:rgba(5,7,10,.72)}#carLoad .w{width:min(420px,80vw);text-align:center}#carLoad h2{margin:0 0 4px;font:800 italic 34px "Barlow Condensed",sans-serif;letter-spacing:.02em}' +
      '#carLoad p{margin:0 0 16px;opacity:.75;font-size:16px}#carLoad .bar{height:10px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden}' +
      '#carLoad .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--acc,#e8322b),#ffcc33);transition:width .25s}' +
      '#carLoad .wheel{width:54px;height:54px;margin:0 auto 18px;border-radius:50%;border:6px solid #2a2f38;border-top-color:var(--acc,#e8322b);animation:clSpin .8s linear infinite}' +
      '@keyframes clSpin{to{transform:rotate(360deg)}}#carLoad small{display:block;margin-top:10px;opacity:.55;font-size:13px}';
    document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'carLoad';
    box.innerHTML = '<div class="w"><div class="wheel"></div><h2>CHARGEMENT</h2><p id="clTxt">Préparation des voitures…</p><div class="bar"><i id="clBar"></i></div><small id="clSub"></small></div>';
    document.body.appendChild(box); return box;
  }
  function show(txt, soft) { const b = screen(); b.classList.add('on'); b.classList.toggle('soft', !!soft); document.getElementById('clTxt').textContent = txt; }
  function prog(n, tot) { const b = document.getElementById('clBar'); if (b) b.style.width = Math.round(100 * n / Math.max(1, tot)) + '%'; const s = document.getElementById('clSub'); if (s) s.textContent = n + ' / ' + tot + ' modèles 3D'; }
  function hide() { if (box) box.classList.remove('on'); }
  // attend une liste de [id, lo] ; résout quand tout est chargé (ou en échec), ou au bout de maxS secondes
  function wait(list, maxS) {
    const L = list.filter(([id]) => has(id)); let n = 0; prog(0, L.length);
    return new Promise(res => { if (!L.length) return res();
      const to = setTimeout(res, maxS * 1000);
      for (const [id, lo] of L) load(id, lo).then(() => { n++; prog(n, L.length); if (n >= L.length) { clearTimeout(to); res(); } }); });
  }
  // préchargement discret du reste, une voiture après l'autre
  function background() {
    const G = window.__game, lo = !!(G && G.GX && G.GX.preset <= 1);
    const ids = (window.GAME_DATA ? GAME_DATA.CARS : []).map(c => c.id).filter(has);
    const q = []; for (const id of ids) { q.push([id, false]); if (lo) q.push([id, true]); }
    (function next() { /*PRECHARGE-PAUSE*/ const g = window.__game; // en course : on ne charge rien en fond (décodage + GC = saccades), on reprend au menu
      if (g && (g.state === 'race' || g.state === 'done')) return setTimeout(next, 1500);
      const it = q.shift(); if (!it) return; load(it[0], it[1]).then(() => setTimeout(next, 150)); })();
  }

  // appelé à la fin de game.js à la place de $('boot').remove()
  function boot() {
    const b = document.getElementById('boot'); if (b) b.remove();
    show('Chargement des voitures…');
    setTimeout(() => { // window.__game est créé juste après l'appel
      const G = window.__game; let ids = [];
      try { ids = [G.sel().car.id].concat(G.lobby && G.lobby.decorIds ? G.lobby.decorIds : []); } catch (e) {}
      wait(ids.map(id => [id, false]), 30).then(() => { hide(); background(); });
    }, 0);
  }
  // appelé par startRace après la création des voitures : on retient le départ tant que les modèles manquent (pas en ligne)
  let hold = false;
  function race(list) {
    const need = (list || []).filter(c => c.mesh && c.mesh.userData && c.mesh.userData.glbWait);
    if (!need.length) return;
    const G = window.__game; if (!G) return;
    const online = !!(G.net && G.net.active);
    show('Chargement des voitures…', true); hold = !online; const rid = G.raceId;
    const t0 = performance.now(); prog(0, need.length);
    (function tick() {
      const st = G.state, cur = G.raceId;
      const left = need.filter(c => c.mesh.userData.glbWait).length; prog(need.length - left, need.length);
      if (cur !== rid || st !== 'race' || left === 0 || performance.now() - t0 > 30000) { hold = false; hide(); return; }
      if (hold) G.cdT = Math.max(G.cdT, 3.5);
      requestAnimationFrame(tick);
    })();
  }
  window.CarLoad = { boot, race, wait, show, hide };
})();
