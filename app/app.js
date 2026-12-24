/* Steuerung: Mikrofon, Webcam, Maus, Tasten, Leerlauf-Bewegung und Aufnahme. */
(() => {
const { ss, clamp, mix } = rigMath, $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const rig = new Rig($('c'));
const say = t => { $('msg').textContent = t || ''; };

// ---------- Einstellungen ----------
const KEY = 'vtuber-einstellungen';
const cfg = Object.assign({ sens: 55, zoom: 100, posx: 0, posy: 0, move: 100, bg: 'green', mic: '' }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
for (const k of ['sens', 'zoom', 'posx', 'posy', 'move']) if (Q.has(k)) cfg[k] = +Q.get(k);
if (Q.has('obs')) { cfg.bg = 'none'; document.body.classList.add('hide'); }
if (Q.has('bg')) cfg.bg = Q.get('bg');
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} };
const BG = { none: ['Transparent', null], green: ['Grün', [0, 1, 0]], blue: ['Blau', [0, 0, 1]], night: ['Nacht', [.1, .07, .3]] };
function apply() {
  rig.view = { zoom: cfg.zoom / 100, x: cfg.posx / 100, y: cfg.posy / 100 };
  rig.bg = (BG[cfg.bg] || BG.green)[1];
  for (const k of ['sens', 'zoom', 'posx', 'posy', 'move']) $(k).value = cfg[k];
  for (const b of $('bgs').children) b.classList.toggle('on', b.dataset.k === cfg.bg);
  save();
}
for (const k in BG) { const b = document.createElement('button'); b.textContent = BG[k][0]; b.dataset.k = k; b.onclick = () => { cfg.bg = k; apply(); }; $('bgs').append(b); }
for (const k of ['sens', 'zoom', 'posx', 'posy', 'move']) $(k).oninput = e => { cfg[k] = +e.target.value; apply(); };
const FRAMES = { full: [100, 0, 0], bust: [175, -5, 72], face: [330, -12, 222] };
for (const b of document.querySelectorAll('[data-frame]')) b.onclick = () => { [cfg.zoom, cfg.posx, cfg.posy] = FRAMES[b.dataset.frame]; apply(); };
if (FRAMES[Q.get('bild')]) [cfg.zoom, cfg.posx, cfg.posy] = FRAMES[Q.get('bild')];

// ---------- Ausdrücke ----------
const EXPR = {
  neutral: ['Neutral', {}],
  froh: ['Froh', { smileEye: 1, open: .0, smile: .9, brow: .7, blush: .75 }],
  staunen: ['Staunen', { open: 1.45, brow: 1.1, mouth: .42, wide: -.7, smile: -.1 }],
  sauer: ['Sauer', { open: .72, brow: -.75, browTilt: 1, smile: -.75, ear: -.32 }],
  traurig: ['Traurig', { open: .68, brow: .5, browTilt: -1, smile: -.6, gazeY: .6, pitch: -.35, ear: -.42 }],
  zwinkern: ['Zwinkern', { wink: 1, smile: .8, brow: .4 }],
  verlegen: ['Verlegen', { open: .8, blush: 1, gazeX: -.9, gazeY: .35, yaw: -.25, pitch: -.15, smile: .2, brow: .4, ear: -.15 }]
};
let expr = 'neutral'; const ek = Object.keys(EXPR);
ek.forEach((k, i) => { const b = document.createElement('button'); b.textContent = `${EXPR[k][0]} (${i + 1})`; b.dataset.k = k; b.onclick = () => setExpr(k); $('expr').append(b); });
function setExpr(k) { expr = expr === k ? 'neutral' : k; for (const b of $('expr').children) b.classList.toggle('on', b.dataset.k === expr); }
setExpr('neutral'); for (const b of $('expr').children) b.classList.toggle('on', b.dataset.k === 'neutral');

let waveT = 0, earT = 0, earSide = 0;
const wave = () => { waveT = 2.4; }, twitch = () => { earT = .5; earSide = 2; };
$('wave').onclick = wave; $('ears').onclick = twitch;
const toggleUI = () => document.body.classList.toggle('hide');
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.tagName === 'SELECT') return;
  key(e.key.toLowerCase());
});
function key(k) {
  if (k === 'h') toggleUI(); else if (k === 'w') wave(); else if (k === 'e') twitch(); else if (ek[+k - 1]) setExpr(ek[+k - 1]);
}

