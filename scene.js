// 3D scene: the 1928 map as the ground, one building per business.
// Units are metres. x = east, z = south, y = up. Shapes and heights are estimated from the photos.
const Scene3D = (() => {
const T = THREE, D2R = Math.PI / 180;
const LAT0 = 39.13, K = Math.cos(LAT0 * D2R), R = 6378137;
const SHEET = {w: 117.15986188792392, e: 117.24754197067756, n: 39.17697029932246, s: 39.08158009531799};
const mx = lon => R * lon * D2R, my = lat => R * Math.log(Math.tan(Math.PI / 4 + lat * D2R / 2));
const CX = (mx(SHEET.w) + mx(SHEET.e)) / 2, CY = (my(SHEET.n) + my(SHEET.s)) / 2;
const toXZ = (lat, lon) => [(mx(lon) - CX) * K, -(my(lat) - CY) * K];

// ---------- geometry builder: everything in one mesh per building, coloured per vertex ----------
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, col, na, nb, nc) {
    const k = new T.Color(col);
    if (!na) {
      const u = new T.Vector3().subVectors(b, a), v = new T.Vector3().subVectors(c, a);
      na = nb = nc = u.cross(v).normalize();
    }
    for (const [q, m] of [[a, na], [b, nb], [c, nc]]) { this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z); this.c.push(k.r, k.g, k.b); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // footprint polygon [[x,z],...] starting front-left, going front-right, then back
  extrude(P, y, h, col, under) {
    const V = (p, yy) => new T.Vector3(p[0], yy, p[1]);
    P.forEach((a, i) => { const b = P[(i + 1) % P.length]; this.quad(V(a, y), V(b, y), V(b, y + h), V(a, y + h), col); });
    for (let i = 1; i < P.length - 1; i++) { this.tri(V(P[0], y + h), V(P[i], y + h), V(P[i + 1], y + h), col); if (under) this.tri(V(P[0], y), V(P[i + 1], y), V(P[i], y), col); }
  }
  box(x, y, z, w, h, d, col) { this.extrude(rect(w, d, x, z), y, h, col, true); }
  cyl(x, y, z, r, h, col, n = 10, r2 = r) {
    const pt = (i, rr, yy) => new T.Vector3(x + rr * Math.sin(i / n * 2 * Math.PI), yy, z + rr * Math.cos(i / n * 2 * Math.PI));
    for (let i = 0; i < n; i++) {
      const a = pt(i, r, y), b = pt(i + 1, r, y), c = pt(i + 1, r2, y + h), d = pt(i, r2, y + h);
      const n1 = new T.Vector3(a.x - x, 0, a.z - z).normalize(), n2 = new T.Vector3(b.x - x, 0, b.z - z).normalize();
      this.tri(a, b, c, col, n1, n2, n2); this.tri(a, c, d, col, n1, n2, n1);
      if (r2 > .05) this.tri(new T.Vector3(x, y + h, z), d, c, col);
    }
  }
  dome(x, y, z, r, col, k = 1, n = 20) {
    const m = 7, f = (i, j) => { const a = i / n * 2 * Math.PI, e = j / m * Math.PI / 2, N = new T.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); return [new T.Vector3(x + r * N.x, y + r * k * N.y, z + r * N.z), N]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const [a, na] = f(i, j), [b, nb] = f(i + 1, j), [c, nc] = f(i + 1, j + 1), [d, nd] = f(i, j + 1);
      this.tri(a, b, c, col, na, nb, nc); if (j < m - 1) this.tri(a, c, d, col, na, nc, nd);
    }
  }
  // triangular prism, ridge running front to back
  gable(x, y, z, w, h, d, col, roof = col, over = 0) {
    const v = (a, b, c) => new T.Vector3(a, b, c), l = x - w / 2, r = x + w / 2, f = z + d / 2, b = z - d / 2, t = y + h;
    this.tri(v(l, y, f), v(r, y, f), v(x, t, f), col); this.tri(v(r, y, b), v(l, y, b), v(x, t, b), col);
    const o = over, s = o * h / (w / 2);
    this.quad(v(r + o, y - s, f + o), v(r + o, y - s, b - o), v(x, t + .15, b - o), v(x, t + .15, f + o), roof);
    this.quad(v(l - o, y - s, b - o), v(l - o, y - s, f + o), v(x, t + .15, f + o), v(x, t + .15, b - o), roof);
    if (o) { this.quad(v(l - o, y - s, b - o), v(x, t + .1, b - o), v(x, t + .1, f + o), v(l - o, y - s, f + o), roof); this.quad(v(r + o, y - s, f + o), v(x, t + .1, f + o), v(x, t + .1, b - o), v(r + o, y - s, b - o), roof); }
  }
  // sloped roof between footprint P and the same footprint moved inwards
  hip(P, y, h, inset, col) {
    const Q = offset(P, -inset), V = (p, yy) => new T.Vector3(p[0], yy, p[1]);
    P.forEach((a, i) => { const j = (i + 1) % P.length; this.quad(V(a, y), V(P[j], y), V(Q[j], y + h), V(Q[i], y + h), col); });
    for (let i = 1; i < Q.length - 1; i++) this.tri(V(Q[0], y + h), V(Q[i], y + h), V(Q[i + 1], y + h), col);
  }
  // window on the edge a->b, centre at distance u from a
  win(a, b, u, y, w, h, arch, glass, frame, off = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    const at = (s, yy, o) => new T.Vector3(a[0] + dx * s - dz * (o + off), yy, a[1] + dz * s + dx * (o + off));
    const pane = (ww, y0, y1, o, col, ar) => {
      this.quad(at(u - ww / 2, y0, o), at(u + ww / 2, y0, o), at(u + ww / 2, y1, o), at(u - ww / 2, y1, o), col);
      if (ar) for (let i = 0; i < 8; i++) { const p = q => at(u + ww / 2 * Math.cos(q), y1 + ww / 2 * Math.sin(q), o); this.tri(at(u, y1, o), p(i * Math.PI / 8), p((i + 1) * Math.PI / 8), col); }
    };
    const top = arch ? y + h - w / 2 : y + h;
    if (frame) pane(w + .55, y - .3, top + (arch ? 0 : .3), .07, frame, arch);
    pane(w, y, top, .14, glass, arch);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
}
const rect = (w, d, x = 0, z = 0) => [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]];
const ngon = (r, n, x = 0, z = 0) => Array.from({length: n}, (_, i) => { const a = -Math.PI / n + i / n * 2 * Math.PI; return [x + r * Math.sin(a), z + r * Math.cos(a)]; });
const offset = (P, e) => P.map((p, i) => {
  const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length];
  const n = (s, t) => { const L = Math.hypot(t[0] - s[0], t[1] - s[1]); return [-(t[1] - s[1]) / L, (t[0] - s[0]) / L]; };
  const n1 = n(a, p), n2 = n(p, b), k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
  return [p[0] + e * (n1[0] + n2[0]) / k, p[1] + e * (n1[1] + n2[1]) / k];
});
// footprint with its front-right corner cut (cham) or rounded (curve)
const corner = (w, d, r, round) => {
  const P = [[-w / 2, d / 2]], X = w / 2, Z = d / 2;
  if (!round) P.push([X - r, Z], [X, Z - r]);
  else for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; P.push([X - r + r * Math.sin(a), Z - r + r * Math.cos(a)]); }
  P.push([X, -Z], [-X, -Z]); return P;
};

