
// ---- A game head copied under a new code, and recoloured (hair, eyes, skin) ----
// Copy: the code's text and the crc32 of every name that holds it are swapped (codes of the same length, so nothing moves), and
// the sort index kept after each crc table is rebuilt. Checked byte for byte against Inazuma Fantasy's c90000146 (its authors'
// copy of Byron's c01001900): tools/check_head.js.
const HEAD = (() => {
const TBL = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = s => { let c = 0xFFFFFFFF; for (let i = 0; i < s.length; i++) c = TBL[(c ^ s.charCodeAt(i)) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const argsort = v => [...v.keys()].sort((a, b) => v[a] - v[b]);
const r4 = n => (n + 3) & ~3;
const bytesOf = s => Uint8Array.from(s, c => c.charCodeAt(0));
function replaceText(d, from, to, end = d.length) {
  const a = bytesOf(from), b = bytesOf(to);
  for (let i = 0; i + a.length <= end; i++) { let k = 0; while (k < a.length && d[i + k] === a[k]) k++; if (k === a.length) { d.set(b, i); i += a.length - 1; } }
}
const cstrings = (d, from, end) => { const out = []; let s = ''; for (let i = from; i < end; i++) { if (d[i]) s += String.fromCharCode(d[i]); else { if (s) out.push(s); s = ''; } } return out; };
const ddsStart = d => { for (let i = 0; i + 4 <= d.length; i++) if (d[i] === 0x44 && d[i + 1] === 0x44 && d[i + 2] === 0x53 && d[i + 3] === 0x20) return i; return -1; };

// a G4TX (head texture or portrait): returns { bytes (a copy), names (the old texture names) }
function copyG4tx(src, oldCode, newCode) {
  const d = Uint8Array.from(src), dv = new DataView(d.buffer), end = ddsStart(d);
  const at = cstrings(d, 0, end).filter(s => s.startsWith(oldCode));
  const names = at.length ? at : null; if (!names) throw new Error('no texture named ' + oldCode + '…');
  const v = names.map(crc32), n = v.length;
  let off = -1;
  search: for (let i = 0; i + 4 * n <= end; i += 4) { for (let k = 0; k < n; k++) if (dv.getUint32(i + 4 * k, true) !== v[k]) continue search; off = i; break; }
  if (off < 0 || argsort(v).some((x, i) => d[off + 4 * n + i] !== x)) throw new Error('name table not found');
  const nv = names.map(s => crc32(s.replace(oldCode, newCode)));
  nv.forEach((x, k) => dv.setUint32(off + 4 * k, x, true)); argsort(nv).forEach((x, i) => { d[off + 4 * n + i] = x; });
  replaceText(d, oldCode, newCode, end);
  return { bytes: d, names };
}
// a G4MD (head model): its tables at header fields +0x70 meshes, +0x72 materials, +0x74 bones, +0x76 textures, +0x7A
// (shaders and texture slots); after the +0x7A table come the u16 sort indexes of +0x70, +0x72 and +0x7A, each padded to 4 bytes,
// up to the +0x82 table. `names`: every name holding the code (texture names, and the ones known only by their crc32).
function copyG4md(src, oldCode, newCode, texNames) {
  const d = Uint8Array.from(src), dv = new DataView(d.buffer), u16 = o => dv.getUint16(o, true);
  const base = u16(0x0A) * 4, at = f => base + u16(f) * 4, meshes = u16(0x20), mats = u16(0x22);
  const t70 = at(0x70), t72 = at(0x72), t7a = at(0x7A), t82 = at(0x82);
  let n7a = 1; while (n7a < 256 && t7a + 4 * n7a + r4(2 * meshes) + r4(2 * mats) + r4(2 * n7a) !== t82) n7a++;
  if (n7a === 256) throw new Error('unknown head model layout');
  const p = t7a + 4 * n7a;
  const tables = [[t70, meshes, p], [t72, mats, p + r4(2 * meshes)], [t7a, n7a, p + r4(2 * meshes) + r4(2 * mats)], [at(0x74), u16(0x24), -1], [at(0x76), d[0x27], -1]];
  const mat = cstrings(d, 0, d.length).filter(s => s.startsWith(oldCode) && s.endsWith('M'));
  const all = [...texNames, ...mat, ...mat.flatMap(m => [...Array(8).keys()].map(i => `${m}_tex${i}`))];
  const swap = new Map(all.map(s => [crc32(s), crc32(s.replace(oldCode, newCode))]));
  for (const [off, n, perm] of tables) {
    const v = [...Array(n).keys()].map(k => dv.getUint32(off + 4 * k, true)), nv = v.map(x => swap.has(x) ? swap.get(x) : x);
    if (perm >= 0) {
      if (argsort(v).some((x, i) => u16(perm + 2 * i) !== x)) throw new Error('sort index not found');
      argsort(nv).forEach((x, i) => dv.setUint16(perm + 2 * i, x, true));
    }
    nv.forEach((x, k) => dv.setUint32(off + 4 * k, x, true));
  }
  replaceText(d, oldCode, newCode);
  return d;
}

// ---- recolour by palette: each head's own colours, read from the game's textures, each one changeable.
// In the game every zone has its texture: <code>_20 holds the hair colour (one flat colour, or an atlas of a few: hair, straps,
// masks), <code>_10 the face sheet (skin as its background, irises, brows, marks). So the groups come from those textures, never
// from guessing a hue: hair and skin of almost the same hue (Axel) or of close hues (Kevin) stay apart.
const hsv = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, mx ? d / mx : 0, mx / 255]; };
const rgb = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map(x => Math.round(x * 255)); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
// distance of a pixel to a group, the group darkened or lightened to the pixel's brightness first: shadows and the anti-aliased
// edges against black lines count as the same colour
const shaded = (px, g) => { const mp = Math.max(...px), mg = Math.max(...g); if (mg < 40 || mp < 20) return d2(px, g); const k = mp / mg; return d2(px, g.map(x => x * k)); };   // near black: no shade to undo
// the main colours of a texture: colours rounded to 16 levels, the most common first, close ones merged into the first
function clusters(rgba, { minShare, chromatic, max, merge = 40, shade = true, minV = 0.2, light = false }) {
  const m = new Map(); let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue; const c = [rgba[i], rgba[i + 1], rgba[i + 2]], [, s, v] = hsv(...c);
    if (chromatic && ((s < 0.1 && !(light && v >= 0.6)) || v < minV)) continue;   // the sheet's black lines and grey filler are kept as they are; whites only with light
    n++; const k = (c[0] >> 4) << 8 | (c[1] >> 4) << 4 | (c[2] >> 4), e = m.get(k); if (e) { e.n++; e.r += c[0]; e.g += c[1]; e.b += c[2]; } else m.set(k, { n: 1, r: c[0], g: c[1], b: c[2] });
  }
  const out = [];
  for (const e of [...m.values()].sort((a, b) => b.n - a.n)) {
    const c = [e.r / e.n, e.g / e.n, e.b / e.n], near = out.find(o => d2(o.rgb, c) < merge ** 2 || (shade && shaded(c, o.rgb) < (merge / 2.2) ** 2));
    if (near) near.n += e.n; else out.push({ rgb: c, n: e.n });
  }
  return out.filter(o => o.n >= minShare * n).slice(0, max).map(o => ({ rgb: o.rgb.map(Math.round), share: o.n / Math.max(1, n) }));
}
// the whites of the eyes in a face sheet's first cell: their box in pixels, or null
function eyeWhites(d, W) {
  const cw = W / 4, ch = d.length / 4 / W / 2; let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
  const rowN = new Int32Array(ch), white = i => Math.min(d[i], d[i + 1], d[i + 2]) > 222 && d[i + 3] > 127;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (white(4 * (y * W + x))) rowN[y]++;
  // the tallest band of rows with white (a tooth or a highlight is lower)
  let band = null; for (let y = 0, a = -1; y <= ch; y++) { const on = y < ch && rowN[y] >= cw * 0.004; if (on && a < 0) a = y; if (!on && a >= 0) { if (!band || y - a > band[1] - band[0]) band = [a, y]; a = -1; } }
  if (!band || band[1] - band[0] < ch * 0.03) return null;
  for (let y = band[0]; y < band[1]; y++) for (let x = 0; x < cw; x++) if (white(4 * (y * W + x))) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
// the irises: the sheet's first cell has them where the whites of the eyes are, below the brows. Each flat colour there that is
// not white, skin, a black line or the whites' shade is one: a grey iris (November) or one of a tone of the hair (Axel) too, which
// the colours alone take for a white or a brow. Its darker and lighter tones go with it; another hue is an iris of its own.
// box: where they are in each cell (parts of it), cols: the tones
const isWhiteShade = c => { const [h, s, v] = hsv(...c); return (h > 215 && h < 265 && s > 0.15 && s < 0.45 && v > 0.6) || ((h > 290 || h < 20) && s > 0.1 && s < 0.26 && v > 0.65); };   // 8c8cc2, be9ea1 in most sheets
function irises(d, W, skin) {
  const cw = W / 4, ch = d.length / 4 / W / 2;
  if (skin && hsv(...skin.rgb)[1] < 0.1) return [];   // a mask or a white face: its whites say nothing
  const box = eyeWhites(d, W); if (!box) return []; let [x0, y0, x1, y1] = box;
  const px = cw * 0.02, py = ch * 0.02; x0 = Math.max(0, x0 - px); x1 = Math.min(cw - 1, x1 + px); y0 = Math.max(0, y0 - py); y1 = Math.min(ch - 1, y1 + py);
  const m = new Map();
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = 4 * (y * W + x), k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3, e = m.get(k) || { n: 0, in: 0, r: 0, g: 0, b: 0 };
    e.n++; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) e.in++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; m.set(k, e); }
  const out = [], cell = cw * ch;
  for (const e of [...m.values()].filter(e => e.n >= cell * 0.0007 && e.in >= e.n * 0.8).sort((a, b) => b.n - a.n)) {
    const c = [e.r / e.n, e.g / e.n, e.b / e.n].map(Math.round), [h, s, v] = hsv(...c);
    if (v < 0.13 || Math.min(...c) > 205 || isWhiteShade(c) || (s < 0.16 && v > 0.685) || (skin && (d2(c, skin.rgb) < 30 ** 2 || (Math.max(...c) > 0.7 * Math.max(...skin.rgb) && shaded(c, skin.rgb) < 26 ** 2)))) continue;   // (nor a shade of the skin)
    const near = out.find(o => { const [oh, os] = hsv(...o.rgb), dh = Math.abs(h - oh); return s < 0.2 || os < 0.2 || Math.min(dh, 360 - dh) < 40 || e.n < 0.25 * o.n; });
    if (near) { near.cols.push(c); near.n += e.n; } else out.push({ rgb: c, cols: [c], n: e.n });
  }
  return out.slice(0, 2).map(o => ({ rgb: o.rgb, cols: o.cols, box: [x0 / cw, y0 / ch, x1 / cw, y1 / ch], share: o.n / (8 * cell) }));
}
// a face sheet's iris pixels: 1 + the iris' place in `list`, 0 none. The tones inside the eyes' box of each cell, and around them
// the edges darkened by the black line (a few pixels)
function irisMask(d, W, list) {
  const H = d.length / 4 / W, cw = W / 4, ch = H / 2, M = new Uint8Array(W * H); if (!list.length) return M; let front = [];
  const memo = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const fx = x % cw / cw, fy = y % ch / ch, b = list[0].box; if (fx < b[0] || fx > b[2] || fy < b[1] || fy > b[3]) continue;
    const j = y * W + x, i = 4 * j, key = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; let k = memo.get(key);
    if (k === undefined) { k = 0; let bd = 20 ** 2; list.forEach((g, n) => g.cols.forEach(c => { const q = d2([d[i], d[i + 1], d[i + 2]], c); if (q < bd) { bd = q; k = n + 1; } })); memo.set(key, k); }
    if (k) { M[j] = k; front.push(j); } }
  // specks of the same tone (the edge of a brow) are no iris
  const seen = new Uint8Array(W * H), parts = []; for (const j of front) { if (seen[j]) continue; const q = [j]; seen[j] = 1; for (let i = 0; i < q.length; i++) for (const b of [q[i] - 1, q[i] + 1, q[i] - W, q[i] + W]) if (b >= 0 && b < M.length && M[b] && !seen[b]) { seen[b] = 1; q.push(b); } parts.push(q); }
  // (a brow of that tone has its middle above the eyes)
  const bx = list[0].box, high = q => q.reduce((s, j) => s + Math.floor(j / W) % ch, 0) / q.length / ch < bx[1] + 0.04;
  const big = 0.04 * Math.max(0, ...parts.map(q => q.length)); front = []; for (const q of parts) { const off = q.length < big || high(q); for (const j of q) if (off) M[j] = 0; else front.push(j); }
  for (let r = 0; r < Math.ceil(W / 400); r++) { const next = [];
    for (const j of front) for (const b of [j - 1, j + 1, j - W, j + W]) { if (b < 0 || b >= M.length || M[b]) continue; const px = [d[4 * b], d[4 * b + 1], d[4 * b + 2]], mp = Math.max(...px);
      if (mp > 25 && list[M[j] - 1].cols.some(c => mp < Math.max(...c) && shaded(px, c) < 30 ** 2)) { M[b] = M[j]; next.push(b); } }
    front = next; }
  return M;
}
// the head's palette: groups { id, tex: '20' | '10', rgb, share, kind: 'hair' | 'skin' | 'face', shown }. A colour of the face
// sheet that is not in its first cell (the face as it usually is: 4 x 2 expressions) is only an open mouth's (tongue, inside):
// not shown, it keeps its colour, and the portrait does not use it (the portrait's skin shadows are close to it)
// The _30 texture, when the head has one, is a third part's (Shawn Froste's scarf, Jude Sharp's cape). The sheet's whites count
// (Bala Gasgula's face is white) but only a white skin is shown: the whites of the eyes stay. A small colour that is the blend of
// two bigger ones of its texture (the anti-aliased edge between them: Clark von Wunderbar's light blue) is not shown and follows them.
function palette(hairRgba, sheetRgba, sheetW, thirdRgba) {
  const flat = (rgba, tex, n0) => clusters(rgba, { minShare: 0.01, chromatic: false, max: 6, merge: 20, shade: false }).map((c, i) => ({ ...c, tex, kind: 'hair', n: n0 + i + 1, shown: true }));
  const hair = flat(hairRgba, '20', 0), third = thirdRgba ? flat(thirdRgba, '30', hair.length) : [];
  const face = clusters(sheetRgba, { minShare: 0.0004, chromatic: true, max: 8, light: true }).map((c, i) => ({ ...c, tex: '10', kind: i ? 'face' : 'skin', n: i, shown: !i, white: hsv(...c.rgb)[1] < 0.1 }));
  if (sheetW) { const cw = sheetW / 4, ch = sheetRgba.length / 4 / sheetW / 2, seen = face.map(() => 0);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const k = nearest(sheetRgba, 4 * (y * sheetW + x), face, '10'); if (k >= 0) seen[k]++; }
    face.forEach((g, k) => { if (seen[k] >= 40 && !g.white) g.shown = true; });
    // black as a colour, not lines: Clark von Wunderbar's bear nose and eyes (16 % of the first cell; lines are at most ~6 %)
    let nb = 0, sum = [0, 0, 0]; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = 4 * (y * sheetW + x); if (Math.max(sheetRgba[i], sheetRgba[i + 1], sheetRgba[i + 2]) < 40) { nb++; for (let c = 0; c < 3; c++) sum[c] += sheetRgba[i + c]; } }
    if (nb >= 0.1 * cw * ch) face.push({ rgb: sum.map(x => Math.round(x / nb)), share: nb / (cw * ch), tex: '10', kind: 'face', n: face.length, shown: true, black: true }); }
  if (sheetW) for (const e of irises(sheetRgba, sheetW, face[0])) { const was = face.find(g => g.kind === 'face' && d2(g.rgb, e.rgb) < 12 ** 2); if (was) Object.assign(was, { kind: 'iris', shown: true, box: e.box, cols: e.cols }); else face.push({ ...e, tex: '10', kind: 'iris', n: face.length, shown: true }); }
  const all = [...hair, ...third, ...face].map(g => ({ ...g, id: g.tex + ':' + toHex(g.rgb).slice(1) }));
  for (const g of all) {
    if (g.tex === '10') g.same = all.some(o => o.tex !== '10' && d2(o.rgb, g.rgb) < 64);   // the hair's own colour on the sheet (brows): never follows the skin
    if (g.share >= 0.01 || g.kind === 'skin' || g.kind === 'iris') continue;
    const big = all.filter(o => o.tex === g.tex && o.share > g.share);
    for (const a of big) for (const b of big) { if (a === b) continue;
      const ab = a.rgb.map((x, k) => x - b.rgb[k]), L = ab.reduce((s, x) => s + x * x, 0); if (L < 900) continue;
      const t = ab.reduce((s, x, k) => s + x * (g.rgb[k] - b.rgb[k]), 0) / L; if (t < 0.1 || t > 0.9) continue;
      if (d2(g.rgb, b.rgb.map((x, k) => x + t * ab[k])) < 12 ** 2 && !g.mix) { g.mix = [a.id, b.id, t]; g.shown = false; } }
  }
  return all;
}
// the group of a texture's pixel (index of groups), or -1: the nearest, shade-blind, if near enough
function nearest(rgba, i, groups, tex) {
  const px = [rgba[i], rgba[i + 1], rgba[i + 2]], [, s, v] = hsv(...px);
  if (tex === '10' && ((s < 0.1 && v < 0.6 && !(v < 0.16 && groups.some(g => g.black))) || (v < 0.12 && !groups.some(g => g.black)))) return -1;
  let best = -1, bd = 1e9; groups.forEach((g, k) => { const d = shaded(px, g.rgb); if (d < bd) { bd = d; best = k; } });
  return bd <= (tex === '10' ? 45 : 80) ** 2 ? best : -1;
}
// the new colour of a pixel of group g: the target's hue, the pixel's saturation moved as much as the target's is from the group's,
// its value scaled by target / group (so shadows stay darker and greys can take a colour)
function paint(px, g, t) {
  const [, s, v] = hsv(...px), [, gs, gv] = hsv(...g.rgb), [th, ts, tv] = hsv(...t);
  // a black group (Clark von Wunderbar's nose) has no brightness to scale: its value moves by the difference instead
  return rgb(th, Math.max(0, Math.min(1, s + ts - gs)), Math.max(0, Math.min(1, gv < 0.15 ? v + tv - gv : v * tv / gv)));
}
// a game texture (_20 or _10) changed in place: each pixel goes to its nearest group of that texture (shade-blind), if near enough
// the face's colours of the skin's tone (Jack Wallside's nose, lips and shadow swatch) follow a new skin unless given their own
// colour; an iris or brows of that hue are much darker and stay
function follows(g, skin) { if (!skin || skin.white || g.kind !== 'face' || !g.shown || g.same) return false;   // a white skin is a mask: Artie Mishman's ears stay
 const [h, s, v] = hsv(...g.rgb), [sh, ss, sv] = hsv(...skin.rgb), dh = Math.abs(h - sh); return Math.min(dh, 360 - dh) < 20 && Math.abs(s - ss) < 0.3 && v >= 0.6 * sv; }   // Byron Love's red iris (c44000) is of the skin's hue but far more saturated
