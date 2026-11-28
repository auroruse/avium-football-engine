// THE FINANCES MOCK (DESIGN.md "Finances and fees"; Moukden and Kirin, 28 November 2026: "Write the spec and mock it. Note
// that you can find react component libraries online for data display"). Four screens drawn from the real records
// (design/mock/finance/prep.mjs writes data.js), in the app's own frame and stylesheet, the charts with Recharts.
// The screen is picked by the address: finance.html#club, #registry, #deal, #log.
import React from "react";
import { createRoot } from "react-dom/client";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from "recharts";
import "../../../src/theme.css";
import "../../../src/ui.css";
import "./mock.css";
import headerImg from "../../../src/header.png";

const D = (window as any).FIN;
const A = "../../../public/avium/";
const LINES: Record<string, [string, string]> = {
  gate: ["Gate Receipts", "#81a1c1"], tv: ["Broadcasting", "#b48ead"], prize: ["Prize Money", "#ebcb8b"], commercial: ["Commercial", "#8fbcbb"],
  wages: ["Player Wages", "#bf616a"], staff: ["Manager", "#d08770"], ground: ["Ground", "#8a9ab0"], ops: ["Operations", "#5e6f88"],
};
const INC = ["gate", "tv", "prize", "commercial"], COST = ["wages", "staff", "ground", "ops"];
const line = (c: any, k: string) => (k === "prize" ? c.lines.prizeLeague + c.lines.prizeCup : c.lines[k]);
const avg = (k: string) => (k === "prize" ? D.leagueAvg.prizeLeague + D.leagueAvg.prizeCup : D.leagueAvg[k]);

// $324.3M, $9.5M, $832K: a figure and its unit.
const M = (v: number, sign = false) => {
  const a = Math.abs(v), s = v < 0 ? "-" : sign && v > 0 ? "+" : "";
  return s + "$" + (a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : a >= 1e3 ? Math.round(a / 1e3) + "K" : String(Math.round(a)));
};
const ticksTo = (max: number, n = 4) => { const raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= raw)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step); };
const N = (v: number) => Math.round(v).toLocaleString("en-US");
const pct = (v: number) => Math.round(v * 100) + "%";
const METAL: [number, string[] | null][] = [[90, null], [85, ["#a878d0", "#5d3096", "#240d3c"]], [80, ["#55dfa0", "#127a4a", "#05361f"]], [75, ["#f2d067", "#b5860f", "#5f4405"]],
  [65, ["#cdd5dd", "#8b949c", "#4d555c"]], [-1e9, ["#e0a071", "#a05f2c", "#4f2a12"]]];
const Badge = ({ v }: { v: number }) => { const n = Math.round(v), m = METAL.find(([x]) => n >= x)![1];
  const bg = m ? `linear-gradient(145deg,${m[0]} 0%,${m[1]} 26%,${m[2]} 50%,${m[1]} 74%,${m[0]} 100%)`
    : "linear-gradient(160deg,rgba(0,0,0,.66),rgba(0,0,0,.42) 52%,rgba(0,0,0,.68)),linear-gradient(115deg,#00e5ff,#7c5cff 20%,#ff4fa3 38%,#ffb02e 56%,#35e08a 74%,#2fa8ff)";
  return <span className="fx-bd fx-num" style={{ background: bg }}>{n}</span>; };
const posClr = (p: string) => (p === "GK" ? "#ebcb8b" : /^(CB|LB|RB|LWB|RWB)$/.test(p) ? "#81a1c1" : /^(DM|CM|AM|LM|RM)$/.test(p) ? "#a3be8c" : "#d08770");
const Pos = ({ p }: { p: string }) => <span className="fx-pos" style={{ background: posClr(p) }}>{p}</span>;
const Crest = ({ code, size = 16 }: { code: string; size?: number }) => <img className="fx-crest" src={`${A}badges/${code}.png`} width={size} height={size} alt="" />;
const LgCrest = ({ name, size = 16 }: { name: string; size?: number }) => <img className="fx-crest" src={`${A}leagues/${name}.png`} width={size} height={size} alt=""
  onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />;
const Name = ({ n }: { n: string }) => { const i = n.indexOf(" "); return <span className="fx-nm">{i < 0 ? <b>{n}</b> : <>{n.slice(0, i)} <b>{n.slice(i + 1)}</b></>}</span>; };
const Ic = ({ d, cls = "" }: { d: string; cls?: string }) => <svg className={"ux-i " + cls} viewBox="0 0 16 16"><path d={d} /></svg>;
const Arrow = () => <svg width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 5h13M10 1l4 4-4 4" /></svg>;
const Panel = ({ title, right, grow, children, style }: any) => (
  <section className={"ux-panel" + (grow ? " ux-grow" : "")} style={style}>
    <div className="ux-ph"><h2 className="ux-pt">{title}</h2>{right}</div>{children}
  </section>);