const GL = '#2b3238';
// ---------- the general building ----------
function build(s) {
  const g = new Geo(), fh = s.fh || 4.2, H = s.f * fh, tr = s.trim, P = s.r ? corner(s.w, s.d, s.r, s.round) : rect(s.w, s.d), Z = s.d / 2;
  g.extrude(offset(P, .35), 0, .9, s.base || tr);
  g.extrude(P, 0, H, s.wall);
  if (s.low) g.extrude(offset(P, .12), 0, fh * (s.lowF || 1), s.low);
  for (let f = 1; f < s.f; f++) if (!s.plainBands) g.extrude(offset(P, .22), f * fh - .2, .35, tr, true);
  if (!s.noWin) P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); const small = s.round && L < 2.6 && L > 1.3; if (L < 2.2 && !small || small && i % 2 === 0) return;
    const n = Math.max(1, Math.round((L - 1) / (s.bay || 4)));
    for (let f = 0; f < s.f; f++) for (let k = 0; k < n; k++) {
      const arch = (s.arch || '').includes(f), ww = Math.min(L / n * (small ? .74 : .62), s.ww || 1.9);
      g.win(a, b, (k + .5) * L / n, f * fh + (f ? 1 : 1.2), ww, fh * (f ? .6 : .62), arch, s.glass || GL, s.frame === undefined ? tr : s.frame, s.low && f < (s.lowF || 1) ? .12 : 0);
    }
  });
  let top = H;
  g.extrude(offset(P, s.eave || .9), top, .7, s.corn || tr, true); top += .7;
  if (s.att) { g.extrude(offset(P, -.6), top, s.att, s.attC || s.wall); g.extrude(offset(P, -.2), top + s.att, .4, tr, true); top += s.att + .4; }
  if (s.hip) { g.hip(offset(P, .3), top, s.hip[0], s.hip[1], s.hip[2]); }
  if (s.par) P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(L / 1.1)); for (let k = 0; k < n; k++) { const t = (k + .5) / n; g.box(a[0] + (b[0] - a[0]) * t, top, a[1] + (b[1] - a[1]) * t, .45, 1.1, .45, tr); } });
  if (s.par) { const Q = offset(P, .3), q = offset(P, -.3); Q.forEach((a, i) => { const j = (i + 1) % Q.length, v = (p, y) => new T.Vector3(p[0], y, p[1]); g.quad(v(a, top + 1.1), v(Q[j], top + 1.1), v(q[j], top + 1.1), v(q[i], top + 1.1), tr); g.quad(v(a, top + 1.05), v(Q[j], top + 1.05), v(Q[j], top + 1.35), v(a, top + 1.35), tr); }); }
  if (s.col) {
    const c = s.col, y = c.y || .9, h = c.h, o = c.out || 1.8, r = c.r || .75, z = Z + o;
    if (y < 2) g.box(0, 0, Z + o / 2 + .8, c.span + 3, .9, o + 2.4, tr); else g.box(0, y - .5, Z + o / 2 + .3, c.span + 1.6, .5, o + 1.4, tr);
    for (let i = 0; i < c.n; i++) { const x = c.n > 1 ? -c.span / 2 + i * c.span / (c.n - 1) : 0; g.cyl(x, y, z, r, h, tr, 12, r * .88); g.box(x, y + h - .5, z, r * 2.5, .5, r * 2.3, tr); g.box(x, y, z, r * 2.5, .4, r * 2.5, tr); }
    g.box(0, y + h, Z + o / 2 + .4, c.span + r * 3, 1.7, o + r * 2, tr);
    if (c.ped) g.gable(0, y + h + 1.7, Z + o / 2 + .4, c.span + r * 3 + 1, c.ped, o + r * 2 + .6, tr);
    if (c.wing) for (const q of [-1, 1]) { g.box(q * (s.w / 2 - c.wing / 2), 0, Z + o / 2, c.wing, H + .7, o + .4, s.wall); g.box(q * (s.w / 2 - c.wing / 2), H, Z + o / 2, c.wing + 1, .8, o + 1.4, tr); g.win([q * (s.w / 2 - c.wing / 2) - c.wing / 2, Z + o + .2 - o / 2 + o / 2], [q * (s.w / 2 - c.wing / 2) + c.wing / 2, Z + o + .2], c.wing / 2, 2, 1.9, 3.4, false, GL, tr); g.win([q * (s.w / 2 - c.wing / 2) - c.wing / 2, Z + o + .2], [q * (s.w / 2 - c.wing / 2) + c.wing / 2, Z + o + .2], c.wing / 2, H * .58, 1.9, 2.6, false, GL, tr); }
  }
  g.box(s.r ? s.w / 2 - s.r / 2 : 0, 0, s.r ? 0 : Z, .01, .01, .01, tr);
  if (s.x) s.x(g, {H, top, Z, X: s.w / 2, P, s});
  g.top = 0; for (let i = 1; i < g.p.length; i += 3) if (g.p[i] > g.top) g.top = g.p[i];
  return g;
}
const dormers = (g, P, y, col, gl, step = 7) => P.forEach((a, i) => {
  const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / step), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
  for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = a[0] + (b[0] - a[0]) * t - nx * 1.6, z = a[1] + (b[1] - a[1]) * t - nz * 1.6; g.cyl(x, y, z, 1.1, 1.8, col, 8); g.cyl(x, y + 1.8, z, 1.3, 1, col, 8, .05); }
});

