// The sea, the river, the lakes, and everything that falls.
import * as THREE from 'three';
import { RIVER, LAKES, CAVE_LAKE, FINDS, rng, spline } from './world.js';
import { U, ADD, material } from './shaders.js';

const WATER = /* glsl */`
varying vec3 vW; varying vec4 vF; varying vec2 vS;                       // vF = flow direction, rapids, across
vec3 ripples(vec2 q, float t, vec2 fl, float big) {
  vec2 a = texture2D(uDetail, q*.031*big - fl*t*.10 + vec2(t*.011,t*.007)*(1.-abs(fl.x))).rg, b = texture2D(uDetail, q*.0123*big + .4 - fl*t*.045 - vec2(t*.006,-t*.005)*(1.-abs(fl.x))).gr, c = texture2D(uDetail, q*.094*big - fl*t*.27 + vec2(-t*.03,t*.024)).rg;
  return vec3(a + b + c*.8 - 1.4, 0.);
}
`;
export function buildWater() {
  const group = new THREE.Group(), vertex = follow => WATER + /* glsl */`attribute vec4 aFlow; attribute vec2 aStream; void main() { vec4 w = ${follow ? 'vec4(position.x + uHead.x, 0., position.z + uHead.z, 1.)' : 'modelMatrix*vec4(position,1.)'}; vW = w.xyz; vF = ${follow ? 'vec4(0.)' : 'aFlow'}; vS = ${follow ? 'vec2(0.)' : 'aStream'}; gl_Position = projectionMatrix*viewMatrix*w; }`;
  const shade = (kind) => WATER + /* glsl */`
    void main() {
      vec3 v = vW - cameraPosition; float dist = length(v); vec3 V = v/dist; vec2 fl = vF.xy; float outside = smoothstep(${(2540).toFixed(1)}, 2560., max(abs(vW.x), abs(vW.z)));
      vec2 rl = relief(vW.xz); float depth = vW.y - rl.x; ${kind === 'lake' ? 'if (depth > 14.) discard;' : ''} ${kind === 'cave' ? 'depth = 14.;' : 'depth = mix(depth, 40., outside);'}
      float far = smoothstep(60., 2600., dist); vec2 rp = ripples(vW.xz, uTime, fl, ${kind === 'sea' ? '1.' : '1.6'}).xy;
      ${kind === 'sea' ? 'rp += (texture2D(uDetail, vW.xz*.0021 + uTime*vec2(.0021,.0013)).rg - .5)*1.1;' : ''}
      vec3 N = normalize(vec3(rp.x*${kind === 'sea' ? '.20' : kind === 'cave' ? '.035' : '.10'}*(1. + vF.z*1.6), 1., rp.y*${kind === 'sea' ? '.20' : kind === 'cave' ? '.035' : '.10'}*(1. + vF.z*1.6)));
      float s = ${kind === 'cave' ? '0.' : 'smoothstep(-6., 6., vW.y + 2. - rl.y)'}; s = mix(s, 1., outside);
      vec3 R = reflect(V, N); R.y = abs(R.y); float F = .02 + .98*pow(1. - max(dot(-V,N),0.), 5.); F = mix(F, min(F,.72), far);
      ${kind === 'cave' ? 'vec3 env = mix(vec3(.05,.16,.17), vec3(.62,.30,.09), smoothstep(-.2,.7, sin(vW.x*.05 + R.x*4.)*cos(vW.z*.05 + R.z*4.)))*(.35 + .9*texture2D(uDetail, vW.xz*.011 + R.xz*.35).b);' : /* glsl */`
      vec3 env = skyLod(normalize(vec3(R.x, R.y + .02, R.z)), 3.5);
      if (uLite < .5${kind === 'sea' ? ' && dist < 1700.' : ''}) { float hit = 0.; vec3 land = vec3(0.); for (int i = 0; i < 3; i++) { float t = i == 0 ? 26. : i == 1 ? 80. : 210.; vec3 p = vW + normalize(R)*t; float h = relief(p.xz).x; if (hit < .5 && h > p.y) { hit = 1.; vec2 uv = mapUV(p.xz); vec3 g = textureLod(uGround, uv, 2.).rgb; land = g*g*(vec3(.85,.80,.85) + uSunCol*.62*smoothstep(-10., 10., p.y - relief(p.xz).y)); } } env = mix(env, land, hit); }`}
      // body of the water: sea bed through the shallows, then green, then blue
      vec3 lightIn = vec3(.55,.66,.90) + uSunCol*.30*s; vec3 bed = texture2D(uGround, mapUV(vW.xz) + rp*.0004).rgb; bed *= bed;
      vec3 shallow = ${kind === 'river' ? 'vec3(.045,.17,.135)' : 'vec3(.030,.20,.19)'}, deep = ${kind === 'river' ? 'vec3(.012,.075,.068)' : 'vec3(.006,.046,.072)'}; float dk = max(depth, 0.);
      vec3 body = bed*exp(-dk*vec3(.55,.20,.24)) + mix(shallow, deep, 1. - exp(-dk*.16))*(1. - exp(-dk*.42)); body *= lightIn;
      ${kind === 'cave' ? 'body = vec3(.012,.24,.23)*(.5 + .8*pow(texture2D(uDetail, vW.xz*.007 - uTime*.002).b, 2.))*uGlow;' : ''}
      vec3 c = mix(body, env, F);
      ${kind === 'cave' ? '' : /* glsl */`vec3 Hh = normalize(uSun - V); float nh = max(dot(N,Hh),0.); c += uSunCol*s*(pow(nh, 950.)*9. + pow(nh, 150.)*.62 + pow(nh, 26.)*.055)*smoothstep(-.02,.1,uSun.y);`}
      // foam: along the shore, over rapids, below the falls
      float n = texture2D(uDetail, vW.xz*.045 - fl*uTime*.16).b, n2 = texture2D(uDetail, vW.xz*.017 - fl*uTime*.08 + .3).b, foam = 0.;
      ${kind === 'sea' ? `float band = sin(depth*1.15 + uTime*.75 + n2*7.)*.5 + .5; foam = smoothstep(4.6,.2,depth)*smoothstep(.35,.95, band*.7 + n*.55) + smoothstep(1.3,.0,depth)*.6; foam += smoothstep(.70,.86, n*.45 + n2*.62)*.10*(1.-far);` : kind === 'cave' ? '' : 'foam = smoothstep(2.2,.1,depth)*smoothstep(.40,.7,n)*.6 ; { float p = texture2D(uDetail, vec2(vS.x*.0065 + uTime*.030, vS.y*.050)).b, q = texture2D(uDetail, vec2(vS.x*.017 + uTime*.071, vS.y*.021 + .4)).b; foam += vF.z*smoothstep(.80 - vF.z*.38, 1.12 - vF.z*.30, p*.72 + q*.55)*smoothstep(1.0,.7,abs(vF.w))*.85; }'}
      c = mix(c, vec3(.80,.82,.86)*(vec3(.55,.62,.75) + uSunCol*.40*s), clamp(foam,0.,1.)*.9);
      gl_FragColor = vec4(finish(air(c, vW, ${kind === 'cave' ? '1.' : '0.'})), 1.);
    }`;
  { const g = new THREE.BufferGeometry(), p = [], idx = [], A = 72, R = 34; for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) { const q = r ? 12 * Math.pow(1.228, r) : 0; p.push(Math.cos(a/A*6.28318)*q, 0, Math.sin(a/A*6.28318)*q); } for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const b = (a+1)%A, i = r*A+a, j = r*A+b; idx.push(i, j, i+A, j, j+A, i+A); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, material({ vertex: vertex(true), fragment: shade('sea') })); m.frustumCulled = false; m.renderOrder = 2; group.add(m); group.userData.sea = m; }
  const flat = (geo, y, kind) => { const n = geo.attributes.position.count; if (!geo.attributes.aStream) { const q = geo.attributes.position, s = new Float32Array(n*2); for (let i = 0; i < n; i++) { s[i*2] = q.getX(i); s[i*2+1] = q.getZ(i); } geo.setAttribute('aStream', new THREE.BufferAttribute(s, 2)); } if (!geo.attributes.aFlow) geo.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(n*4), 4)); const m = new THREE.Mesh(geo, material({ vertex: vertex(false), fragment: shade(kind), side: THREE.DoubleSide })); m.renderOrder = 2; group.add(m); return m; };
  { const P = spline(RIVER, 10).filter(p => p[0] > -1600), pos = [], fl = [], st = [], idx = [], X = 6; let along = 0; P.forEach((p, i) => { if (i) along += Math.hypot(p[0]-P[i-1][0], p[1]-P[i-1][1]); const a = P[Math.max(0,i-1)], b = P[Math.min(P.length-1,i+1)], dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx,dz), tx = dx/l, tz = dz/l, w = p[3]*1.12 + 8, rap = Math.max(0, Math.sin(i*.37)*Math.sin(i*.173 + 1))*.75, end = Math.min(1, Math.max(0, (p[0]-1440)/110)); for (let k = 0; k <= X; k++) { const u = k/X*2-1; pos.push(p[0]-tz*u*w, p[2]+.12, p[1]+tx*u*w); fl.push(-tx, -tz, Math.max(rap, end*.85), u); st.push(along, u*w); } if (i) for (let k = 0; k < X; k++) { const o = (i-1)*(X+1)+k; idx.push(o, o+1, o+X+1, o+1, o+X+2, o+X+1); } });
    { const p = P.at(-1), o = pos.length/3; pos.push(p[0]+10, p[2]+.12, p[1]); fl.push(-1,0,.8,0); st.push(along+10, 0); for (let k = 0; k <= 24; k++) { const a = -1.9 + k/24*3.8; pos.push(p[0]+Math.cos(a)*205, p[2]+.12, p[1]+Math.sin(a)*205); fl.push(-1, 0, .95, 0); st.push(along + Math.cos(a)*205, Math.sin(a)*205); if (k) idx.push(o, o+k, o+k+1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl,4)); g.setAttribute('aStream', new THREE.Float32BufferAttribute(st,2)); g.setIndex(idx); flat(g, 0, 'river'); }
  LAKES.forEach((l, i) => { const g = i ? new THREE.CircleGeometry(l.r*1.5, 48).rotateX(-Math.PI/2).translate(l.x, l.y, l.z) : new THREE.PlaneGeometry(900, 640, 8, 6).rotateX(-Math.PI/2).translate(1985, l.y, 255); const n = g.attributes.position.count, f = new Float32Array(n*4); if (!i) for (let k = 0; k < n; k++) { const x = g.attributes.position.getX(k); f.set([-1, 0, Math.max(0, Math.min(.8, (1850-x)/190)), 0], k*4); } g.setAttribute('aFlow', new THREE.BufferAttribute(f, 4)); flat(g, l.y, 'lake'); });
  group.userData.cave = flat(new THREE.CircleGeometry(CAVE_LAKE.r, 40).rotateX(-Math.PI/2).translate(CAVE_LAKE.x, CAVE_LAKE.y, CAVE_LAKE.z), 0, 'cave');
  return group;
}

