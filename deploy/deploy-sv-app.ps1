<#
.SYNOPSIS
  Safely deploys sv-app Admin, BoL and Daily Sales to IIS on a server that already hosts other sites.

.DESCRIPTION
  Three modes:
    -Mode Check   (default) Read-only. Snapshots the server, checks ports, names, folders and prerequisites,
                  and prints what Deploy would do. Changes nothing.
    -Mode Deploy  First install. Creates 3 app pools, 3 sites on 3 ports, folders, ACLs, web.config,
                  appsettings.Production.json, and firewall rules. Refuses to touch anything it did not create.
                  If any step fails, it removes only what this run created.
    -Mode Grants  Lets the apps into each other's databases (Admin read/write on BoL and Sales, BoL and Sales read
                  on Admin's shared tables). Each database's own login grants access to its own database, so no
                  SQL admin or DBA is needed. Shows every statement and runs nothing until you type YES.
                  Only runs inside the three sv-app databases. Run it again after Admin's first start
                  (or use -Mode Deploy -ApplyGrants, which does both at the right moments).
    -Mode Rollback  Lists every saved version and IIS backup by date and lets you go back: put back an app's
                  previous version, remove the sv-app sites completely, or (last resort) restore a whole IIS backup.
    -Mode Update  Replaces app files of sites this script created (marked with .sv-app-managed),
                  one app at a time with app_offline.htm. Keeps settings, data and logs.

  Safety rules:
    * Never modifies, stops or rebinds an existing site or app pool.
    * Refuses a port already used by an IIS binding, a listening process, an HTTP.sys reservation,
      or a Windows excluded port range.
    * Refuses an install folder that overlaps an existing site's folder.
    * Backs up IIS config (appcmd add backup) and writes a JSON snapshot of all sites before changing anything.
    * Afterwards compares every pre-existing site and pool with the snapshot and reports any difference.
    * Does not install the Hosting Bundle, create databases or run migrations; it tells you if they are missing.
    * Never writes to SQL Server, except in -Mode Grants / -ApplyGrants after you type YES, and then only
      CREATE USER / role membership / GRANT SELECT inside the three sv-app databases, signed in as their own logins.
    * Refuses a target database that already holds tables from something else (wrong name typed),
      and warns if a login can reach other databases or is sysadmin.
    * No passwords in the script or the repo: they are typed at a prompt and only written into each app's
      appsettings.Production.json, readable by Administrators and that app's own app pool.

.EXAMPLE
  # Easiest: double-click deploy\deploy-sv-app.cmd (asks for admin itself), or run with no options:
  .\deploy\deploy-sv-app.ps1

  # 0) After downloading the GitHub zip, unblock the scripts once (Windows marks downloaded files):
  Get-ChildItem .\deploy\*.ps1 | Unblock-File

  # 1) Look only (changes nothing)
  .\deploy\deploy-sv-app.ps1 -AdminPort 8090 -BolPort 8091 -SalesPort 8092

  # 1a) Also test the 3 SQL logins and their permissions (asks for passwords, changes nothing)
  .\deploy\deploy-sv-app.ps1 -CheckSql

  # 1b) Build the packages from this repo first (on any Windows PC with the .NET 8 SDK)
  .\deploy\deploy-sv-app.ps1 -Publish

  # 1c) Let the script apply the SQL permissions (shows the statements, asks for YES)
  .\deploy\deploy-sv-app.ps1 -Mode Grants

  # 2) Install
  .\deploy\deploy-sv-app.ps1 -Mode Deploy -PackageRoot C:\deploy\sv-app -ServerName 10.0.0.15 -SqlHost localhost

  # 3) Later release
  .\deploy\deploy-sv-app.ps1 -Mode Update -PackageRoot C:\deploy\sv-app-2027-01-10 -Apps Bol
