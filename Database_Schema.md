# Database Schema

This document describes the three application databases managed by **Entity Framework Core 8**. Each app has its own database:

| Database | Context | Owner app | Own tables | Copy of Admin's directory |
|----------|---------|-----------|------------|---------------------------|
| Admin (`admin_dev.db`) | [`PortalDbContext`](src/Portal.Infrastructure/Data/PortalDbContext.cs) | Admin | the directory: `users`, `user_roles`, `roles`, `role_permissions`, `platforms`, `platform_operators`, `products`, `portal_settings`, `sales_report_settings`, plus Admin's own `operator_otps` and `sms_delivery_logs` | — |
| BoL (`bol_dev.db`) | [`BolDbContext`](src/Portal.Infrastructure/Data/BolDbContext.cs) | BoL | `documents`, `operator_otps`, `sms_delivery_logs` | yes |
| Sales (`sales_dev.db`) | [`SalesDbContext`](src/Portal.Infrastructure/Data/SalesDbContext.cs) | Daily Sales | `sales_entries`, `sales_entry_lines`, `operator_otps`, `sms_delivery_logs` | yes |

All three share the directory table definitions through [`DirectoryDbContext`](src/Portal.Infrastructure/Data/DirectoryDbContext.cs), so the directory tables have the same columns everywhere. In BoL and Sales they hold a **copy**: [`DirectoryCopySync`](src/Portal.Infrastructure/Data/DirectoryCopySync.cs) reads Admin's database at startup and every 60 seconds and, when anything changed, replaces the copy in one transaction. The copy keeps Admin's ids (no identity generation on `users`, `platforms`, `products`, `roles`) and has an empty `users.password_hash`. Nothing in BoL or Sales writes the directory tables.

Each database has its own migration history table: `__EFMigrationsHistory_Portal`, `__EFMigrationsHistory_Bol`, `__EFMigrationsHistory_Sales`. Migrations are in `Migrations/Admin`, `Migrations/Bol` and `Migrations/Sales` of each provider project. A directory column change goes in all three, and is added before it is used and dropped only after no app reads it, because BoL and Sales may run an older version for a while.

The diagrams and table reference below show the tables as one model; the table above says which database holds each.

## Overview

- **14 application tables** across three databases — snake_case names in the database (`users`, `roles`, `role_permissions`, `user_roles`, `documents`, `sales_entries`, etc.)
- **Supported providers** — Sqlite (default), SqlServer, MySql, Postgres (each has its own migration assembly under `src/Portal.Infrastructure.Migrations.*`)
- **Timestamps** — `created_at`, `updated_at`, `submitted_at`, and similar fields are stored as ISO 8601 strings (`varchar(64)`), not native date/time columns. Daily Sales dates (`sales_date`) are `yyyy-MM-dd` strings (`varchar(10)`).
- **Bill of Lading data** — document **metadata** (shipment info, email status, crop JSON, file-path references) is stored in `documents`; PDF and image binaries remain on disk under `data/` and are also delivered by email

The migrations start again with one `InitialCreate` per database. Databases created before the split into three apps are not upgraded: the three databases start empty.

