# Roles and Permissions

This document describes application-level user roles and how access is enforced.

There are **no per-document roles**. Bills of lading are not shared with owner/editor/viewer/signer ACLs, invite links, or collaborators. `documents.submitted_by_user_id` and `crop_updated_by_user_id` are audit fields, not permission grants. Anyone with `documents.read` / `documents.write` can list, view, download, and re-crop **all** bills.

## Overview

- **Assignment** uses `users.role` (stable slug) plus the app's session cookie (`portal_session_admin`, `_bol` or `_sales`)
- **Catalog** lives in `roles` + `role_permissions`. Superadmin manages display names, login method, fuel-station assignment, and the Read/Write/Execute matrix from App Configuration (Roles tab) — including Bill Statistics for Super Admin and every other role
- **`user_roles`** is still written on create/update to match the primary role, but authorization does **not** read it
- **Platform assignments** (`platform_operators`) scope **upload only** for roles with `can_have_platform` — they do not limit who can see existing bills
- **Feature catalog** is code-defined ([`PortalFeatures`](src/Portal.Domain/Constants/PortalFeatures.cs)). The database stores flags only

Session tokens still store one role slug. [`PortalSessionMiddleware`](src/Portal.Web.Common/Auth/PortalAuth.cs) loads the user (including role metadata and permissions) into `UserDto`.

## Built-in roles

Seeded on startup when missing ([`RoleCatalogService.SeedMissingAsync`](src/Portal.Infrastructure/Services/RoleCatalogService.cs)). Existing permission rows are **never overwritten**.

| Slug | Default display name | Login | Platforms | Mutable |
|------|----------------------|--------|-----------|---------|
| `superadmin` | Super Admin | Password | no | **Immutable** except `document_statistics` — cannot rename, change login/platforms, edit other matrix cells, or delete |
| `admin` | Admin | Password | no | Display name and permissions editable; cannot delete |
| `operator` | Supervisor | Phone + OTP | yes | Display name and permissions editable; cannot delete |

Custom roles get generated slugs (slugified name, numeric suffix on collision). Slug `superadmin` is never issued.

### Superadmin hard locks

- Code grants every capability when `users.role == "superadmin"` (`UserDto.IsSuperadmin`), **except** catalog features marked `SuperadminConfigurable` (`document_statistics`). Those follow the stored Super Admin matrix row (missing row = granted)
- Role-catalog CRUD (create / rename / clone / save matrix / delete) is **superadmin-only**, even if a custom role has `portal_settings` access. Super Admin save may change only configurable permission cells
- Super Admin users can't be created from the UI or the API (`CreateUserAsync` returns 403 for role `superadmin`, for every actor). The first superadmin comes from setup (`SUPERADMIN_*` config or the bootstrap API). Edit and delete of existing superadmin users, and last-superadmin protection, stay superadmin-only
- Cloning Super Admin copies the advertised matrix (including the current Bill Statistics value); the clone is a normal role, not a second superadmin

## Feature catalog and seed matrix

Unused R/W/X cells are not applicable (hidden in the UI).

| Feature key | UI label | Read | Write | Execute |
|-------------|----------|------|-------|---------|
| `users` | Users | list | create/edit/delete (non-superadmin) | — |
| `products` | Products | list | CRUD | — |
| `platforms` | Fuel Stations | list | CRUD | assign/unassign supervisors, Excel import |
| `documents` | Bills Of Lading | list/view/download | recrop | upload (`POST /api/documents`) |
| `document_statistics` | Bill Statistics | view tab + API | — | — |
| `portal_settings` | App Configuration | GET admin settings | PUT + logo | test SMS / test email |
| `daily_sales` | Daily Sales Entry | — | — | sign in to the Daily Sales supervisor app |
| `daily_sales_reports` | Daily Sales Reports | Reporting Status, Monthly Report, Excel export | correct a station's entry | — |
| `daily_sales_settings` | Daily Sales Settings | view settings | change deadline, edit cutoff, Excel template | — |

**Seed defaults:**

