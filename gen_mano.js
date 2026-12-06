// ---------------------------------------------------------------------------
//  La Gioconda - la mano del regazo respira y mueve los dedos
//
//  A diferencia de gen_anim.js (que modela una mano 3D que sale del lienzo),
//  aqui no se dibuja nada: se DEFORMAN las propias celdas del cuadro con un
//  campo de desplazamiento suave. Cada fotograma muestrea el ASCII original
//  con una pequena transformacion (giro de cada dedo sobre su nudillo,
//  balanceo de la mano sobre la muneca, respiracion), asi el movimiento
//  conserva la textura, el color y la luz que pinto Leonardo.
//
//  El resultado (gioconda_mano.html) es a color, en dos capas: el cuadro
//  entero pintado una sola vez y encima solo las celdas de la mano que cambian.
//
//  Uso:  node gen_mano.js [--frames 120] [--fps 20] [--at 36]
//                        [--png file.png] [--sheet file.png] [--scale 6]
//                        [--debug] [--check]
// ---------------------------------------------------------------------------
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const DIR = __dirname + path.sep;

// ---------------- argumentos ----------------
const argv = process.argv.slice(2);
function argNum(name, def) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? parseFloat(argv[i + 1]) : def;
}
function argStr(name, def) {
  const i = argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v && v.charAt(0) !== '-' ? v : def;   // --sheet --scale 5 usa el nombre por defecto
}
const FRAMES = argNum('frames', 120);
const FPS = argNum('fps', 20);
const AT = argNum('at', -1);
const PNG = argv.indexOf('--png') >= 0 ? argStr('png', 'probe_mano.png') : null;
const SHEET = argv.indexOf('--sheet') >= 0 ? argStr('sheet', 'probe_mano_sheet.png') : null;
const DIFF = argv.indexOf('--diff') >= 0 ? argStr('diff', 'probe_mano_diff.png') : null;
const PNG_SCALE = argNum('scale', 12);
const DEBUG = argv.indexOf('--debug') >= 0;
const CHECK = argv.indexOf('--check') >= 0;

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

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// luminancia + percentiles 2/98 (mismo criterio que convert.ps1 / gen_anim.js)
const hist = new Array(256).fill(0);
for (let y = 0; y < ROWS; y++) {
  for (let x = 0; x < COLS; x++) {
    const c = G[y][x];
    hist[Math.min(255, Math.max(0, Math.round(lumOf(c[0], c[1], c[2]))))]++;
  }
}
const totalCells = ROWS * COLS;
let acc = 0, LO = 0, HI = 255;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= totalCells * 0.02) { LO = i; break; } }
acc = 0;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= totalCells * 0.98) { HI = i; break; } }
if (HI <= LO) { LO = 0; HI = 255; }

// ---------------- rampa y gamma (identicos a la version estatica) ----------------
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

// cuadro base en caracteres (se calcula una sola vez)
const BASE = [];
for (let y = 0; y < ROWS; y++) {
  let s = '';
  for (let x = 0; x < COLS; x++) {
    const c = G[y][x];
    s += RAMP[toIdx(c[0], c[1], c[2])];
  }
  BASE.push(s);
}


// ---------------- 2. geometria de la mano pintada ----------------
// Coordenadas en celdas de la rejilla (x: 0..169, y: 0..126). La mano derecha
// descansa sobre la izquierda: el dorso ocupa x~46..73, y~93..107, el pulgar
// cae hacia abajo-izquierda y los cuatro dedos se abren hacia abajo-derecha
// hasta x~88. Medido sobre mona.jpg con dump_grid.js; si cambia la rejilla,
// basta retocar estas lineas.
const TAU = Math.PI * 2;

const WRIST = [45.5, 100.0];                              // muneca (pivote)
const PALM = { x: 59.0, y: 100.0, rx: 13.2, ry: 6.6 };    // dorso de la mano
const THUMB = { ax: 51.5, ay: 103.0, bx: 46.5, by: 111.5, r: 3.2 };
const BUNDLE = { ax: 72.5, ay: 100.0, bx: 87.0, by: 108.5, r: 6.2 }; // haz de dedos

