// ---------------------------------------------------------------------------
//  La Gioconda - su mano se despega del cuadro y levanta el dedo corazon
//  La mano 3D arranca justo encima de las manos pintadas (cols 45-100, filas
//  93-115 del cuadro), se separa del lienzo hacia el espectador y el dedo
//  corazon -el de en medio- es el que se estira hasta casi tocarnos.
//  Genera gioconda_anim.html  (ASCII animado, sin dependencias)
//  Uso:  node gen_anim.js [--frames 72] [--fps 24]
// ---------------------------------------------------------------------------
const fs = require('fs');
const DIR = 'C:\\Users\\chuchivic\\.cline\\data\\workspaces\\chat\\gioconda-ascii\\';

// ---------------- argumentos ----------------
const argv = process.argv.slice(2);
function argNum(name, def) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? parseFloat(argv[i + 1]) : def;
}
const FRAMES = argNum('frames', 72);
const FPS = argNum('fps', 24);
const AT = argNum('at', -1);          // --at N: revisar solo ese fotograma

// ---------------- 1. cuadro base: RGB real por celda ----------------
const raw = fs.readFileSync(DIR + 'gioconda_color.ans', 'utf8');
const re = /\x1b\[38;2;(\d+);(\d+);(\d+)m([\s\S])/g;
const lines = raw.split(/\r?\n/).filter(l => l.indexOf('\x1b[38;2;') >= 0);

const G = lines.map(line => {
  const cells = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(line)) !== null) cells.push([+m[1], +m[2], +m[3]]);
  return cells;
});
const ROWS = G.length;
const COLS = Math.min.apply(null, G.map(r => r.length));
const YMAX = 2 * ROWS / COLS;          // altura en unidades "de ancho"

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// luminancia + percentiles 2/98 (igual criterio que convert.ps1)
const L = [];
const hist = new Array(256).fill(0);
for (let y = 0; y < ROWS; y++) {
  const row = new Array(COLS);
  for (let x = 0; x < COLS; x++) {
    const c = G[y][x];
    const v = lumOf(c[0], c[1], c[2]);
    row[x] = v;
    hist[Math.min(255, Math.max(0, Math.round(v)))]++;
  }
  L.push(row);
}
const total = ROWS * COLS;
let acc = 0, LO = 0, HI = 255;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * 0.02) { LO = i; break; } }
acc = 0;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * 0.98) { HI = i; break; } }
if (HI <= LO) { LO = 0; HI = 255; }

// ---------------- rampa y gamma (identicos a convert.ps1) ----------------
const RAMP = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^. ';
const RN = RAMP.length - 1;
const GAMMA = 0.90;
const SPAN = HI - LO;

function toIdx(r, g, b) {
  let v = (lumOf(r, g, b) - LO) / SPAN;
  if (v < 0) v = 0; else if (v > 1) v = 1;
  v = Math.pow(v, GAMMA);
  let i = Math.round((1 - v) * RN);
  if (i < 0) i = 0; else if (i > RN) i = RN;
  return i;
}

// ---------------- 2. tono de piel tomado de la cara ----------------
// media de los pixeles "iluminados" de la mejilla/frente: asi la mano tiene
// exactamente la carne que Leonardo pinto, no un color inventado.
function sampleLit(x0, x1, y0, y1, pct) {
  const px = [], py = [], pl = [];
  for (let y = Math.round(y0 * ROWS); y < Math.round(y1 * ROWS); y++) {
    for (let x = Math.round(x0 * COLS); x < Math.round(x1 * COLS); x++) {
      const c = G[y][x];
      px.push(c[0]); py.push(c[1]); pl.push([c[2], lumOf(c[0], c[1], c[2])]);
    }
  }
  const sorted = pl.slice().sort((a, b) => a[1] - b[1]);
  const cut = sorted[Math.floor(sorted.length * pct)][1];
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < px.length; i++) {
    if (pl[i][1] < cut) continue;
    sr += px[i]; sg += py[i]; sb += pl[i][0]; n++;
  }
  return [sr / n, sg / n, sb / n];
}

// mano pintada (cols 51-85, filas 102-109 del cuadro) + un poco de cara: asi la
// carne de la mano 3D es exactamente la que Leonardo puso en el lienzo.
const S_HAND = sampleLit(0.30, 0.50, 0.80, 0.86, 0.55);
const S_FACE = sampleLit(0.40, 0.60, 0.17, 0.30, 0.30);
const SKIN = [
  0.80 * S_HAND[0] + 0.20 * S_FACE[0],
  0.80 * S_HAND[1] + 0.20 * S_FACE[1],
  0.80 * S_HAND[2] + 0.20 * S_FACE[2]
];
// quita un poco de saturacion (el barniz amarillea mucho el escaneo)
const grayOf = (c) => lumOf(c[0], c[1], c[2]);
{
  const gr = grayOf(SKIN), MIX = 0.12;
  SKIN[0] = SKIN[0] * (1 - MIX) + gr * MIX;
  SKIN[1] = SKIN[1] * (1 - MIX) + gr * MIX;
  SKIN[2] = SKIN[2] * (1 - MIX) + gr * MIX;
}
const SKIN_R = SKIN[0], SKIN_G = SKIN[1], SKIN_B = SKIN[2];