#>
[CmdletBinding()]
param(
    [ValidateSet('Check', 'Deploy', 'Update', 'Grants', 'Rollback')]
    [string]$Mode = 'Check',

    # Folder holding the publish output: <PackageRoot>\admin, \bol, \sales. Defaults to <repo>\publish.
    [string]$PackageRoot = '',

    # Run dotnet publish (self-contained, win-x64) from this repo into PackageRoot first. Needs the .NET 8 SDK.
    [switch]$Publish,

    # Defaults to D:\apps\sv-app, or C:\apps\sv-app when this server has no D: drive.
    [string]$InstallRoot = $(if (Test-Path 'D:\') { 'D:\apps\sv-app' } else { 'C:\apps\sv-app' }),
    [int]$AdminPort = 8090,
    [int]$BolPort   = 8091,
    [int]$SalesPort = 8092,

    # Name or IP users type in the browser (used for the BoL <-> Sales switch links). Defaults to this machine's name.
    [string]$ServerName = $env:COMPUTERNAME,

    # MSSQL server IP or name, and port. Asked for when not given.
    [string]$SqlHost = '',
    [int]$SqlPort = 0,
    [string]$AdminDb = 'sv_admin_db',
    [string]$BolDb   = 'bol_db',
    [string]$SalesDb = 'sales_db',
    # One SQL login per app. BoL and Sales also use theirs to read Admin's shared tables; Admin uses its own to read/write BoL and Sales.
    [string]$AdminLogin = 'sv_admin_usr',
    [string]$BolLogin   = 'bol_db_usr',
    [string]$SalesLogin = 'sales_db_usr',

    # In Check mode, also sign in with the 3 logins and report their permissions (asks for the passwords).
    [switch]$CheckSql,

    # By default Deploy stops if a login is sysadmin or can open databases other than the sv-app ones.
    # Pass this only if your DBA confirms the extra access is intended.
    [switch]$AllowBroadLogins,

    # Deploy mode: also apply the SQL permissions (same as -Mode Grants), and the read grants on Admin's
    # tables right after Admin's first start. Asks for YES before running anything.
    [switch]$ApplyGrants,

    [switch]$OpenFirewall,
    [ValidateSet('Admin', 'Bol', 'Sales')] [string[]]$Apps = @('Admin', 'Bol', 'Sales'),
    [string]$SitePrefix = 'sv-app-'
)

# Run with no options = menu mode. The window then stays open at the end, and on any error, so nothing is missed.
$__interactive = $PSBoundParameters.Count -eq 0

# Optional secrets file next to this script (deploy-sv-app.secrets, never committed): KEY=VALUE lines.
# Keys: SqlHost, SqlPort, AdminPassword, BolPassword, SalesPassword. Anything missing is asked for.
$__secrets = @{}
$__secretsFile = [IO.Path]::Combine($(if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }), 'deploy-sv-app.secrets')
if (Test-Path $__secretsFile) {
    foreach ($line in Get-Content $__secretsFile) {
        if ($line -match '^\s*([A-Za-z]+)\s*=\s*(.*?)\s*$' -and $line -notmatch '^\s*#') { if ($matches[2]) { $__secrets[$matches[1]] = $matches[2] } }
    }
    Write-Host "  Using values from $__secretsFile"
}

# Windows PowerShell 5.1 leaves $PSScriptRoot empty inside param() defaults, so the package folder default is set here.
$__scriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
if (-not $PackageRoot) { $PackageRoot = [IO.Path]::Combine((Split-Path -Parent $__scriptDir), 'publish') }

# Menu mode without admin rights: ask Windows to reopen this script as Administrator (UAC prompt), in its own window.
if ($__interactive) {
    $__elevated = $true
    try { $__elevated = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) } catch { }
    if (-not $__elevated) {
        Write-Host 'Opening the deployment menu as Administrator (Windows will ask for permission)...'
        try {
            Start-Process powershell.exe -Verb RunAs -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"")
        } catch {
            Write-Host "Could not start as Administrator: $($_.Exception.Message)" -ForegroundColor Red
            Write-Host 'Your account may not be an administrator on this server. Someone with admin rights has to run it.'
            [void](Read-Host 'Press Enter to close')
        }
        return
    }
}
$__svAppMain = {

$ErrorActionPreference = 'Stop'

# Join-Path fails on a drive that doesn't exist yet (e.g. no D: on this server), which would stop the checks
# before they can report it. This plain version only joins the text.
function Join-Path([string]$Path, [string]$ChildPath) { [IO.Path]::Combine($Path, $ChildPath) }
Set-StrictMode -Version Latest

# ---------------------------------------------------------------- helpers
function Info($m) { Write-Host "  $m" }
function Ok($m)   { Write-Host "  [ok]   $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  [warn] $m" -ForegroundColor Yellow; $script:Warnings++ }
function Bad($m)  { Write-Host "  [FAIL] $m" -ForegroundColor Red;    $script:Problems++ }
function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
$script:Problems = 0; $script:Warnings = 0; $script:SqlPw = $null; $script:LastSqlError = ''; $script:PublishOnly = $false
$script:Created = New-Object System.Collections.Generic.List[object]   # for rollback

# ---------------------------------------------------------------- menu (when run with no options)
if ($__interactive) {
    function Ask($q, $def) { $a = (Read-Host "$q [$def]").Trim(); if ($a) { $a } else { "$def" } }
    function AskYes($q) { (Ask "$q (Y/N)" 'Y') -match '^[Yy]' }
    Write-Host ''
    Write-Host '  sv-app deployment: Admin, BoL and Daily Sales' -ForegroundColor Cyan
    Write-Host '   1  Check the server (changes nothing)'
    Write-Host '   2  Check the server and the 3 SQL logins (changes nothing)'
    Write-Host '   3  Build the app packages from this folder (needs the .NET 8 SDK)'
    Write-Host '   4  Set up SQL permissions between the 3 databases (uses your 3 app logins)'
    Write-Host '   5  Deploy the 3 apps (first install; builds them first if needed)'
    Write-Host '   6  Update apps that are already deployed (builds them first if needed)'
    Write-Host '   7  Roll back to a previous version or IIS backup'
    Write-Host '   Q  Quit'
    $choice = Ask 'Choose' '1'
    switch ($choice) {
        '1' { $Mode = 'Check' }
        '2' { $Mode = 'Check'; $CheckSql = $true }
        '3' { $Publish = $true; $script:PublishOnly = $true }
        '4' { $Mode = 'Grants' }
        '5' { $Mode = 'Deploy' }
        '6' { $Mode = 'Update' }
        '7' { $Mode = 'Rollback' }
        default { return }
    }
    if ($choice -in '1', '2', '5', '6') {
        Write-Host '  Press Enter to keep a value, or type a new one.'
        $PackageRoot = Ask 'Folder with the built packages' $PackageRoot
        $InstallRoot = Ask 'Install folder on this server' $InstallRoot
        $AdminPort = [int](Ask 'Admin port' $AdminPort)
        $BolPort   = [int](Ask 'BoL port' $BolPort)
        $SalesPort = [int](Ask 'Daily Sales port' $SalesPort)
    }
    if ($choice -eq '7') { $InstallRoot = Ask 'Install folder on this server' $InstallRoot }
    if ($choice -eq '5') {
        $ServerName = Ask 'Address users type to reach this server (IP or name)' $ServerName
        $ApplyGrants = AskYes 'Also set up the SQL permissions between the 3 databases?'
        $OpenFirewall = AskYes "Open Windows Firewall for ports ${AdminPort}, ${BolPort} and ${SalesPort}?"
    }
    if ($choice -eq '6') { $Apps = @((Ask 'Apps to update (Admin,Bol,Sales)' 'Admin,Bol,Sales') -split '\s*,\s*' | Where-Object { $_ }) }
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
$defs = @(
    @{ Key='Admin'; Folder='admin'; Exe='Admin.Web.exe'; Port=$AdminPort; Db=$AdminDb; Login=$AdminLogin },
    @{ Key='Bol';   Folder='bol';   Exe='Bol.Web.exe';   Port=$BolPort;   Db=$BolDb;   Login=$BolLogin   },
    @{ Key='Sales'; Folder='sales'; Exe='Sales.Web.exe'; Port=$SalesPort; Db=$SalesDb; Login=$SalesLogin }
) | ForEach-Object {
    $_.Site = "$SitePrefix$($_.Key)"; $_.Path = Join-Path $InstallRoot $_.Folder
    $_.Pkg = Join-Path $PackageRoot $_.Folder; [pscustomobject]$_
}
$sel = $defs | Where-Object { $Apps -contains $_.Key }
$sharedKeys = Join-Path $InstallRoot 'shared\keys'
$sharedDocs = Join-Path $InstallRoot 'shared\bol-documents'
$marker = '.sv-app-managed'
$logDir = Join-Path $InstallRoot '_deploy-logs'
$releaseDir = Join-Path $InstallRoot '_releases'   # previous app versions, one folder per app and date
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'

# ---------------------------------------------------------------- .NET SDK (only with your permission)
function Test-DotNetSdk { @(if (Get-Command dotnet -ErrorAction SilentlyContinue) { & dotnet --list-sdks 2>$null | Where-Object { $_ -match '^8\.|^9\.|^1\d\.' } }).Count -gt 0 }

# Downloads Microsoft's official .NET 8 SDK installer, checks its SHA-512 against Microsoft's release list, and installs it.
function Install-DotNetSdk {
    Step '.NET 8 SDK'
    Info 'Building the apps needs the .NET 8 SDK, which is not installed here.'
    Info 'It installs next to the existing .NET versions, does not touch IIS or other apps, and is about 250 MB.'
    if ((Read-Host 'Download and install it now from Microsoft? (Y/N) [N]').Trim() -notmatch '^[Yy]') { return $false }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $meta = Invoke-RestMethod 'https://dotnetcli.blob.core.windows.net/dotnet/release-metadata/8.0/releases.json'
    $ver = $meta.'latest-sdk'
    $file = $meta.releases | ForEach-Object { $_.sdk; if ($_.PSObject.Properties['sdks']) { $_.sdks } } | Where-Object { $_.version -eq $ver } | Select-Object -First 1 |
            ForEach-Object { $_.files } | Where-Object { $_.rid -eq 'win-x64' -and $_.name -like '*.exe' } | Select-Object -First 1
    if (-not $file) { throw "Could not find the .NET SDK $ver installer in Microsoft's release list." }
    $exe = Join-Path $env:TEMP "dotnet-sdk-$ver-win-x64.exe"
    Info "Downloading .NET SDK $ver ..."
    Invoke-WebRequest $file.url -OutFile $exe -UseBasicParsing
    $hash = (Get-FileHash $exe -Algorithm SHA512).Hash
    if ($hash -ne $file.hash.ToUpper()) { Remove-Item $exe -ErrorAction SilentlyContinue; throw 'The downloaded installer did not match Microsoft''s checksum; it was deleted and not run.' }
    Ok 'Download verified against Microsoft''s checksum'
    Info 'Installing (a minute or two)...'
    $p = Start-Process $exe -ArgumentList '/install', '/quiet', '/norestart' -Wait -PassThru
    Remove-Item $exe -ErrorAction SilentlyContinue
    if ($p.ExitCode -notin 0, 3010) { throw "The .NET SDK installer failed (exit code $($p.ExitCode))." }
    $dn = Join-Path $env:ProgramFiles 'dotnet'
    if (($env:Path -split ';') -notcontains $dn) { $env:Path = "$dn;$env:Path" }
    if (-not (Test-DotNetSdk)) { throw 'The .NET SDK was installed but cannot be found yet. Close this window, open deploy-sv-app.cmd again and choose 3.' }
    Ok ".NET SDK $ver installed"
    return $true
}

# ---------------------------------------------------------------- build when needed
# Deploy/Update need the built apps. If they are missing, offer to build them here (only if the .NET SDK is installed).
if ($Mode -in 'Deploy', 'Update' -and -not $Publish) {
    $missing = @($sel | Where-Object { -not (Test-Path (Join-Path $_.Pkg $_.Exe)) })
    $hasSdk = Test-DotNetSdk
    $hasRepo = Test-Path (Join-Path (Split-Path -Parent $__scriptDir) 'Portal.slnx')
    if ($Mode -eq 'Update' -and $missing.Count -eq 0 -and $hasSdk -and $hasRepo) {
        # An update usually means new code: offer a fresh build so old packages aren't deployed by mistake.
        Step 'App packages'
        $age = ($sel | ForEach-Object { (Get-Item (Join-Path $_.Pkg $_.Exe)).LastWriteTime } | Sort-Object | Select-Object -First 1)
        Info "Packages in $PackageRoot were built $age."
        if ((Read-Host 'Build fresh ones from this folder first? (Y/N) [Y]').Trim() -notmatch '^[Nn]') { $Publish = $true }
    }
    if ($missing.Count -gt 0) {
        Step 'App packages'
        Info "Not built yet: $(($missing | ForEach-Object Key) -join ', ') (looked in $PackageRoot)."
        if ($hasSdk -and $hasRepo) {
            if ((Read-Host 'Build them now? (Y/N) [Y]').Trim() -notmatch '^[Nn]') { $Publish = $true }
        } else {
            if ($hasRepo -and (Read-Host 'Build them now? (Y/N) [Y]').Trim() -notmatch '^[Nn]') { $Publish = $true }   # the build asks before installing the SDK
            elseif (-not $hasRepo) { Info 'The project files are not next to this script, so the apps cannot be built here.' }
        }
    }
}

# ---------------------------------------------------------------- publish (optional)
if ($Publish) {
    Step "Publishing to $PackageRoot"
    $repo = Split-Path -Parent $__scriptDir
    if (-not (Test-Path (Join-Path $repo 'Portal.slnx'))) { throw "Portal.slnx not found in $repo; keep this script in the repo's deploy folder." }
    if (-not (Test-DotNetSdk) -and -not (Install-DotNetSdk)) {
        throw 'The apps were not built: the .NET 8 SDK is needed and was not installed. Choose 3 again and answer Y to install it.'
    }
    foreach ($d in $sel) {
        $out = Join-Path $PackageRoot $d.Folder
        if (Test-Path $out) { Remove-Item $out -Recurse -Force }
        dotnet publish (Join-Path $repo "src\$($d.Key).Web") -c Release -r win-x64 --self-contained true -o $out
        if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed for $($d.Key)" }
        foreach ($leak in 'appsettings.Development.json', 'appsettings.Production.json') { Remove-Item (Join-Path $out $leak) -ErrorAction SilentlyContinue }
        Ok "Published $($d.Key) to $out"
    }
    if ($script:PublishOnly -or -not (Test-Path "$env:windir\system32\inetsrv\appcmd.exe")) { Ok "Done. Packages are in $PackageRoot."; return }
}

if (-not $isAdmin) { throw 'Run this from an elevated PowerShell (Run as Administrator).' }
if (-not (Get-Module -ListAvailable WebAdministration)) {
    throw 'The IIS PowerShell module (WebAdministration) is missing. Install IIS with "IIS Management Scripts and Tools" (Server Manager > Web Server > Management Tools), then run this again.'
}
Import-Module WebAdministration
$appcmd = Join-Path $env:windir 'system32\inetsrv\appcmd.exe'

# ---------------------------------------------------------------- snapshot
function Get-Snapshot {
    [pscustomobject]@{
        Sites = @(Get-Website | ForEach-Object {
            [pscustomobject]@{ Name=$_.Name; State=$_.State; Path=$_.PhysicalPath; Pool=$_.ApplicationPool
                Bindings=(@($_.bindings.Collection | ForEach-Object { "$($_.protocol) $($_.bindingInformation)" }) -join '; ') } })
        Pools = @(Get-ChildItem IIS:\AppPools | ForEach-Object {
            [pscustomobject]@{ Name=$_.Name; State=$_.State; Runtime=$_.managedRuntimeVersion; Identity=$_.processModel.identityType } })
    }
}

Step "Server snapshot ($Mode mode)"
$before = Get-Snapshot
Info "$(@($before.Sites).Count) existing sites, $(@($before.Pools).Count) app pools:"
$before.Sites | Format-Table Name, State, Bindings, Path -AutoSize | Out-String | Write-Host

# ---------------------------------------------------------------- checks
if ($Mode -notin 'Grants', 'Rollback') {   # IIS checks are not needed to apply SQL grants or to roll back
Step 'Prerequisites'
$ancm = Get-WebGlobalModule | Where-Object Name -eq 'AspNetCoreModuleV2'
if ($ancm) { Ok 'ASP.NET Core Module V2 is installed' }
else { Bad 'AspNetCoreModuleV2 missing: install the ASP.NET Core 8 Hosting Bundle in a quiet window (it restarts IIS once), then re-run.' }

foreach ($d in $sel) {
    $exe = Join-Path $d.Pkg $d.Exe
    if (Test-Path $exe) { Ok "Package found: $exe" }
    else { Bad "Missing $exe. Publish with: dotnet publish src/$($d.Key).Web -c Release -r win-x64 --self-contained true -o publish/$($d.Folder)" }
    foreach ($leak in 'appsettings.Development.json', 'appsettings.Production.json') {
        if (Test-Path (Join-Path $d.Pkg $leak)) { Warn "$($d.Pkg)\$leak came from the build machine; it will NOT be copied." }
    }
}

Step 'Ports'
$ports = $sel | ForEach-Object { $_.Port }
if (@($ports | Select-Object -Unique).Count -ne @($ports).Count) { Bad 'The three ports must be different.' }
$listening = @(if (Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue) { Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue }
    else { netstat -ano -p tcp | ForEach-Object { if ($_ -match '^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)') { [pscustomobject]@{ LocalPort = [int]$matches[1]; OwningProcess = [int]$matches[2] } } } })
$urlacl   = (netsh http show urlacl) -join "`n"
$sslcert  = (netsh http show sslcert) -join "`n"
$excluded = (netsh int ipv4 show excludedportrange protocol=tcp) | ForEach-Object {
    if ($_ -match '^\s*(\d+)\s+(\d+)') { [pscustomobject]@{ From=[int]$matches[1]; To=[int]$matches[2] } } }

foreach ($d in $sel) {
    $p = $d.Port; $issues = @()
    $iisUsers = Get-Website | Where-Object { $_.Name -ne $d.Site } | Where-Object {
        $_.bindings.Collection | Where-Object { ($_.bindingInformation -split ':')[1] -eq "$p" } }
    if ($iisUsers) { $issues += "IIS site(s) already bound: $(($iisUsers.Name) -join ', ')" }
    $procs = $listening | Where-Object LocalPort -eq $p
    $ours = Get-Website -Name $d.Site -ErrorAction SilentlyContinue
    if ($procs -and -not $ours) {
        $names = $procs | ForEach-Object { $pr = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue; if ($pr) { $pr.ProcessName } else { "PID $($_.OwningProcess)" } } | Select-Object -Unique
        $issues += "a process is listening ($($names -join ', '); PID $(($procs.OwningProcess | Select-Object -Unique) -join ','))"
    }
    if ($urlacl -match ":$p/")  { $issues += 'HTTP.sys URL reservation exists (netsh http show urlacl)' }
    if ($sslcert -match ":$p\b") { $issues += 'HTTP.sys SSL certificate binding exists (netsh http show sslcert)' }
    if ($excluded | Where-Object { $p -ge $_.From -and $p -le $_.To }) { $issues += 'inside a Windows excluded port range (Hyper-V/WinNAT)' }
    if ($p -lt 1024) { $issues += 'below 1024; pick a high port' }
    if ($issues) { Bad "Port $p ($($d.Key)): $($issues -join '; ')" } else { Ok "Port $p is free for $($d.Key)" }
}

Step 'Names and folders'
$root = [IO.Path]::GetFullPath($InstallRoot).TrimEnd('\') + '\'
foreach ($s in $before.Sites) {
    if (-not $s.Path) { continue }
    $sp = [Environment]::ExpandEnvironmentVariables($s.Path)
    try { $sp = [IO.Path]::GetFullPath($sp).TrimEnd('\') + '\' } catch { continue }
    if ($sel.Site -contains $s.Name) { continue }
    if ($sp.StartsWith($root, 'OrdinalIgnoreCase') -or $root.StartsWith($sp, 'OrdinalIgnoreCase')) {
        Bad "InstallRoot $InstallRoot overlaps existing site '$($s.Name)' at $($s.Path)"
    }
}
foreach ($d in $sel) {
    $site = Get-Website -Name $d.Site -ErrorAction SilentlyContinue
    $pool = Test-Path "IIS:\AppPools\$($d.Site)"
    $managed = Test-Path (Join-Path $d.Path $marker)
    switch ($Mode) {
        'Deploy' {
            if ($site) { Bad "Site '$($d.Site)' already exists. Use -Mode Update, or a different -SitePrefix." }
            if ($pool) { Bad "App pool '$($d.Site)' already exists." }
            if ((Test-Path $d.Path) -and (Get-ChildItem $d.Path -Force | Select-Object -First 1)) { Bad "Folder $($d.Path) is not empty." }
            if (-not $site -and -not $pool) { Ok "'$($d.Site)' is a new name" }
        }
        'Update' {
            if (-not $site -or -not $managed) { Bad "'$($d.Site)' at $($d.Path) was not created by this script (no $marker). Refusing to update it." }
            else { Ok "'$($d.Site)' is managed by this script" }
        }
        default { if ($site) { Info "'$($d.Site)' exists (managed: $managed)" } else { Ok "'$($d.Site)' is a new name" } }
    }
}
$drive = Split-Path -Qualifier $InstallRoot
if (-not (Test-Path "$drive\")) { Bad "Drive $drive does not exist." }

}   # end of IIS checks

if ($Mode -ne 'Rollback') {   # SQL checks and summary are not needed to roll back
Step 'SQL Server reachability'
if (-not $SqlHost -and $__secrets.ContainsKey('SqlHost')) { $SqlHost = $__secrets.SqlHost }
if ($SqlPort -eq 0 -and $__secrets.ContainsKey('SqlPort')) { $SqlPort = [int]$__secrets.SqlPort }
if (-not $SqlHost) { $SqlHost = (Read-Host 'MSSQL server IP or name (e.g. 10.0.0.20)').Trim() }
if (-not $SqlHost) { throw 'An MSSQL server IP or name is required (-SqlHost).' }
if ($SqlPort -eq 0) { $in = (Read-Host 'MSSQL port [1433]').Trim(); $SqlPort = if ($in) { [int]$in } else { 1433 } }
Info "Using $SqlHost`:$SqlPort"
if (@($AdminDb, $BolDb, $SalesDb | Select-Object -Unique).Count -ne 3) { Bad 'The three database names must be different.' }
try {
    $tcp = New-Object Net.Sockets.TcpClient
    if ($tcp.ConnectAsync($SqlHost, $SqlPort).Wait(3000)) { Ok "$SqlHost`:$SqlPort answers" } else { Warn "$SqlHost`:$SqlPort did not answer in 3 s" }
    $tcp.Dispose()
} catch { Warn "Could not reach $SqlHost`:$SqlPort ($($_.Exception.Message))" }
Info "Databases expected: $AdminDb, $BolDb, $SalesDb (logins $AdminLogin, $BolLogin, $SalesLogin)."

function Read-Plain($prompt) {
    $s = Read-Host $prompt -AsSecureString
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}
function ConnStr($db, $user, $pw) { "Server=$SqlHost,$SqlPort;Database=$db;User Id=$user;Password=$pw;TrustServerCertificate=True" }

# Signs in as $user to $db and returns what that login may do there, or $null if it can't connect.
function Get-SqlRights($db, $user, $pw) {
    $q = @"
SELECT IS_ROLEMEMBER('db_owner') AS owner,
       IS_ROLEMEMBER('db_datareader') AS reader,
       IS_ROLEMEMBER('db_datawriter') AS writer,
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE') AS createtable,
       HAS_PERMS_BY_NAME('dbo', 'SCHEMA', 'ALTER') AS alterschema,
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'SELECT') AS sel,
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'INSERT') AS ins,
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'UPDATE') AS upd,
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'DELETE') AS del,
       IS_SRVROLEMEMBER('sysadmin') AS sysadmin,
       (SELECT COUNT(*) FROM sys.tables WHERE is_ms_shipped = 0) AS tablecount,
       (SELECT COUNT(*) FROM sys.tables WHERE name LIKE '[_][_]EFMigrationsHistory[_]%') AS ourhistory,
       (SELECT COUNT(*) FROM sys.databases WHERE database_id > 4 AND HAS_DBACCESS(name) = 1) AS dbaccess
"@
    $cn = New-Object System.Data.SqlClient.SqlConnection ((ConnStr $db $user $pw) + ';Connect Timeout=5')
    try {
        $cn.Open(); $cmd = $cn.CreateCommand(); $cmd.CommandText = $q; $rd = $cmd.ExecuteReader(); [void]$rd.Read()
        $o = [ordered]@{}; for ($i = 0; $i -lt $rd.FieldCount; $i++) { $v = $rd.GetValue($i); $n = $rd.GetName($i)
            $o[$n] = if ($n -in 'tablecount', 'ourhistory', 'dbaccess') { [int]$v } else { $v -eq 1 } }
        # Role membership counts as the matching rights; db_owner counts as everything.
        foreach ($k in 'sel') { $o[$k] = $o[$k] -or $o.reader -or $o.owner }
        foreach ($k in 'ins', 'upd', 'del') { $o[$k] = $o[$k] -or $o.writer -or $o.owner }
        foreach ($k in 'createtable', 'alterschema') { $o[$k] = $o[$k] -or $o.owner }
        [pscustomobject]$o
    } catch { Write-Verbose $_.Exception.Message; $script:LastSqlError = $_.Exception.Message; $null } finally { $cn.Dispose() }
}

function Test-SqlLogins($pw) {
    Step 'SQL logins and permissions'
    # 1) Each app on its own database: needs to create/alter tables, because the apps apply their migrations on start.
    foreach ($d in $defs) {
        $r = Get-SqlRights $d.Db $d.Login $pw[$d.Key]
        if (-not $r) { Bad "$($d.Login) cannot sign in to $($d.Db): $script:LastSqlError"; continue }
        # Never let the apps create their tables inside a database that belongs to something else.
        if ($r.tablecount -gt 0 -and $r.ourhistory -eq 0) {
            Bad "$($d.Db) already has $($r.tablecount) table(s) that are not from these apps. Wrong database name? Refusing to use it."
        } elseif ($r.tablecount -eq 0) { Ok "$($d.Db) is empty (new database)" }
        else { Ok "$($d.Db) holds this app's tables from an earlier deploy" }
        $broad = if ($AllowBroadLogins) { 'Warn' } else { 'Bad' }
        if ($r.sysadmin) { & $broad "$($d.Login) is sysadmin: it could change every database on this server. Ask for a login limited to its own database, or pass -AllowBroadLogins." }
        $expected = if ($d.Key -eq 'Admin') { 3 } else { 2 }
        if ($r.dbaccess -gt $expected) { & $broad "$($d.Login) can open $($r.dbaccess) user databases; it needs only $expected. The apps only use the databases named here, but a narrower login is safer. Pass -AllowBroadLogins to accept this." }
        if ($r.owner -or ($r.createtable -and $r.alterschema -and $r.sel -and $r.ins -and $r.upd -and $r.del)) {
            Ok "$($d.Login) on $($d.Db): can create tables and read/write (owner: $($r.owner))"
        } else {
            Bad "$($d.Login) on $($d.Db): missing rights (create table $($r.createtable), alter dbo $($r.alterschema), select $($r.sel), insert $($r.ins), update $($r.upd), delete $($r.del)). See deploy\sql\sv-app-grants.sql"
        }
    }
    # 2) Admin reads and corrects BoL and Sales data.
    foreach ($db in $BolDb, $SalesDb) {
        $r = Get-SqlRights $db $AdminLogin $pw.Admin
        if (-not $r) { Bad "$AdminLogin cannot sign in to $db (Admin needs it for reports and corrections): $script:LastSqlError"; continue }
        if ($r.sel -and $r.ins -and $r.upd -and $r.del) { Ok "$AdminLogin on $db`: read/write" }
        else { Bad "$AdminLogin on $db`: needs db_datareader + db_datawriter (select $($r.sel), insert $($r.ins), update $($r.upd), delete $($r.del))" }
    }
    # 3) BoL and Sales read Admin's shared tables (supervisors, stations, roles, settings).
    foreach ($d in $defs | Where-Object Key -ne 'Admin') {
        $r = Get-SqlRights $AdminDb $d.Login $pw[$d.Key]
        if (-not $r) { Bad "$($d.Login) cannot sign in to $AdminDb ($($d.Key) reads supervisors and stations from it): $script:LastSqlError"; continue }
        if ($r.sel) { Ok "$($d.Login) on $AdminDb`: can read" }
        else { Warn "$($d.Login) on $AdminDb`: can sign in but has no database-wide SELECT. Fine only if the table grants in deploy\sql\sv-app-grants.sql are in place (run them after Admin's first start)." }
        if ($r.ins -or $r.upd -or $r.del -or $r.owner) { Warn "$($d.Login) can also change $AdminDb. It only needs to read it." }
    }
}

function Get-SqlPasswords {
    if ($script:SqlPw) { return }
    Info 'Passwords stay in memory; Deploy also writes each one into its own app''s appsettings.Production.json.'
    $script:SqlPw = @{}
    foreach ($d in $defs) {
        $k = "$($d.Key)Password"
        $script:SqlPw[$d.Key] = if ($__secrets.ContainsKey($k)) { $__secrets[$k] } else { Read-Plain "Password for SQL login $($d.Login)" }
    }
}

# Runs statements in $db signed in as that database's own login (no SQL admin needed).
function Invoke-OwnerSql($d, [string[]]$statements, [switch]$Scalar) {
    $cn = New-Object System.Data.SqlClient.SqlConnection ((ConnStr $d.Db $d.Login $script:SqlPw[$d.Key]) + ';Connect Timeout=5')
    try {
        $cn.Open()
        if ($Scalar) { $c = $cn.CreateCommand(); $c.CommandText = $statements[0]; return $c.ExecuteScalar() }
        $tx = $cn.BeginTransaction()
        foreach ($q in $statements) { $c = $cn.CreateCommand(); $c.Transaction = $tx; $c.CommandText = $q; [void]$c.ExecuteNonQuery() }
        $tx.Commit()
    } finally { $cn.Dispose() }
}

# Gives Admin read/write on BoL and Sales, and BoL/Sales read on Admin's shared tables.
# Each database's owner login grants access to its own database, so no SQL admin or DBA is needed.
# Returns $true when the read grants on Admin's shared tables were applied too.
function Invoke-Grants([switch]$TablesOnly) {
    Step 'SQL permissions between the three sv-app databases'
    Get-SqlPasswords
    $problemsBefore = $script:Problems
    $byKey = @{}; foreach ($d in $defs) { $byKey[$d.Key] = $d }

    foreach ($d in $defs) {
        try {
            $q = "SELECT CAST(IS_ROLEMEMBER('db_owner') AS int) * 10 + CASE WHEN EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0) AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE name LIKE '[_][_]EFMigrationsHistory[_]%') THEN 1 ELSE 0 END"
            $v = [int](Invoke-OwnerSql $d $q -Scalar)
            if ($v % 10 -eq 1) { Bad "$($d.Db) holds tables that are not from these apps. Wrong database? Nothing will be changed." }
            if ($v -lt 10) { Bad "$($d.Login) is not owner (db_owner) of $($d.Db), so it can't let the other apps in, and the app can't create its tables. Only a SQL admin can fix this." }
            else { Ok "$($d.Login) owns $($d.Db)" }
        } catch { Bad "$($d.Login) cannot sign in to $($d.Db): $($_.Exception.Message)" }
    }
    if ($script:Problems -gt $problemsBefore) { throw 'Permissions not applied: fix the problem(s) above.' }

    function New-User($l) { "IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'$l' OR sid = SUSER_SID(N'$l')) CREATE USER [$l] FOR LOGIN [$l];" }
    $plan = [ordered]@{}
    if (-not $TablesOnly) {
        foreach ($k in 'Bol', 'Sales') {
            $plan[$k] = @(
                (New-User $AdminLogin),
                "IF USER_ID(N'$AdminLogin') IS NOT NULL ALTER ROLE db_datareader ADD MEMBER [$AdminLogin];",
                "IF USER_ID(N'$AdminLogin') IS NOT NULL ALTER ROLE db_datawriter ADD MEMBER [$AdminLogin];")
        }
    }
    $hasTables = [int](Invoke-OwnerSql $byKey.Admin "SELECT COUNT(*) FROM sys.tables WHERE name = 'users'" -Scalar) -gt 0
    $adminStmts = @()
    foreach ($l in $BolLogin, $SalesLogin) {
        $adminStmts += New-User $l
        if ($hasTables) {
            foreach ($t in 'users', 'user_roles', 'roles', 'role_permissions', 'platforms', 'platform_operators', 'products', 'portal_settings', 'sales_report_settings') {
                $adminStmts += "IF OBJECT_ID(N'dbo.$t') IS NOT NULL AND USER_ID(N'$l') IS NOT NULL GRANT SELECT ON dbo.[$t] TO [$l];"
            }
        }
    }
    $plan['Admin'] = $adminStmts
    if (-not $hasTables) { Info "$AdminDb has no tables yet: BoL/Sales read access to them is added after Admin's first start." }

    Info "These statements will run on $SqlHost, each database signed in as its own login, all-or-nothing per database:"
    foreach ($k in $plan.Keys) { Write-Host "    -- $($byKey[$k].Db)  (as $($byKey[$k].Login))"; $plan[$k] | ForEach-Object { Write-Host "    $_" } }
    if ((Read-Host 'Type YES to run them') -cne 'YES') { Warn 'Permissions skipped (you did not type YES).'; return $false }
    foreach ($k in $plan.Keys) {
        try { Invoke-OwnerSql $byKey[$k] $plan[$k]; Ok "Applied $(@($plan[$k]).Count) statement(s) in $($byKey[$k].Db)" }
        catch { Bad "$($byKey[$k].Db): $($_.Exception.Message) (nothing changed in this database)" }
    }
    return ($hasTables -and $script:Problems -eq $problemsBefore)
}

if ($Mode -eq 'Grants') {
    [void](Invoke-Grants)
    Test-SqlLogins $script:SqlPw
    return
}
$script:ReadGrantsDone = $false
if ($CheckSql -or $Mode -eq 'Deploy') { Get-SqlPasswords }
if ($Mode -eq 'Deploy' -and $ApplyGrants) { $script:ReadGrantsDone = Invoke-Grants }
$sqlPw = $script:SqlPw
if ($sqlPw) { Test-SqlLogins $sqlPw }

Step 'Summary of checks'
Info "$script:Problems problem(s), $script:Warnings warning(s)."
if ($Mode -eq 'Check') {
    Info "Deploy would create, for each app: app pool + site '<prefix><App>', folder under $InstallRoot, binding http *:<port>, nothing else in IIS."
    if ($script:Problems -eq 0) { Ok 'Ready. Run the script again and choose 5 (Deploy) or 6 (Update).' }
    return
}
if ($script:Problems -gt 0) { throw "Stopped before changing anything: fix the $script:Problems problem(s) above." }

}   # end of SQL checks and summary

# ---------------------------------------------------------------- backup
Step 'Backup'
New-Item -ItemType Directory -Force $logDir | Out-Null
& $appcmd add backup "pre-sv-app-$stamp" | Out-Null
Ok "IIS config backup 'pre-sv-app-$stamp' (restore: appcmd restore backup pre-sv-app-$stamp)"
$before | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $logDir "snapshot-before-$stamp.json")
Start-Transcript -Path (Join-Path $logDir "deploy-$stamp.log") -Append | Out-Null

function Copy-Package($d) {
    # /XF and /XD keep the server's own settings, data and logs
    robocopy $d.Pkg $d.Path /E /R:2 /W:2 /NFL /NDL /NP /XF appsettings.Production.json appsettings.Development.json web.config '*.example.json' /XD data logs | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed for $($d.Key) (exit $LASTEXITCODE)" }
}

function Write-WebConfig($d) {
@"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <location path="." inheritInChildApplications="false">
    <system.webServer>
      <handlers>
        <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
      </handlers>
      <aspNetCore processPath=".\$($d.Exe)" arguments="" hostingModel="inprocess" stdoutLogEnabled="false" stdoutLogFile=".\logs\stdout">
        <environmentVariables>
          <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
          <environmentVariable name="DEPLOYMENT_MODE" value="prod" />
          <environmentVariable name="DATABASE_PROVIDER" value="SqlServer" />
        </environmentVariables>
      </aspNetCore>
      <security><requestFiltering><requestLimits maxAllowedContentLength="12582912" /></requestFiltering></security>
    </system.webServer>
  </location>
</configuration>
"@ | Set-Content -Encoding UTF8 (Join-Path $d.Path 'web.config')
}

function New-Secret { $b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b) }
function Write-Settings($d, $secrets) {
    $file = Join-Path $d.Path 'appsettings.Production.json'
    if (Test-Path $file) { Info "$file exists, left as is"; return }
    $db = @{ Provider='SqlServer'; IsExternal=$true; CreateOnStartup=$false; DataDirectory=(Join-Path $d.Path 'data')
             SqlServer=@{ Host=$SqlHost; Port=$SqlPort; Database=$d.Db; User=$d.Login; Password=$secrets.Pw[$d.Key]; TrustServerCertificate=$true } }
    $cfg = [ordered]@{
        App = [ordered]@{ DeploymentMode='prod'; AllowOtpBypass=$false; OtpLength=6; SecretKey=$secrets.SecretKey }
        Database = $db
        DataStorage = @{ UploadsPath=(Join-Path $d.Path 'data\uploads'); DocumentsPath=$sharedDocs }
        AllowedHosts = '*'
        Sites = @{ Bol=@{ Url="http://$ServerName`:$BolPort" }; Sales=@{ Url="http://$ServerName`:$SalesPort" } }
        DataProtection = @{ KeysPath=$sharedKeys }
    }
    if ($d.Key -eq 'Admin') {
        $cfg.App.SetupToken = $secrets.SetupToken; $cfg.App.SuperadminUsername = ''; $cfg.App.SuperadminPassword = ''
        $cfg.ConnectionStrings = @{ Bol=(ConnStr $BolDb $AdminLogin $secrets.Pw.Admin); Sales=(ConnStr $SalesDb $AdminLogin $secrets.Pw.Admin) }
    } else {
        # BoL and Sales read Admin's shared tables with their own login
        $cfg.ConnectionStrings = @{ Admin=(ConnStr $AdminDb $d.Login $secrets.Pw[$d.Key]) }
    }
    $cfg | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 $file
    icacls $file /inheritance:r /grant:r "Administrators:F" "SYSTEM:F" "IIS AppPool\$($d.Site):R" | Out-Null
    Ok "Wrote $file (readable only by Administrators and its own app pool)"
}

function Test-Health($d) {
    for ($i = 0; $i -lt 10; $i++) {
        try { $r = Invoke-WebRequest "http://localhost:$($d.Port)/health/live" -UseBasicParsing -TimeoutSec 10
              if ($r.StatusCode -eq 200) { Ok "$($d.Key) answers on port $($d.Port)"; return $true } } catch { Start-Sleep 3 }
    }
    Warn "$($d.Key) did not answer on http://localhost:$($d.Port)/health/live. Check Event Viewer > Application, or set stdoutLogEnabled=true briefly."
    return $false
}

function Compare-Existing {
    Step 'Existing sites unchanged?'
    $after = Get-Snapshot; $changed = 0
    $ours = @($defs | ForEach-Object Site)
    foreach ($s in $before.Sites | Where-Object { $ours -notcontains $_.Name }) {
        $a = $after.Sites | Where-Object Name -eq $s.Name
        if (-not $a -or $a.State -ne $s.State -or $a.Bindings -ne $s.Bindings -or $a.Path -ne $s.Path -or $a.Pool -ne $s.Pool) {
            Bad "Site '$($s.Name)' differs from the snapshot"; $changed++ }
    }
    foreach ($p in $before.Pools | Where-Object { $ours -notcontains $_.Name }) {
        $a = $after.Pools | Where-Object Name -eq $p.Name
        if (-not $a -or $a.State -ne $p.State) { Bad "App pool '$($p.Name)' differs from the snapshot"; $changed++ }
    }
    $n = @($before.Sites | Where-Object { $ours -notcontains $_.Name }).Count
    if ($changed -eq 0) { Ok "All $n other sites and their app pools are as they were." }
}

# ---------------------------------------------------------------- versions and rollback
function Save-Release($d, $reason) {
    $exe = Join-Path $d.Path $d.Exe
    if (-not (Test-Path $exe)) { return $null }
    $base = Join-Path (Join-Path $releaseDir $d.Folder) $stamp; $dest = $base; $n = 1
    while (Test-Path $dest) { $n++; $dest = "$base-$n" }   # never overwrite an earlier saved version
    # Settings (with passwords), data and logs stay where they are; a rollback never replaces them.
    robocopy $d.Path $dest /E /XD data logs /XF appsettings.Production.json app_offline.htm /NFL /NDL /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Could not save the current $($d.Key) version (robocopy exit $LASTEXITCODE)" }
    [ordered]@{ App = $d.Key; BuiltAt = (Get-Item $exe).LastWriteTime.ToString('yyyy-MM-dd HH:mm')
                SavedAt = (Get-Date).ToString('yyyy-MM-dd HH:mm'); Reason = $reason } |
        ConvertTo-Json | Set-Content (Join-Path $dest 'release.json')
    Ok "Current $($d.Key) version (built $((Get-Item $exe).LastWriteTime.ToString('yyyy-MM-dd HH:mm'))) saved to $dest"
    $dest
}

function Get-Releases {
    foreach ($d in $defs) {
        $dir = Join-Path $releaseDir $d.Folder
        if (-not (Test-Path $dir)) { continue }
        Get-ChildItem $dir -Directory | Sort-Object Name -Descending | ForEach-Object {
            $meta = Join-Path $_.FullName 'release.json'
            $m = if (Test-Path $meta) { Get-Content $meta -Raw | ConvertFrom-Json } else { $null }
            [pscustomobject]@{ App = $d; Path = $_.FullName
                BuiltAt = if ($m) { $m.BuiltAt } else { '?' }; SavedAt = if ($m) { $m.SavedAt } else { $_.Name }
                Reason = if ($m) { $m.Reason } else { '' } }
        }
    }
}

# Puts an app's saved version back. Keeps the server's settings, data and logs, and saves the version it replaces first.
function Restore-Release($rel) {
    $d = $rel.App
    if (-not (Test-Path (Join-Path $d.Path $marker))) { throw "$($d.Path) was not created by this script; refusing to change it." }
    Step "Roll back $($d.Key) to the version built $($rel.BuiltAt)"
    [void](Save-Release $d "replaced by rollback to the version built $($rel.BuiltAt)")
    $off = Join-Path $d.Path 'app_offline.htm'
    '<html><body><h2>Updating, back in a minute.</h2></body></html>' | Set-Content $off
    Start-Sleep 3
    try {
        robocopy $rel.Path $d.Path /MIR /R:2 /W:2 /NFL /NDL /NP /XD data logs /XF appsettings.Production.json web.config $marker app_offline.htm release.json | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "robocopy failed (exit $LASTEXITCODE)" }
    } finally { Remove-Item $off -ErrorAction SilentlyContinue }
    if (Test-Health $d) { Ok "$($d.Key) is back on the version built $($rel.BuiltAt)" }
}