const FINGERS = [
  // kn = nudillo (pivote), tip = punta; r0/r1 = medio ancho del dedo y su
  // caida; amp = flexo de reposo (rad); ph = desfase; tapT/tapA = golpecito
  { kn: [73.0, 98.8], tip: [87.5, 102.0], r0: 1.40, r1: 3.60, amp: 0.0120, ph: 0.00, tapT: 0.17, tapA: 2.9 },
  { kn: [72.5, 101.8], tip: [88.5, 105.5], r0: 1.40, r1: 3.60, amp: 0.0090, ph: 0.27, tapT: 0.42, tapA: 2.6 },
  { kn: [71.0, 104.8], tip: [86.0, 109.5], r0: 1.40, r1: 3.60, amp: 0.0110, ph: 0.61, tapT: 0.63, tapA: 2.8 },
  { kn: [67.5, 107.6], tip: [79.0, 112.5], r0: 1.35, r1: 3.40, amp: 0.0140, ph: 0.83, tapT: 0.86, tapA: 3.1 }
];

// ventana que se redibuja: solo la mano y su sombra inmediata
const WIN = { x0: 42, x1: 96, y0: 91, y1: 118 };
const WW = WIN.x1 - WIN.x0, WH = WIN.y1 - WIN.y0;

// ---------------- 3. mascaras suaves ----------------
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (e0, e1, v) => { let t = (v - e0) / (e1 - e0); t = clamp01(t); return t * t * (3 - 2 * t); };

// punto respecto a un segmento: distancia, parametro 0..1 y longitud
function segInfo(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  let t = l2 > 1e-9 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const dx = px - (ax + vx * t), dy = py - (ay + vy * t);
  return { d: Math.sqrt(dx * dx + dy * dy), t, len: Math.sqrt(l2) };
}

function ellipseMask(px, py, cx, cy, rx, ry) {
  const q = Math.sqrt(((px - cx) / rx) * ((px - cx) / rx) + ((py - cy) / ry) * ((py - cy) / ry));
  return 1 - smooth(0.72, 1.0, q);
}

function capsuleMask(px, py, ax, ay, bx, by, r0, r1) {
  return 1 - smooth(r0, r1, segInfo(px, py, ax, ay, bx, by).d);
}

// zona donde vive la mano (dorso, pulgar y dedos)
function handMask(px, py) {
  return Math.max(
    ellipseMask(px, py, PALM.x, PALM.y, PALM.rx, PALM.ry),
    capsuleMask(px, py, THUMB.ax, THUMB.ay, THUMB.bx, THUMB.by, THUMB.r, THUMB.r + 2.4),
    capsuleMask(px, py, BUNDLE.ax, BUNDLE.ay, BUNDLE.bx, BUNDLE.by, BUNDLE.r, BUNDLE.r + 2.4)
  );
}

// Mascara de PIEL: la geometria recortada por la luz que pinto Leonardo. Asi el
// campo de desplazamiento solo agarra las celdas claras de la mano y no arrastra
// el fondo oscuro que asoma entre los dedos. Tres pasadas de caja 3x3 quitan las
// costuras y dejan un borde continuo.
const SKIN = new Float32Array(COLS * ROWS);
(function buildSkin() {
  const tmp = new Float32Array(SKIN.length);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const geo = handMask(x + 0.5, y + 0.5);
      if (geo <= 0) continue;
      const c = G[y][x];
      const rel = clamp01((lumOf(c[0], c[1], c[2]) - LO) / SPAN);
      SKIN[y * COLS + x] = geo * smooth(0.10, 0.32, rel);
    }
  }
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        let s = 0, n = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const yy = y + j, xx = x + i;
            if (yy < 0 || yy >= ROWS || xx < 0 || xx >= COLS) continue;
            s += SKIN[yy * COLS + xx]; n++;
          }
        }
        tmp[y * COLS + x] = s / n;
      }
    }
    SKIN.set(tmp);
  }
})();