// ---------------- 3. linea de tiempo ----------------
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const easeOut = v => 1 - Math.pow(1 - v, 3);
const easeIn = v => v * v * v;
const easeIO = v => v * v * (3 - 2 * v);
const easeOutBack = v => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(v - 1, 3) + c1 * Math.pow(v - 1, 2);
};
const seg = (t, a, b) => clamp01((t - a) / (b - a));

function params(f) {
  const t = f / FRAMES;

  // la mano se despega de su propia mano pintada y sube hacia el pecho
  const up = easeOut(seg(t, 0.05, 0.32));
  const down = easeIn(seg(t, 0.90, 0.985));
  const rise = up * (1 - down);

  // fundido de entrada y de salida: la carne 3D "sale" de la carne pintada y se
  // vuelve a fundir con ella al final, asi el bucle no tiene ningun salto
  const fin = seg(t, 0.055, 0.145);
  const fout = 1 - seg(t, 0.945, 0.988);
  const alpha = (fin * fin * (3 - 2 * fin)) * (fout * fout * (3 - 2 * fout));

  // el dedo corazon empuja hacia el espectador y rebota al llegar
  const e0 = Math.max(0, easeOutBack(seg(t, 0.32, 0.60)));
  const ret = easeIn(seg(t, 0.84, 0.92));
  const ext = e0 * (1 - ret);

  // la mano se acerca un poco mas a la camara
  const push = easeIO(seg(t, 0.60, 0.72)) * (1 - easeIO(seg(t, 0.86, 0.94)));

  // muelle: la mano se asienta con un rebote amortiguado
  const ts = t - 0.32;
  const settle = ts > 0 ? 0.007 * Math.sin(ts * 22) * Math.exp(-ts * 7.5) : 0;

  // arranca sobre la mano pintada (cols 45-100, filas 93-115): la mano se
  // despega del lienzo sin despegarse del brazo, sube poco y viene hacia nosotros
  const cx = 0.415 + 0.030 * rise + 0.006 * Math.sin(t * 6.28318) * rise;
  const hy = 1.245 - 0.090 * rise + settle * rise + 0.004 * rise * Math.sin(t * 15.5);

  return { t, rise, alpha, ext, push, cx, hy };
}

// ---------------- 4. modelo 3D de la mano ----------------
// luz principal: arriba-izquierda, como la del cuadro. relleno frio por la
// derecha para que la mano se despegue del vestido oscuro.
const LX = -0.42, LY = -0.60, LZ = 0.68;
const FILL = 0.17;

// proporciones (unidades de ancho del cuadro). los dedos miden mas o menos lo
// que la palma; el corazon (longIdx, el de en medio) es el que se estira hacia
// el espectador mientras los otros se recogen un poco.
const G0 = {
  palmDx: 0.004, palmDy: 0.050, palmRx: 0.066, palmRy: 0.050,
  fingLen0: 0.098, fingLen1: 0.058,
  fingRad: 0.0140,
  longIdx: 1,
  fingers: [
    { kn: -0.056, fan: -0.26, len: 0.86, rad: 0.92 },   // indice
    { kn: -0.019, fan: -0.06, len: 1.00, rad: 1.00 },   // corazon
    { kn: 0.020, fan: 0.11, len: 0.95, rad: 0.99 },     // anular
    { kn: 0.056, fan: 0.34, len: 0.66, rad: 0.86 }      // menique
  ],
  foreRx0: 0.048, foreRx1: 0.038
};

// la mano crece al acercarse al espectador
const kOf = (P) => 1 + 0.45 * P.push;

// ---------------------------------------------------------------------------
//  Campo de la mano: silueta (distancia con signo) + altura (volumen).
//  Cada primitiva aporta sd<0 dentro y h=altura en su centro; la luz sale del
//  gradiente de h, asi el sombreado es continuo y no hay costuras ni aros.
// ---------------------------------------------------------------------------
const M_SKIN = 0, M_FING = 1, M_SLEEVE = 2, M_LONG = 3;
let SD = 1e9, HH = 0, CODE = M_SKIN, TT = 0, LASTPUSH = 0;

function shapeReset() { SD = 1e9; HH = 0; CODE = M_SKIN; TT = 0; }

// elipse (dorso, nudillos). tk = espesor relativo al radio menor
function addEllipse(X, Y, ex, ey, rx, ry, tk, code) {
  const dx = (X - ex) / rx, dy = (Y - ey) / ry;
  const rr2 = dx * dx + dy * dy;
  const sd = (Math.sqrt(rr2) - 1) * Math.min(rx, ry);
  if (sd < SD) SD = sd;
  if (rr2 >= 1) return false;
  const h = Math.min(rx, ry) * tk * Math.sqrt(1 - rr2);
  if (h <= HH) return false;
  HH = h; CODE = code; TT = Math.sqrt(rr2);
  return true;
}

// capsula de radio variable (falanges, pulgar, antebrazo)
function addCapsule(X, Y, ax, ay, bx, by, r0, r1, tk, code) {
  const vx = bx - ax, vy = by - ay;
  const wl2 = vx * vx + vy * vy;
  let tt = wl2 > 1e-12 ? ((X - ax) * vx + (Y - ay) * vy) / wl2 : 0;
  if (tt < 0) tt = 0; else if (tt > 1) tt = 1;
  const px = ax + vx * tt, py = ay + vy * tt;
  const dx = X - px, dy = Y - py;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const r = r0 + (r1 - r0) * tt;
  const sd = dist - r;
  if (sd < SD) SD = sd;
  if (sd >= 0) return false;
  const q = dist / r;
  const h = r * tk * Math.sqrt(Math.max(0, 1 - q * q));
  if (h <= HH) return false;
  HH = h; CODE = code; TT = tt;
  return true;
}

