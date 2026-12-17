# Generate electron-builder icons from the design-mockup logo.
# Free / no deps — uses Windows System.Drawing.
# Usage: powershell -File tools/release/generate-icons.ps1

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
if (-not (Test-Path (Join-Path $root "design-mockup"))) {
  $root = (Get-Location).Path
}
$srcPath = Join-Path $root "design-mockup\logo on transparent background.png"
$outDir = Join-Path $root "apps\desktop\build"
$iconsDir = Join-Path $outDir "icons"
if (-not (Test-Path $srcPath)) { throw "Logo not found: $srcPath" }
New-Item -ItemType Directory -Force -Path $iconsDir | Out-Null

$src = [System.Drawing.Image]::FromFile($srcPath)
$bmp = New-Object System.Drawing.Bitmap $src
# Downscale for fast trim scan if huge
$scan = $bmp
if ($bmp.Width -gt 512) {
  $scan = New-Object System.Drawing.Bitmap 512, 512, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $sg = [System.Drawing.Graphics]::FromImage($scan)
  $sg.DrawImage($bmp, 0, 0, 512, 512)
  $sg.Dispose()
  $sx = $bmp.Width / 512.0
  $sy = $bmp.Height / 512.0
} else {
  $sx = 1.0; $sy = 1.0
}
$minX = $scan.Width; $minY = $scan.Height; $maxX = -1; $maxY = -1
for ($y = 0; $y -lt $scan.Height; $y++) {
  for ($x = 0; $x -lt $scan.Width; $x++) {
    if ($scan.GetPixel($x, $y).A -gt 10) {
      if ($x -lt $minX) { $minX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
if ($scan -ne $bmp) { $scan.Dispose() }
$minX = [int]($minX * $sx); $minY = [int]($minY * $sy)
$maxX = [int]($maxX * $sx); $maxY = [int]($maxY * $sy)
$cw = $maxX - $minX + 1; $ch = $maxY - $minY + 1
$side = [Math]::Max($cw, $ch)
$pad = [int][Math]::Round($side * 0.12)
$canvas = $side + 2 * $pad

$master = New-Object System.Drawing.Bitmap $canvas, $canvas, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($master)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$ox = $pad + [int](($side - $cw) / 2)
$oy = $pad + [int](($side - $ch) / 2)
$g.DrawImage($bmp, (New-Object System.Drawing.Rectangle $ox,$oy,$cw,$ch), (New-Object System.Drawing.Rectangle $minX,$minY,$cw,$ch), [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()

function Save-Png($image, $path, $size) {
  $scaled = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $sg = [System.Drawing.Graphics]::FromImage($scaled)
  $sg.Clear([System.Drawing.Color]::Transparent)
  $sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $sg.DrawImage($image, 0, 0, $size, $size)
  $sg.Dispose()
  $scaled.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $scaled.Dispose()
}

foreach ($s in @(16,24,32,48,64,128,256,512,1024)) {
  Save-Png $master (Join-Path $iconsDir "${s}x${s}.png") $s
}
Save-Png $master (Join-Path $outDir "icon.png") 1024
Save-Png $master (Join-Path $outDir "icon-512.png") 512

# ICO. BinaryWriter.Write([uint16]) is overload-resolved to a wider integer on
# Windows PowerShell, which wrote a header whose image count was 0. electron-builder
# then reports "provided: 0x0". Write each little-endian field as explicit bytes.
function Write-Le16([IO.BinaryWriter]$bw, [int]$v) {
  $bw.Write([byte]($v -band 0xFF))
  $bw.Write([byte](($v -shr 8) -band 0xFF))
}
function Write-Le32([IO.BinaryWriter]$bw, [int]$v) {
  $bw.Write([byte]($v -band 0xFF))
  $bw.Write([byte](($v -shr 8) -band 0xFF))
  $bw.Write([byte](($v -shr 16) -band 0xFF))
  $bw.Write([byte](($v -shr 24) -band 0xFF))
}
$pngPaths = @(16,24,32,48,64,128,256) | ForEach-Object { Join-Path $iconsDir "${_}x${_}.png" }
$pngList = New-Object System.Collections.Generic.List[byte[]]
foreach ($p in $pngPaths) { $pngList.Add([IO.File]::ReadAllBytes($p)) | Out-Null }
$ms = New-Object IO.MemoryStream
$bw = New-Object IO.BinaryWriter $ms
Write-Le16 $bw 0
Write-Le16 $bw 1
Write-Le16 $bw $pngList.Count
$offset = 6 + 16 * $pngList.Count
$metas = @()
for ($i = 0; $i -lt $pngList.Count; $i++) {
  $b = $pngList[$i]
  $w = ([int]$b[16] -shl 24) -bor ([int]$b[17] -shl 16) -bor ([int]$b[18] -shl 8) -bor [int]$b[19]
  $wb = if ($w -ge 256) { [byte]0 } else { [byte]$w }
  $metas += [pscustomobject]@{ wb=$wb; hb=$wb; len=$b.Length; off=$offset }
  $offset += $b.Length
}
foreach ($e in $metas) {
  $bw.Write([byte]$e.wb); $bw.Write([byte]$e.hb); $bw.Write([byte]0); $bw.Write([byte]0)
  Write-Le16 $bw 1
  Write-Le16 $bw 32
  Write-Le32 $bw $e.len
  Write-Le32 $bw $e.off
}
foreach ($b in $pngList) { $bw.Write($b) }
$bw.Flush(); [IO.File]::WriteAllBytes((Join-Path $outDir "icon.ico"), $ms.ToArray())
$bw.Dispose(); $ms.Dispose()

# ICNS
$types = @{ icp4=16; icp5=32; icp6=64; ic07=128; ic08=256; ic09=512; ic10=1024 }
$chunks = New-Object System.Collections.Generic.List[byte[]]
$total = 8
foreach ($key in @("icp4","icp5","icp6","ic07","ic08","ic09","ic10")) {
  $png = [IO.File]::ReadAllBytes((Join-Path $iconsDir ("{0}x{0}.png" -f $types[$key])))
  $len = 8 + $png.Length
  $chunk = New-Object byte[] $len
  [Text.Encoding]::ASCII.GetBytes($key).CopyTo($chunk, 0)
  $chunk[4] = [byte](($len -shr 24) -band 255)
  $chunk[5] = [byte](($len -shr 16) -band 255)
  $chunk[6] = [byte](($len -shr 8) -band 255)
  $chunk[7] = [byte]($len -band 255)
  [Array]::Copy($png, 0, $chunk, 8, $png.Length)
  $chunks.Add($chunk) | Out-Null
  $total += $len
}
$out = New-Object byte[] $total
[Text.Encoding]::ASCII.GetBytes("icns").CopyTo($out, 0)
$out[4] = [byte](($total -shr 24) -band 255)
$out[5] = [byte](($total -shr 16) -band 255)
$out[6] = [byte](($total -shr 8) -band 255)
$out[7] = [byte]($total -band 255)
$pos = 8
foreach ($c in $chunks) { [Array]::Copy($c, 0, $out, $pos, $c.Length); $pos += $c.Length }
[IO.File]::WriteAllBytes((Join-Path $outDir "icon.icns"), $out)

# Web favicons (apps/web/public) — before dispose of source bitmaps
$webPublic = Join-Path $root "apps\web\public"
New-Item -ItemType Directory -Force -Path $webPublic | Out-Null
foreach ($pair in @(@(32, "favicon-32.png"), @(192, "favicon-192.png"), @(180, "apple-touch-icon.png"), @(256, "logo.png"))) {
  $sz = [int]$pair[0]
  $name = [string]$pair[1]
  $b = New-Object System.Drawing.Bitmap $sz, $sz, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $sc = [Math]::Min($sz / [double]$master.Width, $sz / [double]$master.Height)
  $dw = [int]($master.Width * $sc)
  $dh = [int]($master.Height * $sc)
  $g.DrawImage($master, ($sz - $dw) / 2, ($sz - $dh) / 2, $dw, $dh)
  $g.Dispose()
  $b.Save((Join-Path $webPublic $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $b.Dispose()
}
Write-Host "Web favicons written to $webPublic"

$master.Dispose(); $bmp.Dispose(); $src.Dispose()
Write-Host "Icons written to $outDir"