// ── The frame ────────────────────────────────────────────────────────────────────────────────────────────────────────
const Frame = ({ sec, title, crest, tabs, on, children }: any) => (
  <div className="ux-app">
    <header className="ux-topbar">
      <img className="ux-wordmark" src={headerImg} alt="" />
      <span className="ux-navbtn"><Ic d="M10 3 5 8l5 5" /></span><span className="ux-navbtn"><Ic d="m6 3 5 5-5 5" /></span>
      <nav className="ux-sections">{["Registry", "Competitions", "Tournaments", "Editor"].map(s => <span key={s} className={"ux-sec" + (s === sec ? " ux-on" : "")}>{s}</span>)}</nav>
      <div className="ux-tb-right">
        <div className="ux-search"><Ic cls="ux-s" d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10Zm4-1 3 3" /><input placeholder="Search Nations, Clubs, Players" readOnly /></div>
        <span className="ux-iconbtn"><Ic d="M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-8v2m0 8v2m6-6h-2M4 8H2m10.2-4.2-1.4 1.4M5.2 10.8l-1.4 1.4m8.4 0-1.4-1.4M5.2 5.2 3.8 3.8" /></span>
        <span className="ux-iconbtn"><Ic d="M2 4h12v8H2zM2 5l6 4 6-4" /><b className="ux-count fx-num">2</b></span>
        <span className="ux-iconbtn"><Ic d="M2 3h2l2 8h7l1.5-5H5" /></span>
        <span className="ux-avatar" />
        <span className="ux-play">Play Match <Ic d="m6 3 5 5-5 5" /></span>
      </div>
    </header>
    <div className="ux-pagebar">
      <div className="ux-pb-title">{crest && <Crest code={crest} size={22} />}<h1>{title}</h1></div>
      {tabs.map((t: string) => <span key={t} className={"ux-pb-tab" + (t === on ? " ux-on" : "")}>{t}</span>)}
    </div>
    <main className="ux-main">{children}</main>
  </div>);