// color de la carne segun la normal que sale del gradiente de altura
let CR = 0, CG = 0, CB = 0, SLV = 1;
function shadeHand(gx, gy, code, tt) {
  const nl = Math.sqrt(gx * gx + gy * gy + 1);
  const nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;

  let lam = nx * LX + ny * LY + nz * LZ;
  if (lam < 0) lam = 0;
  const fill = FILL * (nx > 0 ? nx : 0);
  const diff = 0.32 + 0.60 * lam + fill + 0.10 * Math.pow(lam, 5);
  const spec = 0.36 * Math.pow(lam, 30);

  let br = SKIN_R, bg = SKIN_G, bb = SKIN_B;
  if (code === M_SLEEVE) {
    // la manga no pinta color propio: se oscurece la tela que ya hay debajo
    SLV = 0.34 + 0.92 * lam + 0.22 * (nx > 0 ? nx : 0) + 0.14 * Math.pow(lam, 6);
    CR = CG = CB = 0;
    return;
  }

  CR = br * diff + 238 * spec;
  CG = bg * diff + 230 * spec;
  CB = bb * diff + 206 * spec;

  if (code === M_FING || code === M_LONG) {
    // arrugas de las falanges y oclusion en la base
    let crease = 1;
    const d1 = Math.abs(tt - 0.40); if (d1 < 0.07) crease *= 1 - 0.17 * (1 - d1 / 0.07);
    const d2 = Math.abs(tt - 0.70); if (d2 < 0.06) crease *= 1 - 0.15 * (1 - d2 / 0.06);
    if (tt < 0.09) crease *= 0.88 + 0.12 * (tt / 0.09);
    CR *= crease; CG *= crease; CB *= crease;

    if (code === M_LONG) {
      // la punta se acerca: se encela un poco, como si saliera de la pantalla
      if (tt > 0.80) {
        const w = clamp01((tt - 0.80) / 0.20);
        const kk = 1 + 0.26 * LASTPUSH * w;
        CR *= kk; CG *= kk; CB *= kk;
      }
      // la una: mas clara, satinada y fria que la piel
      if (tt > 0.84) {
        const w = clamp01((tt - 0.84) / 0.16) * 0.32;
        CR = CR * (1 - w) + (226 * diff + 40 * spec) * w;
        CG = CG * (1 - w) + (196 * diff + 34 * spec) * w;
        CB = CB * (1 - w) + (158 * diff + 26 * spec) * w;
      }
    }
  }
}

// dedo de tres falanges: base (bx,by), apertura fan (dx por unidad de largo),
// curvado hacia el espectador. taper = radio de la punta respecto a la base.
function addFinger(X, Y, bx, by, fan, L, r, taper, bend, code) {
  const dl = Math.sqrt(fan * fan + 1);
  const ux = fan / dl, uy = -1 / dl;
  const l1 = L * 0.42, l2 = L * 0.33, l3 = L * 0.25;
  const m1x = bx + ux * l1, m1y = by + uy * l1;
  const m2x = m1x + ux * l2 * 1.06, m2y = m1y + uy * l2 + 0.14 * bend * l2;
  const m3x = m2x + ux * l3 * 1.14, m3y = m2y + uy * l3 + 0.30 * bend * l3;
  const rd = r * taper;
  const rA = r, rB = r + (rd - r) * 0.45, rC = r + (rd - r) * 0.78;
  const b1 = addCapsule(X, Y, bx, by, m1x, m1y, rA, rB, 1.05, code);
  const b2 = addCapsule(X, Y, m1x, m1y, m2x, m2y, rB, rC, 1.05, code);
  const b3 = addCapsule(X, Y, m2x, m2y, m3x, m3y, rC, rd, 1.05, code);
  if (b1) TT = TT * 0.42;
  else if (b2) TT = 0.42 + TT * 0.33;
  else if (b3) TT = 0.75 + TT * 0.25;
}