- `superadmin`: implicit all except `document_statistics`, which is seeded **off** as a `role_permissions` row (plus restricted role-catalog + superadmin-user management). Startup adds that row when missing and preserves any saved setting
- `admin`: users/products R+W; platforms R+W+X; documents R+W+X; Daily Sales reports R+W; no statistics; no portal settings; no Daily Sales settings; password; no platforms
- `operator`: documents **execute**; daily_sales **execute**; OTP login; `can_have_platform = true`
- Roles that existed before a feature was added get its row on startup ([`EnsureNewFeaturePermissionsAsync`](src/Portal.Infrastructure/Services/RoleCatalogService.cs)): built-in roles get the seed value above, custom roles get it off. Saved rows are never changed

## Permission matrix (seed)

| Action | superadmin | admin | operator | anonymous |
|--------|:----------:|:-----:|:----------:|:---------:|
| Password login (`POST /api/login`) | yes | yes | no (use OTP) | no |
| OTP login | no | no | yes | no |
| Upload bill (`POST /api/documents`) | yes | yes | yes† | no |
| List / view / download / crop bills | yes | yes | no | no |
| Bill statistics | no‡ | no | no | no |
| Manage users, products, platforms | yes | yes | no | no |
| Create superadmin users | no | no | no | no |
| Edit / delete superadmin users | yes§ | no | no | no |
| Role catalog CRUD | yes | no | no | no |
| Assign users to platforms | yes | yes | no | no |
| Portal settings (read/write, logo, test SMS/email) | yes | no | no | no |
| Public portal settings, platforms, products | yes | yes | yes | yes |

† User’s role must have `documents.execute`. If the role `can_have_platform`, they must have at least one assigned platform; a posted platform number must be in that list ([`UploadDocumentAsync`](src/Portal.Infrastructure/Services/PortalService.cs)).
‡ Seeded off for Super Admin; Super Admin can enable it for themselves or grant it to other roles in the RBAC matrix. Existing saved settings are preserved. The API returns 403 without `document_statistics.read`.
§ Cannot demote or delete the last remaining superadmin.

Custom roles follow the stored matrix and `login_method` / `can_have_platform` instead of this table.

## How checks run

Access is enforced in three layers. UI checks are convenience only; APIs and page middleware are authoritative.

```mermaid
flowchart TD
    request[Request]
    session[PortalSessionMiddleware]
    loadUser[Load user plus role flags]
    dto["UserDto with capabilities"]
    api{API path?}
    filters[Per-route feature filters]
    pages[PageAuthMiddleware]
    ui["/api/me for JS"]
    request --> session
    session --> loadUser --> dto
    dto --> api
    api -->|yes| filters
    api -->|no| pages
    pages --> ui
```

`/api/me` (and login responses) expose `role_display_name`, `login_method`, `can_have_platform`, `is_superadmin`, and `permissions: { feature: { read, write, execute } }`. Superadmin responses advertise full grantable perms plus `is_superadmin`, with `document_statistics` overlaid from the stored Super Admin row.

### 1. API feature filters — [`PortalAuth.cs`](src/Portal.Web.Common/Auth/PortalAuth.cs)

`/api/admin/*` requires an authenticated session, then per-route `RequireFeature` (read vs write vs execute) matching the catalog. Role catalog endpoints use `RequireSuperadmin`.

Upload uses `RoleHelpers.CanAccessUpload` (`documents.execute`) on `POST /api/documents`. Statistics uses `document_statistics.read` only.

Unauthenticated or public routes: login, logout, OTP (`/api/login/operator/*`), `/api/me` (any session), bootstrap, public portal settings, public platforms and products.

### 2. Service helpers — [`RoleHelpers`](src/Portal.Application/Services/AuthServices.cs) and [`PortalService`](src/Portal.Infrastructure/Services/PortalService.cs)

| Helper | Meaning |
|--------|---------|
| `HasAccess` / `CanRead` / `CanWrite` / `CanExecute` | Superadmin (except `SuperadminConfigurable` features, which use `UserDto.Permissions`), or the stored flag on `UserDto.Permissions` |
| `HasAdminStaffAccess` | Superadmin, or **read** on any admin-area feature |
| `CanManageSuperadmin` | actor is superadmin (`users.role == "superadmin"`) |
| `CanAccessUpload` | `documents.execute` |
| `CanHavePlatform` | role metadata `can_have_platform` (never superadmin) |
| `UsesOtpLogin` / `UsesPasswordLogin` | role metadata `login_method` |

