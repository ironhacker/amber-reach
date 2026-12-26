// The sky, drifting cumulus, and the sea of clouds. All of the lighting was baked; this only moves it.
import * as THREE from 'three';
import { CLOUD_SEA, PEAKS, rng } from './world.js';
import { U, material } from './shaders.js';

export function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material({ side: THREE.BackSide, depthWrite: false,
    vertex: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix*viewMatrix*vec4(position*400. + cameraPosition, 1.); gl_Position = p.xyww; }`,
    fragment: /* glsl */`varying vec3 vD; void main() { vec3 d = normalize(vD); vec3 c = skyLod(d, 0.); float a = acos(clamp(dot(d,uSun),-1.,1.)); c += vec3(26.,17.,8.)*smoothstep(.0125,.0095,a) + vec3(1.7,.95,.42)*exp(-a*22.) + vec3(.5,.27,.12)*exp(-a*6.);
      c = mix(c, hazeCol(d), smoothstep(.055,-.01,d.y)); c = mix(c, hazeCol(d)*.9 + vec3(.10,.09,.09), 1. - exp(-uMurk*30.)); gl_FragColor = vec4(finish(c), 1.); }` }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
export function buildClouds({ tex, img }) {
  const group = new THREE.Group(), { x: cx, z: cz, r: R, y: Y } = CLOUD_SEA, lo = img.cloudrange.lo, hi = img.cloudrange.hi, tL = tex(img.cloudsea), tH = tex(img.cloudheight, { format: THREE.RedFormat }), uni = { uLit: { value: tL }, uHgt: { value: tH } };
  // the height of the cloud tops on the CPU: puffs sit on them, and the view whites out below them
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img.cloudheight, 0, 0, 256, 256); const Hd = x.getImageData(0, 0, 256, 256).data; x.drawImage(img.cloudsea, 0, 0, 256, 256); const Ld = x.getImageData(0, 0, 256, 256).data;
  const topAt = (px, pz) => { const i = Math.floor(((px-cx)/(2*R) + .5)*256), j = Math.floor(((pz-cz)/(2*R) + .5)*256); if (i < 0 || j < 0 || i > 255 || j > 255) return null; const o = (i + j*256)*4; return [Y + lo + (hi-lo)*Hd[o]/255 - 78, Ld[o+2]/255]; };
  { // surface
    const n = 150, g = new THREE.PlaneGeometry(2*R, 2*R, n, n).rotateX(-Math.PI/2), keep = []; for (let i = 0; i < g.index.count; i += 6) { let ok = false; for (let k = 0; k < 6; k++) { const v = g.index.array[i+k]; if (Math.hypot(g.attributes.position.getX(v), g.attributes.position.getZ(v)) < R*1.02) ok = true; } if (ok) keep.push(...g.index.array.slice(i, i+6)); } g.setIndex(keep);
    const m = new THREE.Mesh(g, material({ transparent: true, side: THREE.DoubleSide, uniforms: uni,
      vertex: /* glsl */`uniform sampler2D uHgt; varying vec3 vW; varying vec2 vU; void main() { vU = vec2(position.x, position.z)/${(2*R).toFixed(1)} + .5; float h = textureLod(uHgt, vU, 1.).r; vec3 p = position + vec3(${cx.toFixed(1)}, ${Y.toFixed(1)} + mix(${lo.toFixed(2)}, ${hi.toFixed(2)}, h) - 78., ${cz.toFixed(1)}); p.y += 2.2*sin(uTime*.11 + p.x*.011) + 1.8*sin(uTime*.09 + p.z*.013); vW = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragment: /* glsl */`uniform sampler2D uLit; varying vec3 vW; varying vec2 vU; void main() { vec3 l = texture2D(uLit, vU).rgb; float dist = distance(vW,cameraPosition); vec3 V = (vW - cameraPosition)/dist; vec2 rl = relief(vW.xz);
        float n = texture2D(uDetail, vW.xz*.011 + uTime*.0016).b, n2 = texture2D(uDetail, vW.xz*.0037 - uTime*.0009).b, soft = n*.55 + n2*.6;
        float a = l.b*smoothstep(-6., 26., vW.y - rl.x + (soft - .55)*40.); a *= smoothstep(0.,.5, l.b*1.4 + soft - .55); a *= smoothstep(8., 95., dist); if (a < .004) discard;
        float s = smoothstep(-18., 26., vW.y - rl.y), fwd = pow(max(dot(V,uSun),0.), 3.); vec3 c = vec3(.50,.47,.88)*(.08 + 1.10*l.g*l.g) + vec3(6.0,4.05,2.75)*s*pow(l.r,1.9)*(.36 + .5*fwd)*(.88 + .24*n)*(.35 + .75*l.g); c += vec3(1.,.38,.30)*.28*s*(1.-l.g);
        gl_FragColor = vec4(finish(air(c, vW, 0.)), a); }` })); m.renderOrder = 8; m.frustumCulled = false; group.add(m); group.userData.sea = m; }
  { // cumulus, seen from the baked side nearest to you
    const r = rng(61), rows = [], puff = (x, y, z, s, k = r()*4|0, a = 1) => rows.push([x, y, z, s, k, r()*6.283, a, .75 + r()*.5]);
    for (let i = 0; i < 420; i++) { const a = r()*6.283, q = Math.sqrt(r())*R*.90, x = cx + Math.cos(a)*q, z = cz + Math.sin(a)*q; if (PEAKS.some(p => Math.hypot(p[0]-x, p[1]-z) < p[3]*.55)) continue; const s = i < 60 ? 60 + r()*70 : 24 + r()*36, q2 = topAt(x, z); if (q2[1] < .6) continue; puff(x, q2[0] + s*.16, z, s); }
    for (let i = 0; i < 9; i++) { const a = r()*6.283, q = R*(.3 + .6*r()); puff(cx + Math.cos(a)*q, Y + 210 + r()*240, cz + Math.sin(a)*q, 110 + r()*120); }
    for (const [x, y, z, s] of [[-500,470,-1720,70],[-20,440,-1700,85],[-330,430,-1230,60],[120,540,-1290,64],[-90,790,-1500,60],[420,690,-1540,80],[-640,650,-1480,58],[-1300,760,-700,130],[-700,820,-450,150],[200,900,300,170],[900,830,900,160],[-900,760,1200,170],[1700,860,500,150],[-2300,640,-900,170],[-2700,560,300,190],[-2500,700,1300,200],[300,820,1900,180],[1500,900,1700,190],[-1500,900,2100,180],[-3400,620,-300,240],[-3900,560,900,260],[-3600,700,-1700,240]]) puff(x, y, z, s);
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; Object.assign(g.attributes, q.attributes); g.instanceCount = rows.length; const A = new THREE.InstancedBufferAttribute(new Float32Array(rows.length*4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(rows.length*4), 4); g.setAttribute('iA', A); g.setAttribute('iB', B);
    const m = new THREE.Mesh(g, material({ transparent: true, depthWrite: false, uniforms: { uAtlas: { value: tex(img.clouds) } },
      vertex: /* glsl */`attribute vec4 iA, iB; varying vec4 vUV; varying vec3 vW; varying float vMix, vA; varying vec2 vQ; void main() { vec3 c = iA.xyz; c.x += sin(uTime*.004 + iB.y)*30.; vec3 f = c - cameraPosition; f.y *= .35; f = normalize(f); vec3 r = normalize(cross(f, vec3(0.,1.,0.))), u = cross(r, f);
          float az = atan(f.x, f.z)/6.2831853*8.; az = mod(az, 8.); float a0 = floor(az), a1 = mod(a0 + 1., 8.); vMix = smoothstep(.15,.85,az - a0); vec2 q = vec2(position.x*.5 + .5, .5 - position.y*.5)*.985 + .0075; q.x = 1. - q.x; vUV = vec4((a0 + q.x)/8., (iB.x + q.y)*.25, (a1 + q.x)/8., (iB.x + q.y)*.25); vQ = position.xy;
          vW = c + (r*position.x + u*position.y*iB.w)*iA.w; vA = smoothstep(.75, 2.6, length(c - cameraPosition)/iA.w)*iB.z; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); if (vA < .004) gl_Position = vec4(0.,0.,-2.,1.); }`,
      fragment: /* glsl */`uniform sampler2D uAtlas; varying vec4 vUV; varying vec3 vW; varying float vMix, vA; varying vec2 vQ; void main() { vec3 t = mix(texture2D(uAtlas, vUV.xy).rgb, texture2D(uAtlas, vUV.zw).rgb, vMix); float a = smoothstep(.02,.92,t.b)*vA; if (a < .006) discard; vec3 V = normalize(vW - cameraPosition); float g = relief(vW.xz).x, fwd = pow(max(dot(V,uSun),0.), 4.); a *= smoothstep(-4., 22., vW.y - g);
          float s = sunAt(vW); vec3 c = vec3(.50,.50,.80)*(.26 + .72*t.g) + vec3(6.0,4.05,2.75)*s*t.r*(.44 + .3*fwd) + uSunCol*fwd*s*(1. - t.b)*.5; gl_FragColor = vec4(finish(air(c, vW, 0.)), a); }` }));
    m.frustumCulled = false; m.renderOrder = 10; group.add(m); let last = new THREE.Vector3(1e9, 0, 0); let order = rows.map((_, i) => i); group.userData.thin = k => { order = rows.map((_, i) => i).filter(i => rows[i][3] < 60 && i > 40 ? (i*.618034)%1 < k : true); g.instanceCount = order.length; last.set(1e9,0,0); }; const d = new Float32Array(rows.length);
    group.userData.sort = p => { if (p.distanceToSquared(last) < 400) return; last.copy(p); rows.forEach((q, i) => { d[i] = (q[0]-p.x)**2 + (q[1]-p.y)**2 + (q[2]-p.z)**2; }); order.sort((a, b) => d[b] - d[a]); order.forEach((i, k) => { A.array.set(rows[i].slice(0,4), k*4); B.array.set(rows[i].slice(4), k*4); }); A.needsUpdate = B.needsUpdate = true; }; }
  // how deep inside the cloud sea a point is, for the white-out as you sink into it
  group.userData.top = topAt; group.userData.inside = p => { const q = topAt(p.x, p.z); return q ? q[1] * Math.max(0, Math.min(1, (q[0] + 6 - p.y)/26)) * Math.max(0, Math.min(1, (p.y - q[0] + 150)/60)) : 0; };
  return group;
}
