# al Maha NSS and BoL Portal (.NET)

One ASP.NET Core app with three sites, chosen by hostname:

- **Admin dashboard**: users, Bills of Lading, Daily Sales (Reporting Status, Monthly Report with Excel export, corrections, Settings) and App Configuration.
- **BoL supervisor site**: phone-code sign-in and Bill of Lading upload.
- **Daily Sales supervisor site**: phone-code sign-in and the daily fuel sales form for the supervisor's stations.

## Requirements

- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- Windows Server: [ASP.NET Core Hosting Bundle](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/iis/) for IIS

## Quick start (development)

### Visual Studio

1. Open `Portal.slnx` (not an individual `.csproj`).
2. **Portal.Web** is the default startup project. If F5 still targets a class library, right-click **Portal.Web** → **Set as Startup Project**.
3. Press **F5** — the app opens at `http://localhost:5280` (or the port in the console).

### Command line

```bash
dotnet restore
dotnet run --project src/Portal.Web
```

The first build copies [`appsettings.Development.example.json`](src/Portal.Web/appsettings.Development.example.json) to a local `appsettings.Development.json` if that file is missing. The local file is gitignored. The example has **empty passwords** — set `App:SuperadminPassword` (or `SUPERADMIN_PASSWORD`) before the first run, or leave both superadmin username and password empty to use the bootstrap API. For SqlServer / MySql / Postgres, also set the provider password (see [`Containerized_DB_Setup.md`](Containerized_DB_Setup.md)). Startup exits with a clear error if those required fields are still blank.

Open `http://localhost:5280` (or the port shown in the console).

### Database provider (development)

In development, pick the database via `Database:Provider` in local `appsettings.Development.json` (created from the [example](src/Portal.Web/appsettings.Development.example.json)), or use a launch profile:

| Launch profile | Provider |
|----------------|----------|
| `http` / `https` | Uses `Database:Provider` from `appsettings.Development.json` (default) |
| `http (Sqlite)` / `https (Sqlite)` | SQLite file under `data/` |
| `http (SqlServer)` / `https (SqlServer)` | SQL Server (e.g. Docker container on port 1433) |
| `http (MySql)` / `https (MySql)` | MySQL (e.g. Docker container on port 3306) |
| `http (Postgres)` / `https (Postgres)` | PostgreSQL (e.g. Docker container on port 5432) |

HTTP profiles listen on `http://localhost:5280`. HTTPS profiles also listen on `https://localhost:7280` (Kestrel TLS; the database connection is unchanged).

```bash
dotnet run --project src/Portal.Web --launch-profile "http (Postgres)"
```

Override with environment variable: `DATABASE_PROVIDER=SqlServer`.

Plain `dotnet run --project src/Portal.Web` (without `--launch-profile`) uses the **first** launch profile in `launchSettings.json` (`http`), which does **not** set `DATABASE_PROVIDER`, so `Database:Provider` in local `appsettings.Development.json` is used. Named profiles such as `http (Sqlite)` set `DATABASE_PROVIDER` explicitly and override appsettings.

Connection settings for container databases are in local `appsettings.Development.json` under `Database:SqlServer`, `Database:MySql`, and `Database:Postgres`. See [`containerized_db_setup.md`](containerized_db_setup.md) for Docker setup.

On first run, the app creates the database if missing, applies EF migrations, and seeds superadmin (when username and password are set) and products from config.

EF Core migrations are **provider-specific**. Each database backend has its own migration assembly under `src/Portal.Infrastructure.Migrations.*`. When you change the model, add a migration to all four projects:

```bash
chmod +x scripts/regenerate-migrations.sh   # once
./scripts/regenerate-migrations.sh YourMigrationName
```

To squash all Portal migrations into a single `00000000000000_InitialCreate` per provider, run `./scripts/flatten-migrations.sh`, then reset dev databases (`RecreateOnStartup` or drop).

