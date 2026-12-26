// Flies the baked world without a browser: the whole tour, straight at things, and at random. Run after every bake.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { makeSDF, makeRelief, caveDepth } from '../src/field.js';
import { Flight, MAX_BANK, MAX_TURN } from '../src/flight.js';
import { Dragon, HOMES } from '../src/dragonbrain.js';
import { FINDS, THERMALS, BOUNDS, rng } from '../src/world.js';
import { check } from './lib.mjs';

const raw = gunzipSync(readFileSync(new URL('../assets/world.dat', import.meta.url))), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
const data = { head, view: (T, at, n) => new T(buf, 4 + len + at, n) }; head.reliefData = data.view(Int16Array, head.relief.at, head.relief.n ** 2 * 2);
const sdf = makeSDF(data), relief = makeRelief(data), dt = 1/72, bad = f => ![f.p.x, f.p.y, f.p.z, f.yaw, f.speed].every(Number.isFinite), R = rng(5);

{ // the scenic tour, twice round, from a standing start
  const f = new Flight(sdf); f.reset(0); f.engage(true); let low = 1e9, at = 0, off = 0, bank = 0, turn = 0, cave = 0, t = 0, jerk = 0, last = 0; const seen = new Set();
  while (f.u < f.tour.length * 2 && t < 2400) { f.step(dt, {}); t += dt; const d = f.distance(f.p.x, f.p.y, f.p.z), q = f.tour.at(f.u); if (d < low) { low = d; at = f.u; } off = Math.max(off, Math.hypot(q[0]-f.p.x, q[1]-f.p.y, q[2]-f.p.z)); bank = Math.max(bank, Math.abs(f.bank)); turn = Math.max(turn, Math.abs(f.turn)); jerk = Math.max(jerk, Math.abs(f.turn - last) / dt); last = f.turn; cave = Math.max(cave, caveDepth(f.p)); FINDS.forEach(k => { if (Math.hypot(k.at[0]-f.p.x, k.at[1]-f.p.y, k.at[2]-f.p.z) < 700) seen.add(k.id); }); }
  check('tour goes round twice', f.u >= f.tour.length * 2, `${(t/120).toFixed(1)} minutes a lap`); check('tour stays clear of rock and water', low > 11, `closest ${low.toFixed(1)} m at ${at % f.tour.length | 0} m`); check('tour holds its line', off < 40, `furthest off ${off.toFixed(1)} m`);
  check('tour banks and turns gently', bank <= MAX_BANK + .001 && turn <= MAX_TURN && jerk < 1.2, `bank ${(bank*57.3).toFixed(0)}°, turn ${(turn*57.3).toFixed(0)}°/s`); check('tour goes through the cave', cave > .99); check('tour passes near the finds', seen.size >= 6, [...seen].join(' ')); }

{ // no crashing: dive at the ground and fly at walls from all over the map, holding the stick
  let low = 1e9, stuck = 0, nan = 0, runs = 0; const where = [];
  for (let k = 0; k < 240; k++) { const f = new Flight(sdf); f.reset(R() * f.tour.length); f.yaw = R() * 6.283; const climb = k % 3 ? -1 : 0, pace = k % 2, turn = k % 4 === 3 ? (R() < .5 ? -1 : 1) : 0; let a = null; runs++;
    for (let i = 0; i < 72 * 40; i++) { f.step(dt, { climb, pace, turn }); if (i % 6 === 0) low = Math.min(low, sdf.f(f.p.x, f.p.y, f.p.z)); if (i === 72 * 32) a = { ...f.p }; } if (bad(f)) nan++; if (!turn && Math.hypot(f.p.x-a.x, f.p.y-a.y, f.p.z-a.z) < 45) { stuck++; where.push(Object.values(f.p).map(Math.round).join()); } }
  check('never goes into rock', low > 2, `closest ${low.toFixed(1)} m over ${runs} flights`); check('never gets stuck', stuck === 0, stuck ? `${stuck}: ${where.slice(0, 5).join(' | ')}` : ''); check('numbers stay sane', nan === 0); }

{ // wandering at random never leaves the world, and never jolts
  let far = 0, high = 0, jolt = 0, low = 1e9; for (let k = 0; k < 12; k++) { const f = new Flight(sdf); f.reset(R() * f.tour.length); let I = {}, q = { ...f.p }, v = null; for (let i = 0; i < 72 * 300; i++) { if (i % 200 === 0) I = { turn: R()*2-1, climb: R()*2-1, pace: R()*2-1 }; f.step(dt, I); const w = { x: (f.p.x-q.x)/dt, y: (f.p.y-q.y)/dt, z: (f.p.z-q.z)/dt }; if (v) jolt = Math.max(jolt, Math.hypot(w.x-v.x, w.y-v.y, w.z-v.z)); v = w; q = { ...f.p }; far = Math.max(far, Math.hypot(f.p.x, f.p.z)); high = Math.max(high, f.p.y); low = Math.min(low, f.distance(f.p.x, f.p.y, f.p.z)); } }
  check('stays inside the world', far < BOUNDS + 220 && high < 1000, `out to ${far | 0} m, up to ${high | 0} m`); check('slides rather than bumps', jolt < 9, `largest change in one frame ${jolt.toFixed(1)} m/s`); check('keeps off the ground while wandering', low > 2, `${low.toFixed(1)} m`); }