Login: password auth requires `login_method == password`. OTP lookup is **by phone** where the user’s role has `login_method == otp`. User create/update uses the same metadata: OTP roles get phone + `operator_{phone}`-style username; password roles get username/password; platform IDs only if `can_have_platform`.

Excel import still creates users with slug `operator`.

### 3. Pages and UI

[`PageAuthMiddleware`](src/Admin.Web/Auth/AdminApi.cs) redirects before static pages are served:

On Admin:

- `/` → first admin page the user can **read**, else `/admin/login/` (Admin has no supervisor pages)
- `/admin/...` → `/admin/login/` if anonymous; home if the matching feature is not readable; `/admin/app-configuration` if superadmin **or** `portal_settings.read`

A failed endpoint policy (the admin group's `RequireAuthorization`) answers 401 when signed out and 403 when signed in, as JSON, through [`PortalAuthorizationResultHandler`](src/Portal.Web.Common/Auth/PortalAuth.cs). The app has no authentication scheme, so the default handler used to throw (500).

Client JS uses [`portal-authz.js`](src/Portal.Web.Common/wwwroot/portal-authz.js) against `/api/me`: [`nav-auth.js`](src/Admin.Web/wwwroot/nav-auth.js), [`login.js`](src/Portal.Web.Common/wwwroot/login/login.js), [`admin-app.js`](src/Admin.Web/wwwroot/admin/admin-app.js), [`admin.js`](src/Admin.Web/wwwroot/admin/admin.js), [`upload-document.js`](src/Bol.Web/wwwroot/upload-document/upload-document.js), [`documents.js`](src/Admin.Web/wwwroot/admin/documents/documents.js), [`app-configuration.js`](src/Admin.Web/wwwroot/admin/app-configuration/app-configuration.js), [`sales.js`](src/Admin.Web/wwwroot/admin/sales/sales.js). Write/execute still hide buttons even when the page is readable.

The Users form: OTP vs password fields come from the selected role’s `login_method`; the station picker from `can_have_platform`. The role dropdown on Add User lists all non-superadmin roles and defaults to Supervisor (`operator`). Super Admin is never offered there.

## Apps

There are three apps, each its own process and address (dev: `localhost:5280`, `5281`, `5282`). Each has its own session cookie, `portal_session_admin`, `portal_session_bol` or `portal_session_sales`, because browsers share cookies between ports of one host; so a sign-in on one app never signs in on, or signs out of, another:

| App | Project | Who signs in | What it serves |
|-----|---------|--------------|----------------|
| Admin | [`Admin.Web`](src/Admin.Web/) | password roles only, at `/admin/login/` | admin pages, password login, `/api/setup/bootstrap`, all `/api/admin/*` APIs, the shared APIs (`/api/me`, `/api/logout`, `/api/portal-settings`), `/branding/logo` and `/health*`. It has no phone-code login: `/login/` redirects to `/admin/login/`, and `/upload-document/` is 404 |
| BoL | [`Bol.Web`](src/Bol.Web/) | phone-code roles, at `/login/` | [`BolPagesMiddleware`](src/Bol.Web/BolPages.cs): `/` (to `/upload-document/` when signed in, else `/login/`), `/login/`, `/upload-document/`, root-level css/js/images, `/branding/logo`, `/health*`, and only the OTP, logout, `/api/me`, public settings/platforms/products and `POST /api/documents` APIs ([`BolApi`](src/Bol.Web/BolApi.cs)). Everything else, including password login and `/admin`, is 404 |
| Daily Sales | [`Sales.Web`](src/Sales.Web/) | phone-code roles with Daily Sales access, at `/login/` | see Daily Sales below. Everything else, including `/admin` and other APIs, is 404 |

BoL and Daily Sales check sign-ins and permissions against their own copy of Admin's directory (users, roles, permissions, fuel stations and assignments), refreshed every 60 seconds. A change in Admin (a removed supervisor, a removed permission or station) therefore applies on those apps within about a minute, and keeps applying while Admin is down. Staff password hashes are not copied, so a password sign-in is impossible on BoL and Daily Sales.

### Daily Sales site

[`SalesSite`](src/Sales.Web/Sales/SalesSite.cs) answers on the Daily Sales app:

- `/login/` is the supervisor login page with the subtitle "Daily Sales Reporting". `POST /api/login/operator/request-otp` and `verify-otp` are handled by the site itself, not the shared endpoints: before a code is sent and again after it is checked, [`SupervisorAccess`](src/Portal.Web.Common/Sales/SupervisorAccess.cs) requires a phone-code (OTP) role user with **`daily_sales.execute`** and at least one assigned fuel station. Refusals are 403 with "not registered as a supervisor", "cannot use Daily Sales" or "no fuel station assigned". A successful code sets this app's session cookie.
- `/api/me` is 401 unless the session user passes the same check; `/api/logout` and `/api/portal-settings` are the shared endpoints.
- `/` sends a signed-in supervisor to `/Station` (their only station, or a station picker when they have several); `/Station` shows and saves the entry form for **assigned stations only** (another station's No goes back to the picker); `POST /SignOut` clears the session (anti-forgery checked). Each page re-reads the user, so removing `daily_sales.execute` or a station applies on the next request.
- Supervisors may enter or edit today and the past `edit_cutoff_days` days (Daily Sales settings); staff corrections are not limited.

### Switching between the supervisor sites

Both supervisor sites have a header menu ([`supervisor-menu.js`](src/Portal.Web.Common/wwwroot/supervisor-menu.js)) with a Switch App list and the account row with sign out. [`SiteSwitch`](src/Portal.Web.Common/Sites/SiteSwitch.cs) answers on both supervisor apps, before their path filters:

- `GET /api/supervisor/apps` (signed in, else 401): the signed-in user and the apps they can use. Bill of Lading needs `documents.execute`; Daily Sales needs what its sign-in needs (`daily_sales.execute`, the phone-code role and an assigned station). The other site is listed only when its `Sites:*:Url` is set. The menu shows Switch App only when two apps are listed.
- `POST /api/supervisor/switch {to: "bol" | "sales"}`: checks the user may use the target site (403 otherwise) and returns a link to `/switch?t=…` on it. The token is encrypted with ASP.NET Data Protection, names the user and the target site, expires after 60 seconds and works once.
- `GET /switch?t=…` on the target site: checks the token, that it was made for this site, and the user's access again, then sets this app's session cookie and goes to the site's home (`/upload-document/` or `/`). Any failure goes to `/login/`.

### Daily Sales staff screens (Admin)

The dashboard's **Daily Sales** nav link opens Reporting Status (`/admin/sales/`), Monthly Report (`/admin/sales/month/`) and Settings (`/admin/sales/settings/`); the lab's `/Sales`, `/Sales/Month` and `/Sales/Settings` redirect there. The link shows with `daily_sales_reports.read` or `daily_sales_settings.read`, and its tab strip lists only the screens the user can read. Page gates: `/admin/sales/settings*` needs `daily_sales_settings.read`, other `/admin/sales*` needs `daily_sales_reports.read`.

[`SalesAdminApi`](src/Admin.Web/Sales/SalesAdminApi.cs), under `/api/admin/sales`:

| Endpoint | Gate |
|----------|------|
| `GET status`, `GET month`, `GET month/export` (xlsx), `GET entry` | `daily_sales_reports` read |
| `PUT entry` (staff correction, no edit-window limit, recorded under the username) | `daily_sales_reports` write |
| `GET settings` | `daily_sales_settings` read |
| `PUT settings` | `daily_sales_settings` write |

Without write access the correction form is read-only (View instead of Correct) and the Settings form is disabled.

Supervisor codes are 6 digits. Five wrong codes lock the phone number for 15 minutes (`OtpLockedError`); asking for a new code does not reset the count.

## Login and home routes

| Condition | Sign-in | Redirect home |
|-----------|---------|---------------|
| Role `login_method == password` | Admin's `/admin/login/` with password | First readable admin page (users → products → fuel stations → documents → Daily Sales reports → Daily Sales settings → App Configuration) |
| Role `login_method == otp` | BoL's or Daily Sales' `/login/` with phone + OTP | BoL: `/upload-document/`; Daily Sales: `/Station` |
| unknown / no matching capability | password login rejected if not a password role | `/login/` |
| anonymous | — | Admin: `/admin/login/`; BoL and Daily Sales: `/login/` |

Built-in seed: superadmin and admin land on `/admin/users/`; supervisor lands on BoL's `/upload-document/`.

## User management

Anyone with `users.write` can call user APIs, with extra rules:

- Nobody can create a user with role `superadmin` (403). Only a superadmin can edit or delete one
- The last superadmin cannot be demoted or deleted
- Platform assignments are allowed only when the target role `can_have_platform`
- Changing a user off a platform-capable role clears platform assignments; leaving OTP also clears phone number
- OTP usernames are derived from phone (`operator_{digits}`)

The Users UI is stricter than the API: edit/delete actions are shown for **other** non-superadmin accounts only. Superadmins can change their **own** password in the UI; they cannot edit or delete other superadmins from the form.

Platform assignment also happens from the Fuel Station admin UI (`AssignOperatorAsync` / `UnassignOperatorAsync`) and Excel import. The assigned user must already have a `can_have_platform` role.

The visible UI continues to use Fuel Station labels and the existing `/admin/fuel-stations/` page path; only the backend resource and API contract use Platform terminology.

## Role catalog UI

App Configuration (`/admin/app-configuration/?tab=…`, renamed from Portal Settings; `/admin/portal-settings`, `/AppConfiguration` and `/BillOfLading` redirect there) holds the Branding, Email, OTP and Roles panels. The **Roles** panel is visible **only to superadmin**; Branding / Email / OTP need `portal_settings` read.

The Admin app's navigation is a left sidebar (`admin-shell.js`), grouped like the Retail Operations admin. Each link and sub-page shows only with the read permission named here; a link with sub-pages opens a fly-out (a tab strip under the page header repeats them) and goes to the first sub-page the user can see:

| Group | Link | Sub-pages and their gate |
|---|---|---|
| Operations | Bills of Lading | `documents.read` |
| Sales | Reporting Status, Monthly Report | `daily_sales_reports.read` |
| Administration | Users & Permissions | Staff (`users.read`; `GET /api/admin/users?kind=staff`), Roles (superadmin only) |
| Administration | Fuel Stations | Fuel Stations (`platforms.read`), Products (`products.read`), Supervisors (`users.read`; `GET /api/admin/users?kind=supervisors` lists phone/OTP roles) |
| Administration | App Configuration | Branding (`portal_settings.read`) |
| Administration | Alert Settings | OTP, Email (`portal_settings.read`) |
| Administration | Report Configuration | `daily_sales_settings.read` |

The sidebar only hides links; every page and API keeps its own check. On the Staff tab, Add User starts with the first password role (Admin); on Supervisors, with Supervisor. Super Admin is never offered.

- List built-in + custom roles (Bill Statistics remains editable)
- Editor: display name (non-editable for superadmin), login method, “Can Be Assigned To Fuel Stations”, permission matrix (hover a feature name for a brief summary; hover a Read/Write/Execute cell for what that flag grants). Super Admin checkboxes stay disabled except `document_statistics`
- Actions: **Create Role**, **Clone Role**, **Save**, **Delete** (custom roles with zero users only)

APIs (superadmin-only): `GET/POST/PUT /api/admin/roles`, `POST /api/admin/roles/clone`, `DELETE /api/admin/roles`. `GET /api/admin/roles/options` is a lightweight list for the Users form (`users.read`).

## Feature flags that interact with roles

These do not grant a role; they hide or disable a capability the role already has.

| Flag | Effect |
|------|--------|
| `App:AllowDocumentFileUpload` | File/gallery picker on the upload page (camera-only when off). Does not change who can upload |

See [`Appsettings_And_Launch_Profiles.md`](Appsettings_And_Launch_Profiles.md) and [`README.md`](README.md).

## Known inconsistencies

Keep these accurate if the code is cleaned up:

- `user_roles` is synced but unused for authorization (runtime uses `users.role` + `roles` / `role_permissions`)
- [`Database_Schema.md`](Database_Schema.md) describes `user_roles` as holding assignments; this doc is the source of truth for **how auth is checked**
- `PortalConstants.PasswordLoginRoles` is a fallback when a user’s slug is missing from `roles` (password for `superadmin`/`admin`, otherwise OTP)
- `PortalConstants.ManageableRoles` and `AdminStaffRoles` are leftover arrays, unused for runtime checks
- OTP HTTP paths remain `/api/login/operator/*` even when the user’s slug is not `operator`

## Source files

Update this document when any of these change:

| Area | Files |
|------|--------|
| Role strings / feature catalog | [`src/Portal.Domain/Constants/PortalConstants.cs`](src/Portal.Domain/Constants/PortalConstants.cs), [`PortalFeatures.cs`](src/Portal.Domain/Constants/PortalFeatures.cs) |
| Helpers / session | [`src/Portal.Application/Services/AuthServices.cs`](src/Portal.Application/Services/AuthServices.cs) |
| Policies, API map, page redirects | [`src/Portal.Web.Common/Auth/PortalAuth.cs`](src/Portal.Web.Common/Auth/PortalAuth.cs) |
| Role catalog seed / CRUD | [`src/Portal.Infrastructure/Services/RoleCatalogService.cs`](src/Portal.Infrastructure/Services/RoleCatalogService.cs) |
| User CRUD, upload scoping, assignments | [`src/Portal.Infrastructure/Services/PortalService.cs`](src/Portal.Infrastructure/Services/PortalService.cs) |
| Schema for users / roles / assignments | [`src/Portal.Infrastructure/Data/PortalDbContext.cs`](src/Portal.Infrastructure/Data/PortalDbContext.cs), [`Database_Schema.md`](Database_Schema.md) |
| Client capability helper | [`wwwroot/portal-authz.js`](src/Portal.Web.Common/wwwroot/portal-authz.js) |
| Nav and login redirects | [`wwwroot/nav-auth.js`](src/Admin.Web/wwwroot/nav-auth.js), [`wwwroot/login/login.js`](src/Portal.Web.Common/wwwroot/login/login.js), [`wwwroot/admin-login.js`](src/Admin.Web/wwwroot/admin-login.js) |
| Admin UI gates | [`wwwroot/admin/admin-app.js`](src/Admin.Web/wwwroot/admin/admin-app.js), [`wwwroot/admin/admin.js`](src/Admin.Web/wwwroot/admin/admin.js), [`wwwroot/admin/documents/documents.js`](src/Admin.Web/wwwroot/admin/documents/documents.js), [`wwwroot/admin/app-configuration/app-configuration.js`](src/Admin.Web/wwwroot/admin/app-configuration/app-configuration.js), [`wwwroot/admin/app-config-tabs.js`](src/Admin.Web/wwwroot/admin/app-config-tabs.js) |
| Upload UI | [`wwwroot/upload-document/upload-document.js`](src/Bol.Web/wwwroot/upload-document/upload-document.js) |
| Apps, Admin page gates | [`src/Admin.Web/Auth/AdminApi.cs`](src/Admin.Web/Auth/AdminApi.cs), [`src/Bol.Web/BolPages.cs`](src/Bol.Web/BolPages.cs), [`src/Portal.Infrastructure/Data/DirectoryCopySync.cs`](src/Portal.Infrastructure/Data/DirectoryCopySync.cs) |
| Daily Sales site, switcher | [`src/Portal.Web.Common/Sites/SiteSwitch.cs`](src/Portal.Web.Common/Sites/SiteSwitch.cs), [`src/Sales.Web/Sales/SalesSite.cs`](src/Sales.Web/Sales/SalesSite.cs), [`SupervisorAccess.cs`](src/Portal.Web.Common/Sales/SupervisorAccess.cs), [`Pages/SalesSite/`](src/Sales.Web/Pages/SalesSite/) |