// ---------- Nur im Windows-Programm: OBS und globale Tasten ----------
const PR = window.PROGRAMM; let sentAt = 0;
if (PR) {
  $('prog').hidden = false; PR.taste(key);
  $('obscopy').onclick = () => { PR.kopieren(); say('Adresse kopiert. In OBS: Quellen, +, Browser, dann bei URL einfügen.'); };
  const setG = on => PR.global(on).then(ok => { if (!ok) say('Manche Tasten benutzt schon ein anderes Programm.'); });
  $('glob').checked = !!cfg.glob; if (cfg.glob) setG(true);
  $('glob').onchange = e => { cfg.glob = e.target.checked; save(); setG(cfg.glob); };
}
function sendPose(now) {
  if (!PR || now - sentAt < 15) return; sentAt = now;
  const p = {}; for (const n in rig.p) p[n] = +rig.p[n].toFixed(4); PR.pose(JSON.stringify({ p, v: rig.view }));
}

// ---------- Ton und Lippenbewegung ----------
let ac, an, src, tb, fb, recDest, micStream; const lip = { o: 0, w: 0, level: 0, peak: .05 };
function audio() {
  if (!ac) { ac = new AudioContext(); an = ac.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .35; tb = new Float32Array(1024); fb = new Uint8Array(512); recDest = ac.createMediaStreamDestination(); }
  ac.resume(); return ac;
}
function connect(node, hear) { audio(); src?.disconnect(); src = node; node.connect(an); node.connect(recDest); if (hear) node.connect(ac.destination); }
const why = e => e?.name === 'NotAllowedError' ? (window.PROGRAMM ? 'Windows blockiert den Zugriff. Erlaube ihn unter Einstellungen, Datenschutz und Sicherheit, Mikrofon oder Kamera.' : 'Zugriff wurde abgelehnt. Klick links neben der Adresszeile und erlaube ihn.') : e?.name === 'NotFoundError' ? 'Kein passendes Gerät gefunden.' : e?.name === 'NotReadableError' ? 'Das Gerät wird gerade von einem anderen Programm benutzt.' : 'Hat nicht geklappt: ' + (e?.message || e);
async function startMic(id) {
  if (!navigator.mediaDevices) throw new Error('Diese Seite darf hier kein Mikrofon benutzen. Öffne sie in Chrome oder Edge.');
  micStream?.getTracks().forEach(t => t.stop());
  const opt = { echoCancellation: false, noiseSuppression: true, autoGainControl: true };
  try { micStream = await navigator.mediaDevices.getUserMedia({ audio: id ? { ...opt, deviceId: { exact: id } } : opt }); }
  catch (e) { if (!id) throw e; micStream = await navigator.mediaDevices.getUserMedia({ audio: opt }); }
  connect(audio().createMediaStreamSource(micStream), false);
  const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'), cur = micStream.getAudioTracks()[0].getSettings().deviceId;
  $('micsel').replaceChildren(...list.map(d => Object.assign(document.createElement('option'), { value: d.deviceId, textContent: d.label || 'Mikrofon', selected: d.deviceId === cur })));
  $('micsel').hidden = list.length < 2; $('mic').textContent = 'Mikrofon läuft (stoppen)'; $('mic').classList.add('on'); say('');
}
function stopMic() { micStream?.getTracks().forEach(t => t.stop()); micStream = null; src?.disconnect(); src = null; $('mic').textContent = 'Mikrofon starten'; $('mic').classList.remove('on'); }
$('mic').onclick = () => micStream ? stopMic() : startMic(cfg.mic).catch(e => say(why(e)));
$('micsel').onchange = e => { cfg.mic = e.target.value; save(); startMic(cfg.mic).catch(e => say(why(e))); };
function listen(dt) {
  let o = 0, w = 0, lvl = 0;
  if (src) {
    an.getFloatTimeDomainData(tb); let s = 0; for (const v of tb) s += v * v; const rms = Math.sqrt(s / tb.length);
    lvl = clamp((20 * Math.log10(rms + 1e-6) + 62) / 50, 0, 1);
    lip.peak = Math.max(.35, lip.peak - dt * .03, lvl);
    const gate = mix(.72, .12, cfg.sens / 100);
    o = clamp((lvl - gate) / Math.max(.12, (lip.peak - gate) * .85), 0, 1); o = Math.pow(o, .9);
    if (o > .03) { // Klangfarbe: helle Vokale (I, E) breit, dunkle (O, U) rund
      an.getByteFrequencyData(fb); const hz = ac.sampleRate / an.fftSize, band = (a, b) => { let t = 0, n = 0; for (let i = Math.ceil(a / hz); i < b / hz; i++) { t += fb[i]; n++; } return t / Math.max(1, n); };
      const lo = band(250, 650), mid = band(700, 1300), hi = band(1800, 3200), sum = lo + mid + hi + 1;
      w = clamp((hi - lo * .62) / sum * 3.2, -1, 1); if (mid > lo * .95) o = Math.min(1, o * 1.15);
    }
  }
  if (window.VT?.drive) { o = VT.drive.o; w = VT.drive.w; }
  lip.level = lvl; const up = o > lip.o; lip.o += (o - lip.o) * (1 - Math.exp(-dt * (up ? 32 : 17))); lip.w += (w - lip.w) * (1 - Math.exp(-dt * 12));
  if (!src && lip.o < .004) lip.o = 0;
  $('vu').firstElementChild.style.width = lvl * 100 + '%';
}