// ---------------------------------------------------------------------------
//  La mano en el instante P: deja el campo en SD/HH/CODE/TT.
// ---------------------------------------------------------------------------
function handField(X, Y, P) {
  shapeReset();

  const k = kOf(P);
  const psh = clamp01(P.push);
  const e = Math.max(0, P.ext);              // cuanto se ha levantado el corazon
  LASTPUSH = psh;

  const hy = P.hy;                          // linea de los nudillos
  const pxc = P.cx + G0.palmDx * k;         // centro del puño
  const pyc = hy + G0.palmDy * k;
  const prx = G0.palmRx * k;
  const pry = G0.palmRy * k;

  // ---- antebrazo: muñeca corta y gruesa, y manga de tela hacia abajo ----
  {
    const wx = pxc - 0.008 * k, wy = pyc + pry * 0.66;
    const ex = pxc - 0.150 * k, ey = YMAX + 0.14;
    const mx = wx + (ex - wx) * 0.17, my = wy + (ey - wy) * 0.17;
    addCapsule(X, Y, wx, wy, mx, my, 0.044 * k, 0.051 * k, 1.15, M_SKIN);
    addCapsule(X, Y, mx, my - 0.008, ex, ey, 0.057 * k, 0.062 * k, 1.20, M_SLEEVE);
  }

  // ---- el dorso de la mano: plano y ancho, con la eminencia del pulgar ----
  addEllipse(X, Y, pxc, pyc, prx, pry, 0.44, M_SKIN);
  addEllipse(X, Y, pxc - 0.030 * k, pyc + 0.014 * k, 0.046 * k, 0.034 * k, 0.58, M_SKIN);

  // ---- pulgar: abierto al principio, cruzado sobre el puño cuando sube el dedo ----
  const tpx = pxc - 0.062 * k + 0.030 * k * e, tpy = pyc + 0.030 * k - 0.012 * k * e;
  const tqx = pxc + (-0.106 + 0.086 * e) * k, tqy = pyc + (-0.036 + 0.048 * e) * k;
  addCapsule(X, Y, tpx, tpy, tqx, tqy, 0.0170 * k, 0.0125 * k, 1.05, M_SKIN);

  // ---- los cuatro dedos: el corazon se levanta, los demas se recogen ----
  const tuck = 1 - 0.22 * e;                 // los dedos vecinos se cierran
  for (let i = 0; i < 4; i++) {
    const f = G0.fingers[i];
    const kx = pxc + f.kn * k;
    const ky = pyc - pry * 0.86;
    if (i === G0.longIdx) {
      // el corazon crece, engorda en la punta y se acerca al espectador:
      // el dedo de en medio es el que se levanta y casi nos toca
      const L = (G0.fingLen0 + G0.fingLen1 * e) * k * (1 - 0.10 * psh);
      const r = G0.fingRad * k * (1 + 0.10 * psh);
      const fan = f.fan * (1 - 0.60 * e);    // se endereza al estirarse
      addFinger(X, Y, kx, ky, fan, L, r, 1.12 + 0.10 * psh, 1 - 0.55 * psh, M_LONG);
    } else {
      const L = G0.fingLen0 * k * f.len * tuck;
      const r = G0.fingRad * k * f.rad;
      addFinger(X, Y, kx, ky, f.fan, L, r, 0.92, 1 + 0.60 * e, M_FING);
    }
  }
}

// ---------------- 5. fotograma -> ASCII ----------------
function handBox(P) {
  const k = kOf(P);
  const pxc = P.cx + G0.palmDx * k;
  const pyc = P.hy + G0.palmDy * k;
  const prx = G0.palmRx * k, pry = G0.palmRy * k;
  const L = (G0.fingLen0 + G0.fingLen1 * Math.max(0, P.ext)) * k;
  return {
    x0: pxc - Math.max(prx + 0.08, 0.150 * k + G0.foreRx0 * k + 0.02),
    x1: pxc + prx + 0.10,
    y0: Math.min(P.hy, pyc - pry) - L - 0.06,
    y1: YMAX
  };
}

// tamaño de celda en unidades del cuadro (una fila mide el doble que una columna)
const CELL = 1 / COLS;
const ROWH = 2 / COLS;

const clampByte = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
const hex2 = v => ('0' + (v & 255).toString(16)).slice(-2);

// sombra que la mano arroja sobre el vestido
function shadowAt(X, Y, P) {
  const k = kOf(P);
  const pxc = P.cx + G0.palmDx * k;
  const pyc = P.hy + G0.palmDy * k;
  const sdx = (X - (pxc + 0.070 * k)) / (0.150 * k);
  const sdy = (Y - (pyc + 0.150 * k)) / (0.115 * k);
  const q = sdx * sdx + sdy * sdy;
  if (q >= 1) return 1;
  const f = 1 - Math.sqrt(q);
  return 1 - 0.42 * P.rise * f * f;
}

// color compuesto de la zona que ocupa la mano: {x0,y0,w,h,rgb} con 3 bytes por
// celda, o null si la mano todavia no ha salido del cuadro.
function renderHand(f) {
  const P = params(f);
  if (P.alpha <= 0.02) return null;

  const hb = handBox(P);

  // limites en celdas de la zona que toca la mano
  const x0 = Math.max(0, Math.floor(hb.x0 * COLS) - 1);
  const x1 = Math.min(COLS, Math.ceil(hb.x1 * COLS) + 1);
  const y0 = Math.max(0, Math.floor(hb.y0 * COLS / 2) - 1);
  const y1 = Math.min(ROWS, Math.ceil(hb.y1 * COLS / 2) + 1);

  const W = x1 - x0, HN = y1 - y0;
  const COV = new Float32Array(W * HN);      // cobertura
  const HGT = new Float32Array(W * HN);      // altura
  const COD = new Uint8Array(W * HN);        // material
  const TTA = new Float32Array(W * HN);      // recorrido (arrugas, una)

  // 1) campo de la mano: silueta + altura
  for (let y = y0; y < y1; y++) {
    const Y = 2 * (y + 0.5) / COLS;
    const row = (y - y0) * W;
    for (let x = x0; x < x1; x++) {
      handField((x + 0.5) / COLS, Y, P);
      const i = row + (x - x0);
      COV[i] = clamp01(0.5 - SD / CELL) * P.alpha;
      HGT[i] = HH;
      COD[i] = CODE;
      TTA[i] = TT;
    }
  }

  // 2) luz con la normal que sale del gradiente de altura
  const rgb = new Uint8Array(W * HN * 3);
  for (let y = y0; y < y1; y++) {
    const Y = 2 * (y + 0.5) / COLS;
    const row = (y - y0) * W;
    for (let x = x0; x < x1; x++) {
      const X = (x + 0.5) / COLS;
      const i = row + (x - x0);
      const c = G[y][x];
      let r = c[0], g = c[1], b = c[2];

      const sh = shadowAt(X, Y, P);
      if (sh !== 1) { r *= sh; g *= sh; b *= sh; }

      const a = COV[i];
      if (a > 0.004) {
        const hl = HGT[x > x0 ? i - 1 : i];
        const hr = HGT[x < x1 - 1 ? i + 1 : i];
        const hu = HGT[y > y0 ? i - W : i];
        const hd = HGT[y + 1 < y1 ? i + W : i];
        let gx = (hr - hl) / (2 * CELL);
        let gy = (hd - hu) / (2 * ROWH);
        if (gx > 6) gx = 6; else if (gx < -6) gx = -6;
        if (gy > 6) gy = 6; else if (gy < -6) gy = -6;
        shadeHand(gx, gy, COD[i], TTA[i]);
        if (COD[i] === M_SLEEVE) {
          const f = SLV > 1.15 ? 1.15 : SLV;
          CR = c[0] * f; CG = c[1] * f; CB = c[2] * f;
        }
        r = r * (1 - a) + CR * a;
        g = g * (1 - a) + CG * a;
        b = b * (1 - a) + CB * a;
      }
      const o = i * 3;
      rgb[o] = clampByte(r); rgb[o + 1] = clampByte(g); rgb[o + 2] = clampByte(b);
    }
  }
  return { x0, y0, w: W, h: HN, rgb };
}

