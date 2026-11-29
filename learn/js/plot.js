// Small canvas plotting helpers for the course. Colours come from the CSS variables,
// so plots follow the light/dark theme.

export function css(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

/** Prepare a canvas: backing store = CSS size x devicePixelRatio, draw in CSS pixels. */
export function setup(canvas, cssHeight) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || canvas.parentElement.clientWidth || 300;
  const h = cssHeight ?? (+canvas.dataset.h || 180);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  canvas.style.height = h + "px";
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

/**
 * Axes helper. x/y: {min, max, log?, label?, ticks?: number[], fmt?}
 * Returns {X(v), Y(v), inv(px,py), box}
 */
export function axes(ctx, x, y, pad = { l: 46, r: 10, t: 10, b: 30 }) {
  const { g, w, h } = ctx;
  const box = { l: pad.l, r: w - pad.r, t: pad.t, b: h - pad.b };
  const map = (a, v, lo, hi) => {
    if (a.log) return lo + (Math.log(v / a.min) / Math.log(a.max / a.min)) * (hi - lo);
    return lo + ((v - a.min) / (a.max - a.min)) * (hi - lo);
  };
  const unmap = (a, p, lo, hi) => {
    const t = (p - lo) / (hi - lo);
    return a.log ? a.min * Math.pow(a.max / a.min, t) : a.min + t * (a.max - a.min);
  };
  const X = (v) => map(x, v, box.l, box.r);
  const Y = (v) => map(y, v, box.b, box.t);
  g.font = "11px system-ui, sans-serif";
  g.strokeStyle = css("--line"); g.fillStyle = css("--muted"); g.lineWidth = 1;
  const xt = x.ticks ?? niceTicks(x), yt = y.ticks ?? niceTicks(y);
  g.textAlign = "center"; g.textBaseline = "top";
  for (const v of xt) {
    const p = X(v); if (p < box.l - 0.5 || p > box.r + 0.5) continue;
    g.beginPath(); g.moveTo(p, box.t); g.lineTo(p, box.b); g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
    g.fillText((x.fmt ?? fmt)(v), p, box.b + 4);
  }
  g.textAlign = "right"; g.textBaseline = "middle";
  for (const v of yt) {
    const p = Y(v); if (p < box.t - 0.5 || p > box.b + 0.5) continue;
    g.beginPath(); g.moveTo(box.l, p); g.lineTo(box.r, p); g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
    g.fillText((y.fmt ?? fmt)(v), box.l - 4, p);
  }
  g.strokeRect(box.l, box.t, box.r - box.l, box.b - box.t);
  if (x.label) { g.textAlign = "right"; g.textBaseline = "bottom"; g.fillText(x.label, box.r, h - 1); }
  if (y.label) { g.save(); g.translate(10, box.t); g.rotate(-Math.PI / 2); g.textAlign = "right"; g.textBaseline = "top"; g.fillText(y.label, 0, -8); g.restore(); }
  return { X, Y, box, inv: (px, py) => [unmap(x, px, box.l, box.r), unmap(y, py, box.b, box.t)] };
}

export function fmt(v) {
  const a = Math.abs(v);
  if (a >= 10000) return (v / 1000).toFixed(0) + "k";
  if (a >= 1000) return (v / 1000).toFixed(a % 1000 ? 1 : 0) + "k";
  if (a >= 10 || v === 0) return String(Math.round(v));
  if (a >= 1) return v.toFixed(1).replace(/\.0$/, "");
  return v.toPrecision(2);
}

export function niceTicks(a) {
  if (a.log) {
    const out = [];
    for (let e = Math.floor(Math.log10(a.min)); e <= Math.ceil(Math.log10(a.max)); e++)
      for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= a.min && v <= a.max) out.push(v); }
    return out;
  }
  const span = a.max - a.min, step0 = span / 5, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const out = [];
  for (let v = Math.ceil(a.min / step) * step; v <= a.max + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

export function line(g, pts, color, width = 1.5, dash = null) {
  g.save(); g.strokeStyle = color; g.lineWidth = width; if (dash) g.setLineDash(dash);
  g.beginPath(); let first = true;
  for (const [x, y] of pts) { if (!isFinite(x) || !isFinite(y)) { first = true; continue; } first ? g.moveTo(x, y) : g.lineTo(x, y); first = false; }
  g.stroke(); g.restore();
}

export function label(g, text, x, y, color, align = "left", base = "bottom") {
  g.save(); g.fillStyle = color; g.font = "12px system-ui, sans-serif"; g.textAlign = align; g.textBaseline = base;
  g.fillText(text, x, y); g.restore();
}

/** Redraw on resize and theme change. */
export function onRedraw(fn) {
  let t; const go = () => { clearTimeout(t); t = setTimeout(fn, 60); };
  addEventListener("resize", go);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", go);
  return go;
}

export const db = (p) => 10 * Math.log10(p + 1e-20);