Each provider uses its own history table (for example `__EFMigrationsHistory_SqlServer`). Switching `Database:Provider` starts fresh against that provider's migration history.

### Deployment mode and database names

`App:DeploymentMode` is `dev` or `prod`. Committed [`appsettings.json`](src/Portal.Web/appsettings.json) defaults to `dev`. Prod is an explicit opt-in via local `appsettings.Production.json` (copy [`appsettings.Production.example.json`](src/Portal.Web/appsettings.Production.example.json)) or `DEPLOYMENT_MODE=prod`. Config values under `Database:SqlServer`, `Database:MySql`, and `Database:Postgres` are **base** catalog names. When mode is `dev`, the app appends `_dev` at runtime; prod uses the base name unchanged.

| Provider | Base name (config) | Effective prod | Effective dev |
|----------|-------------------|----------------|----------------|
| Sqlite | `portal` | `data/portal.db` | `data/portal_dev.db` |
| SqlServer | `Portal` | `Portal` | `Portal_dev` |
| MySql / Postgres | `portal` | `portal` | `portal_dev` |

**Reset database (Development only):** set `"RecreateOnStartup": true` under `Database` in `appsettings.Development.json` and restart once. After a successful recreate, the app writes the flag back to `false` so later restarts keep the data. Or use a one-shot env var:

```bash
DATABASE_RECREATE_ON_STARTUP=true dotnet run --project src/Portal.Web --launch-profile "http (Sqlite)"
```

This wipes all data in the connected database. It is blocked outside the Development environment.

### First-run credentials

Two ways to create the initial superadmin. Use one or the other — not both.

#### Option A: Config/env seeding (default for local dev)

Set environment variables before first start (or add to `appsettings.Development.json` under `App`). Both username and password must be set — if only the username is set, startup fails. On first start with an empty `Users` table, the app creates the superadmin automatically.

| Variable | Purpose |
|----------|---------|
| `SUPERADMIN_USERNAME` | Initial superadmin username |
| `SUPERADMIN_PASSWORD` | Initial superadmin password |
| `SECRET_KEY` | Session cookie HMAC signing (required in production) |
| `DEPLOYMENT_MODE` | `dev` or `prod` (appends `_dev` to database names when `dev`) |

#### Option B: Bootstrap API

Use when you do not want the initial password in config (e.g. production/IIS). Prerequisites:

- Set `SETUP_TOKEN` or `App:SetupToken` to a strong secret.
- Leave **both** `SuperadminUsername` and `SuperadminPassword` empty (the Development example sets the username; clear it in the local file). If only the username is set, startup fails. If both are set, startup seeding runs first.
- Database must have no users (fresh DB or after `RecreateOnStartup`).

Then call:

```bash
curl -X POST http://localhost:5280/api/setup/bootstrap \
  -H "Content-Type: application/json" \
  -H "X-Setup-Token: YOUR_SETUP_TOKEN" \
  -d '{"username":"admin","password":"secret"}'
```

Responses: **201** on success, **403** if the token is missing or wrong, **409** if users already exist.

## Configuration

Layered like a typical ASP.NET Core app: committed `appsettings.json` → committed `appsettings.*.example.json` skeletons (copied to the real overlay filenames on first build if missing; overlays are gitignored) → local `.env` file → environment variables and command-line arguments win last.

Shared defaults live in committed [`appsettings.json`](src/Portal.Web/appsettings.json). Environment-specific values go in local (gitignored) `appsettings.Development.json` / `appsettings.Production.json`, created from the matching `*.example.json` on first build (passwords in the examples are empty). The app refuses to start if a superadmin username is set without a password, a non-Sqlite provider has a blank password, or `DeploymentMode` is `prod` without `SecretKey`. See [`Appsettings_And_Launch_Profiles.md`](Appsettings_And_Launch_Profiles.md). User roles and what each role can do are in [`Roles_And_Permissions.md`](Roles_And_Permissions.md).

