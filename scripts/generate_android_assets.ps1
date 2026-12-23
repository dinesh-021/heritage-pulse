param(
  [string]$TargetResDir = "C:\Users\dines\.gemini\antigravity\scratch\heritage-pulse\frontend\android\app\src\main\res"
)
Add-Type -AssemblyName System.Drawing

$resRoot = $TargetResDir

function Draw-Crest($g, [float]$cx, [float]$cy, [float]$size, [bool]$drawBg, [bool]$roundMask) {
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $bgBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 28, 25, 23))
  $amberBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 252, 211, 77))
  $goldBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 217, 119, 6))
  $stonePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 252, 211, 77)), ([float]([Math]::Max(2.0, $size * 0.045)))

  if ($drawBg) {
    if ($roundMask) {
      $g.Clear([System.Drawing.Color]::Transparent)
      $g.FillEllipse($bgBrush, 0, 0, $size, $size)
    } else {
      $g.Clear([System.Drawing.Color]::FromArgb(255, 28, 25, 23))
    }
  } else {
    $g.Clear([System.Drawing.Color]::Transparent)
  }

  $r = $size * 0.34
  # Outer subtle gold ring
  $g.DrawEllipse($stonePen, $cx - $r, $cy - $r, $r * 2, $r * 2)

  # Stylized Heritage Gopuram / Arch silhouette
  $pts = @(
    [System.Drawing.PointF]::new($cx - $size * 0.16, $cy + $size * 0.18),
    [System.Drawing.PointF]::new($cx - $size * 0.11, $cy - $size * 0.14),
    [System.Drawing.PointF]::new($cx, $cy - $size * 0.22),
    [System.Drawing.PointF]::new($cx + $size * 0.11, $cy - $size * 0.14),
    [System.Drawing.PointF]::new($cx + $size * 0.16, $cy + $size * 0.18)
  )
  $g.FillPolygon($goldBrush, $pts)

  # Inner serif-inspired "H" pillar glyph
  $font = New-Object System.Drawing.Font ("Georgia", ([float]($size * 0.30)), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = [System.Drawing.StringAlignment]::Center
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
  $g.DrawString("H", $font, $amberBrush, [System.Drawing.RectangleF]::new($cx - $r, $cy - $r, $r * 2, $r * 2), $fmt)

  $font.Dispose()
  $fmt.Dispose()
  $bgBrush.Dispose()
  $amberBrush.Dispose()
  $goldBrush.Dispose()
  $stonePen.Dispose()
}

$mipmaps = @{
  "mipmap-mdpi"    = @(48, 108)
  "mipmap-hdpi"    = @(72, 162)
  "mipmap-xhdpi"   = @(96, 216)
  "mipmap-xxhdpi"  = @(144, 324)
  "mipmap-xxxhdpi" = @(192, 432)
}

foreach ($dir in $mipmaps.Keys) {
  $sizes = $mipmaps[$dir]
  $iconSize = $sizes[0]
  $fgSize = $sizes[1]
  $folder = Join-Path $resRoot $dir

  # ic_launcher.png
  $bmp = New-Object System.Drawing.Bitmap $iconSize, $iconSize
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Draw-Crest $g ($iconSize / 2.0) ($iconSize / 2.0) $iconSize $true $false
  $bmp.Save((Join-Path $folder "ic_launcher.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()

  # ic_launcher_round.png
  $bmpR = New-Object System.Drawing.Bitmap $iconSize, $iconSize
  $gR = [System.Drawing.Graphics]::FromImage($bmpR)
  Draw-Crest $gR ($iconSize / 2.0) ($iconSize / 2.0) $iconSize $true $true
  $bmpR.Save((Join-Path $folder "ic_launcher_round.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $gR.Dispose(); $bmpR.Dispose()

  # ic_launcher_foreground.png
  $bmpF = New-Object System.Drawing.Bitmap $fgSize, $fgSize
  $gF = [System.Drawing.Graphics]::FromImage($bmpF)
  Draw-Crest $gF ($fgSize / 2.0) ($fgSize / 2.0) ($fgSize * 0.72) $false $false
  $bmpF.Save((Join-Path $folder "ic_launcher_foreground.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $gF.Dispose(); $bmpF.Dispose()
}

$splashDirs = Get-ChildItem $resRoot -Directory | Where-Object { $_.Name -like "drawable*" }
foreach ($sd in $splashDirs) {
  $splashPath = Join-Path $sd.FullName "splash.png"
  if (Test-Path $splashPath) {
    $orig = [System.Drawing.Image]::FromFile($splashPath)
    $w = $orig.Width; $h = $orig.Height
    $orig.Dispose()

    $bmpS = New-Object System.Drawing.Bitmap $w, $h
    $gS = [System.Drawing.Graphics]::FromImage($bmpS)
    $gS.Clear([System.Drawing.Color]::FromArgb(255, 28, 25, 23))
    $crestSize = [Math]::Min($w, $h) * 0.36
    Draw-Crest $gS ($w / 2.0) ($h / 2.0 - $crestSize * 0.12) $crestSize $true $false

    $titleBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 246, 244, 239))
    $subBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 214, 211, 205))
    $tFont = New-Object System.Drawing.Font ("Georgia", ([float]([Math]::Max(18, $crestSize * 0.18))), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $sFont = New-Object System.Drawing.Font ("Segoe UI", ([float]([Math]::Max(11, $crestSize * 0.085))), [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = [System.Drawing.StringAlignment]::Center
    $gS.DrawString("HeritagePulse", $tFont, $titleBrush, ($w / 2.0), ($h / 2.0 + $crestSize * 0.44), $fmt)
    $gS.DrawString("Conservation & Live Crowd Operations", $sFont, $subBrush, ($w / 2.0), ($h / 2.0 + $crestSize * 0.68), $fmt)
    $bmpS.Save($splashPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $tFont.Dispose(); $sFont.Dispose(); $fmt.Dispose()
    $titleBrush.Dispose(); $subBrush.Dispose()
    $gS.Dispose(); $bmpS.Dispose()
  }
}

Write-Output "Generated branded icons and splash screens."
