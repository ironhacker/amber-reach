// Enters VR on an emulated Quest 3 and Quest 2 (Meta's own emulator) and flies with the sticks. The clock is under the test's
// control: frames arrive exactly on the display's refresh, while performance.now() wobbles, as it does on a real headset.
import { readFileSync, mkdirSync } from 'node:fs';
import { serve, browser, watch, check, root } from './lib.mjs';

const iwer = readFileSync(root + 'node_modules/iwer/build/iwer.min.js', 'utf8'), shots = root + 'tests/shots/'; mkdirSync(shots, { recursive: true });
const DEVICES = { quest3: { key: 'metaQuest3', ua: 'Quest 3', level: 0, map: 4096, budget: { calls: 640, tris: 1.75e6 } }, quest2: { key: 'metaQuest2', ua: 'Quest 2', level: 2, map: 2048, budget: { calls: 420, tris: .75e6 } } };
const s = await serve(), b = await browser(), all = [];

async function run(name, D) {
  const say = (n, ok, note) => check(`${name}: ${n}`, ok, note), ctx = await b.newContext({ viewport: { width: 1280, height: 660 }, userAgent: `Mozilla/5.0 (X11; Linux x86_64; ${D.ua}) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/138.0.0.0 VR Safari/537.36` }), page = await ctx.newPage(), errors = watch(page);
  await page.addInitScript(iwer);
  await page.addInitScript(key => {
    const dev = window.__dev = new IWER.XRDevice(IWER[key]); dev.installRuntime({ forceInstall: true }); dev.stereoEnabled = true; dev.position.set(.3, 1.25, .2);
    const real = requestAnimationFrame.bind(window); let q = [], clock = 1000, n = 0; const T = window.__t = { hold: false, clock: () => clock };
    window.requestAnimationFrame = f => T.hold ? (q.push([++n, f]), n) : real(f); const stop = cancelAnimationFrame.bind(window); window.cancelAnimationFrame = i => { q = q.filter(e => e[0] !== i); stop(i); }; performance.now = () => clock + (T.hold ? Math.random()*9 : clock += .5);
    const P = XRSession.prototype, R = P.requestAnimationFrame; P.requestAnimationFrame = function (f) { return R.call(this, (_, frame) => f(clock, frame)); };
    const F = P.updateTargetFrameRate; P.updateTargetFrameRate = function (r) { T.rate = r; return F.call(this, r); };
    T.step = (count, each, beats = () => 1) => { for (let i = 0; i < count; i++) { clock += beats(i)*1000/72; const now = q; q = []; now.forEach(e => e[1](clock)); each?.(i); } };
    T.axes = (hand, x, y) => dev.controllers[hand].updateAxes('thumbstick', x, y);
    T.press = (hand, id) => { dev.controllers[hand].updateButtonValue(id, 1); T.step(3); dev.controllers[hand].updateButtonValue(id, 0); T.step(3); };
  }, D.key);
  await page.goto(s.url + '?fresh'); await page.waitForFunction(() => document.body.matches('.ready,.failed') && document.getElementById('vr').textContent === 'Enter VR', null, { timeout: 90000 });
  await page.evaluate(() => { const g = window.__game, r = g.renderer; __t.render = r.render.bind(r); r.render = (sc, c) => { if (r.xr.isPresenting) r.xr.updateCamera(c); }; __t.hold = true; });   // draw only when asked: software rendering is slow
  await page.click('#vr'); await page.waitForTimeout(400); await page.evaluate(() => __t.step(30));
  const first = await page.evaluate(() => { const g = __game, r = g.renderer, e = new g.camera.position.constructor().setFromMatrixPosition(g.camera.matrixWorld); return { xr: r.xr.isPresenting, level: g.level, lite: g.U.uLite.value, map: g.U.uGround.value.image.width, rate: __t.rate, off: e.distanceTo(g.fl.p), snap: g.player.snap, bank: !g.player.level, fov: r.xr.getFoveation() }; });
  say('enters VR', first.xr); say('starts at its own quality level', first.level === D.level && first.map === D.map, `level ${first.level}, ground map ${first.map}`); say('asks for 72 Hz', first.rate === 72); say('seats you in the cockpit', first.off < .06, `${(first.off*100).toFixed(1)} cm from the eye point`); say('smooth turning and banking are on by default', !first.snap && first.bank);

  const turn = await page.evaluate(() => { const g = __game, y = []; g.fl.p.y = 520; g.fl.p.x = 100; g.fl.p.z = 1500; __t.axes('right', 1, 0); __t.step(200); let a = g.fl.yaw; const w = v => Math.atan2(Math.sin(v), Math.cos(v)); __t.step(72, () => { y.push(w(g.fl.yaw-a)); a = g.fl.yaw; }); let two = 0; __t.step(1, () => { two = w(g.fl.yaw-a); }, () => 2); const bank = g.fl.bank; __t.axes('right', 0, 0); __t.step(200); return { lo: Math.min(...y.map(Math.abs)), hi: Math.max(...y.map(Math.abs)), sign: Math.sign(y[0]), two: Math.abs(two), bank, rest: Math.abs(g.fl.turn) }; });
  say('turning is even from frame to frame', turn.hi/turn.lo < 1.01 && turn.sign < 0, `${(turn.lo*72*57.3).toFixed(2)} to ${(turn.hi*72*57.3).toFixed(2)}°/s`); say('a missed refresh turns exactly twice as far', Math.abs(turn.two/turn.hi - 2) < .02, (turn.two/turn.hi).toFixed(3)); say('banks gently into the turn and levels out', turn.bank < -.15 && turn.bank > -.26 && turn.rest < .01, `${(turn.bank*57.3).toFixed(0)}°`);

  const c = await page.evaluate(() => { const g = __game, o = {}; let a = g.fl.yaw; __t.press('right', 'thumbstick'); o.snap = g.player.snap; a = g.fl.yaw; __t.axes('right', 1, 0); __t.step(20); o.hop = (a-g.fl.yaw)*57.3; __t.axes('right', 0, 0); __t.step(5); __t.press('right', 'thumbstick'); o.back = !g.player.snap; __t.press('left', 'thumbstick'); __t.axes('left', 1, 0); __t.step(100); o.level = Math.abs(g.player.ship.rotation.z); __t.axes('left', 0, 0); __t.press('left', 'thumbstick');
    __t.step(100); __t.axes('left', 0, 1); __t.step(120); o.up = g.fl.climb; __t.axes('left', 0, -1); __t.step(200); o.down = g.fl.climb; __t.axes('left', 0, 0); __t.axes('right', 0, -1); __t.step(300); o.fast = g.fl.speed; __t.axes('right', 0, 0); __t.press('right', 'a-button'); o.tour = g.fl.auto; __t.step(400); o.still = g.fl.auto; __t.axes('left', .8, 0); __t.step(20); o.yours = !g.fl.auto; __t.axes('left', 0, 0); return o; });
  say('right stick click switches to snap turns and back', c.snap && Math.abs(c.hop-30) < 3 && c.back, `${c.hop.toFixed(0)}°`); say('left stick click keeps the horizon level', c.level < .001); say('left stick climbs and dives', c.up > 3 && c.down < -5, `${c.up.toFixed(1)} and ${c.down.toFixed(1)} m/s`); say('right stick sets the speed', c.fast > 31, `${(c.fast*3.6).toFixed(0)} km/h`); say('A starts the tour, a stick takes over', c.tour && c.still && c.yours);

  const birds = await page.evaluate(() => { const g = __game; g.fl.reset(900); __t.press('right', 'a-button'); __t.step(72*12); const p = g.fl.p, d = g.birds.birds.map(b => b.p.distanceTo(g.player.head)); return { near: Math.min(...d), far: Math.max(...d) }; }); say('birds fly alongside', birds.near > 3 && birds.far < 45, `${birds.near.toFixed(0)} to ${birds.far.toFixed(0)} m`);

  const cost = [], at = [150, 1260, 2350, 3240, 4300, 5300, 6560, 7480, 8230, 9000, 9900]; for (const d of at) cost.push(await page.evaluate(d => { const g = __game; g.fl.reset(d); g.fl.auto = true; __t.step(40); g.renderer.info.autoReset = false; g.renderer.info.reset(); __t.render(g.scene, g.camera); return { d, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }; }, d));
  await page.evaluate(() => { __game.fl.reset(3180); __game.fl.auto = true; __t.step(60); __t.render(__game.scene, __game.camera); }); await page.screenshot({ path: `${shots}${name}-stair.png` });
  const top = k => cost.reduce((a, q) => q[k] > a[k] ? q : a), C = top('calls'), T = top('tris'); say('drawing stays within budget, both eyes', C.calls <= D.budget.calls && T.tris <= D.budget.tris, `most ${C.calls} calls at ${C.d} m, ${(T.tris/1e6).toFixed(2)}M triangles at ${T.d} m`);

  const lv = await page.evaluate(start => { const g = __game, o = {}; __t.step(72*12, null, i => i%40 ? 1 : 2); o.few = g.level; __t.step(72*8, null, i => i%8 ? 1 : 2); o.many = g.level; o.fps = g.fps; __t.step(72*60, null, i => i%4 ? 1 : 2); o.end = g.level; g.setLevel(start); return o; }, D.level);
  say('a few missed frames change nothing', lv.few === D.level); say('steady misses lower the detail, never past the last level', lv.many > D.level && lv.end === 4, `to ${lv.many}, then ${lv.end}`);
  say('no errors', !errors.length, errors.slice(0, 3).join(' | ')); await ctx.close();
}
await Promise.all(Object.entries(DEVICES).map(([n, D]) => run(n, D).catch(e => check(`${n}: finished`, false, e.message)))); await b.close(); s.close();
