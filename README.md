# Boost Rider

An original arcade tunnel racer for iPhone and iPad: 20 stages, five craft, seven upgrade tracks.

Flat-shaded polygon look. You start in a bare capsule: upgrades bolt visible parts onto it, and clearing stages 3, 8, 13 and 18 awards new wings.

![The five craft and their upgrades](docs/ships.png)

## Run it on an iPhone (needs a Mac with Xcode 15 or later)
1. Open `ios/BoostRider.xcodeproj`.
2. Select the Boost Rider target, then Signing & Capabilities. Choose your team and change the bundle identifier from `com.example.boostrider` to your own.
3. Plug in the phone, choose it at the top of the window, press Run.

The app is a small Swift shell (`GameController.swift`) around the bundled game (`game.html`). It works offline, saves to UserDefaults, adds haptics, and pauses when you leave the app.

## Change the game
- `src/data.js`: stages, colours, craft, prices, upgrades. Start here.
- `src/track.js`: track shape and item placement. `src/sim.js`: driving, combat, scoring.
- `src/render.js`, `src/models.js`: visuals. `src/audio.js`: synthesised sound and music. `src/main.js`: menus and input.

`npm install && node build.mjs` writes `dist/index.html` (browser) and `ios/BoostRider/game.html` (app).

`node web.mjs <folder>` then makes the public web version (icons are resized copies of the app icon).

## Tests
Run `npm install && node build.mjs` first: the browser tests use the built page.

- `node test/sim.mjs`: autopilot plays all 20 stages, reports tunnel share, fails if any cannot be finished.
- `node test/lazy.mjs`: the same with a slow driver that never dodges.
- `node test/play.mjs <dir>`: touch, keyboard, pause, win and purchase checks in a browser (needs Playwright).

Uses three.js (MIT) and Barlow Condensed (SIL Open Font License).
