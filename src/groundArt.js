// A GROUND WITH NO PHOTOGRAPH (Moukden and Kirin, 1 December 2026: "I find the default gradients too monotone"), drawn in
// the photographs' own convention (public/avium/stadiums, every one 2000 x 400): by day, from high behind one goal, the
// pitch running away to the far goal in the middle, the two side stands as wedges framing it, the far stand small at the
// end, and the town or the country behind and above it ("Daylight, rebuild it in that layout").
//
//   seeded from the ground's name     one ground always looks the same: its roofs, tiers, corners and skyline
//   capacity                          how tall the stands rise and how many tiers they carry
//   the city's population             what stands behind the far end: towers, blocks or hills and trees
//                                     (src/data/citypop.json, the cities the engine's sides and grounds use, copied off
//                                     the Avium Map's src/data/cities.tsv)
//   the home kit                      the seats, the crowd, the fascias and the boards
//
// Used wherever a photograph would be: the match header, the full-time banner, the live sidebar and the stadium cards.

const W = 2000, H = 400, CX = 1000;
// The camera: the pitch's far goal line at FY, its half-width there FW; everything converges on VPY.
const VPY = 156, FY = 262, FW = 330, ZN = 0.262;
const kOf = (y) => (y - VPY) / (FY - VPY);             // scale at a screen height, 1 at the far goal line
const yOfZ = (z) => VPY + (FY - VPY) / z;              // screen height of a depth, 1 at the far goal line
const cache = new Map();

function seeded(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function rgb(c, dflt) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || "").trim());
  if (!m) return dflt;
  const x = m[1].length === 3 ? m[1].split("").map(d => d + d).join("") : m[1];
  return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16));
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = (c) => "#" + c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
const f1 = (v) => Math.round(v * 10) / 10;
const pts = (a) => a.map(p => f1(p[0]) + "," + f1(p[1])).join(" ");
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