// piel suave en coordenadas de celda (u,v): interpolacion bilineal
function skinAt(px, py) {
  const fx = clamp(px - 0.5, 0, COLS - 1.001), fy = clamp(py - 0.5, 0, ROWS - 1.001);
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0, i = y0 * COLS + x0;
  const a = SKIN[i], b = SKIN[i + 1], c = SKIN[i + COLS], d = SKIN[i + COLS + 1];
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

// peso del balanceo: nulo en la muneca (no arrastra el brazo) y entero sobre
// el dorso y los dedos
function rockWeight(px, py) {
  const d = Math.hypot(px - WRIST[0], py - WRIST[1]);
  return smooth(3.5, 11.0, d) * skinAt(px, py);
}

// peso de cada dedo: banda alrededor del eje, nula en el nudillo y
// desvanecida un poco mas alla de la punta (para no arrastrar el fondo)
function fingerWeight(px, py, f) {
  const s = segInfo(px, py, f.kn[0], f.kn[1], f.tip[0], f.tip[1]);
  const across = 1 - smooth(f.r0, f.r1, s.d);
  if (across <= 0) return null;
  const u = s.t * s.len;
  const along = smooth(0, 2.2, u);
  const end = 1 - smooth(0, 2.0, u - s.len);
  const sk = skinAt(px, py);
  const w = across * along * end * sk;
  if (w <= 0) return null;
  const pip = across * smooth(0.28 * s.len, 0.52 * s.len, u) * end * sk;
  return { w, pip };
}

// ---------------- 4. movimiento (periodico: el bucle no tiene saltos) --------
function bump(t, center, width) {
  let d = t - center;
  d -= Math.round(d);                            // distancia circular (-0.5..0.5)
  d /= width;
  return (1 - d * d) * Math.exp(-0.5 * d * d);   // chichon con retorno suave
}

function params(f) {
  const t = f / FRAMES;
  // balanceo de la mano sobre la muneca (~0.4 grados) y deriva minima
  const rock = 0.0072 * Math.sin(TAU * t) + 0.0028 * Math.sin(2 * TAU * t + 1.7);
  const swayX = 0.130 * Math.sin(2 * TAU * t + 0.9);
  const swayY = 0.170 * Math.sin(TAU * t + 2.1);
  // cada dedo: flexo lento (dos armonicos) + un golpecito por vuelta
  const fingers = FINGERS.map(fd => {
    const idle = fd.amp * (0.62 * Math.sin(TAU * (t + fd.ph)) +
                           0.38 * Math.sin(2 * TAU * (t + fd.ph) + 1.9));
    const tap = fd.amp * fd.tapA * bump(t, fd.tapT, 0.040);
    const mcp = idle + tap;             // nudillo
    const pip = 0.90 * mcp;             // segunda falange (se curva un poco mas)
    return { mcp, pip, idle, tap };
  });
  return { t, rock, swayX, swayY, fingers };
}


// ---------------- 5. campo de desplazamiento y muestreo ----------------
// Devuelve cuanto se ha movido la piel en (px,py) y con que peso (0..1).
// Los desplazamientos son pequenos (maximo ~1 celda en las puntas), asi que
// una sola iteracion del punto fijo basta para invertir el warp.
function fieldAt(px, py, P) {
  let dx = 0, dy = 0, w = 0;

  // 1) balanceo de la mano sobre la muneca
  const wr = rockWeight(px, py);
  if (wr > 0) {
    const c = Math.cos(P.rock) - 1, s = Math.sin(P.rock);
    const ux = px - WRIST[0], uy = py - WRIST[1];
    dx += wr * (c * ux - s * uy);
    dy += wr * (s * ux + c * uy);
    if (wr > w) w = wr;
  }

  // 2) respiracion / posarse: traslacion minima del dorso
  const hm = skinAt(px, py);
  if (hm > 0) {
    dx += P.swayX * hm;
    dy += P.swayY * hm;
    if (hm > w) w = hm;
  }

  // 3) dedos: giro sobre el nudillo + giro extra sobre la segunda falange
  for (let i = 0; i < FINGERS.length; i++) {
    const fw = fingerWeight(px, py, FINGERS[i]);
    if (!fw) continue;
    const fd = FINGERS[i], mo = P.fingers[i];
    if (mo.mcp !== 0) {
      const c = Math.cos(mo.mcp) - 1, s = Math.sin(mo.mcp);
      const ux = px - fd.kn[0], uy = py - fd.kn[1];
      dx += fw.w * (c * ux - s * uy);
      dy += fw.w * (s * ux + c * uy);
    }
    if (mo.pip !== 0 && fw.pip > 0) {
      const mx = fd.kn[0] + 0.45 * (fd.tip[0] - fd.kn[0]);
      const my = fd.kn[1] + 0.45 * (fd.tip[1] - fd.kn[1]);
      const c = Math.cos(mo.pip) - 1, s = Math.sin(mo.pip);
      const ux = px - mx, uy = py - my;
      dx += fw.pip * (c * ux - s * uy);
      dy += fw.pip * (s * ux + c * uy);
    }
    if (fw.w > w) w = fw.w;
  }
  return { dx, dy, w };
}

// color interpolado del cuadro original en coordenadas de celda (u,v)
function sampleRGB(u, v) {
  const fx = u - 0.5, fy = v - 0.5;
  let x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  let x1 = x0 + 1, y1 = y0 + 1;
  x0 = clamp(x0, 0, COLS - 1); x1 = clamp(x1, 0, COLS - 1);
  y0 = clamp(y0, 0, ROWS - 1); y1 = clamp(y1, 0, ROWS - 1);
  const a = G[y0][x0], b = G[y0][x1], c = G[y1][x0], d = G[y1][x1];
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty, w11 = tx * ty;
  return [
    a[0] * w00 + b[0] * w10 + c[0] * w01 + d[0] * w11,
    a[1] * w00 + b[1] * w10 + c[1] * w01 + d[1] * w11,
    a[2] * w00 + b[2] * w10 + c[2] * w01 + d[2] * w11
  ];
}

// cuantizacion identica a la capa estatica (5 bits por canal, truncado): asi el
// volcado del modelo y lo que pinta el navegador son byte a byte lo mismo
const q8 = v => clampByte(v) & 0xF8;

// pinta la ventana de la mano para el fotograma f -> RGB de WW x WH celdas
function renderFrame(f) {
  const P = params(f);
  const rgb = new Uint8Array(WW * WH * 3);
  for (let y = 0; y < WH; y++) {
    const gy = WIN.y0 + y, py = gy + 0.5;
    for (let x = 0; x < WW; x++) {
      const gx = WIN.x0 + x, px = gx + 0.5;
      const o = (y * WW + x) * 3;
      const d = fieldAt(px, py, P);
      let c;
      if (d.w <= 0.001) {
        c = G[gy][gx];
      } else {
        c = sampleRGB(px - d.dx, py - d.dy);
        // sombreado barato: la piel comprimida se ensombrece y la estirada
        // se ilumina (arrugas al doblar el dedo, brillo al levantarlo)
        if (d.w > 0.25) {
          const iz = fieldAt(px - 1, py, P), de = fieldAt(px + 1, py, P);
          const ar = fieldAt(px, py - 1, P), ab = fieldAt(px, py + 1, P);
          const div = (de.dx - iz.dx) * 0.5 + (ab.dy - ar.dy) * 0.5;
          const sh = clamp(1 + 0.22 * div, 0.94, 1.05);
          c = [c[0] * sh, c[1] * sh, c[2] * sh];
        }
      }
      rgb[o] = q8(c[0]); rgb[o + 1] = q8(c[1]); rgb[o + 2] = q8(c[2]);
    }
  }
  return { x0: WIN.x0, y0: WIN.y0, w: WW, h: WH, rgb };
}


// ---------------- 6. capas del HTML ----------------
const clampByte = v => v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
const hex2 = v => (v < 16 ? '0' : '') + v.toString(16);
const escHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// capa estatica: un <span> por tramo de color, no por caracter
function staticArt() {
  let html = '';
  for (let y = 0; y < ROWS; y++) {
    let cr = -1, cg = 0, cb = 0, run = '';
    for (let x = 0; x < COLS; x++) {
      const c = G[y][x];
      const r = clampByte(c[0]) & 0xF8, g = clampByte(c[1]) & 0xF8, b = clampByte(c[2]) & 0xF8;
      const ch = RAMP[toIdx(r, g, b)];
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
  const diff = (y, x, o) =>
    rgb[o] !== q8(G[y][x][0]) || rgb[o + 1] !== q8(G[y][x][1]) || rgb[o + 2] !== q8(G[y][x][2]);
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

// color de una celda del fotograma, o del cuadro si cae fuera de la ventana
function cellRGB(fr, x, y) {
  if (fr && x >= fr.x0 && x < fr.x0 + fr.w && y >= fr.y0 && y < fr.y0 + fr.h) {
    const o = ((y - fr.y0) * fr.w + (x - fr.x0)) * 3;
    return [fr.rgb[o], fr.rgb[o + 1], fr.rgb[o + 2]];
  }
  return [q8(G[y][x][0]), q8(G[y][x][1]), q8(G[y][x][2])];
}

// cuadro completo en texto (para comprobar sin navegador)
function posedASCII(fr) {
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    let s = '';
    for (let x = 0; x < COLS; x++) {
      const c = cellRGB(fr, x, y);
      s += RAMP[toIdx(c[0], c[1], c[2])];
    }
    rows.push(s);
  }
  return rows;
}

// cuadro completo en colores rrggbb (una fila por linea)
function posedHex(fr) {
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    const cells = [];
    for (let x = 0; x < COLS; x++) {
      const c = cellRGB(fr, x, y);
      cells.push(hex2(c[0]) + hex2(c[1]) + hex2(c[2]));
    }
    rows.push(cells.join(' '));
  }
  return rows;
}


// ---------------- 7. reproductor ----------------
// Dos capas: el cuadro entero (una sola vez) y encima solo la mano, que se
// redibuja fotograma a fotograma. Cada tramo de color es un <span>.
const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>La Gioconda en ASCII a color - la mano respira</title>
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
var CACHE = {}, MEMO = [], _ch = null, _key = null, _n = 0;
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
  var fs = parseFloat(getComputedStyle(stage).fontSize) || 16;
  ov.style.left = (curX * adv * fs).toFixed(2) + 'px';
  ov.style.top = (curY * LH * fs).toFixed(2) + 'px';
}


// solo se redibuja la ventana de la mano; el resto es la capa estatica
function drawFrame(k){
  var fr = F[k];
  if (!fr){ ov.style.display = 'none'; ov.innerHTML = ''; return; }
  var x0 = fr[0], y0 = fr[1], w = fr[2], h = fr[3];
  curX = x0; curY = y0;
  if (MEMO[k]){
    ov.innerHTML = MEMO[k];
    ov.style.display = 'block';
    place();
    return;
  }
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
      var rStart = ry * w;
      for (var j = 0; j < cnt; j++){
        var r = u[p], g = u[p + 1], b = u[p + 2]; p += 3;
        var li = rStart + (xs - x0) + j;
        if (li < rStart || li >= rStart + w) continue;   // fuera de la fila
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
    html += line + '__NL__';
  }
  MEMO[k] = html;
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


// ---------------- 8. generacion ----------------
const t0 = Date.now();
const shots = [], rles = [];

for (let f = 0; f < FRAMES; f++) {
  const fr = renderFrame(f);
  shots.push(fr);
  rles.push(frameRLE(fr));
}

// desplazamiento maximo de la piel en cada fotograma (diagnostico)
function maxDispAt(f) {
  const P = params(f);
  let mx = 0;
  for (let y = WIN.y0; y < WIN.y1; y += 0.5) {
    for (let x = WIN.x0; x < WIN.x1; x += 0.5) {
      const d = fieldAt(x + 0.5, y + 0.5, P);
      const m = Math.hypot(d.dx, d.dy);
      if (m > mx) mx = m;
    }
  }
  return mx;
}

const frameInfo = rles.map((u, f) => {
  let cells = 0, p = 0;
  while (p + 6 <= u.length) {
    const cnt = u[p + 4] | (u[p + 5] << 8);
    cells += cnt;
    p += 6 + cnt * 3;
  }
  return { f, bytes: u.length, cells, maxDisp: maxDispAt(f) };
});

// --- reproductor: fotogramas = [x0, y0, w, h, RLE base64] ---
const colorFrames = shots.map((fr, f) =>
  [fr.x0, fr.y0, fr.w, fr.h, Buffer.from(rles[f]).toString('base64')]);
const artLayer = staticArt();

const html = HTML
  .replace('__ART__', function () { return artLayer; })
  .replace('__FRAMES__', function () { return JSON.stringify(colorFrames); })
  .replace('__FPS__', function () { return String(FPS); })
  .replace('__RAMP__', function () { return JSON.stringify(RAMP); })
  .replace('__LUM__', function () {
    return 'var LO = ' + LO + ', HI = ' + HI + ', GAMMA = ' + GAMMA +
           ', RN = ' + RN + ', SPAN = ' + SPAN + ';';
  })
  .replace(/__NL__/g, function () { return String.fromCharCode(92) + 'n'; });
fs.writeFileSync(DIR + 'gioconda_mano.html', html, 'utf8');

// --- volcado del fotograma de referencia (lo usa test_mano.js) ---
const poseF = AT >= 0 ? Math.round(AT) : Math.round(FRAMES * 0.30);
const asciiRows = posedASCII(shots[poseF]);
const hexRows = posedHex(shots[poseF]);
fs.writeFileSync(DIR + 'probe_mano.txt',
  'fotograma=' + poseF + ' ventana=' + [WIN.x0, WIN.y0, WW, WH].join(',') +
  ' frames=' + FRAMES + ' fps=' + FPS + '\n' + asciiRows.join('\n') + '\n', 'utf8');
fs.writeFileSync(DIR + 'probe_mano_color.txt', hexRows.join('\n') + '\n', 'utf8');

if (DEBUG) {
  for (const it of frameInfo) {
    if (it.f % 5 === 0) {
      console.log('  f' + String(it.f).padStart(3) + '  celdas=' + String(it.cells).padStart(4) +
        '  rle=' + String(it.bytes).padStart(5) + ' B  desp=' + it.maxDisp.toFixed(2) +
        '  tap=' + params(it.f).fingers.map(o => o.tap.toFixed(4)).join(' '));
    }
  }
}

const msFrames = Date.now() - t0;
const avgCells = Math.round(frameInfo.reduce((s, i) => s + i.cells, 0) / FRAMES);
let top = frameInfo[0];
for (const it of frameInfo) if (it.maxDisp > top.maxDisp) top = it;
const maxDisp = top.maxDisp;
console.log('OK  mano  ' + COLS + 'x' + ROWS + '  ventana=' +
  [WIN.x0, WIN.y0, WW, WH].join(',') + '  frames=' + FRAMES + ' a ' + FPS + ' fps' +
  '  ' + (html.length / 1024).toFixed(0) + ' KB  en ' + msFrames + ' ms' +
  '  celdas/frame=' + avgCells + '  desplazamiento max=' + maxDisp.toFixed(2) +
  ' celdas (f' + top.f + ')');


// ---------------- 9. volcados PNG (sin dependencias) ----------------
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngWrite(file, W, H, rgb) {
  const rawBuf = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    rawBuf[y * (W * 3 + 1)] = 0;
    rgb.copy(rawBuf, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rawBuf)),
    chunk('IEND', Buffer.alloc(0))
  ]));
}

