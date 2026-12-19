# al Maha NSS and BoL Portal (.NET)

Three ASP.NET Core apps, each a separate process with its own database:

| App | Project | Dev address | Database | What it does |
|-----|---------|-------------|----------|--------------|
| **Admin** | `src/Admin.Web` | `http://localhost:5280` | Admin (`admin_dev.db`) | Staff: users, roles, fuel stations, Bills of Lading, Daily Sales (Reporting Status, Monthly Report with Excel export, corrections, Settings) and App Configuration |
| **BoL** | `src/Bol.Web` | `http://localhost:5281` | BoL (`bol_dev.db`) | Supervisors: phone-code sign-in and Bill of Lading upload |
| **Daily Sales** | `src/Sales.Web` | `http://localhost:5282` | Sales (`sales_dev.db`) | Supervisors: phone-code sign-in and the daily fuel sales form |

### How the apps share data

- **Admin's database is the directory**: users and supervisor phones, roles and permissions, fuel stations and who supervises them, products, App Configuration (branding, SMS, email) and the Daily Sales settings. Only Admin writes it.
- **BoL and Daily Sales read the directory** from Admin's database every 60 seconds and keep the last copy in their own database (password hashes are not copied). If Admin or its database is down, they keep signing supervisors in, taking uploads and sales, and sending SMS and email from that copy, including after a restart. They never call the Admin app.
- **Admin reads the BoL and Sales databases** for the Bills of Lading screen, Reporting Status, the Monthly Report and the Excel export, and writes there only for staff corrections (crop fixes, sales corrections). So Admin can be changed and restarted at any time without stopping uploads or daily reporting.
- **One key ring** (`data/keys`, or `DataProtection:KeysPath`) is shared by all three apps: it decrypts the stored SMS and email passwords and signs the app-switcher links. Only Admin creates keys.
- **Shared folders**: Admin opens the bill files BoL saves, so both point `DataStorage:DocumentsPath` at the same folder.
- **Schema changes**: the directory tables exist in all three databases. A change to them goes in all three (`scripts/regenerate-migrations.sh Admin|Bol|Sales <Name>`), and never renames or drops a column in one step, because BoL and Sales may run an older version for a while.

The shared code is in `src/Portal.Web.Common` (sign-in, branding, theme, the supervisor header menu, health checks and the shared static files).

## Requirements

- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- Windows Server: [ASP.NET Core Hosting Bundle](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/iis/) for IIS

## Quick start (development)

### Visual Studio, Rider or VS Code

Open `Portal.slnx` (or the repository folder in VS Code) and pick the **All apps (Admin, BoL, Daily Sales)** launch profile, then press **F5** or Run. Admin opens at `http://localhost:5280`, BoL at `http://localhost:5281`, Daily Sales at `http://localhost:5282`. Start order doesn't matter.

- **Visual Studio** (17.11 or later): the profile comes from `Portal.slnLaunch`; pick it in the startup dropdown on the toolbar.
- **Rider**: the profile comes from `.run/All apps.run.xml`; pick it in the run configurations dropdown.
- **VS Code** (C# Dev Kit): the profile comes from `.vscode/launch.json`; pick it in Run and Debug.

Each profile uses each app's `http` launch profile. To run one app, or another database provider, pick that app's own profile instead.

### Command line

```bash
dotnet restore
dotnet run --project src/Admin.Web    # first: creates the Admin database and the key ring
dotnet run --project src/Bol.Web      # in a second terminal
dotnet run --project src/Sales.Web    # in a third terminal
```

In development all three use the repository's `data/` folder (`Database:DataDirectory` is `../../data`): `admin_dev.db`, `bol_dev.db`, `sales_dev.db`, `keys/`, and `bol/documents` for the bill files. On a new checkout, starting Admin first is simplest; BoL and Daily Sales wait for its database only on their very first start.

Each app's first build copies its `appsettings.Development.example.json` (for example [Admin's](src/Admin.Web/appsettings.Development.example.json)) to a local `appsettings.Development.json` if that file is missing. The local file is gitignored. The example has **empty passwords** — set `App:SuperadminPassword` (or `SUPERADMIN_PASSWORD`) before the first run, or leave both superadmin username and password empty to use the bootstrap API. For SqlServer / MySql / Postgres, also set the provider password (see [`Containerized_DB_Setup.md`](Containerized_DB_Setup.md)). Startup exits with a clear error if those required fields are still blank.

Open `http://localhost:5280` for Admin. Supervisors sign in on the BoL and Daily Sales addresses.

