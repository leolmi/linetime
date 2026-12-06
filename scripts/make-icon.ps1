# Genera apps/web/public/icon.png (icona della finestra) e favicon.ico (PNG incorporato) per linetime.
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$pub = Join-Path $root 'apps/web/public'
$S = 256
$bmp = New-Object System.Drawing.Bitmap $S, $S
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::Transparent)

# quadrato arrotondato blu (--primary)
$r = 56; $path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddArc(8, 8, $r, $r, 180, 90); $path.AddArc($S - 8 - $r, 8, $r, $r, 270, 90)
$path.AddArc($S - 8 - $r, $S - 8 - $r, $r, $r, 0, 90); $path.AddArc(8, $S - 8 - $r, $r, $r, 90, 90)
$path.CloseFigure()
$g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(47, 111, 222))), $path)

# linea del tempo con tre fasi di lunghezza diversa
$white = [System.Drawing.Color]::White
$pen = New-Object System.Drawing.Pen $white, 14
$pen.StartCap = 'Round'; $pen.EndCap = 'Round'
$g.DrawLine($pen, 48, 128, 208, 128)
$soft = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(220, 232, 252))
$g.FillRectangle($soft, 48, 72, 60, 34)
$g.FillRectangle($soft, 108, 150, 100, 34)
foreach ($x in 48, 108, 208) { $g.FillEllipse((New-Object System.Drawing.SolidBrush $white), $x - 14, 114, 28, 28) }
$g.Dispose()

$png = Join-Path $pub 'icon.png'
$bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)

# favicon.ico: intestazione ICO con una sola immagine PNG 256x256
$data = [System.IO.File]::ReadAllBytes($png)
$ms = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $ms
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]1)
$w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0)
$w.Write([UInt16]1); $w.Write([UInt16]32); $w.Write([UInt32]$data.Length); $w.Write([UInt32]22)
$w.Write($data); $w.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $pub 'favicon.ico'), $ms.ToArray())
