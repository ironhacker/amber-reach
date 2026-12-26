// Loads the baked world and draws the land: 320 m tiles with three levels of detail, plus distant ranges.
import * as THREE from 'three';
import { SIZE, HALF, LIGHT_SCALE } from './world.js';
import { U, material } from './shaders.js';
import { decode } from './pack.js';
import { hiddenBehind } from './field.js';

const FILES = [['world', 'assets/world.dat', 30], ['ground', 'assets/ground.webp', 2], ['sunlight', 'assets/sunlight.webp', 2], ['sky', 'assets/sky.webp', .4], ['clouds', 'assets/clouds.webp', .1], ['cloudsea', 'assets/cloudsea.webp', .3], ['cloudheight', 'assets/cloudsea-height.png', .5], ['cloudrange', 'assets/cloudsea.json', .1]];
export async function loadWorld(onProgress, lite = false) {   // lite = older headsets: the two big maps at half size
  const done = {}, total = FILES.reduce((s, f) => s + f[2], 0), tick = () => onProgress(Math.min(1, Object.values(done).reduce((a, b) => a + b, 0) / total));
  const get = async ([name, url, mb]) => { const res = await fetch(url); if (!res.ok) throw Error(`Could not load ${url} (HTTP ${res.status})`); const size = +res.headers.get('content-length') || mb * 1e6; let got = 0;
    const body = res.body.pipeThrough(new TransformStream({ transform(c, k) { got += c.length; done[name] = mb * Math.min(1, got / size); tick(); k.enqueue(c); } }));
    if (name === 'world') return new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if (url.endsWith('json')) return new Response(body).json();
    return createImageBitmap(await new Response(body).blob(), { ...(lite && (name === 'ground' || name === 'sunlight') ? { resizeWidth: 2048, resizeHeight: 2048, resizeQuality: 'high' } : {}), colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'none' }); };
  const got = Object.fromEntries(await Promise.all(FILES.map(async f => [f[0], await get(f)]))), buf = got.world, len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), base = 4 + len;
  const tex = (img, { repeat, aniso = 4, format = THREE.RGBAFormat } = {}) => { const t = new THREE.Texture(img); t.format = format; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; if (repeat) t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const view = (T, at, n) => new T(buf, base + at, n);
  U.uGround.value = tex(got.ground, { aniso: 4 }); U.uSunMap.value = tex(got.sunlight, { aniso: 4, format: THREE.RedFormat }); U.uSky.value = tex(got.sky, { repeat: true, aniso: 1 });
  { const { n, at } = head.relief, src = view(Int16Array, at, n*n*2), half = new Uint16Array(n*n*2), lut = new Uint16Array(65536); for (let i = -32768; i < 32768; i++) lut[i + 32768] = THREE.DataUtils.toHalfFloat(i / 24); for (let i = 0; i < half.length; i++) half[i] = lut[src[i] + 32768];
    const t = new THREE.DataTexture(half, n, n, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uRelief.value = t; head.reliefData = src; }
  return { head, view, tex, img: got };
}
export function buildTerrain({ head, view }, relief) {
  const group = new THREE.Group();
  const mat = material({
    vertex: /* glsl */`
      attribute vec4 aPos, aNrm, aAlb, aLit, aExt; varying vec3 vW, vN, vA, vL; varying vec4 vX, vE;   // vX = ao, sun; vE = glow, canyon, cave, seen from above
      void main() { vec4 w = modelMatrix*vec4(aPos.xyz, 1.); vW = w.xyz; vN = aNrm.xyz; vA = aAlb.rgb; vL = aLit.rgb; vX = vec4(aNrm.w, aLit.w, 0., 0.); vE = aExt; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragment: /* glsl */`
      varying vec3 vW, vN, vA, vL; varying vec4 vX, vE;
      void main() {
        vec3 N = normalize(vN), G = N; float dist = distance(vW, cameraPosition), top = vE.a*smoothstep(.62,.80,N.y);
        vec3 b = pow(abs(N), vec3(6.)); b /= b.x + b.y + b.z; float k = vE.g*(1. - vE.b), near = 1. - smoothstep(400., 1500., dist);
        // rock: broad blocks and ledges, squeezed vertically where the canyon is layered
        vec2 sq = mix(vec2(.021,.026), vec2(.0085,.044), k*.9 + .1*(1.-vE.b)); 
        vec4 tx, ty, tz;
        if (uLite > .5) { float lod = log2(max(1., dist*.017)); bool X = b.x > b.z; tx = tz = textureLod(uDetail, X ? vW.zy*sq : vW.xy*sq + .37, lod); ty = b.y > .04 ? textureLod(uDetail, vW.xz*.019, lod) : tx; }   // two lookups for older headsets, not three
        else { tx = texture2D(uDetail, vW.zy*sq); tz = texture2D(uDetail, vW.xy*sq + .37); ty = texture2D(uDetail, vW.xz*.019); }
        vec4 t = tx*b.x + ty*b.y + tz*b.z; vec3 dn = vec3(0., tx.g-.5, tx.r-.5)*b.x + vec3(ty.r-.5, 0., ty.g-.5)*b.y + vec3(tz.r-.5, tz.g-.5, 0.)*b.z; float hgt = t.b;
        if (uFine > .5 && near > 0.) { vec3 q = vW*.083; vec4 ax = texture2D(uDetail, q.zy), ay = texture2D(uDetail, q.xz), az = texture2D(uDetail, q.xy), a = ax*b.x + ay*b.y + az*b.z; dn += near*.75*(vec3(0., ax.g-.5, ax.r-.5)*b.x + vec3(ay.r-.5, 0., ay.g-.5)*b.y + vec3(az.r-.5, az.g-.5, 0.)*b.z); hgt = mix(hgt, hgt*.55 + a.b*.5, near); }
        float rocky = 1. - top; N = normalize(N + dn*mix(.55, mix(2.5, 1.9, k), rocky));
        vec2 uv = mapUV(vW.xz); vec3 g = texture2D(uGround, uv).rgb; float sm = texture2D(uSunMap, uv).r;
        vec3 alb = mix(vA*vA, g*g, top)*mix(.62 + .80*hgt, mix(.62, .40, k) + mix(.72, 1.15, k)*hgt, rocky);
        float cav = mix(1., smoothstep(.12,.62,hgt), mix(.30, .55, k)*rocky), ao = clamp(vX.x,0.,1.);
        vec3 L = vL*vL*${LIGHT_SCALE.toFixed(1)}*mix(.74, 1., vE.b)*(.86 + .22*N.y + .5*dn.x)*mix(.42, 1., ao)*cav;
        float s = mix(vX.y*max(dot(N,uSun),0.)*mix(.55,1.,cav), sm*(1. + 1.5*dot(dn, uSun)), top);
        float cloud = mix(1., smoothstep(.30,.52, texture2D(uDetail, vW.xz*.00019 + uTime*.0011).b), .42*(1.-vE.b));      // drifting cloud shadow
        L += uSunCol*s*cloud;
        vec3 c = alb*L;
        if (vE.b > .01) { float pulse = .6 + .4*sin(uTime*.6 + vW.x*.06 + vW.z*.05 + vW.y*.04), m = texture2D(uDetail, vW.zy*.0052 + .2).b*b.x + texture2D(uDetail, vW.xz*.0052).b*b.y + texture2D(uDetail, vW.xy*.0052 + .6).b*b.z, v = smoothstep(.030, .0, abs(m - .47) - hgt*.006)*smoothstep(.54,.72, texture2D(uDetail, vW.xz*.0013 + .1).b); vec3 gc = mix(vec3(1.0,.46,.12), vec3(.08,.80,.78), smoothstep(-.3,.5, sin(vW.x*.021 + 1.)*sin(vW.z*.026))); c += gc*v*pulse*.55*uGlow*vE.b; }
        gl_FragColor = vec4(finish(air(c, vW, vE.b)), 1.);
      }`,
  });
  const hidden = [], tiles = head.tiles.map(t => {
    const g = new THREE.BufferGeometry(), at = (n, T, o, norm) => g.setAttribute(n, new THREE.BufferAttribute(decode(view(Uint8Array, o, t.nv*4*T.BYTES_PER_ELEMENT), T, t.nv*4, 4), 4, norm)); at('aPos', Uint16Array, t.pos, true); at('aNrm', Int8Array, t.nrm, true); at('aAlb', Uint8Array, t.alb, true); at('aLit', Uint8Array, t.lit, true); at('aExt', Uint8Array, t.ext, true);
    g.setIndex(new THREE.BufferAttribute(decode(view(Uint8Array, t.idx, (t.counts[0] + t.counts[1] + t.counts[2])*2), Uint16Array, t.counts[0] + t.counts[1] + t.counts[2], 1), 1)); const lo = new THREE.Vector3(...t.lo), hi = new THREE.Vector3(...t.hi), mid = lo.clone().add(hi).multiplyScalar(.5), r = hi.distanceTo(lo)/2; g.boundingSphere = new THREE.Sphere(mid.clone().sub(lo).divideScalar(t.size), r/t.size);
    const m = new THREE.Mesh(g, mat); hidden[t.i] = 0; m.position.copy(lo); m.scale.setScalar(t.size); m.updateMatrixWorld(); m.matrixAutoUpdate = false; group.add(m); return { i: t.i, m, g, lo, hi, mid, lod: -1, start: [0, t.counts[0], t.counts[0] + t.counts[1]], counts: t.counts, inCave: lo.x > -1930 && hi.x < -470 && lo.z > -1610 && hi.z < -630 };
  });
  { // far ranges
    const { n, ext, h, c } = head.far, H = view(Float32Array, h, n*n), g = new THREE.BufferGeometry(), pos = new Float32Array(n*n*3), idx = []; const q = (i, j) => (i / (n-1) - .5) * 2 * ext; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = q(i, 0), z = q(j, 0), inside = Math.max(Math.abs(x), Math.abs(z)) < HALF + 30; pos.set([x, H[i + j*n] - (inside ? 60 : 4), z], (i + j*n)*3); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = i + j*n, x0 = Math.min(Math.abs(q(i,0)), Math.abs(q(i+1,0))), z0 = Math.min(Math.abs(q(j,0)), Math.abs(q(j+1,0))); if (Math.max(Math.abs(q(i,0)), Math.abs(q(i+1,0))) <= HALF && Math.max(Math.abs(q(j,0)), Math.abs(q(j+1,0))) <= HALF || Math.max(H[a], H[a+1], H[a+n], H[a+n+1]) < -4) continue; idx.push(a, a+n, a+1, a+1, a+n, a+n+1); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(view(Uint8Array, c, n*n*4), 4, true)); g.setIndex(idx); g.computeVertexNormals();
    const far = new THREE.Mesh(g, material({ vertex: `attribute vec4 aC; varying vec3 vW, vN; varying vec4 vC; void main() { vW = position; vN = normal; vC = aC; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragment: `varying vec3 vW, vN; varying vec4 vC; void main() { vec4 t = texture2D(uDetail, vW.xz*.0021), a = texture2D(uDetail, vW.xz*.0009 + .3); vec3 N = normalize(normalize(vN) + vec3(t.r-.5,0.,t.g-.5)*1.1 + vec3(a.r-.5,0.,a.g-.5)*.9); vec3 c = vC.rgb*vC.rgb*(.6 + .7*t.b); c *= vec3(.9,1.05,1.4)*(.75+.4*N.y) + uSunCol*max(dot(N,uSun),0.)*smoothstep(.2,.8,vC.a); gl_FragColor = vec4(finish(air(c, vW, 0.)), 1.); }` })); far.frustumCulled = false; group.add(far); group.userData.far = far;
  }
  const range = [560, 1350];
  let turn = 0;
  function update(head, cave, all = false) { turn++;
    tiles.forEach((t, k) => { if (all || (k + turn) % 8 === 0) { const near = Math.hypot(t.mid.x - head.x, t.mid.z - head.z) < 420; hidden[t.i] = !near && cave < .01 && hiddenBehind(relief, head, t.lo, t.hi) ? (all ? 2 : hidden[t.i] + 1) : 0; } });   // an eighth of the tiles each frame
    for (const t of tiles) { t.m.visible = (cave < .999 || t.inCave) && hidden[t.i] < 2; const dx = Math.max(t.lo.x - head.x, 0, head.x - t.hi.x), dz = Math.max(t.lo.z - head.z, 0, head.z - t.hi.z), d = Math.hypot(dx, dz) + Math.max(0, head.y - t.hi.y) * .7, l = d < range[0] ? 0 : d < range[1] ? 1 : 2; if (l !== t.lod) { t.lod = l; t.g.setDrawRange(t.start[l], t.counts[l]); } } group.userData.far.visible = cave < .999; }
  return { group, tiles, hidden, update, range };
}