### Database provider (development)

In development, pick the database via `Database:Provider` in local `appsettings.Development.json` (created from the [example](src/Admin.Web/appsettings.Development.example.json)), or use a launch profile:

| Launch profile | Provider |
|----------------|----------|
| `http` / `https` | Uses `Database:Provider` from `appsettings.Development.json` (default) |
| `http (Sqlite)` / `https (Sqlite)` | SQLite file under `data/` |
| `http (SqlServer)` / `https (SqlServer)` | SQL Server (e.g. Docker container on port 1433) |
| `http (MySql)` / `https (MySql)` | MySQL (e.g. Docker container on port 3306) |
| `http (Postgres)` / `https (Postgres)` | PostgreSQL (e.g. Docker container on port 5432) |

HTTP profiles listen on `http://localhost:5280`. HTTPS profiles also listen on `https://localhost:7280` (Kestrel TLS; the database connection is unchanged).

```bash
dotnet run --project src/Admin.Web --launch-profile "http (Postgres)"
```

Override with environment variable: `DATABASE_PROVIDER=SqlServer`.

Plain `dotnet run --project src/Admin.Web` (without `--launch-profile`) uses the **first** launch profile in `launchSettings.json` (`http`), which does **not** set `DATABASE_PROVIDER`, so `Database:Provider` in local `appsettings.Development.json` is used. Named profiles such as `http (Sqlite)` set `DATABASE_PROVIDER` explicitly and override appsettings.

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

`App:DeploymentMode` is `dev` or `prod`. Committed [`appsettings.json`](src/Admin.Web/appsettings.json) defaults to `dev`. Prod is an explicit opt-in via local `appsettings.Production.json` (copy [`appsettings.Production.example.json`](src/Admin.Web/appsettings.Production.example.json)) or `DEPLOYMENT_MODE=prod`. Config values under `Database:SqlServer`, `Database:MySql`, and `Database:Postgres` are **base** catalog names. When mode is `dev`, the app appends `_dev` at runtime; prod uses the base name unchanged.

| Provider | Base name (config) | Effective prod | Effective dev |
|----------|-------------------|----------------|----------------|
| Sqlite | `portal` | `data/portal.db` | `data/portal_dev.db` |
| SqlServer | `Portal` | `Portal` | `Portal_dev` |
| MySql / Postgres | `portal` | `portal` | `portal_dev` |

**Reset database (Development only):** set `"RecreateOnStartup": true` under `Database` in `appsettings.Development.json` and restart once. After a successful recreate, the app writes the flag back to `false` so later restarts keep the data. Or use a one-shot env var:

```bash
DATABASE_RECREATE_ON_STARTUP=true dotnet run --project src/Admin.Web --launch-profile "http (Sqlite)"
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

Shared defaults live in committed [`appsettings.json`](src/Admin.Web/appsettings.json). Environment-specific values go in local (gitignored) `appsettings.Development.json` / `appsettings.Production.json`, created from the matching `*.example.json` on first build (passwords in the examples are empty). The app refuses to start if a superadmin username is set without a password, a non-Sqlite provider has a blank password, or `DeploymentMode` is `prod` without `SecretKey`. See [`Appsettings_And_Launch_Profiles.md`](Appsettings_And_Launch_Profiles.md). User roles and what each role can do are in [`Roles_And_Permissions.md`](Roles_And_Permissions.md).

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
| `Sites` | `Bol:Url` | Full address of the BoL app (dev: `http://localhost:5281`). Used by the supervisor header menu's Switch App and Admin's supervisor login redirect. Empty: no switching to BoL |
| `Sites` | `Sales:Url` | Full address of the Daily Sales app (dev: `http://localhost:5282`). Empty: no switching to Daily Sales |
| `ConnectionStrings` | `Admin` (BoL, Sales) | Connection string of Admin's database. Use a **read-only** login (see below). Dev Sqlite: empty means `{DataDirectory}/admin_dev.db`, opened read-only |
| `ConnectionStrings` | `Bol`, `Sales` (Admin) | Connection strings of the BoL and Sales databases. Dev Sqlite: empty means `{DataDirectory}/bol_dev.db` and `sales_dev.db` |
| `Database` | `SqliteName` | The app's own Sqlite file name: `admin`, `bol` or `sales` (`{name}_dev.db` in dev) |
| `DataProtection` | `KeysPath` | The shared key ring folder. All three apps must use the same folder. Default `{DataDirectory}/keys` |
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

## Deploying three apps

