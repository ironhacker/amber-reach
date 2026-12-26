// Makes the mesh data compress better: each component is stored on its own, as differences, with low and high bytes apart.
export function encode(a, stride) {
  const wide = a.BYTES_PER_ELEMENT === 2, n = a.length, m = n / stride, out = new Uint8Array(n * a.BYTES_PER_ELEMENT);
  for (let c = 0, k = 0; c < stride; c++) for (let i = 0, p = 0; i < m; i++, k++) { const v = a[i*stride + c]; let d = v - p; p = v; if (wide) { d = d << 16 >> 16; d = (d << 1 ^ d >> 15) & 65535; out[k] = d & 255; out[k + n] = d >> 8; } else { d = d << 24 >> 24; out[k] = (d << 1 ^ d >> 7) & 255; } }
  return out;
}
export function decode(b, T, n, stride) {
  const a = new T(n), wide = T.BYTES_PER_ELEMENT === 2, m = n / stride;
  for (let c = 0, k = 0; c < stride; c++) for (let i = 0, o = c, p = 0; i < m; i++, k++, o += stride) { const d = wide ? b[k] | b[k + n] << 8 : b[k]; p += d >> 1 ^ -(d & 1); a[o] = p; }
  return a;
}
