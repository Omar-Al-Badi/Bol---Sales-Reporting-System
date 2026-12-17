# Project Instructions

## Roles and permissions documentation

Whenever roles, policies, login paths, or capability checks change, update
[`Roles_And_Permissions.md`](Roles_And_Permissions.md) in the same change.
Relevant changes include:

- New, renamed, or removed role strings.
- Policy, `RoleHelpers`, or page-middleware gate changes.
- API group or endpoint authorization changes.
- Supervisor fuel-station scoping on upload.
- Seed, bootstrap, or user-CRUD rules (who can create, edit, or delete whom).
- UI role dropdowns, navigation visibility, or post-login redirects.
- Feature flags that change what a role can see or call.

Keep the role list, permission matrix, check-layer notes, and known dead or
inconsistent permission-related behavior accurate. Completing a roles or
permissions change without updating this document is incomplete.

## Database schema documentation

Whenever the database schema changes, update [`Database_Schema.md`](Database_Schema.md)
in the same change. Schema changes include:

- New, removed, or renamed tables or columns.
- Type, nullability, default, primary key, foreign key, index, or unique-constraint
  changes.
- Relationship or delete-behavior changes.
- Seed, table-count, or overview claims that would become inaccurate.

Relevant files include `src/Portal.Domain/Entities/`,
`src/Portal.Infrastructure/Data/PortalDbContext.cs`, provider migrations under
`src/Portal.Infrastructure.Migrations.*`, and runtime DDL such as
`PortalSettingsGradientSchemaUpgrader.cs`. Keep the overview, diagrams,
relationships, and matching table-reference sections accurate.

## Button corner radius

When adding or restyling buttons in CSS, HTML, or JavaScript, rectangular and
rounded-square buttons use **8px** via `--btn-radius`, matching `#btn-login`.
Do not use `--border-radius` (12px) on buttons; that token is for cards, panels,
and logos.

```css
/* Avoid */
.save-btn { border-radius: var(--border-radius); }

/* Prefer */
.save-btn { border-radius: var(--btn-radius); }
```

Keep circles (equal width and height with `999px` or `50%`) and pills such as
segmented controls fully round. This rule does not apply to inputs, cards, badges,
chips, checkboxes, switches, or other non-button surfaces.

## Modal action buttons

Use the same visual treatment and rendered height for all footer actions in a
modal, including Cancel and Save/Confirm. Do not style Cancel as the visual
opposite of the primary action. Keep actions distinguishable through their labels
and placement; use contrasting button treatments only when the requester
explicitly asks for them. Widths may differ to suit the layout.

When multiple modal actions share a row, divide its available width evenly
(two buttons get 50% each, excluding the gap). Use equal flex/grid tracks rather
than content-based sizing such as `flex: 1 1 auto`. At narrow breakpoints, actions
may stack and fill the row.

## Shared web files and per-app backups

Files that more than one app uses (scripts, styles, images, the login page shell, the scanner libraries) live in
`src/Portal.Web.Common/wwwroot`, and every app serves the shared copy first (see `SharedWebRoot.cs`).

- Each app also keeps a backup copy of every shared file it uses in its own `wwwroot`, at the same path, so it keeps
  working if it is ever split off from the common project.
- When you change a shared file, copy the change into each app's backup too, so they don't drift apart.
- A file only one app uses belongs in that app's own `wwwroot`, not in the shared folder.
- An app never loads files from another app's folder.
