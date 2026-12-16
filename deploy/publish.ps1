# Publish Bill of Lading portal for IIS deployment
param(
    [string]$OutputPath = "./publish",
    [string]$Configuration = "Release"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

Push-Location $root
try {
    dotnet publish src/Portal.Web -c $Configuration -o $OutputPath
    Copy-Item -Path "deploy/web.config" -Destination (Join-Path $OutputPath "web.config") -Force
    New-Item -ItemType Directory -Force -Path (Join-Path $OutputPath "data") | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $OutputPath "logs") | Out-Null
    Write-Host "Published to $OutputPath"
}
finally {
    Pop-Location
}