{ // warm air carries you up, and pulling back without it does not climb for ever
  const got = THERMALS.map(([x, z, r, lo, hi]) => { const f = new Flight(sdf); f.p = { x: x + r * .3, y: Math.max(lo, relief.ground(x, z) + 40), z }; f.speed = 22; const y = f.p.y; for (let i = 0; i < 72 * 60; i++) f.step(dt, { turn: .9, pace: -.5 }); return f.p.y - y; });
  check('every column of warm air lifts', got.every(v => v > 40), got.map(v => `+${v | 0}`).join(' ')); const f = new Flight(sdf); f.p = { x: 2100, y: 600, z: 1900 }; let top = 0; for (let i = 0; i < 72 * 120; i++) { f.step(dt, { climb: 1, pace: -.3 }); top = Math.max(top, f.p.y); } check('climbing without the engine slows it to a crawl', f.speed < 24 && top < 1040, `${f.speed.toFixed(1)} m/s, peaked at ${top | 0} m`); }

{ // the engine: quick to gather speed, a strong climb, and still held in by the walls at full power
  const run = (I, n) => { const f = new Flight(sdf); f.p = { x: 2000, y: 330, z: 1500 }; f.yaw = 2.4; let up = 0; const y = f.p.y; for (let i = 0; i < n*72; i++) { f.step(dt, I); up = Math.max(up, f.climb); } return { v: f.speed, up, rose: f.p.y - y }; }, go = run({ pace: 1 }, 4), glide = run({ climb: 1, pace: -.3 }, 12), full = run({ climb: 1, pace: 1 }, 12), pull = run({ climb: 1 }, 12);
  check('full power gathers speed fast', go.v > 50, `${(go.v*3.6).toFixed(0)} km/h after 4 s, from 94`); check('climbs far harder with the engine', full.rose > glide.rose * 2 && full.up > 18 && pull.rose > glide.rose * 1.3, `in 12 s: +${glide.rose | 0} m gliding, +${pull.rose | 0} m pulling back, +${full.rose | 0} m at full power (${full.up.toFixed(0)} m/s)`);
  let low = 1e9; for (let k = 0; k < 120; k++) { const f = new Flight(sdf); f.reset(R() * f.tour.length); f.yaw = R() * 6.283; let turn = 0; for (let i = 0; i < 72 * 40; i++) { if (i % 150 === 0) turn = R()*2 - 1; f.step(dt, { pace: 1, turn, climb: k % 2 ? -.6 : 0 }); if (i % 3 === 0) low = Math.min(low, sdf.f(f.p.x, f.p.y, f.p.z)); } } check('full power never reaches rock', low > 2, `closest ${low.toFixed(1)} m`); }

{ // dragons: half an hour beside the tour
  const f = new Flight(sdf), D = HOMES.map((h, k) => new Dragon(h, sdf, R, k)), low = D.map(() => 1e9), near = D.map(() => 1e9), seen = D.map(() => 0), was = D.map(() => 0); let burnt = 0, odd = 0; f.reset(0); f.engage(true);
  for (let i = 0; i < 60*36*30; i++) { f.step(1/36, {}); const you = caveDepth(f.p) < .05 ? f : null; D.forEach((d, k) => { d.step(1/36, you); if (i % 3 === 0) low[k] = Math.min(low[k], sdf.f(...d.p)); const q = Math.hypot(d.p[0]-f.p.x, d.p[1]-f.p.y, d.p[2]-f.p.z); near[k] = Math.min(near[k], q); if (d.visit > 0 && !was[k]) seen[k]++; was[k] = d.visit > 0; if (d.fire > .2 && d.fire < 1.7 && q < 28) { const g = d.dir(); if ((g[0]*(f.p.x-d.p[0]) + g[1]*(f.p.y-d.p[1]) + g[2]*(f.p.z-d.p[2]))/q > .9) burnt++; } if (!d.p.every(Number.isFinite)) odd++; }); }
  check('dragons keep clear of rock', Math.min(...low) > 9 && !odd, low.map(v => v.toFixed(0)).join(', ') + ' m'); check('dragons come to look, but not too close', seen.every(n => n >= 1 && n < 16) && Math.min(...near) > 14, `${seen.join(', ')} visits; nearest ${near.map(v => v.toFixed(0)).join(', ')} m`); check('dragons never breathe fire at you', burnt === 0); }

{ // same flight at different frame rates ends in nearly the same place
  const fly = h => { const f = new Flight(sdf); f.reset(150); for (let i = 0; i < 20 / h; i++) f.step(h, { turn: .35, climb: .2 }); return f; }, a = fly(1/72), b = fly(1/36), c = fly(1/120); check('flies the same at any frame rate', Math.hypot(a.p.x-b.p.x, a.p.y-b.p.y, a.p.z-b.p.z) < 14 && Math.hypot(a.p.x-c.p.x, a.p.y-c.p.y, a.p.z-c.p.z) < 14, `36 vs 72 fps: ${Math.hypot(a.p.x-b.p.x, a.p.y-b.p.y, a.p.z-b.p.z).toFixed(1)} m after 20 s`); }