// ── A club's Finances ────────────────────────────────────────────────────────────────────────────────────────────────
const Waterfall = ({ c, W, H }: { c: any; W: number; H: number }) => {
  let run = 0;
  const rows = [...INC.map(k => { const v = line(c, k), r = { k, name: LINES[k][0], base: run, v, clr: LINES[k][1], lab: M(v) }; run += v; return r; }),
    ...COST.map(k => { const v = line(c, k); run -= v; return { k, name: LINES[k][0], base: run, v, clr: LINES[k][1], lab: M(-v) }; }),
    { k: "result", name: "Result", base: run >= 0 ? 0 : run, v: Math.abs(run), clr: run >= 0 ? "#8fbf8f" : "#e08a8a", lab: M(run, true) }];
  const tick = { fill: "#b3bfcf", fontSize: 11 }, yt = ticksTo(c.income * 1.04);
  return (
    <div className="fx-chart">
      <BarChart width={W - 16} height={H} data={rows} margin={{ top: 24, right: 12, bottom: 0, left: 4 }} barCategoryGap={14}>
        <CartesianGrid vertical={false} stroke="#2a3a50" strokeDasharray="2 4" />
        <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: "#3a4d66" }} interval={0} height={28} />
        <YAxis tick={{ ...tick, fill: "#7889a0", fontFamily: "JetBrains Mono, Menlo, monospace" }} tickLine={false} axisLine={false} width={54}
          ticks={yt} domain={[0, yt[yt.length - 1]]} tickFormatter={(v: number) => (v ? "$" + Math.round(v / 1e6) + "M" : "0")} />
        <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
        <Bar dataKey="v" stackId="w" isAnimationActive={false} radius={2}>
          {rows.map(r => <Cell key={r.k} fill={r.clr} />)}
          <LabelList dataKey="lab" position="top" fill="#ffffff" fontSize={12} fontFamily="JetBrains Mono, Menlo, monospace" fontWeight={600} />
        </Bar>
      </BarChart>
    </div>);
};
const ClubFinances = ({ c = D.focus }: { c?: any }) => {
  const wmax = Math.max(...c.men.map((m: any) => m.wage));
  const men = [...c.men].sort((a: any, b: any) => b.wage - a.wage);
  const row = (k: string, cost = false) => { const v = line(c, k), a = avg(k), d = v - a; return (
    <tr key={k}>
      <td><i className="fx-sw" style={{ background: LINES[k][1] }} />{LINES[k][0]}</td>
      <td className="fx-r fx-num">{M(cost ? -v : v)}</td><td className="fx-r fx-num fx-dim">{pct(v / c.income)}</td>
      <td className="fx-r fx-num fx-dim">{M(cost ? -a : a)}</td>
      <td className={"fx-r fx-num " + ((cost ? d <= 0 : d >= 0) ? "fx-up" : "fx-down")}>{M(cost ? -d : d, true)}</td>
    </tr>); };
  const inc = c.income, cost = c.costs, aInc = INC.reduce((a, k) => a + avg(k), 0), aCost = COST.reduce((a, k) => a + avg(k), 0);
  return (
    <Frame sec="Registry" crest={c.code} title={c.name} tabs={["Overview", "History", "Finances"]} on="Finances">
      <div className="ux-body" style={{ gridTemplateColumns: "300px minmax(0, 1fr) 470px" }}>
        <div className="ux-col">
          <section className="ux-panel ux-grow fx-side">
            <div className="fx-head"><Crest code={c.code} size={68} /><h2>{c.name}</h2><span>{c.code}</span></div>
            <div className="fx-sec"><h3>Balance</h3>
              <div className="fx-hero"><b className="fx-num">{M(c.result)}</b></div>
              <dl style={{ margin: 0 }}>
                <div className="fx-kv"><dt>Cap</dt><dd className="fx-num">{M(c.income)}</dd></div>
                <div className="fx-kv"><dt>Season To Come</dt><dd className="fx-num fx-up">{M(c.result, true)}</dd></div>
                <div className="fx-kv"><dt>Fees Paid</dt><dd className="fx-num">$0</dd></div>
                <div className="fx-kv"><dt>Fees Received</dt><dd className="fx-num">$0</dd></div>
                <div className="fx-kv"><dt>Wages Of Income</dt><dd className="fx-num">{pct(c.lines.wages / c.income)}</dd></div>
              </dl></div>
            <div className="fx-sec"><h3>Following</h3>
              <dl style={{ margin: "0 0 6px" }}>
                <div className="fx-kv"><dt>Followers</dt><dd className="fx-num">{N(c.following)}</dd></div>
                <div className="fx-kv"><dt>At Home</dt><dd className="fx-num">{N(c.home)} <span className="fx-dim">{pct(c.home / c.following)}</span></dd></div>
                <div className="fx-kv"><dt>Elsewhere</dt><dd className="fx-num">{N(c.following - c.home)} <span className="fx-dim">{pct(1 - c.home / c.following)}</span></dd></div>
              </dl>
              <div className="fx-where fx-wh"><span>City</span><span className="fx-r">Followers</span><span className="fx-r">Of City's</span></div>
              {c.where.map((w: any) => (
                <div key={w.city} className={"fx-where" + (w.city === c.city ? " fx-me" : "")}>
                  <span>{w.city}</span><span className="fx-num fx-r">{N(w.n)}</span>
                  <span className="fx-num fx-r">{w.share < 0.005 ? "<1%" : pct(w.share)}</span>
                </div>))}</div>
            <div className="fx-sec"><h3>Ground</h3>
              <dl style={{ margin: 0 }}>
                <div className="fx-kv"><dt>Capacity</dt><dd className="fx-num">{N(c.capacity)}</dd></div>
                <div className="fx-kv"><dt>Crowd</dt><dd className="fx-num">{N(c.crowd)} <span className="fx-dim">{pct(c.fill)}</span></dd></div>
                <div className="fx-kv"><dt>Ticket</dt><dd className="fx-num">${Math.round(c.ticket)}</dd></div>
              </dl></div>
          </section>
        </div>
        <div className="ux-col">
          <Panel title={c.year + " Books"}><Waterfall c={c} W={1600 - 24 - 24 - 300 - 470 - 2} H={292} /></Panel>
          <Panel title="Accounts" grow>
            <div className="fx-scroll"><table className="ux-tbl fx-acc">
              <colgroup><col /><col style={{ width: 120 }} /><col style={{ width: 90 }} /><col style={{ width: 130 }} /><col style={{ width: 130 }} /></colgroup>
              <thead><tr><th /><th className="fx-r">{c.year}</th><th className="fx-r">Of Income</th><th className="fx-r">League Average</th><th className="fx-r">Against It</th></tr></thead>
              <tbody>
                <tr className="fx-grp"><td colSpan={5}>Income</td></tr>
                {INC.map(k => row(k))}
                <tr className="fx-tot"><td>Income</td><td className="fx-r fx-num">{M(inc)}</td><td /><td className="fx-r fx-num">{M(aInc)}</td><td className="fx-r fx-num fx-up">{M(inc - aInc, true)}</td></tr>
                <tr className="fx-grp"><td colSpan={5}>Costs</td></tr>
                {COST.map(k => row(k, true))}
                <tr className="fx-tot"><td>Costs</td><td className="fx-r fx-num">{M(-cost)}</td><td className="fx-r fx-num fx-dim">{pct(cost / inc)}</td><td className="fx-r fx-num">{M(-aCost)}</td><td className="fx-r fx-num fx-down">{M(aCost - cost, true)}</td></tr>
                <tr className="fx-res"><td>Result</td><td className="fx-r fx-num fx-up">{M(c.result, true)}</td><td className="fx-r fx-num fx-dim">{pct(c.result / inc)}</td><td className="fx-r fx-num">{M(aInc - aCost, true)}</td><td className="fx-r fx-num fx-up">{M(c.result - (aInc - aCost), true)}</td></tr>
              </tbody></table></div>
          </Panel>
        </div>
        <div className="ux-col">
          <Panel title="Wages" grow>
            <div className="fx-scroll"><table className="ux-tbl">
              <colgroup><col style={{ width: 46 }} /><col /><col style={{ width: 34 }} /><col style={{ width: 42 }} /><col style={{ width: 70 }} /><col style={{ width: 60 }} /><col style={{ width: 76 }} /></colgroup>
              <thead><tr><th>Pos</th><th>Player</th><th className="fx-c">Age</th><th className="fx-c">Rtg</th><th className="fx-r">Wage</th><th className="fx-r">Share</th><th className="fx-r">Value</th></tr></thead>
              <tbody>
                {men.map((m: any) => (
                  <tr key={m.id}><td><Pos p={m.pos} /></td><td><Name n={m.name} /></td><td className="fx-c fx-num">{m.age}</td><td className="fx-c"><Badge v={m.ovr} /></td>
                    <td className="fx-r fx-num">{M(m.wage)}</td><td className="fx-r fx-num fx-dim fx-wage">{(100 * m.wage / c.lines.wages).toFixed(1)}%<i><b style={{ width: pct(m.wage / wmax) }} /></i></td><td className="fx-r fx-num fx-dim">{M(m.value)}</td></tr>))}
                <tr><td><span className="fx-kind">Mgr</span></td><td><Name n={c.manager.name} /></td><td /><td className="fx-c"><Badge v={c.manager.ovr} /></td>
                  <td className="fx-r fx-num">{M(c.manager.wage)}</td><td /><td /></tr>
                <tr className="fx-tot"><td /><td>22 Players</td><td /><td /><td className="fx-r fx-num">{M(c.lines.wages)}</td><td /><td className="fx-r fx-num">{M(c.value)}</td></tr>
              </tbody></table></div>
          </Panel>
          <Panel title="Fees" style={{ flex: "0 0 96px" }}><div className="fx-none">None</div></Panel>
        </div>
      </div>
    </Frame>);
};

