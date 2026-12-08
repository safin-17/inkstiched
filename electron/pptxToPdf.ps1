param(
    [Parameter(Mandatory=$true)][string]$InputPath,
    [Parameter(Mandatory=$true)][string]$OutputPath
)

$ErrorActionPreference = "Stop"

$resolvedInput = (Resolve-Path -LiteralPath $InputPath).Path
$outDir = Split-Path -Parent $OutputPath
if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$wasRunning = @(Get-Process -Name "POWERPNT" -ErrorAction SilentlyContinue).Count -gt 0
$ppt = $null
$presentation = $null

try {
    $ppt = New-Object -ComObject PowerPoint.Application
    # ppAlertsNone = 1
    try { $ppt.DisplayAlerts = 1 } catch {}

    # Open(FileName, ReadOnly = -1 (msoTrue), Untitled = 0 (msoFalse), WithWindow = 0 (msoFalse))
    $presentation = $ppt.Presentations.Open($resolvedInput, -1, 0, 0)
    # ppSaveAsPDF = 32
    $presentation.SaveAs($OutputPath, 32)
}
finally {
    if ($null -ne $presentation) {
        try { $presentation.Close() } catch {}
        try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($presentation) | Out-Null } catch {}
    }
    if ($null -ne $ppt) {
        if (-not $wasRunning) {
            try { $ppt.Quit() } catch {}
        }
        try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) | Out-Null } catch {}
    }
    [System.GC]::Collect()
    [System.GC]::WaitForPendingFinalizers()
}

if (-not (Test-Path -LiteralPath $OutputPath)) {
    Write-Error "PowerPoint failed to produce output PDF."
    exit 2
}
exit 0
