# Publish one of the three apps (Admin, Bol or Sales) for IIS. Each app is its own IIS site with its own folder.
param(
    [ValidateSet("Admin", "Bol", "Sales")]
    [string]$App = "Admin",
    [string]$OutputPath = "",
    [string]$Configuration = "Release"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutputPath) { $OutputPath = "./publish/$($App.ToLower())" }

Push-Location $root
try {
    dotnet publish "src/$App.Web" -c $Configuration -o $OutputPath
    # deploy/web.config is a template: APP becomes the app's name, so it starts the right dll.
    (Get-Content "deploy/web.config") -replace 'APP\.Web\.dll', "$App.Web.dll" | Set-Content (Join-Path $OutputPath "web.config")
    New-Item -ItemType Directory -Force -Path (Join-Path $OutputPath "data") | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $OutputPath "logs") | Out-Null
    Write-Host "Published $App to $OutputPath"
}
finally {
    Pop-Location
}