Each app is deployed and restarted on its own, with its own address and its own database. All three need:

- The same `SECRET_KEY` and the same key ring folder (`DataProtection__KeysPath`, a shared volume or network folder). Admin creates the keys; BoL and Daily Sales only read them.
- Their own `DATABASE_*` settings for their own database (`portal_admin`, `portal_bol`, `portal_sales`, or the names you choose).
- `Sites__Bol__Url` and `Sites__Sales__Url`, so supervisors can switch between the two supervisor apps.

BoL and Daily Sales also need `ConnectionStrings__Admin`. Give them a **read-only** login on Admin's database, limited to the directory tables (`users` without `password_hash`, `user_roles`, `roles`, `role_permissions`, `platforms`, `platform_operators`, `products`, `portal_settings`, `sales_report_settings`). For example on Postgres:

```sql
CREATE ROLE portal_reader LOGIN PASSWORD '...';
GRANT SELECT (id, username, display_name, phone_number, role, created_at) ON users TO portal_reader;
GRANT SELECT ON user_roles, roles, role_permissions, platforms, platform_operators, products, portal_settings, sales_report_settings TO portal_reader;
```

Admin needs `ConnectionStrings__Bol` and `ConnectionStrings__Sales` with read and write access (staff corrections), and `DataStorage__DocumentsPath` pointing at BoL's documents folder.

## Deploy on Coolify

Create one Coolify application per app from the same repository, and set `PORTAL_APP` to `Admin`, `Bol` or `Sales` (build and runtime). Each gets its own variables below.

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

Use [`deploy/deploy-sv-app.ps1`](deploy/deploy-sv-app.ps1). It is built for a Windows server that already hosts other sites: it never modifies existing IIS sites, app pools or databases, and puts the three apps on three separate ports. Run `Get-Help .\deploy\deploy-sv-app.ps1 -Full` for all options.

1. Before unzipping the download, right-click the zip > Properties > tick **Unblock** > OK, so Windows doesn't warn about each file.
2. Optional: copy `deploy\deploy-sv-app.secrets.example` to `deploy\deploy-sv-app.secrets` and fill in the SQL server and the 3 passwords, so the script doesn't ask for them. That file is gitignored; restrict it to Administrators and delete it after deploying.
3. Double-click `deploy\deploy-sv-app.cmd`. It asks Windows for Administrator rights itself and opens the menu. (Or run `.\deploy\deploy-sv-app.ps1` with no options.) Pick from the menu in this order:
   - **3** Build the app packages (on any Windows PC with the .NET 8 SDK).
   - **2** Check the server and the 3 SQL logins. Changes nothing.
   - **5** Deploy (builds the apps first if they are missing and the .NET 8 SDK is installed). Defaults: Admin 8090, BoL 8091, Sales 8092 under `D:\apps\sv-app`. Say yes to the SQL permissions step: each database's own login lets the other apps in, so no SQL admin is needed. It shows every statement and runs nothing until you type YES.
   - **6** Update, for later releases. Keeps settings, data and logs.
   - **7** Roll back. Lists every saved app version and IIS backup by date: put an app back to an earlier version, remove the sv-app sites completely, or (last resort) restore a whole IIS backup. Each Update saves the version it replaces in `D:\apps\sv-app\_releases`, and offers to put it back if the new version doesn't start.
3. If the Hosting Bundle is missing (the check tells you), install the ASP.NET Core 8 Hosting Bundle in a quiet window; it restarts IIS once.

All menu choices are also available as options; see `Get-Help .\deploy\deploy-sv-app.ps1 -Full`.

The same grants, for a DBA to run by hand, are in [`deploy/sql/sv-app-grants.sql`](deploy/sql/sv-app-grants.sql). Run its section 3 after Admin has started once.

## Project structure

```
src/
  Portal.Domain/          Entities and constants
  Portal.Application/     Auth, validation, DTOs
  Portal.Infrastructure/ EF Core, SMS, SMTP, services
  Portal.Infrastructure.Migrations.*/  Provider-specific EF migrations
  Portal.Web.Common/      Shared host setup, sign-in, branding, header menu, shared static files
  Admin.Web/              Admin app: staff pages and APIs, reports and Excel export
  Bol.Web/                BoL app: supervisor sign-in and bill upload
  Sales.Web/              Daily Sales app: supervisor sign-in and the sales form
deploy/
  deploy-sv-app.ps1                Check, deploy and update the three apps on IIS
  sql/sv-app-grants.sql            SQL Server permissions for the three logins
```