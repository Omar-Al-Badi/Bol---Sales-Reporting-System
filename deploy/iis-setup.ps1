# IIS setup for Bill of Lading portal (run as Administrator)
param(
    [string]$SiteName = "Portal",
    [string]$AppPoolName = "PortalAppPool",
    [string]$PhysicalPath = "C:\inetpub\Portal",
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"

Import-Module WebAdministration

if (-not (Test-Path $PhysicalPath)) {
    throw "Publish folder not found: $PhysicalPath. Run deploy/publish.ps1 first."
}

if (-not (Get-WebAppPoolState -Name $AppPoolName -ErrorAction SilentlyContinue)) {
    New-WebAppPool -Name $AppPoolName
    Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name managedRuntimeVersion -Value ""
}

New-Item -ItemType Directory -Force -Path (Join-Path $PhysicalPath "data") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PhysicalPath "logs") | Out-Null

$aclIdentity = "IIS AppPool\$AppPoolName"
foreach ($dir in @("data", "logs")) {
    $path = Join-Path $PhysicalPath $dir
    icacls $path /grant "${aclIdentity}:(OI)(CI)M" /T | Out-Null
}

if (-not (Get-Website -Name $SiteName -ErrorAction SilentlyContinue)) {
    New-Website -Name $SiteName -Port $Port -PhysicalPath $PhysicalPath -ApplicationPool $AppPoolName
}
else {
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name physicalPath -Value $PhysicalPath
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name applicationPool -Value $AppPoolName
}

Write-Host "Site '$SiteName' configured at http://localhost:$Port"
Write-Host "Ensure ASP.NET Core Hosting Bundle for .NET 8 is installed on this server."
