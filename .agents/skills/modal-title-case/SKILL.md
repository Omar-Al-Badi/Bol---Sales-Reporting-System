---
name: modal-title-case
description: >-
  Applies Title Case to modal titles and button labels in ticket-modal and
  AdminConfirm dialogs. Use when creating or editing modals, confirm dialogs,
  AdminConfirm.show/showConfirm/showSuccess calls, or ticket-modal HTML.
---

# Modal Title Case

## Rule

When adding or editing modal copy in this project:

1. **Titles** (`ticket-modal__title`, `AdminConfirm` `title`, static modal `<h2>` text) — capitalize the first letter of **every** word.
2. **Button labels** inside modals (`confirmLabel`, `okLabel`, modal action buttons) — same rule.
3. **Do not apply** to modal body messages, error text, or placeholder/helper text.

## Where this applies

| Location | Files |
|----------|-------|
| Shared confirm modal | `src/Portal.Web/wwwroot/admin/confirm-modal.js` |
| Admin pages | `AdminConfirm.show({ title, confirmLabel })` in admin JS (e.g. `fuel-stations.js`, `products.js`, `admin-shared.js`) |
| Static HTML modals | `upload-document/index.html`, `admin/app-configuration/index.html`, `login/index.html`, `admin/index.html` |

## Examples

### Titles — fix when editing

| Incorrect | Correct |
|-----------|---------|
| `"Delete product"` | `"Delete Product"` |
| `"Remove supervisor"` | `"Remove Supervisor"` |
| `"Fix crop"` | `"Fix Crop"` |
| `"Email sending failed"` | `"Email Sending Failed"` |
| `"Send test SMS"` | `"Send Test SMS"` |
| `"Confirm deletion"` | `"Confirm Deletion"` |

### Titles — already correct (keep as-is)

- `"Delete Fuel Station"`
- `"Unsaved Changes"`
- `"Send Bill Of Lading?"`

### Button labels

- `"Delete"`, `"Confirm"`, `"Import"`, `"Save"`, `"OK"` — already correct
- New labels: `"Remove Supervisor"`, not `"Remove supervisor"`

## Edge cases

- **Punctuation:** Keep `?`, `…`, and quotes; only capitalize letters: `"Import From Excel?"`, `"Send Bill Of Lading?"`
- **Acronyms:** Preserve standard casing: `"OTP"`, `"SMS"`, `"OK"` — do not write `"Otp"` or `"Ok"` unless the existing UI already uses `"Ok"`
- **Dynamic strings:** Apply Title Case to static words; interpolated names stay as data: `"Delete " + roleLabel` — title prefix should be Title Case; user-provided `"name"` is not transformed
- **Out of scope:** `confirm-modal__message`, `confirm-modal__error`, processing messages like `"Please wait…"`

## Checklist

When touching modal code, verify:

- [ ] Every modal **title** string uses Title Case
- [ ] Every modal **button label** uses Title Case
- [ ] Body/error messages unchanged unless explicitly requested
