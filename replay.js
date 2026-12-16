// Asphalte & Poussière — replay de course (solo et multi), export vidéo, intros de départ propres à chaque mode.
// Branché sur game.js par quelques points d'accroche /*REPLAY*/ (patches/replay-intro.py) :
//   RPH.reset()  début de startRace / quitToMenu      RPH.raceStart()  fin de startRace (lance l'intro)
//   RPH.hold(dt) gèle le compte à rebours pendant l'intro      RPH.count(cur) remplace les chiffres du départ
//   RPH.after(dt) après updateVisuals : enregistre la course + caméra de l'intro
//   RPH.frame(dt) au début de la boucle : prend la main pendant le replay (renvoie true)
(function () {
'use strict';
const RPH = window.RPH = {};
const G = () => window.__game;
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, easeO = t => 1 - Math.pow(1 - t, 3);
const ACC = { course: '#ff3b30', drift: '#c24dff', touge: '#ff8a1a', rallye: '#ffc21a', chrono: '#1ec8ff' };
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const fmt = t => { if (t == null || !isFinite(t)) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3).replace('.', ','); };
const fmtS = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t - m * 60); return m + ':' + (s < 10 ? '0' : '') + s; };
const V = () => new THREE.Vector3();
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

// ---------------------------------------------------------------- styles et éléments
const css = document.createElement('style');
css.textContent = `
body.rp-on #hud,body.rp-on #touch,body.intro-on #hud,body.intro-on #touch{display:none!important}
#rpUI{position:fixed;inset:0;z-index:16;pointer-events:none;display:none;font-family:Barlow,sans-serif;color:#fff}
body.rp-on #rpUI{display:block}
#rpUI .tag{position:absolute;left:22px;top:18px;font:800 italic 30px "Barlow Condensed",sans-serif;letter-spacing:.06em;text-shadow:0 2px 10px #000;display:flex;align-items:center;gap:10px}
#rpUI .tag i{width:14px;height:14px;border-radius:50%;background:#ff3b30;box-shadow:0 0 12px #ff3b30;animation:rpBlink 1s steps(2) infinite}
#rpUI .who{position:absolute;right:22px;top:18px;text-align:right;text-shadow:0 2px 10px #000}
#rpUI .who b{display:block;font:800 italic 28px "Barlow Condensed",sans-serif}#rpUI .who span{font:600 16px Barlow;opacity:.85}
#rpUI .bar{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);width:min(980px,calc(100% - 24px));background:rgba(12,13,16,.82);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:10px 14px;pointer-events:auto;backdrop-filter:blur(6px)}
#rpUI .tl{display:flex;align-items:center;gap:10px}#rpUI .tl b{font:600 15px Barlow;min-width:92px;text-align:center;font-variant-numeric:tabular-nums}
#rpUI input[type=range]{flex:1;accent-color:var(--rpa,#ff3b30);height:24px}
#rpUI .btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}
#rpUI .btns button{min-height:38px;padding:4px 11px;font-size:15px}#rpUI .btns button.on{background:var(--rpa,#ff3b30);border-color:var(--rpa,#ff3b30)}
#rpUI .btns .sp{flex:1}#rpUI .btns .grp{display:flex;gap:3px;align-items:center}#rpUI .btns label{font:600 13px Barlow;opacity:.7;margin-right:2px}
#rpUI .marks{position:relative;height:4px;margin:0 102px}#rpUI .marks i{position:absolute;top:0;height:4px;background:var(--rpa,#ff3b30);opacity:.55;border-radius:2px}
#rpUI .hint{font:500 12px Barlow;opacity:.55;margin-top:4px}
#rpUI.hide .bar,#rpUI.hide .who{display:none}
#rpExp{position:fixed;inset:0;z-index:30;display:none;place-items:center;background:rgba(10,10,12,.6)}#rpExp.on{display:grid}
#rpExp .box{background:#17181c;border:1px solid #333;border-radius:12px;padding:20px 24px;width:min(460px,94vw);font-family:Barlow;color:#eee}
#rpExp h3{font:800 italic 30px "Barlow Condensed";margin:0 0 10px}#rpExp p{margin:6px 0;font-size:15px;line-height:1.35}#rpExp .row{margin-top:12px}
#rpExp .seg{display:flex;gap:4px;flex-wrap:wrap}#rpExp .seg button{min-height:36px;padding:4px 12px}#rpExp .seg button.on{background:var(--rpa,#ff3b30);border-color:var(--rpa,#ff3b30)}
#rpRec{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:31;display:none;background:rgba(12,13,16,.85);border:1px solid #444;border-radius:10px;padding:8px 14px;font:600 15px Barlow;color:#fff;align-items:center;gap:12px}
#rpRec.on{display:flex}#rpRec i{width:12px;height:12px;border-radius:50%;background:#ff3b30;animation:rpBlink 1s steps(2) infinite}#rpRec button{min-height:32px;padding:2px 10px;font-size:14px}
#rpRec .pb{width:160px;height:6px;background:#333;border-radius:3px;overflow:hidden}#rpRec .pb div{height:100%;background:#ff3b30;width:0}
@keyframes rpBlink{50%{opacity:.25}}
/* ---- intros ---- */
#intro{position:fixed;inset:0;z-index:15;pointer-events:none;display:none;color:#fff;font-family:Barlow,sans-serif;overflow:hidden;--a:#ff3b30}
#intro.on{display:block}
#intro .lb{position:absolute;left:0;right:0;height:11vh;background:#000;transition:transform .55s cubic-bezier(.2,.8,.2,1)}
#intro .lb.t{top:0;transform:translateY(-100%)}#intro .lb.b{bottom:0;transform:translateY(100%)}
#intro.bars .lb{transform:none}
#intro .skip{position:absolute;right:18px;bottom:calc(11vh + 10px);font:600 13px Barlow;opacity:.7;pointer-events:auto;cursor:pointer;text-shadow:0 1px 4px #000}
#intro .skip u{cursor:pointer}
#intro .el{position:absolute;opacity:0;transition:opacity .45s,transform .6s cubic-bezier(.2,.8,.2,1)}
#intro .el.in{opacity:1;transform:none!important}
#intro .cond{font:800 italic 1em "Barlow Condensed",sans-serif}
#intro .chip{display:inline-block;border:1px solid rgba(255,255,255,.35);border-radius:4px;padding:2px 8px;margin:6px 6px 0 0;font:600 14px Barlow;background:rgba(0,0,0,.35)}
/* course : habillage télé */
#intro .lt{left:4vw;bottom:calc(11vh + 4vh);transform:translateX(-40px);display:flex;align-items:stretch;box-shadow:0 8px 30px rgba(0,0,0,.5)}
#intro .lt .k{background:var(--a);padding:10px 16px;font:800 italic 22px "Barlow Condensed";display:grid;place-items:center;letter-spacing:.05em}
#intro .lt .v{background:rgba(10,10,14,.9);padding:8px 18px}#intro .lt .v b{display:block;font:800 italic 38px/1 "Barlow Condensed"}
#intro .grid{right:4vw;top:calc(11vh + 3vh);transform:translateX(40px);background:rgba(10,10,14,.88);border-left:4px solid var(--a);padding:8px 0;min-width:270px}
#intro .grid h4{margin:0 14px 6px;font:800 italic 20px "Barlow Condensed";letter-spacing:.08em;color:var(--a)}
#intro .grid div{display:flex;gap:10px;padding:3px 14px;font:600 15px Barlow;opacity:0;transform:translateX(20px);transition:.35s}
#intro .grid div.in{opacity:1;transform:none}#intro .grid div em{font:800 italic 17px "Barlow Condensed";color:var(--a);width:28px}#intro .grid div.me{background:rgba(255,255,255,.1)}
/* touge : face à face */
#intro .vs{left:0;right:0;top:34%;height:30%;transform:none}
#intro .vs .l,#intro .vs .r{position:absolute;top:0;bottom:0;width:58%;display:flex;flex-direction:column;justify-content:center;transition:transform .6s cubic-bezier(.2,.8,.2,1)}
#intro .vs .l{left:0;background:linear-gradient(90deg,rgba(0,0,0,.85),rgba(0,0,0,.6));clip-path:polygon(0 0,100% 0,86% 100%,0 100%);padding-left:5vw;padding-right:14%;transform:translateX(-105%)}
#intro .vs .r{right:0;background:linear-gradient(270deg,var(--a),rgba(255,138,26,.55));clip-path:polygon(14% 0,100% 0,100% 100%,0 100%);text-align:right;padding-right:5vw;padding-left:14%;align-items:flex-end;transform:translateX(105%)}
#intro .vs.in .l,#intro .vs.in .r{transform:none}
#intro .vs small{font:700 15px Barlow;letter-spacing:.3em;opacity:.85}#intro .vs b{font:800 italic clamp(26px,3.4vw,46px)/1.05 "Barlow Condensed";max-width:34vw}#intro .vs span{font:600 17px Barlow;opacity:.9}
#intro .vs .x{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(2.4);font:900 italic clamp(60px,9vw,120px) "Barlow Condensed";color:#fff;text-shadow:0 0 30px var(--a),0 6px 0 #000;opacity:0;transition:.4s .35s}
#intro .vs.in .x{opacity:1;transform:translate(-50%,-50%) scale(1)}
#intro .tg{left:5vw;top:calc(11vh + 3vh);transform:translateY(-20px)}#intro .tg b{font:900 italic clamp(40px,6vw,78px)/1 "Barlow Condensed";letter-spacing:.12em;color:var(--a);text-shadow:0 0 24px rgba(255,138,26,.6)}#intro .tg span{display:block;font:600 16px Barlow;letter-spacing:.25em;opacity:.85}
/* rallye : carte de spéciale */
#intro .stage{left:5vw;top:50%;transform:translate(-30px,-50%) rotate(-2deg);background:#f4efe2;color:#1b1b1b;width:min(380px,80vw);border-radius:4px;box-shadow:0 14px 40px rgba(0,0,0,.6);overflow:hidden}
#intro .stage.in{transform:translate(0,-50%) rotate(-2deg)!important}
#intro .stage .hd{background:#1b1b1b;color:var(--a);padding:8px 16px;font:800 italic 20px "Barlow Condensed";letter-spacing:.12em;display:flex;justify-content:space-between}
#intro .stage .es{font:900 italic 76px/0.95 "Barlow Condensed";padding:10px 16px 0}#intro .stage .nm{font:800 italic 28px "Barlow Condensed";padding:0 16px}
#intro .stage canvas{display:block;margin:6px 16px;width:calc(100% - 32px);height:120px}
#intro .stage .ft{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;padding:6px 16px 14px;font:600 14px Barlow}#intro .stage .ft em{font-style:normal;opacity:.55;display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase}
/* contre-la-montre */
#intro .scan{left:0;right:0;top:0;height:2px;background:var(--a);box-shadow:0 0 18px 4px var(--a);opacity:0}
#intro.on .scan.in{animation:rpScan 2.2s linear infinite;opacity:.8}
@keyframes rpScan{from{top:11vh}to{top:89vh}}
#intro .cl{right:5vw;top:50%;transform:translate(30px,-50%);text-align:right;border-right:3px solid var(--a);padding-right:18px}
#intro .cl small{font:700 14px Barlow;letter-spacing:.35em;color:var(--a)}#intro .cl b{display:block;font:800 italic clamp(38px,5.5vw,72px)/1 "Barlow Condensed";letter-spacing:.06em}
#intro .cl .t{font:700 clamp(30px,4vw,52px) ui-monospace,Consolas,monospace;color:var(--a);text-shadow:0 0 18px var(--a)}#intro .cl span{display:block;font:600 15px Barlow;opacity:.85}
#intro .map{left:5vw;top:50%;transform:translate(-30px,-50%);width:min(300px,40vw);height:min(300px,40vw)}
#intro .map canvas{width:100%;height:100%}
/* drift */
#intro .dr{left:0;right:0;top:30%;text-align:center;transform:scale(1.25)}
#intro .dr b{display:block;font:900 italic clamp(90px,17vw,230px)/0.9 "Barlow Condensed";letter-spacing:.06em;color:transparent;-webkit-text-stroke:3px var(--a);text-shadow:0 0 40px rgba(194,77,255,.65);animation:rpGl 2.4s infinite}
#intro .dr span{font:700 18px Barlow;letter-spacing:.4em;text-shadow:0 2px 8px #000}
@keyframes rpGl{0%,92%,100%{transform:none;opacity:1}93%{transform:translateX(-6px) skewX(-8deg);opacity:.7}95%{transform:translateX(5px);opacity:1}97%{transform:translateX(-2px) skewX(6deg);opacity:.8}}
#intro .crit{left:0;right:0;bottom:calc(11vh + 5vh);text-align:center;transform:translateY(20px)}#intro .crit i{font:800 italic 22px "Barlow Condensed";letter-spacing:.2em;margin:0 14px;font-style:normal}#intro .crit i:nth-child(2n){color:var(--a)}
#intro .goal{left:0;right:0;top:calc(11vh + 3vh);text-align:center;transform:translateY(-14px);font:600 16px Barlow;letter-spacing:.2em;text-shadow:0 2px 8px #000}
/* comptes à rebours */
#rpCount{position:fixed;left:0;right:0;top:15%;z-index:14;pointer-events:none;display:none;justify-content:center;color:#fff;font-family:"Barlow Condensed",sans-serif}
#rpCount.on{display:flex}
#rpCount .lights{display:flex;gap:14px;background:#0c0c0e;padding:14px 18px;border-radius:12px;border:2px solid #2a2a2e;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#rpCount .lights span{width:clamp(34px,4.6vw,58px);height:clamp(34px,4.6vw,58px);border-radius:50%;background:#2a0b0b;box-shadow:inset 0 0 10px #000;transition:background .08s}
#rpCount .lights span.on{background:radial-gradient(circle at 40% 35%,#ff8a80,#ff1a0d 55%,#8f0600);box-shadow:0 0 26px #ff2a1a}
#rpCount .lights.go span{background:radial-gradient(circle at 40% 35%,#b9ffb0,#1edc3a 55%,#0b6a14);box-shadow:0 0 26px #1edc3a}
#rpCount .num{font:900 italic clamp(90px,14vw,190px)/1 "Barlow Condensed";text-shadow:0 6px 0 rgba(0,0,0,.6),0 0 40px var(--a,#fff);color:#fff;animation:rpPop .9s ease-out}
#rpCount .num.go{color:var(--a)}
@keyframes rpPop{0%{transform:scale(1.8);opacity:0}25%{transform:scale(1);opacity:1}80%{opacity:1}100%{opacity:.0;transform:scale(.92)}}
#rpCount .clock{background:#111;border:3px solid #333;border-radius:10px;padding:10px 26px;display:flex;align-items:center;gap:20px;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#rpCount .clock b{font:700 clamp(60px,8vw,110px)/1 ui-monospace,Consolas,monospace;color:#ff3b1f;text-shadow:0 0 18px #ff3b1f}
#rpCount .clock.go b{color:#2bff5a;text-shadow:0 0 18px #2bff5a}#rpCount .clock small{font:700 16px Barlow;letter-spacing:.3em;color:#aaa;writing-mode:vertical-rl}
#rpCount .chr{font:700 clamp(60px,9vw,120px)/1 ui-monospace,Consolas,monospace;color:var(--a);text-shadow:0 0 24px var(--a)}
#rpCount .neon{font:900 italic clamp(100px,16vw,210px)/1 "Barlow Condensed";color:transparent;-webkit-text-stroke:4px var(--a);text-shadow:0 0 36px var(--a);animation:rpPop .9s ease-out}
`;
document.head.appendChild(css);
const el = (tag, attrs, html) => { const e = document.createElement(tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; };
const ui = el('div', { id: 'rpUI' }), intro = el('div', { id: 'intro' }), cnt = el('div', { id: 'rpCount' }), exp = el('div', { id: 'rpExp' }), recB = el('div', { id: 'rpRec' });
document.body.append(ui, intro, cnt, exp, recB);

// ---------------------------------------------------------------- outils piste
function T() { return G().track; }
function tIdx(i) { const t = T(); return t.closed ? ((Math.round(i) % t.n) + t.n) % t.n : clamp(Math.round(i), 0, t.n - 1); }
function tPt(i, lat, h, out) { // point de piste i (index fractionnaire), décalé latéralement et en hauteur
  const t = T(); out = out || V(); const a = tIdx(Math.floor(i)), b = tIdx(Math.floor(i) + 1), f = i - Math.floor(i);
  const x = lerp(t.X[a], t.X[b], f), y = lerp(t.Y[a], t.Y[b], f), z = lerp(t.Z[a], t.Z[b], f), tx = lerp(t.TX[a], t.TX[b], f), tz = lerp(t.TZ[a], t.TZ[b], f);
  return out.set(x - tz * (lat || 0), y + (h || 0), z + tx * (lat || 0));
}
const gOut = {};
function groundY(x, z) { const t = T(); try { if (t.meshH && t.meshH(x, z, gOut)) return gOut.y; } catch (e) {} const o = { x, z }; try { t.locate(o); return t.Y[o.ti]; } catch (e) { return -1e9; } }
function above(p, m) { const gy = groundY(p.x, p.z); if (p.y < gy + m) p.y = gy + m; return p; }
function carLocal(c, x, y, z, out) { const m = c.mesh; m.updateMatrixWorld(); return (out || V()).set(x, y, z).applyMatrix4(m.matrixWorld); }
function carYaw(c) { const m = c.mesh, f = V().set(0, 0, 1).applyQuaternion(m.quaternion); return Math.atan2(f.x, f.z); }
function chasePose(c, back, up, out, look) { // pose de la caméra poursuite du jeu (approx.)
  const yw = carYaw(c), s = Math.sin(yw), co = Math.cos(yw), p = c.mesh.position;
  out.set(p.x - s * back, p.y + up, p.z - co * back); look.set(p.x + s * 2.5, p.y + 1.0, p.z + co * 2.5);
}
function setCam(pos, look, fov) { const cam = G().camera; cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(look); if (fov && Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } }
function carName(c, k) { const g = G(); return c.isPlayer ? 'Toi' : c.netName ? c.netName : 'Pilote ' + ((g.cars.indexOf(c) + 1) || k + 1); }
function surfFR(s) { return { asphalt: 'Asphalte', concrete: 'Béton', dirt: 'Terre', sand: 'Sable', snow: 'Neige', gravel: 'Gravier' }[s] || s; }
function wxLabel() { try { return (window.Meteo && Meteo.label && Meteo.label()) || ''; } catch (e) { return ''; } }
function drawTrace(cv, col, upto, dot) { // tracé de la piste dessiné jusqu'à « upto » (0..1)
  const t = T(), g = cv.getContext('2d'), w = cv.width, h = cv.height; let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (let i = 0; i < t.n; i++) { a = Math.min(a, t.X[i]); b = Math.max(b, t.X[i]); c = Math.min(c, t.Z[i]); d = Math.max(d, t.Z[i]); }
  const sc = Math.min((w - 20) / (b - a), (h - 20) / (d - c)), ox = w / 2 + (a + b) / 2 * sc, oy = h / 2 + (c + d) / 2 * sc;
  const P = i => [ox - t.X[i] * sc, oy - t.Z[i] * sc];
  g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
  const i0 = t.closed ? 0 : t.startI, i1 = t.closed ? t.n : t.finishI, last = Math.floor(i0 + (i1 - i0) * clamp(upto, 0, 1));
  for (const [lw, st, full] of [[7, 'rgba(0,0,0,.35)', 1], [3.5, col, 0]]) { g.strokeStyle = st; g.lineWidth = lw; g.beginPath();
    for (let i = i0; i <= (full ? i1 : last); i += 2) { const [x, y] = P(Math.min(i, t.n - 1)); i === i0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  if (dot) { const [x, y] = P(Math.min(last, t.n - 1)); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  const [sx, sy] = P(t.startI); g.fillStyle = col; g.fillRect(sx - 5, sy - 5, 10, 10);
}

// ================================================================= ENREGISTREMENT
// Par voiture et par échantillon (30 Hz) : position, quaternion, roues (hauteur, braquage, rotation), glissement des 4 pneus, vitesse, régime, gaz, crissement, rapport.
const NF = 28, HZ = 30, CH = 600, MAXT = 15 * 60;
const rec = { cars: [], chunks: [], n: 0, t: 0, acc: 0, on: false, raceId: -1, info: null };
function recReset() { rec.cars = []; rec.chunks = []; rec.n = 0; rec.t = 0; rec.acc = 0; rec.on = false; rec.info = null; }
function recBegin() {
  const g = G(); recReset(); rec.on = true; rec.raceId = g.raceId; rec.cars = g.cars.slice();
  rec.info = { mode: g.mode && g.mode.id, map: g.map && g.map.name, mapId: g.map && g.map.id, surf: g.map && g.map.surface, names: rec.cars.map((c, k) => carName(c, k)), specs: rec.cars.map(c => c.spec && c.spec.name || ''), player: rec.cars.indexOf(g.player) };
}
function recSample() {
  const nc = rec.cars.length, k = rec.n % CH; if (k === 0) rec.chunks.push(new Float32Array(CH * nc * NF));
  const buf = rec.chunks[rec.chunks.length - 1], base = k * nc * NF;
  for (let j = 0; j < nc; j++) { const c = rec.cars[j], m = c.mesh, o = base + j * NF; if (!m) continue;
    buf[o] = m.position.x; buf[o + 1] = m.position.y; buf[o + 2] = m.position.z; buf[o + 3] = m.quaternion.x; buf[o + 4] = m.quaternion.y; buf[o + 5] = m.quaternion.z; buf[o + 6] = m.quaternion.w;
    const ws = m.userData.wheels || [];
    for (let w = 0; w < 4; w++) { const W = ws[w]; if (!W) continue; buf[o + 7 + w * 3] = W.piv.position.y; buf[o + 8 + w * 3] = W.piv.rotation.y; buf[o + 9 + w * 3] = W.spin.rotation.x; buf[o + 19 + w] = c.wheels && c.wheels[w] && c.wheels[w].contact ? c.wheels[w].s || 0 : 0; }
    buf[o + 23] = c.speed || Math.hypot(c.vx || 0, c.vz || 0); buf[o + 24] = c.rpm || 0;
    buf[o + 25] = c.inp ? (c.shiftT > 0 ? 0 : (c.gear === -1 ? c.inp.brk : c.inp.thr) * (c.tc && c.tcF != null ? c.tcF : 1)) : 0;
    buf[o + 26] = c._tn ? c._tn.ton : 0; buf[o + 27] = c.gear || 0; }
  rec.n++;
}
RPH.after = dt => {
  const g = G(); if (!g) return;
  if (In.on) introCam(dt);
  else if (In.blend > 0) introBlend(dt);
  countFrame();
  // enregistrement : de ~1,2 s avant le départ jusqu'à l'ouverture du replay
  if ((g.state === 'race' || g.state === 'done') && !g.paused && !In.on && g.cdT <= 1.2) {
    if (!rec.on || rec.raceId !== g.raceId) recBegin();
    if (rec.t >= MAXT) return;
    rec.t += dt; rec.acc += dt; let guard = 0;
    while (rec.acc >= 1 / HZ && guard++ < 4) { rec.acc -= 1 / HZ; recSample(); }
    if (rec.acc > 1 / HZ) rec.acc = 0;
  }
};

// ================================================================= LECTURE
const R = { on: false, t: 0, end: 0, play: true, speed: 1, cam: 'tv', follow: 0, tvI: -1, tvIdx: null, look: V(), pos: V(), orbitA: 0, hideUI: false, inT: 0, outT: 0, savedCam: 0, uiT: 0, smokeAcc: 0 };
const CAMS = [['tv', 'TV'], ['chase', 'Poursuite'], ['heli', 'Hélico'], ['orbit', 'Orbite'], ['low', 'Ras du sol'], ['hood', 'Capot']];
const SPEEDS = [0.25, 0.5, 1, 2];
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function sampleAt(t) { const n = rec.n; let f = clamp(t * HZ, 0, n - 1); const i = Math.floor(f); f -= i; return [i, Math.min(n - 1, i + 1), f]; }
function rd(i, j, o) { const nc = rec.cars.length; return rec.chunks[Math.floor(i / CH)][(i % CH) * nc * NF + j * NF + o]; }
function applyPose(t) {
  const [a, b, f] = sampleAt(t), nc = rec.cars.length;
  for (let j = 0; j < nc; j++) { const c = rec.cars[j], m = c.mesh; if (!m) continue; if (!m.parent) { try { G().scene().add(m); } catch (e) {} }
    m.position.set(lerp(rd(a, j, 0), rd(b, j, 0), f), lerp(rd(a, j, 1), rd(b, j, 1), f), lerp(rd(a, j, 2), rd(b, j, 2), f));
    _q1.set(rd(a, j, 3), rd(a, j, 4), rd(a, j, 5), rd(a, j, 6)); _q2.set(rd(b, j, 3), rd(b, j, 4), rd(b, j, 5), rd(b, j, 6)); m.quaternion.copy(_q1).slerp(_q2, f);
    const ud = m.userData; if (ud.body) ud.body.rotation.set(0, 0, 0);
    (ud.wheels || []).forEach((W, w) => { W.piv.position.y = lerp(rd(a, j, 7 + w * 3), rd(b, j, 7 + w * 3), f); W.piv.rotation.y = lerp(rd(a, j, 8 + w * 3), rd(b, j, 8 + w * 3), f); W.spin.rotation.x = lerp(rd(a, j, 9 + w * 3), rd(b, j, 9 + w * 3), f); });
  }
}
const _wp = V();
function replaySmoke(dt) { // fumée des pneus rejouée à partir du glissement enregistré
  const g = G(); if (!g.emitSmoke || dt <= 0) return; const [a] = sampleAt(R.t), dirt = rec.info.surf === 'dirt' || rec.info.surf === 'sand' || rec.info.surf === 'snow';
  const [a0] = sampleAt(Math.max(0, R.t - 0.1));
  for (let j = 0; j < rec.cars.length; j++) { const c = rec.cars[j], m = c.mesh; if (!m || !m.userData.wheels) continue;
    const sp = rd(a, j, 23); if (sp < 5) continue; const dtS = Math.max(1e-3, (a - a0) / HZ), vx = (rd(a, j, 0) - rd(a0, j, 0)) / dtS, vz = (rd(a, j, 2) - rd(a0, j, 2)) / dtS;
    for (let w = 0; w < 4; w++) { const sl = rd(a, j, 19 + w); if (sl < 1.1) continue; if (Math.random() > dt * 30 * 0.5 * Math.min(1, (sl - 1.1) * 1.2) * (w < 2 ? 0.4 : 1)) continue;
      m.userData.wheels[w].piv.getWorldPosition(_wp); g.emitSmoke(_wp.x, _wp.y - 0.05, _wp.z, vx * 0.3, vz * 0.3, dirt ? 1.3 : 1.0, dirt ? 1.5 : 1.9, dirt ? 0.42 : 0.4); }
  }
}
function replayAudio(dt) {
  const g = G(), AU = g.au; if (!AU || !AU.ctx) return; const t = AU.ctx.currentTime, pi = rec.info.player;
  const [a, b, f] = sampleAt(R.t), on = R.play && pi >= 0 && R.speed >= 0.5;
  let vol = 1; if (pi >= 0) { const m = rec.cars[pi].mesh; const d = m.position.distanceTo(g.camera.position); vol = clamp(1.4 / (1 + (d / 18) ** 2), 0.05, 1); }
  try { if (AU.engSnd) AU.engSnd.update(on ? lerp(rd(a, pi, 24), rd(b, pi, 24), f) * (R.speed < 1 ? 0.85 : 1) : 0, on ? rd(a, pi, 25) : 0, dt, on, on ? vol : 1); } catch (e) {}
  try { if (AU.sq) AU.sq.gain.setTargetAtTime(on ? Math.min(0.32, Math.pow(rd(a, pi, 26), 1.15) * 0.22 * vol) : 0, t, 0.05); } catch (e) {}
  try { for (const k of ['sq2', 'kerb', 'wat', 'skid']) if (AU[k]) AU[k].gain.setTargetAtTime(0, t, 0.08); if (AU.wind) AU.wind.gain.setTargetAtTime(on ? clamp(rd(a, R.follow, 23) / 80, 0, 1) * 0.1 * vol : 0, t, 0.1); } catch (e) {}
}
// ---- caméras du replay
// ---- RÉALISATEUR « TÉLÉ » : un plan par portion de piste, des angles variés (plans fixes où la voiture passe, téléobjectif
// qui dézoome à l'approche, plan haut de grue, caméra basse à la corde, travelling), jamais deux plans pareils de suite.
function trackSeg() { // virages (avec point de corde et côté intérieur) et lignes droites, le long du sens de course
  const t = T(), ds = t.len / t.n, w = Math.max(3, Math.round(14 / ds)), i0 = t.closed ? 0 : t.startI, i1 = t.closed ? t.n : t.finishI;
  const turn = new Float32Array(t.n);
  for (let i = i0; i < i1; i++) { const a = tIdx(i - w), b = tIdx(i + w); let d = Math.atan2(t.TX[b], t.TZ[b]) - Math.atan2(t.TX[a], t.TZ[a]); d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI; turn[i] = d; }
  const segs = []; let cur = null;
  for (let i = i0; i < i1; i++) { const c = Math.abs(turn[i]) > 0.22; if (!cur || cur.c !== c) { cur = { c, a: i, b: i, pk: i }; segs.push(cur); } cur.b = i; if (c && Math.abs(turn[i]) > Math.abs(turn[cur.pk])) cur.pk = i; }
  const inside = i => { const a = tIdx(i - w), b = tIdx(i + w); const dx = t.TX[b] - t.TX[a], dz = t.TZ[b] - t.TZ[a]; return Math.sign(dx * -t.TZ[i] + dz * t.TX[i]) || 1; }; // côté intérieur (signe de lat)
  return { segs, ds, inside };
}
function camSpot(i, lat, h) { // point de caméra : hors des arbres/obstacles, au-dessus du sol
  const t = T(); let p;
  for (let k = 0; k < 5; k++) { p = tPt(i, lat + Math.sign(lat || 1) * k * 2, 0); let hit = false; try { for (const s of t.solidAt(p.x, p.z)) if (Math.hypot(p.x - s.x, p.z - s.z) < (s.r || 1) + 1.5) hit = true; } catch (e) {} if (!hit) break; }
  p.y = Math.max(p.y, groundY(p.x, p.z)) + h; return p;
}
function tvSpots() {
  const t = T(), { segs, ds, inside } = trackSeg(), walls = !(t.map && t.map.wall === 'none'), list = [];
  const offOut = extra => walls ? t.edge - 0.7 : t.edge + 2.5 + extra, offIn = () => t.w / 2 + (walls ? 1.6 : 3);
  const M = n => n / ds; let nc = 0, ns = 0, last = '';
  const sight = (p, i) => { // relief entre la caméra et la piste : on monte la caméra jusqu'à voir la route
    if (!p) return; const q = tPt(i, 0, 0.7); for (let it = 0; it < 6; it++) { let worst = 0;
      for (let k = 1; k < 10; k++) { const f = k / 10, x = lerp(p.x, q.x, f), z = lerp(p.z, q.z, f), ly = lerp(p.y, q.y, f), gy = groundY(x, z) + 0.3; if (gy - ly > worst) worst = gy - ly; }
      if (worst <= 0) break; p.y += worst / 0.5 * 0.6 + 0.3; } };
  const push = (o, i0, i1) => { if (o.type === last && o.type !== 'track') return; last = o.type; sight(o.p, o.type === 'zoom' || o.type === 'wide' ? tIdx(o.i - M(60)) : o.i); o.s0 = t.S[tIdx(i0)]; o.s1 = t.S[tIdx(i1)]; list.push(o); };
  for (const g of segs) {
    const L = (g.b - g.a) * ds;
    if (g.c) { // virage : on alterne trois façons de le filmer
      const ins = inside(g.pk), v = nc++ % 3;
      if (v === 0) push({ type: 'apex', i: g.pk, p: camSpot(g.pk, ins * offIn(), 0.9), frame: 4.2, shake: 1 }, g.pk - M(70), g.pk + M(35));
      else if (v === 1) { const i = g.pk + M(12); push({ type: 'crane', i, p: camSpot(i, -ins * offOut(6), walls ? 11 : 14), frame: 10 }, g.a - M(60), g.b + M(30)); }
      else { const i = g.b + M(25); push({ type: 'exit', i, p: camSpot(i, -ins * offOut(2), 2.6), frame: 6.5 }, g.a - M(20), i + M(10)); }
    } else if (L > 110) { // ligne droite : un seul plan fixe (téléobjectif au bout) ou un travelling suivi d'un plan large
      const v = ns++ % 2, side = (ns % 2 ? 1 : -1);
      if ((v === 0 && L < 380) || L < 260) { const i = g.b - M(8); push({ type: 'zoom', i, p: camSpot(i, side * offOut(4), 2.2), frame: 3.4 }, g.a + M(10), g.b + M(12)); }
      else { push({ type: 'track', side }, g.a, g.a + (g.b - g.a) * 0.55); const i = g.b - M(5); push({ type: 'wide', i, p: camSpot(i, side * offOut(10), 6), frame: 12 }, g.a + (g.b - g.a) * 0.55, g.b + M(10)); }
    }
  }
  // fenêtres à la suite : chaque plan commence où le précédent s'arrête et dure au moins ~60 m
  for (let k = 1; k < list.length; k++) { const p = list[k - 1], o = list[k]; if (o.s0 < p.s1 && o.s0 > p.s0) { o.s0 = p.s1; if (o.s1 - o.s0 < 60) o.s1 = o.s0 + 60; } }
  return list;
}
function inWin(o, s) { const t = T(); if (!t.closed) return s >= o.s0 && s <= o.s1; const L = t.len, a = ((s - o.s0) % L + L) % L, b = ((o.s1 - o.s0) % L + L) % L; return a <= b; }
const _tv = V(), _tl = V(), _rc = new THREE.Raycaster(), _rd = V();
function occluders() { // objets opaques du décor (relief, bâtiments, rochers, troncs) ; grillages et feuillages exclus
  const g = G(); if (R.occ && R.occId === g.raceId) return R.occ; const cars = new Set(rec.cars.map(c => c.mesh)), list = [];
  g.scene().traverse(o => { if (!(o.isMesh || o.isInstancedMesh) || !o.visible) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.transparent || m.alphaTest > 0 || o.frustumCulled === false && !o.isInstancedMesh) return;
    for (let p = o; p; p = p.parent) if (cars.has(p)) return; list.push(o); });
  R.occ = list; R.occId = g.raceId; return list;
}
function terrainBlock(p, q) { let w = 0; for (let k = 1; k < 10; k++) { const f = k / 10, gy = groundY(lerp(p.x, q.x, f), lerp(p.z, q.z, f)) + 0.2, ly = lerp(p.y, q.y, f); if (gy - ly > w) w = gy - ly; } return w; }
function blocked(p, q) { // la voiture est-elle cachée (relief ou décor) depuis la caméra ?
  if (terrainBlock(p, q) > 0) return true;
  _rd.copy(q).sub(p); const d = _rd.length(); if (d < 3) return false; _rc.set(p, _rd.multiplyScalar(1 / d)); _rc.near = 0.5; _rc.far = d - 2.5;
  try { return _rc.intersectObjects(occluders(), false).length > 0; } catch (e) { return false; }
}
function newFallback(ti) { // caméra « de secours » : posée au bord de la route devant la voiture (elle la voit passer), sinon hélico ou travelling
  const t = T(), ds = t.len / t.n, walls = !(t.map && t.map.wall === 'none'), n = R.fbN = (R.fbN || 0) + 1, kind = ['fixed', 'heli', 'fixed', 'track'][n % 4], sd = n % 2 ? 1 : -1;
  if (kind === 'fixed') {
    const tgt = tPt(ti, 0, 0.7);
    for (const dist of [75, 55, 40]) for (const side of [sd, -sd]) { const i = ti + dist / ds; if (!t.closed && i > t.n - 3) continue;
      const p = camSpot(i, side * (t.w / 2 + (walls ? 1.2 : 3)), [1.1, 2.4, 4][n % 3]);
      if (!blocked(p, tgt) && !blocked(p, tPt(i - 15 / ds, 0, 0.7))) return { type: 'fixed', p, s: t.S[tIdx(i)], frame: [4, 5.5, 7][n % 3], shake: n % 3 === 0 }; }
  }
  return { type: kind === 'track' ? 'track' : 'heli', side: sd };
}
function liftCam(dt) { // caméra mobile : si la voiture est cachée (bosse, relief, décor), elle monte
  R.liftT = (R.liftT || 0) - dt; if (R.liftT <= 0) { R.liftT = 0.25; _tv.y += R.lift || 0; R.liftB = blocked(_tv, _tl); _tv.y -= R.lift || 0; }
  R.lift = clamp((R.lift || 0) + (R.liftB ? dt * 10 : -dt * 1.5), 0, 30); _tv.y += R.lift;
}
function tvCam(c, dt) {
  const t = T(), sp = R.tvIdx || (R.tvIdx = tvSpots()), cp = c.mesh.position, o = { x: cp.x, z: cp.z }; t.locate(o); const s = t.S[o.ti];
  const dr = clamp(R.t - (R.tvLastT == null ? R.t : R.tvLastT), 0, 0.5); R.tvLastT = R.t; R.tvHold = (R.tvHold || 0) + dr; // durées des plans en temps du replay
  const bans = R.tvBans || (R.tvBans = new Set()); _tl.set(cp.x, cp.y + 0.6, cp.z);
  const cur = R.tvI >= 0 && R.tvI < sp.length ? sp[R.tvI] : null;
  const spd = rd(sampleAt(R.t)[0], R.follow, 23) || 0;
  const soon = o => { let d = o.s0 - s; if (t.closed) d = ((d % t.len) + t.len) % t.len; return d > 0 && d < Math.max(45, spd * 2.2); }, near = o => inWin(o, s) || soon(o);
  for (const b of bans) if (!near(b)) bans.delete(b);
  // plan fixe caché par le relief ou un bâtiment pendant ~0,6 s : on coupe
  R.tvChk = (R.tvChk || 0) - dt; if (cur && cur.p && R.tvChk <= 0) { R.tvChk = 0.3; if (blocked(cur.p, _tl)) { if ((R.tvOcc = (R.tvOcc || 0) + 1) >= 2) { bans.add(cur); R.tvOcc = 0; } } else R.tvOcc = 0; }
  if (cur && R.tvHold > (cur.type === 'track' ? 6 : 9) && inWin(cur, s)) bans.add(cur); // plan tenu trop longtemps : on passe à autre chose
  const young = R.tvI === -2 && R.fb && R.tvHold - (R.fb.t0 || 0) < 1.6; // un plan de secours vient de commencer : on le laisse vivre un peu
  if ((!cur || !near(cur) || bans.has(cur)) && !young) {
    const ok = o => !bans.has(o) && (!o.p || !inWin(o, s) || !blocked(o.p, _tl) || (bans.add(o), false));
    let k = sp.findIndex(o => o !== cur && inWin(o, s) && ok(o));
    if (k < 0 && cur && !bans.has(cur) && near(cur)) k = R.tvI;
    if (k < 0) k = sp.findIndex(o => !bans.has(o) && soon(o) && (!o.p || !blocked(o.p, _tl) || (bans.add(o), false))); // le plan suivant commence bientôt : on y coupe tout de suite
    if (k < 0) k = -2; // -2 = hélico entre deux plans
    if (k !== R.tvI) { R.tvI = k; R.tvHold = 0; R.tvFov = null; R.tvOcc = 0; R.tvChk = 0.3; R.look.set(cp.x, cp.y + 0.6, cp.z); R.tvFall = (R.tvFall || 0) + (k < 0 ? 1 : 0); R.tvLog && R.tvLog.push([+R.t.toFixed(1), k < 0 ? 'helico' : sp[k].type]); R.pos.set(NaN, 0, 0); R.lift = 0; R.fb = null; }
  }
  let sh = R.tvI >= 0 ? sp[R.tvI] : null; const yw = carYaw(c), fx = Math.sin(yw), fz = Math.cos(yw);
  if (!sh) { // entre deux plans prévus : on enchaîne caméras de bord de route posées devant la voiture, hélico et travelling
    let F = R.fb; const dS = F && F.s != null ? (t.closed ? (((s - F.s) % t.len) + t.len) % t.len : s - F.s) : 0;
    const passed = F && F.type === 'fixed' && dS > 22 && dS < (t.closed ? t.len / 2 : 1e9);
    if (!F || (R.tvHold - F.t0 > 1.6 && passed) || R.tvHold - F.t0 > (F.type === 'fixed' ? 8 : 4.5) || (F.type === 'fixed' && (R.tvChk2 = (R.tvChk2 || 0) - dt) <= 0 && ((R.tvChk2 = 0.3), blocked(F.p, _tl)) && ++F.occ >= 2)) {
      R.fb = F = newFallback(o.ti); F.t0 = R.tvHold; F.occ = 0; R.tvFov = null; R.pos.set(NaN, 0, 0); R.lift = 0; R.look.set(cp.x, cp.y + 0.6, cp.z); R.tvLog && R.tvLog.push([+R.t.toFixed(1), 'auto-' + F.type]);
    }
    sh = F;
  }
  let fov, lookK = 7;
  if (sh.p) { // plan fixe : la caméra pivote pour suivre la voiture, le cadreur zoome selon la distance
    _tv.copy(sh.p); if (sh.shake) { _tv.x += Math.sin(R.t * 9.1) * 0.012; _tv.y += Math.sin(R.t * 7.3) * 0.012; }
    const d = sh.p.distanceTo(cp); fov = clamp(2 * Math.atan(sh.frame / Math.max(d, 1)) * 180 / Math.PI, sh.type === 'zoom' ? 6 : 8, sh.type === 'apex' ? 75 : 62);
    lookK = sh.type === 'zoom' ? 12 : 8;
  } else if (sh.type === 'track') { // travelling : la caméra roule à côté puis se fait dépasser
    const ti = o.ti, lx = -t.TZ[ti], lz = t.TX[ti], u = clamp((R.tvHold - (sh.t0 || 0)) / 4, 0, 1);
    _tv.set(cp.x + lx * sh.side * 7.5 + fx * lerp(5, -3, u), cp.y + 1.1, cp.z + lz * sh.side * 7.5 + fz * lerp(5, -3, u)); above(_tv, 0.6); liftCam(dt);
    if (isNaN(R.pos.x)) R.pos.copy(_tv); R.pos.lerp(_tv, 1 - Math.exp(-dt * 5)); _tv.copy(R.pos); fov = 42;
  } else { // hélico de côté ; il monte si le relief cache la voiture
    const ti = o.ti, lx = -t.TZ[ti], lz = t.TX[ti], sd = sh.side || 1;
    _tv.set(cp.x - fx * 16 + lx * 12 * sd, cp.y + 15, cp.z - fz * 16 + lz * 12 * sd); above(_tv, 3);
    liftCam(dt);
    if (isNaN(R.pos.x)) R.pos.copy(_tv); R.pos.lerp(_tv, 1 - Math.exp(-dt * 2.2)); _tv.copy(R.pos); fov = 34;
  }
  _tl.set(cp.x + fx * 1.2, cp.y + 0.6, cp.z + fz * 1.2); R.look.lerp(_tl, 1 - Math.exp(-dt * lookK));
  R.tvFov = R.tvFov == null ? fov : lerp(R.tvFov, fov, 1 - Math.exp(-dt * 4)); // zoom un peu en retard, comme un cadreur
  setCam(_tv, R.look, R.tvFov);
}
const _cp = V(), _cl = V();
function replayCam(dt) {
  const c = rec.cars[R.follow], m = c.mesh; if (!m) return;
  if (R.cam === 'tv') return tvCam(c, dt);
  if (R.cam === 'chase') { chasePose(c, 6.3, 2.2, _cp, _cl); if (R.pos.distanceTo(_cp) > 30) R.pos.copy(_cp); R.pos.lerp(_cp, 1 - Math.exp(-dt * 8)); setCam(R.pos, _cl, 64); return; }
  if (R.cam === 'heli') { chasePose(c, 26, 18, _cp, _cl); if (R.pos.distanceTo(_cp) > 60) R.pos.copy(_cp); R.pos.lerp(_cp, 1 - Math.exp(-dt * 2.5)); _cl.copy(m.position); setCam(R.pos, _cl, 50); return; }
  if (R.cam === 'orbit') { R.orbitA += dt * 0.45; const yw = carYaw(c) + R.orbitA; _cp.set(m.position.x + Math.sin(yw) * 7.5, m.position.y + 1.6, m.position.z + Math.cos(yw) * 7.5); above(_cp, 0.5); _cl.set(m.position.x, m.position.y + 0.6, m.position.z); setCam(_cp, _cl, 55); return; }
  if (R.cam === 'low') { carLocal(c, 1.75, 0.32, -1.6, _cp); carLocal(c, 0.2, 0.45, 4, _cl); setCam(_cp, _cl, 70); return; }
  if (R.cam === 'hood') { const hc = m.userData.hoodCam || { y: 1.0, z: 0.9 }; carLocal(c, hc.x || 0, hc.y, hc.z, _cp); carLocal(c, hc.x || 0, hc.y - 0.25, hc.z + 20, _cl); setCam(_cp, _cl, 62); }
}
function worldExtras(dt) { // ciel, soleil, météo et végétation suivent la caméra
  const g = G(), cam = g.camera;
  try { if (g.skyMesh) { g.skyMesh.position.copy(cam.position); g.skyMesh.scale.setScalar(cam.far * 0.9 / 1200); } } catch (e) {}
  try { const sun = g.sun, c = rec.cars[R.follow].mesh.position, th = window.__th || {}, so = th.sunOff || [th.lowSun ? 120 : 60, th.lowSun ? 45 : 140, 80]; if (sun) { sun.target.position.copy(c); sun.position.set(c.x + so[0], c.y + so[1], c.z + so[2]); } } catch (e) {}
  try { if (window.Meteo && Meteo.update) Meteo.update(dt, cam); } catch (e) {}
  try { if (window.Veg) Veg.update(cam); } catch (e) {}
  try { const hl = g.headL; if (hl) { const m = rec.cars[R.follow].mesh, yw = carYaw(rec.cars[R.follow]), s = Math.sin(yw), co = Math.cos(yw); hl.position.set(m.position.x + s * 1.5, m.position.y + 1, m.position.z + co * 1.5); hl.target.position.set(m.position.x + s * 25, m.position.y, m.position.z + co * 25); } } catch (e) {}
}
RPH.frame = dt => {
  if (!R.on) return false;
  const g = G(); if (!g || !rec.n || rec.raceId !== g.raceId) { closeReplay(); return false; }
  const step = R.play ? dt * R.speed : 0;
  if (R.play) { R.t += step; const stop = E.on ? E.b : R.end; if (R.t >= stop) { R.t = stop; if (E.on) exportDone(); else R.play = false; } }
  applyPose(R.t);
  replaySmoke(step);
  try { g.updateFx(step); } catch (e) {}
  replayCam(dt); worldExtras(dt); replayAudio(dt);
  g.render();
  if (E.on) exportDraw();
  R.uiT -= dt; if (R.uiT <= 0) { R.uiT = 0.1; uiSync(); }
  try { if (g.net && g.net.active && g.net.tick) g.net.tick(0); } catch (e) {}
  return true;
};
// ---- interface du replay
function uiBuild() {
  const info = rec.info, acc = ACC[info.mode] || '#ff3b30';
  ui.style.setProperty('--rpa', acc); exp.style.setProperty('--rpa', acc);
  ui.innerHTML = `<div class="tag"><i></i>REPLAY</div><div class="who"><b id="rpWho"></b><span id="rpSpd"></span></div>
  <div class="bar"><div class="tl"><b id="rpT">0:00</b><input type="range" id="rpTL" min="0" max="1000" value="0"><b id="rpE">0:00</b></div>
  <div class="marks" id="rpMk"></div>
  <div class="btns"><div class="grp"><button id="rpBk" title="−5 s (←)">⏪</button><button id="rpPl" title="Lecture / pause (Espace)">⏸</button><button id="rpFw" title="+5 s (→)">⏩</button></div>
  <div class="grp"><label>Vitesse</label>${SPEEDS.map(s => `<button data-s="${s}">×${String(s).replace('.', ',')}</button>`).join('')}</div>
  <div class="grp"><label>Caméra</label>${CAMS.map(([k, n]) => `<button data-c="${k}">${n}</button>`).join('')}</div>
  ${rec.cars.length > 1 ? '<div class="grp"><label>Voiture</label><button id="rpPv">◀</button><button id="rpNx">▶</button></div>' : ''}
  <span class="sp"></span><button id="rpA" title="Début du passage à exporter">[ Début</button><button id="rpB" title="Fin du passage à exporter">Fin ]</button><button id="rpVid">🎬 Vidéo</button><button class="go" id="rpX" style="font-size:18px;padding:4px 16px">Fermer</button></div>
  <div class="hint">Espace : pause · ← → : 5 s · ↑ ↓ : vitesse · C : caméra · V : voiture · H : masquer l'interface · Échap : fermer</div></div>`;
  const $ = id => document.getElementById(id);
  $('rpTL').oninput = e => { R.t = e.target.value / 1000 * R.end; R.tvI = -1; };
  $('rpPl').onclick = () => togglePlay(); $('rpBk').onclick = () => seek(-5); $('rpFw').onclick = () => seek(5);
  for (const b of ui.querySelectorAll('[data-s]')) b.onclick = () => { R.speed = +b.dataset.s; uiSync(true); };
  for (const b of ui.querySelectorAll('[data-c]')) b.onclick = () => { R.cam = b.dataset.c; R.tvI = -1; R.pos.copy(G().camera.position); uiSync(true); };
  if ($('rpPv')) { $('rpPv').onclick = () => nextCar(-1); $('rpNx').onclick = () => nextCar(1); }
  $('rpA').onclick = () => { R.a = R.t; if (R.b != null && R.b <= R.a) R.b = null; uiSync(true); };
  $('rpB').onclick = () => { R.b = R.t; if (R.a != null && R.a >= R.b) R.a = null; uiSync(true); };
  $('rpVid').onclick = openExport; $('rpX').onclick = closeReplay;
  for (const b of ui.querySelectorAll('button')) b.addEventListener('mouseup', () => b.blur());
}
function uiSync(full) {
  const $ = id => document.getElementById(id); if (!$('rpT')) return;
  $('rpT').textContent = fmtS(R.t); $('rpE').textContent = fmtS(R.end); if (document.activeElement !== $('rpTL')) $('rpTL').value = Math.round(R.t / Math.max(R.end, 0.01) * 1000);
  $('rpPl').textContent = R.play ? '⏸' : '▶';
  const [a] = sampleAt(R.t), j = R.follow; $('rpWho').textContent = rec.info.names[j] + (rec.info.specs[j] ? ' · ' + rec.info.specs[j] : '');
  const gear = rd(a, j, 27); $('rpSpd').textContent = Math.round(rd(a, j, 23) * 3.6) + ' km/h' + (gear ? ' · ' + (gear < 0 ? 'R' : gear) : '');
  for (const b of ui.querySelectorAll('[data-s]')) b.classList.toggle('on', +b.dataset.s === R.speed);
  for (const b of ui.querySelectorAll('[data-c]')) b.classList.toggle('on', b.dataset.c === R.cam);
  const a0 = R.a != null ? R.a : 0, b0 = R.b != null ? R.b : R.end, mk = $('rpMk');
  mk.innerHTML = (R.a != null || R.b != null) ? `<i style="left:${a0 / R.end * 100}%;width:${(b0 - a0) / R.end * 100}%"></i>` : '';
  $('rpA').classList.toggle('on', R.a != null); $('rpB').classList.toggle('on', R.b != null);
}
function togglePlay() { if (!R.play && R.t >= R.end - 0.05) R.t = 0; R.play = !R.play; uiSync(true); }
function seek(s) { R.t = clamp(R.t + s, 0, R.end); R.tvI = -1; uiSync(true); }
function nextCar(d) { const n = rec.cars.length; R.follow = (R.follow + d + n) % n; R.tvI = -1; R.pos.copy(G().camera.position); uiSync(true); }
function openReplay() {
  const g = G(); if (!rec.n || rec.raceId !== g.raceId || R.on) return;
  R.on = true; R.end = (rec.n - 1) / HZ; R.t = 0; R.play = true; R.speed = 1; R.cam = 'tv'; R.tvI = -1; R.tvIdx = null; R.tvBans = null; R.occ = null; R.a = R.b = null;
  R.follow = Math.max(0, rec.info.player); R.savedCam = g.camMode; g.camMode = 0; try { g.camReset(); } catch (e) {}
  R.pos.copy(g.camera.position); R.savedFov = g.camera.fov;
  document.getElementById('oEnd').classList.remove('on'); document.body.classList.add('rp-on'); ui.classList.remove('hide');
  uiBuild(); uiSync(true);
}
function closeReplay() {
  if (!R.on) return; if (E.on) exportCancel(); R.on = false; document.body.classList.remove('rp-on'); exp.classList.remove('on');
  const g = G(); if (!g) return; g.camMode = R.savedCam || 0; g.camera.fov = R.savedFov || 62; g.camera.updateProjectionMatrix();
  if ((g.state === 'done') && rec.raceId === g.raceId) document.getElementById('oEnd').classList.add('on');
}
RPH.open = openReplay; RPH.close = closeReplay; RPH._dbg = { In: null, R, rec, E: null }; RPH.has = () => { const g = G(); return !!(g && rec.n > HZ && rec.raceId === g.raceId); };
// bouton dans l'écran de résultats
function addEndButton() {
  const row = document.querySelector('#oEnd .row'); if (!row || document.getElementById('eReplay')) return;
  const b = el('button', { id: 'eReplay' }, '▶ Revoir la course'); b.onclick = openReplay; row.insertBefore(b, row.firstChild.nextSibling);
}
addEndButton(); setTimeout(addEndButton, 0);
new MutationObserver(() => { const b = document.getElementById('eReplay'), on = document.getElementById('oEnd').classList.contains('on'); if (on) { addEndButton(); const bb = document.getElementById('eReplay'); if (bb) bb.style.display = RPH.has() ? '' : 'none'; } })
  .observe(document.getElementById('oEnd'), { attributes: true, attributeFilter: ['class'] });

// ================================================================= EXPORT VIDÉO (MP4 si le navigateur sait l'encoder, sinon WebM)
const E = { on: false, a: 0, b: 0, rec: null, chunks: [], cv: null, ctx: null, mime: '', q: 720, dest: null };
const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4;codecs=avc1', 'video/mp4',
  'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
function pickMime() { if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return ''; for (const m of MIMES) try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} return ''; }
RPH.pickMime = pickMime;
function openExport() {
  const mime = pickMime(), mp4 = mime.startsWith('video/mp4'), a = R.a != null ? R.a : 0, b = R.b != null ? R.b : R.end;
  R.play = false;
  exp.innerHTML = `<div class="box"><h3>Enregistrer en vidéo</h3>
   ${!mime ? '<p>Ton navigateur ne sait pas enregistrer de vidéo (MediaRecorder absent). Essaie avec Chrome, Edge ou Safari à jour.</p>' :
   `<p>Format : <b>${mp4 ? 'MP4' : 'WebM'}</b>${mp4 ? '' : ' (ce navigateur ne sait pas encoder le MP4 ; Chrome/Edge récents et Safari le font. Le WebM se lit partout : VLC, YouTube, Discord…)'}</p>
   <p>Passage : <b>${fmtS(a)} → ${fmtS(b)}</b> (${Math.round(b - a)} s)${R.a == null && R.b == null ? ' · toute la course. Pour un extrait, place les repères [ Début et Fin ] sur la barre.' : ''}</p>
   <p>La vidéo s'enregistre en temps réel, avec la caméra choisie (tu peux en changer pendant l'enregistrement) et le son du jeu.</p>
   <div class="row seg" id="rpQ"><button data-q="720">720p</button><button data-q="1080">1080p</button></div>`}
   <div class="row" style="display:flex;gap:8px;margin-top:16px"><button id="rpEC">Annuler</button><span style="flex:1"></span>${mime ? '<button class="go" id="rpEG">Enregistrer</button>' : ''}</div></div>`;
  exp.classList.add('on');
  const sel = () => { for (const x of exp.querySelectorAll('[data-q]')) x.classList.toggle('on', +x.dataset.q === E.q); };
  for (const x of exp.querySelectorAll('[data-q]')) x.onclick = () => { E.q = +x.dataset.q; sel(); }; sel();
  document.getElementById('rpEC').onclick = () => exp.classList.remove('on');
  if (mime) document.getElementById('rpEG').onclick = () => { exp.classList.remove('on'); exportStart(mime, a, b); };
}
function exportStart(mime, a, b) {
  const g = G(), W = E.q === 1080 ? 1920 : 1280, H = E.q === 1080 ? 1080 : 720;
  E.cv = document.createElement('canvas'); E.cv.width = W; E.cv.height = H; E.ctx = E.cv.getContext('2d');
  const st = E.cv.captureStream(30);
  try { const AU = g.au; if (AU && AU.ctx && AU.master) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); E.dest = AU.ctx.createMediaStreamDestination(); AU.master.connect(E.dest); for (const tr of E.dest.stream.getAudioTracks()) st.addTrack(tr); } } catch (e) { E.dest = null; }
  E.chunks = []; E.mime = mime; E.a = a; E.b = b; E.t0 = performance.now();
  try { E.rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: E.q === 1080 ? 16e6 : 9e6, audioBitsPerSecond: 160000 }); }
  catch (e) { try { E.rec = new MediaRecorder(st, { mimeType: mime }); } catch (e2) { G().flash('Enregistrement impossible : ' + e2.message, 3000); return; } }
  E.rec.ondataavailable = ev => { if (ev.data && ev.data.size) E.chunks.push(ev.data); };
  E.rec.onstop = () => exportSave();
  E.on = true; E.cancel = false; R.t = a; R.play = true; R.speed = 1; R.tvI = -1; uiSync(true);
  exportDraw(); E.rec.start(500);
  ui.classList.add('hide');
  recB.innerHTML = '<i></i><span>Enregistrement vidéo…</span><div class="pb"><div></div></div><button id="rpES">Arrêter</button><button id="rpEX">Annuler</button>'; recB.classList.add('on');
  document.getElementById('rpES').onclick = exportDone; document.getElementById('rpEX').onclick = exportCancel;
}
function exportDraw() {
  const g = G(), src = g.renderer.domElement, c = E.ctx, W = E.cv.width, H = E.cv.height;
  const sw = src.width, sh = src.height, k = Math.max(W / sw, H / sh), dw = sw * k, dh = sh * k;
  c.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
  // habillage : logo, mention replay, pilote et vitesse
  const s = H / 720, acc = ACC[rec.info.mode] || '#ff3b30';
  c.save(); c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 8 * s;
  c.fillStyle = '#fff'; c.font = `italic 800 ${26 * s}px "Barlow Condensed", sans-serif`; c.fillText('ASPHALTE & POUSSIÈRE', 24 * s, 42 * s);
  c.fillStyle = acc; c.beginPath(); c.arc(32 * s, 66 * s, 7 * s, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.font = `italic 800 ${20 * s}px "Barlow Condensed", sans-serif`; c.fillText('REPLAY · ' + (rec.info.map || ''), 46 * s, 73 * s);
  const [a] = sampleAt(R.t), j = R.follow; c.textAlign = 'right'; c.font = `italic 800 ${30 * s}px "Barlow Condensed", sans-serif`;
  c.fillText(Math.round(rd(a, j, 23) * 3.6) + ' km/h', W - 24 * s, H - 30 * s); c.font = `600 ${16 * s}px Barlow, sans-serif`; c.fillText(rec.info.names[j] + ' · ' + (rec.info.specs[j] || ''), W - 24 * s, H - 64 * s);
  c.restore();
  const pb = recB.querySelector('.pb div'); if (pb) pb.style.width = clamp((R.t - E.a) / Math.max(0.1, E.b - E.a) * 100, 0, 100) + '%';
}
function exportStop() { E.on = false; recB.classList.remove('on'); ui.classList.remove('hide'); try { if (E.dest) G().au.master.disconnect(E.dest); } catch (e) {} E.dest = null; R.play = false; uiSync(true); }
function exportDone() { if (!E.on) return; exportStop(); try { E.rec.stop(); } catch (e) {} }
function exportCancel() { if (!E.on) return; E.cancel = true; exportStop(); try { E.rec.stop(); } catch (e) {} }
function exportSave() {
  if (E.cancel || !E.chunks.length) { E.chunks = []; return; }
  const type = E.mime.split(';')[0], ext = type === 'video/mp4' ? 'mp4' : 'webm', blob = new Blob(E.chunks, { type }); E.chunks = [];
  const d = new Date(), name = 'asphalte-replay-' + (rec.info.mapId || 'course') + '-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '.' + ext;
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  exp.innerHTML = `<div class="box"><h3>Vidéo prête</h3><p><b>${esc(name)}</b> (${(blob.size / 1048576).toFixed(1).replace('.', ',')} Mo) a été téléchargée.</p><p>Si rien ne s'est téléchargé : <a href="${url}" download="${esc(name)}" style="color:var(--rpa)">clique ici</a>.</p><div class="row" style="display:flex;justify-content:flex-end"><button class="go" id="rpEOk">OK</button></div></div>`;
  exp.classList.add('on'); document.getElementById('rpEOk').onclick = () => exp.classList.remove('on');
  RPH.lastVideo = { name, size: blob.size, type: E.mime, url };
}

// ---- clavier pendant le replay (capture : le jeu ne reçoit rien)
addEventListener('keydown', e => {
  if (In.on && (e.code === 'Enter' || e.code === 'NumpadEnter')) { skipIntro(); e.preventDefault(); return; }
  if (!R.on) return;
  if (e.code === 'KeyF') return; // plein écran géré par le jeu
  e.stopImmediatePropagation();
  if (exp.classList.contains('on')) { if (e.code === 'Escape') exp.classList.remove('on'); return; }
  if (e.target && e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  const k = e.code; let used = true;
  if (k === 'Space') togglePlay(); else if (k === 'ArrowLeft') seek(-5); else if (k === 'ArrowRight') seek(5);
  else if (k === 'ArrowUp') { R.speed = SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(R.speed) + 1)]; uiSync(true); }
  else if (k === 'ArrowDown') { R.speed = SPEEDS[Math.max(0, SPEEDS.indexOf(R.speed) - 1)]; uiSync(true); }
  else if (k === 'KeyC') { const i = CAMS.findIndex(x => x[0] === R.cam); R.cam = CAMS[(i + 1) % CAMS.length][0]; R.tvI = -1; R.pos.copy(G().camera.position); uiSync(true); }
  else if (k === 'KeyV' || k === 'Tab') nextCar(e.shiftKey ? -1 : 1);
  else if (k === 'KeyH') ui.classList.toggle('hide');
  else if (k === 'Escape') { if (E.on) exportCancel(); else closeReplay(); }
  else used = false;
  if (used) e.preventDefault();
}, true);
addEventListener('keyup', e => { if (R.on && e.code !== 'KeyF') e.stopImmediatePropagation(); }, true);