// fotograma en texto (misma rampa que la version estatica)
function frameText(fr) {
  if (!fr) return BASE.join('\n');
  const out = BASE.slice();
  for (let ry = 0; ry < fr.h; ry++) {
    const y = fr.y0 + ry;
    let mid = '';
    for (let rx = 0; rx < fr.w; rx++) {
      const o = (ry * fr.w + rx) * 3;
      mid += RAMP[toIdx(fr.rgb[o], fr.rgb[o + 1], fr.rgb[o + 2])];
    }
    out[y] = BASE[y].slice(0, fr.x0) + mid + BASE[y].slice(fr.x0 + fr.w);
  }
  return out.join('\n');
}

// ---------------- 5b. diagnostico (--debug): caja de la mano por fotograma -------
// Unidades: 1.0 = ancho del cuadro; una fila mide 2/COLS, asi que "filas" =
// (y1-y0)*COLS/2. Sirve para ajustar proporciones sin abrir el navegador.
if (argv.indexOf('--debug') >= 0) {
  const rows = [];
  for (let f = 0; f < FRAMES; f++) {
    const P = params(f);
    let minX = 9, maxX = -9, minY = 9, maxY = -9, tipY = 9, kk = kOf(P);
    for (let y = 0; y < ROWS; y++) {
      const Y = 2 * (y + 0.5) / COLS;
      for (let x = 0; x < COLS; x++) {
        const X = (x + 0.5) / COLS;
        handField(X, Y, P);
        if (SD >= 0) continue;
        if (X < minX) minX = X; if (X > maxX) maxX = X;
        if (Y < minY) minY = Y; if (Y > maxY) maxY = Y;
        if (CODE === M_LONG && Y < tipY) tipY = Y;
      }
    }
    const palmTop = P.hy + G0.palmDy * kk - G0.palmRy * kk;
    rows.push('f=' + String(f).padStart(2) + ' a=' + P.alpha.toFixed(2) +
      ' k=' + kk.toFixed(2) + ' palma_y=' + palmTop.toFixed(3) +
      ' silueta y=' + minY.toFixed(3) + '..' + maxY.toFixed(3) +
      ' (' + ((maxY - minY) * COLS / 2).toFixed(0) + ' filas)' +
      ' x=' + minX.toFixed(3) + '..' + maxX.toFixed(3) +
      ' corazon=' + ((palmTop - tipY) * COLS / 2).toFixed(0) + 'f' +
      ' radio=' + (G0.fingRad * kk * (1 + 0.10 * clamp01(P.push)) * 2 * COLS).toFixed(1) + 'c');
  }
  rows.unshift('YMAX=' + YMAX.toFixed(3) + ' COLS=' + COLS + ' ROWS=' + ROWS +
    ' mano pintada: y 1.11..1.35, x 0.17..0.60');
  fs.writeFileSync(DIR + 'probe_debug.txt', rows.join('\n'), 'utf8');
  console.log(rows.join('\n'));
  return;
}

// cuadro base en caracteres (se calcula una sola vez)
const BASE = [];
for (let y = 0; y < ROWS; y++) {
  let s = '';
  for (let x = 0; x < COLS; x++) {
    const c = G[y][x];
    s += RAMP[toIdx(clampByte(c[0]), clampByte(c[1]), clampByte(c[2]))];
  }
  BASE.push(s);
}


