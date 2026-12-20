# Trap Trial — Classic 2D Trap Platformer

A crisp, minimal, **100% offline-playable** 2D trap platformer featuring **54 distinct trap mechanics**, handcrafted Levels 1–25, an **infinite deterministic procedural level generator** (Level 26 → ∞), **11 skill-weighted player ranks**, synthesized Web Audio sound effects, and full PWA + Android APK support.

## Features
- **Classic 2D Aesthetics**: Golden-yellow play area (`#F7C753`), burnt-orange ground (`#D46608`), orange side borders (`#F7A924`), maroon/red traps, black animated silhouette runner, purple-gray exit doors, and jagged devil-jaws transition wipes.
- **54 Trap Mechanics**: Sliding pits, vanishing/blinking tiles, crumbling step dots, falling dropper staircases, popup/wave/jump-triggered spikes, spinning/pendulum/chasing saws, closing walls, fake safe floors, ghost platforms, fake doors, runaway/jumping/swapping exit doors, moving/diagonal/shrinking platforms, conveyors, bounce pads, low-gravity zones, reversed controls, lasers, twin crushers, and gravity-flip pads.
- **Controls**:
  - Mobile: Classic outlined hexagonal `LEFT`, `RIGHT`, and pentagon `JUMP` multi-touch buttons.
  - Desktop: `Arrow Left / A`, `Arrow Right / D`, `Space / Arrow Up / W`, `R` (Restart), `Esc / P` (Pause).
- **11 Player Ranks**: New Player → Beginner → Runner → Skilled Player → Advanced Player → Expert → Master → Elite → Legendary → Devil Player → Ultimate Legend.
- **Offline Storage**: Progress, level attempts, deaths, best times, and settings persist locally via `localStorage` with an automatic `IndexedDB` mirror.
- **Offline Audio**: Zero external audio files — all sound effects are synthesized locally with the Web Audio API.

## Build & Run Locally
```bash
npm install
npm run build
npm run preview
```

## Build an Android APK (Capacitor 7 + GitHub Actions)
This project already includes the native `android/` project (`com.traptrial.platformer`) and a GitHub Actions workflow (`.github/workflows/build-android.yml`) that compiles the real signed debug APK using Java 21, Android SDK 35, and Gradle 8.11.1.

### Option A — Cloud Build (GitHub Actions)
1. Push this project to a GitHub repository.
2. Open the **Actions** tab and wait for **Build Android Debug APK** (or click **Run workflow**).
3. Download **`app-debug-apk`** or **`trap-trial-project-with-apk`** from **Artifacts**.

### Option B — Local Build (Requires Java 21 + Android SDK 35)
```bash
npm install --legacy-peer-deps
npm run build
npx cap sync android
./scripts/build-android-apk.sh
```
The verified debug APK will be saved to:
- `android/app/build/outputs/apk/debug/app-debug.apk`
- `.build-outputs/app-debug.apk`
- `APK_DOWNLOAD/app-debug.apk`

> Note: Do **not** upgrade Capacitor to v8 on Node 22 — this project pins Capacitor **7.6.11** for Node 20/22 compatibility.
