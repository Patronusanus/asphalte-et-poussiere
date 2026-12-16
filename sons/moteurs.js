// Asphalte & Poussière : jeux de sons réels (enregistrements Freesound CC0 / CC BY, voir sons/CREDITS.md).
// ENGINE_SETS : un enregistrement moteur par jeu ; idleF0 / idleRpm = fréquence détectée par tr/min (calibrage).
// CAR_SOUND : voiture -> jeu. Une voiture absente garde le son procédural (ex. rotatifs : aucun enregistrement libre trouvé).
window.ENGINE_SETS = {
 "v10_r8": {
  "file": "v10_r8.mp3",
  "grains": "v10_r8.json",
  "idleRpm": 900.0,
  "idleF0": 75.0
 },
 "v8_galaxie": {
  "file": "v8_galaxie.mp3",
  "grains": "v8_galaxie.json",
  "idleRpm": 900.0,
  "idleF0": 60.0
 },
 "flat6_911": {
  "file": "flat6_911.mp3",
  "grains": "flat6_911.json",
  "idleRpm": 900.0,
  "idleF0": 45.0
 },
 "boxer_wrx": {
  "file": "boxer_wrx.mp3",
  "grains": "boxer_wrx.json",
  "idleRpm": 900.0,
  "idleF0": 30.0
 },
 "v6_delorean": {
  "file": "v6_delorean.mp3",
  "grains": "v6_delorean.json",
  "idleRpm": 900.0,
  "idleF0": 45.0
 },
 "i6_supra": {
  "file": "i6_supra.mp3",
  "grains": "i6_supra.json",
  "idleRpm": 900.0,
  "idleF0": 45.0
 },
 "i6_m3": {
  "file": "i6_m3.mp3",
  "grains": "i6_m3.json",
  "idleRpm": 900.0,
  "idleF0": 45.0
 },
 "i4_190e": {
  "file": "i4_190e.mp3",
  "grains": "i4_190e.json",
  "idleRpm": 900.0,
  "idleF0": 15.0
 },
 "i4_honda": {
  "file": "i4_honda.mp3",
  "grains": "i4_honda.json",
  "idleRpm": 900.0,
  "idleF0": 30.0
 },
 "i4t_rallye": {
  "file": "i4t_rallye.mp3",
  "grains": "i4t_rallye.json",
  "idleRpm": 900.0,
  "idleF0": 30.0
 }
};
window.CAR_SOUND = {"r8lms": "v10_r8", "furia": "v10_r8", "hgt3": "v10_r8", "vortex": "v8_galaxie", "corvette": "v8_galaxie", "nova": "v8_galaxie", "lynx": "flat6_911", "cayman": "flat6_911", "impreza": "boxer_wrx", "stratos": "v6_delorean", "nsx": "v6_delorean", "strada": "v6_delorean", "hayate": "i6_supra", "chaser": "i6_supra", "r32": "i6_supra", "e36": "i6_m3", "quattro": "i6_m3", "mirage": "i4_190e", "lionne": "i4_190e", "r106": "i4_190e", "brisa": "i4_honda", "hachi": "i4_honda", "sora": "i4_honda", "tengu": "i4_honda", "eg6": "i4_honda", "db8": "i4_honda", "s2000": "i4_honda", "boreal": "i4t_rallye", "granit": "i4t_rallye", "sable": "i4t_rallye", "taiga": "i4t_rallye", "celica": "i4t_rallye", "kaze": "i4t_rallye", "s14": "i4t_rallye", "onesixty": "i4t_rallye", "s15": "i4t_rallye", "akuma": "i4t_rallye"};
window.SOUND_FX = {"pops": {"file": "pops.mp3", "big": [[0, 0.312], [0.372, 0.684], [0.744, 1.056], [1.116, 1.428], [1.488, 1.8], [1.86, 2.172], [2.232, 2.532], [2.592, 3.112], [3.172, 3.622], [3.682, 4.012], [4.072, 4.392]], "small": [[4.452, 4.572], [4.632, 4.752], [4.812, 4.932], [4.992, 5.142], [5.202, 5.352], [5.412, 5.562], [5.622, 5.772], [5.832, 5.982], [6.042, 6.192], [6.252, 6.402], [6.462, 6.612], [6.672, 6.822]], "s": [[0, 0.312], [0.372, 0.684], [0.744, 1.056], [1.116, 1.428], [1.488, 1.8], [1.86, 2.172], [2.232, 2.532], [2.592, 3.112], [3.172, 3.622], [3.682, 4.012], [4.072, 4.392], [4.452, 4.572], [4.632, 4.752], [4.812, 4.932], [4.992, 5.142], [5.202, 5.352], [5.412, 5.562], [5.622, 5.772], [5.832, 5.982], [6.042, 6.192], [6.252, 6.402], [6.462, 6.612], [6.672, 6.822]]}, "bov": {"file": "soupape.mp3", "s": [[0, 0.8]]}, "antilag": {"file": "antilag.mp3", "loop": [0.0, 9.45]}, "tyres": {"layers": {"glisse": {"file": "pneus_glisse.mp3", "gain": 1}, "derive": {"file": "pneus_derive.mp3", "gain": 1.1}, "patine": {"file": "pneus_patine.mp3", "gain": 0.9}, "bloque": {"file": "pneus_bloque.mp3", "gain": 1}}}, "gravel": {"file": "gravier.mp3", "loop": [0.0, 0.6]}};