### Local `.env` file

If a file named `.env` exists in the repository root (the folder that contains `Portal.slnx`), its values override `appsettings*.json`. Copy [`.env.example`](.env.example) to get started. The file is gitignored.

- **Precedence:** `appsettings*.json` < `.env` < environment variables < command-line arguments. A variable already set in the environment is never replaced by `.env`.
- **Names:** use the flat names in the table below (for example `DATABASE_HOST`), or nested names with `__` (for example `Database__IsExternal=true`).
- **Quoting:** wrap a value in single quotes to stop `$` from being expanded, for example `DATABASE_PASSWORD='p$ss#word'`. Passwords are otherwise used exactly as typed.
- **Host settings:** `ASPNETCORE_*` and `DOTNET_*` keys are read before the file loads, so the loader skips them and the startup log lists them as ignored. Set them in the launch profile, the shell, or Coolify instead.
- **Database values:** if `.env` sets any `DATABASE_*` or `Database__*` value, also set `USE_APPSETTINGS=false`. Otherwise any value you leave out falls back to `appsettings*.json` (for example, `appsettings.Production.json` can set `Database:IsExternal` and an SSL mode). The startup log warns when this happens.
- **`USE_APPSETTINGS=false`** ignores every `appsettings*.json` file, so only `.env`, environment variables, and code defaults apply. A missing required value then fails startup instead of falling back.
- **`DOTENV_ENABLED=false`** skips the `.env` file entirely.
- **Startup logs** list the names (never the values) of the keys loaded from `.env`.

### Environment variables

| Variable | Purpose |
|----------|---------|
| `DEPLOYMENT_MODE` | `dev` or `prod`. Controls the `_dev` database-name suffix and the production startup checks |
| `DATABASE_PROVIDER` | `SqlServer`, `MySql`, `Postgres`, or `Sqlite`. **Required when `DEPLOYMENT_MODE` is `prod`**; there is no silent Sqlite fallback in prod. In dev it defaults to `Database:Provider` |
| `DATABASE_HOST` / `DATABASE_PORT` / `DATABASE_NAME` / `DATABASE_USER` / `DATABASE_PASSWORD` | Server databases (SqlServer, MySql, Postgres). Required. Port defaults to 5432, 3306, or 1433. The password is used exactly as typed |
| `DATABASE_SSLMODE` | Postgres and MySql only, using each provider's own values (see [Database fields](#database-fields)) |
| `DATABASE_ENCRYPT` / `DATABASE_TRUST_SERVER_CERTIFICATE` | SqlServer only; defaults `true` / `false` |
| `DATABASE_FILE` | Sqlite only. File path, used exactly as given. Default is `portal.db` (or `portal_dev.db`) in `Database:DataDirectory` |
| `DATABASE_CREATE_ON_STARTUP` | `false` stops the app creating a missing internal database |
| `DATABASE_RECREATE_ON_STARTUP` | **Development only.** Drops and recreates the database on startup; refused for external databases |
| `SECRET_KEY` | Session-token signing key. Required in prod; the `change-me…` placeholder is refused |
| `SUPERADMIN_USERNAME` / `SUPERADMIN_PASSWORD` | First superadmin, created only when none exists |
| `SETUP_TOKEN` | Enables `POST /api/setup/bootstrap` |
| `ALLOW_OTP_BYPASS` | Accepts the test OTP code. Set `false` in production |
| `APP_TIMEZONE` | Ticket and period timezone (default `Asia/Muscat`) |
| `USE_APPSETTINGS` | `false` ignores every `appsettings*.json` file |
| `DOTENV_ENABLED` | `false` skips the `.env` file |

### Database fields

Set the database with the `DATABASE_*` variables. For each field, a set variable overrides the nested setting: `Database:External:*` when `Database:IsExternal` is `true`, otherwise `Database:<Provider>:*`. A missing variable falls back to the nested setting. A variable that is set but blank is treated as empty, so a blank required field fails startup instead of falling back.