// ── Registry, Finances ───────────────────────────────────────────────────────────────────────────────────────────────
const HOME_TABS = ["Overview", "Teams", "Players", "Managers", "Stadiums", "Trades", "Finances", "Rating Changes"];
const WagesScatter = ({ W, H }: { W: number; H: number }) => {
  const raw = D.league.map((c: any) => ({ x: c.income / 1e6, y: c.lines.wages / 1e6, code: c.code, red: c.result < 0 }));
  const xt = ticksTo(Math.max(...raw.map((p: any) => p.x)) * 1.05), max = xt[xt.length - 1], yt = ticksTo(Math.max(...raw.map((p: any) => p.y)) * 1.08), ymax = yt[yt.length - 1];
  // Each code beside its dot, on the side with room; a dot whose code would sit on another's goes without.
  const iw = W - 16 - 62 - 18, ih = H - 30 - 18 - 30, placed: number[][] = [];
  const pts = [...raw].sort((a: any, b: any) => b.x - a.x).map((p: any) => { const px = p.x / max * iw, py = ih - p.y / ymax * ih;
    const fits = (b: number[]) => !placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const right = [px + 6, py - 6, px + 32, py + 6], left = [px - 32, py - 6, px - 6, py + 6], dot = [px - 5, py - 5, px + 5, py + 5];
    const side = fits(right) && px + 32 < iw ? "r" : fits(left) ? "l" : ""; placed.push(dot); if (side) placed.push(side === "r" ? right : left);
    return { ...p, side }; });
  const tick = { fill: "#7889a0", fontSize: 11, fontFamily: "JetBrains Mono, Menlo, monospace" };
  const Dot = (p: any) => (<g><circle cx={p.cx} cy={p.cy} r={4} fill={p.payload.red ? "#e08a8a" : "#8fbf8f"} stroke="#141c2b" strokeWidth={1.5} />
    {p.payload.side && <text x={p.cx + (p.payload.side === "r" ? 7 : -7)} y={p.cy + 3.5} textAnchor={p.payload.side === "r" ? "start" : "end"} fontSize={10} fill="#b3bfcf">{p.payload.code}</text>}</g>);
  return (
    <div className="fx-chart">
      <ScatterChart width={W - 16} height={H} margin={{ top: 30, right: 18, bottom: 18, left: 0 }}>
        <CartesianGrid stroke="#2a3a50" strokeDasharray="2 4" />
        <XAxis type="number" dataKey="x" domain={[0, max]} ticks={xt} tick={tick} tickLine={false} axisLine={{ stroke: "#3a4d66" }} tickFormatter={(v: number) => "$" + v + "M"}
          label={{ value: "Income", position: "insideBottom", offset: -10, fill: "#b3bfcf", fontSize: 11 }} />
        <YAxis type="number" dataKey="y" domain={[0, ymax]} ticks={yt} tick={tick} tickLine={false} axisLine={false} width={62} tickFormatter={(v: number) => "$" + v + "M"}
          label={{ value: "Wages", position: "top", offset: 12, fill: "#b3bfcf", fontSize: 11 }} />
        <ZAxis range={[40, 40]} />
        <ReferenceLine segment={[{ x: 0, y: 0 }, { x: Math.min(max, ymax / 0.55), y: Math.min(ymax, max * 0.55) }]} stroke="#b3bfcf" strokeDasharray="4 4" />
        <Scatter data={pts} shape={<Dot />} isAnimationActive={false} />
      </ScatterChart>
    </div>);
};
const RegistryFinances = () => {
  const cs = D.league, imax = Math.max(...cs.map((c: any) => c.income)), lg = D.leagues.find((l: any) => l.name === D.leagueName);
  return (
    <Frame sec="Registry" title="Registry" tabs={HOME_TABS} on="Finances">
      <div className="ux-body" style={{ gridTemplateColumns: "350px minmax(0, 1fr) 390px" }}>
        <div className="ux-col"><Panel title="Leagues" grow>
          <div className="fx-scroll"><table className="ux-tbl">
            <colgroup><col /><col style={{ width: 46 }} /><col style={{ width: 74 }} /><col style={{ width: 38 }} /></colgroup>
            <thead><tr><th>League</th><th className="fx-r">Pull</th><th className="fx-r">Income</th><th className="fx-r">Red</th></tr></thead>
            <tbody>{D.leagues.map((l: any) => (
              <tr key={l.name} className={l.name === D.leagueName ? "fx-sel" : ""}>
                <td><span className="fx-tc"><LgCrest name={l.name} /><span>{l.name}</span></span></td>
                <td className="fx-r fx-num">{l.pull.toFixed(2)}</td><td className="fx-r fx-num">{M(l.income)}</td>
                <td className={"fx-r fx-num" + (l.red ? " fx-down" : " fx-dim")}>{l.red}</td></tr>))}</tbody>
          </table></div></Panel></div>
        <div className="ux-col"><Panel title={D.leagueName} grow>
          <div className="fx-scroll"><table className="ux-tbl">
            <colgroup><col style={{ width: 34 }} /><col /><col style={{ width: 118 }} /><col style={{ width: 150 }} /><col style={{ width: 78 }} /><col style={{ width: 58 }} /><col style={{ width: 82 }} /><col style={{ width: 82 }} /></colgroup>
            <thead><tr><th className="fx-c">#</th><th>Club</th><th>Crowd</th><th>Income</th><th className="fx-r" /><th className="fx-r">Wages</th><th className="fx-r">Result</th><th className="fx-r">Balance</th></tr></thead>
            <tbody>{cs.map((c: any) => (
              <tr key={c.code} className={c.code === D.focus.code ? "fx-sel" : ""} style={{ height: 30 }}>
                <td className="fx-c fx-num fx-dim">{c.place}</td><td><span className="fx-tc"><Crest code={c.code} /><span>{c.name}</span></span></td>
                <td><div className="fx-fill"><span className="fx-num fx-r">{N(c.crowd)}</span><div className="fx-bar"><i style={{ width: pct(c.crowd / c.capacity) }} /></div></div></td>
                <td><div className="fx-stack" style={{ width: pct(c.income / imax) }}>{INC.map(k => <i key={k} style={{ background: LINES[k][1], flex: line(c, k) }} />)}</div></td>
                <td className="fx-r fx-num">{M(c.income)}</td>
                <td className={"fx-r fx-num" + (c.lines.wages / c.income > 0.75 ? " fx-down" : "")}>{pct(c.lines.wages / c.income)}</td>
                <td className={"fx-r fx-num " + (c.result >= 0 ? "fx-up" : "fx-down")}>{M(c.result, true)}</td>
                <td className={"fx-r fx-num" + (c.result < 0 ? " fx-down" : "")}>{M(c.result)}</td></tr>))}</tbody>
          </table></div>
          <div className="fx-key">{INC.map(k => <span key={k}><i className="fx-sw" style={{ background: LINES[k][1] }} />{LINES[k][0]}</span>)}</div>
        </Panel></div>
        <div className="ux-col">
          <Panel title="Wages Against Income"><WagesScatter W={390 - 2} H={340} /></Panel>
          <Panel title="League" grow>
            <dl style={{ margin: 0 }}>
              <div className="fx-kv"><dt>Clubs</dt><dd className="fx-num">{lg.clubs}</dd></div>
              <div className="fx-kv"><dt>Pull</dt><dd className="fx-num">{lg.pull.toFixed(2)}</dd></div>
              <div className="fx-kv"><dt>Average Club Rating</dt><dd className="fx-num">{lg.quality.toFixed(1)}</dd></div>
              <div className="fx-kv"><dt>Pot</dt><dd className="fx-num">{M(lg.pot)}</dd></div>
              <div className="fx-kv"><dt>Clubs' Income</dt><dd className="fx-num">{M(lg.income)}</dd></div>
              <div className="fx-kv"><dt>Paid In Wages</dt><dd className="fx-num">{M(lg.income * D.F.WAGE_SHARE)}</dd></div>
              <div className="fx-kv"><dt>Clubs In The Red</dt><dd className="fx-num fx-down">{lg.red} Of {lg.clubs}</dd></div>
            </dl>
          </Panel>
        </div>
      </div>
    </Frame>);
};