function draw(name, capN, popN, c1, c2) {
  const r = seeded(name || "Neutral Ground"), rr = (a, b) => a + r() * (b - a), pick = (xs) => xs[Math.floor(r() * xs.length)];
  const cap = capN > 0 ? capN : Math.round(rr(12000, 40000));
  const pop = popN > 0 ? popN : Math.round(Math.exp(rr(Math.log(60000), Math.log(3000000))));
  const s = Math.max(0, Math.min(1, (Math.log(Math.max(cap, 300)) - Math.log(300)) / (Math.log(100000) - Math.log(300))));
  const ps = Math.max(0, Math.min(1, (Math.log(pop) - Math.log(40000)) / (Math.log(20000000) - Math.log(40000))));
  const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
  const k1 = c1, k2 = c2;
  const SKY0 = mix([98, 150, 204], [140, 160, 190], r() * .3), HAZE = mix([226, 233, 240], [242, 222, 196], r() * .5);
  const out = [], defs = [];

  // THE SKY, by day, with a few clouds.
  defs.push(`<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(SKY0)}"/><stop offset=".55" stop-color="${hex(mix(SKY0, HAZE, .6))}"/><stop offset="1" stop-color="${hex(HAZE)}"/></linearGradient>`,
    `<filter id="cloud" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>`);
  out.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
  for (let i = 0, n = 3 + Math.floor(r() * 5); i < n; i++) {
    const x = rr(0, W), y = rr(10, 90), w = rr(90, 260);
    out.push(`<g filter="url(#cloud)" opacity="${f1(rr(.45, .8))}"><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(w * .16)}" fill="#fff"/><ellipse cx="${f1(x + w * .3)}" cy="${f1(y - w * .07)}" rx="${f1(w * .45)}" ry="${f1(w * .14)}" fill="#fff"/></g>`);
  }

  // THE STANDS' SIZE. Screen height at the far goal line; tiers by capacity.
  const hs = 16 + 112 * s + rr(-6, 6);
  const tiers = s < .4 ? 1 : s < .68 ? (r() < .65 ? 2 : 1) : (r() < .55 ? 3 : 2);
  const bowl = s > .6 && r() < .6;
  const roof = s < .25 ? (r() < .7 ? "none" : "tin") : pick(s > .62 ? ["sheet", "sheet", "white"] : ["sheet", "tin", "tin", "white"]);
  const roofC = roof === "white" ? [236, 238, 240] : roof === "tin" ? pick([[62, 104, 78], [128, 62, 44], [74, 88, 104]]) : [184, 189, 197];
  const farTop = FY - 6 - hs * kOf(FY - 6) - (roof === "none" ? 0 : 10);

  // THE PLACE BEHIND, its foot hidden behind the far stand: towers for a city, blocks for a town, hills for the country.
  const hz = farTop + 14, far1 = mix(HAZE, [112, 128, 150], .45), far2 = mix(HAZE, [70, 84, 102], .6);
  const bld = (x, w, h, c, win) => {
    out.push(`<rect x="${f1(x)}" y="${f1(hz - h)}" width="${f1(w)}" height="${f1(h + 30)}" fill="${hex(c)}"/>`);
    if (win && h > 24) for (let y = hz - h + 6; y < hz; y += 7) out.push(`<rect x="${f1(x + 3)}" y="${f1(y)}" width="${f1(w - 6)}" height="1.6" fill="${hex(mix(c, HAZE, .45))}" opacity=".7"/>`);
  };
  if (ps > .55) {
    for (let x = -20; x < W; x += rr(18, 60)) bld(x, rr(30, 80), rr(30, 60 + 140 * ps), mix(far1, HAZE, rr(0, .3)), false);
    for (let x = -20; x < W; x += rr(30, 90)) bld(x, rr(34, 90), rr(18, 40 + 80 * ps), mix(far2, HAZE, rr(0, .25)), true);
  } else if (ps > .22) {
    out.push(`<path d="M0 ${f1(hz - 24)} ${Array.from({ length: 9 }, (_, i) => `Q ${f1(i * 250 + 125)} ${f1(hz - rr(34, 70))} ${f1((i + 1) * 250)} ${f1(hz - rr(18, 34))}`).join(" ")} L ${W} ${H} L 0 ${H} Z" fill="${hex(mix(far1, [96, 130, 110], .35))}"/>`);
    for (let x = -20; x < W; x += rr(26, 70)) bld(x, rr(30, 70), rr(12, 22 + 60 * ps), mix(far2, [150, 132, 112], rr(0, .35)), true);
    for (let i = 0; i < 26; i++) { const x = rr(0, W); out.push(`<circle cx="${f1(x)}" cy="${f1(hz - rr(2, 10))}" r="${f1(rr(8, 16))}" fill="${hex(mix([52, 84, 58], HAZE, rr(.1, .35)))}"/>`); }
  } else {
    for (let j = 0; j < 2; j++) {
      const base = hz - (j ? 10 : 34), amp = j ? 26 : 46, c = j ? mix([78, 112, 78], HAZE, .25) : mix([96, 128, 120], HAZE, .45);
      out.push(`<path d="M0 ${f1(base)} ${Array.from({ length: 6 }, (_, i) => `Q ${f1(i * 400 + 200)} ${f1(base - rr(amp * .4, amp))} ${f1((i + 1) * 400)} ${f1(base - rr(0, amp * .3))}`).join(" ")} L ${W} ${H} L 0 ${H} Z" fill="${hex(c)}"/>`);
    }
    for (let i = 0; i < 70; i++) { const x = rr(0, W); out.push(`<circle cx="${f1(x)}" cy="${f1(hz - rr(0, 8))}" r="${f1(rr(7, 15))}" fill="${hex(mix([44, 78, 48], HAZE, rr(0, .25)))}"/>`); }
    for (let i = 0; i < 7; i++) {
      const x = rr(80, W - 80), w = rr(26, 46), y = hz - rr(0, 6);
      out.push(`<rect x="${f1(x)}" y="${f1(y - 14)}" width="${f1(w)}" height="20" fill="#e6ddcc"/><path d="M ${f1(x - 3)} ${f1(y - 14)} L ${f1(x + w / 2)} ${f1(y - 26)} L ${f1(x + w + 3)} ${f1(y - 14)} Z" fill="${pick(["#9a4a34", "#6f4a3a", "#4f5d6b"])}"/>`);
    }
  }

  // FLOODLIGHT PYLONS behind the far corners, for the grounds that carry their lights on masts.
  if (roof === "none" || roof === "tin" || r() < .3) for (const sgn of [-1, 1]) {
    const x = CX + sgn * (FW + 120), top = farTop - rr(70, 110);
    out.push(`<path d="M ${f1(x - 4)} ${FY} L ${f1(x - 1.5)} ${f1(top + 16)} L ${f1(x + 1.5)} ${f1(top + 16)} L ${f1(x + 4)} ${FY} Z" fill="#5a5f68"/><rect x="${f1(x - 22)}" y="${f1(top)}" width="44" height="18" fill="#6b707a"/>`);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) out.push(`<rect x="${f1(x - 20 + i * 8.4)}" y="${f1(top + 2 + j * 8)}" width="6.4" height="6" fill="#d9dde3"/>`);
  }

  // A STAND: seats in the home kit, the crowd in rows, a fascia between tiers. Its four corners in screen space, near
  // and far edge at the front (the pitch side) and back (the top).
  const seat = mix(k1, BLACK, .22), seatBack = mix(k1, BLACK, .4);
  const tones = [mix(k1, WHITE, .2), k1, k1, mix(k1, BLACK, .25), k2, mix(k2, WHITE, .15), [232, 226, 214], [44, 46, 54], [150, 120, 98]];
  const stand = (fF, fN, bF, bN, kF, kN, id) => {
    // A row of heads every head and a bit, at the stand's middle depth.
    const km = (kF + kN) / 2, rows = Math.max(3, Math.round(hs * km / (2.3 * (1.15 + .95 * km))));
    defs.push(`<linearGradient id="sd${id}" gradientUnits="userSpaceOnUse" x1="${f1(fF[0])}" y1="${f1(fF[1])}" x2="${f1(bF[0])}" y2="${f1(bF[1])}"><stop offset="0" stop-color="${hex(seat)}"/><stop offset="1" stop-color="${hex(seatBack)}"/></linearGradient>`);
    out.push(`<polygon points="${pts([fF, fN, bN, bF])}" fill="url(#sd${id})"/>`);
    for (let i = 1; i < rows; i++) {
      const t = i / rows, a = lerp(fF, bF, t), b = lerp(fN, bN, t);
      out.push(`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="#000" stroke-opacity=".16" stroke-width="${f1(.6 + .5 * (kF + kN) / 2)}"/>`);
      // The crowd along the row: heads drawn as round dots on a dashed stroke, a pass per colour, each pass offset so
      // the heads sit shoulder to shoulder; the row cut in segments so the heads grow toward the camera.
      const seg = kN === kF ? 1 : 3;
      for (let g = 0; g < seg; g++) {
        const p0 = lerp(a, b, g / seg), p1 = lerp(a, b, (g + 1) / seg), kk = kF + (kN - kF) * (g + .5) / seg, d = 1.15 + .95 * kk, sp = d * 1.25;
        const passes = r() < .5 + .45 * s ? 3 : 2;
        for (let c = 0; c < passes; c++)
          out.push(`<line x1="${f1(p0[0])}" y1="${f1(p0[1] - .5 * kk)}" x2="${f1(p1[0])}" y2="${f1(p1[1] - .5 * kk)}" stroke="${hex(pick(tones))}" stroke-width="${f1(d)}" stroke-linecap="round" stroke-dasharray="0.01 ${f1(sp * 3 - .01)}" stroke-dashoffset="${f1(-c * sp - r() * .4 * sp)}"/>`);
      }
    }
    for (let i = 1; i < tiers; i++) {
      const t = i / tiers, a = lerp(fF, bF, t), b = lerp(fN, bN, t);
      out.push(`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="#2b2e35" stroke-width="${f1(1.5 + 1.2 * (kF + kN) / 2)}"/><line x1="${f1(a[0])}" y1="${f1(a[1] + 1.2)}" x2="${f1(b[0])}" y2="${f1(b[1] + 1.2)}" stroke="${hex(k2)}" stroke-width="${f1(.6 + .5 * (kF + kN) / 2)}"/>`);
    }
  };

  // THE FAR STAND, square to the camera.
  const fy = FY - 6, fk = kOf(fy), fhw = (bowl ? FW + 58 : FW + 30) * fk, fh = hs * fk;
  stand([CX - fhw, fy], [CX + fhw, fy], [CX - fhw * .97, fy - fh], [CX + fhw * .97, fy - fh], fk, fk, "f");
  if (roof !== "none") {
    out.push(`<polygon points="${pts([[CX - fhw - 8, fy - fh - 9], [CX + fhw + 8, fy - fh - 9], [CX + fhw + 8, fy - fh + 2], [CX - fhw - 8, fy - fh + 2]])}" fill="${hex(roofC)}"/>`,
      `<rect x="${f1(CX - fhw)}" y="${f1(fy - fh + 2)}" width="${f1(fhw * 2)}" height="${f1(fh * .25)}" fill="url(#shade)"/>`);
    if (roof === "tin" && r() < .7) out.push(`<path d="M ${CX - 46} ${f1(fy - fh - 9)} L ${CX} ${f1(fy - fh - 34)} L ${CX + 46} ${f1(fy - fh - 9)} Z" fill="${hex(roofC)}"/><circle cx="${CX}" cy="${f1(fy - fh - 18)}" r="6.5" fill="#f1ede2" stroke="#2b2e35" stroke-width="1"/>`);
  }

  // THE PITCH: the apron, the mown bands in depth, the markings and the far goal.
  const edge = (z, off) => { const y = yOfZ(z), k = kOf(y); return [y, (FW + off) * k]; };
  const quad = (z0, z1, o0, o1) => { const [ya, a0] = edge(z0, o0), [yb, b0] = edge(z1, o0); return [[CX - a0, ya], [CX + a0, ya], [CX + b0, yb], [CX - b0, yb]]; };
  out.push(`<polygon points="${pts(quad(1.03, ZN, 70, 70))}" fill="#4a8a3c"/>`);
  for (let i = 0; i < 12; i++) {
    const z0 = 1 - (1 - ZN) * i / 12, z1 = 1 - (1 - ZN) * (i + 1) / 12;
    out.push(`<polygon points="${pts(quad(z0, z1, 0, 0))}" fill="${i % 2 ? "#5c9e46" : "#53933f"}"/>`);
  }
  const L = (a, b, w = 1.2) => out.push(`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="#fff" stroke-opacity=".85" stroke-width="${f1(w)}"/>`);
  const P = (u, xf) => { const z = ZN + (1 - ZN) * u, y = yOfZ(z), k = kOf(y); return [CX + xf * FW * k, y]; };
  L(P(1, -1), P(1, 1)); L(P(1, -1), P(0, -1), 1.6); L(P(1, 1), P(0, 1), 1.6); L(P(.5, -1), P(.5, 1), 1.6);
  for (const [d, hw] of [[16.5 / 105, 20.16 / 34], [5.5 / 105, 9.16 / 34]]) { L(P(1, -hw), P(1 - d, -hw)); L(P(1 - d, -hw), P(1 - d, hw)); L(P(1 - d, hw), P(1, hw)); }
  { const c = P(.5, 0), ry = (P(.5 - 9.15 / 105, 0)[1] - P(.5 + 9.15 / 105, 0)[1]) / 2, rx = 9.15 / 34 * FW * kOf(c[1]);
    out.push(`<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(rx)}" ry="${f1(ry)}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.5"/>`); }
  { const gw = 7.32 / 68 * FW; out.push(`<rect x="${f1(CX - gw)}" y="${f1(FY - 24)}" width="${f1(gw * 2)}" height="24" fill="#fff" fill-opacity=".18"/><path d="M ${f1(CX - gw)} ${FY} L ${f1(CX - gw)} ${FY - 24} L ${f1(CX + gw)} ${FY - 24} L ${f1(CX + gw)} ${FY}" fill="none" stroke="#fff" stroke-width="2.4"/>`); }
  // A shadow from the stand on the sun's far side, across that touchline.
  const sun = r() < .5 ? -1 : 1;
  { const q = quad(1.03, ZN, 0, 0), side = sun < 0 ? [q[1], q[2]] : [q[0], q[3]], inset = (p, k) => [p[0] - sun * 120 * k, p[1]];
    out.push(`<polygon points="${pts([side[0], side[1], inset(side[1], kOf(side[1][1])), inset(side[0], 1)])}" fill="#000" opacity=".16"/>`); }

  // THE SIDE STANDS, the boards along their front, and their roofs. A bowl joins them to the far stand.
  const zEnd = 0.18, yN = yOfZ(zEnd), kN = kOf(yN), off = 58, rake = 1.05;
  for (const sg of [-1, 1]) {
    const fF = [CX + sg * (FW + off) * fk, fy + (bowl ? 0 : 6)], fN = [CX + sg * (FW + off) * kN, yN];
    const bF = [fF[0] + sg * rake * hs * fk, fF[1] - hs * fk], bN = [fN[0] + sg * rake * hs * kN, fN[1] - hs * kN];
    if (bowl) out.push(`<polygon points="${pts([[CX + sg * fhw, fy], fF, bF, [CX + sg * fhw * .97, fy - fh]])}" fill="${hex(seatBack)}"/>`);
    stand(fF, fN, bF, bN, fk, kN, sg < 0 ? "l" : "r");
    // The boards: panels of the two kit colours along the front.
    for (let i = 0; i < 14; i++) {
      const za = 1 - (1 - zEnd) * i / 14, zb = 1 - (1 - zEnd) * (i + 1) / 14, ya = yOfZ(za), yb = yOfZ(zb), ka = kOf(ya), kb = kOf(yb);
      const xa = CX + sg * (FW + off - 4) * ka, xb = CX + sg * (FW + off - 4) * kb;
      out.push(`<polygon points="${pts([[xa, ya], [xb, yb], [xb, yb - 3.2 * kb], [xa, ya - 3.2 * ka]])}" fill="${hex(i % 2 ? k2 : mix(k1, WHITE, .1))}"/>`);
    }
    if (roof !== "none") {
      const ov = .55, iF = [bF[0] - sg * ov * hs * fk, bF[1] - 4 * fk], iN = [bN[0] - sg * ov * hs * kN, bN[1] - 4 * kN];
      out.push(`<polygon points="${pts([bF, bN, [bN[0], bN[1] - 9 * kN], [bF[0], bF[1] - 9 * fk]])}" fill="${hex(mix(roofC, BLACK, .3))}"/>`,
        `<polygon points="${pts([[bF[0], bF[1] - 9 * fk], [bN[0], bN[1] - 9 * kN], iN, iF])}" fill="${hex(sun === sg ? mix(roofC, BLACK, .18) : roofC)}"/>`);
      // Old stands hold their roofs up on columns at the front.
      if (roof === "tin") for (let i = 1; i < 9; i++) {
        const z = 1 - (1 - zEnd) * i / 9, y = yOfZ(z), k = kOf(y), x = CX + sg * (FW + off + 6) * k, top = lerp(iF, iN, (k - fk) / (kN - fk));
        out.push(`<line x1="${f1(x)}" y1="${f1(y - 3 * k)}" x2="${f1(top[0])}" y2="${f1(top[1])}" stroke="#2f3238" stroke-width="${f1(.8 + .6 * k)}"/>`);
      }
      // Shade under the roof over the top rows.
      out.push(`<polygon points="${pts([iF, iN, lerp(fN, bN, .55), lerp(fF, bF, .55)])}" fill="#000" opacity="${sun === sg ? .22 : .12}"/>`);
    } else {
      out.push(`<line x1="${f1(bF[0])}" y1="${f1(bF[1])}" x2="${f1(bN[0])}" y2="${f1(bN[1])}" stroke="#3a3d44" stroke-width="2"/>`);
    }
  }

  defs.push(`<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>`,
    `<linearGradient id="air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(HAZE)}" stop-opacity=".18"/><stop offset=".6" stop-color="${hex(HAZE)}" stop-opacity="0"/></linearGradient>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs.join("")}</defs>${out.join("")}<rect width="${W}" height="${H}" fill="url(#air)"/></svg>`;
}

// The picture as SVG text, for a page or a file.
export function groundSvg(name, cap, c1, c2, pop) {
  const n = (v) => typeof v === "number" ? v : parseInt(String(v || "").replace(/[^\d]/g, ""), 10) || 0;
  const a = rgb(c1, [58, 68, 88]), b = rgb(c2, null) || mix(a, [255, 255, 255], .6);
  const key = [name, n(cap), n(pop), a, b].join("|");
  if (!cache.has(key)) cache.set(key, draw(name, n(cap), n(pop), a, b));
  return cache.get(key);
}
// The picture as a CSS background-image value, kept: the live match asks for it on every frame.
const urls = new Map();
export function groundBg(name, cap, c1, c2, pop) {
  const key = [name, cap, c1, c2, pop].join("|");
  if (!urls.has(key)) urls.set(key, `url("data:image/svg+xml,${encodeURIComponent(groundSvg(name, cap, c1, c2, pop))}")`);
  return urls.get(key);
}
