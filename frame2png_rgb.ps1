param(
  [string]$In  = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\probe_pose_color.txt",
  [string]$Out = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\probe_pose_color.png",
  [int]$CW = 4,
  [int]$CH = 8
)
# Convierte un volcado de colores (rrggbb separados por espacios, una fila por
# linea) en un PNG de CW x CH pixeles por celda. Sirve para revisar la version
# a color sin abrir el navegador.
Add-Type -AssemblyName System.Drawing
$lines = @(Get-Content -LiteralPath $In -Encoding UTF8)
$rows  = $lines.Count
$cols  = 0
foreach ($l in $lines) { $n = ($l.Split(' ')).Count; if ($n -gt $cols) { $cols = $n } }

$bmp = New-Object System.Drawing.Bitmap ([int]($cols * $CW)), ([int]($rows * $CH))
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Black)
$cache = @{}
for ($y = 0; $y -lt $rows; $y++) {
  $parts = $lines[$y].Split(' ')
  for ($x = 0; $x -lt $parts.Count; $x++) {
    $h = $parts[$x]
    if ($h.Length -lt 6) { continue }
    $br = $cache[$h]
    if (-not $br) {
      $r  = [Convert]::ToInt32($h.Substring(0, 2), 16)
      $gg = [Convert]::ToInt32($h.Substring(2, 2), 16)
      $b  = [Convert]::ToInt32($h.Substring(4, 2), 16)
      $br = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($r, $gg, $b))
      $cache[$h] = $br
    }
    $g.FillRectangle($br, [int]($x * $CW), [int]($y * $CH), $CW, $CH)
  }
}
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
"$Out  ${cols}x${rows}"
