import * as THREE from 'three';
import { ZONES, CAVE, PEAKS } from './world.js';
import { U } from './shaders.js';
import { detailTexture, causticTexture } from './textures.js';
import { loadWorld, buildTerrain } from './terrain.js';
import { makeRelief, makeSDF, caveDepth } from './field.js';
import { buildWater, buildFalls } from './water.js';
import { buildSky, buildClouds } from './clouds.js';
import { buildForest, buildCave } from './scenery.js';
import { buildBirds } from './fauna.js';
import { buildDragons } from './dragons.js';
import { buildHands } from './hands.js';
import { buildFinds } from './finds.js';
import { buildMotes, buildThermals, buildVignette } from './effects.js';
import { buildCockpit } from './cockpit.js';
import { Player } from './player.js';
import * as audio from './audio.js';

// Quality levels, best first. Quest 3 starts at the top; Quest 2 and Pro start at the third. Anything that keeps missing frames steps down.
export const LEVELS = [
  { name: 'full',   fine: 1, lite: 0, tiles: [560, 1350], trees: [330, 1500], puffs: 1,   motes: 700, glass: true,  fov: .7 },
  { name: 'high',   fine: 0, lite: 0, tiles: [320, 900], trees: [180, 1200], puffs: 1,   motes: 500, glass: true,  fov: 1 },
  { name: 'medium', fine: 0, lite: 1, tiles: [120, 700],  trees: [80, 720],  puffs: .5,  motes: 300, glass: false, fov: 1 },
  { name: 'light',  fine: 0, lite: 1, tiles: [0, 480],    trees: [40, 560],   puffs: .3,  motes: 160, glass: false, fov: 1 },
  { name: 'least',  fine: 0, lite: 1, tiles: [0, 260],    trees: [0, 450],    puffs: .12, motes: 80,  glass: false, fov: 1 },
];
const $ = id => document.getElementById(id), params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0x3a2a2c); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // shaders finish their own colour
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); document.body.prepend(renderer.domElement);
const older = /Quest( 2| Pro)?[;)]/.test(navigator.userAgent) || params.has('lite'), first = older ? 2 : 0; let level = Math.min(LEVELS.length-1, Math.max(0, +(params.get('q') ?? first) || 0));   // Quest, Quest 2, Quest Pro
renderer.xr.setFramebufferScaleFactor(older ? .85 : 1);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 1, 16000);
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

