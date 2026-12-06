param(
  [double]$FX0 = 0.10,
  [double]$FY0 = 0.62,
  [double]$FW  = 0.64,
  [double]$FH  = 0.36,
  [string]$Out = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\crop_manos.png",
  [int]$Scale = 2
)
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile("C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\mona.jpg")
$x0 = [int]($src.Width * $FX0)
$y0 = [int]($src.Height * $FY0)
$w  = [int]($src.Width * $FW)
$h  = [int]($src.Height * $FH)
$bmp = New-Object System.Drawing.Bitmap ([int]($w * $Scale)), ([int]($h * $Scale))
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$dst = New-Object System.Drawing.Rectangle 0, 0, ([int]($w * $Scale)), ([int]($h * $Scale))
$srcR = New-Object System.Drawing.Rectangle $x0, $y0, $w, $h
$g.DrawImage($src, $dst, $srcR, [System.Drawing.GraphicsUnit]::Pixel)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $src.Dispose()
Write-Output ("$Out  crop={0}x{1} desde {2},{3} (img {4}x{5})" -f $w, $h, $x0, $y0, $src.Width, $src.Height)