// ── Editor, Trades: a deal with money ────────────────────────────────────────────────────────────────────────────────
const DEAL = { inId: "p1957", outId: "p3309", feeIn: 28.5e6, feeOut: 17e6 };
const Squad = ({ c, out, to, pickOut }: any) => (
  <section className="ux-panel ux-grow">
    <div className="fx-clubhead"><Crest code={c.code} size={28} /><h2>{c.name}</h2>
      <div className="fx-stat"><b className="fx-num">{M(c.result)}</b><span>Balance</span></div>
      <div className="fx-stat"><b className="fx-num">{M(c.lines.wages)}</b><span>Wages</span></div>
      <div className="fx-stat"><b className="fx-num">22 / 22</b><span>Places</span></div></div>
    <div className="fx-scroll"><table className="ux-tbl">
      <colgroup><col style={{ width: 46 }} /><col /><col style={{ width: 34 }} /><col style={{ width: 42 }} /><col style={{ width: 66 }} /><col style={{ width: 62 }} /><col style={{ width: 54 }} /></colgroup>
      <thead><tr><th>Pos</th><th>Player</th><th className="fx-c">Age</th><th className="fx-c">Rtg</th><th className="fx-r">Value</th><th className="fx-r">Wage</th><th /></tr></thead>
      <tbody>{c.men.map((m: any) => (
        <tr key={m.id} className={m.id === out ? "fx-out" : ""}><td><Pos p={m.pos} /></td><td><Name n={m.name} /></td><td className="fx-c fx-num">{m.age}</td>
          <td className="fx-c"><Badge v={m.ovr} /></td><td className="fx-r fx-num">{M(m.value)}</td><td className="fx-r fx-num fx-dim">{M(m.wage)}</td>
          <td className="fx-r">{m.id === out && <span className="fx-tag"><Arrow /><Crest code={to} size={14} /></span>}</td></tr>))}</tbody>
    </table></div>
    <div className="fx-picks"><h3>Picks</h3>
      <div className={"fx-pick" + (pickOut ? " fx-out" : "")}><span className="fx-pk fx-num">{c.pick}</span><span>1936 ANCC Draft</span><span className="fx-num">{M(c.pickValue)}</span>
        <span style={{ width: 42, textAlign: "right" }}>{pickOut && <span className="fx-tag"><Arrow /><Crest code={to} size={14} /></span>}</span></div>
      <div style={{ height: 8 }} /></div>
  </section>);