// una ventana a imagen ampliada: 1 celda = S x S px
function windowPNG(fr, S) {
  const W = fr.w * S, H = fr.h * S;
  const buf = Buffer.alloc(W * H * 3);
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      const o = (y * fr.w + x) * 3;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const d = ((y * S + sy) * W + (x * S + sx)) * 3;
          buf[d] = fr.rgb[o]; buf[d + 1] = fr.rgb[o + 1]; buf[d + 2] = fr.rgb[o + 2];
        }
      }
    }
  }
  return { W, H, buf };
}

// hoja de contactos: varias poses en fila (para mirar el movimiento)
function sheetPNG(list, S) {
  const fr = shots[0];
  const tw = fr.w * S, th = fr.h * S, pad = 3;
  const cols = Math.min(4, list.length), rows = Math.ceil(list.length / cols);
  const W = cols * tw + (cols + 1) * pad, H = rows * th + (rows + 1) * pad;
  const buf = Buffer.alloc(W * H * 3, 24);
  list.forEach((f, k) => {
    const t = windowPNG(shots[f], S);
    const ox = pad + (k % cols) * (tw + pad), oy = pad + Math.floor(k / cols) * (th + pad);
    for (let y = 0; y < th; y++) t.buf.copy(buf, ((oy + y) * W + ox) * 3, y * tw * 3, (y + 1) * tw * 3);
  });
  return { W, H, buf };
}