async function main() {
  U.uDetail.value = detailTexture(); U.uCaust.value = causticTexture();
  const data = await loadWorld(p => { $('bar').style.transform = `scaleX(${p})`; }, older); await new Promise(r => setTimeout(r)); const relief = makeRelief(data), sdf = makeSDF(data);
  const land = buildTerrain(data, relief), forest = buildForest(data), cave = buildCave(data), water = buildWater(), falls = buildFalls(data), clouds = buildClouds(data), sky = buildSky(), birds = buildBirds(), finds = buildFinds(data, relief), motes = buildMotes(), warm = buildThermals(), pit = buildCockpit(), vig = buildVignette(), dragons = buildDragons(sdf); finds.place(sdf);
  scene.add(land.group, forest.group, cave, water, falls, clouds, sky, birds.group, dragons.group, finds.group, motes, warm); const player = new Player(renderer, scene, camera, sdf), fl = player.fl; player.ship.add(pit.group); camera.add(vig.mesh);
  const hands = player.fingers = await buildHands(player, pit); hands.on.press = (name, h) => { audio.tick(); player.on[{ tour: 'tour', level: 'bankStyle', seat: 'reseat', sound: 'mute' }[name]](); };

  let zone = -1, found = 0, started = false, titleT = -1, panelT = 0, birdT = 8, glow = 1, finale = 0, t = +(params.get('t') || 20); const total = finds.items.length; $('count').textContent = `0 of ${total} found`;
  try { for (const id of JSON.parse(localStorage.getItem('amber.found') || '[]')) { const it = finds.items.find(i => i.id === id); if (it && !params.has('fresh')) { it.found = true; found++; } } } catch { /* a damaged save just starts fresh */ }
  function say(big, small) { pit.say(big, small); titleT = 0; $('zone').textContent = big; $('line').textContent = small; $('caption').classList.add('show'); clearTimeout(say.h); say.h = setTimeout(() => $('caption').classList.remove('show'), 6500); }
  const hud = () => { $('alt').textContent = `${Math.round(fl.p.y)} m`; $('speed').textContent = `${Math.round(fl.speed*3.6)} km/h`; $('count').textContent = `${found} of ${total} found`; $('mode').textContent = fl.auto ? 'Scenic tour' : fl.lift > 1.5 ? 'Rising air' : ''; };
  const buzz = s => player.hands.forEach(h => h.src?.gamepad?.hapticActuators?.[0]?.pulse?.(s, 120));
  Object.assign(player.on, { tour: () => { fl.engage(!fl.auto); say(fl.auto ? 'Scenic tour' : 'You have control', fl.auto ? 'Sit back. Move a stick to take over' : 'Left stick to fly, right stick up for the engine'); hud(); }, tourEnd: () => { say('You have control', 'Press A to go back to the tour'); hud(); }, mute: audio.toggleMute, reseat: () => player.seatHead(), restart: () => { fl.auto = false; fl.reset(0); say('Back to the River Gate', 'The canyon opens ahead'); },
    turnStyle: () => { player.snap = !player.snap; localStorage.setItem('amber.turn', player.snap ? 'snap' : 'smooth'); say(player.snap ? 'Snap turning' : 'Smooth turning', 'Click the right stick to switch'); }, bankStyle: () => { player.level = !player.level; localStorage.setItem('amber.bank', player.level ? 'level' : 'bank'); say(player.level ? 'Level horizon' : 'Gentle banking', 'Click the left stick to switch'); } });
  function collect(it) { found++; localStorage.setItem('amber.found', JSON.stringify(finds.items.filter(i => i.found).map(i => i.id))); audio.chime(found-1); if (it.id === 'whale') audio.whale(); buzz(.6); say(it.name, it.line); hud(); if (found === total) setTimeout(() => { finale = 1; say('The Reach Remembers', 'You found every hidden place. The birds will follow you home'); audio.chime(7); }, 8000); }
  function zoneAt(p, c) { if (c > .25) return 5; let b = -1, m = 1; ZONES.forEach((z, i) => { if (!z.r) return; const d = Math.hypot(p.x-z.at[0], p.z-z.at[1])/z.r; if (i === 1 && p.y > relief.ground(p.x, p.z) + 330) return; if (i === 3 && p.y < 420) return; if (i === 4 && p.y < 380) return; if (d < m) { m = d; b = i; } }); return b; }
  let shown = false; player.on.connected = h => { if (h.src?.hand && !shown) { shown = true; setTimeout(() => { if (hands.using) say('Take the stick', 'Close your hand round it. The blue lever on your left is the engine'); }, 7000); } };
  function begin(tour) { started = player.active = true; document.body.classList.add('playing'); audio.startAudio(); if (fl.auto !== tour) fl.engage(tour); zone = -1; hud(); }

  // ---------- frame ----------
  const V = new THREE.Vector3(), rs = new THREE.Vector2(); let last = 0, seen = 0, missed = 0, span = 0, fps = 0, settle = 0, wasXR = false; const hidden = new Set((params.get('hide') || '').split(','));
  const stage = { land: land.group, forest: forest.group, cave, water, falls, clouds, birds: birds.group, dragons: dragons.group, finds: finds.group, pit: pit.group };
  function setLevel(n) { level = n; const L = LEVELS[n]; U.uFine.value = L.fine; U.uLite.value = L.lite; land.range.splice(0, 2, ...L.tiles); [forest.range.near, forest.range.far] = L.trees; clouds.userData.thin(L.puffs); motes.geometry.setDrawRange(0, L.motes); birds.thin(L.lite ? .4 : 1); pit.glass.visible = L.glass; renderer.xr.setFoveation(L.fov); }
  setLevel(level);
  function world(dt, all) { const h = player.head, c = caveDepth(h), inside = clouds.userData.inside(h); U.uTime.value = t; U.uHead.value.copy(h); U.uCave.value = c; U.uMurk.value += (inside*(1-c) - U.uMurk.value)*Math.min(1, dt*3); const ex = c*1.05 + (1-c)*.37; U.uExp.value += (ex-U.uExp.value)*(started ? Math.min(1, dt*1.1) : 1); glow += ((finale ? 1.6 : 1)-glow)*dt; U.uGlow.value = glow;
    land.update(h, c, all); forest.update(h, c, land.hidden); clouds.userData.sort(h); const out = c < .97; clouds.visible = falls.visible = out;  water.children.forEach(m => { m.visible = m === water.userData.cave ? h.distanceTo(V.set(-1150,300,-1150)) < 620 : out || m === water.userData.sea; }); cave.visible = h.x < -250 && h.x > -2350 && h.z < -500 && h.z > -1900; warm.visible = out;
    pit.light.uLit.value += ((c > .3 ? 0 : Math.max(0, Math.min(1, (h.y-relief.shadow(h.x,h.z)+9)/18)))*(1-U.uMurk.value*.8)-pit.light.uLit.value)*Math.min(1, dt*3); pit.light.uShade.value = 1-c*.97; for (const k in stage) if (hidden.has(k)) stage[k].visible = false; return c; }
  function frame(now) {
    // Move by whole display refreshes on the headset's own clock. Timing from when this code happens to run makes
    // uneven steps, which show up as judder when the whole view turns.
    const xr = renderer.xr.isPresenting, hz = xr ? renderer.xr.getSession()?.frameRate || 72 : 0; if (xr !== wasXR) { wasXR = xr; last = now; seen = missed = span = settle = 0; }
    let raw = Math.max(0, (now-last)/1000); last = now; const beats = xr ? Math.max(1, Math.round(raw*hz)) : 1; if (xr) raw = beats/hz; const dt = Math.min(raw, .05); t += dt; player.update(dt); const c = world(dt), h = player.head;
    birds.update(dt, t, fl, sdf, c); dragons.update(dt, fl, c, started); const got = finds.update(dt, t, h, c); if (got && started) collect(got); else if (got) { got.found = false; }
    if (started) { const z = zoneAt(h, c); if (z >= 0 && z !== zone) { zone = z; audio.setZone(z); say(ZONES[z].name, ZONES[z].line); } let w = 0; for (const f of data.head.falls) { const d = Math.hypot(f.base[0]-h.x, (f.base[1]+f.top[1])/2-h.y, f.base[2]-h.z); w += f.w/90*Math.exp(-d/210); } audio.fly(fl.speed, Math.min(1, w)*(1-c), c, dt); if ((birdT -= dt) < 0) { birdT = 9+Math.random()*16; if (c < .1 && (birds.mode === 'with' || Math.random() < .25)) audio.call(); }
      if ((panelT -= dt) < 0) { panelT = .22; const near = finds.items.filter(i => !i.found).map(i => ({ d: i.pos.distanceTo(h), i })).sort((a,b) => a.d-b.d)[0], hint = near && { d: near.d, a: Math.atan2(-(near.i.pos.x-h.x), -(near.i.pos.z-h.z)) }; if (hint) hint.a = -(hint.a-fl.yaw); pit.draw({ alt: fl.p.y, climb: fl.climb, speed: fl.speed, yaw: fl.yaw, zone: ZONES[Math.max(0,zone)].name, found, total, auto: fl.auto, hint, rate: xr ? `${fps ? `${fps} fps` : 'measuring'}, ${LEVELS[level].name}` : '' }); hud(); } }
    const I = player.input; pit.move(dt, { turn: fl.auto ? -fl.turn*2 : I.turn, climb: fl.auto ? fl.gamma*1.8 : I.climb, pace: xr && hands.using ? hands.lever : I.pace, power: fl.power, on: { tour: fl.auto, level: player.level, sound: !audio.isMuted() } }); audio.engine(started ? fl.power : 0); hands.draw(dt, xr);
    for (const { b } of dragons.list) { if (b.visit > 0 && !b.called) { b.called = true; if (started) audio.dragon(b.away); } else if (b.visit <= 0) b.called = false; if (b.fire >= 0 && !b.lit) { b.lit = true; if (started && c < .1) audio.dragon(b.away, true); } else if (b.fire < 0) b.lit = false; }
    if (titleT >= 0) { titleT += dt; const a = Math.min(1, titleT/1.2)*Math.min(1, Math.max(0, (6.5-titleT)/1.5)); pit.title.material.uniforms.uA.value = a; pit.title.visible = xr && a > 0; if (titleT > 6.5) titleT = -1; }
    vig.u.value = xr && !fl.auto ? player.comfort*.62 : 0; vig.mesh.visible = xr && vig.u.value > .05;
    renderer.getDrawingBufferSize(rs); const eye = xr ? renderer.xr.getCamera().cameras[0] : null; U.uPx.value = eye ? eye.viewport.w*.5*eye.projectionMatrix.elements[5] : rs.y*.5*camera.projectionMatrix.elements[5];
    // two seconds at a time: if more than 6% of refreshes were missed, drop one level until the next visit; one long stall counts as at most 3
    if (xr && started && raw < .5 && (settle += raw) > 4) { seen++; missed += Math.min(3, beats-1); span += raw; if (span > 2) { fps = Math.round(seen/span); if (missed/(seen+missed) > .06 && level < LEVELS.length-1 && !params.has('q')) { setLevel(level+1); settle = 2.5; } seen = missed = span = 0; } }
    renderer.render(scene, camera);
  }
  fl.engage(true);
  if (params.has('pos')) { fl.auto = false; Object.assign(fl.p, Object.fromEntries(params.get('pos').split(',').map((v, i) => ['xyz'[i], +v]))); fl.yaw = (+params.get('yaw') || 0)*Math.PI/180; player.look = (params.get('look') || '0,-2').split(',').map(v => v*Math.PI/180); }
  if (params.has('d')) { fl.reset(+params.get('d')); fl.auto = true; }
  world(1, true); renderer.compile(scene, camera); if (!params.has('still')) renderer.setAnimationLoop(frame); document.body.classList.add('ready');

  $('fly').onclick = () => { begin(false); fl.reset(0); say('The River Gate', 'Fly up the canyon, or press T for the tour'); zone = 0; }; $('tour').onclick = () => { begin(true); };
  const vr = $('vr'), ok = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false); if (ok) { vr.disabled = false; vr.textContent = 'Enter VR'; } else { vr.hidden = true; $('novr').hidden = false; }
  vr.onclick = async () => { try { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] }); fl.auto = false; fl.reset(0); hands.reset(); begin(false); s.addEventListener('end', () => { document.body.classList.remove('playing'); fl.engage(true); player.active = false; }); await renderer.xr.setSession(s); if (s.supportedFrameRates?.includes?.(72)) await s.updateTargetFrameRate(72).catch(() => {}); } catch (e) { $('error').textContent = `VR could not start: ${e.message}`; } };
  // used by the tests: draw one exact view and report what it cost
  window.__game = { hands, dragons, pit, land, player, fl, finds, U, renderer, scene, camera, birds, begin, collect, world, frame, sdf, relief, caveDepth, get zone() { return zone; }, get found() { return found; }, get level() { return level; }, get fps() { return fps; }, setLevel, older, LEVELS,
    shot({ pos, yaw = 0, look = [0,-3], bank = 0, time, d }) { if (d !== undefined) { fl.reset(d); const a = fl.tour.at(d-6), b = fl.tour.at(d+22), e = fl.tour.at(d+50), w = q => Math.atan2(Math.sin(q), Math.cos(q)); fl.bank = Math.max(-.24, Math.min(.24, w(Math.atan2(-(e[0]-b[0]),-(e[2]-b[2]))-Math.atan2(-(b[0]-a[0]),-(b[2]-a[2])))*.55)); fl.gamma = Math.atan2(b[1]-a[1], Math.hypot(b[0]-a[0], b[2]-a[2])); } else { [fl.p.x, fl.p.y, fl.p.z] = pos; fl.yaw = yaw*Math.PI/180; fl.bank = bank; fl.gamma = 0; } player.look = look.map(v => v*Math.PI/180); if (time) t = time; player.active = false; const auto = fl.auto; fl.auto = false; player.update(0); for (let i = 0; i < 12; i++) { world(1, true); birds.update(.05, t, fl, sdf, caveDepth(player.head)); dragons.update(0, null, caveDepth(player.head), false); } pit.move(1, { turn: 0, climb: 0, pace: 0, power: fl.power }); pit.draw({ alt: fl.p.y, climb: 2.4, speed: fl.speed, yaw: fl.yaw, zone: ZONES[Math.max(0, zoneAt(player.head, caveDepth(player.head)))].name, found: 3, total, auto: true, hint: { d: 640, a: .8 } }); finds.update(0, t, player.head, caveDepth(player.head)); renderer.info.reset(); renderer.render(scene, camera); fl.auto = auto; return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; } };
}
main().catch(e => { console.error(e); $('error').textContent = e.message; document.body.classList.add('failed'); });