// ---------- Webcam ----------
let lm, camOn = false, camStream, lastV = -1; const tr = { on: false, yaw: 0, pitch: 0, roll: 0, b: {}, seen: 0, zero: [0, 0, 0] };
const script = s => new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => no(new Error('Datei fehlt: ' + s)); document.head.append(e); });
const bytes = async b64 => new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer());
async function startCam() {
  if (!navigator.mediaDevices) throw new Error('Diese Seite darf hier keine Webcam benutzen. Öffne sie in Chrome oder Edge.');
  say('Webcam wird gestartet …');
  camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: 30 } });
  $('cam').srcObject = camStream; await $('cam').play();
  if (!lm) {
    say('Gesichtserkennung wird geladen …');
    if (!window.MPV) await script('tracking.js');
    const url = (d, t) => URL.createObjectURL(new Blob([d], { type: t }));
    const files = { wasmLoaderPath: url(MPV.loader, 'text/javascript'), wasmBinaryPath: url(await bytes(MPV.wasm), 'application/wasm') }, model = await bytes(MPV.model);
    const make = delegate => MPV.api.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
    try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
    delete MPV.wasm; delete MPV.model;
  }
  camOn = true; $('camb').textContent = 'Webcam läuft (stoppen)'; $('camb').classList.add('on'); say('Schau gerade in die Kamera und klick „Geradeaus setzen“.');
}
function stopCam() { camOn = tr.on = false; camStream?.getTracks().forEach(t => t.stop()); $('camb').textContent = 'Webcam-Tracking starten'; $('camb').classList.remove('on'); say(''); }
$('camb').onclick = () => camOn ? stopCam() : startCam().catch(e => { camStream?.getTracks().forEach(t => t.stop()); say(why(e)); });
$('calib').onclick = () => { tr.zero = [tr.ry || 0, tr.rp || 0, tr.rr || 0]; say(''); };
function look(now) {
  const v = $('cam'); if (!camOn || v.currentTime === lastV || v.readyState < 2) return; lastV = v.currentTime;
  const r = lm.detectForVideo(v, now), mt = r.facialTransformationMatrixes?.[0]?.data, bs = r.faceBlendshapes?.[0]?.categories;
  if (!mt || !bs) { if (now - tr.seen > 700) tr.on = false; return; }
  tr.seen = now; tr.on = true; for (const c of bs) tr.b[c.categoryName] = c.score;
  tr.ry = Math.atan2(mt[8], mt[10]); tr.rp = Math.asin(clamp(-mt[9], -1, 1)); tr.rr = Math.atan2(mt[1], mt[5]);
  // gespiegelt wie ein Blick in den Spiegel
  tr.yaw = -(tr.ry - tr.zero[0]); tr.pitch = -(tr.rp - tr.zero[1]); tr.roll = tr.rr - tr.zero[2];
}

