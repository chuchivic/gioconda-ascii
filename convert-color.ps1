param(
  [string]$Image   = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\mona.jpg",
  [int]$Cols       = 170,
  [string]$OutHtml = "",
  [string]$OutAnsi = "",
  [double]$Gamma   = 0.90,
  [double]$Boost   = 1.30,
  [double]$CellAspect = 0.5
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$dir = Split-Path $Image
if ([string]::IsNullOrWhiteSpace($OutHtml)) { $OutHtml = Join-Path $dir "gioconda_color.html" }
if ([string]::IsNullOrWhiteSpace($OutAnsi)) { $OutAnsi = Join-Path $dir "gioconda_color.ans" }

$src    = [System.Drawing.Bitmap]::FromFile($Image)
$aspect = $src.Height / $src.Width
$rows   = [int][Math]::Round($Cols * $aspect * $CellAspect)
if ($rows -lt 1) { $rows = 1 }

$tmp = [System.Drawing.Bitmap]::new($Cols, $rows)
$g   = [System.Drawing.Graphics]::FromImage($tmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.DrawImage($src, [System.Drawing.Rectangle]::new(0, 0, $Cols, $rows))
$g.Dispose()

$ramp = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^. '
$n = $ramp.Length - 1

# luminancia para elegir el glifo + histograma para el estiramiento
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
$total = $rows * $Cols
$lo = 0; $hi = 255
$acc = 0
for ($i = 0; $i -lt 256; $i++) { $acc += $hist[$i]; if ($acc -ge ($total * 0.02)) { $lo = $i; break } }
$acc = 0
for ($i = 0; $i -lt 256; $i++) { $acc += $hist[$i]; if ($acc -ge ($total * 0.98)) { $hi = $i; break } }
if ($hi -le $lo) { $lo = 0; $hi = 255 }

$ansi = [System.Text.StringBuilder]::new(2MB)
$html = [System.Text.StringBuilder]::new(2MB)
$esc  = [char]27

for ($y = 0; $y -lt $rows; $y++) {
  for ($x = 0; $x -lt $Cols; $x++) {
    $c = $tmp.GetPixel($x, $y)

    # glifo por luminancia (denso = claro, para fondo oscuro)
    $v = ($lum[$y * $Cols + $x] - $lo) / ($hi - $lo)
    if ($v -lt 0) { $v = 0 } elseif ($v -gt 1) { $v = 1 }
    $v = [Math]::Pow($v, $Gamma)
    $idx = [int][Math]::Round((1 - $v) * $n)
    if ($idx -lt 0) { $idx = 0 } elseif ($idx -gt $n) { $idx = $n }
    $ch = [string]$ramp[$idx]

    # color real del píxel (con un pequeño realce para que se lea en negro)
    $r = [int][Math]::Min(255, $c.R * $Boost)
    $gg = [int][Math]::Min(255, $c.G * $Boost)
    $b = [int][Math]::Min(255, $c.B * $Boost)

    [void]$ansi.Append("$esc[38;2;$r;$gg;${b}m").Append($ch)

    if ($ch -eq ' ') {
      [void]$html.Append(' ')
    } else {
      $e = $ch.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;')
      $hex = ('{0:x2}{1:x2}{2:x2}' -f $r, $gg, $b)
      [void]$html.Append('<span style="color:#').Append($hex).Append('">').Append($e).Append('</span>')
    }
  }
  [void]$ansi.Append("$esc[0m`n")
  [void]$html.Append("`n")
}
[void]$ansi.Append("$esc[0m")

$art = $html.ToString()

$tpl = @'
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>La Gioconda en ASCII a color (Leonardo da Vinci)</title>
<style>
  html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}
  #wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
  #art{margin:0;display:block;width:max-content;white-space:pre;
       font-family:"Cascadia Mono",Consolas,"DejaVu Sans Mono","Courier New",monospace;
       line-height:0.92;letter-spacing:0;font-size:16px;font-weight:600}
  #hint{position:fixed;bottom:5px;left:50%;transform:translateX(-50%);
        font:10px/1 monospace;color:#3a352c;letter-spacing:.18em;white-space:nowrap}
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

$utf8 = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($OutHtml, $tpl.Replace('__ART__', $art), $utf8)
[System.IO.File]::WriteAllText($OutAnsi, $ansi.ToString(), $utf8)

Write-Output ("OK color cols=$Cols rows=$rows html=" + $OutHtml)