Example for Coolify with Postgres:

```
DATABASE_PROVIDER=Postgres
DATABASE_HOST=db.internal
DATABASE_PORT=5432
DATABASE_NAME=portal
DATABASE_USER=portal
DATABASE_PASSWORD=...
DATABASE_SSLMODE=Require
```

- `DATABASE_PROVIDER` is required in prod. In dev it defaults to `Sqlite`.
- The startup guard refuses a variable that doesn't apply to the chosen provider, such as `DATABASE_FILE` with `Postgres` or `DATABASE_SSLMODE` with `SqlServer`.
- `DATABASE_SSLMODE` uses each provider's own values. Postgres: `Disable`, `Allow`, `Prefer`, `Require`, `VerifyCA`, `VerifyFull`. MySql: `None`, `Preferred`, `Required`, `VerifyCA`, `VerifyFull`. SqlServer has no sslmode; use `DATABASE_ENCRYPT` and `DATABASE_TRUST_SERVER_CERTIFICATE` instead.
- For internal databases, the app creates a missing database on startup when `Database:CreateOnStartup` is `true` (the default). The database user needs permission to create databases.
- The `_dev` suffix is added only to internal databases in dev mode, so point dev and prod at different external databases.
- Switching to a different database starts empty. No data is copied between providers.
- `Database:ConnectionString` in config is a raw override that replaces all of these fields.

### External databases (production)

Set `Database:IsExternal` to `true` in production to use a managed database instead of an internal one. Keep the Development overlay internal: the app refuses to start an external database in `dev` mode.

```json
"Database": {
  "Provider": "Postgres",
  "IsExternal": true,
  "External": {
    "Host": "<host>",
    "Port": "5432",
    "Database": "<database>",
    "User": "<user>",
    "Password": "<password>",
    "SslMode": "Require"
  }
}
```

The same values can be given as `DATABASE_*` variables; they override the `External` block field by field.

- **Keep the password out of committed files.** Use `DATABASE_PASSWORD` (or `Database__External__Password`) in the environment.
- **The app never creates an external database.** Create it on the server first, or startup fails.
- **The app never drops an external database.** `RecreateOnStartup` and `DATABASE_RECREATE_ON_STARTUP` must be off, or startup fails.
- **Migrations run automatically at startup**, as they do for internal databases.
- **Back up before any schema-changing deploy.** Resetting an external database deletes all of its data. Uploaded files in `data/uploads` and the key ring in `data/keys` stay on the app server and are not part of the database.