// ---------- Maus ----------
let mouseOn = false; const ms = { x: 0, y: 0 };
$('mouse').onclick = () => { mouseOn = !mouseOn; $('mouse').classList.toggle('on', mouseOn); };
addEventListener('pointermove', e => { ms.x = e.clientX / innerWidth * 2 - 1; ms.y = e.clientY / innerHeight * 2 - 1; });

// ---------- Bewegung ----------
const spring = (k, d) => { let x = 0, v = 0; return (t, dt) => { for (let i = 0; i < 4; i++) { const h = dt / 4; v += ((t - x) * k - v * d) * h; x += v * h; } return x; }; };
const sYaw = spring(70, 13), sPitch = spring(70, 13), sRoll = spring(60, 12), sLean = spring(26, 8.5), sHair = spring(95, 7), sRing = spring(60, 3.4), sArm = spring(60, 10), sWrist = spring(110, 10), sEL = spring(260, 17), sER = spring(260, 17), sBob = spring(120, 14);
const fl = {}; const follow = (k, t, dt, sp) => fl[k] = (fl[k] ?? t) + (t - (fl[k] ?? t)) * (1 - Math.exp(-dt * sp));
let T = 0, blinkAt = 2, blinkT = 9, sacAt = 1, sac = [0, 0], earAt = 5, wander = [0, 0, 0], wanderAt = 0, nod = 0, wasOpen = false, prevHead = 0, talk = 0;
const R = (a, b) => a + Math.random() * (b - a), noise = (t, s) => Math.sin(t * .61 + s) * .5 + Math.sin(t * 1.07 + s * 2.3) * .3 + Math.sin(t * .29 + s * 4.1) * .4;
function step(dt) {
  T += dt; const p = rig.p, X = EXPR[expr][1], mv = cfg.move / 100, b = tr.b, tk = camOn && tr.on;
  listen(dt);
  const cam = tk ? { o: clamp((b.jawOpen - .04) * 2.1, 0, 1), w: clamp((b.mouthStretchLeft + b.mouthStretchRight) * .6 + (b.mouthSmileLeft + b.mouthSmileRight) * .3 - b.mouthPucker * 1.1 - b.mouthFunnel, -1, 1), s: clamp((b.mouthSmileLeft + b.mouthSmileRight) * .75 - (b.mouthFrownLeft + b.mouthFrownRight) * .8, -1, 1) } : null;
  let mo = cam ? Math.max(cam.o, src ? lip.o * .55 : 0) : lip.o;
  // beim Sprechen: Kopf nickt mit
  talk = mix(talk, mo > .12 ? 1 : 0, 1 - Math.exp(-dt * 2.5));
  if (mo > .5 && !wasOpen) nod = R(.5, 1); wasOpen = mo > .35; nod *= Math.exp(-dt * 6);
  if (T > wanderAt) { wanderAt = T + (talk > .4 ? R(.8, 2.2) : R(2.5, 5.5)); wander = [R(-.42, .42), R(-.25, .25), R(-.055, .055)]; }
  let ty, tp, trl, gx, gy;
  if (tk) { ty = tr.yaw * 2.1; tp = tr.pitch * 2.1; trl = tr.roll * .75; gx = -((b.eyeLookOutLeft + b.eyeLookInRight) - (b.eyeLookInLeft + b.eyeLookOutRight)) * .9; gy = ((b.eyeLookDownLeft + b.eyeLookDownRight) - (b.eyeLookUpLeft + b.eyeLookUpRight)) * .8 - .1; }
  else if (mouseOn) { ty = ms.x; tp = -ms.y; trl = ms.x * .07; gx = ms.x; gy = ms.y; }
  else {
    ty = (wander[0] + noise(T, 1) * .12) * mv; tp = (wander[1] + noise(T, 5) * .1) * mv; trl = (wander[2] + noise(T, 9) * .012) * mv;
    if (T > sacAt) { sacAt = T + R(.7, 3.2); sac = Math.random() < .55 ? [0, 0] : [R(-.7, .6), R(-.4, .35)]; } gx = sac[0]; gy = sac[1];
  }
  ty += X.yaw || 0; tp += (X.pitch || 0) - nod * .35 * mv; gx += X.gazeX || 0; gy += X.gazeY || 0;
  p.yaw = sYaw(clamp(ty, -1.15, 1.15), dt); p.pitch = sPitch(clamp(tp, -1.1, 1.1), dt); p.roll = sRoll(clamp(trl, -.2, .2), dt);
  p.lean = sLean(clamp(p.yaw * .45 + p.roll * 3 + noise(T, 3) * .16 * mv, -1, 1), dt);
  p.breath = Math.sin(T * 1.75) * .8 * Math.min(1, mv + .3); p.bob = sBob(-nod * 7 * mv, dt);
  // Augen
  if (T > blinkAt) { blinkT = 0; blinkAt = T + (Math.random() < .16 ? .28 : R(1.8, 5.2)); } blinkT += dt;
  const bl = blinkT < .07 ? 1 - blinkT / .07 : blinkT < .11 ? 0 : clamp((blinkT - .11) / .13, 0, 1);
  const eo = X.open ?? 1; let oL = eo, oR = eo;
  if (tk) { const e = v => 1 - ss(.22, .6, v); let l = e(b.eyeBlinkLeft), r = e(b.eyeBlinkRight); if (Math.abs(l - r) < .45) l = r = (l + r) / 2; const wd = ((b.eyeWideLeft || 0) + (b.eyeWideRight || 0)) * .5; oL = Math.min(eo, l) + (eo >= 1 ? wd * l : 0); oR = Math.min(eo, r) + (eo >= 1 ? wd * r : 0); }
  else { oL *= bl; oR *= bl; }
  if (X.wink) oR = 0;
  const lively = expr === 'neutral' ? mo * .05 : 0;
  p.openL = follow('oL', oL + lively, dt, 40); p.openR = follow('oR', oR + lively, dt, 40); p.smileEye = follow('se', X.wink ? 1 : X.smileEye || 0, dt, 14);
  if (X.wink) p.smileEye = 1;
  p.gazeX = follow('gx', clamp(gx, -1.15, .75), dt, 22); p.gazeY = follow('gy', clamp(gy, -.8, 1), dt, 22);
  p.brow = follow('br', (X.brow || 0) + (tk ? (b.browInnerUp || 0) * 1.1 - ((b.browDownLeft || 0) + (b.browDownRight || 0)) * .6 : talk * .15 + nod * .5), dt, 14); p.browTilt = follow('bt', X.browTilt || 0, dt, 14);
  p.mouth = Math.max(mo, follow('xm', (X.mouth || 0) * (mo > .1 ? .3 : 1), dt, 14)); p.wide = follow('wi', (cam ? cam.w : lip.w) * .9 + (X.wide || 0), dt, 18);
  p.smile = follow('sm', clamp((X.smile || 0) + (cam ? cam.s : 0), -1, 1), dt, 14); p.blush = follow('bu', X.blush || 0, dt, 6);
  // Haare, Ohrringe und Ohren reagieren auf die Kopfbewegung
  const head = p.yaw * 26 + p.lean * 40 + p.roll * 240, hv = clamp((head - prevHead) / Math.max(dt, .004), -260, 260); prevHead = head;
  p.hair = clamp(sHair(-hv * .17 - p.roll * 45, dt), -26, 26); p.ring = clamp(sRing(-hv * .16 - p.roll * 110, dt), -24, 24);
  if (T > earAt) { earAt = T + R(3, 9); earT = .32; earSide = Math.random() < .3 ? 2 : Math.random() < .5 ? 0 : 1; } earT -= dt;
  const tw = earT > 0 ? Math.sin(earT * 34) * .24 : 0, er = X.ear || 0;
  p.earL = sEL(er * 1 + (earSide !== 1 ? tw : 0) - p.brow * .05 + p.pitch * .05, dt); p.earR = sER(-er * 1 - (earSide !== 0 ? tw : 0) + p.brow * .05 - p.pitch * .05, dt);
  // Arm
  waveT -= dt; const wv = waveT > 0 ? Math.min(1, waveT * 3) : 0;
  p.arm = sArm(wv * .3 + noise(T, 7) * .022 * mv + nod * .05 * mv + p.lean * .03, dt); p.wrist = sWrist(wv * (.1 + Math.sin(T * 13) * .3) + noise(T, 12) * .035 * mv + nod * .1 * mv, dt);
}
function size() { const d = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (!recording && (rig.canvas.width !== w || rig.canvas.height !== h)) { rig.canvas.width = w; rig.canvas.height = h; } }

