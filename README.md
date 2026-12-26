# Amber Reach

A light-aircraft flight for Meta Quest 3 and Quest 2, at golden hour. It runs in the browser: **https://ironhacker.github.io/amber-reach/**

![The sea of clouds](docs/clouds.jpg)

One large loop to explore from inside the cockpit: a deep river canyon, giant waterfalls with mist and rainbows, a sea of clouds with peaks rising through it, floating islands, a glowing cave you can fly through, and a coast at sunset. There is no timer and no crashing. The plane slides gently away from rock and water, columns of warm air (look for turning gold dust and circling birds) lift you back up even with the engine off. Cranes come and go as they please, and three dragons keep to their own parts of the sky: gold above the clouds, crimson on the coast, jade over the canyon. Now and then one comes over for a look. Eight hidden places wait to be found. The scenic tour flies the whole loop in about seven and a half minutes.

## Controls

| | Headset | Keyboard |
|---|---|---|
| Turn, climb, dive | Left stick (pull back to climb) | WASD or arrows |
| Turn | Right stick left and right | |
| Engine | Right stick forward or right trigger; back to slow down | Shift, C to slow |
| Scenic tour | A (move a stick to take over) | T |
| Smooth or snap turning | Click the right stick | |
| Gentle banking or level horizon | Click the left stick | B |
| Sit straight again | B | Space looks ahead |
| Sound, start again | X, Y | M, R |

On a desktop, drag to look around.

**Bare hands.** Close either hand round the stick and move it to fly; let go and it centres. The blue lever on the left is the engine: forward for power, middle for a quiet glide, back to slow down, and it stays where you leave it. The four buttons under the instruments (tour, level horizon, seat, sound) work with a fingertip. You can also pinch in open air and move your hand, as if the stick were there. With controllers you see gloved hands that follow the trigger and grip.

**The plane.** With the engine off it is a glider at about 95 km/h. Full power takes it to about 220 km/h and climbs steeply. Pulling back firmly brings some engine in by itself unless you hold the throttle back.

## Running and changing it

There is no build step. `npm start` serves the folder at http://localhost:8080 (the VR button needs HTTPS or localhost).

- `src/world.js` holds the layout: river, cave, islands, peaks, tour, warm air, hidden places. **After changing the land, run `npm install` once and then `npm run bake`** (about two and a half minutes on four cores). It writes everything in `assets/`.
- The bake carves and erodes the land, meshes it at three levels of detail, and works out sun, shadow, sky and bounced light for every point, so none of that costs anything in the headset.
- `src/hands.js` draws the hands and reads the stick, engine lever and buttons. `src/dragonbrain.js` decides where the dragons go and `src/dragons.js` draws them.
- `src/flight.js`, `src/field.js` and `src/dragonbrain.js` do not use three.js, so the tests can fly without a browser.

## Quality levels

`LEVELS` in `src/main.js` lists five, best first. Quest 3 starts at `full`. Quest 2 and Quest Pro start at `medium`, with smaller ground maps, simpler rock and water shading, closer detail ranges and 85% render scale. If a headset misses more than 6% of refreshes over two seconds, it steps down one level until the next visit. The instrument panel shows the frame rate and level. Add `?q=0` to `?q=4` to the address to hold a level, or `?lite` to try the Quest 2 version on a desktop.

Movement advances by whole display refreshes on the headset's own frame clock, so turning stays even.

## Tests

`npm test` runs three sets. They need `npm install` and Playwright with Chromium.

- `tests/world.mjs` flies the baked world: two laps of the tour, hundreds of dives and head-on runs at rock, random wandering, every column of warm air, engine power, and half an hour with the dragons.
- `tests/desktop.mjs` plays it in a browser window: keys, mouse, tour, every hidden place, saving.
- `tests/quest.mjs` enters VR on an emulated Quest 3 and Quest 2 ([IWER](https://github.com/meta-quest/immersive-web-emulation-runtime)): sticks, buttons, bare hands on the cockpit controls, even turning, birds, dragons, quality levels, and drawing cost for both eyes.

`node tests/look.mjs <folder> [view]` saves pictures of the main views.

Built with [three.js](https://threejs.org) (MIT), included in `vendor/`. Hand models from [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles) (MIT), in `assets/hands/`.