// ---------- one entry per building whose photo shows its form. f = storeys, face = compass bearing of the front ----------
const E = 56, W = 236; // west side of Victoria Road / Rue de France faces north-east; east side faces south-west
const S = {
1: {face: E, w: 30, d: 20, f: 2, fh: 5, wall: '#c0a67d', trim: '#d6c39b', corn: '#54302e', r: 5, arch: '0', att: .8, x: (g, o) => { const P = offset(corner(12, 12, 4), 0).map(([x, z]) => [x + o.X - 6, z + o.Z - 6]); g.extrude(P, o.top, 3.4, '#c9b083'); g.extrude(offset(P, .3), o.top + 3.4, .4, '#d6c39b', true); }},
2: {face: W, flip: 1, w: 32, d: 22, f: 3, fh: 5, wall: '#a5463a', trim: '#d8cfba', low: '#cfc6b1', arch: '0', par: 1, x: (g, o) => { for (const [x, z, h, w] of [[o.X - 4, o.Z - 4, 6.5, 8], [-o.X + 4, o.Z - 4, 3.5, 8]]) { g.extrude(rect(w, w, x, z), o.top, 1.2, '#d8cfba'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + a * (w / 2 - .8), o.top + 1.2, z + b * (w / 2 - .8), 1.5, h - 1.2, 1.5, '#a5463a'); g.box(x, o.top + 1.2, z, w * .5, h - 1.2, w * .5, '#5d4a44'); g.extrude(rect(w + 3.4, w + 3.4, x, z), o.top + h, .5, '#4b4038', true); g.hip(rect(w + 3.4, w + 3.4, x, z), o.top + h + .5, 1.6, 3.5, '#5a4d43'); } }},
3: {face: W, w: 30, d: 20, f: 2, fh: 5, wall: '#cfcbc0', trim: '#e0dcd1', r: 6, arch: '0', ww: 2.4, hip: [3.4, 4.5, '#93402e'], x: (g, o) => dormers(g, o.P, o.top + .6, '#7c3427')},
4: {face: W, flip: 1, w: 30, d: 24, f: 3, fh: 4.8, wall: '#a03c32', trim: '#d3ccbd', corn: '#33302f', r: 6, base: '#c9c2b4', eave: 1.1, att: .5, attC: '#7d6a60', x: (g, o) => { o.P.forEach((a, i) => { const b = o.P[(i + 1) % o.P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round((L - 1) / 4)); if (i > 2) return; for (let k = 0; k <= n; k++) { const t = k / n, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; g.cyl(a[0] + (b[0] - a[0]) * t + nx * .3, .9, a[1] + (b[1] - a[1]) * t + nz * .3, .75, 8.2, '#a03c32', 10); } }); g.extrude(offset(o.P, 1.2), 9.4, .6, '#d3ccbd', true); g.extrude(offset(o.P, 1), 10, 1, '#33302f'); }},
5: {face: E, w: 38, d: 32, f: 4, fh: 5, wall: '#a39d91', trim: '#bdb6a8', r: 20, round: 1, att: 1.2, plainBands: 1, x: (g, o) => { const n = 11, r = 20, cx = o.X - r, cz = o.Z - r; for (let i = 0; i < n; i++) { const a = (i + .3) / (n - .4) * Math.PI / 2; g.cyl(cx + (r + 1) * Math.sin(a), 1, cz + (r + 1) * Math.cos(a), .85, 9, '#bdb6a8', 12); g.cyl(cx + (r + .6) * Math.sin(a), 15.6, cz + (r + .6) * Math.cos(a), .4, 3.6, '#c9c2b4', 8); } g.extrude(offset(o.P, 2), 10, 1.4, '#b3ac9e', true); g.extrude(offset(o.P, 1.8), 0, 1, '#b3ac9e'); g.cyl(cx + 9, o.top, cz + 9, 7, 1.6, '#aaa396', 24, 5); }},
6: {face: E, w: 42, d: 24, f: 2, fh: 7, wall: '#bab7ad', trim: '#cbc8be', att: 1.2, bay: 4.4, plainBands: 1, col: {n: 8, span: 31, h: 11.4, r: .85, out: 2.2, wing: 5}, x: (g, o) => { g.box(0, o.top, o.Z - 3, 26, 1.1, 5, '#cbc8be'); g.box(0, o.top + 1.1, o.Z - 3, 9, 1.8, 4, '#c1beb4'); g.box(0, 1, o.Z + .3, 3.4, 5.5, .8, '#cbc8be'); g.box(0, 1, o.Z + .5, 2, 4.4, .7, '#7a5a2c'); }},
7: {face: E, w: 44, d: 26, f: 3, fh: 5, wall: '#b8aa9d', trim: '#c9bdb0', bay: 4.6, plainBands: 1, att: .8, col: {n: 4, span: 15, h: 11.6, r: 1, out: 3, ped: 4.2}, x: (g, o) => { g.box(0, o.top, 0, 16, 4.2, 14, '#b8aa9d'); g.box(0, o.top + 4.2, 0, 17, .6, 15, '#c9bdb0'); g.box(0, .9, o.Z + .1, 3, 5, .8, '#7b5f35'); for (const q of [-1, 1]) { g.box(q * 16.5, 0, o.Z + .8, 5, 4.6, 1.8, '#c9bdb0'); g.box(q * 16.5, .6, o.Z + 1.4, 2, 3.2, .8, '#7b5f35'); } }},
8: {face: W, w: 32, d: 24, f: 2, fh: 5.4, wall: '#cba14a', trim: '#7b756c', r: 9, round: 1, arch: '0', hip: [2.6, 3.4, '#6f2f2c'], x: (g, o) => { const x = o.X - 8.6, z = o.Z - 8.6; dormers(g, o.P, o.top + .4, '#6f2f2c', 0, 5.5); g.cyl(x, o.top, z, 8.4, 3, '#cba14a', 24); g.cyl(x, o.top + 3, z, 8.9, .6, '#7b756c', 24); g.dome(x, o.top + 3.6, z, 8, '#7a3330', .85, 24); g.cyl(x, o.top + 10, z, 1.4, 2.8, '#7a3330', 8); g.dome(x, o.top + 12.8, z, 1.8, '#6a2a28', 1, 10); g.cyl(x, o.top + 14.4, z, .12, 2.5, '#444', 5); }},
9: {face: E, w: 38, d: 22, f: 3, fh: 4.8, wall: '#928c81', trim: '#a39d91', frame: '#5f2d2c', att: .9, x: (g, o) => { for (let i = -4; i <= 4; i++) if (i) g.cyl(i * 4.1, .9, o.Z + .1, .6, 13, '#9d978b', 10); g.box(0, o.top, o.Z - 3, 9, 3, 6, '#928c81'); g.box(0, o.top + 3, o.Z - 3, 9.6, .5, 6.6, '#a39d91'); g.cyl(0, 4.6, o.Z, 4.6, .8, '#b5afa3', 20); g.dome(0, 5.4, o.Z, 4, '#c4c0b8', .4); for (const q of [-3.6, -2.4, 2.4, 3.6]) g.cyl(q, .5, o.Z + 2.6, .35, 4.1, '#b5afa3', 8); }},
10: {face: E, w: 28, d: 24, f: 3, fh: 5, wall: '#a8a8a3', trim: '#b9b9b3', arch: '0', bay: 5.2, plainBands: 1, col: {n: 4, span: 15.6, h: 9.2, r: .85, out: 1.8, wing: 4.6}, x: (g, o) => { g.box(0, o.top, o.Z - .5, 5, 1.2, 1.2, '#b9b9b3'); g.dome(0, o.top + 1.2, o.Z - .5, 1.3, '#b9b9b3'); g.box(0, .9, o.Z + .2, 3, 4.6, .6, '#a9853d'); }},
11: {face: E, w: 32, d: 28, f: 3, fh: 5, wall: '#95938e', trim: '#a3a19b', frame: '#5f3431', r: 11, round: 1, att: .9},
12: {face: E, w: 26.5, d: 18, f: 2, fh: 5.4, wall: '#5e5b57', trim: '#b3a48f', base: '#b3a48f', corn: '#ddd8cc', hip: [5.4, 4, '#8e3a33'], x: (g, o) => { g.box(0, o.top, o.Z - 3, 13, 4, 6.6, '#ded9ce'); g.gable(0, o.top + 4, o.Z - 3, 14, 5, 7.4, '#ded9ce', '#8e3a33'); for (const x of [-4, 0, 4]) g.win([x - 2, o.Z + .3], [x + 2, o.Z + .3], 2, o.top + 1, 2.2, 1.9, false, GL, '#eee'); for (const x of [-10, -8.8, -4.1, -3.1, 3.1, 4.1, 8.8, 10]) { g.box(x, 0, o.Z + 1.2, 1.3, 5.6, 1.6, '#b3a48f'); g.cyl(x, 5.6, o.Z + 1.2, .45, 4.8, '#b3a48f', 10); } g.box(0, 5.2, o.Z + 1.4, 22, .5, 2.6, '#a89983'); g.box(0, 10.4, o.Z + 1.2, 23, 1.1, 2.6, '#ddd8cc'); }},
13: {face: W, w: 27, d: 20, f: 3, fh: 4.9, wall: '#bb5b36', trim: '#aba396', low: '#aba396', arch: '0', bay: 5, att: 1.1, col: {n: 4, span: 15, h: 8, y: 5.6, r: .7, out: 1}, x: (g, o) => { g.box(0, o.top, o.Z - 1, 6, 1.8, 1.6, '#aba396'); g.dome(0, o.top + 1.8, o.Z - 1, 1.4, '#aba396'); }},
14: {face: W, w: 46, d: 28, f: 2, fh: 7, wall: '#908c83', trim: '#a5a198', att: .9, bay: 5, plainBands: 1, col: {n: 6, span: 25, h: 11.6, r: .95, out: 2.4, wing: 8.5}, x: (g, o) => { for (const q of [-1, 1]) { g.box(q * 18.5, o.top, o.Z - 3, 8, 1.6, 7, '#a5a198'); g.box(q * 18.5, o.top + 1.6, o.Z - 3, 5, 1, 4, '#908c83'); } }},
15: {face: 326, w: 36, d: 15, f: 2, fh: 5.6, wall: '#a5503f', trim: '#8f8b83', att: 1.2, attC: '#8f8b83', bay: 4.4, plainBands: 1, col: {n: 6, span: 20, h: 9, r: .75, out: 2.4}, x: (g, o) => { g.box(0, 0, o.Z + .05, 22.5, o.H, .16, '#d8d0bd'); for (let i = 0; i < 5; i++) { g.win([-11, o.Z + .2], [11, o.Z + .2], 3 + i * 4, 2, 1.7, 3, false, GL, '#8f8b83'); g.win([-11, o.Z + .2], [11, o.Z + .2], 3 + i * 4, 6.8, 1.7, 2.3, false, GL, '#8f8b83'); } }},
16: {face: 326, w: 38, d: 28, f: 3, fh: 5, wall: '#c8b592', trim: '#d6c5a5', r: 9, plainBands: 1, att: 2.6, col: {n: 7, span: 21, h: 11.6, r: .85, out: 1.4}, x: (g, o) => { const c = new Geo(); c.box(0, 0, .6, 13, 1, 3, '#d6c5a5'); for (const x of [-3, 3]) c.cyl(x, 1, 1, .9, 12, '#d6c5a5', 12); c.box(0, 13, .6, 12, 1.6, 3, '#d6c5a5'); c.gable(0, 14.6, .6, 12.6, 3.4, 3, '#d6c5a5'); c.box(0, 1, -.4, 2.6, 4.6, .8, '#5b4a34'); place(g, c, o.X - 4.5, o.Z - 4.5, 45); }},
17: {face: 326, w: 42, d: 32, f: 3, fh: 5, wall: '#97846b', trim: '#ad9b81', r: 7, att: 1, x: (g, o) => { g.box(-o.X + 5, o.top, o.Z - 6, 5, 4, 5, '#97846b'); g.hip(rect(7, 7, -o.X + 5, o.Z - 6), o.top + 4, 2.2, 3.4, '#6e3a35'); const c = new Geo(); c.box(0, 5.4, .6, 6, 1.1, 2, '#ad9b81'); for (const x of [-4.2, 4.2]) c.box(x, .9, .1, 1.1, 14, .7, '#a7a397'); c.box(0, .9, .1, 3, 4, .5, '#3a3028'); place(g, c, o.X - 3.5, o.Z - 3.5, 45); }},
18: {face: 56, w: 50, d: 28, f: 4, fh: 4.3, wall: '#92432f', trim: '#e2dccb', low: '#d8d2c2', frame: '#e2dccb', r: 6, bay: 5.4, ww: 2.8, x: (g, o) => { for (const [a, b] of [[o.P[0], o.P[1]], [o.P[1], o.P[2]], [o.P[2], o.P[3]]]) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 3); for (let k = 0; k < n; k++) { const t = (k + .5) / n; g.box(a[0] + (b[0] - a[0]) * t, o.top, a[1] + (b[1] - a[1]) * t, 1.5, 1.7, 1.5, '#92432f'); } } g.box(-8, 0, o.Z - 2, 8, o.H + 7, 8, '#92432f'); g.box(-8, o.H + 5, o.Z - 2, 8.5, .8, 8.5, '#e2dccb'); g.box(-8, o.H + 7, o.Z - 2, 8.6, 1.6, 8.6, '#e2dccb'); const c = new Geo(); c.dome(0, 0, 0, 1.9, '#e2dccb', 1, 18); }},
19: {face: 210, cam: 160, w: 30, d: 28, f: 3, fh: 5.6, wall: '#969388', trim: '#aaa79b', r: 13, round: 1, arch: '02', att: 1.4, x: (g, o) => { const r = 13, cx = o.X - r, cz = o.Z - r; for (let i = 0; i < 5; i++) for (const q of [-.045, .045]) { const a = (.12 + i * .19) * Math.PI / 2 + q; g.cyl(cx + (r + 1.6) * Math.sin(a), .8, cz + (r + 1.6) * Math.cos(a), .6, 4.8, '#b4b1a5', 10); g.cyl(cx + (r + 1.6) * Math.sin(a), 6.6, cz + (r + 1.6) * Math.cos(a), .6, 9, '#b4b1a5', 10); } const A = Array.from({length: 13}, (_, i) => { const a = i / 12 * Math.PI / 2; return [cx + (r + 2.8) * Math.sin(a), cz + (r + 2.8) * Math.cos(a)]; }), Q = [[cx, cz], ...A]; Q.push(Q.shift()); for (const [y, h] of [[0, .8], [5.6, 1], [15.6, 1.8]]) g.extrude(Q, y, h, '#aaa79b', true); }},
22: {face: E, w: 44, d: 16, f: 3, fh: 4.4, wall: '#bdb9ae', trim: '#cbc7bc', frame: '#6d2b2a', noWin: 0, bay: 3.6, x: (g, o) => { for (let i = 0; i < 9; i++) g.box(-20 + i * 5, 0, o.Z + 1.6, 1.3, 4.2, 1.6, '#bdb9ae'); g.box(0, 4.2, o.Z + 1.3, 44, .6, 2.8, '#cbc7bc'); for (let i = 0; i < 6; i++) g.box(-17.5 + i * 7, 9.6, o.Z + .06, 1.4, 3, .16, '#a3443a'); g.box(0, 9.2, o.Z + .7, 30, .9, .2, '#2c2c2c'); g.box(0, 8.6, o.Z + .5, 44, .4, 1.4, '#cbc7bc'); }},
23: {face: W, w: 28, d: 16, f: 2, fh: 5.2, wall: '#c8c3b6', trim: '#d5d0c4', arch: '0', bay: 5.2, ww: 2.7, att: 1.1, x: (g, o) => { for (const x of [-13, -3.6, 3.6, 13]) g.box(x, 0, o.Z + .3, 1.6, o.top + .7, .8, '#d0cbbe'); }},
24: {face: W, w: 48, d: 22, f: 2, fh: 5.2, wall: '#948d80', trim: '#a59e90', att: .8, bay: 4, plainBands: 1, col: {n: 2, span: 6, h: 9, r: .8, out: 1.6, ped: 2.8}, x: (g, o) => { for (let i = 0; i < 13; i++) if (Math.abs(i - 6) > 1) g.box(-24 + i * 4, 0, o.Z + .3, 1.2, o.H, .7, '#9f988a'); g.box(0, o.top, 3, 11, 2.4, 9, '#948d80'); }},
25: {face: W, w: 44, d: 15, f: 2, fh: 4.7, wall: '#5e6063', trim: '#e0dbcd', corn: '#5a2f2c', frame: '#a2463a', arch: '01', ww: 2.4, bay: 4.4, plainBands: 1, x: (g, o) => { for (const x of [-10, -3, 5, 12]) { g.box(x, 0, o.Z + .3, 1.4, o.top + 1.2, 1, '#5e6063'); g.dome(x, o.top + 1.6, o.Z + .3, .7, '#eae6da', 1.3, 10); } }},
26: {face: W, w: 34, d: 17, f: 2, fh: 5, wall: '#b45d51', trim: '#d3cec2', low: '#cfcabe', arch: '1', bay: 5.4, ww: 3, x: (g, o) => { g.box(0, 0, o.Z + .3, 10.5, o.top, .8, '#c9c4b8'); g.box(0, 5.2, o.Z + .5, 8.6, 5, .6, '#b45d51'); g.gable(0, o.top, o.Z - 1, 11, 4, 3.4, '#b45d51', '#d3cec2', .3); for (const x of [-2.3, 2.3]) { g.win([x - 2, o.Z + .82], [x + 2, o.Z + .82], 2, 5.9, 2.9, 3.4, false, '#4a5a66', '#d3cec2'); g.win([x - 2, o.Z + .72], [x + 2, o.Z + .72], 2, .9, 2.4, 3.6, true, GL, '#e8e4da'); } g.win([-2, o.Z + .72], [2, o.Z + .72], 2, o.top + .6, 1.5, 1.5, false, GL, '#d3cec2'); for (const q of [-1, 1]) { g.box(q * (o.X - 1.6), o.top, o.Z - 1.6, 3.2, 1.8, 3.2, '#d3cec2'); g.dome(q * (o.X - 1.6), o.top + 1.8, o.Z - 1.6, 1.5, '#8b8a84', 1, 10); } }},
27: {face: 326, w: 42, d: 20, f: 3, fh: 4.4, wall: '#94959a', trim: '#e6e2d8', corn: '#a5a6aa', plainBands: 1, col: {n: 4, span: 14, h: 8.4, r: .75, out: 2.6, ped: 3}},
28: {face: 120, cam: 58, w: 30, d: 34, f: 5, fh: 4.6, wall: '#bdb09a', trim: '#cfc3ad', r: 8, arch: '4', bay: 3.6, eave: 1.5, x: (g, o) => { const P = offset(o.P, -2.2); g.extrude(P, o.top, 8.6, '#bdb09a'); P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 3.6); for (let f = 0; f < 2; f++) for (let k = 0; k < n; k++) g.win(a, b, (k + .5) * L / n, o.top + .9 + f * 4.3, 1.8, 2.7, f, GL, '#cfc3ad'); }); g.extrude(offset(P, .8), o.top + 8.6, .7, '#cfc3ad', true); const x = o.X - 7, z = o.Z - 7, t = o.top + 9.3; g.extrude(ngon(6, 8, x, z), t, 4, '#bdb09a'); g.extrude(ngon(6.6, 8, x, z), t + 4, .6, '#cfc3ad', true); g.extrude(ngon(3.7, 8, x, z), t + 4.6, 5, '#b3a68f'); g.extrude(ngon(4.2, 8, x, z), t + 9.6, .5, '#cfc3ad', true); g.dome(x, t + 10.1, z, 3.6, '#a89a83', .85, 16); g.cyl(x, t + 13, z, 1, 1.8, '#bdb09a', 8); g.dome(x, t + 14.8, z, 1.2, '#a89a83'); g.cyl(x, t + 15.6, z, .12, 4, '#444', 5); }},
29: {face: 43, w: 40, d: 36, f: 6, fh: 4.6, wall: '#cfcec8', trim: '#dcdbd6', low: '#a09382', r: 7, round: 1, bay: 4.6, ww: 1.5, frame: null, plainBands: 1, x: (g, o) => { o.P.forEach((a, i) => { const b = o.P[(i + 1) % o.P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round((L - 1) / 4.6)); for (let k = 0; k <= n; k++) { const t = k / n; g.box(a[0] + (b[0] - a[0]) * t, 4.6, a[1] + (b[1] - a[1]) * t, .7, o.H - 2.4, .7, '#dcdbd6'); } }); const x = o.X - 9, z = o.Z - 9; g.box(x, o.top, z, 17, 4, 17, '#cfcec8'); g.box(x, o.top + 4, z, 10, 14, 10, '#c3c3bf'); for (let i = -2; i <= 2; i++) for (const q of [-1, 1]) { g.box(x + i * 2.2, o.top + 4, z + q * 5, .6, 14.8, .5, '#dcdbd6'); g.box(x + q * 5, o.top + 4, z + i * 2.2, .5, 14.8, .6, '#dcdbd6'); } g.box(x, o.top + 18, z, 6.5, 8, 6.5, '#cfcec8'); g.box(x, o.top + 26, z, 3.4, 4, 3.4, '#dcdbd6'); g.cyl(x, o.top + 30, z, .7, 2.5, '#777', 6, .1); }},
30: {face: W, w: 28, d: 17, f: 3, fh: 4.7, wall: '#ab4a34', trim: '#ddd7c7', low: '#d9d3c3', lowF: 2, frame: '#7a5148', corn: '#4a2f28', eave: 1.7, bay: 5, x: (g, o) => { g.box(0, 4.4, o.Z + 1.2, 27, .7, 3, '#c9c3b4'); for (let i = 0; i < 5; i++) { g.box(-10.8 + i * 5.4, 5.8, o.Z + .6, 3.8, 2.6, 1.6, '#ddd7c7'); g.box(-10.8 + i * 5.4, 6.1, o.Z + .75, 3.2, 1.9, 1.5, '#4b5254'); } }},
32: {face: E, w: 23, d: 17, f: 4, fh: 4.2, wall: '#ada18f', trim: '#bdb2a1', frame: '#692a31', bay: 3.4, par: 1, x: (g, o) => { for (const x of [-11, -3.7, 3.7, 11]) g.box(x, 4.2, o.Z + .3, 1.4, 8.4, .7, '#b5aa98'); g.extrude(offset(o.P, .7), 12.5, .6, '#bdb2a1', true); }},
33: {face: 180, w: 18, d: 24, f: 2, fh: 5, wall: '#ddd9cd', trim: '#74777b', noWin: 1, x: (g, o) => { for (const x of [-8.6, -3.4, 3.4, 8.6]) { g.cyl(x, .9, o.Z + .3, .55, 5.4, '#a92320', 10); g.box(x, 6.3, o.Z + .3, 1.2, 5.6, 1, '#74777b'); } for (const x of [-6, 0, 6]) { g.box(x, 7, o.Z + .1, 4, 1.7, .4, '#7a2a25'); g.box(x, 7.25, o.Z + .16, 3.5, 1.2, .4, '#c9a24a'); } g.win([-3, o.Z], [3, o.Z], 3, .9, 3.6, 4.2, true, '#3a1d1b', '#74777b'); for (const x of [-6, 6]) g.box(x, 1.2, o.Z + .05, 3.8, 3.8, .3, '#c9c4b8'); for (const q of [-1, 1]) for (const zz of [o.Z - 1, 0, -o.Z + 1]) g.cyl(q * 8, o.top, zz, .25, 3.6, '#a92320', 8); g.box(0, o.top + 3.6, 1, 20, .8, 26.5, '#4f8a74'); g.gable(0, o.top + 4.4, 1, 20, 2, 26.5, '#4f8a74', '#5d6664'); }},
34: {face: 180, w: 18, d: 22, f: 2, fh: 5, wall: '#85878a', trim: '#cfc6b3', frame: '#cfc6b3', glass: '#a32a25', bay: 5, x: (g, o) => { for (const q of [-1, 1]) for (const zz of [o.Z - 1, 3, -3, -o.Z + 1]) g.cyl(q * 8, o.top, zz, .25, 3.4, '#a92320', 8); g.box(0, o.top + 3.4, .6, 20.5, 1, 24.5, '#4fa37b'); g.gable(0, o.top + 4.4, .6, 20.5, 1.8, 24.5, '#4fa37b', '#5f6a67'); g.box(0, 5.2, o.Z + .1, 5, 1.2, .4, '#eee9dc'); }},
35: {face: E, w: 54, d: 17, f: 3, fh: 5, wall: '#ad4b4c', trim: '#c5bfb2', low: '#b0aa9e', bay: 4.4, par: 1, x: (g, o) => { g.box(0, 5, o.Z + .4, 6, 11.2, 1, '#ad4b4c'); g.box(0, 5.2, o.Z + 1, 3, 5, .6, '#c5bfb2'); g.box(0, o.top, o.Z + .3, 7, 1.6, 1.2, '#c5bfb2'); const a = [-3, o.Z + .92], b = [3, o.Z + .92]; g.win(a, b, 3, o.top + 1.6, 5.4, 2.9, true, '#c5bfb2', '#aaa497'); }},
38: {face: E, w: 42, d: 26, f: 5, fh: 4.4, wall: '#9b7c60', trim: '#b1a796', low: '#cfcabd', r: 9, round: 1, bay: 4, frame: '#b1a796', eave: 1.3, plainBands: 1, att: 1, x: (g, o) => { g.extrude(offset(o.P, 1.1), 17.4, .5, '#b1a796', true); for (let i = 0; i < 7; i++) g.box(-20.4 + i * 4.3, 4.6, o.Z + .15, 1, 12.8, .5, '#a08a72'); g.box(0, 4, o.Z + 1.2, 42, .5, 3.4, '#b9b4a8'); }},
39: {face: W, w: 54, d: 24, f: 3, fh: 4.6, wall: '#6a625d', trim: '#8b5a2c', low: '#cbb996', frame: '#8b5a2c', x: (g, o) => { for (let f = 1; f < 3; f++) for (let i = 0; i < 9; i++) { const x = -24 + i * 4.6; g.box(x, 4.6 * f, o.Z + 1.8, .4, 4.4, .4, '#8b4f22'); } g.box(-6, 4.4, o.Z + 1, 40, .4, 2.4, '#8b4f22'); g.box(-6, 9, o.Z + 1, 40, .4, 2.4, '#8b4f22'); for (const y of [5.4, 10]) g.box(-6, y, o.Z + 1.9, 40, .5, .15, '#a5652f'); g.box(-6, 13.4, o.Z + 1, 41, .5, 2.8, '#8b4f22'); g.gable(-10, o.top, 0, 16, 5, 26, '#8b4f22', '#6d8a78', .8); const x = o.X - 3, z = o.Z - 3; g.box(x, 0, z, 10, 25, 10, '#645c58'); for (let f = 1; f < 6; f++) { g.box(x, f * 4.2 - .1, z, 10.5, .4, 10.5, '#756c67'); for (const q of [-2.6, 0, 2.6]) { g.win([x - 5, z + 5], [x + 5, z + 5], 5 + q, f * 4.2 - 2.9, 1.2, 2.3, true, '#5a2f2c', '#7d746f'); g.win([x + 5, z + 5], [x + 5, z - 5], 5 + q, f * 4.2 - 2.9, 1.2, 2.3, true, '#5a2f2c', '#7d746f'); } } g.box(x, 25, z, 10.9, 1.2, 10.9, '#756c67'); }},
40: {face: 326, w: 38, d: 17, f: 3, fh: 4.5, wall: '#a24437', trim: '#c2c0bb', low: '#bab8b3', par: 1, bay: 4, x: (g, o) => { g.box(0, o.top, o.Z, 5, 2.4, 1.4, '#c2c0bb'); g.dome(0, o.top + 2.4, o.Z, 1.6, '#c2c0bb', 1.4, 12); for (let i = 0; i < 5; i++) g.box(-16 + i * 8, 4.6, o.Z + .15, 2, 9, .4, '#b7b5b0'); }},
42: {face: W, w: 21, d: 26, f: 3, fh: 4.3, wall: '#dddbd5', trim: '#4a4744', low: '#4c4a49', frame: '#f2f1ec', eave: .3, bay: 3.4, plainBands: 1, x: (g, o) => { g.gable(0, o.top - .3, 0, 21.4, 10.5, 26, '#dddbd5', '#454140', 1); for (let i = 0; i < 26; i++) { const x = -10 + i * .8, t = 10.2 * (1 - Math.abs(x) / 10.5); g.box(x, 8.9, o.Z + .04, .28, 4 + t, .12, '#4a4744'); } for (let i = 0; i < 32; i++) for (const q of [-1, 1]) g.box(q * (o.X + .03), 4.4, -12.6 + i * .8, .12, 8.6, .28, '#4a4744'); for (const y of [14.2]) for (const x of [-3.6, -1.2, 1.2, 3.6]) g.win([x - 1, o.Z + .1], [x + 1, o.Z + .1], 1, y, 1.5, 2.4, false, GL, '#f2f1ec'); g.box(0, 13.4, o.Z + .1, 19, .4, .3, '#dddbd5'); }},
43: {face: 326, w: 28, d: 38, f: 3, fh: 5, wall: '#ada494', trim: '#bcb4a4', noWin: 1, plainBands: 1, eave: 1.3, x: (g, o) => { for (let i = 0; i < 6; i++) g.box(-12.6 + i * 5.04, 4, o.Z + .3, 1.3, 11, .8, '#b5ad9d'); for (let i = 0; i < 5; i++) g.box(-10.1 + i * 5.04, 5, o.Z + .1, 3.2, 7.6, .3, '#a59c8c'); g.box(0, 3, o.Z + 1.4, 29, .9, 3.4, '#bcb4a4'); g.box(0, .9, o.Z + .1, 22, 2, .4, '#33363a'); g.gable(0, o.top, o.Z - 3, 16, 3.4, 5, '#ada494'); }},
44: {face: 326, w: 58, d: 32, f: 4, fh: 5, wall: '#aaa295', trim: '#b9b1a4', att: .9, bay: 4.2, plainBands: 1, col: {n: 14, span: 41, h: 11.4, y: 3.4, r: .85, out: 2.6, wing: 7}, x: (g, o) => { g.box(0, 0, o.Z + 2, 58, 3, 5, '#a19a8d'); }},
56: {face: 262, w: 25, d: 24, f: 4, fh: 4.5, wall: '#957e68', trim: '#a8917a', r: 7.5, bay: 4.4, ww: 1.8, x: (g, o) => { const c = new Geo(); c.gable(0, 13.8, .8, 11, 2.8, 2, '#a8917a'); for (const x of [-2.8, 2.8]) c.cyl(x, .9, .8, .55, 4.4, '#e6e0d2', 10); for (const x of [-2.8, -1, 1, 2.8]) c.cyl(x, 6.4, .9, .35, 3, '#e6e0d2', 8); c.box(0, 5.3, .5, 8, 1.1, 2.6, '#a8917a'); c.box(0, 9.4, .5, 7.6, 1.2, 2.4, '#a8917a'); c.box(0, 18.7, -3.4, 8, 4.6, 7, '#957e68'); c.box(0, 23.3, -3.4, 8.8, .5, 7.8, '#a8917a'); for (const x of [-1.6, 0, 1.6]) c.win([x - 1, .12], [x + 1, .12], 1, 19.6, 1, 2.4, true, GL, '#e6e0d2'); place(g, c, o.X - 3.75, o.Z - 3.75, 45); }},
63: {face: 118, w: 28, d: 16, f: 2, fh: 5.2, wall: '#b8ac98', trim: '#cac0ad', r: 6, round: 1, arch: '0', att: .6, par: 1, x: (g, o) => { const x = o.X - 5, z = o.Z - 5; g.cyl(x, o.top, z, 5, 1.6, '#cac0ad', 16); g.dome(x, o.top + 1.6, z, 4.8, '#6b655c', .7, 16); g.box(x, o.top + 4, z, 4.4, 6, 4.4, '#b8ac98'); g.box(x, o.top + 10, z, 5.4, .5, 5.4, '#cac0ad'); g.hip(rect(5.4, 5.4, x, z), o.top + 10.5, 1.8, 2.5, '#6b655c'); for (const [a, b] of [[[x - 2.2, z + 2.2], [x + 2.2, z + 2.2]], [[x + 2.2, z + 2.2], [x + 2.2, z - 2.2]], [[x + 2.2, z - 2.2], [x - 2.2, z - 2.2]], [[x - 2.2, z - 2.2], [x - 2.2, z + 2.2]]]) { g.win(a, b, 2.2, o.top + 5.5, 3, 3, false, '#f4f1e8', '#5f5a52'); g.win(a, b, 2.2, o.top + 7, .22, 1.2, false, '#222', null, .1); g.win(a, b, 2.65, o.top + 6.9, 1, .2, false, '#222', null, .1); } g.cyl(x, o.top + 12, z, .1, 3, '#444', 5); }},
69: {face: 300, cam: 232, w: 25, d: 34, f: 5, fh: 4.4, wall: '#918d82', trim: '#a29e92', r: 7, arch: '4', bay: 4.4, eave: 1.8, corn: '#5d5a53', plainBands: 1, x: (g, o) => { g.extrude(offset(o.P, .5), o.H - 1.5, 1.5, '#d5a02f', true); for (let i = 0; i < 4; i++) g.box(-12.1 + i * 4.5, 4.4, o.Z + .15, .8, 15, .6, '#9d998d'); const x = o.X - 6.5, z = o.Z - 6.5; g.extrude(ngon(7, 8, x, z), o.top, 4.4, '#a29e92'); for (let i = 0; i < 8; i++) { const Q = ngon(7, 8, x, z), a = Q[i], b = Q[(i + 1) % 8]; g.win(a, b, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, o.top + .8, 1.8, 2.8, true, GL, '#c3bfb3'); } g.extrude(ngon(8.2, 8, x, z), o.top + 4.4, .6, '#5d5a53', true); }},
97: {face: 85, w: 18, d: 13, f: 4, fh: 4.4, wall: '#6f5d50', trim: '#a08d78', low: '#574a41', bay: 3.2, eave: 1.2, plainBands: 1, x: (g, o) => { for (const x of [-8.4, -2.8, 2.8, 8.4]) g.box(x, 4.4, o.Z + .15, 1, 13, .5, '#7d6a5b'); g.box(9.6, 6.5, o.Z - 1, .5, 8, 1.7, '#d9d3c2'); }},
98: {face: E, w: 34, d: 18, f: 3, fh: 4.6, wall: '#dcc07f', trim: '#d5d0c3', low: '#a79c8a', r: 6, round: 1, bay: 4.4, hip: [3.2, 3, '#b5503a'], x: (g, o) => { g.box(-2, 4.3, o.Z + 1, 28, .4, 2.6, '#8f8a80'); for (const x of [-11, -3]) g.box(x, 4.9, o.Z + .8, 4.6, 1.2, 1.4, '#d5d0c3'); }},
104: {face: 146, w: 16, d: 26, f: 2, fh: 5, wall: '#8d5e49', trim: '#cfc6b4', low: '#a99e8b', lowF: .4, bay: 4.2, hip: [3.6, 5.5, '#6f6a63'], x: (g, o) => { g.box(0, 4.6, o.Z + 1.4, 9, 1.4, 3, '#cfc6b4'); for (const x of [-4, 4]) g.box(x, 0, o.Z + 2.4, .9, 4.6, .9, '#cfc6b4'); g.cyl(-4, 0, -o.Z + 2, 1.7, 21, '#7a4c3b', 14, 1.3); g.cyl(-4, 21, -o.Z + 2, 1.8, 2, '#7a4c3b', 14, 2); }},
179: {face: 300, w: 30, d: 24, f: 3, fh: 4.4, wall: '#a9a498', trim: '#c4bfb2', r: 5, bay: 3.4, ww: 1.5, arch: '02', att: .5, x: (g, o) => { const P = offset(corner(21, 17, 4), 0).map(([x, z]) => [x - 3, z - 2.5]); g.extrude(P, o.top, 4.4, '#a9a498'); P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round((L - 1) / 3.4)); for (let k = 0; k < n; k++) g.win(a, b, (k + .5) * L / n, o.top + .9, 1.5, 2.8, true, GL, '#c4bfb2'); }); const y = o.top + 4.4; g.extrude(offset(P, .7), y, .6, '#c4bfb2', true); g.cyl(3, y + .6, 1.5, 3, 4.2, '#b2ada0', 8); g.cyl(3, y + 4.8, 1.5, 3.5, .5, '#c4bfb2', 8); g.dome(3, y + 5.3, 1.5, 2.6, '#6d6a62', .8, 12); g.cyl(3, y + 7.2, 1.5, .5, 1.6, '#6d6a62', 8, .1); }},
205: {face: 146, w: 52, d: 18, f: 2, fh: 5.4, wall: '#9b8a7a', trim: '#dcd2bf', arch: '1', bay: 4.2, plainBands: 1, par: 1, x: (g, o) => { const mer = (P, y, c) => P.forEach((a, i) => { const b = P[(i + 1) % P.length]; for (const t of [.2, .7]) g.box(a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t, 1.1, 1.4, 1.1, c); });
  for (const q of [-1, 1]) { const P = ngon(4.8, 8, q * 25, o.Z - 1.5); g.extrude(P, 0, 19.5, '#a39180'); g.extrude(offset(P, .5), 17.6, 1.9, '#dcd2bf', true); mer(offset(P, .2), 19.5, '#a39180'); P.forEach((a, i) => { const b = P[(i + 1) % 8], L = Math.hypot(b[0] - a[0], b[1] - a[1]); g.win(a, b, L / 2, 12.4, 1.5, 3.6, true, GL, '#dcd2bf'); g.win(a, b, L / 2, 5.6, 1.4, 3.4, true, GL, '#dcd2bf'); }); g.cyl(q * 25, 19.5, o.Z - 1.5, .12, 9, '#555', 5); }
  for (let i = 0; i < 22; i++) if (Math.abs(i - 10.5) > 3) g.box(-20 + i * 1.9, o.top + 1.1, o.Z, 1, 1.2, .9, '#dcd2bf'); g.box(0, 0, o.Z + .4, 13, o.top + 1.6, 1.4, '#a39180'); [[10, 2], [7, 2], [4, 2]].forEach(([w, h], i) => g.box(0, o.top + 1.6 + i * 2, o.Z + .4, w, h, 1.4, i % 2 ? '#a39180' : '#dcd2bf')); g.win([-3, o.Z + 1.12], [3, o.Z + 1.12], 3, 6, 4.4, 5, true, GL, '#dcd2bf'); g.win([-3, o.Z + 1.12], [3, o.Z + 1.12], 3, .4, 3, 4.2, true, '#3a2c22', '#dcd2bf'); }},
