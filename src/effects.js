// Small things in the air: golden motes, warm air made visible, and the comfort vignette.
import * as THREE from 'three';
import { THERMALS, rng } from './world.js';
import { ADD, material } from './shaders.js';

export function buildMotes() {
  const n = 700, B = 60, r = rng(9), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n*3).map(() => r()*B), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n).map(() => r()), 1));
  const m = new THREE.Points(g, material({ ...ADD, vertex: /* glsl */`attribute float aS; varying vec3 vC; void main() { float B = ${B.toFixed(1)}; vec3 p = position + vec3(sin(uTime*.23+aS*30.)*2., sin(uTime*.17+aS*50.)*1.5, cos(uTime*.21+aS*20.)*2.); p = mod(p - uHead, B) - B*.5; float e = 1. - smoothstep(B*.30,B*.5,length(p)); p += uHead; vec4 v = viewMatrix*vec4(p,1.); float d = length(v.xyz); vec3 V = normalize(p - cameraPosition); float f = pow(max(dot(V,uSun),0.), 3.);
      vC = mix(uSunCol*sunAt(p)*(.05 + .55*f), mix(vec3(1.,.55,.15), vec3(.15,.9,.85), step(.5,aS))*(.25 + .75*pow(.5+.5*sin(uTime*(.6+aS)+aS*60.),6.)), uCave); vC *= e*smoothstep(1.5,5.,d); gl_Position = projectionMatrix*v; gl_PointSize = clamp(uPx*(.018+.028*aS*aS)/d*(1.+uCave), 1., 9.); }`,
    fragment: `varying vec3 vC; void main() { float q = length(gl_PointCoord-.5)*2.; if (q > 1.) discard; gl_FragColor = vec4(vC*(1.-q)*(1.-q)*.7, 1.); }` })); m.frustumCulled = false; m.renderOrder = 26; return m;
}
export function buildThermals() {                       // seeds and dust turning slowly upward in every column of warm air
  const per = 110, n = THERMALS.length*per, r = rng(33), g = new THREE.BufferGeometry(), A = new Float32Array(n*4), P = new Float32Array(n*3), S = new Float32Array(n*3); let i = 0; for (const [x, z, rad, lo, hi] of THERMALS) for (let k = 0; k < per; k++, i++) { P.set([x, lo, z], i*3); A.set([rad*(.15 + .75*Math.sqrt(r())), hi-lo, r(), r()*6.283], i*4); S[i*3] = r(); }
  g.setAttribute('position', new THREE.BufferAttribute(P,3)); g.setAttribute('aA', new THREE.BufferAttribute(A,4)); const m = new THREE.Points(g, material({ ...ADD, vertex: /* glsl */`attribute vec4 aA; varying vec3 vC; void main() { float f = fract(aA.z + uTime*.012), a = aA.w + uTime*.10 + f*7.; vec3 p = position + vec3(cos(a)*aA.x*(.8+.4*f), f*aA.y, sin(a)*aA.x*(.8+.4*f)); vec4 v = viewMatrix*vec4(p,1.); float d = -v.z; vC = vec3(1.,.70,.32)*smoothstep(0.,.1,f)*smoothstep(1.,.8,f)*(.35+.65*sunAt(p))*(.55 + .45*sin(uTime*2.+aA.w*9.))*smoothstep(1400.,500.,d)*(1.-uCave); gl_Position = projectionMatrix*v; gl_PointSize = clamp(uPx*.9/d, 1.4, 12.); if (dot(vC,vC) < 1e-5) gl_Position = vec4(0.,0.,-2.,1.); }`,
    fragment: `varying vec3 vC; void main() { float q = length(gl_PointCoord-.5)*2.; if (q > 1.) discard; gl_FragColor = vec4(vC*(1.-q)*(1.-q), 1.); }` })); m.frustumCulled = false; m.renderOrder = 25; return m;
}
export function buildVignette() {
  const u = { uV: { value: 0 } }, m = new THREE.Mesh(new THREE.SphereGeometry(5,32,16), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `uniform float uV; varying vec3 vP; void main() { float c = -normalize(vP).z, a = smoothstep(mix(.35,.84,uV), mix(.05,.58,uV), c); if (a*uV < .01) discard; gl_FragColor = vec4(.03,.015,.01,a*min(1.,uV*1.5)); }` })); m.renderOrder = 999; m.frustumCulled = false; return { mesh: m, u: u.uV };
}
