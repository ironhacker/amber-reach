// Shared light and air. Every material ends in `air` + `finish`, so land, cloud, water and wings
// all sit in the same golden haze, and all of it fades into the same baked sky.
import * as THREE from 'three';
import { SUN, SIZE } from './world.js';

const V3 = (...a) => new THREE.Vector3(...a);
export const U = {
  uTime: { value: 0 }, uSun: { value: V3(...SUN) }, uSunCol: { value: V3(6.3, 3.35, 1.32) }, uSky: { value: null }, uGround: { value: null }, uSunMap: { value: null }, uRelief: { value: null },
  uDetail: { value: null }, uCaust: { value: null }, uHead: { value: V3() }, uExp: { value: 1 }, uCave: { value: 0 }, uFine: { value: 1 }, uGlow: { value: 1 }, uMurk: { value: 0 }, uPx: { value: 800 }, uLite: { value: 0 },
};
export const COMMON = /* glsl */`
#define SIZE ${SIZE.toFixed(1)}
uniform float uTime, uExp, uCave, uFine, uGlow, uMurk, uPx, uLite; uniform vec3 uSun, uSunCol, uHead;
uniform sampler2D uSky, uGround, uSunMap, uRelief, uDetail, uCaust;
vec2 mapUV(vec2 xz) { return xz/SIZE + .5; }
vec2 relief(vec2 xz) { return texture2D(uRelief, mapUV(xz)).rg; }                      // height of the ground, top of the shadow
float sunAt(vec3 p) { return smoothstep(-9., 9., p.y - relief(p.xz).g); }
vec3 skyLod(vec3 d, float lod) { vec3 c = textureLod(uSky, vec2(atan(d.z, d.x)*.15915494 + .5, .5 - asin(clamp(d.y,-1.,1.))*.31830989), lod).rgb; return c*c*vec3(8.4,6.95,6.1); }   // row 0 is the zenith
vec3 hazeCol(vec3 d) { return skyLod(normalize(vec3(d.x, max(d.y, 0.) + .035, d.z)), 5.5)*vec3(1.10,.90,.80); }
vec3 caveHaze(vec3 d) { return mix(vec3(.010,.040,.052), vec3(.060,.030,.012), .5 + .5*sin(cameraPosition.x*.012 + d.x*1.5)); }
// cave = 1 on surfaces inside the mountain
vec3 air(vec3 c, vec3 p, float cave) {
  vec3 v = p - cameraPosition; float l = length(v); vec3 d = v/max(l,.001);
  float k = v.y/170., low = exp(-max(cameraPosition.y,0.)/170.)*(abs(k) > .001 ? (1. - exp(-k))/k : 1.);
  float tau = l*(1./8600. + low/3300.);
  vec3 h = hazeCol(d);
  if (uFine > .5 && cave < .5) h *= mix(.62, 1.04, sunAt(cameraPosition + v*.38)*.5 + sunAt(cameraPosition + v*.75)*.5);   // hills cast shadows through the haze
  float in_ = cave*uCave; h = mix(h, caveHaze(d), in_); tau = mix(tau, l/520., in_);
  vec3 e = exp(-tau*mix(vec3(.82,1.,1.32), vec3(1.), in_)); c = c*e + h*(1. - e);
  return mix(c, hazeCol(d)*.9 + vec3(.10,.09,.09), 1. - exp(-uMurk*l*.02));           // inside a cloud
}
`;
const FINISH = /* glsl */`
vec3 finish(vec3 c) {
  c *= uExp*.86; float g = dot(c, vec3(.3,.55,.15)); c = max(mix(vec3(g), c, 1.12), 0.);
  c = (c*(2.51*c + .03)) / (c*(2.43*c + .59) + .14);
  c = pow(clamp(c,0.,1.), vec3(1./2.2));
  return c + (fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5)/255.;
}
`;
export const INSTANCE = /* glsl */`
attribute vec3 iPos, iScl, iCol; attribute vec4 iQuat; attribute float iSeed;
vec3 qrot(vec4 q, vec3 v) { return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
`;
export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
export function material({ vertex, fragment, uniforms = {}, ...rest }) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: COMMON + vertex, fragmentShader: COMMON + FINISH + fragment, ...rest });
}
// Simple solid things (hulls, stone, wood): vertex-coloured, lit by the sun, the sky and warm ground bounce.
export const PLAIN_LIGHT = /* glsl */`
vec3 skyFill(vec3 n) { return mix(vec3(.62,.44,.30), mix(vec3(1.15,.80,.62), vec3(.75,.95,1.45), clamp(n.y*.6 + .4,0.,1.)), clamp(n.y*.5 + .62,0.,1.)); }
`;
export function solid(opts = {}) {
  return material({ side: opts.side ?? THREE.FrontSide, uniforms: opts.uniforms,
    vertex: /* glsl */`attribute vec3 color; varying vec3 vW, vN, vC; void main() { vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = mat3(modelMatrix)*normal; vC = color; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragment: PLAIN_LIGHT + /* glsl */`varying vec3 vW, vN, vC; void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N,V) < 0.) N = -N; float s = sunAt(vW + N*3.); vec4 t = texture2D(uDetail, (vW.xz + vW.y*vec2(.7,.3))*${(opts.grain ?? .22).toFixed(3)});
      vec3 c = vC*vC*(.72 + .56*t.b*${(opts.rough ?? 1).toFixed(2)})*(skyFill(N) + uSunCol*s*max(dot(N,uSun),0.)) + vC*vC*float(${(opts.emit ?? 0).toFixed(3)}); gl_FragColor = vec4(finish(air(c, vW, 0.)), 1.); }` });
}