// cuadro en hexadecimal (para revisar los colores sin abrir el navegador)
function canvasHex(fr) {
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    const parts = [];
    for (let x = 0; x < COLS; x++) {
      let r, g, b;
      if (fr && y >= fr.y0 && y < fr.y0 + fr.h && x >= fr.x0 && x < fr.x0 + fr.w) {
        const o = ((y - fr.y0) * fr.w + (x - fr.x0)) * 3;
        r = fr.rgb[o]; g = fr.rgb[o + 1]; b = fr.rgb[o + 2];
      } else {
        const c = G[y][x];
        r = clampByte(c[0]); g = clampByte(c[1]); b = clampByte(c[2]);
      }
      parts.push(hex2(r) + hex2(g) + hex2(b));
    }
    out.push(parts.join(' '));
  }
  return out.join('\n');
}

// ---------------- 6. genera fotogramas ----------------
const t0 = Date.now();
const poseIdx = AT >= 0 ? Math.min(FRAMES - 1, Math.round(AT)) : Math.round(FRAMES * 0.72);
const poseFr = renderHand(poseIdx);
const pose = frameText(poseFr);

const info = 'piel=' + [SKIN_R, SKIN_G, SKIN_B].map(v => Math.round(v)).join(',') +
  '  lo=' + LO + ' hi=' + HI + '  cols=' + COLS + ' rows=' + ROWS + '  frames=' + FRAMES +
  '  pose=' + poseIdx + '  (' + (Date.now() - t0) + ' ms)';

fs.writeFileSync(DIR + 'probe_pose.txt', info + '\n\n' + pose, 'utf8');
fs.writeFileSync(DIR + 'probe_pose_color.txt', canvasHex(poseFr), 'utf8');
fs.writeFileSync(DIR + 'gioconda_anim_frames.txt', pose, 'utf8');

if (argv.indexOf('--pose') >= 0) {
  console.log(info);
  return;
}


const shots = [];
for (let f = 0; f < FRAMES; f++) shots.push(renderHand(f));
const frames = shots.map(frameText);
const msFrames = Date.now() - t0;

// ---------------- 7. reproductor HTML ----------------
const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>La Gioconda en ASCII - su mano se despega del cuadro</title>
<style>
  html,body{margin:0;padding:0;height:100%;background:#07070a;overflow:hidden}
  #wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
  #art{margin:0;display:block;white-space:pre;
       font-family:"Cascadia Mono","Consolas","DejaVu Sans Mono","Courier New",monospace;
       letter-spacing:0;font-size:16px;color:#d8c49a;
       text-shadow:0 0 9px rgba(255,206,124,.15)}
  #hint{position:fixed;bottom:5px;left:50%;transform:translateX(-50%);
        font:10px/1 monospace;color:#3b372e;letter-spacing:.16em;white-space:nowrap;
        transition:opacity .6s;opacity:1}
  #hint.off{opacity:0}
</style>
</head>
<body>
<div id="wrap"><pre id="art"></pre></div>
<div id="hint">ESPACIO = PAUSA &nbsp;/&nbsp; &larr; &rarr; = FOTOGRAMA &nbsp;/&nbsp; F = PANTALLA COMPLETA &nbsp;/&nbsp; C = CUBRIR &nbsp;/&nbsp; ESC = SALIR</div>
<script>
var F = __FRAMES__;
var FPS = __FPS__;
var art = document.getElementById('art');
var hint = document.getElementById('hint');
var i = 0, playing = true, acc = 0, last = 0, cover = false;
var adv = 0.6;                      // avance del caracter en em (se mide al vuelo)

art.textContent = F[0];

function measure(){
  var cs = getComputedStyle(art);
  var cv = document.createElement('canvas').getContext('2d');
  cv.font = '100px ' + cs.fontFamily;
  var w = cv.measureText('MMMMMMMMMM').width / 10;
  if (w > 0) adv = w / 100;
  // celda 1:2 -> la rejilla conserva la proporcion del cuadro
  art.style.lineHeight = (2 * adv) + 'em';
}

function fit(){
  art.style.fontSize = '100px';
  var r = art.getBoundingClientRect();
  var s = cover ? Math.max(innerWidth / r.width, innerHeight / r.height)
                : Math.min(innerWidth / r.width, innerHeight / r.height);
  art.style.fontSize = (100 * s * 0.994) + 'px';
}

function loop(ts){
  if (!last) last = ts;
  var dt = ts - last; last = ts;
  if (playing){
    acc += dt;
    var spf = 1000 / FPS;
    if (acc > spf * 4) acc = spf * 4;
    while (acc >= spf){
      acc -= spf;
      i = (i + 1) % F.length;
      art.textContent = F[i];
    }
  }
  requestAnimationFrame(loop);
}

function step(d){
  playing = false;
  i = (i + d + F.length) % F.length;
  art.textContent = F[i];
}

addEventListener('resize', fit);
addEventListener('keydown', function(e){
  var k = (e.key || '').toLowerCase();
  if (e.key === ' ') { playing = !playing; e.preventDefault(); }
  else if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
  else if (e.key === 'ArrowLeft')  { step(-1); e.preventDefault(); }
  else if (k === 'f') {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    } else if (document.exitFullscreen) document.exitFullscreen();
  }
  else if (k === 'c') { cover = !cover; fit(); }
  else if (k === 'escape' && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  hint.className = 'off';
});

