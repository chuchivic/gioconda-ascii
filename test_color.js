// Comprueba gioconda_color_anim.html sin navegador: ejecuta el JS del
// reproductor con un DOM minimo, pinta un fotograma y lo compara con
// probe_pose_color.txt (colores) y gioconda_anim_frames.txt (glifos).
const fs = require('fs');
const DIR = 'C:\\Users\\chuchivic\\.cline\\data\\workspaces\\chat\\gioconda-ascii\\';

const html = fs.readFileSync(DIR + 'gioconda_color_anim.html', 'utf8');
const a = html.indexOf('<script>') + 8;
const b = html.lastIndexOf('</script>');
let code = html.slice(a, b);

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
  code + '\nreturn { draw: drawFrame, F: F, frame: function(){ return i; } };'
)(document, getComputedStyle, noop, noop, noop, 1000, 800,
  (s) => Buffer.from(s, 'base64').toString('binary'));

const staticHtml = html.match(/<pre id="art">([\s\S]*?)<\/pre>/)[1];
const ovHtml = document.getElementById('ov').innerHTML;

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

const layer = parseLayer(staticHtml);
const hexRows = fs.readFileSync(DIR + 'probe_pose_color.txt', 'utf8').split('\n');
const txtRows = fs.readFileSync(DIR + 'gioconda_anim_frames.txt', 'utf8').split('\n');

const at = Number(process.argv[2] || 52);
api.draw(at);
const f = api.F[at] || null;
const ovRows = parseLayer(document.getElementById('ov').innerHTML);
const x0 = f ? f[0] : -1e9, y0 = f ? f[1] : -1e9;
const nulos = api.F.filter(v => !v).length;

let bad = 0, badCh = 0, checked = 0, maxd = 0, ovCells = 0;
const dump = [];
for (let y = 0; y < hexRows.length; y++) {
  const hex = hexRows[y].split(' ');
  const want = txtRows[y] || '';
  const line = [];
  for (let x = 0; x < hex.length; x++) {
    let ch = layer[y] && layer[y][x] ? layer[y][x][0] : ' ';
    let col = layer[y] && layer[y][x] ? layer[y][x][1] : null;
    const ry = y - y0, rx = x - x0;
    if (f && ovRows[ry] && rx >= 0 && rx < f[2]) {
      const ic = ovRows[ry][rx];
      if (ic && ic[1]) { ch = ic[0]; col = ic[1]; ovCells++; }
    }
    const got = col ? [parseInt(col.slice(0, 2), 16), parseInt(col.slice(2, 4), 16), parseInt(col.slice(4, 6), 16)] : [0, 0, 0];
    const wnt = [parseInt(hex[x].slice(0, 2), 16), parseInt(hex[x].slice(2, 4), 16), parseInt(hex[x].slice(4, 6), 16)];
    let d = 0;
    for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(got[k] - wnt[k]));
    if (d > maxd) maxd = d;
    if (d > 8) bad++;
    if (want.charAt(x) !== ch) { badCh++; if (badCh < 4) console.log('glifo y=' + y + ' x=' + x + ' esperado "' + want.charAt(x) + '" obtenido "' + ch + '"'); }
    line.push((col || '000000'));
    checked++;
  }
  dump.push(line.join(' '));
}
fs.writeFileSync(DIR + 'probe_html_color.txt', dump.join('\n'), 'utf8');

// --- la version en ambar: cada fotograma debe ser el mismo texto que el modelo ---
let monoMal = 0;
{
  const monoHtml = fs.readFileSync(DIR + 'gioconda_anim.html', 'utf8');
  const s0 = monoHtml.indexOf('var F = ') + 8;
  const s1 = monoHtml.indexOf(';\nvar FPS', s0);
  const monoFrames = JSON.parse(monoHtml.slice(s0, s1));
  const a = (monoFrames[at] || '').split('\n');
  for (let y = 0; y < txtRows.length; y++) {
    const p = txtRows[y] || '', q = a[y] || '';
    for (let x = 0; x < Math.max(p.length, q.length); x++) if (p.charAt(x) !== q.charAt(x)) monoMal++;
  }
}

console.log('fotograma=' + at + '  caja=' + (f ? [x0, y0, f[2], f[3]].join(',') : 'sin mano') +
  '  celdas=' + checked + '  color_mal=' + bad + '  glifo_mal=' + badCh +
  '  mono_mal=' + monoMal +
  '  dif_max=' + maxd + '  frames=' + api.F.length + '  nulos=' + nulos +
  '  celdas_ov=' + ovCells + '  ov=' + (document.getElementById('ov').innerHTML.length / 1024).toFixed(1) + ' KB' +
  '  capa_estatica=' + (staticHtml.length / 1024).toFixed(0) + ' KB');
