// Turns sticks, keys and dragging into flight, and seats you in the plane.
import * as THREE from 'three';
import { Flight } from './flight.js';

const dz = v => Math.abs(v) < .12 ? 0 : (v - Math.sign(v)*.12)/.88, clamp = THREE.MathUtils.clamp;
export class Player {
  constructor(renderer, scene, camera, sdf) {
    this.fl = new Flight(sdf); Object.assign(this, { renderer, camera, keys: {}, buttons: {}, on: {}, active: false, look: [0, -.04], input: { turn: 0, climb: 0, pace: 0 }, head: new THREE.Vector3(), place: true, hopReady: true, comfort: 0, snap: localStorage.getItem('amber.turn') === 'snap', level: localStorage.getItem('amber.bank') === 'level', idle: 0 });
    this.ship = new THREE.Group(); this.ship.rotation.order = 'YXZ'; this.seat = new THREE.Group(); this.ship.add(this.seat); this.seat.add(camera); scene.add(this.ship); camera.rotation.order = 'YXZ';
    this.hands = [0, 1].map(i => { const c = renderer.xr.getController(i), g = renderer.xr.getControllerGrip(i), h = renderer.xr.getHand(i), s = { ray: c, grip: g, hand: h, src: null, select: false, from: null }; this.seat.add(c, g, h);
      c.addEventListener('connected', e => { s.src = e.data; this.on.connected?.(s); }); c.addEventListener('disconnected', () => { s.src = null; s.select = false; }); c.addEventListener('selectstart', () => { s.select = true; s.from = null; }); c.addEventListener('selectend', () => { s.select = false; }); return s; });
    renderer.xr.addEventListener('sessionstart', () => { this.place = true; this.wait = 0; }); renderer.xr.addEventListener('sessionend', () => { this.seat.position.set(0,0,0); this.seat.rotation.set(0,0,0); this.look = [0, -.04]; });
    const el = renderer.domElement; let drag = null;
    addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey) return; this.keys[e.code] = true; const f = { KeyT: 'tour', KeyM: 'mute', KeyR: 'restart', KeyB: 'bankStyle' }[e.code]; if (f && this.active) this.on[f]?.(); if (e.code === 'Space') this.look = [0, -.04]; if (/^(Space|Arrow)/.test(e.code) && this.active) e.preventDefault(); });
    addEventListener('keyup', e => { this.keys[e.code] = false; }); addEventListener('blur', () => { this.keys = {}; });
    el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); this.looking = true; }); el.addEventListener('pointerup', () => { drag = null; this.looking = false; });
    el.addEventListener('pointermove', e => { if (!drag) return; this.look[0] = clamp(this.look[0] + (e.clientX-drag[0])*.0034, -2.8, 2.8); this.look[1] = clamp(this.look[1] + (e.clientY-drag[1])*.0034, -1.3, 1.3); drag = [e.clientX, e.clientY]; });
  }
  seatHead() { // bring the pilot's head to the eye point, facing the nose, wherever they are sitting or standing
    const c = this.camera, e = new THREE.Euler().setFromQuaternion(c.quaternion, 'YXZ'); this.seat.rotation.set(0, -e.y, 0); this.seat.position.copy(c.position).applyQuaternion(this.seat.quaternion).negate(); }
  update(dt) {
    const xr = this.renderer.xr.isPresenting, I = this.input, fl = this.fl; let turn = 0, climb = 0, pace = 0, hop = 0;
    if (xr) {
      if (this.place && this.camera.position.lengthSq() > 1e-6 && ++this.wait > 3) { this.seatHead(); this.place = false; } else if (this.place && ++this.idle > 90) { this.place = false; this.seatHead(); }
      for (const h of this.hands) if (h.src) { const left = h.src.handedness === 'left', gp = h.src.gamepad;
        if (h.src.hand) continue;                              // bare hands work the real stick and throttle: see hands.js
        const ax = gp?.axes || [], x = dz(ax[2] || 0), y = dz(ax[3] || 0);
        if (left) { turn += x; climb += y; } else { pace += -y + (gp?.buttons[0]?.value || 0); if (!this.snap) turn += x; else if (Math.abs(x) > .6 && this.hopReady) { hop = -Math.sign(x)*Math.PI/6; this.hopReady = false; } else if (Math.abs(x) < .3) this.hopReady = true; }
        for (const [b, name] of [[4, left ? 'mute' : 'tour'], [5, left ? 'restart' : 'reseat'], [3, left ? 'bankStyle' : 'turnStyle']]) { const k = (left ? 'l' : 'r')+b, p = !!gp?.buttons[b]?.pressed; if (p && !this.buttons[k]) this.on[name]?.(); this.buttons[k] = p; } }
      const q = this.fingers?.read(dt); if (q?.used) { turn += q.turn; climb += q.climb; pace += q.pace; }
    } else if (this.active) { const k = this.keys, a = (p, n) => (k[p] ? 1 : 0) - (k[n] ? 1 : 0); turn = clamp(a('KeyD','KeyA') + a('ArrowRight','ArrowLeft'), -1, 1); climb = clamp(a('KeyS','KeyW') + a('ArrowDown','ArrowUp'), -1, 1); pace = (k.ShiftLeft || k.ShiftRight ? 1 : 0) - (k.KeyC ? 1 : 0); }
    turn = clamp(turn, -1, 1); climb = clamp(climb, -1, 1); pace = clamp(pace, -1, 1); if (fl.auto && (Math.abs(turn) + Math.abs(climb) > .3 || hop)) { fl.auto = false; this.on.tourEnd?.(); }
    const e = Math.min(1, dt*6); I.turn += (turn-I.turn)*e; I.climb += (climb-I.climb)*e; I.pace += (pace-I.pace)*e; if (this.fingers?.held) { I.turn = turn; I.climb = climb; I.pace = pace; }
    if (this.active || fl.auto) fl.step(dt, { turn, climb, pace, hop });
    const s = this.ship, p = fl.p; s.position.set(p.x, p.y, p.z); s.rotation.set(fl.gamma*(this.level ? .12 : .42), fl.yaw, this.level ? 0 : fl.bank);
    if (!xr) { this.camera.position.set(0,0,0); this.camera.rotation.set(this.look[1], this.look[0], 0); }
    s.updateMatrixWorld(true); this.head.setFromMatrixPosition(this.camera.matrixWorld); this.comfort += (Math.min(1, Math.abs(fl.turn)*1.5 + Math.max(0, 18-fl.near)*.03)-this.comfort)*Math.min(1, dt*3); if (hop) this.comfort = 1;
  }
}
