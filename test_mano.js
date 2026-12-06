// Comprueba gioconda_mano.html sin navegador: ejecuta el JS del reproductor con
// un DOM minimo, dibuja un fotograma y lo compara celda a celda con
// probe_mano_color.txt (color) y probe_mano.txt (glifos), que produce
// gen_mano.js a partir del modelo.
//
//   node gen_mano.js --at 36        (deja los volcados de ese fotograma)
//   node test_mano.js 36
const fs = require('fs');
const path = require('path');
const DIR = __dirname + path.sep;

const html = fs.readFileSync(DIR + 'gioconda_mano.html', 'utf8');
const s0 = html.indexOf('<script>') + 8;
const s1 = html.lastIndexOf('</script>');
const code = html.slice(s0, s1);

// --- DOM de mentira ------------------------------------------------------
const els = {};
function mkEl(id) {
  const el = { id, style: {}, className: '', innerHTML: '', textContent: '',
    getBoundingClientRect: () => ({ width: 1000, height: 1500 }) };
  els[id] = el;
  return el;
}
const document = {
  getElementById: (id) => els[id] || mkEl(id),
  createElement: () => ({ getContext: () => ({ font: '', measureText: () => ({ width: 60 }) }) }),
  documentElement: {}, fullscreenElement: null,
  exitFullscreen: () => {}
};
mkEl('art'); mkEl('ov'); mkEl('stage'); mkEl('hint');
document.getElementById('art').innerHTML = 'ESTATICO';

const getComputedStyle = () => ({ fontFamily: 'monospace', fontSize: '16px' });
const noop = () => {};
const api = new Function('document', 'getComputedStyle', 'requestAnimationFrame',
  'setTimeout', 'addEventListener', 'innerWidth', 'innerHeight', 'atob',
  code + '\nreturn { draw: drawFrame, F: F, fps: FPS, at: function(){ return i; } };'
)(document, getComputedStyle, noop, noop, noop, 1000, 800,
  (s) => Buffer.from(s, 'base64').toString('binary'));

// --- lectura de los volcados del modelo ----------------------------------
const head = fs.readFileSync(DIR + 'probe_mano.txt', 'utf8');
const poseF = Number((head.match(/fotograma=(\d+)/) || [])[1]);
const txtRows = head.split('\n').slice(1);
const hexRows = fs.readFileSync(DIR + 'probe_mano_color.txt', 'utf8').split('\n');

// --- parser de la capa de spans -----------------------------------------
function parseLayer(str) {
  const rows = [];
  for (const line of str.split('\n')) {
    const cells = [];
    let p = 0;
    while (p < line.length) {
      if (line.startsWith('<span style="color:#', p)) {
        const q = line.indexOf('">', p);
        const hex = line.slice(p + 20, q);
        const end = line.indexOf('</span>', q + 2);
        let txt = line.slice(q + 2, end);
        txt = txt.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        for (const ch of txt) cells.push([ch, hex]);
        p = end + 7;
      } else {
        cells.push([line[p], null]);
        p++;
      }
    }
    rows.push(cells);
  }
  return rows;
}

const staticHtml = html.match(/<pre id="art">([\s\S]*?)<\/pre>/)[1];
const layer = parseLayer(staticHtml);

const argF = process.argv.slice(2).filter(a => /^\d+$/.test(a))[0];
const want = argF !== undefined ? Number(argF) : poseF;
if (argF !== undefined && poseF !== want) {
  console.log('aviso: probe_mano.txt es del fotograma ' + poseF +
    '; para comparar el ' + want + ' ejecuta antes  node gen_mano.js --at ' + want);
}
api.draw(want);
const f = api.F[want] || null;
const ovRows = parseLayer(document.getElementById('ov').innerHTML);
const x0 = f ? f[0] : -1e9, y0 = f ? f[1] : -1e9;

// --- comparacion ---------------------------------------------------------
let bad = 0, badCh = 0, checked = 0, maxd = 0, ovCells = 0;
const dump = [];
for (let y = 0; y < hexRows.length && y < 127; y++) {
  const hex = (hexRows[y] || '').split(' ');
  const glyphs = txtRows[y] || '';
  const line = [];
  for (let x = 0; x < hex.length; x++) {
    let ch = layer[y] && layer[y][x] ? layer[y][x][0] : ' ';
    let col = layer[y] && layer[y][x] ? layer[y][x][1] : null;
    const ry = y - y0, rx = x - x0;
    if (f && ovRows[ry] && rx >= 0 && rx < f[2]) {
      const ic = ovRows[ry][rx];
      if (ic && ic[1]) { ch = ic[0]; col = ic[1]; ovCells++; }
    }
    const got = col ? [parseInt(col.slice(0, 2), 16), parseInt(col.slice(2, 4), 16),
                       parseInt(col.slice(4, 6), 16)] : [0, 0, 0];
    const wnt = [parseInt(hex[x].slice(0, 2), 16), parseInt(hex[x].slice(2, 4), 16),
                 parseInt(hex[x].slice(4, 6), 16)];
    let d = 0;
    for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(got[k] - wnt[k]));
    if (d > maxd) maxd = d;
    if (d > 0) bad++;
    if (glyphs.charAt(x) !== ch) {
      badCh++;
      if (badCh < 4) console.log('glifo y=' + y + ' x=' + x +
        ' esperado "' + glyphs.charAt(x) + '" obtenido "' + ch + '"');
    }
    line.push(col || '000000');
    checked++;
  }
  dump.push(line.join(' '));
}
fs.writeFileSync(DIR + 'probe_html_mano.txt', dump.join('\n'), 'utf8');

// --- el reproductor debe poder pintar todos los fotogramas --------------
let rotos = 0, minOv = 1e9, maxOv = -1;
const todos = process.argv.indexOf('--todos') >= 0;
if (todos) {
  for (let k = 0; k < api.F.length; k++) {
    try {
      api.draw(k);
      const n = (document.getElementById('ov').innerHTML.match(/<span/g) || []).length;
      if (n < minOv) minOv = n;
      if (n > maxOv) maxOv = n;
      if (!api.F[k]) rotos++;
    } catch (e) {
      rotos++;
      console.log('fotograma ' + k + ': ' + e.message);
    }
  }
  api.draw(want);
}

const kb = (s) => (s.length / 1024).toFixed(0) + ' KB';
console.log('fotograma=' + want + '  caja=' + (f ? [x0, y0, f[2], f[3]].join(',') : 'sin mano') +
  '  celdas=' + checked + '  color_mal=' + bad + '  glifo_mal=' + badCh +
  '  dif_max=' + maxd + '  frames=' + api.F.length + '  fps=' + api.fps +
  '  celdas_ov=' + ovCells + '  ov=' + kb(document.getElementById('ov').innerHTML) +
  '  capa_estatica=' + kb(staticHtml) +
  (todos ? '  frames_rotos=' + rotos + '  spans_ov=' + minOv + '..' + maxOv : ''));
if (bad || badCh || checked === 0 || rotos) process.exitCode = 1;
