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

## Confirm ambiguous styling before implementing

1. Follow explicit requester direction first. Inspect any supplied reference and
   the project's existing modal/button styles before proposing a visual treatment.
2. By default, give every modal footer action—including Cancel and
   Save/Confirm—the same visual treatment. Do not ask whether Cancel should be
   the visual opposite; it should not be.
3. If the specific treatment is still unclear (for example, filled or outlined),
   ask how the requester wants the matched set of buttons to look. If a screenshot
   suggests a style, describe the interpretation and double-check it when
   ambiguous. Do not ask them to repeat a choice they have already confirmed.
4. If the requester explicitly asks to proceed without a reply, apply the shared
   button treatment from this skill and the closest established project pattern.

## Preserve the design system

- Prefer existing button components, design tokens, and shared modal rules. Do
  not introduce one-off colors or global styles when a scoped/shared pattern will
  work.
- Keep each action's meaning clear through its label and placement. Give Cancel
  and Save/Confirm the same button variant, color treatment, and emphasis rather
  than using visual contrast to distinguish them. Only depart from this when the
  requester explicitly asks.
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
- Keep widths consistent with the confirmed design; do not impose equal widths
  unless requested or established by the relevant project pattern. Modal action
  buttons still use the same visual treatment when their widths differ.
- In a modal footer with multiple actions on one row, divide the available width
  evenly between the buttons (two buttons get 50% each, excluding the gap). Use
  equal flex/grid tracks rather than content-based sizing such as
  `flex: 1 1 auto`. At narrow breakpoints, buttons may stack and fill the row.
- Check enabled, disabled, hover, focus, and loading states. Only show a disabled
  appearance while the action is actually unavailable or processing.
- Preserve visible keyboard focus, sufficient text/background contrast in each
  supported theme, and the modal's existing keyboard/focus behavior. Use
  semantic buttons with accessible names.

## Before finishing

- Verify all footer buttons share the same computed/rendered height.
- Verify Cancel and Save/Confirm use the same visual treatment, including enabled,
  hover, focus, and disabled states. Only use contrasting treatments when the
  requester explicitly asks for them.
- Verify modal footer actions share the available row width evenly; check the
  layout again at narrow viewport sizes where actions may stack.
- If a browser preview is available, inspect the modal at desktop and narrow
  viewport sizes, including wrapped labels. Otherwise, check the relevant CSS
  cascade and report any unverified visual behavior.