| Section | Key | Description |
|---------|-----|-------------|
| `App` | `DeploymentMode` | `dev` / `prod` |
| `App` | `SecretKey` | Session signing key |
| `App` | `SetupToken` | Bootstrap API header token |
| `App` | `AllowOtpBypass` | Test mode OTP bypass (`0000`) |
| `App` | `ShowTestModeIndicator` | Amber theme-toggle test styling (defaults to on in dev, off in prod) |
| `App` | `AllowDocumentFileUpload` | Gallery/file picker on upload-document capture step (defaults to on in dev, off in prod) |
| `App` | `ShowMailtrapProvider` | Mailtrap option in App Configuration email tab (defaults to on in dev, off in prod) |
| `App` | `AllowUploadSuccessOnEmailFailure` | When email is not configured or SMTP send fails, still return HTTP 200 and show the upload success step (opt-in; defaults to off). Document is saved either way. Override with `ALLOW_UPLOAD_SUCCESS_ON_EMAIL_FAILURE`. |
| `Database` | `Provider` | `Sqlite` (default in dev), `SqlServer`, `MySql`, or `Postgres`. In prod, set `DATABASE_PROVIDER` instead (required) |
| `Database` | `IsExternal` | `true` uses the `External` block (managed database, prod only). The app never creates or drops it. See [External databases](#external-databases-production) |
| `Database` | `External` | `Host`, `Port`, `Database`, `User`, `Password`, `SslMode`, `Encrypt`, `TrustServerCertificate`, used when `IsExternal` is `true` |
| `Database` | `DataDirectory` | SQLite files and the Data Protection key ring (`data/keys`). Back up `keys` with the database — SMTP/SMS passwords are encrypted with it. |
| `Database` | `ConnectionString` | Override connection string (optional) |
| `Sites` | `Bol:Hosts`, `Bol:Url` | Hostnames of the Bill of Lading supervisor site and its full address (dev: `bol-automation.localhost`). Empty: the supervisor pages stay on the admin host |
| `Sites` | `Sales:Hosts`, `Sales:Url` | Hostnames of the Daily Sales supervisor site and its full address (dev: `nss-sales.localhost`). Empty: no Daily Sales site |
| `Sales` | `TimeZone` | Time zone the stations report in (default `Asia/Muscat`); "today" and the deadline follow it |
| `Sales` | `SeedDemo` | Development only: add two weeks of demo Daily Sales for the existing fuel stations when there are none |
| `Database` | `RecreateOnStartup` | **Development only** — drop and recreate database on startup (default `false`; not in prod config). After a successful recreate, the flag is written back to `false` in `appsettings.{Environment}.json` |
| `Database` | `CreateOnStartup` | Create the database catalog/file on startup when missing (default `true`; set `false` in dev when the DB must be pre-provisioned). Override with `DATABASE_CREATE_ON_STARTUP=false` |
| `Database` | `SqlServer` / `MySql` / `Postgres` | Host, port, credentials for container DBs (dev config) |
| `DataStorage` | `UploadsPath` | Logo and upload directory |
| `DataStorage` | `DocumentsPath` | PDF and original-image files for documents |

Environment variables override app options where implemented in [`DependencyInjection.cs`](src/Portal.Infrastructure/DependencyInjection.cs) (`SECRET_KEY`, `SUPERADMIN_*`, `SETUP_TOKEN`, `SHOW_MAILTRAP_PROVIDER`, `DATABASE_PROVIDER`, etc.). See [Environment variables](#environment-variables) for the full list. **SMTP credentials are not read from environment variables in the .NET app** — configure email via Admin Portal Settings. SMTP/SMS secrets are stored encrypted in `portal_settings` (Data Protection; keys under `data/keys`).

For demo recording in dev mode with prod-looking UI, set these UI flags to `false` while keeping `DeploymentMode` as `dev`:

```json
"App": {
  "DeploymentMode": "dev",
  "ShowTestModeIndicator": false,
  "AllowDocumentFileUpload": false,
  "ShowMailtrapProvider": false
}
```

## Deploy on Coolify

Coolify builds the app from the repository with Nixpacks ([`nixpacks.toml`](nixpacks.toml)), so no Dockerfile is needed. Set these in the application's **Environment Variables**, marking secrets as secret. The commented, paste-ready list is in [`.env.example`](.env.example).

| Variable | Value |
|----------|-------|
| `DEPLOYMENT_MODE` | `prod`. **Required.** Nixpacks does not set it, and without it the app runs in dev mode |
| `SECRET_KEY` | Long random string (secret). Required in prod; the example placeholder is refused |
| `DATABASE_PROVIDER` | `Postgres`, `MySql`, `SqlServer`, or `Sqlite` (required in prod) |
| `DATABASE_HOST` / `DATABASE_NAME` / `DATABASE_USER` / `DATABASE_PASSWORD` | Connection details for a server database (password is secret) |
| `DATABASE_SSLMODE` | Optional; the provider's own values |
| `Database__IsExternal` | `true` for a managed database (see [External databases](#external-databases-production)) |
| `ALLOW_OTP_BYPASS` | `false` |
| `SUPERADMIN_USERNAME` / `SUPERADMIN_PASSWORD` | First superadmin, created only when none exists (password is secret). Or leave both empty and use `SETUP_TOKEN` with the bootstrap API |
| `SETUP_TOKEN` | Optional; enables `POST /api/setup/bootstrap` (secret) |
| `APP_TIMEZONE` | Optional; defaults to `Asia/Muscat` |
| `Database__DataDirectory` | `/app/data` (absolute, so the volume path does not depend on the `out/` working directory) |
| `DataStorage__UploadsPath` | `/app/data/uploads` |
| `DataStorage__DocumentsPath` | `/app/data/uploads/documents` |

`ASPNETCORE_URLS=http://0.0.0.0:8080` and `ASPNETCORE_ENVIRONMENT=Production` are already set in `nixpacks.toml`. The first overrides the C# provider's default port (3000), so keep **Ports Exposes** at `8080`. If you change the port, change both. These are host settings, so they cannot come from `.env`.

Coolify does not use a local `.env` file. The file is gitignored and never part of the build.

**Persistent storage.** Mount a Coolify persistent volume at `/app/data`. That folder holds uploads, the key ring (`data/keys`) that decrypts stored portal secrets, and the SQLite database if you use Sqlite. Without a volume, uploads are lost and encrypted secrets can't be read after a redeploy. Confirm the working directory with `pwd` in the app's Terminal.

**Health checks.** These endpoints need no login and return plain text:

| Endpoint | Checks | Status |
|----------|--------|--------|
| `/health/live` | The process is serving. Makes no database call | `200` |
| `/health/ready` | The database answers | `200` or `503` |
| `/health` | Everything above, plus the SMS failure counter | `200` or `503` |

Point Coolify's health check at `/health/live`, so a database outage doesn't take the only container out of routing. Use `/health/ready` for an uptime monitor. In the application's **Healthcheck** settings, choose **HTTP** with method `GET`, scheme `http`, host `localhost`, port `8080`, path `/health/live`, a start period of `120` seconds (migrations run before the server listens), interval `30`, timeout `5`, and retries `3`.

The HTTP check runs inside the container and needs `curl` or `wget`. Before enabling it, open the app's Terminal and run `command -v curl || command -v wget`. If neither exists, leave the health check off.

## IIS deployment

1. Install .NET 8 Hosting Bundle on Windows Server.
2. Publish:

   ```powershell
   .\deploy\publish.ps1 -OutputPath C:\inetpub\Portal
   ```

3. Configure IIS (run as Administrator):

   ```powershell
   .\deploy\iis-setup.ps1 -PhysicalPath C:\inetpub\Portal -Port 8080
   ```

4. Opt into prod (`App:DeploymentMode` is `"dev"` in the committed base file). Either copy [`appsettings.Production.example.json`](src/Portal.Web/appsettings.Production.example.json) to `appsettings.Production.json` on the server and fill values, or set `DEPLOYMENT_MODE=prod` plus secrets via IIS **Configuration Editor** or `web.config` `<environmentVariables>`:
   - `SECRET_KEY`
   - `DATABASE_PROVIDER` (required in prod; the app refuses to start without it, so add it to `web.config` before the next start)
   - `SUPERADMIN_USERNAME` / `SUPERADMIN_PASSWORD` (first run only), **or** `SETUP_TOKEN` and use the bootstrap API (see [First-run credentials](#first-run-credentials))
   - SMTP/SMS settings (or configure via Admin App Configuration UI)

Ensure the app pool identity has **Modify** access to `data/` and `logs/` (the setup script grants this).

## Project structure

```
src/
  Portal.Domain/          Entities and constants
  Portal.Application/     Auth, validation, DTOs
  Portal.Infrastructure/ EF Core, SMS, SMTP, services
  Portal.Infrastructure.Migrations.*/  Provider-specific EF migrations
  Portal.Web/             Host, API, wwwroot static UI
deploy/
  web.config                    IIS in-process hosting
  publish.ps1                   Publish script
  iis-setup.ps1                 IIS site setup
```