206: {face: 326, w: 50, d: 22, f: 2, fh: 5.4, wall: '#a07463', trim: '#cbbda6', arch: '01', bay: 4.4, hip: [2.4, 4, '#5f625f'], x: (g, o) => { for (const [x, h] of [[-9, 6], [12, 4.4]]) { const z = o.Z - 3.4, R = rect(8, 8, x, z); g.extrude(rect(8, 8.6, x, z), 0, o.top + h, '#a07463'); g.extrude(offset(R, .6), o.top + h, .7, '#cbbda6', true); for (const q of [-1.7, 1.7]) g.win([x - 4, o.Z + .92], [x + 4, o.Z + .92], 4 + q, o.top + 1.4, 1.3, 2.4, false, GL, '#cbbda6'); g.hip(offset(R, .4), o.top + h + .7, 5, 3.2, '#5f625f'); g.cyl(x, o.top + h + 5.6, z, 1, 2.6, '#cbbda6', 8); g.dome(x, o.top + h + 8.2, z, 1.3, '#5f625f', 1.5, 10); g.cyl(x, o.top + h + 10, z, .1, 3.4, '#444', 5); } g.box(1.5, 0, o.Z + 2, 9, 5.4, 4, '#cbbda6'); g.win([-3, o.Z + 4.02], [6, o.Z + 4.02], 4.5, .4, 3, 4.2, true, '#2f2a26', '#a07463'); }},
207: {face: 236, w: 27, d: 20, f: 2, fh: 6, wall: '#b9ab93', trim: '#e4dcc9', arch: '01', bay: 4.6, ww: 2.2, par: 1, plainBands: 1, x: (g, o) => { const x = o.X - 3, z = o.Z - 2.6, R = rect(7, 7, x, z), H = 23; g.extrude(R, 0, H, '#c0b29a'); g.extrude(offset(R, 1.1), H, 1.4, '#e4dcc9', true); g.extrude(offset(R, .9), H + 1.4, 1.2, '#c0b29a', true); R.forEach((a, i) => { const b = R[(i + 1) % 4]; for (const q of [-1.7, 0, 1.7]) g.win(a, b, 3.5 + q, H - 7, 1.2, 4.6, true, GL, '#e4dcc9'); g.win(a, b, 3.5, H - 11.4, 2, 2.2, true, GL, '#e4dcc9'); }); g.box(-4, 5.8, o.Z + .8, 10, 1.4, 1.8, '#e4dcc9'); }},
208: {face: 300, w: 40, d: 16, f: 2, fh: 5.6, wall: '#a9705a', trim: '#e0d6c2', r: 8, round: 1, arch: '0', par: 1, bay: 4.4, x: (g, o) => { const x = o.X - 6, z = o.Z - 6; for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * Math.PI / 2; g.cyl(o.X - 8 + 9 * Math.sin(a), 0, o.Z - 8 + 9 * Math.cos(a), .5, 10.6, '#e0d6c2', 8); } g.box(x, o.top, z, 4, 3.4, 4, '#e0d6c2'); g.dome(x, o.top + 3.4, z, 2.1, '#6a6e6c', 1.2, 12); g.cyl(x, o.top + 5, z, .1, 5, '#444', 5); const R = rect(7, 7, -7, o.Z - 3); g.extrude(rect(7, 7.6, -7, o.Z - 3), 0, o.top, '#b47c66'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(-7 + a * 3, o.top, o.Z - 3 + b * 3, 1, 4, 1, '#e0d6c2'); g.box(-7, o.top, o.Z - 3, 5, 4, 5, '#4a4f50'); g.hip(offset(R, 1.4), o.top + 4, 1.8, 4, '#6d5a50'); }},
209: {face: 190, w: 15, d: 42, f: 1, fh: 10, wall: '#73767a', trim: '#8f9296', noWin: 1, x: (g, o) => { const GB = '#6b6e72', TR = '#a3a6a8'; g.gable(0, o.top - .4, 0, 15.6, 5, 42, GB, '#4e5357', .5); for (const q of [-1, 1]) for (let i = 0; i < 7; i++) { const a = [q * 7.5, q * (-18 + i * 6) + 2], b = [q * 7.5, q * (-18 + i * 6) - 2]; g.win(a, b, 2, 2.6, 1.7, 5.4, true, '#3b4a55', TR); g.box(q * 7.9, 0, -15 + i * 6, 1, 8, 1.1, GB); }
  const t = (x, r, h, n) => { const P = n ? ngon(r, n, x, o.Z) : rect(r * 2, r * 2, x, o.Z); g.extrude(P, 0, h, GB); g.extrude(offset(P, .4), h - 1.2, 1.2, TR, true); P.forEach((a, i) => { const b = P[(i + 1) % P.length]; for (const k of [0, .7]) g.box(a[0] + (b[0] - a[0]) * k, h, a[1] + (b[1] - a[1]) * k, .8, 1.1, .8, GB); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); g.win(a, b, L / 2, h * .62, L * .34, h * .24, true, '#2e3439', TR); }); }; t(0, 3.4, 22, 0); t(-6.6, 2.9, 13.5, 8); t(6.6, 2.9, 13.5, 8); g.win([-3.4, o.Z + 3.42], [3.4, o.Z + 3.42], 3.4, .3, 2.6, 5, true, '#3a2c22', TR); g.box(0, 22, o.Z, .3, 3.4, .3, '#333'); g.box(0, 24, o.Z, 1.8, .3, .3, '#333'); }},
