---
name: modal-button-consistency
description: >-
  Use whenever creating, editing, or reviewing a modal or dialog with action
  buttons. Consult the requester about unspecified button styling, preserve the
  project design system, keep action buttons equal in height, and verify
  accessibility and visual states.
---

# Modal Button Consistency

Apply these rules whenever a task adds or changes modal/dialog action buttons.

## Ask about styling before implementing

1. Follow explicit requester direction first. Inspect any supplied reference and
   the project's existing modal/button styles before proposing a visual treatment.
2. If the requester has not specified the button appearance, ask how they want
   the primary and secondary actions styled before implementing. In particular,
   clarify the visual hierarchy (for example, filled primary and outlined
   secondary) instead of guessing from class names.
3. If a screenshot or reference suggests a style, describe the interpretation
   and double-check it with the requester before coding. If they have already
   specified or confirmed the style, do not ask them to repeat it.
4. If the requester explicitly asks to proceed without a reply, use the closest
   established project pattern and state that choice.

## Preserve the design system

- Prefer existing button components, design tokens, and shared modal rules. Do
  not introduce one-off colors or global styles when a scoped/shared pattern will
  work.
- Make the action hierarchy clear from the confirmed design (primary,
  secondary/cancel, destructive). Do not change the action's meaning or imply an
  action is destructive merely to make its button stand out.
- Keep changes scoped to the requested modal unless the requester asks for a
  broader restyle.

## Required sizing and visual checks

- All action buttons in the same modal must have the same rendered height,
  including primary, secondary, cancel, and destructive actions.
- Keep them equal in height at each responsive size. If text wraps or browser
  zoom increases, let the buttons grow together rather than clipping text or
  forcing a fixed height that harms readability.
- Prefer a shared modal-action rule or shared component so a new button cannot
  accidentally get a different height. Check `min-height`, padding, line-height,
  borders, and box sizing across the cascade.
- Do not assume button classes imply their appearance. Inspect the applicable
  base, modal-specific, theme, hover, focus, and disabled rules. A primary action
  must look enabled when enabled; it must not appear muted or disabled by
  accident.
- Keep widths and visual treatments consistent with the confirmed design; do
  not impose equal widths unless requested or established by the relevant
  project pattern.
- Check enabled, disabled, hover, focus, and loading states. Only show a disabled
  appearance while the action is actually unavailable or processing.
- Preserve visible keyboard focus, sufficient text/background contrast in each
  supported theme, and the modal's existing keyboard/focus behavior. Use
  semantic buttons with accessible names.

## Before finishing

- Verify all footer buttons share the same computed/rendered height.
- Verify the primary/secondary hierarchy matches the requester's confirmed
  styling, including enabled, hover, focus, and disabled states.
- If a browser preview is available, inspect the modal at desktop and narrow
  viewport sizes, including wrapped labels. Otherwise, check the relevant CSS
  cascade and report any unverified visual behavior.
