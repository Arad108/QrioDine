# Builds dist\QrioDine-Setup.exe, the one file a restaurant installs.
#
#   .\build.ps1 -ServerUrl https://dashboard.example.com -Version 1.0.0
#
# Needs only Windows and the "Microsoft.Web.WebView2" files: Core.dll and WinForms.dll for .NET
# Framework plus the x64 WebView2Loader.dll, all in one folder. Microsoft Office brings them; or
# unpack them from the NuGet package of that name and pass the folder with -WebView2.
param(
    [Parameter(Mandatory)] [uri] $ServerUrl,
    [ValidatePattern('^\d+\.\d+\.\d+$')] [string] $Version = '1.0.0',
    [string] $WebView2 = "$env:ProgramFiles\Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin"
)
$ErrorActionPreference = 'Stop'

# A licence key and passwords travel to this address.
if ($ServerUrl.Scheme -ne 'https' -and $ServerUrl.Host -ne 'localhost') {
    throw 'ServerUrl must start with https:// (or be localhost for a test).'
}
$address = $ServerUrl.GetLeftPart('Authority') + '/'

$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$src = Join-Path $PSScriptRoot 'src'
$dist = Join-Path $PSScriptRoot 'dist'
$work = Join-Path $dist 'files'
New-Item -ItemType Directory -Force $work | Out-Null

$engine = 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll'
foreach ($name in $engine) {
    $file = Join-Path $WebView2 $name
    if (-not (Test-Path $file)) { throw "Missing $file. See the top of this script." }
    $signature = Get-AuthenticodeSignature $file
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike '*O=Microsoft Corporation*') {
        throw "$file is not signed by Microsoft."
    }
    Copy-Item $file $work -Force
}

# The icon: the logo on navy, in every size Windows asks for.
Add-Type -AssemblyName System.Drawing
$icon = Join-Path $dist 'qriodine.ico'
$mark = [Drawing.Image]::FromFile((Join-Path $PSScriptRoot '..\restaurant\public\images\brand\qriodine-mark.png'))
$images = foreach ($size in 16, 24, 32, 48, 64, 128, 256) {
    $bitmap = New-Object Drawing.Bitmap $size, $size
    $g = [Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
    $r = [int]($size * 0.4); $edge = $size - 1
    $shape = New-Object Drawing.Drawing2D.GraphicsPath
    $shape.AddArc(0, 0, $r, $r, 180, 90); $shape.AddArc($edge - $r, 0, $r, $r, 270, 90)
    $shape.AddArc($edge - $r, $edge - $r, $r, $r, 0, 90); $shape.AddArc(0, $edge - $r, $r, $r, 90, 90)
    $shape.CloseFigure()
    $brush = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(8, 22, 32))
    $g.FillPath($brush, $shape)
    $w = $size * 0.9; $h = $w * $mark.Height / $mark.Width
    $g.DrawImage($mark, [single](($size - $w) / 2), [single](($size - $h) / 2), [single]$w, [single]$h)
    $stream = New-Object IO.MemoryStream
    $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bitmap.Dispose()
    , @{ Size = $size; Bytes = $stream.ToArray() }
}
$mark.Dispose()
$out = New-Object IO.BinaryWriter ([IO.File]::Create($icon))
$out.Write([uint16]0); $out.Write([uint16]1); $out.Write([uint16]$images.Count)
$offset = 6 + 16 * $images.Count
foreach ($image in $images) {
    $side = [byte]($image.Size % 256) # 0 means 256
    $out.Write($side); $out.Write($side); $out.Write([uint16]0); $out.Write([uint16]1); $out.Write([uint16]32)
    $out.Write([uint32]$image.Bytes.Length); $out.Write([uint32]$offset)
    $offset += $image.Bytes.Length
}
foreach ($image in $images) { $out.Write([byte[]]$image.Bytes) }
$out.Close()

$info = Join-Path $dist 'BuildInfo.cs'
@"
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.6.2")]
[assembly: System.Reflection.AssemblyTitle("QrioDine")]
[assembly: System.Reflection.AssemblyProduct("QrioDine")]
[assembly: System.Reflection.AssemblyCompany("QrioDine")]
[assembly: System.Reflection.AssemblyVersion("$Version.0")]
namespace QrioDine
{
    static class BuildInfo
    {
        public const string ServerUrl = "$address";
        public const string Version = "$Version";
    }
}
"@ | Set-Content $info -Encoding UTF8

$common = '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', '/codepage:65001',
    "/win32icon:$icon", "/win32manifest:$src\app.manifest"
& $csc $common "/out:$work\QrioDine.exe" /r:System.Web.Extensions.dll "/r:$work\Microsoft.Web.WebView2.Core.dll" `
    "/r:$work\Microsoft.Web.WebView2.WinForms.dll" "$src\QrioDine.cs" $info
if ($LASTEXITCODE) { throw 'The program did not compile.' }

$packed = 'QrioDine.exe', $engine | ForEach-Object { $_ } | ForEach-Object { "/resource:$work\$_,file:$_" }
$setup = Join-Path $dist 'QrioDine-Setup.exe'
& $csc $common "/out:$setup" /r:Microsoft.CSharp.dll "/resource:$icon,logo" $packed "$src\Setup.cs" $info
if ($LASTEXITCODE) { throw 'The installer did not compile.' }

Write-Output "$setup  (version $Version, opens $address)"