// ---------- Aufnahme ----------
let recording = null, media;
$('file').onchange = e => {
  const f = e.target.files[0]; if (!f) return; stopMic();
  if (!media) { media = new Audio(); connect(audio().createMediaElementSource(media), true); media.node = src; } else connect(media.node, true);
  media.src = URL.createObjectURL(f); media.onended = () => recording?.stop(); media.onerror = () => say('Diese Datei kann der Browser nicht abspielen. Nimm MP3 oder WAV.');
  say('Datei geladen. „Aufnahme starten“ spielt sie ab und nimmt auf.');
};
$('rec').onclick = () => {
  if (recording) return recording.stop();
  audio(); const st = new MediaStream([...rig.canvas.captureStream(30).getVideoTracks(), ...recDest.stream.getAudioTracks()]);
  const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
  const parts = [], r = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 12e6 });
  r.ondataavailable = e => e.data.size && parts.push(e.data);
  r.onstop = () => { recording = null; media?.pause(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type })); a.download = type.includes('mp4') ? 'avatar.mp4' : 'avatar.webm'; a.click(); $('rec').textContent = 'Aufnahme starten'; $('rec').classList.remove('on'); say('Video gespeichert (Ordner „Downloads“).'); };
  r.start(1000); recording = r; $('rec').textContent = 'Aufnahme beenden'; $('rec').classList.add('on'); say('Aufnahme läuft …');
  if (media?.src && src === media.node) { media.currentTime = 0; media.play(); }
};

// ---------- Start ----------
let last = 0, manual = false;
function frame(now) {
  requestAnimationFrame(frame); if (manual) return;
  const dt = clamp((now - last) / 1000, .001, .05); last = now; size();
  try { look(now); } catch (e) { stopCam(); say(why(e)); }
  step(dt); rig.render(); sendPose(now);
}
rig.load(FIGUR).then(() => {
  apply(); size(); requestAnimationFrame(frame);
  window.VT = { rig, step, lip, setExpr, wave, cfg, apply, tr, manual: v => { manual = v; }, get T() { return T; } };
  if (Q.has('obs') || Q.has('mikro')) startMic(cfg.mic).catch(e => { if (!Q.has('obs')) say(why(e)); });
  if (Q.has('webcam')) startCam().catch(e => say(why(e)));
}).catch(e => say('Die Figur konnte nicht geladen werden: ' + e.message));
})();