// --diff file.png : mapa de cuanto se mueve cada celda de la ventana (gris).
// Sirve para afinar la geometria: lo blanco es lo que se mueve, lo negro lo que
// se queda quieto.
if (DIFF) {
  const S = Math.max(1, Math.round(PNG_SCALE));
  const mx = new Float32Array(WW * WH);
  for (let f = 0; f < FRAMES; f++) {
    const P = params(f);
    for (let y = 0; y < WH; y++) {
      for (let x = 0; x < WW; x++) {
        const d = fieldAt(WIN.x0 + x + 0.5, WIN.y0 + y + 0.5, P);
        const m = Math.hypot(d.dx, d.dy);
        if (m > mx[y * WW + x]) mx[y * WW + x] = m;
      }
    }
  }
  const fake = { w: WW, h: WH, rgb: new Uint8Array(WW * WH * 3) };
  for (let y = 0; y < WH; y++) {
    for (let x = 0; x < WW; x++) {
      const i = y * WW + x, o = i * 3;
      const c = G[WIN.y0 + y][WIN.x0 + x];
      const k = Math.min(0.88, mx[i] / 1.0 * 0.88);
      fake.rgb[o] = Math.round(c[0] * (1 - k) + 255 * k);
      fake.rgb[o + 1] = Math.round(c[1] * (1 - k) + 40 * k);
      fake.rgb[o + 2] = Math.round(c[2] * (1 - k) + 40 * k);
    }
  }
  const img = windowPNG(fake, S);
  pngWrite(DIFF, img.W, img.H, img.buf);
  console.log('PNG ' + DIFF + '  ' + img.W + 'x' + img.H +
    '  mapa de movimiento de la ventana (blanco = 1.2 celdas o mas)');
}