function withSkin(groups, to) {
  const skin = groups.find(g => g.kind === 'skin'); if (!skin || !to[skin.id]) return to;
  const out = { ...to }; for (const g of groups) if (!out[g.id] && follows(g, skin)) out[g.id] = toHex(paint(g.rgb, skin, hex(to[skin.id]))); return out;
}
// a blend's target: the same blend of its two colours' targets (each its own colour if not changed)
function withMix(groups, to) {
  const out = { ...to }, by = id => groups.find(g => g.id === id);
  for (const g of groups) { if (!g.mix || out[g.id]) continue; const [a, b, t] = g.mix, A = by(a), B = by(b); if (!A || !B || (!out[a] && !out[b])) continue;
    const ca = out[a] ? hex(out[a]) : A.rgb, cb = out[b] ? hex(out[b]) : B.rgb; out[g.id] = toHex(cb.map((x, k) => x + t * (ca[k] - x))); }
  return out;
}
function recolorTexture(rgba, groups, to, W = Math.sqrt(rgba.length / 2)) {   // W: a face sheet is twice as wide as high
  to = withMix(groups, withSkin(groups, to));
  const gs = groups.filter(g => to[g.id]); if (!gs.length) return rgba;
  const tex = gs[0].tex, eyes = groups.filter(g => g.kind === 'iris'), eye = eyes.length ? irisMask(rgba, W, eyes) : null, et = eyes.map(g => to[g.id] ? hex(to[g.id]) : null);
  const all = groups.filter(g => g.tex === tex && g.kind !== 'iris'), t = all.map(g => to[g.id] ? hex(to[g.id]) : null);
  const memo = new Map();   // a texture has far fewer colours than pixels: each colour is worked out once (-1 = stays)
  for (let i = 0; i < rgba.length; i += 4) {
    if (eye && eye[i / 4]) { const n = eye[i / 4] - 1; if (et[n]) { const c = paint([rgba[i], rgba[i + 1], rgba[i + 2]], eyes[n], et[n]); rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; } continue; }
    const key = rgba[i] << 16 | rgba[i + 1] << 8 | rgba[i + 2]; let out = memo.get(key);
    if (out === undefined) {
      out = -1; const k = nearest(rgba, i, all, tex);
      if (k >= 0 && t[k]) { const c = paint([rgba[i], rgba[i + 1], rgba[i + 2]], all[k], t[k]); out = c[0] << 16 | c[1] << 8 | c[2]; }
      memo.set(key, out);
    }
    if (out >= 0) { rgba[i] = out >> 16; rgba[i + 1] = out >> 8 & 255; rgba[i + 2] = out & 255; }
  }
  return rgba;
}
// the menu portrait (a picture of the head with the game's shading): its own colours are grouped, each portrait colour close to a
// shown group joins it; every other patch of one colour (a toon shadow, of another hue: Byron's blond hair has brown shadows)
// joins the group it touches the most, a few rounds. A patch that touches nothing stays (an iris between black lines).
function recolorPortrait(rgba, w, h, groups, to, fixes = [], labels3d = null) {
  if (!groups.some(g => to[g.id])) return rgba;
  to = withMix(groups, withSkin(groups, to)); const skin = groups.find(g => g.kind === 'skin');
  const N = w * h, cl = new Int16Array(N).fill(-1), pg = new Int16Array(N).fill(-1);
  const light = !!(skin && skin.white), pcs = clusters(rgba, { minShare: 0.001, chromatic: true, max: 48, merge: 18, minV: 0.1, light });   // whites only for a white face   // fine: a shadow next to the skin's colour stays apart
  for (let j = 0; j < N; j++) {   // each pixel's portrait colour
    const i = 4 * j; if (rgba[i + 3] < 128) continue; const px = [rgba[i], rgba[i + 1], rgba[i + 2]], [, s, v] = hsv(...px); if ((s < 0.1 && !(light && v >= 0.6)) || v < 0.1) continue;   // dark hair shadows (Steve Grim's) count, the black lines not
    let best = -1, bd = 1e9; pcs.forEach((c, k) => { const d = shaded(px, c.rgb); if (d < bd) { bd = d; best = k; } }); if (bd < 40 ** 2) cl[j] = best;
  }
  // directly: only to the hair colours, the skin, the face's bigger or strong colours (an iris); the sheet's small shading colours
  // would catch the hair's shadows
  const direct = groups.map(g => g.shown && !follows(g, skin) && (g.kind !== 'face' || g.share >= 0.01 || hsv(...g.rgb)[1] >= 0.5));
  const of = pcs.map(c => { let best = -1, bd = 1e9; groups.forEach((g, k) => { const d = d2(c.rgb, g.rgb); if (direct[k] && d < bd) { bd = d; best = k; } }); return bd < 24 ** 2 ? best : -1; });
  for (let j = 0; j < N; j++) if (cl[j] >= 0) pg[j] = of[cl[j]];
  // the other pixels in patches: 4-connected, same portrait colour
  const patch = new Int32Array(N).fill(-1), patches = [];
  for (let j = 0; j < N; j++) {
    if (cl[j] < 0 || pg[j] >= 0 || patch[j] >= 0) continue;
    const id = patches.length, px = [j]; patch[j] = id;
    for (let q = 0; q < px.length; q++) { const a = px[q], x = a % w;
      for (const b of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (b >= 0 && b < N && patch[b] < 0 && pg[b] < 0 && cl[b] === cl[j]) { patch[b] = id; px.push(b); } }
    patches.push(px);
  }
  for (let round = 0; round < 4; round++) {
    const got = patches.map(px => { if (pg[px[0]] >= 0) return -1; const t = new Map();
      for (const a of px) { const x = a % w; for (const b of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (b >= 0 && b < N && patch[b] !== patch[a] && pg[b] >= 0) t.set(pg[b], (t.get(pg[b]) || 0) + 1); }
      return t.size ? [...t].sort((x, y) => y[1] - x[1])[0][0] : -1; });
    let any = false; got.forEach((k, p) => { if (k >= 0) { any = true; for (const a of patches[p]) pg[a] = k; } }); if (!any) break;
  }
  // a patch closed in by black lines (an ear's inside): the shown group nearest in colour, shade-blind, if near
  for (const px of patches) { if (pg[px[0]] >= 0) continue; const c = pcs[cl[px[0]]].rgb; let best = -1, bd = 1e9;
    groups.forEach((g, k) => { const d = shaded(c, g.rgb); if (direct[k] && d < bd) { bd = d; best = k; } }); if (bd < 40 ** 2) for (const a of px) pg[a] = best; }
  // specks on the anti-aliased edges (hair against skin): a pixel none of whose 8 neighbours has its group takes theirs
  const fix = [];
  for (let j = 0; j < N; j++) { if (pg[j] < 0) continue; const x = j % w, t = new Map(); let same = 0;
    for (const dy of [-w, 0, w]) for (const dx of [-1, 0, 1]) { if (!dx && !dy) continue; if ((dx < 0 && !x) || (dx > 0 && x === w - 1)) continue; const b = j + dy + dx; if (b < 0 || b >= N || pg[b] < 0) continue; if (pg[b] === pg[j]) same++; else t.set(pg[b], (t.get(pg[b]) || 0) + 1); }
    if (same < 2 && t.size) fix.push([j, [...t].sort((a, b) => b[1] - a[1])[0][0]]); }
  for (const [j, k] of fix) pg[j] = k;
  // with the head's own 3D model seen like the portrait (portraitLabels), the parts say what each colour is
  const core = labels3d && byModel(rgba, w, h, groups, cl, pcs, pg, labels3d), fixed = new Uint8Array(N);
  // the player's own fixes: [x, y, group id or '' (its own colour)], each the patch of one portrait colour under that point
  for (const [x, y, id] of fixes) {
    const j0 = y * w + x; if (!(j0 >= 0 && j0 < N) || rgba[4 * j0 + 3] < 128) continue;
    // the patch: the pixels around it of the same group and near its colour, so a shadow's few tones go at once
    const k = id ? groups.findIndex(g => g.id === id) : -1, was = pg[j0], c0 = [rgba[4 * j0], rgba[4 * j0 + 1], rgba[4 * j0 + 2]], seen = new Uint8Array(N), px = [j0]; seen[j0] = 1;
    for (let q = 0; q < px.length; q++) { const a = px[q], ax = a % w;
      for (const b of [ax > 0 ? a - 1 : -1, ax < w - 1 ? a + 1 : -1, a - w, a + w]) if (b >= 0 && b < N && !seen[b] && rgba[4 * b + 3] >= 128 && pg[b] === was && d2([rgba[4 * b], rgba[4 * b + 1], rgba[4 * b + 2]], c0) < 30 ** 2) { seen[b] = 1; px.push(b); } }
    for (const a of px) { pg[a] = k; fixed[a] = 1; }
  }
  if (core) return paintEdges(rgba, w, h, groups, to, pg, core, fixed);
  for (let j = 0; j < N; j++) {
    const k = pg[j]; if (k < 0) continue; const g = groups[k]; if (!to[g.id]) continue;
    const i = 4 * j, c = paint([rgba[i], rgba[i + 1], rgba[i + 2]], g, hex(to[g.id])); rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2];
  }
  return rgba;
}
// Each portrait colour is one part's nearly everywhere (a hair shadow is never skin), so the model votes by colour and by patch, not
// pixel by pixel: it is a few pixels off at the outlines. Fills pg (a group, -1 none) and returns the pixels inside a patch (not edges)
function byModel(rgba, w, h, groups, cl, pcs, pg, lab) {
  const N = w * h, K = groups.length, at = j => [rgba[4 * j], rgba[4 * j + 1], rgba[4 * j + 2]], on = j => rgba[4 * j + 3] >= 128;
  // every visible pixel has a colour here: the greys, whites and blacks too, by brightness
  const C = pcs.length, c2 = new Int16Array(N).fill(-1), cols = pcs.map(c => c.rgb).concat([0, 60, 110, 150, 190, 225, 250].map(v => [v, v, v]));
  for (let j = 0; j < N; j++) if (on(j)) { if (cl[j] >= 0) c2[j] = cl[j]; else { const v = Math.max(...at(j)); c2[j] = C + (v < 30 ? 0 : v < 85 ? 1 : v < 130 ? 2 : v < 170 ? 3 : v < 208 ? 4 : v < 238 ? 5 : 6); } }
  const grey = k => k >= C, isEye = groups.map(g => g.kind === 'iris'), blackOk = groups.some(g => g.black || Math.max(...g.rgb) < 40);
  const core = new Uint8Array(N), patch = new Int32Array(N).fill(-1), patches = [];
  for (let j = 0; j < N; j++) { if (c2[j] < 0) continue; let n = 0; const x = j % w; for (const dy of [-w, 0, w]) for (const dx of [-1, 0, 1]) { const b = j + dy + dx; if (x + dx >= 0 && x + dx < w && b >= 0 && b < N && c2[b] === c2[j]) n++; } core[j] = n >= 6 ? 1 : 0;
    if (patch[j] >= 0) continue; const id = patches.length, px = [j]; patch[j] = id;
    for (let q = 0; q < px.length; q++) { const a = px[q], ax = a % w; for (const b of [ax > 0 ? a - 1 : -1, ax < w - 1 ? a + 1 : -1, a - w, a + w]) if (b >= 0 && b < N && patch[b] < 0 && c2[b] === c2[j]) { patch[b] = id; px.push(b); } }
    patches.push(px); }
  // votes: K groups + none
  const votes = px => { const v = new Float32Array(K + 1); let n = 0; for (const j of px) { const l = lab[j]; if (l === -2 || l >= 0 && isEye[l]) continue; n++; if (l < 0) v[K]++; else v[l]++; } if (n) for (let k = 0; k <= K; k++) v[k] /= n; return [v, n]; };
  const byCol = cols.map(() => []); for (let j = 0; j < N; j++) if (c2[j] >= 0) byCol[c2[j]].push(j); const cv = byCol.map(votes);
  const prior = cols.map((c, n) => groups.map(g => Math.exp(-Math.sqrt(shaded(c, g.rgb)) / 55)).concat([grey(n) ? 0.8 : 0.2]));
  for (const px of patches) {
    const c = c2[px[0]]; if (c === C && !blackOk) { for (const j of px) pg[j] = -1; continue; }   // the black lines
    const [pv, pn] = votes(px), [av, an] = cv[c]; if (!pn && !an) continue;   // not on the model (a neck, a collar): what the colours said
    const u = pn / (pn + 60), sc = [...prior[c]].map((p, k) => p * (u * pv[k] + (1 - u) * av[k])); const ord = [...sc.keys()].sort((a, b) => sc[b] - sc[a]), [a, b] = ord; if (!(sc[a] > 0)) continue;
    const mixed = pn > 80 && pv[b] > 0.2 && sc[b] > 0.35 * sc[a];   // one colour on both sides (hair and skin of the same tone): the model draws the limit
    for (const j of px) { const l = lab[j] < 0 ? K : lab[j], k = mixed && l === b && lab[j] > -2 ? b : a; pg[j] = k === K ? -1 : k; }
  }
  // the irises: near where the model has them, their own colours
  const blobs = on => { const seen = new Uint8Array(N), all = []; for (let j = 0; j < N; j++) { if (!on[j] || seen[j]) continue; const q = [j]; seen[j] = 1; for (let i = 0; i < q.length; i++) { const x = q[i] % w; for (const b of [x > 0 ? q[i] - 1 : -1, x < w - 1 ? q[i] + 1 : -1, q[i] - w, q[i] + w]) if (b >= 0 && b < N && on[b] && !seen[b]) { seen[b] = 1; q.push(b); } } all.push(q); }
    return all; };
  const biggest = (all, min) => { const top = Math.max(0, ...all.map(q => q.length)); return all.filter(q => q.length >= min * top); };
  groups.forEach((g, k) => { if (!isEye[k]) return; const own = biggest(blobs(Uint8Array.from(lab, l => l === k)), 0.25).flat(); if (own.length < 8) return;   // a stray texel is no eye
    const far = new Uint8Array(N).fill(99); for (const j of own) { const x = j % w, y = (j / w) | 0; for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) { const X = x + dx, Y = y + dy, b = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h) far[b] = Math.min(far[b], Math.max(Math.abs(dx), Math.abs(dy))); } }
    const hit = new Uint8Array(N); for (let j = 0; j < N; j++) { if (far[j] > 14 || !on(j) || patches[patch[j]].length > Math.max(200, 3 * own.length)) continue;   // a patch that big is hair or skin
      const px = at(j), v = Math.max(...px); if (g.cols.some(c => d2(px, c) < 42 ** 2 || (patches[patch[j]].length <= Math.max(60, own.length) && v > 40 && v < Math.max(...c) && shaded(px, c) < 22 ** 2 && hsv(...c)[1] > 0.2))) hit[j] = 1; }
    // the picture's face may be a little off the model's: further only when nothing is found near
    const all = blobs(hit).filter(q => q.length < 2 * own.length + 60); for (const R of [3, 8, 14]) { const eye = biggest(all.filter(q => q.some(j => far[j] <= R)), 0.2).flat(); if (eye.length < 0.3 * own.length && R < 14) continue; for (const j of eye) pg[j] = k; break; } });
  return core;
}
// the portrait's new colours: inside the patches each pixel its group's; an edge is the same blend of its two sides' new colours
function paintEdges(rgba, w, h, groups, to, pg, core, fixed) {
  const N = w * h, src = new Uint8ClampedArray(rgba), at = j => [src[4 * j], src[4 * j + 1], src[4 * j + 2]], T = groups.map(g => to[g.id] ? hex(to[g.id]) : null);
  const dye = (px, k) => k >= 0 && T[k] ? paint(px, groups[k], T[k]) : px;
  for (let j = 0; j < N; j++) {
    if (!src[4 * j + 3]) continue; const px = at(j); let out = null;
    if (!core[j] && !fixed[j]) {
      const x = j % w, y = (j / w) | 0, near = []; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy, b = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && core[b] && src[4 * b + 3] >= 128) { const c = at(b), k = pg[b]; if (!near.some(o => o.k === k && d2(o.c, c) < 200)) near.push({ k, c }); } }
      if (near.length && near.every(o => o.k === near[0].k)) out = groups[pg[j]] && groups[pg[j]].kind === 'iris' ? null : dye(px, near[0].k);
      else if (near.length) { near.push({ k: -1, c: [0, 0, 0] }); let best = null;
        for (let a = 0; a < near.length; a++) for (let b = a + 1; b < near.length; b++) { const A = near[a].c, B = near[b].c, v = A.map((q, i) => q - B[i]), L = v.reduce((s, q) => s + q * q, 0) || 1, t = Math.max(0, Math.min(1, v.reduce((s, q, i) => s + q * (px[i] - B[i]), 0) / L)), e = d2(px, B.map((q, i) => q + t * v[i])); if (!best || e < best.e) best = { e, t, a: near[a], b: near[b] }; }
        const A = dye(best.a.c, best.a.k), B = dye(best.b.c, best.b.k); if (best.e < 30 ** 2) out = px.map((q, i) => q + best.t * (A[i] - best.a.c[i]) + (1 - best.t) * (B[i] - best.b.c[i])); }
    }
    if (!out) out = dye(px, pg[j]);
    for (let c = 0; c < 3; c++) rgba[4 * j + c] = Math.max(0, Math.min(255, Math.round(out[c])));
  }
  return rgba;
}
// a texture's pixels as indexes of the palette's groups (-1: none), for the 3D labels of the portrait
function labelTexture(rgba, groups, tex, W = Math.sqrt(rgba.length / 2)) {
  const eyes = groups.filter(g => g.tex === tex && g.kind === 'iris'), eye = eyes.length ? irisMask(rgba, W, eyes) : null;
  const all = groups.map((g, k) => [g, k]).filter(([g]) => g.tex === tex && g.kind !== 'iris'), gs = all.map(([g]) => g), out = new Int16Array(rgba.length / 4).fill(-1), memo = new Map();
  for (let i = 0; i < rgba.length; i += 4) { if (eye && eye[i / 4]) { out[i / 4] = groups.indexOf(eyes[eye[i / 4] - 1]); continue; } const key = rgba[i] << 16 | rgba[i + 1] << 8 | rgba[i + 2]; let k = memo.get(key); if (k === undefined) { const n = nearest(rgba, i, gs, tex); k = n >= 0 ? all[n][1] : -1; memo.set(key, k); } out[i / 4] = k; }
  return out;
}
// shortcut: the face meshes read the face sheet (4 x 2 expressions) with their uv doubled unless they fit in one cell; found by
// trying scales on Byron, Samguk Han and Nathan Jones. A mouth mesh reaching v 0.51 (Samguk's) is still one cell: with the old
// 0.51 limit it was doubled and drew a second pair of eyes; Oliviero Albizzi's eyes (u to 0.274) were doubled out of sight with 0.26. Read the material's own uv transform (g4md) if a head still looks wrong
function faceUv(m) {
  if (m.part !== '_10') return [1, 1]; let u = 0, v = 0; for (let i = 0; i < m.uv.length; i += 2) { u = Math.max(u, m.uv[i]); v = Math.max(v, m.uv[i + 1]); }
  return u > 0.3 || v > 0.55 ? [2, 2] : [1, 1];   // Oliviero Albizzi's eyes reach u 0.274: one cell
}
// the place of the drawn model (L, R x R) on the portrait where the skins of both overlap most, or null
function bySkin(L, R, img, groups, outline) {
  const W = img.w, sk = groups.findIndex(g => g.kind === 'skin'), g = groups[sk], d = img.data; if (!g) return null;
  const P = new Uint8Array(W * W); for (let j = 0; j < W * W; j++) if (d[4 * j + 3] > 128 && d2([d[4 * j], d[4 * j + 1], d[4 * j + 2]], g.rgb) < 36 ** 2) P[j] = 1;
  const mom = (on, n) => { let c = 0, x = 0, y = 0, q = 0; for (let j = 0; j < n * n; j++) if (on(j)) { c++; x += j % n; y += Math.floor(j / n); } if (!c) return null; x /= c; y /= c; for (let j = 0; j < n * n; j++) if (on(j)) q += (j % n - x) ** 2 + (Math.floor(j / n) - y) ** 2; return { c, x, y, r: Math.sqrt(q / c) }; };
  const a = mom(j => P[j], W), b = mom(j => L[j] === sk, R); if (!a || !b || a.c < 300 || b.c < 100) return null;
  const score = (sc, tx, ty, step) => { let i = 0, u = 0; for (let y = 0; y < W; y += step) for (let x = 0; x < W; x += step) { const rx = Math.floor((x - tx) / sc), ry = Math.floor((y - ty) / sc), m = rx >= 0 && ry >= 0 && rx < R && ry < R && L[ry * R + rx] === sk, p = P[y * W + x]; if (m && p) i++; if (m || p) u++; } return u ? i / u : 0; };
  let best = { iou: 0 }; const s1 = a.r / b.r;
  const look = (s0, x0, y0, ds, dt, n, step) => { for (let i = -n; i <= n; i++) for (let u = -n; u <= n; u++) for (let v = -n; v <= n; v++) { const sc = s0 * (1 + i * ds), tx = x0 - b.x * sc + u * dt, ty = y0 - b.y * sc + v * dt, iou = score(sc, tx, ty, step); if (iou > best.iou) best = { iou, sc, tx, ty }; } };
  look(s1, a.x, a.y, 0.05, 4, 5, 3); if (best.iou) look(best.sc, best.tx + b.x * best.sc, best.ty + b.y * best.sc, 0.015, 1, 3, 1);
  if (outline && outline.iou >= 0.8 && score(outline.sc, outline.tx, outline.ty, 1) > best.iou - 0.04) return outline;
  return best.iou >= 0.6 ? best : null;
}
// the head's model (parseG4M's meshes, in rest) drawn from the front with each texel's group (-1 none, -2 nothing drawn), then
// moved and scaled onto the portrait (w x w, its alpha) where the two outlines overlap most; a third part (_30: a cape, a scarf)
// is drawn but not used to fit, the portrait shows little of it. tex: { _10, _20, _30 } decoded.
function portraitLabels(meshes, tex, groups, img) {
  const R = 256, lab = {}; for (const k in tex) if (tex[k]) lab[k] = labelTexture(tex[k].data, groups, k.slice(1));
  const mn = [1e9, 1e9], mx = [-1e9, -1e9];
  for (const m of meshes) if (m.part !== '_30') for (let i = 0; i < m.pos.length; i += 3) for (let c = 0; c < 2; c++) { mn[c] = Math.min(mn[c], m.pos[i + c]); mx[c] = Math.max(mx[c], m.pos[i + c]); }
  const s0 = (R - 8) / Math.max(mx[0] - mn[0], mx[1] - mn[1]), cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2;
  const L = new Int16Array(R * R).fill(-2), Z = new Float32Array(R * R).fill(-1e9), F = new Uint8Array(R * R);   // F: drawn by a part used to fit
  for (const m of meshes) {
    const k = tex[m.part] ? m.part : '_20', T = tex[k], lb = lab[k], [su, sv] = faceUv(m), fit = m.part !== '_30';
    const P = i => [R / 2 + (m.pos[3 * i] - cx) * s0, R / 2 - (m.pos[3 * i + 1] - cy) * s0, m.pos[3 * i + 2]];
    for (let f = 0; f < m.idx.length; f += 3) {
      const ia = m.idx[f], ib = m.idx[f + 1], ic = m.idx[f + 2], a = P(ia), b = P(ib), d = P(ic);
      const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), x1 = Math.min(R - 1, Math.ceil(Math.max(a[0], b[0], d[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), y1 = Math.min(R - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, w1 = ((d[0] - a[0]) * (py - a[1]) - (d[1] - a[1]) * (px - a[0])) / -area, w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area, w0 = 1 - w1 - w2;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue; const z = w0 * a[2] + w1 * b[2] + w2 * d[2], j = y * R + x; if (z <= Z[j]) continue;
        let u = (w0 * m.uv[2 * ia] + w1 * m.uv[2 * ib] + w2 * m.uv[2 * ic]) * su, v = (w0 * m.uv[2 * ia + 1] + w1 * m.uv[2 * ib + 1] + w2 * m.uv[2 * ic + 1]) * sv; u -= Math.floor(u); v -= Math.floor(v);
        const ti = Math.min(T.h - 1, Math.floor(v * T.h)) * T.w + Math.min(T.w - 1, Math.floor(u * T.w)); if (T.data[4 * ti + 3] < 128) continue;
        Z[j] = z; L[j] = lb[ti]; F[j] = fit ? 1 : 0;
      }
    }
  }
  const W = img.w, A = new Uint8Array(W * W); for (let j = 0; j < W * W; j++) A[j] = img.data[4 * j + 3] > 128 ? 1 : 0;
  const box = (on, n) => { let t = 1e9, l = 1e9, r = -1, b = -1; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on(y * n + x)) { t = Math.min(t, y); b = Math.max(b, y); l = Math.min(l, x); r = Math.max(r, x); } return { t, l, r, b }; };
  const bp = box(j => A[j], W), br = box(j => F[j], R); if (br.r < 0 || bp.r < 0) return null;
  const s1 = (bp.r - bp.l) / (br.r - br.l); let best = null;
  for (let ds = -0.12; ds <= 0.121; ds += 0.02) { const sc = s1 * (1 + ds);
    for (let dx = -12; dx <= 12; dx += 2) for (let dy = -12; dy <= 12; dy += 2) {
      const tx = bp.l - br.l * sc + dx, ty = bp.t - br.t * sc + dy, bottom = ty + br.b * sc; let inter = 0, uni = 0;
      for (let y = 0; y < Math.min(W, bottom); y += 2) for (let x = 0; x < W; x += 2) { const rx = Math.floor((x - tx) / sc), ry = Math.floor((y - ty) / sc), r = rx >= 0 && ry >= 0 && rx < R && ry < R && F[ry * R + rx], p = A[y * W + x]; if (r && p) inter++; if (r || p) uni++; }
      if (uni && (!best || inter / uni > best.iou)) best = { iou: inter / uni, sc, tx, ty };
    } }
  best = bySkin(L, R, img, groups, best) || (best && best.iou >= 0.8 ? best : null);   // the hair may hang another way or be cut off in the picture: the face says more
  if (!best) return null;   // the model does not match the picture: colours only
  const out = new Int16Array(W * W).fill(-2);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const rx = Math.floor((x - best.tx) / best.sc), ry = Math.floor((y - best.ty) / best.sc); if (rx >= 0 && ry >= 0 && rx < R && ry < R) out[y * W + x] = L[ry * R + rx]; }
  return out;
}
// a head's or hair's g4mg with every vertex kept inside a helmet, so nothing sticks out of it. fit (accessory.json, metres in model
// space): the ellipsoid's centre and radii; below: under its centre too (a full-face helmet), else only what the brim covers
function fitHead(md, mg, { centre, radii, below, size = 1 }) {
  const m = new DataView(md.buffer, md.byteOffset, md.byteLength), out = Uint8Array.from(mg), g = new DataView(out.buffer);
  const soft = n => n > 0.85 ? 0.85 + 0.15 * (1 - Math.exp((0.85 - n) / 0.15)) : n;   // the last 15 % holds all that was outside: the locks keep their order
  for (let k = 0; k < m.getUint16(0x20, true); k++) {
    const e = 0xA0 + k * 0x50, first = m.getUint32(e, true), n = m.getUint32(e + 8, true), stride = m.getUint8(e + 0x3E);
    for (let v = 0; v < n; v++) {
      const o = first + v * stride, q = centre.map((c, i) => (g.getFloat32(o + 4 * i, true) - c) / radii[i]);
      if (q[1] >= 0) { const l = Math.hypot(...q), s = l ? soft(l) / l : 1; q.forEach((x, i) => { q[i] = x * s; }); }
      else {
        const l = Math.hypot(q[0], q[2]), room = Math.max(Math.sqrt(Math.max(1 - q[1] * q[1], 0)), 0.78), w = below ? 1 : Math.min(Math.max((q[1] * radii[1] / size + 0.035) / 0.025, 0), 1);
        const s = l ? 1 + (soft(l / room) * room / l - 1) * w : 1; q[0] *= s; q[2] *= s;
      }
      q.forEach((x, i) => g.setFloat32(o + 4 * i, centre[i] + x * radii[i], true));
    }
  }
  return out;
}
// where a head's eyes are (metres in model space): [the bottom, the middle] of the whites on its face sheet, found on its face meshes. null: no whites
function eyesAt(meshes, { data, w, h }) {
  const box = eyeWhites(data, w); if (!box) return null;
  const out = [box[3], (box[1] + box[3]) / 2].map(row => { const at = [0.25, 0.75].map(k => {
    const u = (box[0] + (box[2] - box[0]) * k) / w, v = row / h; let y = null, least = Infinity;   // the smallest triangle on the sheet is the face's: the others are stretched over all of it
    for (const m of meshes) if (m.part === '_10') { const [su, sv] = faceUv(m), P = i => [m.uv[2 * i] * su - u, m.uv[2 * i + 1] * sv - v];
      for (let i = 0; i < m.idx.length; i += 3) {
        const t = [...m.idx.subarray(i, i + 3)], [a, b, c] = t.map(P), q = [b[0] * c[1] - b[1] * c[0], c[0] * a[1] - c[1] * a[0], a[0] * b[1] - a[1] * b[0]], s = q[0] + q[1] + q[2];
        if (s && Math.abs(s) < least && q.every(x => x / s >= 0)) { least = Math.abs(s); y = t.reduce((n, j, k) => n + m.pos[3 * j + 1] * q[k] / s, 0); }
      } }
    return y; }).filter(y => y !== null);
  return at.length ? at.reduce((a, b) => a + b) / at.length : null; });
  return out.includes(null) ? null : out;
}
// where an accessory modelled for the normal rig goes on a head: { scale, y0, y1, dz }, for move(). Each rig (0 normal, 1 small, 2 tall,
// 3 big) has its heads at a height of its own. The model already clears a face of 120 mm (half its width at the eyes), 136 mm (depth)
// and 100 mm (eyes to chin): a bigger one makes it grow, and dz brings it forward where the face would still come through it
const EYES = [1.3715, 1.02, 1.612, 1.907];
// meshes seen from the front: at(x, y) = the z of their nearest surface (-1: nothing there), on a grid of 2 mm
function frontOf(meshes, y0, put = p => p) {
  const N = 400, Z = new Float32Array(N * N).fill(-1);
  for (const m of meshes) for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => { const j = 3 * m.idx[i + k], p = put([m.pos[j], m.pos[j + 1], m.pos[j + 2]]); return [p[0] / 0.002 + N / 2, (p[1] - y0) / 0.002, p[2]]; }), s = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (!s) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(N - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(N - 1, Math.max(a[0], b[0], c[0])); x++) {
      const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / s, v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / s; if (u >= 0 && v >= 0 && u + v <= 1) Z[y * N + x] = Math.max(Z[y * N + x], u * a[2] + v * b[2] + (1 - u - v) * c[2]); }
  }
  return (x, y) => { const c = Math.round(x / 0.002) + N / 2, r = Math.round((y - y0) / 0.002); return c < 0 || r < 0 || c >= N || r >= N ? -1 : Z[r * N + c]; };
}
function place(meshes, eye, group, { eyes, fit }, acc) {
  const low = EYES[group] - 0.3, at = frontOf(meshes.filter(m => m.part === '_10'), low), [e, mid] = eye || [EYES[group], EYES[group] + (group === 3 ? 0.04 : 0.025)], row = [...Array(400).keys()].map(k => (k - 200) * 0.002);
  const depth = Math.max(...row.map(x => at(x, e))), half = Math.max(0, ...row.filter(x => at(x, e) > 0.3 * depth).map(Math.abs));
  let chin = 0; while (chin < 0.3 && [-0.01, 0, 0.01].some(x => at(x, e - chin) > 0.3 * depth)) chin += 0.002;
  const sx = Math.max(1, half / 0.12), sz = Math.max(1, depth / 0.136), scale = [sx, Math.max(1, Math.min(chin / 0.1, 1.3 * sx)), sz];
  const above = acc.every(m => m.pos.every((y, i) => i % 3 !== 1 || y > EYES[0] + 0.03));   // horns, a hard hat: nothing of it over the face
  // glasses go by the bottom of the eyes; what covers the face by their middle (its own are at 1.3965); the rest by the head
  const [y0, y1] = eyes ? [eyes, e] : !fit && !above && group ? [1.3965, mid] : [EYES[0], group === 3 ? e : EYES[group]];
  if (group === 3 && !meshes.length) return { scale: [1.7, 1.7, 1.5], y0, y1, dz: 0 };   // no files of that head: the usual big one
  if (group === 3) { const all = frontOf(meshes, low); let top = 0.5; while (top > 0.1 && ![-0.5, 0.5].some(k => all(k * half, e + top) > -1)) top -= 0.002;
    // big heads can be flat: horns go by the crown; a hard hat hides the hair, so it goes by the face too; a mask keeps under the crown
    if (above) scale[1] = Math.max(1.1, Math.min(top / 0.25, fit ? (sx + sz) / 2 : Infinity)); else if (!fit) scale[1] = Math.max(1, Math.min(scale[1], (top + e - mid) / 0.1)); }
  let dz = 0, down = 0;
  if (group === 3 && fit && !above) down = Math.min(0.02 * scale[1], Math.max(0, chin - 0.088 * scale[1]));   // a helmet over the whole head goes down to the chin (its own rim is 88 mm under the eyes)
  if (!fit) { const on = frontOf(acc, low, p => [p[0] * scale[0], (p[1] - y0) * scale[1] + y1, p[2] * scale[2]]);
    for (const x of row) if (Math.abs(x) < 0.75 * half) for (let y = e - chin; y < (group ? mid : e) + 0.04 * scale[1]; y += 0.002) { const z = on(x, y); if (z > 0.3 * depth) dz = Math.max(dz, at(x, y) - z); } }
  return { scale, y0, y1: y1 - down, dz };
}
// a model { md, mg } moved to that place: its vertices, its normals (they follow the scale) and its boxes (centre, half size)
function move(md, mg, { scale, y0, y1, dz }) {
  const m0 = Uint8Array.from(md), m = new DataView(m0.buffer), out = Uint8Array.from(mg), g = new DataView(out.buffer);
  const put = (d, o) => [0, y0, 0].forEach((c, i) => d.setFloat32(o + 4 * i, (d.getFloat32(o + 4 * i, true) - c) * scale[i] + [0, y1, dz][i], true));
  const box = o => { put(m, o); scale.forEach((s, i) => m.setFloat32(o + 16 + 4 * i, m.getFloat32(o + 16 + 4 * i, true) * s, true)); };
  box(0x30);
  for (let k = 0; k < m.getUint16(0x20, true); k++) { const e = 0xA0 + k * 0x50; box(e + 0x10); for (let v = 0; v < m.getUint32(e + 8, true); v++) {
    const o = m.getUint32(e, true) + v * m.getUint8(e + 0x3E); put(g, o);
    if (scale.some(s => s !== scale[0])) for (const [at, p] of [[12, -1], [20, -1], [28, 1]]) { const n = scale.map((s, i) => g.getInt16(o + at + 2 * i, true) * s ** p), l = Math.hypot(...n) || 1; n.forEach((x, i) => g.setInt16(o + at + 2 * i, Math.round(x / l * 32767), true)); }
  } }
  return { md: m0, mg: out };
}
return { crc32, copyG4tx, copyG4md, fitHead, eyesAt, place, move, palette, follows, labelTexture, faceUv, portraitLabels, recolorTexture, recolorPortrait };
})();
if (typeof module !== 'undefined') module.exports = { HEAD };

