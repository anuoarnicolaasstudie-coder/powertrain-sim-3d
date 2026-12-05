# `powertrain-sim-3d` — Ferrari Luxury-Automotive Editorial Design System (`DESIGN.md`)

## Palette Tokens
- **Canvas & Surfaces:**
  - `--bg-canvas: #181818` — Near-black cinematic editorial base canvas & 3D studio stage
  - `--bg-surface-soft: #202020` — Recessed telemetry spec cells & equation wells
  - `--bg-surface-card: #262626` — Inspector cards & control panels
  - `--bg-elevated: #303030` — Elevated interactive surfaces
  - `--hairline: #303030` (`#3d3d3d` on elevated/hover borders)
- **Ink & Text:**
  - `--ink: #ffffff` — Display type, active telemetry values, active tabs
  - `--body: #969696` — Standard editorial labels and descriptions
  - `--muted-soft: #8f8f8f` / `--muted: #666666` — Units and secondary metadata
- **Brand Voltage & Semantic Accents (Use Sparingly — Zero Neon Clutter):**
  - `--primary: #da291c` (**Rosso Corsa**) — Primary CTAs, top brand accent rule, active gear/ICE highlight, road-load resistance curve, redline shift-light band
  - `--primary-active: #b01e0a` / `--primary-hover: #9d2211`
  - `--accent-yellow: #f6e500` (**Modena Yellow**) — Power curve, mid-high RPM shift-light band, clutch-slip indicator
  - `--semantic-info: #4c98b9` — EV mode accent, torque curve, engine/regen braking tag
  - `--semantic-success: #03904a` — Tractive force `F_t`, valid preset/GLB status, low-RPM shift-light band
  - `--semantic-warning: #f13a2c` — Resistive force `F_res`, traction-limited & rev-limiter warnings

## Architecture & Typography Rules
- **Sharp Architectural Corners:** `0px` (`rounded-none`) on all primary buttons, cards, spec cells, tooltips, badges, and layout panels.
- **8px Spacing Ladder:** `4px`, `8px`, `16px`, `24px`, `32px` for calm, disciplined editorial pacing.
- **Typography:** `Space Grotesk` (400 body, 500 display, 600 captions/tabs, 700 uppercase CTAs) paired with `JetBrains Mono` (`tabular-nums`) for all live SI telemetry and KaTeX readouts:
  - Uppercase captions: `11px`, `600`, `tracking-[1.1px]`
  - Nav tabs: `13px`, `600`, `tracking-[0.65px]`, uppercase
  - Primary buttons: `14px`, `700`, `tracking-[1.4px]`, uppercase
