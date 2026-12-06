// Volcado de una zona de la rejilla de color (gioconda_color.ans) con regla,
// para situar la mano pintada en unidades del cuadro. Uso:
//   node dump_grid.js [x0] [x1] [y0] [y1]      (en celdas de la rejilla)
const fs = require('fs');
const DIR = __dirname + require('path').sep;
const raw = fs.readFileSync(DIR + 'gioconda_color.ans', 'utf8');
const re = /\x1b\[38;2;(\d+);(\d+);(\d+)m([\s\S])/g;
const lines = raw.split(/\r?\n/).filter(l => l.indexOf('\x1b[38;2;') >= 0);
const G = lines.map(line => {
  const cells = []; re.lastIndex = 0; let m;
  while ((m = re.exec(line)) !== null) cells.push([+m[1], +m[2], +m[3]]);
  return cells;
});
const ROWS = G.length, COLS = Math.min.apply(null, G.map(r => r.length));
const RAMP = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^. ';
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
// percentiles 2/98 como en gen_anim.js
const hist = new Array(256).fill(0);
for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) hist[Math.min(255, Math.round(lum(...G[y][x])))]++;
const total = ROWS * COLS; let acc = 0, LO = 0, HI = 255;
for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * 0.02) { LO = i; break; } }
acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * 0.98) { HI = i; break; } }
const RN = RAMP.length - 1, SPAN = HI - LO, GAMMA = 0.90;
function ch(r, g, b) {
  let v = (lum(r, g, b) - LO) / SPAN; v = v < 0 ? 0 : v > 1 ? 1 : v;
  v = Math.pow(v, GAMMA); return RAMP[Math.round((1 - v) * RN)];
}
const a = process.argv.slice(2).map(Number);
const X0 = a[0] ?? 40, X1 = a[1] ?? 110, Y0 = a[2] ?? 88, Y1 = a[3] ?? 122;

// --- PNG sin dependencias (zlib): volcado de la zona a imagen ampliada -------
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngWrite(path, W, H, rgb) {
  const zlib = require('zlib');
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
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
  fs.writeFileSync(path, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]));
}
const hexOut = process.argv.indexOf('--png');
if (hexOut >= 0) {
  const S = parseInt(process.argv[hexOut + 1] || '8', 10);
  const W = (X1 - X0) * S, H = (Y1 - Y0) * S;
  const rgb = Buffer.alloc(W * H * 3);
  for (let y = Y0; y < Y1; y++) {
    for (let x = X0; x < X1; x++) {
      const c = G[y][x];
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const o = (((y - Y0) * S + sy) * W + ((x - X0) * S + sx)) * 3;
          rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
        }
      }
    }
  }
  // rejilla tenue cada 5 celdas para poder leer coordenadas
  for (let x = X0; x < X1; x++) {
    if (x % 5) continue;
    for (let yy = 0; yy < H; yy++) {
      const o = (yy * W + (x - X0) * S) * 3;
      rgb[o] = Math.min(255, rgb[o] + 70); rgb[o + 1] = Math.min(255, rgb[o + 1] + 70); rgb[o + 2] = Math.min(255, rgb[o + 2] + 70);
    }
  }
  for (let y = Y0; y < Y1; y++) {
    if (y % 5) continue;
    for (let xx = 0; xx < W; xx++) {
      const o = (((y - Y0) * S) * W + xx) * 3;
      rgb[o] = Math.min(255, rgb[o] + 70); rgb[o + 1] = Math.min(255, rgb[o + 1] + 70); rgb[o + 2] = Math.min(255, rgb[o + 2] + 70);
    }
  }
  const out = process.argv[hexOut + 2] || (DIR + 'region_grid.png');
  pngWrite(out, W, H, rgb);
  console.log('PNG ' + out + '  ' + W + 'x' + H + '  celdas x=' + X0 + '..' + (X1 - 1) + ' y=' + Y0 + '..' + (Y1 - 1) + '  (1 celda = ' + S + ' px)');
  process.exit(0);
}
let head = '     ';
for (let x = X0; x < X1; x++) head += (x % 10 === 0 ? String(Math.floor(x / 10) % 10) : (x % 5 === 0 ? '+' : '.'));
console.log('COLS=' + COLS + ' ROWS=' + ROWS + '  YMAX=' + (2 * ROWS / COLS).toFixed(3));
console.log(head);
for (let y = Y0; y < Y1; y++) {
  let s = String(y).padStart(3) + ' Y=' + (2 * y / COLS).toFixed(3) + ' |';
  for (let x = X0; x < X1; x++) s += ch(...G[y][x]);
  console.log(s);
}