function Remove-SvAppSites {
    Step 'Remove the sv-app sites'
    foreach ($d in $defs) {
        if (-not (Test-Path (Join-Path $d.Path $marker))) { Info "$($d.Site): not installed by this script, skipped"; continue }
        if (Get-Website -Name $d.Site -ErrorAction SilentlyContinue) { Stop-Website $d.Site -ErrorAction SilentlyContinue; Remove-Website -Name $d.Site; Ok "Removed site $($d.Site)" }
        if (Test-Path "IIS:\AppPools\$($d.Site)") { Remove-WebAppPool -Name $d.Site; Ok "Removed app pool $($d.Site)" }
        Rename-Item $d.Path "$($d.Path).removed-$stamp"
        Ok "Folder kept as $($d.Path).removed-$stamp (settings and data are inside)"
    }
    Get-NetFirewallRule -Group 'sv-app' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    Info "The shared key ring and BoL documents in $(Split-Path $sharedKeys) were kept. The databases were not touched."
}

function Invoke-Rollback {
    Step 'What you can go back to'
    $rels = @(Get-Releases)
    $iis = @(& $appcmd list backup | ForEach-Object { if ($_ -match 'BACKUP "(pre-sv-app-[^"]+)"') { $matches[1] } } |
             Where-Object { $_ -ne "pre-sv-app-$stamp" } | Sort-Object -Descending)
    $items = @(); $i = 0
    if ($rels.Count -eq 0) { Info 'No saved app versions yet (they are saved by each Update and Rollback).' }
    foreach ($r in $rels) {
        $i++; $items += @{ Kind = 'App'; Rel = $r }
        $why = if ($r.Reason) { "; $($r.Reason)" } else { '' }
        Write-Host ("   {0,2}  {1,-6} version built {2}  (saved {3}{4})" -f $i, $r.App.Key, $r.BuiltAt, $r.SavedAt, $why)
    }
    Write-Host '    R  Remove the sv-app sites completely (other sites and the databases are not touched)'
    foreach ($b in $iis) {
        $when = if ($b -match 'pre-sv-app-(\d{8})-(\d{2})(\d{2})') { [datetime]::ParseExact($matches[1], 'yyyyMMdd', $null).ToString('yyyy-MM-dd') + " $($matches[2]):$($matches[3])" } else { $b }
        $i++; $items += @{ Kind = 'Iis'; Name = $b }
        Write-Host ("   {0,2}  Whole IIS configuration as it was on {1}, before an sv-app run  (last resort)" -f $i, $when)
    }
    Write-Host '    Q  Quit without changing anything'
    $c = (Read-Host 'Choose').Trim()
    if ($c -match '^[Rr]$') {
        if ((Read-Host 'Type YES to remove the 3 sv-app sites') -cne 'YES') { Warn 'Nothing changed.'; return }
        Remove-SvAppSites; return
    }
    if ($c -notmatch '^\d+$' -or [int]$c -lt 1 -or [int]$c -gt $items.Count) { Info 'Nothing changed.'; return }
    $pick = $items[[int]$c - 1]
    if ($pick.Kind -eq 'App') {
        if ((Read-Host "Type YES to put $($pick.Rel.App.Key) back to the version built $($pick.Rel.BuiltAt)") -cne 'YES') { Warn 'Nothing changed.'; return }
        Restore-Release $pick.Rel; return
    }
    Warn 'This restores ALL of IIS (every site, app pool and binding, including other apps) to that moment.'
    Warn 'Any IIS change made since then, by anyone, will be undone. Prefer the options above when they are enough.'
    if ((Read-Host "Type RESTORE IIS to restore $($pick.Name)") -cne 'RESTORE IIS') { Warn 'Nothing changed.'; return }
    & $appcmd restore backup $pick.Name | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "appcmd restore failed (exit $LASTEXITCODE)" }
    Ok "IIS restored to $($pick.Name). The configuration from just before this restore is saved as pre-sv-app-$stamp."
    $script:SkipCompare = $true
}
$script:SkipCompare = $false

