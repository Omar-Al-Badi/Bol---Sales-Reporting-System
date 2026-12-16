# Configuration: appsettings and launch profiles

This document explains how `appsettings.json`, the environment overlays, the committed `*.example.json` templates, and `launchSettings.json` work together.

## File roles

Each app (`src/Admin.Web`, `src/Bol.Web`, `src/Sales.Web`) has its own set of the files below. The repository-root `.env` is read by all three, so keep only settings that are the same for every app there (such as `SECRET_KEY` or `DATABASE_PROVIDER`); a `DATABASE_NAME` or `DATABASE_PORT` in it would point all three apps at one database.

| File | Git | Role |
|------|-----|------|
| `appsettings.json` | Committed | Shared, non-secret defaults. `App:DeploymentMode` is `"dev"` so prod is never implicit. |
| `appsettings.Development.example.json` | Committed | Skeleton for local Development (hosts/ports/users; passwords empty). |
| `appsettings.Production.example.json` | Committed | Prod-shaped template; secrets empty. |
| `appsettings.Development.json` | Gitignored | Local overlay used at runtime when `ASPNETCORE_ENVIRONMENT=Development`. |
| `appsettings.Production.json` | Gitignored | Local/server overlay used at runtime when `ASPNETCORE_ENVIRONMENT=Production`. |
| `Properties/launchSettings.json` | Committed | Launch profiles. All set `ASPNETCORE_ENVIRONMENT=Development`; named profiles also set `DATABASE_PROVIDER`. |
| `.env` (repo root) | Gitignored | Optional flat `KEY=VALUE` overrides. Read when it exists; see [`README.md`](README.md#local-env-file). Copy from [`.env.example`](.env.example). |

On first build, MSBuild copies each example to the real filename **only if the real file is missing**. Existing local files are never overwritten.

The examples have **empty passwords**. After the skeleton is copied, fill `App:SuperadminPassword` (or leave both superadmin username and password empty to use the bootstrap API) and, for SqlServer / MySql / Postgres, the matching `Database:{Provider}.Password`. Container defaults are in [`Containerized_DB_Setup.md`](Containerized_DB_Setup.md). The app **refuses to start** if those required fields are still blank — it throws `InvalidOperationException` before the database comes up, listing every missing key.

The `*.example.json` files are excluded from publish output so templates do not land on IIS.

## The files are layered, not alternatives

ASP.NET Core always loads `appsettings.json` first, then overlays `appsettings.{Environment}.json`. With `ASPNETCORE_ENVIRONMENT=Development`, `appsettings.Development.json` wins on any key that appears in both.

Keys that exist only in the base file stay in effect unless you override them. Examples: `DataStorage`, `AllowedHosts`, `App:OtpLength`, `App:SmsDefaultCountryCode`, `App:AppTimezone`.

Precedence, lowest to highest: `appsettings.json` → `appsettings.{Environment}.json` → `.env` → environment variables → command-line arguments. A variable already set in the real environment is never replaced by `.env` (for example `DATABASE_PROVIDER` from a launch profile, or `DEPLOYMENT_MODE`). Set `USE_APPSETTINGS=false` to ignore every `appsettings*.json` file, and `DOTENV_ENABLED=false` to skip `.env`.

## What differs between the files

| Area | `appsettings.json` | Development overlay | Production overlay |
|------|--------------------|---------------------|--------------------|
| Deployment mode | `"dev"` | `"dev"` | `"prod"` — the only committed path that opts into prod |
| Logging | `Information` / ASP.NET `Warning` | `Debug` / ASP.NET `Information` | Same as base |
| Dev-only app flags | Not set | `ShowTestModeIndicator`, `AllowDocumentFileUpload`, `ShowMailtrapProvider`, `SeedProducts`, `DefaultLightGradientColor` | Not set |
| Upload email-failure UX | Not set (default off) | `AllowUploadSuccessOnEmailFailure` (false) | `AllowUploadSuccessOnEmailFailure` (false) |
| Superadmin seed | Not set | `SuperadminUsername` set; `SuperadminPassword` empty until you fill the local file | Empty placeholders |
| Secrets | None | Empty `SecretKey`; empty DB passwords | Empty `SecretKey`, `SetupToken`, credentials |
| Database | Sqlite + `DataDirectory` only | Same provider default, plus `RecreateOnStartup` / `CreateOnStartup` and `SqlServer` / `MySql` / `Postgres` connection blocks (passwords empty) | Provider left blank (set `DATABASE_PROVIDER`; prod refuses to start without it), `IsExternal: false`, and an empty `External` block |
| Storage / hosts | `DataStorage` paths, `AllowedHosts: "*"` | Inherited from the base file | Repeated with the same paths |

The Data Protection key ring for encrypted portal secrets (`smtp_password`, `sms_password`, `sms_api_token`) is written under `{Database:DataDirectory}/keys` (default `data/keys`, next to the SQLite file). Include that folder in backups with the database.

## Why `dotnet run` is Development

`dotnet run --project src/Admin.Web` (no `--launch-profile`; the same holds for `Bol.Web` and `Sales.Web`) is **not** reading only `appsettings.json`.

1. `dotnet run` applies `src/Admin.Web/Properties/launchSettings.json`.
2. Without `--launch-profile`, it uses the **first** profile (`http`).
3. That profile sets `ASPNETCORE_ENVIRONMENT=Development`.
4. The host then loads:
   - `appsettings.json` → `App:DeploymentMode` = `"dev"`
   - `appsettings.Development.json` → still `"dev"`, plus logging, seed credentials, and DB connection blocks
5. The app binds the merged value (`DEPLOYMENT_MODE` env var, else `App:DeploymentMode`).

Visual Studio / Rider do the same when they use a launch profile.

Named profiles such as `http (Sqlite)` also set `DATABASE_PROVIDER` and override `Database:Provider` from appsettings. The default `http` profile does not set `DATABASE_PROVIDER`.

## Two different “prod / dev” concepts

| Setting | Meaning |
|---------|---------|
| `ASPNETCORE_ENVIRONMENT` | Which extra `appsettings.{Environment}.json` file to load. Launch profiles set this to `Development`. ASP.NET Core defaults this to `Production` when unset. |
| `App:DeploymentMode` | This app’s own switch (`IsDevMode`, OTP bypass, `_dev` database name, etc.). Comes from the **merged** config. |

`appsettings.json` saying `"dev"` is the fallback when no overlay overrides it. Prod is an explicit opt-in:

- copy/fill `appsettings.Production.json` (from the example) so the Production overlay sets `"prod"`, or
- set `DEPLOYMENT_MODE=prod`

If the Production overlay is missing, even `ASPNETCORE_ENVIRONMENT=Production` still inherits `DeploymentMode: dev` from the base file.

## How to run without the Development overlay

Skip `launchSettings.json` (ASP.NET Core then defaults the environment to Production):

```bash
dotnet run --project src/Admin.Web --no-launch-profile
```

That loads `appsettings.json` plus `appsettings.Production.json` if the local file exists. Without a Production overlay (or `DEPLOYMENT_MODE=prod`), `DeploymentMode` stays `"dev"`.
