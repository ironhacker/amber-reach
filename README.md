# Amber Reach

A quiet glider flight for Meta Quest 3 and Quest 2, at golden hour. It runs in the browser: **https://ironhacker.github.io/amber-reach/**

![The sea of clouds](docs/clouds.jpg)

One large loop to explore from inside the cockpit: a deep river canyon, giant waterfalls with mist and rainbows, a sea of clouds with peaks rising through it, floating islands, a glowing cave you can fly through, and a coast at sunset. There is no timer and no crashing. The glider slides gently away from rock and water, columns of warm air (look for turning gold dust and circling birds) lift you back up, and cranes fly alongside. Eight hidden places wait to be found. The scenic tour flies the whole loop in about seven and a half minutes.

## Controls

| | Headset | Keyboard |
|---|---|---|
| Turn, climb, dive | Left stick (pull back to climb) | WASD or arrows |
| Turn | Right stick left and right | |
| Speed | Right stick forward and back | Shift faster, C slower |
| Scenic tour | A (move a stick to take over) | T |
| Smooth or snap turning | Click the right stick | |
| Gentle banking or level horizon | Click the left stick | B |
| Sit straight again | B | Space looks ahead |
| Sound, start again | X, Y | M, R |

With bare hands, pinch and move your hand like a stick. On a desktop, drag to look around.

## Running and changing it

There is no build step. `npm start` serves the folder at http://localhost:8080 (the VR button needs HTTPS or localhost).

- `src/world.js` holds the layout: river, cave, islands, peaks, tour, warm air, hidden places. **After changing the land, run `npm install` once and then `npm run bake`** (about two and a half minutes on four cores). It writes everything in `assets/`.
- The bake carves and erodes the land, meshes it at three levels of detail, and works out sun, shadow, sky and bounced light for every point, so none of that costs anything in the headset.
- `src/flight.js` and `src/field.js` are the flight model and do not use three.js, so the tests can fly without a browser.

## Quality levels

`LEVELS` in `src/main.js` lists five, best first. Quest 3 starts at `full`. Quest 2 and Quest Pro start at `medium`, with smaller ground maps, simpler rock and water shading, closer detail ranges and 85% render scale. If a headset misses more than 6% of refreshes over two seconds, it steps down one level until the next visit. The instrument panel shows the frame rate and level. Add `?q=0` to `?q=4` to the address to hold a level, or `?lite` to try the Quest 2 version on a desktop.

Movement advances by whole display refreshes on the headset's own frame clock, so turning stays even.

## Tests

`npm test` runs three sets. They need `npm install` and Playwright with Chromium.

- `tests/world.mjs` flies the baked world: two laps of the tour, hundreds of dives and head-on runs at rock, random wandering, every column of warm air.
- `tests/desktop.mjs` plays it in a browser window: keys, mouse, tour, every hidden place, saving.
- `tests/quest.mjs` enters VR on an emulated Quest 3 and Quest 2 ([IWER](https://github.com/meta-quest/immersive-web-emulation-runtime)): sticks, buttons, even turning, birds, quality levels, and drawing cost for both eyes.

`node tests/look.mjs <folder> [view]` saves pictures of the main views.

Built with [three.js](https://threejs.org) (MIT), included in `vendor/`.