# ---------------------------------------------------------------- deploy
try {
    if ($Mode -eq 'Deploy') {
        $secrets = [pscustomobject]@{ SecretKey=(New-Secret); SetupToken=(New-Secret); Pw=$sqlPw }

        Step 'Folders and permissions'
        foreach ($dir in $sharedKeys, $sharedDocs) { New-Item -ItemType Directory -Force $dir | Out-Null }
        foreach ($d in $sel) {
            New-Item -ItemType Directory -Force $d.Path, (Join-Path $d.Path 'data'), (Join-Path $d.Path 'logs') | Out-Null
            $script:Created.Add(@{ Kind='Folder'; Path=$d.Path })
        }

        foreach ($d in $sel) {
            Step "$($d.Key): app pool, files, site"
            New-WebAppPool -Name $d.Site | Out-Null
            $script:Created.Add(@{ Kind='Pool'; Name=$d.Site })
            $pp = "IIS:\AppPools\$($d.Site)"
            Set-ItemProperty $pp managedRuntimeVersion ''
            Set-ItemProperty $pp startMode 'AlwaysRunning'
            Set-ItemProperty $pp processModel.idleTimeout ([TimeSpan]::Zero)
            Set-ItemProperty $pp processModel.identityType 'ApplicationPoolIdentity'
            Ok "App pool $($d.Site) (No Managed Code, own identity)"

            Copy-Package $d
            Write-WebConfig $d
            Write-Settings $d $secrets
            Set-Content (Join-Path $d.Path $marker) "Created by deploy-sv-app.ps1 on $stamp"

            $id = "IIS AppPool\$($d.Site)"
            icacls $d.Path /grant "${id}:(OI)(CI)RX" | Out-Null
            icacls (Join-Path $d.Path 'data') /grant "${id}:(OI)(CI)M" | Out-Null
            icacls (Join-Path $d.Path 'logs') /grant "${id}:(OI)(CI)M" | Out-Null
            $keyRight = if ($d.Key -eq 'Admin') { 'M' } else { 'RX' }
            icacls $sharedKeys /grant "${id}:(OI)(CI)$keyRight" | Out-Null
            if ($d.Key -ne 'Sales') { icacls $sharedDocs /grant "${id}:(OI)(CI)M" | Out-Null }

            # All files are in place before the site exists, so its first start sees the final config
            New-Website -Name $d.Site -PhysicalPath $d.Path -ApplicationPool $d.Site -Port $d.Port -IPAddress '*' | Out-Null
            $script:Created.Add(@{ Kind='Site'; Name=$d.Site })
            Ok "Site $($d.Site) on http://*:$($d.Port)"

            if ($OpenFirewall) {
                New-NetFirewallRule -DisplayName "sv-app $($d.Key) ($($d.Port))" -Group 'sv-app' -Direction Inbound -Protocol TCP -LocalPort $d.Port -Action Allow | Out-Null
                $script:Created.Add(@{ Kind='Firewall'; Name="sv-app $($d.Key) ($($d.Port))" })
                Ok "Firewall rule for TCP $($d.Port)"
            }
        }

        Step 'Start (Admin first: it creates the shared key ring)'
        foreach ($d in ($sel | Sort-Object { if ($_.Key -eq 'Admin') { 0 } else { 1 } })) {
            Start-WebAppPool $d.Site -ErrorAction SilentlyContinue; Start-Website $d.Site
            $healthy = Test-Health $d
            if ($d.Key -eq 'Admin' -and $ApplyGrants -and -not $script:ReadGrantsDone) {
                if ($healthy) { $script:ReadGrantsDone = Invoke-Grants -TablesOnly }
                else { Warn 'Admin did not start, so BoL/Sales read grants were not applied. Fix Admin, then run -Mode Grants.' }
            }
        }
        Step 'Next'
        Info "If BoL or Sales can't read supervisors/stations: now that Admin has created its tables, run section 3 of deploy\sql\sv-app-grants.sql, then recycle $SitePrefix`Bol and $SitePrefix`Sales."
        Info "Create the first admin: POST http://localhost:$AdminPort/api/setup/bootstrap with header X-Setup-Token = the SetupToken in $(Join-Path ($defs[0].Path) 'appsettings.Production.json'), then blank SetupToken and recycle $($defs[0].Site)."
    }

    if ($Mode -eq 'Update') {
        foreach ($d in $sel) {
            Step "Update $($d.Key)"
            $saved = Save-Release $d 'replaced by an update'
            $off = Join-Path $d.Path 'app_offline.htm'
            '<html><body><h2>Updating, back in a minute.</h2></body></html>' | Set-Content $off
            Start-Sleep 3
            try { Copy-Package $d } finally { Remove-Item $off -ErrorAction SilentlyContinue }
            if (-not (Test-Health $d) -and $saved) {
                if ((Read-Host "$($d.Key) did not start. Put the previous version back now? (Y/N) [Y]").Trim() -notmatch '^[Nn]') {
                    $rel = @(Get-Releases | Where-Object { $_.Path -eq $saved })[0]
                    Restore-Release $rel
                }
            }
        }
    }
    if ($Mode -eq 'Rollback') { Invoke-Rollback }
    if (-not $script:SkipCompare) { Compare-Existing }
}
catch {
    Bad "Error: $($_.Exception.Message)"
    if ($Mode -eq 'Deploy' -and $script:Created.Count -gt 0) {
        Step 'Rolling back only what this run created'
        for ($i = $script:Created.Count - 1; $i -ge 0; $i--) {
            $c = $script:Created[$i]
            try {
                switch ($c.Kind) {
                    'Firewall' { Remove-NetFirewallRule -DisplayName $c.Name }
                    'Site'     { Remove-Website -Name $c.Name }
                    'Pool'     { Remove-WebAppPool -Name $c.Name }
                    'Folder'   { Rename-Item $c.Path "$($c.Path).failed-$stamp" }   # renamed, not deleted
                }
                Info "removed $($c.Kind) $($c.Name)$($c.Path)"
            } catch { Warn "Could not remove $($c.Kind) $($c.Name)$($c.Path): $($_.Exception.Message)" }
        }
        Compare-Existing
    }
    throw
}
finally {
    try { Stop-Transcript | Out-Null } catch { }
}
}   # end of $__svAppMain

try { . $__svAppMain }
catch {
    Write-Host ''
    Write-Host "  [ERROR] $($_.Exception.Message)" -ForegroundColor Red
    if ($_.InvocationInfo) { Write-Host "  at line $($_.InvocationInfo.ScriptLineNumber): $($_.InvocationInfo.Line.Trim())" -ForegroundColor DarkGray }
    Write-Host '  Nothing after this point was run. Copy the lines above when asking for help.'
    if (-not $__interactive) { throw }
}
finally {
    if ($__interactive) {
        Write-Host ''
        $again = (Read-Host 'Press Enter to go back to the menu, or type Q to close').Trim()
        if ($again -notmatch '^[Qq]') { & $PSCommandPath }   # fresh run of the menu, same window
    }
}
