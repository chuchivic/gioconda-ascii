param(
  [string]$In  = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\probe_pose.txt",
  [string]$Out = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\probe_pose.png",
  [int]$Skip = 2,
  [int]$CW = 4,
  [int]$CH = 8
)
Add-Type -AssemblyName System.Drawing
$ramp = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^. '
$lines = @(Get-Content -LiteralPath $In -Encoding UTF8 | Select-Object -Skip $Skip)
$rows = $lines.Count
$cols = 0
foreach ($l in $lines) { if ($l.Length -gt $cols) { $cols = $l.Length } }

$bmp = New-Object System.Drawing.Bitmap ([int]($cols * $CW)), ([int]($rows * $CH))
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(0, 0, 0))
$brushes = @{}
for ($i = 0; $i -le $ramp.Length - 1; $i++) {
  $v = [int](255 * (1 - $i / ($ramp.Length - 1)))
  $brushes[$i] = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($v, $v, $v))
}
$black = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::Black)

for ($y = 0; $y -lt $rows; $y++) {
  $line = $lines[$y]
  for ($x = 0; $x -lt $line.Length; $x++) {
    $i = $ramp.IndexOf($line[$x])
    if ($i -lt 0) { $br = $black } else { $br = $brushes[$i] }
    $g.FillRectangle($br, [int]($x * $CW), [int]($y * $CH), $CW, $CH)
  }
}
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
"$Out  ${cols}x${rows}"
