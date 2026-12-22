---
name: Secret Chunkfords
description: A private gift exchange with a glowing glass ornament reveal.
colors:
  cream: "#fff8e7"
  gold: "#ffda8e"
  dim: "#bfd4cc"
  midnight: "#041619"
  ink: "#3b240b"
typography:
  display:
    fontFamily: "Bodoni, Georgia, serif"
    fontSize: "clamp(3.4rem, min(11svh, 9.3vw), 6rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-.04em"
  title:
    fontFamily: "Bodoni, Georgia, serif"
    fontSize: "2.3rem"
    fontWeight: 620
    lineHeight: 1.18
    letterSpacing: "-.035em"
  body:
    fontFamily: "Manrope, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 550
    lineHeight: 1.55
rounded:
  field: "10px"
  button: "14px"
  panel: "22px"
  circle: "50%"
components:
  button-primary:
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "12px 23px"
  button-secondary:
    textColor: "{colors.gold}"
    rounded: "{rounded.button}"
    padding: "12px 23px"
  button-text:
    textColor: "#e1efe8"
  name-field:
    textColor: "{colors.cream}"
    rounded: "{rounded.field}"
    padding: "12px 14px"
  ornament:
    rounded: "{rounded.circle}"
    padding: "0"
  progress:
    size: "12px"
  panel:
    textColor: "{colors.cream}"
    rounded: "{rounded.panel}"
    padding: "clamp(24px, 5vw, 36px)"
---

# Secret Chunkfords

## Overview

**Glass ornaments at midnight**

Nine glass ornaments catch the light against a midnight evergreen sky. The selected ornament moves to the center, where three taps let progressively more light through the cracks.

When the glass breaks, the light settles behind the recipient’s name. Keep that name readable through the last of the sparks.

- Brass caps, curved reflections and gold filigree
- A single centered scene with quiet controls
- A brighter glow and higher chime on each tap

## Colors

The evergreen gradient brightens behind the pile. Cream carries the main text and muted mint carries instructions. Gold draws attention to actions, focus, progress and the line above the recipient. Ruby, emerald, gold and ivory distinguish the glass.

## Typography

Use Bodoni for the title, dialog headings and recipient. Set Chunkfords in gold italic on its own line on narrow screens. Use Manrope for controls, instructions and names in the lobby. Shrink long recipient names before wrapping.

## Layout

Center the title, scene and controls in one column. The scene keeps a 1.72 aspect ratio and grows to 710px wide. Panels stop at 440px. At widths up to 650px the selected ornament fills 60% of the scene. At heights up to 690px the scene margins shrink to 32px.

## Elevation & Depth

Layer the canvas ornaments over an elliptical shadow. Paint each reflection from the upper left and trace the rim with reflected light. Keep the brightest flash for the third crack. Dim and blur the scene behind dialogs.

## Shapes

Use circles for the glass and sound control, diamonds for progress and rounded rectangles for fields, actions and panels.

## Components

- **Ornaments** lift and glow on hover or keyboard focus. Keep a separate labeled button around each canvas. Break the glass along the six painted fractures.
- **Actions** use a raised gold gradient for the next step, a gold outline for copying the link and plain text for leaving the lobby. Dim disabled buttons and retain a visible gold focus ring.
- **Lobby and dialogs** center headings above left-aligned fields or names. Place validation feedback by the field and keep the roster scrollable.
- **Reveal** replaces the glass with the recipient and moves focus to the name. Leave the name on screen for the rest of the live draw. Reduced motion skips the shatter and shows the name immediately.

## Do's and Don'ts

### Do

- **Do** pair each crack with a visible progress cue and a spoken status update.
- **Do** keep the full name visible when it wraps.

### Don't

- **Don't** use AI artwork or illustrated scenery.
- **Don't** require sound or motion to follow the draw.
