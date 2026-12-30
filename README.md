# BOIL! Comic Pinball

A pure-geometric **Three.js** arcade pinball game styled in **Classic Pop-Art CMYK** comic-book shading with animated **11fps hand-drawn line boil**, **Ben-Day halftone dots**, and a multi-layer **boiling bubble & comic burst particle system**.

## Play Live
Open `index.html` directly in any modern browser (100% self-contained single file, zero external CDNs), or play on **GitHub Pages**:
`https://landrcy.github.io/comic-pinball/`

## Features
- **Pop-Art CMYK Comic Shaders**: Custom GLSL 3-band cel shading, screen-space Ben-Day halftone shadows, hard specular highlights, Fresnel ink rims, and 11fps stepped inverted-hull boiling ink outlines.
- **Boiling Particle System**: GPU-instanced simmering & erupting 3D comic bubbles that rise, wobble at 12fps, swell, and **pop** into boiling ink rings & geometric droplet shards — paired with 10-point geometric starbursts, halftone smoke puffs, bouncing octahedron sparks, and radial impact speed lines.
- **Classic Geometric Arcade Table**: 10× sub-stepped physics, dual tapered-capsule flippers with lane-change rollover cycling, 3 pop-bumper cylinders, triangle slingshots, a 3-target drop bank, an elevated 3D geometric ramp returning into the left inlane, spring plunger, ball-save, **hitstop freeze-frames**, **trauma camera shake**, and **3-ball Multiball**.
- **Mobile-First Controls**: Multi-touch left/right flipper pads + center Nudge button + auto-hiding `HOLD LAUNCH` button, safe-area insets, `100dvh` framing, portrait & landscape support, and subtle tactile haptics.

## Controls
- **Desktop:** `A` / `D` or `←` / `→` (Flippers) · Hold `Space` / `↓` (Launch) · `Shift` / `W` (Nudge) · `C` (Camera) · `R` (Reset)
- **Mobile / Touch:** Tap left/right half of screen or bottom `◀ LEFT` / `RIGHT ▶` pads · `NUDGE` · Hold `HOLD LAUNCH`

## Local Build
```bash
npm install
npm run build
```