210: {face: 45, w: 26, d: 50, f: 1, fh: 14, wall: '#b06a4c', trim: '#e7dbc0', noWin: 1, x: (g, o) => { const br = '#b06a4c', cr = '#e7dbc0', cu = '#6f9884'; for (let y = 2; y < 14; y += 3) g.extrude(offset(o.P, .15), y, .8, cr); g.gable(0, o.top - .4, 0, 26, 6, 50, br, '#6c7276', .4); g.gable(0, 13.4, o.Z - .2, 13, 6, 1.6, cr, cr);
  const dm = (x, z, r, y, h) => { const P = ngon(r, 8, x, z); g.extrude(P, y, h, br); g.extrude(offset(P, .6), y + h, .8, cr, true); P.forEach((a, i) => { const b = P[(i + 1) % 8], L = Math.hypot(b[0] - a[0], b[1] - a[1]); g.win(a, b, L / 2, y + 1.2, L * .46, h - 2.4, true, '#33424a', cr); }); g.dome(x, y + h + .8, z, r * .96, cu, 1.45, 18); g.cyl(x, y + h + .8 + r * 1.36, z, .5, 1.6, cr, 8); g.box(x, y + h + 2 + r * 1.4, z, .3, 3.4, .3, '#d8b24a'); g.box(x, y + h + 4 + r * 1.4, z, 1.8, .3, .3, '#d8b24a'); };
  for (const q of [-1, 1]) { const R = rect(8.4, 8.4, q * 9.4, o.Z - 2.6); g.extrude(R, 0, 21, br); for (let y = 2; y < 21; y += 3) g.extrude(offset(R, .15), y, .8, cr); g.extrude(offset(R, .5), 21, .8, cr, true); dm(q * 9.4, o.Z - 2.6, 4.1, 21.8, 7); } g.box(0, 0, -11, 34, 15, 14, br); g.gable(0, 15, -11, 14, 5, 34, br, '#6c7276'); dm(0, -11, 7.4, 17, 10);
  const a = [-6, o.Z + .16], b = [6, o.Z + .16]; g.win(a, b, 6, 7, 6.4, 6.4, true, '#33424a', cr); g.win(a, b, 6, .2, 3.6, 5.6, true, '#3a2c22', cr); for (const q of [-1, 1]) for (let i = 0; i < 6; i++) { const z = 15 - i * 7; if (Math.abs(z + 11) > 8) g.win([q * 13.2, z + q * 2], [q * 13.2, z - q * 2], 2, 3, 2.2, 8, true, '#33424a', cr); } }},
