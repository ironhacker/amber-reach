// Your hands: gloved, following every finger the headset tracks, or wrapped round the controllers. With bare hands you
// hold the real stick and throttle in the cockpit, and press the buttons with a fingertip.
import * as THREE from 'three';
import { material, PLAIN_LIGHT } from './shaders.js';
import { merge } from './scenery.js';
import { NEAR_DEPTH } from './cockpit.js';

const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'], PARTS = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'], clamp = THREE.MathUtils.clamp, ease = v => Math.abs(v) < .07 ? 0 : (v - Math.sign(v)*.07)/.93;
const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4();

async function loadHand(side) { // the hand is a small standard GLB: one skinned mesh, 25 joints named as in WebXR
  const res = await fetch(`assets/hands/${side}.glb`); if (!res.ok) throw Error(`Could not load the ${side} hand (HTTP ${res.status})`); const b = await res.arrayBuffer(), n = new DataView(b).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), base = 28 + n, T = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const get = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = N[a.type]*a.count; return new T[a.componentType](b.slice(base + (v.byteOffset||0) + (a.byteOffset||0), base + (v.byteOffset||0) + (a.byteOffset||0) + c*T[a.componentType].BYTES_PER_ELEMENT)); };
  const p = j.meshes[0].primitives[0], A = p.attributes, names = j.skins[0].joints.map(k => j.nodes[k].name), inv = get(j.skins[0].inverseBindMatrices), I = names.map((_, k) => M().fromArray(inv, k*16)), W = names.indexOf('wrist');
  const pos = [...get(A.POSITION)], nor = [...get(A.NORMAL)], jo = [...get(A.JOINTS_0)], we = [...get(A.WEIGHTS_0)], idx = [...get(p.indices)], kind = new Array(pos.length/3).fill(0);
  { // cuff and sleeve, fixed to the wrist
    const B = I[W].clone().invert(), Nm = new THREE.Matrix3().setFromMatrix4(B), v = V(), rings = [[-.004,.029,.022,0],[.004,.038,.031,1],[.016,.044,.037,1],[.030,.041,.034,1],[.034,.036,.030,2],[.07,.042,.036,2],[.13,.048,.043,2],[.20,.054,.050,2],[.26,.056,.053,2],[.265,.03,.03,2]], S = 16; let o = pos.length/3; rings.forEach(([z, w, h, k], r) => { for (let i = 0; i <= S; i++) { const a = i/S*6.28318, c = Math.cos(a), s = Math.sin(a), f = k === 1 ? 1 + .07*Math.sin(i*5.3 + r*2.1) : 1 + .025*Math.sin(z*90 + i); v.set(c*w*f, s*h*f, z).applyMatrix4(B); pos.push(v.x, v.y, v.z); v.set(c, s, 0).applyMatrix3(Nm).normalize(); nor.push(v.x, v.y, v.z); jo.push(W,0,0,0); we.push(1,0,0,0); kind.push(k); if (r && i) { const q = o + r*(S+1) + i; idx.push(q, q-1, q-S-2, q, q-S-2, q-S-1); } } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aJ', new THREE.Float32BufferAttribute(jo, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(we, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(idx);
  const at = Object.fromEntries(names.map((q, k) => [q, k])), bind = I.map(m => m.clone().invert()), chain = [...FINGERS.map(f => PARTS.map(q => at[`${f}-${q}`])), ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'].map(q => at[q])], local = names.map(() => M()); for (const c of chain) c.forEach((k, i) => local[k].copy(I[i ? c[i-1] : W]).multiply(bind[k]));
  return { g, names, at, I, W, chain, local, bind };
}

export async function buildHands(player, pit) {
  const models = await Promise.all(['left', 'right'].map(loadHand)), X = new THREE.Vector3(1,0,0), t1 = V(), t2 = V(), m1 = M(), m2 = M(), R = M(), toShip = v => v.applyMatrix4(player.seat.matrix), toSeat = v => v.applyMatrix4(m1.copy(player.seat.matrix).invert());
  const state = player.hands.map(h => ({ h, side: '', model: null, J: Array.from({ length: 25 }, M), pose: Array.from({ length: 25 }, M), grab: null, from: V(), palm: V(), ship: V(), off: V(), closed: false, fist: false, pinch: false, since: 9, open: 9, lost: 9, tilt: [0, 0], armed: false, seen: false, mesh: null }));
  const handle = merge([{ g: new THREE.CapsuleGeometry(.0165,.085,6,14).rotateX(Math.PI/2).translate(0,0,.012), color: [.17,.17,.18] }, { g: new THREE.CylinderGeometry(.021,.019,.016,20).rotateX(Math.PI/2).translate(0,-.004,-.050), color: [.24,.24,.25] }, { g: new THREE.SphereGeometry(.0085,10,8).translate(0,-.006,-.064), color: [.12,.12,.13] }]);   // what a gloved hand is holding when you use controllers
  for (const s of state) { const u = { uJ: { value: s.J } }; s.mesh = new THREE.Mesh(models[0].g, material({ side: THREE.DoubleSide, uniforms: { ...pit.light, ...u },
    vertex: NEAR_DEPTH + /* glsl */`uniform mat4 uJ[25]; attribute vec4 aJ, aW; attribute float aK; varying vec3 vW, vN, vB; varying float vK; void main() { mat4 m = uJ[int(aJ.x)]*aW.x + uJ[int(aJ.y)]*aW.y + uJ[int(aJ.z)]*aW.z + uJ[int(aJ.w)]*aW.w; vec4 w = modelMatrix*(m*vec4(position + normal*(aK < .5 ? .0014 : 0.), 1.)); vW = w.xyz; vN = mat3(modelMatrix)*(mat3(m)*normal); vB = position; vK = aK; gl_Position = nearClip(viewMatrix*w); }`,
    fragment: PLAIN_LIGHT + /* glsl */`uniform float uLit, uShade; varying vec3 vW, vN, vB; varying float vK; void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N,V) < 0.) N = -N; vec4 a = texture2D(uDetail, vB.xy*9. + vB.z*5.), b = texture2D(uDetail, vB.zy*34. + vB.x*21.); float wool = smoothstep(.5,.9,vK)*(1. - smoothstep(1.2,1.6,vK)), sleeve = smoothstep(1.4,1.8,vK); N = normalize(N + (b.rgb - .5)*mix(.35, 1.3, wool));
      vec3 A = mix(vec3(.20,.088,.036), vec3(.31,.15,.066), a.b)*(.72 + .5*b.b); A = mix(A, vec3(.80,.68,.50)*(.6 + .6*b.b), wool); A = mix(A, mix(vec3(.13,.095,.06), vec3(.20,.15,.095), a.b), sleeve);
      vec3 amb = mix(caveHaze(-V)*7. + vec3(.05), skyFill(N), uShade)*.72; float d = dot(N,uSun); vec3 c = A*(amb + uSunCol*uLit*(max(d,0.) + wool*.2)); vec3 H = normalize(V + uSun); c += uSunCol*uLit*pow(max(dot(N,H),0.), 34.)*.07*(1.-wool); c += amb*pow(1.-max(dot(N,V),0.),4.)*.10; gl_FragColor = vec4(finish(c),1.); }` })); s.mesh.frustumCulled = false; s.mesh.visible = false; player.seat.add(s.mesh);
    s.held = new THREE.Mesh(handle, pit.mat); s.held.matrixAutoUpdate = false; s.held.frustumCulled = false; s.held.visible = false; player.seat.add(s.held); }
  let lever = 0;
  const release = s => { s.grab = null; s.tilt = [0, 0]; }, near = (s, p, r) => s.ship.distanceTo(p) < r || (s.pinch && s.tipShip.distanceTo(p) < r*.8);
  const api = { state, get lever() { return lever; }, set lever(v) { lever = v; }, on: {}, get using() { return state.some(s => s.h.src?.hand); },
    // read the fingers: what are they holding, and where has it been moved to
    read(dt) {
      const out = { turn: 0, climb: 0, pace: lever, used: false }; for (const s of state) {
        if (!s.h.src?.hand) { if (s.grab) release(s); continue; } out.used = true; const j = s.h.hand.joints || {}, w = j.wrist; if (!w || !w.visible || s.h.hand.visible === false) { s.lost += dt; if (s.lost > .5) release(s); } else { s.lost = 0;
          const pos = n => j[n].position, reach = pos('middle-finger-phalanx-proximal').distanceTo(w.position) || .09; let curl = 0; for (const f of FINGERS.slice(1)) curl += pos(`${f}-tip`).distanceTo(w.position)/reach/3; const gap = pos('thumb-tip').distanceTo(pos('index-finger-tip')); s.curl = curl;
          s.fist = curl < (s.fist ? 1.45 : 1.22); s.pinch = gap < (s.pinch ? .036 : .019); const shut = s.fist || s.pinch; if (shut) { s.since = s.closed ? s.since + dt : 0; s.open = 0; } else s.open += dt; s.closed = shut;
          s.palm.lerpVectors(w.position, pos('middle-finger-phalanx-proximal'), .82).add(t1.set(0, -.032, 0).applyQuaternion(w.quaternion)); toShip(s.ship.copy(s.palm)); s.tipShip = toShip((s.tipShip || V()).copy(pos('index-finger-tip')).lerp(pos('thumb-tip'), .5)); s.finger = toShip((s.finger || V()).copy(pos('index-finger-tip')));
          if (!shut && s.open > .09 && s.grab) release(s);
          if (shut && !s.grab && s.since < .5) { const taken = k => state.some(o => o.grab === k); if (!taken('stick') && !taken('air') && near(s, pit.gripAt(t2), .115)) { s.grab = 'stick'; s.from.copy(s.ship); s.from.x -= pit.tilt[0]*.09; s.from.z -= pit.tilt[1]*.084; } else if (!taken('lever') && near(s, pit.leverAt(t2), .10)) { s.grab = 'lever'; s.from.copy(s.ship); s.from.z += lever*.065; }
            else if (s.pinch && !s.fist && s.since > .10 && !taken('stick') && !taken('air')) { t1.set(0, -1, 0).applyQuaternion(w.quaternion); t2.copy(player.camera.position).sub(w.position).normalize(); if (t1.dot(t2) < .55) { s.grab = 'air'; s.from.copy(s.ship); } } }   // a pinch with the palm towards your face belongs to the headset's own menu
          if (s.grab === 'stick') s.tilt = [clamp((s.ship.x-s.from.x)/.09, -1, 1), clamp((s.ship.z-s.from.z)/.084, -1, 1)]; else if (s.grab === 'air') s.tilt = [clamp((s.ship.x-s.from.x)/.14, -1, 1), clamp((s.ship.y-s.from.y)/.12, -1, 1)]; else if (s.grab === 'lever') { lever = clamp(-(s.ship.z-s.from.z)/.065, -1, 1); if (Math.abs(lever) < .10) lever = 0; }
          // buttons
          if (!shut) { const b = pit.touch(s.finger); if (!b || b.z > .030) s.armed = true; else if (b.z < .013 && s.armed) { s.armed = false; pit.press(b.i); api.on.press?.(b.name, s.h); } } else s.armed = false; }
        if (s.grab === 'stick' || s.grab === 'air') { out.turn += ease(s.tilt[0]); out.climb += ease(s.tilt[1]); } }
      out.pace = lever; api.held = state.some(s => s.grab === 'stick'); return out; },
    // place the gloves; a hand that holds something is drawn exactly on it
    draw(dt, xr) { for (const s of state) { const src = s.h.src, on = xr && !!src && (src.hand ? s.lost < .5 : !!src.gamepad && s.h.grip.visible !== false); s.mesh.visible = on; s.held.visible = on && !src.hand; if (!on) continue; if (!src.hand) { s.held.matrix.copy(s.h.grip.matrix); s.held.matrixWorldNeedsUpdate = true; } if (s.side !== src.handedness) { s.side = src.handedness; s.model = models[s.side === 'right' ? 1 : 0]; s.mesh.geometry = s.model.g; } const m = s.model, P = s.pose;
      if (src.hand) { const j = s.h.hand.joints; m.names.forEach((n, k) => { const q = j[n]; if (q?.visible) P[k].compose(q.position, q.quaternion, t1.set(1,1,1)); }); t2.set(0,0,0); if (s.grab === 'stick' || s.grab === 'lever') toSeat(s.grab === 'stick' ? pit.gripAt(t2) : pit.leverAt(t2)).sub(s.palm); s.off.lerp(t2, Math.min(1, dt*16)); }
      else { // fingers curled round the controller, moving with its trigger and grip
        const b = src.gamepad.buttons, tr = b[0]?.value || 0, sq = b[1]?.value || 0, th = b.slice ? (b.slice(3).some(q => q.touched || q.pressed) ? 1 : 0) : 0, sg = s.side === 'right' ? 1 : -1; s.c ??= [0,0,0]; [tr, sq, th].forEach((v, i) => { s.c[i] += (v - s.c[i])*Math.min(1, dt*18); });
        R.makeBasis(t1.set(0,0,sg), V().set(sg,0,0), V().set(0,1,0)); R.setPosition(sg*.032, .066, .030); R.premultiply(m2.makeRotationX(.42)); P[m.W].multiplyMatrices(s.h.grip.matrix, R); m.chain.forEach((c, f) => { let a = m.W; c.forEach((k, i) => { P[k].multiplyMatrices(P[a], m.local[k]); const v = f === 4 ? 0 : f === 0 ? .62 + s.c[0]*.34 : .90 + s.c[1]*.10, r = f === 4 ? [-.10, -.30 - s.c[2]*.20, -.35 - s.c[2]*.25][i] || 0 : i > 0 && i < 4 ? -[0, 1.05, 1.60, .85][i]*v : 0; if (r) P[k].multiply(m2.makeRotationAxis(X, r)); a = k; }); }); s.off.set(0,0,0); }
      R.makeTranslation(s.off.x, s.off.y, s.off.z); for (let k = 0; k < 25; k++) s.J[k].multiplyMatrices(R, P[k]).multiply(m.I[k]); } },
    reset() { lever = 0; state.forEach(release); } };
  return api;
}
