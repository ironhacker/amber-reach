// What everything is made of: colours for the ground map and for bare rock.
import { fbm, noise, noise2, clamp, lerp, mix3, sstep } from './noise.mjs';
import { strata, coastX } from './height.mjs';

const CANYON = [[.62,.27,.13],[.74,.40,.21],[.50,.19,.10],[.75,.45,.25],[.66,.31,.17],[.76,.51,.31],[.56,.23,.13],[.72,.36,.18]];
export function rock(x, y, z, k, coast, island) {       // k = how much this belongs to the red canyon
  const w = 10 * noise2(x / 140, z / 140), q = (y + w) / 15.5, i = Math.floor(q), f = q - i, n = CANYON.length, a = CANYON[((i % n) + n) % n], b = CANYON[(((i + 1) % n) + n) % n];
  let red = mix3(a, b, sstep(.62, .95, f)); const v = .84 + .2 * strata(y, w) + .16 * noise(x / 17, y / 60, z / 17); red = red.map(c => c * clamp(v, .5, 1.25));
  red = mix3(red, [.20,.10,.07], .5 * sstep(.15, .6, noise(x / 11, y / 95, z / 11)));                                   // desert varnish running down the walls
  const g = .5 + .5 * noise(x / 60, y / 40, z / 60) + .25 * strata(y * .8, w); let grey = mix3([.17,.155,.155], [.40,.355,.31], clamp(g));
  grey = mix3(grey, [.33,.34,.20], .4 * sstep(.1, .5, noise(x / 40, y / 40, z / 40)));
  let c = mix3(grey, red, k); c = mix3(c, mix3([.80,.68,.50], [.62,.47,.33], clamp(.5 + strata(y * 1.3, w * .5) * .7)), coast * (1 - k * .7)); if (island) c = mix3(c, [.50,.40,.31], .5); return c;
}
export const snowAt = (x, y, z, ny) => sstep(500, 585, y + 70 * noise2(x / 140, z / 140) + 24 * noise2(x / 30, z / 30)) * sstep(.52, .72, ny);
export const forest = (x, z, h, ny, k) => sstep(-.02, .16, fbm(x / 310, z / 310, 4, 14) + .30 * noise2(x / 60, z / 60) - .10 * sstep(300, 360, h) + .16 * sstep(900, 1500, z) + .12 * sstep(-1100, -1700, z)) * sstep(.62, .80, ny) * sstep(560, 480, h) * sstep(9, 18, h) * (1 - k);
export function ground(x, z, h, ny, k, d, out) {        // colour seen from above; out = [r, g, b]
  const n1 = fbm(x / 95, z / 95, 4, 3), n2 = noise2(x / 9, z / 9), n3 = noise2(x / 3.1, z / 3.1), south = sstep(850, 1100, z);
  let c = mix3([.42,.33,.10], [.22,.27,.075], clamp(.5 + 1.3 * n1 + .25 * sstep(300, 220, h)));                          // golden and green meadow
  c = mix3(c, [.56,.42,.17], .75 * sstep(.05, .45, fbm(x / 210, z / 210, 3, 90)));
  const fl = sstep(.12, .34, fbm(x / 130, z / 130, 4, 50) - .06 + .06 * south) * sstep(.75, .9, ny); c = mix3(c, noise2(x / 330, z / 330 + 9) > -.05 ? [.46,.20,.40] : [.68,.36,.10], fl * (.55 + .25 * n2));   // heather and poppies
  c = mix3(c, [.115,.135,.055], .85 * forest(x, z, h, ny, k));
  if (k > .01) { const veg = sstep(.8, .93, ny) * sstep(-.25, .25, noise2(x / 38, z / 38) + .3 * n2); c = mix3(c, mix3(rock(x, h, z, 1, 0), mix3([.56,.30,.15], [.27,.29,.09], veg * .85), sstep(.72, .92, ny)), sstep(.02, .3, k)); }
  const st = sstep(.80, .60, ny + .06 * n2); if (st > 0) c = mix3(c, rock(x, h, z, k, sstep(260, 90, x - coastX(z)) * sstep(170, 90, h)), st);
  const sand = sstep(9, 4, h + 2.5 * n2) * sstep(.7, .9, ny); c = mix3(c, [.80,.65,.44], sand); if (h < .8) c = mix3(c, [.42,.36,.24], sstep(.8, -.6, h));
  if (h < -1) c = mix3([.62,.55,.36], [.12,.20,.17], clamp(.35 + 1.2 * noise2(x / 45, z / 45) + (-h) / 26));
  c = mix3(c, [.93,.93,.98], snowAt(x, h, z, ny)); const v = .93 + .10 * n2 + .09 * n3; out[0] = clamp(c[0] * v); out[1] = clamp(c[1] * v); out[2] = clamp(c[2] * v); return out;
}
