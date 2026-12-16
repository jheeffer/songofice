import { setup, axes, line, css, label } from "./plot.js";
import { slider, row, canvas, button, out, h, select, n0, sig } from "./ui.js";
import { assessLoad, loadWarnings, ICE_TYPES, WATERS, RISKS, LOAD_DEFAULTS } from "../../js/load.js";

const KGF = 9.80665;

// Cross-section of a bent beam: linear stress, maximum at the surface.
export function beam(el) {
  el.classList.add("w");
  const r = row(el);
  const hh = slider(r, { label: "Ice thickness", min: 3, max: 40, step: 0.5, value: 10, fmt: (v) => v.toFixed(1), unit: "cm" });
  const M = slider(r, { label: "Bending moment M", min: 100, max: 3000, step: 50, value: 1000, fmt: n0, unit: "N·m per m" });
  const c = canvas(el, 170, "Cross-section of the ice with the bending stress from squeezed (top) to stretched (bottom)");
  const o = out(el);
  const draw = () => {
    const { g, w, h: H } = setup(c), hm = hh.value / 100, s = 6 * M.value / hm ** 2 / 1e6, ok = s < 1.73;
    const maxH = 40, th = (H - 20) * (hh.value / maxH), y0 = (H - th) / 2, x0 = 20, xm = w * 0.45;
    g.fillStyle = css("--ice"); g.globalAlpha = 0.6; g.fillRect(x0, y0, xm - x0 - 20, th); g.globalAlpha = 1;
    label(g, "ice", x0 + 6, y0 + th / 2 + 5, css("--text"));
    const sc = (w - xm - 20) / 2 / 6; // 6 MPa half-width
    const len = Math.min(w - xm - 20, s * sc), mid = xm + (w - xm - 20) / 2;
    g.fillStyle = css("--air"); g.globalAlpha = 0.5;
    g.beginPath(); g.moveTo(mid, y0 + th / 2); g.lineTo(mid - Math.min(len, mid - xm), y0); g.lineTo(mid, y0); g.fill();
    g.fillStyle = ok ? css("--good") : css("--bad");
    g.beginPath(); g.moveTo(mid, y0 + th / 2); g.lineTo(mid + Math.min(len, w - 20 - mid), y0 + th); g.lineTo(mid, y0 + th); g.fill(); g.globalAlpha = 1;
    line(g, [[mid, y0 - 6], [mid, y0 + th + 6]], css("--text"), 1);
    label(g, "squeezed", mid - 4, y0 - 2, css("--muted"), "right");
    label(g, "stretched", mid + 4, y0 + th + 14, css("--muted"), "left");
    o.innerHTML = `σ = 6M / h² = 6 × ${n0(M.value)} / ${hm.toFixed(3)}² = <b>${s.toFixed(2)} MPa</b> at the bottom surface. ` +
      (ok ? `Below the average breaking stress of freshwater ice (about 1.7 MPa).` : `<b class="bad">Above the average breaking stress (about 1.7 MPa): it would likely crack.</b>`);
  };
  [hh, M].forEach((s) => s.on(draw)); new ResizeObserver(draw).observe(c); draw();
}

// Westergaard interior load: what A would be at failure, and how it changes with h.
export function westergaard(el) {
  el.classList.add("w");
  el.insertAdjacentHTML("afterbegin", `<p><span class="tag-own">our own calculation</span> Westergaard's formula with typical values, to show where A comes from and how much margin the guidelines keep.</p>`);
  const r = row(el);
  const hh = slider(r, { label: "Ice thickness", min: 4, max: 60, step: 1, value: 10, unit: "cm" });
  const b = slider(r, { label: "Load spread over a radius of", min: 5, max: 40, step: 1, value: 10, unit: "cm" });
  const r2 = row(el);
  const E = slider(r2, { label: "Ice E", min: 1, max: 10, step: 0.5, value: 5, fmt: (v) => v.toFixed(1), unit: "GPa" });
  const sf = slider(r2, { label: "Ice strength", min: 0.5, max: 2.5, step: 0.05, value: 1.73, fmt: (v) => v.toFixed(2), unit: "MPa" });
  const c = canvas(el, 220, "A at failure against thickness, compared with the guideline value 4");
  const o = out(el);
  const nu = 0.33, kw = 1000 * 9.81;
  const Afail = (hcm) => {
    const hm = hcm / 100, D = E.value * 1e9 * hm ** 3 / (12 * (1 - nu * nu)), l = Math.pow(D / kw, 0.25);
    const coef = 3 * (1 + nu) / (2 * Math.PI) * (Math.log(l / (b.value / 100)) + 0.6159); // sigma = coef * P / h^2
    const P = sf.value * 1e6 * hm * hm / coef; // N
    return { A: P / KGF / (hcm * hcm), P: P / KGF, l, coef };
  };
  const draw = () => {
    const ctx = setup(c), g = ctx.g;
    const ax = axes(ctx, { min: 4, max: 60, label: "thickness, cm" }, { min: 0, max: 25, label: "A, kg/cm²" });
    const pts = []; for (let x = 4; x <= 60; x += 0.5) pts.push([ax.X(x), ax.Y(Afail(x).A)]);
    line(g, pts, css("--bad"), 2.5);
    line(g, [[ax.box.l, ax.Y(4)], [ax.box.r, ax.Y(4)]], css("--good"), 2, [5, 4]);
    label(g, "guideline k = 4", ax.box.r - 4, ax.Y(4) - 4, css("--good"), "right");
    label(g, "A at which it breaks", ax.box.r - 4, ax.Y(Afail(60).A) - 6, css("--bad"), "right");
    const a = Afail(hh.value);
    g.fillStyle = css("--text"); g.beginPath(); g.arc(ax.X(hh.value), ax.Y(a.A), 5, 0, 7); g.fill();
    o.innerHTML = `ℓ = ${a.l.toFixed(2)} m. The bracket [ln(ℓ/b) + 0.6159] = ${(a.coef / (3 * (1 + nu) / (2 * Math.PI))).toFixed(2)}. ` +
      `Breaking load ≈ <b>${n0(a.P)} kg</b>, so A at failure ≈ ${a.A.toFixed(1)} kg/cm²: ${(a.A / 4).toFixed(1)}× the cautious guideline value 4. ` +
      `Note how slowly A changes with thickness: that's the logarithm, and why one constant A works as a rule of thumb.`;
  };
  [hh, b, E, sf].forEach((s) => s.on(draw)); new ResizeObserver(draw).observe(c); draw();
}

