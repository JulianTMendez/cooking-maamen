<p align="center">
  <img src="assets/logo/cooking_maamen_logo.png" alt="Cooking Maamen Logo" width="420" />
</p>

# Cooking Maamen

**Cooking Maamen** is an interactive Indian & Kerala cooking game built for mobile (Android) and web, starring **Maamen** — a cheerful Kerala Uncle in a sky-blue cotton shirt and Kerala Kasavu gold-bordered shawl — guiding players through touch-based Indian cooking minigames.

---

## Sprite & Pixel-Art Showcase

Open [`assets/SHOWCASE.html`](assets/SHOWCASE.html) locally in any browser for the full interactive gallery, or explore the sprite sheets below:

### Cooking Maamen — Character Sprites
<p align="center">
  <img src="assets/character/maamen_character_sheet.png" alt="Cooking Maamen Character Sprite Sheet" width="680" />
</p>

### Custom Kerala & Indian Dishes (32×32 Pixel Art)
<p align="center">
  <img src="assets/dishes/indian_dishes_sheet.png" alt="Custom Kerala and Indian Dishes" width="760" />
</p>

### Kitchen Utensils & Title Scene
<p align="center">
  <img src="assets/backgrounds/title_screen_scene.png" alt="Title Screen" width="380" />
  <img src="assets/character/maamen_kitchen_scene.png" alt="Kitchen Top Screen" width="380" />
</p>

---

## Repository Structure

| Path | Description |
|---|---|
| [`assets/SHOWCASE.html`](assets/SHOWCASE.html) | Interactive browser gallery showcasing all game sprites |
| [`assets/logo/`](assets/logo/) | Custom 4bpp pixel-art **Cooking Maamen** title logo & chef emblem |
| [`assets/character/`](assets/character/) | Standing, happy, cheering, fiery, and blinking character sprites + master sheet |
| [`assets/dishes/`](assets/dishes/) | 18 custom Indian/Kerala pixel-art dishes (4× HD & native `32×32`) + 80-dish menu atlas |
| [`assets/ui/`](assets/ui/) | Main menu buttons, kitchen HUD, medals, and recipe navigation UI |
| [`assets/kitchen_utensils/`](assets/kitchen_utensils/) | Knives, pans, pots, ladles, whisks, burners, flames, and cooking effects |
| [`assets/minigames/`](assets/minigames/) | 58 grouped minigame & ingredient sprite sheets (1,945 sprites) |
| [`assets/backgrounds/`](assets/backgrounds/) | Layered title screen, stove counter, gingham kitchen, cutting board, and cooking stations |
| [`mobile-app/`](mobile-app/) | Vite + Capacitor web & Android app source and custom pixel-art asset pipeline scripts |

---

## Development

```bash
cd mobile-app
npm install
npm run dev
```

### Re-export All Sprites
```bash
cd mobile-app
npm run export:assets
```

### Build Android APK
```bash
cd mobile-app
npm run android:apk
```
