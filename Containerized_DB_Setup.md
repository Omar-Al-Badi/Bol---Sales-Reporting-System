# Containerized Database Setup

Run Microsoft SQL Server, MySQL, or PostgreSQL in Docker instead of installing them on your machine. Containers bind to `localhost` on standard ports and use named volumes so data survives restarts.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS/Windows) or Docker Engine (Linux)
- Verify Docker is running:

```bash
docker --version
docker ps
```

**Conventions in this guide**

- Example passwords are for **local development only** — do not reuse them in production.
- Container names in examples use the `portal-` prefix so they are easy to identify.
- Named volumes (`portal-*-data`) persist database files across container restarts.

## How to use this guide

Each database section below has two paths. Pick the one that matches your situation:

| Path | When to use |
|------|-------------|
| **Path A — Container already exists** | You (or a teammate) already pulled and ran the database in Docker |
| **Path B — Container not set up yet** | No matching container exists — you need to pull the image and create one |

```mermaid
flowchart TD
  start[Choose your database]
  check[docker ps -a]
  exists{Container running or stopped?}
  pathA[Path A: Start existing container and configure app]
  pathB[Path B: Pull image, docker run, then configure app]
  start --> check --> exists
  exists -->|Yes| pathA
  exists -->|No| pathB
```

Both paths end with **app configuration** — set `Database:Provider` in `appsettings.Development.json`, use a launch profile (`http (SqlServer)`, `http (MySql)`, `http (Postgres)`), or set `DATABASE_PROVIDER` (in the environment or in a local `.env`, see [README](README.md#local-env-file)). Connection details for each provider are preconfigured under `Database:SqlServer`, `Database:MySql`, and `Database:Postgres` in dev config. See the [README](README.md#configuration) for other app settings.

**Deployment mode and database names:** `App:DeploymentMode` is `dev` or `prod`. Config stores **base** catalog names (`Portal`, `portal`). When mode is `dev`, the app connects to `Portal_dev` / `portal_dev` / `portal_dev.db` automatically. Docker init env vars (`MYSQL_DATABASE`, `POSTGRES_DB`) must create the `_dev` catalog when running with `DeploymentMode: dev` (examples below use `portal_dev`). SQL Server creates the database on first app run if missing unless `Database:CreateOnStartup` is `false`.

**Reset database (Development only):** setting `"RecreateOnStartup": true` in `appsettings.Development.json` (or `DATABASE_RECREATE_ON_STARTUP=true`) drops the entire connected database and reapplies migrations on next startup. After a successful recreate, the JSON flag is set back to `false` automatically. This wipes all data — use with container databases only when you intend to start fresh.

**Common Docker commands**

| Action | Command |
|--------|---------|
| List all containers (running and stopped) | `docker ps -a` |
| List running containers | `docker ps` |
| View logs | `docker logs <name>` |
| Start a stopped container | `docker start <name>` |
| Stop a container | `docker stop <name>` |
| Remove a container | `docker rm <name>` |
| Remove a volume (deletes data) | `docker volume rm <volume>` |

---

## Microsoft SQL Server (MSSQL)

Set `Database:Provider` to `SqlServer` (or run with launch profile `http (SqlServer)`). Connection defaults in `appsettings.Development.json` match the Path B example below.

On first `dotnet run`, the app creates the database if missing, applies EF migrations, and seeds data. Switching from SQLite does **not** migrate existing file data — you start with a fresh database unless you export/import manually.

### Path A — Container already exists

**1. Find the container**

```bash
docker ps -a --filter "ancestor=mcr.microsoft.com/mssql/server"
```

If you use Azure SQL Edge, also check:

```bash
docker ps -a --filter "ancestor=mcr.microsoft.com/azure-sql-edge"
```

Or scan all containers for port `1433`:

```bash
docker ps -a
```

**2. Start it if stopped**

```bash
docker start <container-name>
```

**3. Confirm the host port**

```bash
docker port <container-name> 1433
```

Default output is `0.0.0.0:1433`. If a different host port is shown (e.g. `0.0.0.0:1434`), use that port in your connection string.

**4. Gather credentials**

- **User:** `sa` (default for SQL Server containers)
- **Password:** the value you set in `MSSQL_SA_PASSWORD` when the container was created — Docker does not store this in a recoverable way; use the password from your original setup notes

**5. Configure the app**

In `appsettings.Development.json`, set the provider (or use launch profile `http (SqlServer)`). Update `Database:SqlServer` host/port/password if your container differs from defaults. Keep `"Database": "Portal"` as the base name — with `DeploymentMode: dev`, the app connects to `Portal_dev`:

```json
"Database": {
  "Provider": "SqlServer",
  "SqlServer": {
    "Host": "localhost",
    "Port": 1433,
    "Database": "Portal",
    "User": "sa",
    "Password": "YOUR_SA_PASSWORD",
    "TrustServerCertificate": true
  }
}
```

**6. Verify connectivity**

```bash
docker logs <container-name>
```

If `sqlcmd` is available inside the container (path varies by image version):

```bash
docker exec -it <container-name> /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P 'YOUR_SA_PASSWORD' -C -Q "SELECT 1"
```

### Path B — Container not set up yet

**1. Pull the image**

```bash
docker pull mcr.microsoft.com/mssql/server:2019-latest
```

**Apple Silicon (M1/M2/M3 Macs):** The main SQL Server image is `linux/amd64`. On ARM Macs, choose one of:

1. **Emulation** — add `--platform linux/amd64` to `docker run` (works, but slower).
2. **Azure SQL Edge** — native ARM image, SQL Server–compatible for local dev:

```bash
docker pull mcr.microsoft.com/azure-sql-edge
```

When using Azure SQL Edge, replace the image name in the Apple Silicon run command below.

**2. Run the container**

**Intel / AMD64 (default):**

```bash
docker run -d \
  --name portal-mssql \
  -e "ACCEPT_EULA=Y" \
  -e 'MSSQL_SA_PASSWORD=YourStrong!Passw0rd' \
  -p 1433:1433 \
  -v portal-mssql-data:/var/opt/mssql \
  mcr.microsoft.com/mssql/server:2019-latest
```

**Apple Silicon:** add `--platform linux/amd64` before the image name (slower), or swap the image to `mcr.microsoft.com/azure-sql-edge` for native ARM:

```bash
docker run -d \
  --name portal-mssql \
  --platform linux/amd64 \
  -e "ACCEPT_EULA=Y" \
  -e 'MSSQL_SA_PASSWORD=YourStrong!Passw0rd' \
  -p 1433:1433 \
  -v portal-mssql-data:/var/opt/mssql \
  mcr.microsoft.com/mssql/server:2019-latest
```

Requirements:

- `ACCEPT_EULA=Y` is mandatory.
- `MSSQL_SA_PASSWORD` must be at least 8 characters and include uppercase, lowercase, digits, and symbols.
- Use **single quotes** for passwords containing `!` when running commands in bash — double quotes trigger history expansion (`bash: !...: event not found`).

**3. Configure the app**

Set `"Provider": "SqlServer"` in `appsettings.Development.json` (defaults under `Database:SqlServer` match the run command above), or use launch profile `http (SqlServer)`.

**4. Verify connectivity**

```bash
docker logs portal-mssql
```

```bash
docker exec -it portal-mssql /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P 'YourStrong!Passw0rd' -C -Q "SELECT 1"
```

---

## MySQL

Set `Database:Provider` to `MySql` (or launch profile `http (MySql)`). Defaults under `Database:MySql` in `appsettings.Development.json` match the Path B example.

### Path A — Container already exists

**1. Find the container**

```bash
docker ps -a --filter "ancestor=mysql"
```

Or scan for port `3306`:

```bash
docker ps -a
```

**2. Start it if stopped**

```bash
docker start <container-name>
```

**3. Confirm the host port**

```bash
docker port <container-name> 3306
```

**4. Gather credentials**

Use the values from when the container was created:

- `MYSQL_USER` / `MYSQL_PASSWORD` (or `root` / `MYSQL_ROOT_PASSWORD`)
- `MYSQL_DATABASE` (database name)

**5. Configure the app**

Set `"Provider": "MySql"` and update `Database:MySql` credentials if needed, or use launch profile `http (MySql)`:

```json
"Database": {
  "Provider": "MySql",
  "MySql": {
    "Host": "localhost",
    "Port": 3306,
    "Database": "YOUR_DATABASE",
    "User": "YOUR_USER",
    "Password": "YOUR_PASSWORD"
  }
}
```

**6. Verify connectivity**

```bash
docker exec -it <container-name> mysql -uYOUR_USER -pYOUR_PASSWORD YOUR_DATABASE -e "SELECT 1"
```

### Path B — Container not set up yet

**1. Pull the image**

```bash
docker pull mysql:8.4
```

**2. Run the container**

```bash
docker run -d \
  --name portal-mysql \
  -e MYSQL_ROOT_PASSWORD=devpassword \
  -e MYSQL_DATABASE=portal_dev \
  -e MYSQL_USER=portal \
  -e MYSQL_PASSWORD=devpassword \
  -p 3306:3306 \
  -v portal-mysql-data:/var/lib/mysql \
  mysql:8.4
```

**3. Configure the app**

Set `"Provider": "MySql"` (defaults under `Database:MySql` match the run command), or use launch profile `http (MySql)`.

**4. Verify connectivity**

```bash
docker exec -it portal-mysql mysql -uportal -pdevpassword portal_dev -e "SELECT 1"
```

---

## PostgreSQL

Set `Database:Provider` to `Postgres` (or launch profile `http (Postgres)`). Defaults under `Database:Postgres` in `appsettings.Development.json` match the Path B example.

### Path A — Container already exists

**1. Find the container**

```bash
docker ps -a --filter "ancestor=postgres"
```

Or scan for port `5432`:

```bash
docker ps -a
```

**2. Start it if stopped**

```bash
docker start <container-name>
```

**3. Confirm the host port**

```bash
docker port <container-name> 5432
```

**4. Gather credentials**

Use the values from when the container was created:

- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_DB` (database name)

**5. Configure the app**

Set `"Provider": "Postgres"` and update `Database:Postgres` credentials if needed, or use launch profile `http (Postgres)`:

```json
"Database": {
  "Provider": "Postgres",
  "Postgres": {
    "Host": "localhost",
    "Port": 5432,
    "Database": "YOUR_DATABASE",
    "User": "YOUR_USER",
    "Password": "YOUR_PASSWORD"
  }
}
```

**6. Verify connectivity**

```bash
docker exec -it <container-name> psql -U YOUR_USER -d YOUR_DATABASE -c "SELECT 1"
```

### Path B — Container not set up yet

**1. Pull the image**

```bash
docker pull postgres:17
```

**2. Run the container**

```bash
docker run -d \
  --name portal-postgres \
  -e POSTGRES_USER=portal \
  -e POSTGRES_PASSWORD=devpassword \
  -e POSTGRES_DB=portal_dev \
  -p 5432:5432 \
  -v portal-postgres-data:/var/lib/postgresql/data \
  postgres:17
```

**3. Configure the app**

Set `"Provider": "Postgres"` (defaults under `Database:Postgres` match the run command), or use launch profile `http (Postgres)`.

**4. Verify connectivity**

```bash
docker exec -it portal-postgres psql -U portal -d portal_dev -c "SELECT 1"
```

---

## Troubleshooting

| Issue | Likely cause / fix |
|-------|-------------------|
| `bash: !...: event not found` when running `docker run` | Password contains `!` inside double quotes — use single quotes: `-e 'MSSQL_SA_PASSWORD=...'` or run `set +H` to disable history expansion |
| Port already in use | Change the host port (e.g. `-p 1434:1433`) or stop the conflicting service |
| MSSQL exits immediately | Weak `MSSQL_SA_PASSWORD`, missing `ACCEPT_EULA=Y`, or ARM image mismatch — try `--platform linux/amd64` or Azure SQL Edge |
| Container exists but app cannot connect | Run `docker start <name>`; confirm mapped port with `docker port`; match password from original setup |
| Forgot SA / DB password | Cannot read from container — recreate the container or reset per the image documentation |
| Multiple DB containers on same port | Use `docker port <name>` to find the actual host port; update the connection string |
| App cannot connect | Container not running (`docker ps`), wrong password, or firewall blocking the port |
| Empty database after switching provider | Expected when changing `Database:Provider`; migrations recreate the schema on first run |
| Database wiped on every restart | Confirm `RecreateOnStartup` is `false` in `appsettings.Development.json`. A successful recreate resets it automatically; if recreate failed, the flag stays `true` so the next start can retry |
| Postgres `role "portal" does not exist` but Docker container is running | A local PostgreSQL service may be bound to port 5432 — stop it, map the container to another host port (e.g. `-p 5433:5432`), and set `Database:Postgres:Port` accordingly |
| MySQL migration fails with row size too large | Large portal settings fields are stored as `longtext`; regenerate migrations with [`scripts/regenerate-migrations.sh`](scripts/regenerate-migrations.sh) after model changes |

## See also

- [README — Configuration](README.md#configuration) — `Database:Provider`, `ConnectionString`, and other app settings
- [`DependencyInjection.cs`](../Portal.Infrastructure/DependencyInjection.cs) — where EF Core providers and migration assemblies are registered
- [`scripts/regenerate-migrations.sh`](scripts/regenerate-migrations.sh) — add a migration to all four provider projects
