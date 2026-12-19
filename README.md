**English** · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md)

# HoloCubic Web Player (unofficial)

Play the apps of [clocteck/holocubic-apps](https://github.com/clocteck/holocubic-apps) instantly in a browser, on a phone or a desktop.
**Live: https://jokercatz.github.io/holocubic-web/**

It is a static page (GitHub Pages): Lua 5.4 in WebAssembly ([wasmoon](https://github.com/ceifa/wasmoon), MIT) plus our own implementation of the
`lv_*` / `tmr` / `key` / `file` / ... API, written from the public API docs. The apps run **unmodified**.

**This repository contains no code or assets from holocubic-apps.** `web/apps.json` holds metadata only (names, file paths).
App code and images are fetched at runtime from the original repository (`?src=` overrides the base URL for local testing).
Remove on request.

## Languages
The UI is English, Traditional Chinese and Simplified Chinese. It follows your browser language and can be switched on the page (the choice is remembered).
`?lang=en|zh-Hant|zh-Hans` forces one. App names and descriptions come from the apps' own translations.

## Share links
`https://jokercatz.github.io/holocubic-web/#/<app>` opens an app directly (the app id is case-insensitive), e.g. `#/2048`, `#/MatrixRain`.
Apps with art styles take a second segment: `#/CyberAquarium` (ASCII, the original default), `#/CyberAquarium/reef`, `#/CyberAquarium/chibi`.
The URL updates as you navigate, so the phone's Back button works and the address bar is always a valid link (there is also a Share button).

## Sensors and the simulator
- **📱 Sensors (phone):** DeviceOrientation + DeviceMotion. Tilt is zeroed to the pose you hold when you tap the button; the accelerometer feeds `imu.raw()`, so the aquarium's
  original shake/tap detection works. iOS asks for permission; HTTPS is required (GitHub Pages is).
- **🎤 Microphone:** exposed as the device's I2S RX (8 kHz, 32-bit words), so the original clap-to-feed code runs unchanged.
- **🎛 Simulator panel (no sensors needed):** a tilt pad (forward/back = roll, left/right = pitch; "lock" keeps it; hold the top edge for 2.5 s to toggle the aquarium's fishing mode),
  tap / shake / clap buttons (keys F / G / C) and a virtual microphone (silence plus simulated claps).
- The page footer shows the deployed build (commit and time), so you can tell which version you are looking at.

## Licenses
- This repository's own code (emulator, shims, page): MIT, see `LICENSE`.
- `web/vendor/`: [wasmoon](https://github.com/ceifa/wasmoon) (MIT, bundles Lua 5.4, MIT), see `web/vendor/LICENSE-wasmoon.txt`.
- Apps and their assets are **not** part of this repository. They keep the licenses of their authors, shown on each app's page
  (e.g. CyberAquarium GPL-3.0, with art by mochimochi-man under MIT; afterglow and winter_scene MIT).
  Apps whose author states no license are marked as such. They are loaded from the original repository at runtime, never copied here.

## Scope
Faithful to the original project: we run the original apps unmodified and support whatever the original API documents.
Apps that need hardware or native code (viper, `.so` modules, I2S audio output, companion PC programs) are listed as unsupported rather than rewritten.
Re-implementations of apps would be a separate project.

## Develop
    npm i
    node tools/gen-apps.mjs ../holocubic-apps web/apps.json   # regenerate metadata (status and notes live in tools/status.json, extras in tools/overrides.json)
    node tools/serve.mjs ../holocubic-apps 8137               # serves web/ and the local clone at /src/
    # open http://localhost:8137/?src=/src/
    node tools/smoke.mjs [ids...]                             # headless Chrome smoke test; LONG=12 for a soak run, VARIANT=reef for an art style