The database covers **authentication and users**, **roles and permissions**, **platform operator assignments**, **product catalog**, **bill document metadata**, **portal configuration** (branding, email, SMS, OTP), and **operator OTP state**, plus **Daily Sales** (each fuel station's litres per product per day, and the reporting settings).

---

## Diagram 1 — Full schema (with `portal_settings`)

```mermaid
erDiagram
    roles ||--o{ role_permissions : "has"
    roles ||--o{ users : "assigned as users.role slug"
    users ||--o{ user_roles : "legacy sync"
    users ||--o{ platform_operators : "assigned to"
    users ||..o{ documents : "submitted_by (logical)"
    users ||..o{ documents : "crop_updated_by (logical)"
    platforms ||--o{ platform_operators : "has operators"
    platforms ||..o{ sales_entries : "no (logical)"
    sales_entries ||--o{ sales_entry_lines : "has"

    roles {
        int id PK
        string slug UK
        string display_name
        bool is_system
        bool is_immutable
        string login_method
        bool can_have_platform
        string created_at
        string updated_at
    }

    role_permissions {
        int role_id PK_FK
        string feature_key PK
        bool can_read
        bool can_write
        bool can_execute
    }

    users {
        int id PK
        string username UK
        string password_hash
        string role
        string display_name
        string phone_number UK
        string created_at
    }

    user_roles {
        int user_id PK_FK
        string role PK
    }

    platforms {
        int id PK
        string name UK
        string no UK
        string created_at
        string updated_at
    }

    platform_operators {
        int user_id PK_FK
        int platform_id PK_FK
    }

    products {
        int id PK
        string name UK
        string created_at
        string updated_at
    }

    portal_settings {
        int id PK
        string company_name
        string company_tagline
        string logo_path
        blob logo_content
        string logo_content_type
        string updated_at
        text document_emails
        string upload_light_gradient_color
        string upload_light_gradient_style
        string header_light_gradient_color
        string header_light_gradient_style
        bool email_enabled
        string smtp_provider
        string smtp_server
        int smtp_port
        string smtp_username
        string smtp_password
        bool smtp_enable_ssl
        string email_from
        string email_subject
        text email_subject_parts
        text pdf_attachment_name_parts
        string pdf_attachment_custom_text
        text email_body
        bool store_pdfs_on_server
        string sms_provider
        string sms_api_url
        string sms_user_id
        string sms_password
        string sms_header
        int sms_lang
        string sms_api_token
        string sms_api_sender
        text sms_alert_emails
        int otp_ttl_seconds
        int otp_cooldown_seconds
        int otp_length
    }

    operator_otps {
        string phone_number PK
        string otp_hash
        string expires_at
        string created_at
        int failed_attempts
        datetime last_failed_at_utc
    }

    documents {
        int id PK
        string shipment_no
        string platform_no
        string platform_name
        int submitted_by_user_id FK
        string submitted_by_display_name
        string submitted_at
        bool email_sent
        string email_error
        text shortages_json
        text crop_corners_json
        text original_crop_corners_json
        string original_image_path
        string pdf_file_name
        string crop_updated_at
        int crop_updated_by_user_id FK
    }

    sales_entries {
        string station_no PK
        string sales_date PK
        string station_name
        string submitted_at
        string submitted_by
        string updated_at
        string updated_by
    }

    sales_entry_lines {
        string station_no PK,FK
        string sales_date PK,FK
        string product PK
        int subsidized
        int non_subsidized
        int fuel_cards
    }

    sales_report_settings {
        int id PK
        int deadline_hour
        int edit_cutoff_days
        string title1
        string title2
        string notes
        string updated_at
        string updated_by
    }
```

### Relationships (Diagram 1)

| From | To | Type | FK | On delete |
|------|-----|------|-----|-----------|
| `roles` | `role_permissions` | One-to-many | `role_permissions.role_id` → `roles.id` | CASCADE |
| `roles` | `users` | Logical (slug) | `users.role` matches `roles.slug` (no FK) | — |
| `users` | `user_roles` | One-to-many | `user_roles.user_id` → `users.id` | CASCADE |
| `users` | `platform_operators` | One-to-many | `platform_operators.user_id` → `users.id` | CASCADE |
| `platforms` | `platform_operators` | One-to-many | `platform_operators.platform_id` → `platforms.id` | CASCADE |
| `users` | `platforms` | Many-to-many | via `platform_operators` (composite PK) | CASCADE both sides |
| `users` | `documents` | Logical only (different databases) | `documents.submitted_by_user_id` holds Admin's `users.id` (no FK) | — |
| `users` | `documents` | Logical only (different databases) | `documents.crop_updated_by_user_id` holds Admin's `users.id` (no FK) | — |
| `users` | `operator_otps` | Logical only | matched by `phone_number` (no FK) | — |
| `products` | — | Standalone | — | — |
| `portal_settings` | — | Standalone singleton | — | — |
| `sales_entries` | `sales_entry_lines` | One-to-many | (`station_no`, `sales_date`) → `sales_entries` | CASCADE |
| `platforms` | `sales_entries` | Logical only | `sales_entries.station_no` matches `platforms.no` (no FK; entries outlive a removed station) | — |
| `sales_report_settings` | — | Standalone singleton | — | — |

---

## Diagram 2 — Core schema (without `portal_settings`)

Auth, roles and permissions, platform assignments, product catalog, bill document metadata, and OTP state — without portal configuration detail.

```mermaid
erDiagram
    roles ||--o{ role_permissions : "has"
    roles ||--o{ users : "assigned as users.role slug"
    users ||--o{ user_roles : "legacy sync"
    users ||--o{ platform_operators : "assigned to"
    users ||..o{ documents : "submitted_by (logical)"
    users ||..o{ documents : "crop_updated_by (logical)"
    platforms ||--o{ platform_operators : "has operators"

    roles {
        int id PK
        string slug UK
        string display_name
        bool is_system
        bool is_immutable
        string login_method
        bool can_have_platform
        string created_at
        string updated_at
    }

    role_permissions {
        int role_id PK_FK
        string feature_key PK
        bool can_read
        bool can_write
        bool can_execute
    }

    users {
        int id PK
        string username UK
        string password_hash
        string role
        string display_name
        string phone_number UK
        string created_at
    }

    user_roles {
        int user_id PK_FK
        string role PK
    }

    platforms {
        int id PK
        string name UK
        string no UK
        string created_at
        string updated_at
    }

    platform_operators {
        int user_id PK_FK
        int platform_id PK_FK
    }

    products {
        int id PK
        string name UK
        string created_at
        string updated_at
    }

    operator_otps {
        string phone_number PK
        string otp_hash
        string expires_at
        string created_at
        int failed_attempts
        datetime last_failed_at_utc
    }

    documents {
        int id PK
        string shipment_no
        string platform_no
        string platform_name
        int submitted_by_user_id FK
        string submitted_by_display_name
        string submitted_at
        bool email_sent
        string email_error
        text shortages_json
        text crop_corners_json
        text original_crop_corners_json
        string original_image_path
        string pdf_file_name
        string crop_updated_at
        int crop_updated_by_user_id FK
    }
```

---

## Table reference

### `users`

Application accounts. The assignment column `users.role` is a stable slug (`superadmin`, `admin`, `operator`, or a custom slug). The UI labels `operator` as Supervisor by default; display names live on `roles`.

- **Unique:** `username`; `phone_number` (filtered — non-null and non-empty only)
- **Roles:** `users.role` is the assignment used for authorization; it matches `roles.slug` logically (no FK). `user_roles` is still synced to the same slug but is unused for auth
- **Seed:** first superadmin created on startup when the table is empty and credentials are configured (`SeedSuperadminAsync` in [`PortalService`](src/Portal.Infrastructure/Services/PortalService.cs))

### `roles`

Catalog of built-in and custom roles. Superadmin manages rows from App Configuration (Roles tab) except the immutable `superadmin` row.

- **Unique:** `slug`
- **`is_system`:** built-in slugs `superadmin`, `admin`, `operator` (cannot be deleted)
- **`is_immutable`:** Super Admin only — cannot rename, edit permissions, or delete
- **`login_method`:** `password` or `otp`
- **`can_have_platform`:** users of this role may be assigned to fuel stations (upload scoping)
- **Seed:** insert missing built-ins only; never overwrite existing permission rows (`RoleCatalogService.SeedMissingAsync`)

### `role_permissions`

Per-role Read/Write/Execute flags for code-defined feature keys (`users`, `products`, `platforms`, `documents`, `document_statistics`, `portal_settings`).

- **Composite PK:** `(role_id, feature_key)`
- **FK:** `role_id` → `roles.id` (CASCADE)
- Superadmin has no required rows; runtime always grants full access when `users.role == "superadmin"`

### `user_roles`

Junction table synced to the user’s primary role slug.

- **Composite PK:** `(user_id, role)`
- **FK:** `user_id` → `users.id` (CASCADE)
- **Auth:** unused — runtime uses `users.role` plus `roles` / `role_permissions` (see [`Roles_And_Permissions.md`](Roles_And_Permissions.md))

### `platforms`

Platform master data.

- **Unique:** `name`, `no` (platform number)
- **FK target:** `platform_operators.platform_id`

### `platform_operators`

Many-to-many assignment of operators to platforms.

- **Composite PK:** `(user_id, platform_id)`
- **Index:** `platform_id`
- **FKs:** `user_id` → `users.id`, `platform_id` → `platforms.id` (both CASCADE)

### `products`

Fuel product catalog (e.g. 91, 95, Diesel).

- **Unique:** `name`
- **Seed:** default products (`91`, `95`, `98`, `Vita`, `Diesel`) on first startup when empty and seeding is enabled

### `documents`

Bill of Lading document metadata. Binary PDF and original-image files stay on disk; this table stores paths and JSON payloads.

- **PK:** `id` (identity)
- **No FKs:** `documents` is in the BoL database and `users` in Admin's. `submitted_by_user_id` and `crop_updated_by_user_id` (optional) hold Admin's user ids; the submitter's name is also stored in `submitted_by_display_name`, so a removed user's bills still show who sent them
- **Index:** `submitted_at`
- **JSON columns:** `shortages_json` (default `"[]"`), `crop_corners_json` (default `"{}"`), `original_crop_corners_json` (default `"{}"`) stored as text
- **File refs:** `original_image_path` (required); `pdf_file_name` (optional)

### `portal_settings`

Singleton configuration row for portal branding, email (SMTP), SMS, and OTP settings.

- **Fixed PK:** `id = 1` (not auto-generated)
- **JSON columns:** `document_emails`, `email_subject_parts`, `pdf_attachment_name_parts` stored as text
- **Seed:** row created on startup via `EnsurePortalSettingsAsync` when the table is empty; defaults from entity and app configuration
- **Gradient columns:** `upload_light_gradient_color` / `upload_light_gradient_style` (background of every page: dashboard, BoL and Daily Sales, labelled Supervisor Body Gradient; style default `soft`) and `header_light_gradient_color` / `header_light_gradient_style` (header of every page, labelled Supervisor Header Gradient; style default `flat`). The old `admin_light_gradient_color` / `admin_light_gradient_style` columns were dropped by the `RemoveAdminPagesGradient` migration. Allowed style values: `soft`, `vivid`, `intense`, `flat`
- **Logo:** `logo_path` is `/AlMaha-logo.png` (built-in) or `/data/uploads/portal-logo.{ext}` for an uploaded logo. `logo_content` (bytes, nullable) and `logo_content_type` (`varchar(64)`, nullable) hold the uploaded file itself, so BoL and Daily Sales can serve it from their copy without Admin's uploads folder. Pages always receive `/branding/logo?v=…` for an uploaded logo, which every app serves
- **Defaults:** company name `al Maha Petroleum Products Marketing Company`, tagline `With you everywhere`, `otp_length` 6. Migration `SupervisorSitesBranding` replaces the old placeholder name and tagline, raises `otp_length` below 6 to 6, and copies the upload colour into the new header colour
- **Legacy upgrade:** databases created before the upload/admin split may still have `light_gradient_color` / `light_gradient_style`. [`PortalSettingsGradientSchemaUpgrader`](src/Portal.Infrastructure/Data/PortalSettingsGradientSchemaUpgrader.cs) copies those into the new columns on startup. Current EF migrations do not include the old columns.
- **Secrets at rest:** `smtp_password`, `sms_password`, and `sms_api_token` are unbounded text. Values are ASP.NET Core Data Protection ciphertext prefixed with `dp:v1:` (empty stays empty). The key ring lives under `{Database:DataDirectory}/keys` (typically `data/keys`) and must be backed up with the database — a restore without those keys cannot decrypt credentials. [`PortalSettingsSecretsUpgrader`](src/Portal.Infrastructure/Data/PortalSettingsSecretsUpgrader.cs) encrypts leftover plaintext on startup.

### `operator_otps`

Transient OTP state for operator phone login.

- **PK:** `phone_number` (no FK to `users`). Each supervisor app keeps its own codes, so a code asked for on BoL works only on BoL
- **Logical link:** phone number may match `users.phone_number` for operators, but the relationship is not enforced in the database
- **`otp_hash`:** one-way PBKDF2 hash of the short-lived login code (same hasher as user passwords). Not reversible and not Data Protection ciphertext.
- **Lockout:** `failed_attempts` counts wrong codes and `last_failed_at_utc` dates the latest. Five wrong codes lock the number for 15 minutes; the count survives a new code request and resets once 15 minutes have passed. A used code deletes the row.

### `sms_delivery_logs`

One row per SMS the app tried to send (sign-in codes and alerts), used for the SMS failure counter in `/health` and the failure alert emails. Each app writes its own, since each sends its own SMS.

- **PK:** `id` (identity)
- **Columns:** `phone_number` (`varchar(32)`), `purpose` (`varchar(32)`), `status` (`varchar(32)`), `provider_error` (`varchar(500)`, optional), `created_at` (indexed)

### `sales_entries`

One fuel station's Daily Sales report for one day.

- **PK:** (`station_no`, `sales_date`)
- **`station_no`:** the station's `platforms.no` (`varchar(50)`). No FK: entries are kept when a station is removed or renumbered.
- **`sales_date`:** `yyyy-MM-dd` (`varchar(10)`), indexed (`IX_sales_entries_sales_date`)
- **`station_name`:** copy of the station's name when the entry was last saved
- **`submitted_at` / `updated_at`:** UTC ISO 8601 (`yyyy-MM-ddTHH:mm:ssZ`). `submitted_at` is the first save and decides On time or Late; `updated_at` changes on every save.
- **`submitted_by` / `updated_by`:** the supervisor's phone number, a staff username, or `demo` for development demo data

### `sales_entry_lines`

Litres for one product within an entry.

- **PK:** (`station_no`, `sales_date`, `product`); FK (`station_no`, `sales_date`) → `sales_entries`, **CASCADE**
- **`product`:** fixed key from code (`m91`, `m95`, `m98`, `vita`, `dsl` = MOGAS 91, MOGAS 95, MOGAS 98, VITA PLUS, DIESEL). There is no products table for Daily Sales.
- **`subsidized`, `non_subsidized`, `fuel_cards`:** whole litres (int)

### `sales_report_settings`

Singleton (`id` = 1) for Daily Sales. The app uses built-in defaults until a row is saved.

| Column | Default | Meaning |
|--------|---------|---------|
| `deadline_hour` | 12 | A day is due by this hour (station time, `Sales:TimeZone`) on the next day |
| `edit_cutoff_days` | 2 | Supervisors may enter or edit today and this many past days |
| `title1`, `title2` | "Al Maha Petroleum Products Marketing Co. SAOG", "Sales data - Filling Stations - All Values in Liters" | Excel report title lines (`varchar(300)`) |
| `notes` | the six standard notes (litres, Subsidized, Non-Subsidized, Fuel cards, Total Sales, editing window) | Excel notes, one per line (`varchar(4000)`); the export writes the first six |
| `updated_at`, `updated_by` | — | Last save |

---

## Source of truth

| Layer | Location |
|-------|----------|
| Entity classes | [`src/Portal.Domain/Entities/`](src/Portal.Domain/Entities/) |
| Fluent configuration | [`DirectoryDbContext.cs`](src/Portal.Infrastructure/Data/DirectoryDbContext.cs), [`PortalDbContext.cs`](src/Portal.Infrastructure/Data/PortalDbContext.cs), [`BolDbContext.cs`](src/Portal.Infrastructure/Data/BolDbContext.cs), [`SalesDbContext.cs`](src/Portal.Infrastructure/Data/SalesDbContext.cs) |
| Directory copy | [`DirectoryCopySync.cs`](src/Portal.Infrastructure/Data/DirectoryCopySync.cs) |
| Migrations (Sqlite) | [`src/Portal.Infrastructure.Migrations.Sqlite/Migrations/`](src/Portal.Infrastructure.Migrations.Sqlite/Migrations/) (`Admin/`, `Bol/`, `Sales/`) |
| Migration workflow | [`README.md`](README.md), [`scripts/regenerate-migrations.sh`](scripts/regenerate-migrations.sh) |
| Runtime legacy DDL | [`PortalSettingsGradientSchemaUpgrader.cs`](src/Portal.Infrastructure/Data/PortalSettingsGradientSchemaUpgrader.cs) |
| Runtime secret encryption | [`PortalSettingsSecretsUpgrader.cs`](src/Portal.Infrastructure/Data/PortalSettingsSecretsUpgrader.cs) |
| Container DB setup | [`containerized_db_setup.md`](containerized_db_setup.md) |