211: {face: 180, w: 17, d: 17, f: 1, fh: 8, wall: '#7d8083', trim: '#a4a7a8', noWin: 1, par: 1, x: (g, o) => { o.P.forEach((a, i) => g.win(a, o.P[(i + 1) % 4], 8.5, .1, 5, 6.6, true, '#1f2326', '#a4a7a8')); const rf = '#4f575b', red = '#9b332a', y = o.top; g.box(0, y, 0, 10, 4.4, 10, red); for (const a of [-1, 1]) for (const b of [-1, 1]) g.cyl(a * 6, y, b * 6, .4, 4.4, red, 8); for (const R of [rect(10, 10)]) R.forEach((a, i) => { for (const q of [2.5, 5, 7.5]) g.win(a, R[(i + 1) % 4], q, y + .6, 1.6, 3, false, '#d9c79a', '#6d231c'); }); g.hip(rect(15.6, 15.6), y + 4.4, 2.2, 3.4, rf); g.box(0, y + 6.4, 0, 8, 2.8, 8, red); g.hip(rect(12.4, 12.4), y + 9.2, 2, 2.6, rf); g.gable(0, y + 11.2, 0, 7.4, 2.4, 8.6, rf, rf, .3); g.box(0, y + 13.4, 0, .7, .6, 9.4, '#6b7377'); }},
70: {face: 200, w: 21, d: 17, f: 4, fh: 4.3, wall: '#b3aa9c', trim: '#ddd6c6', bay: 4.6, ww: 2.6, plainBands: 1, x: (g, o) => { for (const q of [-1, 1]) g.box(q * 9.4, 0, o.Z + .3, 2.4, o.top + 1.4, 1, '#b8afa1'); for (const x of [-4.6, 0, 4.6]) g.box(x, 0, o.Z + .15, 1, o.H, .6, '#b8afa1'); g.box(0, 4.4, o.Z + .3, 16.4, 1.7, .5, '#e4ddcd'); g.box(0, o.top, o.Z - 4, 11.5, 3.8, 8, '#b3aa9c'); for (const x of [-2.6, 2.6]) g.win([x - 2, o.Z + .02], [x + 2, o.Z + .02], 2, o.top + .9, 2.9, 1.9, false, GL, '#ddd6c6'); g.box(0, o.top + 3.8, o.Z - 4, 12.5, .5, 8.8, '#ddd6c6'); g.box(0, o.top + 4.3, o.Z - .6, 2.2, 1.4, 1.4, '#ddd6c6'); }},
};
// copy a small group of parts into a building, turned towards its cut corner
function place(g, c, x, z, deg) {
  const a = deg * D2R, co = Math.cos(a), si = Math.sin(a), rot = (X, Zz) => [X * co + Zz * si, -X * si + Zz * co];
  for (let i = 0; i < c.p.length; i += 3) { const [X, Zz] = rot(c.p[i], c.p[i + 2]), [nx, nz] = rot(c.n[i], c.n[i + 2]); g.p.push(X + x, c.p[i + 1], Zz + z); g.n.push(nx, c.n[i + 1], nz); g.c.push(c.c[i], c.c[i + 1], c.c[i + 2]); }
}
// a typical small shopfront of the time, for shops with no photo. The look is invented; only the place comes from a source.
function shop(id, sign) {
  const g = new Geo(), v = (a, b, c) => new T.Vector3(a, b, c), pick = (L, k) => L[(id * k) % L.length], w = 9, d = 10, X = w / 2, Z = d / 2, two = id % 4 !== 1, west = id % 5 === 2, H = two ? 7 : 4.4;
  const wall = pick(['#a3a19a', '#96989a', '#b0a697', '#a8a49b'], 3), wood = pick(['#7c3026', '#5b3a26', '#3f5a4b', '#6d3b22', '#7a4a28'], 7), pale = '#ead9b0', roof = pick(['#5e666b', '#697074', '#555c60'], 5);
  g.box(0, 0, 0, w, H, d, wall); g.box(0, 0, Z + .1, w + .1, .35, .5, '#8d8a83');
  g.box(0, .35, Z + .08, w - .7, 3, .24, wood);                                            // wooden front with lattice windows and a door
  for (const x of [-2.75, 2.75]) { g.box(x, 1.15, Z + .24, 2.3, 1.9, .06, pale); for (const q of [-.6, 0, .6]) g.box(x + q, 1.15, Z + .29, .1, 1.9, .05, wood); g.box(x, 2.05, Z + .29, 2.3, .1, .05, wood); }
  g.box(0, .35, Z + .24, 1.9, 2.7, .06, '#2a2622');
  g.box(0, 3.45, Z + .3, w - 1.4, .95, .28, '#23201d'); g.box(0, 3.58, Z + .46, w - 1.8, .69, .06, sign); g.box(0, 3.78, Z + .5, w - 4.6, .3, .05, '#f0d995');   // sign board
  if (two) for (const x of [-2.8, 0, 2.8]) { g.box(x, 4.9, Z + .08, 1.9, 1.5, .16, wood); g.box(x, 5.02, Z + .18, 1.6, 1.26, .06, pale); g.box(x, 5.02, Z + .22, .1, 1.26, .05, wood); }
  for (const x of id % 2 ? [-X + .1] : [-X + .1, X - .1]) { g.box(x, two ? 6.1 : 4.1, Z + .9, .12, .12, 1.7, '#2a2622'); g.box(x, two ? 2.9 : 1.6, Z + 1.35, .16, two ? 3.2 : 2.5, .8, sign); g.box(x, two ? 3.2 : 1.9, Z + 1.35, .2, two ? 2.6 : 1.9, .34, '#f0d995'); }   // hanging boards
  if (west) { g.box(0, H, 0, w + .5, .35, d + .5, '#cfc8ba'); g.box(0, H + .35, Z - .15, w, 1, .5, wall); g.box(0, H + 1.35, Z - .15, 4, .9, .5, wall); g.box(0, H + 2.25, Z - .15, 4.5, .25, .8, '#cfc8ba'); }
  else {
    const o = .75, y = H - .1, t = H + 2.6, l = -X - .3, r = X + .3, f = Z + o, b = -Z - o;
    g.quad(v(l, y, f), v(r, y, f), v(r, t, 0), v(l, t, 0), roof); g.quad(v(r, y, b), v(l, y, b), v(l, t, 0), v(r, t, 0), roof);
    g.tri(v(r, y, f), v(r, y, b), v(r, t, 0), wall); g.tri(v(l, y, b), v(l, y, f), v(l, t, 0), wall); g.quad(v(l, y, b), v(r, y, b), v(r, y, f), v(l, y, f), roof);
    g.box(0, t - .1, 0, w + 1, .32, .5, '#4a5054');
  }
  g.top = H + 2.8; return g;
}
function plain() { const g = new Geo(); g.extrude(rect(14, 11), 0, 7, '#e9e6de'); g.extrude(rect(14.3, 11.3), 7, .25, '#cfcbc0', true); g.top = 7.3; return g; }