// ================================================================= INTROS DE DÉPART
const In = { on: false, t: 0, dur: 0, mode: '', shots: [], blend: 0, from: V(), fromL: V(), multi: false, skipped: false, steps: [] };
RPH._dbg.In = In; RPH._dbg.E = E;
const introOn = () => store.get('ap_intro', 1) !== 0;
RPH.reset = () => { if (R.on) closeReplay(); endIntro(true); cntHide(); recReset(); };
RPH.hold = dt => { // true tant que l'intro retient le compte à rebours
  if (!In.on && !(In.multi && In.t < In.dur && In.started)) return false;
  const g = G();
  if (!In.started) { // attend que les modèles 3D soient chargés (écran de chargement)
    const wait = !In.multi && g.cars.some(c => c.mesh && c.mesh.userData && c.mesh.userData.glbWait) && performance.now() - In.t0 < 30000;
    if (wait) return true; In.started = true; intro.classList.add('on'); requestAnimationFrame(() => intro.classList.add('bars'));
  }
  if (g.paused) return true;
  In.t += dt;
  for (const s of In.steps) if (!s.done && In.t >= s.at) { s.done = true; try { s.fn(); } catch (e) {} }
  if (In.t >= In.dur || (In.skipped && !In.multi)) { endIntro(); return false; }
  if (In.skipped && In.multi) return In.t < In.dur; // en ligne : le départ reste synchronisé avec les autres
  return true;
};
RPH.raceStart = () => {
  const g = G(); endIntro(true); if (!g || !g.player || window.__noIntro || !introOn()) return;
  const md = g.mode && (g.mode.id === 'libre' ? 'course' : g.mode.id); /*LIBRE-RP1*/ if (!ACC[md]) return;
  Object.assign(In, { on: true, t: 0, mode: md, multi: !!(g.net && g.net.active), skipped: false, started: false, t0: performance.now(), steps: [], blend: 0 });
  In.savedCam = g.camMode; g.camMode = 0; try { g.camReset(); } catch (e) {}
  document.body.classList.add('intro-on'); intro.style.setProperty('--a', ACC[md]); cnt.style.setProperty('--a', ACC[md]);
  intro.className = ''; intro.innerHTML = '<div class="lb t"></div><div class="lb b"></div>' + (In.multi ? '<div class="skip">Départ synchronisé avec les autres pilotes</div>' : '<div class="skip">Entrée ou clic : passer · <u id="inOff">ne plus afficher les intros</u></div>');
  BUILD[md](g);
  if (!In.multi) { intro.querySelector('.skip').onclick = e => { if (e.target.id === 'inOff') { store.set('ap_intro', 0); syncOpt(); } skipIntro(); }; }
};
function skipIntro() { if (!In.on) return; In.skipped = true; if (In.multi) { endIntro(); In.on = false; } }
function endIntro(silent) {
  const g = G();
  if (In.on && g && !silent) { In.from.copy(g.camera.position); const d = V(); g.camera.getWorldDirection(d); In.fromL.copy(g.camera.position).addScaledVector(d, 10); In.fromFov = g.camera.fov; In.blend = 0.7; In.blendT = 0.7; }
  if (In.on && g) { g.camMode = In.savedCam || 0; }
  In.on = false; if (silent) { In.blend = 0; In.started = false; In.t = In.dur = 0; }
  document.body.classList.remove('intro-on'); intro.classList.remove('bars');
  setTimeout(() => { if (!In.on) { intro.classList.remove('on'); intro.innerHTML = ''; } }, silent ? 0 : 500);
}
function introBlend(dt) { // fondu de la dernière vue de l'intro vers la caméra du jeu
  const g = G(), cam = g.camera; In.blend -= dt; const k = easeO(clamp(1 - In.blend / In.blendT, 0, 1));
  const tp = cam.position.clone(), d = V(); cam.getWorldDirection(d); const tl = tp.clone().addScaledVector(d, 10);
  cam.position.lerpVectors(In.from, tp, k); cam.lookAt(V().lerpVectors(In.fromL, tl, k));
}
function step(at, fn) { In.steps.push({ at, fn, done: false }); }
function show(sel, at, out) { step(at, () => { const e = intro.querySelector(sel); if (e) e.classList.add('in'); }); if (out != null) step(out, () => { const e = intro.querySelector(sel); if (e) e.classList.remove('in'); }); }
// plan de caméra : liste de [début, fin, fonction(u) → pose]
const _ip = V(), _il = V();
function introCam(dt) {
  if (!In.started) { const g = G(); const c = g.player; chasePose(c, 6.3, 2.2, _ip, _il); setCam(_ip, _il, 62); return; }
  let sh = In.shots.find(s => In.t >= s[0] && In.t < s[1]) || In.shots[In.shots.length - 1];
  const u = clamp((In.t - sh[0]) / (sh[1] - sh[0]), 0, 1); const r = sh[2](u, dt); setCam(r[0], r[1], r[2]);
}
function gridInfo(g) { // indices de piste du joueur, de la tête et de la queue de la grille
  const t = T(), cs = g.cars.filter(c => c.mesh); let lo = 1e9, hi = -1e9; const rel = i => { let d = i - g.player.ti; if (t.closed) { if (d > t.n / 2) d -= t.n; if (d < -t.n / 2) d += t.n; } return d; };
  for (const c of cs) { const d = rel(c.ti); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return { i0: g.player.ti, lo: g.player.ti + lo, hi: g.player.ti + hi, ds: t.len / t.n };
}
function endChase(c, u, a0, r0, h0) { // fin de plan : tourne autour de la voiture vers la position poursuite
  const yw = carYaw(c), k = ease(u), a = yw + Math.PI + lerp(a0, 0, k), r = lerp(r0, 6.3, k), h = lerp(h0, 2.2, k), p = c.mesh.position;
  _ip.set(p.x + Math.sin(a) * r, p.y + h, p.z + Math.cos(a) * r); above(_ip, 0.35);
  _il.set(p.x + Math.sin(yw) * 2.5 * k, p.y + lerp(0.6, 1.0, k), p.z + Math.cos(yw) * 2.5 * k); return [_ip, _il, lerp(50, 62, k)];
}
function burnout(c, dt, k) { // fumée des pneus arrière (intro drift)
  const g = G(); if (!g.emitSmoke || !c.mesh.userData.wheels) return; for (const w of [2, 3]) { if (Math.random() > dt * 22 * k) continue; c.mesh.userData.wheels[w].piv.getWorldPosition(_wp); const yw = carYaw(c); g.emitSmoke(_wp.x, _wp.y, _wp.z, -Math.sin(yw) * 2, -Math.cos(yw) * 2, 1.2, 2.2, 0.45); }
}
const BUILD = {
  course(g) {
    In.dur = 6.8; const c = g.player, gi = gridInfo(g), t = T(), n0 = 12 / gi.ds | 0;
    In.shots = [
      [0, 2.5, u => { const k = ease(u); const i = lerp(gi.hi + n0 + 6, gi.lo - 2, k); tPt(i, t.w * 0.85, lerp(11, 5, k), _ip); above(_ip, 2); tPt(i - lerp(-4, 6, k), 0, 0.6, _il); return [_ip, _il, 48]; }],
      [2.5, 4.5, u => { tPt(gi.hi + (24 - 4 * u) / gi.ds, -t.w * 0.08, 0.75, _ip); tPt(gi.lo, 0, 0.9, _il); _il.lerp(c.mesh.position, 0.5); return [_ip, _il, 26]; }],
      [4.5, 6.8, u => endChase(c, u, Math.PI * 0.55, 7.5, 1.1)]];
    const laps = t.closed ? (g.map.laps || 3) : 0, order = g.cars.slice().sort((a, b) => { const d = x => { let v = x.ti - gi.i0; if (t.closed && v < -t.n / 2) v += t.n; if (t.closed && v > t.n / 2) v -= t.n; return -v; }; return d(a) - d(b); });
    intro.insertAdjacentHTML('beforeend', `<div class="el lt"><div class="k">GRAND PRIX</div><div class="v"><b>${esc(g.map.name)}</b><span class="chip">${laps ? laps + ' tours' : 'Sprint'}</span><span class="chip">${(t.len / 1000).toFixed(1).replace('.', ',')} km</span><span class="chip">${surfFR(g.map.surface)}</span>${wxLabel() ? `<span class="chip">${esc(wxLabel())}</span>` : ''}</div></div>
      <div class="el grid"><h4>GRILLE DE DÉPART</h4>${order.map((x, k) => `<div class="${x.isPlayer ? 'me' : ''}"><em>P${k + 1}</em>${esc(carName(x, k))} · ${esc(x.spec.name)}</div>`).join('')}</div>`);
    show('.lt', 0.4, 6.0); show('.grid', 1.0, 6.0);
    intro.querySelectorAll('.grid div').forEach((d, k) => step(1.25 + k * 0.18, () => d.classList.add('in')));
  },
  touge(g) {
    In.dur = 6.8; const c = g.player, gi = gridInfo(g), t = T(), riv = g.cars.find(x => x !== c) || null;
    In.shots = [
      [0, 2.6, u => { const k = ease(u), i = gi.i0 + lerp(260, 40, k) / gi.ds; tPt(i, 0, lerp(46, 16, k), _ip); above(_ip, 8); tPt(i - 45 / gi.ds, 0, 0, _il); return [_ip, _il, 58]; }],
      [2.6, 4.7, u => { tPt(gi.hi + lerp(8, 10.5, u) / gi.ds, 0, 0.55, _ip); const p = riv ? riv.mesh.position.clone().lerp(c.mesh.position, 0.5) : c.mesh.position; _il.set(p.x, p.y + 0.7, p.z); return [_ip, _il, 40]; }],
      [4.7, 6.8, u => endChase(c, u, Math.PI * 0.5, 5.5, 0.7)]];
    const rn = riv ? carName(riv, 1) : 'Chrono', rs = riv ? riv.spec.name : 'Seul contre la montagne';
    intro.insertAdjacentHTML('beforeend', `<div class="el tg"><b>TOUGE</b><span>${esc(g.map.name.toUpperCase())} · ${(t.len / 1000).toFixed(1).replace('.', ',')} KM</span></div>
      <div class="el vs" style="opacity:1"><div class="l"><small>${g.cars.length > 2 ? 'TOI' : 'LE CHASSEUR'}</small><b>${esc(c.spec.name)}</b><span>Toi</span></div><div class="r"><small>${g.cars.length > 2 ? (g.cars.length - 1) + ' RIVAUX' : 'LA PROIE'}</small><b>${esc(rs)}</b><span>${esc(rn)}</span></div><div class="x">VS</div></div>`);
    show('.tg', 0.3, 6.2); show('.vs', 2.7, 4.6);
  },
  rallye(g) {
    In.dur = 7.2; const c = g.player, gi = gridInfo(g), t = T(), stg = (t.finishI - t.startI) * gi.ds;
    In.shots = [
      [0, 3.2, u => { const i = gi.i0 + lerp(30, 230, u) / gi.ds; tPt(i, 0, 24, _ip); above(_ip, 14); tPt(i + 55 / gi.ds, 0, 0, _il); return [_ip, _il, 60]; }],
      [3.2, 5.1, u => { tPt(gi.i0 + 4 / gi.ds, t.w / 2 + 2.6, 1.55, _ip); above(_ip, 1.2); _ip.x += Math.sin(In.t * 7) * 0.02; _ip.y += Math.sin(In.t * 5.3) * 0.02; _il.copy(c.mesh.position); _il.y += 0.6; return [_ip, _il, lerp(42, 34, u)]; }],
      [5.1, 7.2, u => endChase(c, u, -Math.PI * 0.35, 4.2, 0.6)]];
    const rec0 = g.sess && g.sess.best;
    intro.insertAdjacentHTML('beforeend', `<div class="el stage"><div class="hd"><span>ÉPREUVE SPÉCIALE</span><span>${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="es">ES 1</div><div class="nm">${esc(g.map.name)}</div><canvas width="640" height="200"></canvas>
      <div class="ft"><div><em>Distance</em>${(stg / 1000).toFixed(2).replace('.', ',')} km</div><div><em>Revêtement</em>${surfFR(g.map.surface)}</div><div><em>Conditions</em>${esc(wxLabel() || '–')}</div><div><em>Record</em>${rec0 ? fmt(rec0) : '–'}</div></div></div>`);
    show('.stage', 0.3, 6.6); const cv = intro.querySelector('.stage canvas');
    for (let k = 0; k <= 20; k++) step(0.5 + k * 0.1, () => drawTrace(cv, '#1b1b1b', k / 20, true));
  },
  chrono(g) {
    In.dur = 6.4; const c = g.player;
    In.shots = [
      [0, 3.0, u => { const yw = carYaw(c) + lerp(0.2, TAU + 0.6, ease(u)), p = c.mesh.position, r = lerp(5.6, 7.5, u); _ip.set(p.x + Math.sin(yw) * r, p.y + lerp(0.7, 1.6, u), p.z + Math.cos(yw) * r); above(_ip, 0.4); _il.set(p.x, p.y + 0.5, p.z); return [_ip, _il, 52]; }],
      [3.0, 4.5, u => { const p = c.mesh.position, yw = carYaw(c), h = lerp(9, 38, easeO(u)); _ip.set(p.x - Math.sin(yw) * 0.5, p.y + h, p.z - Math.cos(yw) * 0.5); _il.set(p.x + Math.sin(yw) * 0.2, p.y, p.z + Math.cos(yw) * 0.2); return [_ip, _il, 55]; }],
      [4.5, 6.4, u => { const k = ease(u), yw = carYaw(c), p = c.mesh.position; _ip.set(p.x - Math.sin(yw) * lerp(0.5, 6.3, k), p.y + lerp(38, 2.2, k), p.z - Math.cos(yw) * lerp(0.5, 6.3, k)); _il.set(p.x + Math.sin(yw) * 2.5 * k, p.y + k, p.z + Math.cos(yw) * 2.5 * k); return [_ip, _il, lerp(55, 62, k)]; }]];
    const best = g.sess && g.sess.best;
    intro.insertAdjacentHTML('beforeend', `<div class="el scan"></div><div class="el map"><canvas width="400" height="400"></canvas></div>
      <div class="el cl"><small>CONTRE-LA-MONTRE</small><b>${esc(g.map.name)}</b><span>${best ? 'Record à battre' : 'Aucun record : pose ton premier temps'}</span><div class="t">${best ? fmt(best) : '--:--,---'}</div><span>${esc(c.spec.name)}</span></div>`);
    show('.scan', 0.1, 4.6); show('.map', 0.4, 5.8); show('.cl', 0.8, 5.9); const cv = intro.querySelector('.map canvas');
    for (let k = 0; k <= 30; k++) step(0.5 + k * 0.08, () => drawTrace(cv, ACC.chrono, k / 30, true));
  },
  drift(g) {
    In.dur = 6.6; const c = g.player, best = g.sess && g.sess.best;
    In.shots = [
      [0, 2.3, (u, dt) => { burnout(c, dt, 1); carLocal(c, 2.1, 0.32, lerp(-3.4, -1.7, ease(u)), _ip); above(_ip, 0.12); carLocal(c, 0.55, 0.45, 1.4, _il); return [_ip, _il, 62]; }],
      [2.3, 4.3, (u, dt) => { burnout(c, dt, 0.6); carLocal(c, lerp(2.6, 2.0, u), 0.45, lerp(4.6, 3.8, u), _ip); above(_ip, 0.2); carLocal(c, 0, 0.55, 0, _il); return [_ip, _il, 64]; }],
      [4.3, 6.6, (u, dt) => { burnout(c, dt, 0.3 * (1 - u)); return endChase(c, u, -Math.PI * 0.8, 4.8, 0.9); }]];
    intro.insertAdjacentHTML('beforeend', `<div class="el goal">${esc(g.map.name.toUpperCase())} · ${best ? 'RECORD ' + Math.round(best).toLocaleString('fr-FR') + ' PTS' : 'AUCUN RECORD'}</div>
      <div class="el dr"><b>DRIFT</b><span>${esc(c.spec.name.toUpperCase())}</span></div><div class="el crit"><i>ANGLE</i><i>·</i><i>VITESSE</i><i>·</i><i>ENCHAÎNEMENT</i></div>`);
    show('.goal', 0.3, 6.0); show('.dr', 0.5, 4.2); show('.crit', 2.4, 6.0);
  }
};
addEventListener('pointerdown', e => { if (In.on && !In.multi && In.started && !(e.target.closest && e.target.closest('.skip'))) skipIntro(); }, true);

// ---- comptes à rebours propres à chaque mode
const C = { mode: '', shown: 0, last: null, hideT: 0 };
function cntHide() { cnt.classList.remove('on'); cnt.innerHTML = ''; C.mode = ''; C.last = null; }
RPH.count = cur => { // appelé à chaque changement de chiffre ; true = remplace l'affichage du jeu
  const g = G(), md = g.mode && (g.mode.id === 'libre' ? 'course' : g.mode.id); /*LIBRE-RP2*/ if (!ACC[md] || !introOn()) return false;
  if (C.mode !== md) { C.mode = md; cnt.innerHTML = md === 'course' ? '<div class="lights">' + '<span></span>'.repeat(5) + '</div>' : md === 'rallye' ? '<div class="clock"><small>DÉPART</small><b>00</b></div>' : ''; }
  cnt.classList.add('on'); C.last = cur;
  if (md === 'course') { if (cur <= 0) { cnt.querySelectorAll('.lights span').forEach(s => s.classList.remove('on')); C.hideT = performance.now() + 700; } return true; }
  if (md === 'rallye') { const b = cnt.querySelector('.clock'); b.classList.toggle('go', cur <= 0); b.querySelector('b').textContent = cur > 0 ? '0' + cur : 'GO'; if (cur <= 0) C.hideT = performance.now() + 900; return true; }
  const txt = cur > 0 ? String(cur) : 'GO';
  cnt.innerHTML = md === 'chrono' ? `<div class="chr">${cur > 0 ? '00:0' + cur : 'GO'}</div>` : md === 'drift' ? `<div class="neon">${txt}</div>` : `<div class="num${cur > 0 ? '' : ' go'}">${txt}</div>`;
  if (cur <= 0) C.hideT = performance.now() + 900; return true;
};
function countFrame() {
  const g = G(); if (!g) return;
  if (!C.mode) { if ((g.state === 'race') && g.cdT > 0 && !In.on && !(In.multi && In.t < In.dur && In.started) && g.cdT < 3.6) RPH.count(Math.ceil(g.cdT - 0.5)); if (!C.mode) return; }
  if (C.mode === 'course' && C.last > 0) { const cd = g.cdT, on = clamp(Math.floor((3.5 - cd) / 0.62) + 1, 0, 5); cnt.querySelectorAll('.lights span').forEach((s, k) => s.classList.toggle('on', k < on)); }
  if (C.hideT && performance.now() > C.hideT) { C.hideT = 0; cntHide(); }
}
// ---- option « Intro avant chaque course » (onglet Caméra des options)
function syncOpt() { const s = document.getElementById('oIntro'); if (s) s.value = introOn() ? '1' : '0'; }
(function addOpt() { const tab = document.getElementById('tabV'); if (!tab || document.getElementById('oIntro')) return;
  const l = el('label', { class: 'opt' }, 'Intro et départ animés<select id="oIntro"><option value="1">Oui</option><option value="0">Non</option></select>');
  const note = tab.querySelector('.note'); tab.insertBefore(l, note || null); syncOpt(); document.getElementById('oIntro').onchange = e => store.set('ap_intro', +e.target.value); })();
})();