// The app's own load calculation.
export function hold(el) {
  el.classList.add("w");
  const r = row(el);
  const t = slider(r, { label: "Thickness reading", min: 20, max: 300, step: 1, value: 120, unit: "mm" });
  const w = slider(r, { label: "Your weight with gear", min: 40, max: 200, step: 5, value: LOAD_DEFAULTS.weightKg, unit: "kg" });
  const r2 = row(el);
  const ice = select(r2, "Ice type", Object.entries(ICE_TYPES).map(([k, v]) => [k, v.label]), "clear");
  const wat = select(r2, "Water", Object.entries(WATERS).map(([k, v]) => [k, v.label]), "lake");
  const risk = select(r2, "Risk", Object.entries(RISKS).map(([k, v]) => [k, v.label]), "cautious");
  const o = out(el), warn = h(`<ul class="small"></ul>`); el.append(warn);
  const upd = () => {
    const s = { ice: ice.value, water: wat.value, risk: risk.value, weightKg: w.value };
    const res = assessLoad(t.value, s), R = RISKS[s.risk], I = ICE_TYPES[s.ice];
    if (res.status === "no-estimate") { o.innerHTML = `<b>No estimate:</b> ${res.reasons.join(", ")}.`; }
    else {
      const base = s.water === "river" ? R.kRiver : R.kLake;
      const v = res.status === "meets-guidance" ? ["yes", "Yes"] : res.status === "below-minimum" && res.holds ? ["but", "Yes, but"] : ["no", "No"];
      o.innerHTML = `k = ${base} (${s.water}, ${R.label.toLowerCase()}) × ${I.strength} (${I.label.toLowerCase()}) = <b>${res.k}</b><br>
        h = ${t.value} mm = ${res.usedCm.toFixed(1)} cm<br>
        P = k × h² = ${res.k} × ${res.usedCm.toFixed(1)}² = <b>${n0(res.capacityKg)} kg</b> · minimum for this situation: ${res.minCm} cm<br>
        <span class="verdict ${v[0]}">${v[1]}</span> ${res.reasons.length ? "(" + res.reasons.join("; ") + ")" : ""}`;
    }
    warn.innerHTML = loadWarnings(s, null, res).map((x) => `<li>${x}</li>`).join("");
  };
  [t, w].forEach((x) => x.on(upd)); [ice, wat, risk].forEach((x) => x.addEventListener("change", upd)); upd();
}

// How a thickness error propagates to capacity.
export function sensitivity(el) {
  el.classList.add("w");
  const e = slider(row(el), { label: "Reading error", min: -30, max: 30, step: 1, value: 12, fmt: (v) => (v > 0 ? "+" : "") + v, unit: "%" });
  const c = canvas(el, 200, "Capacity error against thickness error");
  const o = out(el);
  const draw = () => {
    const ctx = setup(c), g = ctx.g;
    const ax = axes(ctx, { min: -30, max: 30, label: "thickness error, %" }, { min: -60, max: 75, label: "capacity error, %" });
    const pts = []; for (let x = -30; x <= 30; x += 0.5) pts.push([ax.X(x), ax.Y(((1 + x / 100) ** 2 - 1) * 100)]);
    line(g, [[ax.X(-30), ax.Y(-30)], [ax.X(30), ax.Y(30)]], css("--muted"), 1, [4, 4]);
    line(g, pts, css("--bad"), 2.5);
    const y = ((1 + e.value / 100) ** 2 - 1) * 100;
    g.fillStyle = css("--text"); g.beginPath(); g.arc(ax.X(e.value), ax.Y(y), 5, 0, 7); g.fill();
    o.innerHTML = `A reading ${Math.abs(e.value)}% too ${e.value >= 0 ? "thick" : "thin"} makes the capacity ${(1 + e.value / 100).toFixed(2)}² = ${((1 + e.value / 100) ** 2).toFixed(2)}×, <b>${y >= 0 ? "+" : ""}${y.toFixed(0)}%</b>. ` +
      `Example: true 10 cm (400 kg at k = 4) read as ${(10 * (1 + e.value / 100)).toFixed(1)} cm gives ${n0(4 * (10 * (1 + e.value / 100)) ** 2)} kg.`;
  };
  e.on(draw); new ResizeObserver(draw).observe(c); draw();
}
