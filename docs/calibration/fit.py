"""Fit frequency -> thickness models to docs/calibration/readings.json and draw fit.svg.

Usage: python3 docs/calibration/fit.py   (numpy only). Writes fit.json and fit.svg next to this file.

Points: one per independent thickness value. The Romeyn groups of one lake and drilled thickness are
merged into their median, so 25 groups at four thicknesses don't outweigh the other sources 25 to 7.
Fits are least squares in log-log space (relative errors count equally at 22 mm and 255 mm).
"""
import json, math, os
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(here, "readings.json")))
pts = data["points"]

# Analyzer failures: the app's group reading is >10% off the author's own frequency for the same events.
# That is an error in reading the audio, not information about the ice, so it is left out of the fit.
for p in pts:
    if p["set"] == "romeyn2023" and p["frequency"] and abs(p["frequency"] / p["authorFrequency"] - 1) > 0.1:
        p["useInFit"] = False
        p["excluded"] = "app reading >10% from the author's frequency"

fit_pts = []
rom = {}
for p in pts:
    if p["set"] == "romeyn2023" and p["useInFit"]:
        rom.setdefault((p["lake"], p["thicknessMm"]), []).append(p["frequency"])
for (lake, mm), fs in sorted(rom.items(), key=lambda x: x[0][1]):
    fit_pts.append({"label": f"{lake} {mm:g} mm (drilled)", "set": "romeyn2023", "h": mm, "f": float(np.median(fs)), "n": len(fs)})
for p in pts:
    if p["set"] != "romeyn2023" and p["useInFit"] and p["frequency"]:
        fit_pts.append({"label": p["file"], "set": p["set"], "h": p["thicknessMm"], "f": p["frequency"], "n": 1})

h = np.array([p["h"] for p in fit_pts]); f = np.array([p["f"] for p in fit_pts])
x, y = np.log(h), np.log(f)

# Model 1: f = k / h  (the coincidence model's form; one parameter)
logk = np.mean(y + x); k = math.exp(logk)
res1 = y - (logk - x)
# Model 2: f = A / h^b  (power law; two parameters)
B = np.vstack([np.ones_like(x), -x]).T
(logA, b), *_ = np.linalg.lstsq(B, y, rcond=None); A = math.exp(logA)
res2 = y - (logA - b * x)
# Thickness error of each model, in % (h_est / h - 1)
def herr(model):
    return [100 * (model(fi) / hi - 1) for fi, hi in zip(f, h)]
m_k = lambda fi: k / fi
m_p = lambda fi: (A / fi) ** (1 / b)
m_isk = lambda fi: 34300 / fi
m_old = lambda fi: (38578 / fi) ** (1 / 1.046)
rms = lambda e: float(np.sqrt(np.mean(np.square(e))))
# Leave-one-out for model 1, so the error isn't measured on the points it was fitted to
loo = []
for i in range(len(h)):
    kk = math.exp(np.mean(np.delete(y + x, i)))
    loo.append(100 * (kk / f[i] / h[i] - 1))
loo_p = []
for i in range(len(h)):
    xi, yi = np.delete(x, i), np.delete(y, i)
    (la, bb), *_ = np.linalg.lstsq(np.vstack([np.ones_like(xi), -xi]).T, yi, rcond=None)
    loo_p.append(100 * ((math.exp(la) / f[i]) ** (1 / bb) / h[i] - 1))
# Bootstrap 95% interval for k
rng = np.random.default_rng(1)
boots = [math.exp(np.mean((y + x)[rng.integers(0, len(h), len(h))])) for _ in range(5000)]
ci = [float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))]

out = {
    "points": [dict(p, fh=p["f"] * p["h"]) for p in fit_pts],
    "excluded": [p for p in pts if not p["useInFit"]],
    "model_k_over_h": {"k": k, "k_95ci_bootstrap": ci, "rms_thickness_error_pct": rms(herr(m_k)), "loo_rms_thickness_error_pct": rms(loo)},
    "model_power": {"A": A, "b": float(b), "rms_thickness_error_pct": rms(herr(m_p)), "loo_rms_thickness_error_pct": rms(loo_p)},
    "iskunskap_34300": {"rms_thickness_error_pct": rms(herr(m_isk)), "errors_pct": herr(m_isk)},
    "old_fit_38578_1.046": {"rms_thickness_error_pct": rms(herr(m_old)), "errors_pct": herr(m_old)},
    "per_point_error_pct_k_over_h": herr(m_k),
}
json.dump(out, open(os.path.join(here, "fit.json"), "w"), indent=1)

# ---- SVG: log-log scatter with fitted lines ----
W, H, L, R, T, Bm = 760, 520, 70, 200, 30, 60
hx = (15, 300); fy = (100, 2000)
X = lambda v: L + (math.log(v) - math.log(hx[0])) / (math.log(hx[1]) - math.log(hx[0])) * (W - L - R)
Y = lambda v: H - Bm - (math.log(v) - math.log(fy[0])) / (math.log(fy[1]) - math.log(fy[0])) * (H - T - Bm)
s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="system-ui,sans-serif" font-size="12">',
     '<style>text{fill:#222}.g{stroke:#ddd}.ax{stroke:#444}@media(prefers-color-scheme:dark){text{fill:#ddd}.g{stroke:#444}.ax{stroke:#aaa}}</style>',
     f'<rect width="{W}" height="{H}" fill="none"/>']
for v in [20, 30, 50, 100, 200, 300]:
    s.append(f'<line class="g" x1="{X(v):.1f}" y1="{T}" x2="{X(v):.1f}" y2="{H-Bm}"/><text x="{X(v):.1f}" y="{H-Bm+16}" text-anchor="middle">{v}</text>')
