# Pink Slip

A 3D street racing game that runs in the browser, built with [three.js](https://threejs.org).

Race for cash or cars through a city, mountains, beach town, desert, countryside and harbor. It has 12 cars to win and customise, live traffic, crashes, nitro, weapon packs, high-stakes missions, several camera views, and a choice of time of day and weather.

## Play

You need [Node.js](https://nodejs.org). There is nothing to install or build.

```bash
npm start
```

Then open http://localhost:8080. Opening `index.html` directly does not work, because browsers block game files loaded that way.

If it runs slowly, lower the quality in Settings.

## Play on a phone

The game installs to a phone's home screen and then plays full screen without a connection. It has to be opened from a web address first.

1. In the repository on GitHub, open **Settings > Pages** and set **Source** to **GitHub Actions**. This is needed once. Every push to `main` then publishes the game, and the address shows on that page.
2. Open that address on the phone.
   - iPhone: in Safari, tap **Share**, then **Add to Home Screen**.
   - Android: in Chrome, open the menu and choose **Install** or **Add to Home screen**.
3. Open the game from its icon while connected and leave it open until **Settings** in the game says it is saved. The download is about 40 MB.

New versions download in the background and start the next time the game is opened.

`npm run build` makes the same site in `_site/`, for any host that serves plain files over HTTPS.

## Saved progress

Your money, cars, upgrades and mission results save automatically in the browser you play in. Clearing that browser's site data erases them, and each browser or web address keeps its own save. On iPhone, the home-screen game also keeps a separate save from Safari.

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrows | Drive and steer |
| Space | Handbrake, drift |
| Shift | Nitro |
| F or Ctrl | Fire selected weapon |
| Q / E | Change weapon |
| T | Use turbo pack |
| C | Change view |
| V | Look back |
| R | Reset car |
| P or Esc | Pause |

Gamepads work too. On a touch screen, the gas is always on and buttons appear for everything else.

## Files

- `js/`: game code
- `assets/`: car models and textures
- `vendor/three/`: the three.js files the game uses
- `sw.js`, `manifest.webmanifest`, `icons/`: phone install and offline play
- `tools/build.mjs`: makes the site to publish
- `test/`: test scripts. `npm test` checks the tracks and simulates races. The browser tests also need Playwright.
- `tools/convert/`: scripts that prepared the car models. The original downloads are not included.

## Credits

Car models and ground photos come from other creators. See [CREDITS.txt](CREDITS.txt) for names, links and licences, and keep that file with any copy of the game.
