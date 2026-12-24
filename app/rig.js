/* Rig: verformt die Ebenen der Figur per WebGL. Alle Koordinaten in Bildpunkten der Vorlage (2160 x 3000). */
(() => {
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
// Kurve durch Stützpunkte (stückweise linear, danach geglättet abgetastet)
function curve(pts) {
  const raw = x => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
    return pts[pts.length - 1][1];
  };
  return x => (raw(x - 7) + 2 * raw(x - 3) + 2 * raw(x) + 2 * raw(x + 3) + raw(x + 7)) / 8;
}
// U = Unterkante des oberen Wimpernkranzes (offen), C = geschlossen, S = geschlossen lachend (^)
const EYES = [
  { x0: 1076, x1: 1202,
    U: curve([[1078, 702], [1089, 698], [1105, 691], [1118, 689], [1135, 692], [1160, 700], [1180, 711], [1198, 721]]),
    C: curve([[1078, 712], [1095, 729], [1115, 742], [1140, 750], [1165, 750], [1185, 742], [1200, 730]]),
    S: curve([[1078, 742], [1090, 727], [1108, 714], [1130, 708], [1155, 712], [1178, 725], [1200, 745]]) },
  { x0: 1292, x1: 1448,
    U: curve([[1296, 712], [1306, 709], [1320, 690], [1335, 675], [1350, 663], [1362, 656], [1383, 648], [1400, 643], [1425, 641], [1447, 641]]),
    C: curve([[1296, 707], [1310, 713], [1330, 723], [1355, 730], [1385, 731], [1412, 725], [1434, 712], [1447, 700]]),
    S: curve([[1296, 728], [1310, 711], [1330, 697], [1355, 687], [1385, 683], [1412, 688], [1434, 700], [1447, 714]]) }
];
const jawL = curve([[600, 1040], [740, 1070], [850, 1125], [908, 1200], [950, 1285], [1060, 1330]]);
const jawR = curve([[700, 1452], [850, 1450], [880, 1420], [920, 1380], [950, 1345], [1060, 1330]]);
const NECK = [1390, 985];

const VS = `attribute vec2 p,t;uniform vec4 v;varying vec2 u;void main(){u=t;gl_Position=vec4(p.x*v.x+v.z,p.y*v.y+v.w,0.,1.);}`;
const FS = `precision mediump float;varying vec2 u;uniform sampler2D a;uniform float o;void main(){gl_FragColor=texture2D(a,u)*o;}`;
const FE = `precision mediump float;varying vec2 u;uniform sampler2D a,b;uniform vec2 d;uniform float o;
void main(){vec4 s=texture2D(a,u);vec4 i=texture2D(b,u-d);gl_FragColor=(i*s.a+s*(1.-i.a))*o;}`;

class Rig {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 wird von diesem Browser nicht unterstützt.');
    const prog = fs => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
        const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p, sh);
      }
      gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 't'); gl.linkProgram(p);
      const u = {}; for (const n of ['v', 'a', 'b', 'o', 'd']) u[n] = gl.getUniformLocation(p, n);
      return { p, u };
    };
    this.plain = prog(FS); this.eyeP = prog(FE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    this.view = { zoom: 1, x: 0, y: 0 };
    this.bg = null;
    this.p = Rig.neutral();
  }
  static neutral() {
    return { yaw: 0, pitch: 0, roll: 0, lean: 0, breath: 0, bob: 0, openL: 1, openR: 1, smileEye: 0, gazeX: 0, gazeY: 0,
      brow: 0, browTilt: 0, mouth: 0, wide: 0, smile: 0, blush: 0, earL: 0, earR: 0, hair: 0, ring: 0, arm: 0, wrist: 0 };
  }
  async load(fig) {
    this.tex = {}; this.fig = fig;
    for (const n in fig) {
      const im = new Image(); im.src = fig[n].src; await im.decode();
      this.tex[n] = this.makeTex(im);
    }
    this.mouthC = Object.assign(document.createElement('canvas'), { width: 320, height: 256 });
    this.blushC = Object.assign(document.createElement('canvas'), { width: 256, height: 128 });
    this.drawBlush(); this.drawMouth(this.p);
    this.tex.mouth = this.makeTex(this.mouthC); this.tex.blush = this.makeTex(this.blushC);
    const F = fig;
    this.m = {
      body: this.grid(F.body, 38), head: this.grid(F.head, 20), face: this.grid(F.eye, 5),
      eyes: this.grid(F.eye, 20),
      mouth: this.grid({ x: 1221, y: 808, w: 160, h: 128 }, 32),
      blushL: this.grid({ x: 1108, y: 775, w: 92, h: 46 }, 23), blushR: this.grid({ x: 1330, y: 752, w: 100, h: 50 }, 25),
      lid0: this.lid(0), lid1: this.lid(1)
    };
  }
  makeTex(src) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); this.upload(src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  upload(src) {
    const gl = this.gl; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
  }
  mesh(rest, uv, idx) {
    const gl = this.gl, m = { rest, n: idx.length, out: new Float32Array(rest.length), vb: gl.createBuffer(), tb: gl.createBuffer(), ib: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, m.tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return m;
  }
  grid(r, step) {
    const nx = Math.ceil(r.w / step), ny = Math.ceil(r.h / step), P = [], T = [], I = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { P.push(r.x + r.w * i / nx, r.y + r.h * j / ny); T.push(i / nx, j / ny); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    return this.mesh(new Float32Array(P), T, I);
  }
  lid(k) { // Hautstreifen, der als Lid über das Auge gezogen wird (Textur: Gesicht ohne Augen)
    const e = EYES[k], N = 40, P = [], I = [];
    for (let i = 0; i <= N; i++) { const x = mix(e.x0, e.x1, i / N); P.push(x, 0, x, 1); if (i < N) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const m = this.mesh(new Float32Array(P), new Array(P.length).fill(0), I); m.uv = new Float32Array(P.length); return m;
  }
  // ---------- Verformungen ----------
  bodyPt(x, y, p) {
    const breath = p.breath;
    // linker Bildarm: Unterarm um den Ellbogen, Hand um das Handgelenk
    if (x < 860 && y > 1380 && y < 2090) {
      const hip = 1 - ss(1960, 2080, y);
      const w2 = (1 - ss(430, 600, x)) * hip, w1 = (1 - ss(610, 850, x)) * hip;
      if (w2 > 0) { const a = p.wrist * w2, c = Math.cos(a), s = Math.sin(a), dx = x - 555, dy = y - 1720; x = 555 + dx * c - dy * s; y = 1720 + dx * s + dy * c; }
      if (w1 > 0) { const a = p.arm * w1, c = Math.cos(a), s = Math.sin(a), dx = x - 815, dy = y - 1850; x = 815 + dx * c - dy * s; y = 1850 + dx * s + dy * c; }
    }
    const up = 1 - ss(1500, 2350, y);
    x += (x - 1330) * breath * .007 * (1 - ss(1700, 2250, y)) * ss(1000, 1200, y);
    y -= breath * 7 * up;
    const t = clamp((2870 - y) / 1900, 0, 1.3);
    x += p.lean * 62 * Math.pow(t, 1.5); y += Math.abs(p.lean) * 8 * t + p.bob * up;
    return [x, y];
  }
  headPt(x, y, p) {
    const x0 = x, y0 = y;
    // Katzenohren
    let s = (x0 - 1025) * -.832 + (y0 - 390) * -.555;
    if (s > 0 && x0 < 1090) { const a = p.earL * ss(0, 90, s), dx = x - 1015, dy = y - 385, c = Math.cos(a), n = Math.sin(a); x = 1015 + dx * c - dy * n; y = 385 + dx * n + dy * c; }
    s = (x0 - 1427) * .42 + (y0 - 283) * -.907;
    if (s > 0 && x0 > 1300) { const a = p.earR * ss(0, 90, s), dx = x - 1430, dy = y - 285, c = Math.cos(a), n = Math.sin(a); x = 1430 + dx * c - dy * n; y = 285 + dx * n + dy * c; }
    // Haarspitzen und Ohrringe schwingen nach
    if (y0 > 420) {
      const jl = jawL(y0), jr = jawR(y0);
      const wl = ss(600, 1010, y0) * (1 - ss(jl - 75, jl, x0));
      const wr = ss(790, 1005, y0) * ss(jr, jr + 45, x0) * (1 - ss(1496, 1512, x0));
      const we = ss(745, 915, y0) * ss(1494, 1512, x0) * (1 - ss(1580, 1600, x0));
      const wb = ss(430, 640, y0) * ss(1545, 1640, x0);
      const wL = ss(860, 990, y0) * ss(1100, 1125, x0) * (1 - ss(jl - 40, jl, x0));
      x += p.hair * (wl * 1.0 + wr * .75 + wb * .7) + p.ring * (we + wL * .45);
      y -= Math.abs(p.ring) * we * .12;
    }
    // Kinn beim Sprechen
    y += p.mouth * 9 * ss(866, 940, y0) * Math.exp(-(((x0 - 1305) / 105) ** 2)) * (1 - ss(975, 1010, y0));
    // Drehung mit Tiefenversatz
    const u = (x0 - 1285) / 330, v = (y0 - 660) / 390, z = Math.exp(-(u * u + v * v) * 1.15);
    x += p.yaw * (58 * z - 15); y += -p.pitch * (34 * z - 8);
    x += p.yaw * 6; y -= p.pitch * 5;
    // Neigung um den Hals, dann mit dem Körper mitgehen
    const c = Math.cos(p.roll), n = Math.sin(p.roll), dx = x - NECK[0], dy = y - NECK[1];
    return [NECK[0] + dx * c - dy * n + this.nk[0], NECK[1] + dx * n + dy * c + this.nk[1]];
  }
  lidY(k, x, p) {
    const e = EYES[k], open = k ? p.openR : p.openL, U = e.U(x);
    if (open >= 1) return U - clamp(open - 1, 0, 1) * 22;
    return mix(U, mix(e.C(x), e.S(x), p.smileEye), 1 - open);
  }
  // ---------- Mund und Wangen ----------
  drawMouth(p) {
    const c = this.mouthC, g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.setTransform(2, 0, 0, 2, 160, 128); g.rotate(-.045);
    const o = clamp(p.mouth, 0, 1), s = clamp(p.smile, -1, 1), w = clamp(p.wide, -1, 1);
    const hw = 14.5 + o * 13 + w * (2 + 9 * o) + Math.max(0, s) * 9 + Math.min(0, s) * -2, cy = -s * 5 * (1 - .3 * o), h = 2.2 * (1 - Math.min(1, Math.abs(s) * 1.6)) + o * (36 - w * 8);
    const dark = '#5a0f28';
    g.lineCap = g.lineJoin = 'round';
    const top = s * 4.5 - o * 3, path = () => {
      g.beginPath(); g.moveTo(-hw, cy); g.bezierCurveTo(-hw * .5, top - 1, hw * .5, top - 1, hw, cy - 1);
      g.bezierCurveTo(hw * mix(.95, .8, o), cy + (h + top) * 1.05 + o * 4, hw * .45, top + h * 1.28, 0, top + h * 1.28);
      g.bezierCurveTo(-hw * .45, top + h * 1.28, -hw * mix(.95, .8, o), cy + (h + top) * 1.05 + o * 4, -hw, cy); g.closePath();
    };
    if (h > .7) {
      path(); g.fillStyle = o < .06 ? '#f0668c' : '#8a1d3d'; g.fill();
      if (o >= .06) {
        g.save(); path(); g.clip();
        g.fillStyle = '#f4798f'; g.beginPath(); g.ellipse(0, top + h * 1.32, hw * .72, h * .55, 0, 0, 7); g.fill();
        if (o > .22) { g.fillStyle = '#fff6f4'; g.beginPath(); g.ellipse(0, top - 1.5, hw * .82, 1.5 + 5.5 * ss(.22, .7, o), 0, 0, 7); g.fill(); }
        g.restore();
      }
    }
    g.strokeStyle = dark; g.lineWidth = mix(1.5, 2.6, Math.max(ss(0, .3, o), Math.min(1, Math.abs(s))));
    if (o > .05) { path(); g.stroke(); }
    else { g.beginPath(); g.moveTo(-hw, cy); g.bezierCurveTo(-hw * .5, top - 1, hw * .5, top - 1, hw, cy - 1); g.stroke(); }
    // kleiner Eckzahn beim Lachen
    if (s > .3 && o > .12) { g.fillStyle = '#fff'; g.strokeStyle = dark; g.lineWidth = 1; g.beginPath(); g.moveTo(hw * .42, top); g.lineTo(hw * .56, top + 7.5); g.lineTo(hw * .7, top + .6); g.fill(); g.stroke(); }
  }
  drawBlush() {
    const g = this.blushC.getContext('2d'); g.save(); g.translate(128, 64); g.scale(1, .5);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 124); r.addColorStop(0, 'rgba(255,90,130,.62)'); r.addColorStop(.5, 'rgba(255,100,135,.36)'); r.addColorStop(1, 'rgba(255,110,140,0)');
    g.fillStyle = r; g.fillRect(-128, -128, 256, 256); g.restore();
    g.strokeStyle = 'rgba(214,40,90,.6)'; g.lineWidth = 4; g.lineCap = 'round';
    for (const x of [88, 118, 148]) { g.beginPath(); g.moveTo(x + 11, 50); g.lineTo(x - 5, 78); g.stroke(); }
  }
  // ---------- Zeichnen ----------
  put(m, f) { const r = m.rest, o = m.out; for (let i = 0; i < r.length; i += 2) { const q = f(r[i], r[i + 1], i); o[i] = q[0]; o[i + 1] = q[1]; } }
  draw(m, P, tex, o = 1, extra) {
    const gl = this.gl; gl.useProgram(P.p); gl.uniform4fv(P.u.v, this.vm); gl.uniform1f(P.u.o, o);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P.u.a, 0); if (extra) extra(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, m.out, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.tb); if (m.uv) gl.bufferData(gl.ARRAY_BUFFER, m.uv, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  }
  render() {
    const gl = this.gl, p = this.p, W = this.canvas.width, H = this.canvas.height, M = this.m;
    gl.viewport(0, 0, W, H);
    const b = this.bg; if (b) gl.clearColor(b[0], b[1], b[2], 1); else gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // Zoom 1 = ganze Figur passt ins Fenster; Unterkante der Figur bleibt am Fensterrand
    const sc = Math.min(H / 2850, W / 2060) * this.view.zoom, cx = 1180, top = H - 2866 * sc + this.view.y * H, left = W / 2 - cx * sc + this.view.x * W;
    this.vm = [2 * sc / W, -2 * sc / H, 2 * left / W - 1, 1 - 2 * top / H];
    const n = this.bodyPt(NECK[0], NECK[1], p); this.nk = [n[0] - NECK[0], n[1] - NECK[1]];
    const hp = (x, y) => this.headPt(x, y, p);
    this.put(M.body, (x, y) => this.bodyPt(x, y, p)); this.draw(M.body, this.plain, this.tex.body);
    this.put(M.head, hp); this.draw(M.head, this.plain, this.tex.head);
    if (p.blush > .01) { this.put(M.blushL, hp); this.draw(M.blushL, this.plain, this.tex.blush, p.blush); this.put(M.blushR, hp); this.draw(M.blushR, this.plain, this.tex.blush, p.blush); }
    // Augen: Augapfel, Lid, Wimpern
    this.put(M.eyes, hp);
    const E = this.fig.eye, gx = p.gazeX * 11, gy = p.gazeY * 6;
    for (let k = 0; k < 2; k++) {
      const open = k ? p.openR : p.openL, a = ss(.04, .2, open);
      if (a > 0) {
        gl.enable(gl.SCISSOR_TEST); // Trennung über die Nase: links / rechts
        const q = this.headPt(1250, 730, p), X = (q[0] * sc + left); gl.scissor(k ? Math.round(X) : 0, 0, k ? W : Math.max(0, Math.round(X)), H);
        this.draw(M.eyes, this.eyeP, this.tex.eye, a, P => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex.iris); gl.uniform1i(P.u.b, 1); gl.uniform2f(P.u.d, gx / E.w, gy / E.h); });
        gl.disable(gl.SCISSOR_TEST);
      }
      if (open < .995) {
        const L = M['lid' + k], e = EYES[k], HF = this.fig.head;
        for (let i = 0; i < L.rest.length; i += 2) {
          const x = L.rest[i], u = e.U(x), y = L.rest[i + 1] ? Math.max(u - 6, this.lidY(k, x, p) - 3) : u - 24, q = hp(x, y);
          L.out[i] = q[0]; L.out[i + 1] = q[1]; L.uv[i] = (x - HF.x) / HF.w; L.uv[i + 1] = (y - HF.y) / HF.h;
        }
        this.draw(L, this.plain, this.tex.head);
      }
    }
    this.put(M.face, (x, y) => {
      const k = x > 1250 ? 1 : 0, e = EYES[k], c = clamp(1 - (k ? p.openR : p.openL), 0, 1), d = y - e.U(x), xx = clamp(x, e.x0, e.x1);
      return hp(x, this.lidY(k, xx, p) + (d < 0 ? d * (1 - .38 * c) : d * (1 - .93 * c)));
    });
    this.draw(M.face, this.plain, this.tex.lash);
    this.put(M.face, (x, y) => { const w = ss(1312, 1362, x); return hp(x, y - p.brow * 13 * w + p.browTilt * 11 * (1 - ss(1340, 1440, x)) * w); });
    this.draw(M.face, this.plain, this.tex.brow);
    this.drawMouth(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.mouth); this.upload(this.mouthC);
    // Mund als ganze Fläche mitbewegen, ohne Kinnverschiebung zu verdoppeln
    const q = { ...p, mouth: 0 }; this.put(M.mouth, (x, y) => this.headPt(x, y, q)); this.draw(M.mouth, this.plain, this.tex.mouth);
  }
}
window.Rig = Rig; window.rigMath = { ss, clamp, mix };
})();