for v in [100, 200, 300, 500, 1000, 2000]:
    s.append(f'<line class="g" x1="{L}" y1="{Y(v):.1f}" x2="{W-R}" y2="{Y(v):.1f}"/><text x="{L-6}" y="{Y(v)+4:.1f}" text-anchor="end">{v}</text>')
s.append(f'<line class="ax" x1="{L}" y1="{H-Bm}" x2="{W-R}" y2="{H-Bm}"/><line class="ax" x1="{L}" y1="{T}" x2="{L}" y2="{H-Bm}"/>')
s.append(f'<text x="{(L+W-R)/2}" y="{H-18}" text-anchor="middle">ice thickness (mm, log scale)</text>')
s.append(f'<text transform="translate(18 {(T+H-Bm)/2}) rotate(-90)" text-anchor="middle">tone the app reads (Hz, log scale)</text>')
def line(fn, color, dash=""):
    pts_ = " ".join(f"{X(v):.1f},{Y(fn(v)):.1f}" for v in np.geomspace(hx[0], hx[1], 40) if fy[0] <= fn(v) <= fy[1])
    s.append(f'<polyline points="{pts_}" fill="none" stroke="{color}" stroke-width="2" {dash}/>')
line(lambda v: k / v, "#d1495b")
line(lambda v: 34300 / v, "#888", 'stroke-dasharray="6 4"')
line(lambda v: A / v ** b, "#2e86ab", 'stroke-dasharray="2 3"')
col = {"romeyn2023": "#d1495b", "karnis": "#2e86ab", "natgeo": "#e0a100", "klankbeeld": "#6a994e", "hiidenvesi": "#8e44ad"}
for p in pts:
    if p["set"] == "romeyn2023" and p["frequency"]:
        filled = p["useInFit"]
        s.append(f'<circle cx="{X(p["thicknessMm"]):.1f}" cy="{Y(p["frequency"]):.1f}" r="3" fill="{col["romeyn2023"] if filled else "none"}" stroke="{col["romeyn2023"]}" opacity="0.6"/>')
for p in pts:
    if p["set"] == "romeyn2023" or not p["frequency"]: continue
    c = col[p["set"]]; cx, cy = X(p["thicknessMm"]), Y(p["frequency"])
    if p.get("rangeMm"):
        s.append(f'<line x1="{X(p["rangeMm"][0]):.1f}" y1="{cy:.1f}" x2="{X(p["rangeMm"][1]):.1f}" y2="{cy:.1f}" stroke="{c}" stroke-width="2"/>')
    if p["useInFit"]:
        s.append(f'<rect x="{cx-5:.1f}" y="{cy-5:.1f}" width="10" height="10" fill="{c}"/>')
    else:
        s.append(f'<rect x="{cx-5:.1f}" y="{cy-5:.1f}" width="10" height="10" fill="none" stroke="{c}" stroke-width="2"/>')
for p in fit_pts:
    if p["set"] == "romeyn2023":
        s.append(f'<circle cx="{X(p["h"]):.1f}" cy="{Y(p["f"]):.1f}" r="7" fill="none" stroke="{col["romeyn2023"]}" stroke-width="2.5"/>')
lx, ly = W - R + 14, T + 6
leg = [("circle", col["romeyn2023"], "Romeyn 2023, drilled (group; ring = lake median)"), ("rect", col["karnis"], "kärnis video, on-screen label"),
       ("rect", col["natgeo"], "National Geographic, gauge 45 mm"), ("rectopen", col["klankbeeld"], "Freesound, \"about 6-8 cm\" (not fitted)"),
       ("rectopen", col["hiidenvesi"], "Hiidenvesi captions (not fitted)"),
       ("line", "#d1495b", f"fit f = {k:,.0f} / h"), ("dash", "#888", "Iskunskap 34,300 / h"), ("dot", "#2e86ab", f"power law {A:,.0f} / h^{b:.3f}")]
for i, (kind, c, t) in enumerate(leg):
    yy = ly + i * 30
    if kind == "circle": s.append(f'<circle cx="{lx+6}" cy="{yy}" r="4" fill="{c}"/>')
    elif kind == "rect": s.append(f'<rect x="{lx+1}" y="{yy-5}" width="10" height="10" fill="{c}"/>')
    elif kind == "rectopen": s.append(f'<rect x="{lx+1}" y="{yy-5}" width="10" height="10" fill="none" stroke="{c}" stroke-width="2"/>')
    else:
        d = {"line": "", "dash": 'stroke-dasharray="6 4"', "dot": 'stroke-dasharray="2 3"'}[kind]
        s.append(f'<line x1="{lx-4}" y1="{yy}" x2="{lx+16}" y2="{yy}" stroke="{c}" stroke-width="2" {d}/>')
    # wrap long legend text
    words, lines_, cur = t.split(), [], ""
    for w in words:
        if len(cur) + len(w) > 26: lines_.append(cur); cur = w
        else: cur = (cur + " " + w).strip()
    lines_.append(cur)
    for j, ln in enumerate(lines_[:2]):
        s.append(f'<text x="{lx+22}" y="{yy+4+j*12}" font-size="11">{ln}</text>')
s.append("</svg>")
open(os.path.join(here, "fit.svg"), "w").write("\n".join(s))
print(json.dumps({kk: vv for kk, vv in out.items() if kk not in ("points", "excluded")}, indent=1))
for p in out["points"]: print(f'{p["label"]:<45} h={p["h"]:>5g} f={p["f"]:7.1f} f*h={p["fh"]:8.0f}')