if (PNG) {
  const S = Math.max(1, Math.round(PNG_SCALE));
  const img = windowPNG(shots[poseF], S);
  pngWrite(PNG, img.W, img.H, img.buf);
  console.log('PNG ' + PNG + '  ' + img.W + 'x' + img.H + '  fotograma ' + poseF +
    '  (1 celda = ' + S + ' px)');
}
if (SHEET) {
  const S = Math.max(1, Math.round(PNG_SCALE));
  const n = Math.max(2, Math.round(argNum('sheetn', 8)));
  const list = [];
  for (let k = 0; k < n; k++) list.push(Math.round(k * FRAMES / n) % FRAMES);
  const img = sheetPNG(list, S);
  pngWrite(SHEET, img.W, img.H, img.buf);
  console.log('PNG ' + SHEET + '  ' + img.W + 'x' + img.H + '  fotogramas ' + list.join(','));
}


// ---------------- 10. comprobacion sin navegador ----------------
// Vuelve a leer el HTML escrito y lo deshace: la capa estatica debe tener todas
// las celdas del cuadro, cada fotograma debe decodificar exactamente lo que
// pinto renderFrame(), el bucle tiene que cerrar y la mano no debe irse de madre.
if (CHECK) {
  const errs = [];
  const note = (ok, txt) => { console.log((ok ? '  ok   ' : '  MAL  ') + txt); if (!ok) errs.push(txt); };

  const out = fs.readFileSync(DIR + 'gioconda_mano.html', 'utf8');

  // 1) no quedan marcadores ni trucos de plantilla
  note(out.indexOf('__ART__') < 0 && out.indexOf('__FRAMES__') < 0 &&
       out.indexOf('__FPS__') < 0 && out.indexOf('__RAMP__') < 0 &&
       out.indexOf('__LUM__') < 0 && out.indexOf('__NL__') < 0,
    'sin marcadores pendientes en el HTML');

  // 2) capa estatica: todos los glifos del cuadro, ni uno mas
  const a0 = out.indexOf('<pre id="art">') + 14;
  const a1 = out.indexOf('</pre>', a0);
  const art = out.slice(a0, a1);
  const artCells = art.replace(/<\/?span[^>]*>/g, '').replace(/&amp;/g, '&')
                      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n/g, '');
  note(artCells.length === ROWS * COLS,
    'capa estatica ' + artCells.length + ' glifos (esperados ' + (ROWS * COLS) + ')');
  let artBad = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = G[y][x];
      const ch = RAMP[toIdx(clampByte(c[0]) & 0xF8, clampByte(c[1]) & 0xF8, clampByte(c[2]) & 0xF8)];
      if (artCells.charAt(y * COLS + x) !== ch) artBad++;
    }
  }
  note(artBad === 0, 'capa estatica identica al cuadro (' + artBad + ' celdas distintas)');

  // 3) los fotogramas del HTML decodifican igual que los del generador
  const f0 = out.indexOf('var F = ') + 8;
  const f1 = out.indexOf(';\nvar FPS', f0);
  let emb = null;
  try { emb = JSON.parse(out.slice(f0, f1)); } catch (e) { /* se avisa abajo */ }
  note(Array.isArray(emb) && emb.length === FRAMES,
    'fotogramas incrustados: ' + (emb ? emb.length : 'JSON ilegible') + ' (esperados ' + FRAMES + ')');

  let mism = 0, moved = 0;
  for (let f = 0; emb && f < FRAMES; f++) {
    const fr = shots[f], e = emb[f];
    if (!e || e.length !== 5 || e[0] !== fr.x0 || e[1] !== fr.y0 || e[2] !== fr.w || e[3] !== fr.h) {
      mism += fr.w * fr.h;
      continue;
    }
    const u = Buffer.from(e[4], 'base64');
    const got = new Uint8Array(fr.w * fr.h * 3);
    for (let y = 0; y < fr.h; y++) {
      for (let x = 0; x < fr.w; x++) {
        const c = G[fr.y0 + y][fr.x0 + x], o = (y * fr.w + x) * 3;
        got[o] = q8(c[0]); got[o + 1] = q8(c[1]); got[o + 2] = q8(c[2]);
      }
    }
    let p = 0;
    while (p + 6 <= u.length) {
      const y = u[p] | (u[p + 1] << 8), x = u[p + 2] | (u[p + 3] << 8);
      const cnt = u[p + 4] | (u[p + 5] << 8);
      p += 6;
      for (let j = 0; j < cnt; j++, p += 3) {
        const ry = y - fr.y0, rx = x - fr.x0 + j;
        if (ry < 0 || ry >= fr.h || rx < 0 || rx >= fr.w) { mism++; continue; }
        const o = (ry * fr.w + rx) * 3;
        got[o] = u[p]; got[o + 1] = u[p + 1]; got[o + 2] = u[p + 2];
        moved++;
      }
    }
    if (p !== u.length) mism++;
    for (let i = 0; i < got.length; i++) if (got[i] !== fr.rgb[i]) mism++;
  }
  note(mism === 0, 'RLE de los ' + FRAMES + ' fotogramas reconstruye la ventana (' +
    mism + ' bytes distintos, ' + Math.round(moved / FRAMES) + ' celdas movidas/fotograma)');

  // 4) el bucle cierra: el paso del ultimo fotograma al primero es como los demas
  const P0 = params(0), PL = params(FRAMES - 1);
  const dRock = Math.abs(PL.rock - P0.rock);
  let dTap = 0;
  for (let k = 0; k < FINGERS.length; k++) {
    dTap = Math.max(dTap, Math.abs(PL.fingers[k].mcp - P0.fingers[k].mcp));
  }
  note(dRock < 0.004 && dTap < 0.004,
    'bucle cerrado: salto de vuelta ' + (dRock * 180 / Math.PI).toFixed(2) + ' grados / ' +
    (dTap * 180 / Math.PI).toFixed(2) + ' grados en los dedos');

  // 5) el movimiento: ni quieto ni tembloroso
  let stepMax = 0, stepF = 0;
  for (let f = 1; f < FRAMES; f++) {
    const d = Math.abs(frameInfo[f].maxDisp - frameInfo[f - 1].maxDisp);
    if (d > stepMax) { stepMax = d; stepF = f; }
  }
  const avgCellsMoved = frameInfo.reduce((s, i) => s + i.cells, 0) / FRAMES;
  note(maxDisp > 0.45 && maxDisp < 2.6,
    'desplazamiento maximo ' + maxDisp.toFixed(2) + ' celdas (f' + top.f + ')');
  note(stepMax < 0.45, 'salto maximo entre fotogramas ' + stepMax.toFixed(2) +
    ' celdas (f' + stepF + ')');
  note(avgCellsMoved > 40 && avgCellsMoved < WW * WH,
    'celdas que cambian por fotograma: ' + Math.round(avgCellsMoved) +
    ' de ' + (WW * WH) + ' de la ventana');
  note(html.length < 4 * 1024 * 1024,
    'tamano del HTML ' + (out.length / 1024).toFixed(0) + ' KB');

  console.log(errs.length ? 'FALLO: ' + errs.length + ' comprobacion(es)' : 'COMPROBADO: todo en orden');
  if (errs.length) process.exitCode = 1;
}

