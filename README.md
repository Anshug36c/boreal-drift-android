# Boreal34 Rally — Android Native App

An offline, hardware-accelerated **Android** build of **Boreal34**, the first-person 3D winter night rally & drift simulator.

- **Web / GitHub Pages version:** `Anshug36c/boreal-drift` *(kept untouched)*
- **Android APK:** Automatically built by **GitHub Actions** (`.github/workflows/build-apk.yml`) — download `Boreal34-debug-apk` from the **Actions** tab.

## Native Android Features
- **100% Offline Bundled Assets**: Three.js, shaders, PBR textures, audio engine, and UI are bundled locally in `app/src/main/assets/www/` and served via `WebViewAssetLoader`.
- **Hardware-Accelerated Fullscreen Landscape**: Locked to `sensorLandscape` with sticky immersive mode and `FLAG_KEEP_SCREEN_ON`.
- **Accelerometer Tilt Steering**: Native `SensorManager` bridge (`window.BorealNative` / `window.onBorealTilt`) lets you tilt your phone to steer (touch buttons always override).
- **Haptic Feedback**: Native vibration pulses on snowbank/barrier impacts.
- **Full Simulation Stack**: First-person cockpit with live orange-amber analog gauges, animated wipers, warm halogen headlights, Pacejka-inspired tyre physics, 10 road surfaces, 7 weather presets, ABS/TCS/ESC assists, damage/repair, Garage customizer, 6 sprint stages + Endless Rally, and BT-01 ambient radio.