export function buildFalls({ head, view }) {
  const group = new THREE.Group(), mat = material({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertex: /* glsl */`attribute vec4 aU; attribute vec3 aT; varying vec3 vW, vT; varying vec4 vU; void main() { vW = position; vU = aU; vT = aT; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragment: /* glsl */`varying vec3 vW, vT; varying vec4 vU;   // vU = across -1..1, metres across, fall time, 0..1 down; vT = seed, width, ends in air
      void main() { float t = uTime, a = vU.y*.021 + vT.x, q = vU.z*.115;
        float s1 = texture2D(uDetail, vec2(a, q - t*.115)).b, s2 = texture2D(uDetail, vec2(a*2.7 + .3, q*1.7 - t*.196)).b, s3 = texture2D(uCaust, vec2(a*.9 + .13*sin(q*3.), q*.62 - t*.071)).r;
        float d = s1*.62 + s2*.48 + s3*.30, thin = mix(.04, .30, vU.w), body = smoothstep(thin, thin + .50, d);
        float e = 1. - pow(abs(vU.x), mix(6., 2.2, vU.w)); float al = body*smoothstep(0.,.22, e + (d-.5)*.35); al *= mix(1., smoothstep(1.,.35,vU.w), vT.z); al = clamp(al*1.25, 0., 1.)*(1. - .35*smoothstep(.75,1.,vU.w));
        float s = sunAt(vW); vec3 V = normalize(vW - cameraPosition); float back = pow(max(dot(V,uSun),0.), 4.);
        vec3 c = vec3(.86,.90,.95)*(vec3(.42,.52,.68)*(.65 + .5*d) + uSunCol*s*(.30 + .34*s2 + .7*back*(1.-body*.5))); c = mix(c, c*vec3(.55,.80,.86), .5*(1. - smoothstep(.35,.75,d)));
        gl_FragColor = vec4(finish(air(c, vW, 0.)), al); }` });
  for (const [name, test] of [['stair', f => !f.kind && f.w > 9.5 && f.top[0] > 1400], ['canyon', f => !f.kind && !(f.top[0] > 1400)], ['isles', f => f.kind]]) { const pos = [], U4 = [], T3 = [], idx = []; head.falls.filter(test).forEach((f, n) => { const P = view(Float32Array, f.at, f.cols*f.rows*3), o = pos.length/3; for (let c = 0; c < f.cols; c++) for (let r = 0; r < f.rows; r++) { const i = (c*f.rows + r)*3, u = c/(f.cols-1)*2-1; pos.push(P[i], P[i+1], P[i+2]); U4.push(u, u*f.w*.5, Math.sqrt(Math.max(0, f.top[1]-P[i+1])/4.9 + .5), r/(f.rows-1)); T3.push(n*.37 + .1, f.w, f.kind ? 1 : 0); if (c && r) { const a = o + c*f.rows + r; idx.push(a, a-1, a-f.rows, a-1, a-f.rows-1, a-f.rows); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U4,4)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T3,3)); g.setIndex(idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.renderOrder = 12; m.name = name; group.add(m); }

  // spray: soft sprites that rise and drift from the foot of each fall
  const r = rng(8), rows = []; for (const f of head.falls) { const main = f.top[0] > 1400, n = f.kind ? 3 : main ? Math.round(4 + f.w/8) : 3; for (let i = 0; i < n; i++) { const u = (r()-.5)*f.w, side = [-f.dir[1], f.dir[0]], s = main ? 34 + r()*52 : f.kind ? 16 + r()*14 : 15 + r()*16; rows.push([f.base[0]+side[0]*u+f.dir[0]*r()*30, f.base[1] + (f.kind ? 20 : 5), f.base[2]+side[1]*u+f.dir[1]*r()*30, s, r(), main ? 58 : 22, f.kind ? .28 : .62, f.kind ? 1 : 0]); } }
  const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; Object.assign(g.attributes, q.attributes); g.instanceCount = rows.length; g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(a => a.slice(0,4))), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(a => a.slice(4))), 4));
  const mist = new THREE.Mesh(g, material({ transparent: true, depthWrite: false,
    vertex: /* glsl */`attribute vec4 iA, iB; varying vec2 vU; varying vec3 vW; varying float vA, vS; void main() { float f = fract(iB.x + uTime*.028), s = iA.w*(.55 + f*.9); vec3 c = iA.xyz + vec3(sin(iB.x*40.+uTime*.1)*8., f*iB.y*(1.-2.*iB.w), cos(iB.x*30.+uTime*.08)*8.); vec4 v = viewMatrix*vec4(c,1.); float d = -v.z; vA = iB.z*smoothstep(0.,.25,f)*smoothstep(1.,.5,f)*smoothstep(12.,70.,d); vU = position.xy; vS = iB.x; v.xy += position.xy*s; vW = c + vec3(0.,position.y*s*.6,0.); gl_Position = projectionMatrix*v; if (vA <= 0. || d > 3200.) gl_Position = vec4(0.,0.,-2.,1.); }`,
    fragment: /* glsl */`varying vec2 vU; varying vec3 vW; varying float vA, vS; void main() { float r = dot(vU,vU); if (r > 1.) discard; float n = texture2D(uDetail, vU*.16 + vS*9. + uTime*.006).b; float a = (1.-r)*(1.-r)*smoothstep(.15,.75,n + .25*(1.-r))*vA; vec3 V = normalize(vW - cameraPosition); float s = sunAt(vW); vec3 c = vec3(.50,.60,.74) + uSunCol*s*(.34 + .9*pow(max(dot(V,uSun),0.),5.)); gl_FragColor = vec4(finish(air(c, vW, 0.)), a); }` })); mist.frustumCulled = false; mist.renderOrder = 14; group.add(mist);

  // rainbows: colour depends only on the angle to the point opposite the sun, so they sit correctly in both eyes
  const bow = (c, rad, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material({ ...ADD, uniforms: { uC: { value: new THREE.Vector4(...c, rad) }, uK: { value: k } },
    vertex: /* glsl */`uniform vec4 uC; varying vec3 vW; varying vec2 vU; void main() { vec3 to = uC.xyz - uHead; float d = length(to), near = max(d, 150.); vec3 c = uHead + mix(-uSun, to/max(d,1.), smoothstep(60.,240.,d))*near; vec3 f = normalize(c - uHead), r = normalize(cross(f, vec3(0.,1.,0.))), u = cross(r, f); vU = position.xy; vW = c + (r*position.x + u*position.y)*max(uC.w, near*.95); gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragment: /* glsl */`uniform float uK; varying vec3 vW; varying vec2 vU; vec3 hue(float x) { return clamp(vec3(1.5 - abs(x - .02)*3.4, 1.35 - abs(x - .42)*3.6, 1.45 - abs(x - .82)*3.6), 0., 1.); }
      void main() { vec3 d = normalize(vW - cameraPosition); float a = degrees(acos(clamp(dot(d, -uSun),-1.,1.))); float x = (42.6 - a)/2.6, y = (a - 50.2)/3.8; vec3 c = vec3(0.); if (x > 0. && x < 1.) c = hue(x)*smoothstep(0.,.14,x)*smoothstep(1.,.80,x); if (y > 0. && y < 1.) c += .32*hue(y)*smoothstep(0.,.2,y)*smoothstep(1.,.8,y); c += vec3(.10,.09,.08)*smoothstep(43.,38.,a)*step(x,9.);
        float r = length(vU), l = length(vW - cameraPosition); c *= smoothstep(1.,.45,r)*(.65 + .5*texture2D(uDetail, vU*.35 + uTime*.004).b)*uK*smoothstep(2600.,900.,l); if (dot(c,c) < 1e-5) discard; gl_FragColor = vec4(c, 1.); }` })); m.frustumCulled = false; m.renderOrder = 16; group.add(m); return m; };
  bow([1590, 170, 285], 300, .30); bow([-270, 455, -1530], 190, .20);
  return group;
}
