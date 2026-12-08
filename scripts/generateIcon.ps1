param(
    [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) "build")
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

if (-not (Test-Path -LiteralPath $OutDir)) {
    New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

function New-Note3Bitmap([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::Transparent)

    $s = [float]($size / 64.0)

    # Rounded squircle background with royal-blue to indigo gradient
    $pad = 4 * $s
    $w = 56 * $s
    $rad = 16 * $s
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $rad * 2
    $path.AddArc($pad, $pad, $d, $d, 180, 90)
    $path.AddArc($pad + $w - $d, $pad, $d, $d, 270, 90)
    $path.AddArc($pad + $w - $d, $pad + $w - $d, $d, $d, 0, 90)
    $path.AddArc($pad, $pad + $w - $d, $d, $d, 90, 90)
    $path.CloseFigure()

    $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF((8 * $s), (6 * $s))),
        (New-Object System.Drawing.PointF((56 * $s), (58 * $s))),
        [System.Drawing.Color]::FromArgb(255, 59, 130, 246),
        [System.Drawing.Color]::FromArgb(255, 79, 70, 229)
    )
    $g.FillPath($grad, $path)

    # Cyan stitched ink wave stroke
    $wavePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 56, 189, 248), [Math]::Max(1.5, 4.0 * $s))
    $wavePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $wavePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $wavePen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
    $wavePath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $wavePath.AddBezier(
        [float](16 * $s), [float](46 * $s),
        [float](22 * $s), [float](46 * $s),
        [float](25 * $s), [float](40 * $s),
        [float](31 * $s), [float](40 * $s)
    )
    $wavePath.AddBezier(
        [float](31 * $s), [float](40 * $s),
        [float](37 * $s), [float](40 * $s),
        [float](39 * $s), [float](45 * $s),
        [float](48 * $s), [float](45 * $s)
    )
    $g.DrawPath($wavePen, $wavePath)

    # White stylus pen body
    $penPoly = [System.Drawing.PointF[]]@(
        (New-Object System.Drawing.PointF((21 * $s), (41 * $s))),
        (New-Object System.Drawing.PointF((24.5 * $s), (31.5 * $s))),
        (New-Object System.Drawing.PointF((44 * $s), (12 * $s))),
        (New-Object System.Drawing.PointF((51 * $s), (19 * $s))),
        (New-Object System.Drawing.PointF((31.5 * $s), (38.5 * $s)))
    )
    $g.FillPolygon([System.Drawing.Brushes]::White, $penPoly)

    # Subtle indigo nib collar
    $collarPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 79, 70, 229), [Math]::Max(1.0, 2.0 * $s))
    $collarPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $collarPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($collarPen, [float](24.5 * $s), [float](31.5 * $s), [float](31.5 * $s), [float](38.5 * $s))

    # Stitched corner accent lines
    $stitchPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(225, 255, 255, 255), [Math]::Max(1.2, 2.8 * $s))
    $stitchPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $stitchPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($stitchPen, [float](14 * $s), [float](16 * $s), [float](22 * $s), [float](16 * $s))
    $g.DrawLine($stitchPen, [float](14 * $s), [float](23 * $s), [float](19 * $s), [float](23 * $s))
    $stitchPen.Dispose()

    $collarPen.Dispose()
    $wavePath.Dispose()
    $wavePen.Dispose()
    $grad.Dispose()
    $path.Dispose()
    $g.Dispose()
    return $bmp
}

# Save 256x256 PNG
$pngBmp = New-Note3Bitmap 256
$pngPath = Join-Path $OutDir "icon.png"
$pngBmp.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
$pngBmp.Dispose()

# Save multi-resolution ICO (16, 32, 48, 64, 256) using PNG-in-ICO format
$sizes = @(16, 32, 48, 64, 256)
$icoPath = Join-Path $OutDir "icon.ico"
$fs = New-Object System.IO.FileStream($icoPath, [System.IO.FileMode]::Create)
$bw = New-Object System.IO.BinaryWriter($fs)

# ICONDIR header
$bw.Write([uint16]0) # reserved
$bw.Write([uint16]1) # type 1 = icon
$bw.Write([uint16]$sizes.Count)

$frames = @()
foreach ($sz in $sizes) {
    $bmp = New-Note3Bitmap $sz
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $frames += ,@($sz, $ms.ToArray())
    $ms.Dispose()
    $bmp.Dispose()
}

$offset = 6 + (16 * $frames.Count)
foreach ($f in $frames) {
    $sz = [int]$f[0]
    $bytes = [byte[]]$f[1]
    $dim = if ($sz -ge 256) { [byte]0 } else { [byte]$sz }
    $bw.Write($dim)             # width
    $bw.Write($dim)             # height
    $bw.Write([byte]0)          # color count
    $bw.Write([byte]0)          # reserved
    $bw.Write([uint16]1)        # planes
    $bw.Write([uint16]32)       # bpp
    $bw.Write([uint32]$bytes.Length)
    $bw.Write([uint32]$offset)
    $offset += $bytes.Length
}

foreach ($f in $frames) {
    $bw.Write([byte[]]$f[1])
}

$bw.Flush()
$bw.Dispose()
$fs.Dispose()

Write-Output "Generated $pngPath and $icoPath"
