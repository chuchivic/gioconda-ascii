param(
  [string]$Image   = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\mona.jpg",
  [int]$Cols       = 220,
  [string]$OutTxt  = "",
  [string]$OutHtml = "",
  [double]$Gamma   = 0.90,
  [double]$CellAspect = 0.5,
  [string]$Ramp = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^. ',
  [switch]$Invert,
  [switch]$NoHtml
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

if ([string]::IsNullOrWhiteSpace($OutTxt))  { $OutTxt  = Join-Path (Split-Path $Image) ("gioconda_" + $Cols + ".txt") }
if ([string]::IsNullOrWhiteSpace($OutHtml)) { $OutHtml = Join-Path (Split-Path $Image) "gioconda.html" }

$src    = [System.Drawing.Bitmap]::FromFile($Image)
$aspect = $src.Height / $src.Width
$rows   = [int][Math]::Round($Cols * $aspect * $CellAspect)
if ($rows -lt 1) { $rows = 1 }

# --- reescalado de alta calidad (promedia la imagen real) -------------------
$tmp = [System.Drawing.Bitmap]::new($Cols, $rows)
$g   = [System.Drawing.Graphics]::FromImage($tmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.DrawImage($src, [System.Drawing.Rectangle]::new(0, 0, $Cols, $rows))
$g.Dispose()

# --- luminancia + histograma ----------------------------------------------
$lum  = [double[]]::new($rows * $Cols)
$hist = [int[]]::new(256)
for ($y = 0; $y -lt $rows; $y++) {
  for ($x = 0; $x -lt $Cols; $x++) {
    $c = $tmp.GetPixel($x, $y)
    $v = 0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B
    $lum[$y * $Cols + $x] = $v
    $hist[[int]$v]++
  }
}

# --- estiramiento de contraste (percentiles 2% / 98%) ---------------------
$total = $rows * $Cols
$loCut = $total * 0.02
$hiCut = $total * 0.98
$lo = 0; $hi = 255
$acc = 0
for ($i = 0; $i -lt 256; $i++) { $acc += $hist[$i]; if ($acc -ge $loCut) { $lo = $i; break } }
$acc = 0
for ($i = 0; $i -lt 256; $i++) { $acc += $hist[$i]; if ($acc -ge $hiCut) { $hi = $i; break } }
if ($hi -le $lo) { $lo = 0; $hi = 255 }

# --- rampa de densidad: del oscuro (izq) al claro (der) -------------------
$ramp = $Ramp
$n = $ramp.Length - 1

$sb = [System.Text.StringBuilder]::new($rows * ($Cols + 2))
for ($y = 0; $y -lt $rows; $y++) {
  for ($x = 0; $x -lt $Cols; $x++) {
    $v = ($lum[$y * $Cols + $x] - $lo) / ($hi - $lo)
    if ($v -lt 0) { $v = 0 } elseif ($v -gt 1) { $v = 1 }
    $v = [Math]::Pow($v, $Gamma)
    $idx = [int][Math]::Round((1 - $v) * $n)
    if ($idx -lt 0) { $idx = 0 } elseif ($idx -gt $n) { $idx = $n }
    if ($Invert) { $idx = $n - $idx }
    [void]$sb.Append($ramp[$idx])
  }
  [void]$sb.Append("`n")
}
$art = $sb.ToString()

$utf8 = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($OutTxt, $art, $utf8)

# --- visor HTML a pantalla completa --------------------------------------
$esc = $art.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;')

$tpl = @'
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>La Gioconda en ASCII (Leonardo da Vinci)</title>
<style>
  html,body{margin:0;padding:0;height:100%;background:#07070a;overflow:hidden}
  #wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
  #art{margin:0;display:block;width:max-content;white-space:pre;
       font-family:"Cascadia Mono",Consolas,"DejaVu Sans Mono","Courier New",monospace;
       line-height:0.92;letter-spacing:0;font-size:16px;
       color:#d9c69c;text-shadow:0 0 9px rgba(255,208,130,.16)}
  #hint{position:fixed;bottom:5px;left:50%;transform:translateX(-50%);
        font:10px/1 monospace;color:#3f3a2f;letter-spacing:.18em;white-space:nowrap}
</style>
</head>
<body>
<div id="wrap"><pre id="art">__ART__</pre></div>
<div id="hint">F = PANTALLA COMPLETA &nbsp;/&nbsp; C = CUBRIR TODO &nbsp;/&nbsp; ESC = SALIR</div>
<script>
var art = document.getElementById('art');
var cover = false;
function fit(){
  art.style.fontSize = '100px';
  var w = art.getBoundingClientRect().width;
  var h = art.getBoundingClientRect().height;
  var s = cover ? Math.max(innerWidth / w, innerHeight / h)
                : Math.min(innerWidth / w, innerHeight / h);
  art.style.fontSize = (100 * s * 0.996) + 'px';
}
addEventListener('resize', fit);
document.fonts && document.fonts.ready.then(fit);
addEventListener('keydown', function(e){
  var k = e.key.toLowerCase();
  if (k === 'f') {
    if (!document.fullscreenElement) { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
    else { document.exitFullscreen(); }
  } else if (k === 'c') { cover = !cover; fit(); }
});
fit();
</script>
</body>
</html>
'@

if (-not $NoHtml) {
  [System.IO.File]::WriteAllText($OutHtml, $tpl.Replace('__ART__', $esc), $utf8)
}

Write-Output ("OK cols=$Cols rows=$rows lo=$lo hi=$hi txt=" + $OutTxt)