const DealScreen = () => {
  const a = D.focus, b = D.other, inn = b.men.find((m: any) => m.id === DEAL.inId), out = a.men.find((m: any) => m.id === DEAL.outId);
  const paidA = DEAL.feeIn, paidB = DEAL.feeOut, netA = paidB - paidA, netB = -netA;
  const giveA = out.value + a.pickValue + paidA, getA = inn.value + paidB, rA = giveA / getA, rB = getA / giveA;
  const pos = (r: number) => pct(clampN((Math.log2(r) + 2) / 4, 0, 1));
  const offers = [
    ["Your Move", [[[a.code, b.code], b.name, "Shenouda, Tanioka, Pick 43", "$11.5M", true], [[a.code, "VKS"], "VKS", "Kuznetsov", "$48.0M", false]]],
    ["Waiting", [[[a.code, "KOS"], "Kōshū Sentinels", "La Barca", "Loan", false]]],
    ["Declined", [[[a.code, "ARM"], "Arminia Berelstein", "Van Can", "$120M", false]]],
  ];
  const sum = (label: string, x: any, y: any, cls = ["", ""]) => <tr><td>{label}</td><td className={"fx-r fx-num " + cls[0]}>{x}</td><td className={"fx-r fx-num " + cls[1]}>{y}</td></tr>;
  const then = (x: number, y: number) => <>{M(x)} <span className="fx-dim">to</span> {M(y)}</>;
  return (
    <Frame sec="Editor" title="Editor" tabs={["Home", "Inbox", "Trades", "Activity"]} on="Trades">
      <div className="ux-body" style={{ gridTemplateColumns: "230px minmax(0, 1fr) minmax(0, 1fr) 390px" }}>
        <div className="ux-col"><section className="ux-panel ux-grow"><div className="fx-rail">
          <button className="fx-new">New Deal</button>
          {offers.map(([h, list]: any) => (<React.Fragment key={h}><h3><span>{h}</span><span className="fx-num">{list.length}</span></h3>
            {list.map(([codes, t, s, m, on]: any) => (
              <div key={t} className={"fx-offer" + (on ? " fx-on" : "")}><span className="fx-tc" style={{ gap: 4 }}>{codes.map((x: string) => <Crest key={x} code={x} size={20} />)}</span>
                <div><b>{t}</b><span>{s}</span></div><span className="fx-num">{m}</span></div>))}</React.Fragment>))}
        </div></section></div>
        <div className="ux-col"><Squad c={a} out={DEAL.outId} to={b.code} pickOut /></div>
        <div className="ux-col"><Squad c={b} out={DEAL.inId} to={a.code} /></div>
        <div className="ux-col"><section className="ux-panel ux-grow">
          <div className="ux-ph"><h2 className="ux-pt">The Deal</h2></div>
          <div className="fx-ihead"><span /><span /><span /><span /><span /><span className="fx-c">Loan</span><span className="fx-r">Fee</span></div>
          <div>
            <div className="fx-item"><Pos p={inn.pos} /><Name n={inn.name} /><Crest code={b.code} size={18} /><Arrow /><Crest code={a.code} size={18} /><i className="fx-sw2" />
              <div className="fx-fee fx-num"><em>$</em>28.5M</div></div>
            <div className="fx-item"><Pos p={out.pos} /><Name n={out.name} /><Crest code={a.code} size={18} /><Arrow /><Crest code={b.code} size={18} /><i className="fx-sw2" />
              <div className="fx-fee fx-num"><em>$</em>17.0M</div></div>
            <div className="fx-item"><span className="fx-pk fx-num">{a.pick}</span><span>1936 Draft Pick</span><Crest code={a.code} size={18} /><Arrow /><Crest code={b.code} size={18} /><span />
              <div className="fx-fee fx-num fx-off"><em>Worth</em>{M(a.pickValue).slice(1)}</div></div>
          </div>
          <div className="fx-add"><span className="ux-btn">Add Cash</span><span className="ux-btn">Add Club</span></div>
          <table className="ux-tbl fx-sum" style={{ borderTop: "1px solid var(--ux-line)" }}>
            <colgroup><col /><col style={{ width: 138 }} /><col style={{ width: 138 }} /></colgroup>
            <thead><tr><th /><th className="fx-r fx-club"><span className="fx-tc"><Crest code={a.code} />{a.code}</span></th><th className="fx-r fx-club"><span className="fx-tc"><Crest code={b.code} />{b.code}</span></th></tr></thead>
            <tbody>
              {sum("Fees Paid", M(-paidA), M(-paidB))}
              {sum("Fees Received", M(paidB, true), M(paidA, true))}
              {sum("Net", M(netA, true), M(netB, true), [netA < 0 ? "fx-down" : "fx-up", netB < 0 ? "fx-down" : "fx-up"])}
              {sum("Balance", then(a.result, a.result + netA), then(b.result, b.result + netB))}
              {sum("Wages", then(a.lines.wages, a.lines.wages - out.wage + inn.wage), then(b.lines.wages, b.lines.wages - inn.wage + out.wage))}
              {sum("Value In", M(inn.value), M(out.value + a.pickValue))}
              {sum("Places", "22 / 22", "22 / 22")}
            </tbody></table>
          <div className="fx-range"><h3>Gives Against Gets</h3>
            {[[a, rA], [b, rB]].map(([c, r]: any) => (<div key={c.code} className="fx-rg"><Crest code={c.code} size={18} /><span className="fx-num">{M(r === rA ? giveA : getA)}</span>
              <div className="fx-track"><i /><b style={{ left: pos(r) }} /></div><span className="fx-num fx-r fx-up">{r.toFixed(2)}</span></div>))}
            <div className="fx-scale"><span /><span /><div><span style={{ left: "25%" }}>0.5</span><span style={{ left: "50%" }}>1</span><span style={{ left: "75%" }}>2</span></div><span /></div>
          </div>
          <div className="fx-go"><button>Send Offer</button><button className="fx-pri">Apply Now</button></div>
        </section></div>
      </div>
    </Frame>);
};
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ── Registry, Trades: the log with fees ──────────────────────────────────────────────────────────────────────────────
const LogScreen = () => {
  const rows = D.log, clubs = new Map<string, any>();
  for (const r of rows) { const f = clubs.get(r.from) || { code: r.from, name: r.fromName, spent: 0, got: 0 }; f.got += r.fee; clubs.set(r.from, f);
    const t = clubs.get(r.to) || { code: r.to, name: r.toName, spent: 0, got: 0 }; t.spent += r.fee; clubs.set(r.to, t); }
  const cl = [...clubs.values()].map(c => ({ ...c, net: c.got - c.spent })).sort((x, y) => x.net - y.net), nmax = Math.max(...cl.map(c => Math.abs(c.net)));
  const total = rows.reduce((a: number, r: any) => a + r.fee, 0);
  return (
    <Frame sec="Registry" title="Registry" tabs={HOME_TABS} on="Trades">
      <div className="ux-body" style={{ gridTemplateColumns: "240px minmax(0, 1fr) 450px" }}>
        <div className="ux-col"><Panel title="Seasons" grow>
          <table className="ux-tbl"><colgroup><col /><col style={{ width: 52 }} /><col style={{ width: 84 }} /></colgroup>
            <thead><tr><th>Season</th><th className="fx-r">Deals</th><th className="fx-r">Fees</th></tr></thead>
            <tbody><tr className="fx-sel"><td className="fx-num">1936</td><td className="fx-r fx-num">{rows.length}</td><td className="fx-r fx-num">{M(total)}</td></tr>
              <tr><td className="fx-num">1935</td><td className="fx-r fx-num">{D.deals1935}</td><td className="fx-r fx-num fx-dim">$0</td></tr></tbody></table>
        </Panel></div>
        <div className="ux-col"><Panel title="Deals" grow right={<div className="ux-search" style={{ marginLeft: "auto", width: 220, height: 26 }}><Ic cls="ux-s" d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10Zm4-1 3 3" /><input placeholder="Search Players, Clubs" readOnly /></div>}>
          <div className="fx-scroll"><table className="ux-tbl">
            <colgroup><col style={{ width: 70 }} /><col style={{ width: 72 }} /><col style={{ width: 48 }} /><col /><col style={{ width: 36 }} /><col style={{ width: 44 }} /><col style={{ width: 76 }} /><col style={{ width: 76 }} /><col style={{ width: 72 }} /><col style={{ width: 28 }} /><col style={{ width: 72 }} /></colgroup>
            <thead><tr><th>Date</th><th>Kind</th><th>Pos</th><th>Player</th><th className="fx-c">Age</th><th className="fx-c">Rtg</th><th className="fx-r">Value</th><th className="fx-r">Fee</th><th className="ux-sep">From</th><th /><th>To</th></tr></thead>
            <tbody>{rows.slice(0, 34).map((r: any, i: number) => (
              <tr key={i}><td className="fx-num fx-dim">{i < 14 ? "28 Nov" : i < 27 ? "27 Nov" : "26 Nov"}</td><td><span className="fx-kind">{i === 9 || i === 22 ? "Loan" : "Move"}</span></td>
                <td><Pos p={r.pos.split("/")[0]} /></td><td><Name n={r.name} /></td><td className="fx-c fx-num">{r.age}</td><td className="fx-c"><Badge v={r.ovr} /></td>
                <td className="fx-r fx-num fx-dim">{M(r.value)}</td><td className="fx-r fx-num">{i === 9 || i === 22 ? <span className="fx-dim">Loan</span> : M(r.fee)}</td>
                <td className="ux-sep"><span className="fx-tc"><Crest code={r.from} />{r.from}</span></td><td className="fx-dim"><Arrow /></td>
                <td><span className="fx-tc"><Crest code={r.to} />{r.to}</span></td></tr>))}</tbody>
          </table></div></Panel></div>
        <div className="ux-col"><Panel title="Clubs" grow>
          <div className="fx-scroll"><table className="ux-tbl">
            <colgroup><col /><col style={{ width: 68 }} /><col style={{ width: 68 }} /><col style={{ width: 74 }} /><col style={{ width: 64 }} /></colgroup>
            <thead><tr><th>Club</th><th className="fx-r">Paid</th><th className="fx-r">Received</th><th className="fx-r">Net</th><th /></tr></thead>
            <tbody>{cl.slice(0, 34).map(c => (
              <tr key={c.code}><td><span className="fx-tc"><Crest code={c.code} /><span>{c.name}</span></span></td>
                <td className="fx-r fx-num">{c.spent ? M(c.spent) : <span className="fx-dim">$0</span>}</td><td className="fx-r fx-num">{c.got ? M(c.got) : <span className="fx-dim">$0</span>}</td>
                <td className={"fx-r fx-num " + (c.net < 0 ? "fx-down" : "fx-up")}>{M(c.net, true)}</td>
                <td><div className="fx-net">{c.net < 0 ? <i className="fx-l" style={{ width: pct(-c.net / nmax) }} /> : <span />}<u />{c.net >= 0 ? <i className="fx-g" style={{ width: pct(c.net / nmax) }} /> : <span />}</div></td></tr>))}</tbody>
          </table></div></Panel></div>
      </div>
    </Frame>);
};

const SCREENS: Record<string, () => JSX.Element> = { club: ClubFinances, toyama: () => <ClubFinances c={D.toyama} />, registry: RegistryFinances, deal: DealScreen, log: LogScreen };
const Screen = SCREENS[window.location.hash.slice(1)] || ClubFinances;
createRoot(document.getElementById("root")!).render(<Screen />);