// ---------- bridges: length along x. Heights and colours are estimated from the photos ----------
function beam(g, x0, y0, x1, y1, z, t, col) {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * t / 2, ny = (x1 - x0) / L * t / 2, v = (x, y, q) => new T.Vector3(x, y, z + q * t / 2);
  g.quad(v(x0 - nx, y0 - ny, 1), v(x1 - nx, y1 - ny, 1), v(x1 + nx, y1 + ny, 1), v(x0 + nx, y0 + ny, 1), col); g.quad(v(x1 - nx, y1 - ny, -1), v(x0 - nx, y0 - ny, -1), v(x0 + nx, y0 + ny, -1), v(x1 + nx, y1 + ny, -1), col);
  g.quad(v(x0 + nx, y0 + ny, 1), v(x1 + nx, y1 + ny, 1), v(x1 + nx, y1 + ny, -1), v(x0 + nx, y0 + ny, -1), col); g.quad(v(x0 - nx, y0 - ny, -1), v(x1 - nx, y1 - ny, -1), v(x1 - nx, y1 - ny, 1), v(x0 - nx, y0 - ny, 1), col);
}
function bridge(id, L, w) {
  const g = new Geo(), c = {201: '#68747a', 202: '#5d666a', 203: '#7f8b8c'}[id], dk = '#8d8778', st = '#a59d8e', p = {201: .27, 202: .2, 203: .2}[id] * L, D = .9;
  g.box(0, .25, 0, L + 3, D - .25, w, dk); g.box(0, D, 0, L + 3, .06, w * .62, '#5b5850');
  for (const q of [-1, 1]) g.box(q * p, -.2, 0, 4.4, D + .1, w + 5, st);
  // top line of the side trusses
  const top = id === 201 ? x => { const a = Math.abs(x); return a < p ? 3 + 6.5 * Math.pow(a / p, 1.6) : 9.5 - 7.3 * Math.pow((a - p) / (L / 2 - p), .7); }
    : id === 202 ? x => 3.2 : x => 2.2 + 4.4 * Math.max(0, 1 - Math.abs(Math.abs(x) - p) / (L * .17));
  const n = 22, s = L / n;
  for (const q of [-1, 1]) { const z = q * (w / 2 - .3); g.box(0, D + .1, z, L, .5, .5, c); for (let i = 0; i < n; i++) { const x0 = -L / 2 + i * s, x1 = x0 + s, y0 = D + top(x0), y1 = D + top(x1); beam(g, x0, y0, x1, y1, z, .55, c); beam(g, x0, D, x0, y0, z, .35, c); if (i % 2) beam(g, x0, y0, x1, D, z, .32, c); else beam(g, x0, D, x1, y1, z, .32, c); } }
  if (id === 201) for (const q of [-1, 1]) { g.box(q * (p + 5), D + 6.4, 0, 6, 2.6, w * .7, '#59646a'); for (const x of [p - 2, p + 2]) g.box(q * x, D + 8.6, 0, .6, .6, w, c); }
  if (id === 202) for (const q of [-1, 1]) { const x = q * p; for (const z of [-1, 1]) for (const k of [-2.4, 2.4]) g.box(x + k, D, z * (w / 2 - .4), .7, 12, .7, c); for (const z of [-1, 1]) { beam(g, x - 2.4, D, x + 2.4, D + 6, z * (w / 2 - .4), .4, c); beam(g, x + 2.4, D + 6, x - 2.4, D + 12, z * (w / 2 - .4), .4, c); } g.box(x, D + 10, 0, 6.4, 4, w * .84, '#4d565a'); g.box(x, D, w / 2 + 2.6, 4, 4.4, 4, '#a58a6e'); g.hip(rect(5, 5, x, w / 2 + 2.6), D + 4.4, 1.5, 2.2, '#5b5e5f'); }
  g.top = 0; for (let i = 1; i < g.p.length; i += 3) if (g.p[i] > g.top) g.top = g.p[i];
  return g;
}
// a tram car, about 9 m long; the real cars' colours are not known
function tram() {
  const g = new Geo(), cr = '#efe3c2', gr = '#2f6b4f';
  g.box(0, .5, 0, 9.4, 1.3, 2.3, gr); g.box(0, 1.8, 0, 8.8, 1.1, 2.1, '#39464c'); for (let i = 0; i < 7; i++) g.box(-4.2 + i * 1.4, 1.8, 0, .22, 1.1, 2.24, cr); g.box(0, 2.9, 0, 9.7, .3, 2.5, cr); g.box(0, 3.2, 0, 5.4, .35, 1.4, cr); g.box(0, .15, 0, 5, .5, 1.7, '#2b2b2b'); beam(g, 0, 3.4, -3.6, 5.6, 0, .12, '#333');
  return g;
}

return {T, D2R, toXZ, bridge, tram, build, plain, shop, S, SIZE: [(mx(SHEET.e) - mx(SHEET.w)) * K, (my(SHEET.n) - my(SHEET.s)) * K]};
})();
