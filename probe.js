// Sonda: lee gioconda_color.ans (170 columnas con RGB real) y localiza las manos
const fs = require('fs');
const DIR = 'C:\\Users\\chuchivic\\.cline\\data\\workspaces\\chat\\gioconda-ascii\\';

const raw = fs.readFileSync(DIR + 'gioconda_color.ans', 'utf8');
const re = /\x1b\[38;2;(\d+);(\d+);(\d+)m([\s\S])/g;
const lines = raw.split(/\r?\n/).filter(l => l.indexOf('\x1b[38;2;') >= 0);

const grid = lines.map(line => {
  const cells = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(line)) !== null) cells.push([+m[1], +m[2], +m[3], m[4]]);
  return cells;
});

const RC = grid.length;
const CC = Math.min.apply(null, grid.map(r => r.length));
let out = '';
out += 'filas=' + RC + '  cols(min)=' + CC + '\n';
out += 'largos: ' + grid.slice(0, 5).map(r => r.length).join(',') + ' ... ' + grid.slice(-3).map(r => r.length).join(',') + '\n';

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// percentiles 2/98 como convert.ps1
const hist = new Array(256).fill(0);
let n = 0;
for (const row of grid) for (const c of row) { hist[Math.min(255, Math.round(lum(c[0], c[1], c[2])))]++; n++; }
let acc = 0, lo = 0, hi = 255;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.02) { lo = i; break; } }
acc = 0;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.98) { hi = i; break; } }
out += 'lo=' + lo + ' hi=' + hi + ' celdas=' + n + '\n';

const RAMP = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^. ';
const RN = RAMP.length - 1;
const GAMMA = 0.90;
function toChar(r, g, b) {
  let v = (lum(r, g, b) - lo) / (hi - lo);
  v = v < 0 ? 0 : v > 1 ? 1 : v;
  v = Math.pow(v, GAMMA);
  let idx = Math.round((1 - v) * RN);
  idx = idx < 0 ? 0 : idx > RN ? RN : idx;
  return RAMP[idx];
}

// mapa de la mitad inferior para localizar las manos
out += '\n--- mitad inferior (filas ' + Math.round(RC * 0.55) + '..' + (RC - 1) + ') ---\n';
for (let y = Math.round(RC * 0.55); y < RC; y++) {
  let s = '';
  for (let x = 0; x < CC; x++) { const c = grid[y][x]; s += toChar(c[0], c[1], c[2]); }
  out += String(y).padStart(3, ' ') + '|' + s + '|\n';
}

// medias de RGB en cajas candidatas (x0,x1,y0,y1 en fraccion 0..1)
const boxes = {
  'mano_izq_a': [0.30, 0.50, 0.80, 0.86],
  'mano_izq_b': [0.34, 0.55, 0.83, 0.90],
  'mano_der_a': [0.52, 0.70, 0.85, 0.92],
  'mano_der_b': [0.55, 0.75, 0.88, 0.95],
  'pecho_arriba': [0.42, 0.60, 0.70, 0.76],
  'vestido_oscuro': [0.10, 0.25, 0.75, 0.85],
  'fondo_tela': [0.86, 0.96, 0.55, 0.62],
};
out += '\n--- medias RGB por caja ---\n';
for (const k in boxes) {
  const b = boxes[k];
  let sr = 0, sg = 0, sb = 0, cnt = 0;
  const x0 = Math.round(b[0] * CC), x1 = Math.round(b[1] * CC);
  const y0 = Math.round(b[2] * RC), y1 = Math.round(b[3] * RC);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const c = grid[y][x]; sr += c[0]; sg += c[1]; sb += c[2]; cnt++;
  }
  out += k.padEnd(14) + ' rgb=' + Math.round(sr / cnt) + ',' + Math.round(sg / cnt) + ',' + Math.round(sb / cnt) +
         '  lum=' + Math.round(lum(sr / cnt, sg / cnt, sb / cnt)) + '  cols ' + x0 + '-' + x1 + ' filas ' + y0 + '-' + y1 + '\n';
}

fs.writeFileSync(DIR + 'probe_out.txt', out, 'utf8');
