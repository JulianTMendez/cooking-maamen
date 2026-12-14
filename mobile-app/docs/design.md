# Cooking Maamen — Mobile & Web Architecture

## Overview
**Cooking Maamen** is an offline-capable Indian & Kerala cooking game packaged as both an installable Android APK (`CookingMaamen.apk`) and a responsive web app. It features a custom Indian Uncle ("Maamen") chef protagonist dressed in a sky-blue cotton shirt and Kerala Kasavu gold-bordered shawl, custom 32×32 pixel-art Indian/Kerala dish sprites, and touch-first stylus cooking minigames.

## Goals
- **Installable Android APK** (`CookingMaamen.apk`) with the game binary baked directly into app assets for instant offline launch.
- **Portrait-first touch gameplay** mapping finger touch/drag 1:1 to chopping, stirring, peeling, frying, and plating controls.
- **Custom Indian & Kerala identity**:
  - Hand-crafted 4bpp pixel-art **Cooking Maamen** title logo and chef emblem.
  - Custom standing, cheering, sparkling, fiery, and blinking character sprites for Maamen.
  - Authentic Kerala & Indian recipes (Kerala Beef Roast, Matta Rice, Chicken 65, Kerala Sambar, Seafood Bonda, Veg Uttapam, Masala Noodles, Masala Maggi, Aloo Chaat, Kozhukatta, Ayala Fish Fry, Chicken & Prawn Biryani, Bombay Masala Toast, Tandoori Paneer Pizza, Kerala Appam, and more).
- **100% offline operation** with persistent local saves.

## Technical Stack
- **Frontend & Packaging:** Vite + Capacitor (`com.cookingmaamen.mobile`)
- **Runtime Core:** Self-hosted single-threaded WASM core bundled offline in `public/emulatorjs/`
- **Asset Pipeline:** `scripts/generate-logo.mjs`, `scripts/patch-maamen.mjs`, `scripts/patch-foods.mjs`, `scripts/patch-dishes.mjs`, and `scripts/export-assets.mjs`
- **Outputs:**
  - Android APK: `../CookingMaamen.apk`
  - Judge Sprite Portfolio: `../assets/SHOWCASE.html`