measure();
fit();
if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function(){ measure(); fit(); }); }
setTimeout(function(){ hint.className = 'off'; }, 6000);
requestAnimationFrame(loop);
</script>
</body>
</html>
`;

// ---------------- 8. version a color ----------------
const escHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const q8 = v => clampByte(v) & 0xF8;

// capa estatica: un <span> por tramo de color, no por caracter
function staticArt() {
  let html = '';
  for (let y = 0; y < ROWS; y++) {
    let cr = -1, cg = 0, cb = 0, run = '';
    for (let x = 0; x < COLS; x++) {
      const c = G[y][x];
      const br = clampByte(c[0]), bg = clampByte(c[1]), bb = clampByte(c[2]);
      const r = br & 0xF8, g = bg & 0xF8, b = bb & 0xF8;
      const ch = RAMP[toIdx(br, bg, bb)];
      if (r === cr && g === cg && b === cb) { run += ch; continue; }
      if (run) html += '<span style="color:#' + hex2(cr) + hex2(cg) + hex2(cb) + '">' + escHtml(run) + '</span>';
      cr = r; cg = g; cb = b; run = ch;
    }
    if (run) html += '<span style="color:#' + hex2(cr) + hex2(cg) + hex2(cb) + '">' + escHtml(run) + '</span>';
    html += '\n';
  }
  return html;
}

// solo las celdas que cambian respecto al cuadro: tramos (y, x, n) + color
function frameRLE(fr) {
  const { x0, y0, w, h, rgb } = fr;
  const out = [];
  const diff = (y, x, o) => {
    const c = G[y][x];
    return (rgb[o] & 0xF8) !== q8(c[0]) || (rgb[o + 1] & 0xF8) !== q8(c[1]) ||
           (rgb[o + 2] & 0xF8) !== q8(c[2]);
  };
  for (let ry = 0; ry < h; ry++) {
    const y = y0 + ry, base = ry * w;
    let rx = 0;
    while (rx < w) {
      while (rx < w && !diff(y, x0 + rx, (base + rx) * 3)) rx++;
      if (rx >= w) break;
      const s = rx;
      while (rx < w && diff(y, x0 + rx, (base + rx) * 3)) rx++;
      const gx = x0 + s, cnt = rx - s;
      out.push(y & 255, (y >> 8) & 255, gx & 255, (gx >> 8) & 255, cnt & 255, (cnt >> 8) & 255);
      for (let i = s; i < rx; i++) {
        const o = (base + i) * 3;
        out.push(rgb[o], rgb[o + 1], rgb[o + 2]);
      }
    }
  }
  return Uint8Array.from(out);
}

const html = HTML
  .replace('__FRAMES__', function () { return JSON.stringify(frames); })
  .replace('__FPS__', function () { return String(FPS); });
fs.writeFileSync(DIR + 'gioconda_anim.html', html, 'utf8');

// ---------------- 9. reproductor de la version a color ----------------
const HTMLC = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>La Gioconda en ASCII a color - su mano se despega del cuadro</title>
<style>
  html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}
  #wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
  #stage{position:relative;display:inline-block;font-size:16px;
         font-family:"Cascadia Mono",Consolas,"DejaVu Sans Mono","Courier New",monospace;
         line-height:0.92;letter-spacing:0;font-weight:600}
  #art{margin:0;display:block;width:max-content;white-space:pre}
  #ov{position:absolute;left:0;top:0;margin:0;display:none;white-space:pre}
  #hint{position:fixed;bottom:5px;left:50%;transform:translateX(-50%);
        font:10px/1 monospace;color:#3a352c;letter-spacing:.18em;white-space:nowrap;
        transition:opacity .6s;opacity:1}
  #hint.off{opacity:0}
</style>
</head>
<body>
<div id="wrap"><div id="stage"><pre id="art">__ART__</pre><pre id="ov"></pre></div></div>
<div id="hint">ESPACIO = PAUSA &nbsp;/&nbsp; &larr; &rarr; = FOTOGRAMA &nbsp;/&nbsp; F = PANTALLA COMPLETA &nbsp;/&nbsp; C = CUBRIR &nbsp;/&nbsp; ESC = SALIR</div>
<script>
var F = __FRAMES__;
var FPS = __FPS__;
var RAMP = __RAMP__;
__LUM__
var art = document.getElementById('art');
var ov = document.getElementById('ov');
var stage = document.getElementById('stage');
var hint = document.getElementById('hint');
var i = 0, playing = true, acc = 0, last = 0, cover = false;
var adv = 0.6, LH = 0.92, curX = 0, curY = 0;
var CACHE = {}, _ch = null, _key = null, _n = 0;
function b64u8(s){
  var bin = atob(s), n = bin.length, u = new Uint8Array(n);
  for (var k = 0; k < n; k++) u[k] = bin.charCodeAt(k);
  return u;
}
function hx(v){ v = v & 255; return (v < 16 ? '0' : '') + v.toString(16); }
function esc(s){ return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function spanOf(key, txt){
  return '<span style="color:#' + hx(key >> 16) + hx(key >> 8) + hx(key) + '">' + esc(txt) + '</span>';
}
// mismo mapeo luminancia -> glifo que la version estatica
function idxOf(r, g, b){
  var v = (0.299 * r + 0.587 * g + 0.114 * b - LO) / SPAN;
  if (v < 0) v = 0; else if (v > 1) v = 1;
  v = Math.pow(v, GAMMA);
  var n = Math.round((1 - v) * RN);
  return n < 0 ? 0 : n > RN ? RN : n;
}

function place(){
  if (!F[i]) return;
  var fs = parseFloat(getComputedStyle(stage).fontSize) || 16;
  ov.style.left = (curX * adv * fs).toFixed(2) + 'px';
  ov.style.top = (curY * LH * fs).toFixed(2) + 'px';
}

// solo se redibuja la zona que la mano cambia; el resto es la capa estatica
function drawFrame(k){
  var fr = F[k];
  if (!fr){ ov.style.display = 'none'; ov.innerHTML = ''; return; }
  var x0 = fr[0], y0 = fr[1], w = fr[2], h = fr[3];
  curX = x0; curY = y0;
  var u = CACHE[k] || (CACHE[k] = b64u8(fr[4]));

  var n = w * h;
  if (_n !== n){ _ch = new Array(n); _key = new Int32Array(n); _n = n; }
  _key.fill(-1);

  var p = 0;
  while (p + 6 <= u.length){
    var y = u[p] | (u[p + 1] << 8);
    var xs = u[p + 2] | (u[p + 3] << 8);
    var cnt = u[p + 4] | (u[p + 5] << 8);
    p += 6;
    var ry = y - y0;
    if (ry >= 0 && ry < h){
      var base = ry * w - x0;
      for (var j = 0; j < cnt; j++){
        var r = u[p], g = u[p + 1], b = u[p + 2]; p += 3;
        var li = base + xs + j;
        _ch[li] = RAMP.charAt(idxOf(r, g, b));
        _key[li] = ((r & 0xF8) << 16) | ((g & 0xF8) << 8) | (b & 0xF8);
      }
    } else {
      p += cnt * 3;
    }
  }
  var html = '';
  for (var yy = 0; yy < h; yy++){
    var rowStart = yy * w, line = '', curKey = -2, run = '';
    for (var xx = 0; xx < w; xx++){
      var idx = rowStart + xx, key = _key[idx];
      if (key === -1){
        if (run){ line += spanOf(curKey, run); run = ''; curKey = -2; }
        line += ' ';
        continue;
      }
      if (key !== curKey){
        if (run) line += spanOf(curKey, run);
        curKey = key; run = _ch[idx];
      } else {
        run += _ch[idx];
      }
    }
    if (run) line += spanOf(curKey, run);
    html += line + '\\n';
  }
  ov.innerHTML = html;
  ov.style.display = 'block';
  place();
}

function measure(){
  var cs = getComputedStyle(stage);
  var cv = document.createElement('canvas').getContext('2d');
  cv.font = '100px ' + cs.fontFamily;
  var w = cv.measureText('MMMMMMMMMM').width / 10;
  if (w > 0) adv = w / 100;
}

function fit(){
  stage.style.fontSize = '100px';
  var r = art.getBoundingClientRect();
  var s = cover ? Math.max(innerWidth / r.width, innerHeight / r.height)
                : Math.min(innerWidth / r.width, innerHeight / r.height);
  stage.style.fontSize = (100 * s * 0.996) + 'px';
  place();
}
function loop(ts){
  if (!last) last = ts;
  var dt = ts - last; last = ts;
  if (playing){
    acc += dt;
    var spf = 1000 / FPS;
    if (acc > spf * 4) acc = spf * 4;
    while (acc >= spf){
      acc -= spf;
      i = (i + 1) % F.length;
      drawFrame(i);
    }
  }
  requestAnimationFrame(loop);
}

function step(d){
  playing = false;
  i = (i + d + F.length) % F.length;
  drawFrame(i);
}

addEventListener('resize', fit);
addEventListener('keydown', function(e){
  var k = (e.key || '').toLowerCase();
  if (e.key === ' ') { playing = !playing; e.preventDefault(); }
  else if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
  else if (k === 'f') {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    } else if (document.exitFullscreen) document.exitFullscreen();
  }
  else if (k === 'c') { cover = !cover; fit(); }
  else if (k === 'escape' && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  hint.className = 'off';
});

measure();
fit();
drawFrame(0);
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(function(){ measure(); fit(); place(); });
}
setTimeout(function(){ hint.className = 'off'; }, 6000);
requestAnimationFrame(loop);
</script>
</body>
</html>
`;
// fotogramas a color: solo las celdas que la mano cambia
const colorFrames = shots.map(fr => fr
  ? [fr.x0, fr.y0, fr.w, fr.h, Buffer.from(frameRLE(fr)).toString('base64')]
  : null);
const artLayer = staticArt();

const htmlC = HTMLC
  .replace('__ART__', function () { return artLayer; })
  .replace('__FRAMES__', function () { return JSON.stringify(colorFrames); })
  .replace('__FPS__', function () { return String(FPS); })
  .replace('__RAMP__', function () { return JSON.stringify(RAMP); })
  .replace('__LUM__', function () {
    return 'var LO = ' + LO + ', HI = ' + HI + ', GAMMA = ' + GAMMA +
           ', RN = ' + RN + ', SPAN = ' + SPAN + ';';
  });
fs.writeFileSync(DIR + 'gioconda_color_anim.html', htmlC, 'utf8');

console.log('OK  piel=' + [SKIN_R, SKIN_G, SKIN_B].map(v => Math.round(v)).join(',') +
  '  lo=' + LO + ' hi=' + HI + '  ' + COLS + 'x' + ROWS +
  '  frames=' + FRAMES + ' en ' + msFrames + ' ms  mono=' +
  (html.length / 1048576).toFixed(2) + ' MB  color=' +
  (htmlC.length / 1048576).toFixed(2) + ' MB');

