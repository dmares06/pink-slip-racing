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

## Saved progress

Your money, cars, upgrades and mission results save automatically in the browser you play in. Clearing that browser's site data erases them, and each browser or web address keeps its own save.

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

Gamepads and touch controls are also supported.

## Files

- `js/`: game code
- `assets/`: car models and textures
- `vendor/three/`: the three.js files the game uses
- `test/`: test scripts. `npm test` checks the tracks and simulates races. The browser tests also need Playwright.
- `tools/convert/`: scripts that prepared the car models. The original downloads are not included.

## Credits

Car models and ground photos come from other creators. See [CREDITS.txt](CREDITS.txt) for names, links and licences, and keep that file with any copy of the game.
