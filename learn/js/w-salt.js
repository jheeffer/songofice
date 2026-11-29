import { slider, row, button, out, h } from "./ui.js";

// Brine volume -> strength and stiffness ratios -> effect on the app's thickness and capacity.
// Relations as quoted in the text: Frankenstein & Garner 1967, Timco & O'Brien 1994, Timco & Weeks 2010.
export function salt(el) {
  el.classList.add("w");
  const r = row(el);
  const S = slider(r, { label: "Salinity of the ice", min: 0, max: 10, step: 0.1, value: 0.5, fmt: (v) => v.toFixed(1), unit: "psu" });
  const T = slider(r, { label: "Ice temperature", min: -20, max: -1, step: 0.5, value: -3, fmt: (v) => v.toFixed(1), unit: "°C" });
  const pr = row(el);
  for (const [name, s, t] of [["Bothnian Bay, April", 0.2, -3], ["Bothnian Bay, February", 0.5, -3], ["Sea ice, mid-winter", 5, -5], ["Sea ice, warm", 5, -2]])
    button(pr, name).addEventListener("click", () => { S.value = s; T.value = t; });
  const o = out(el);
  const upd = () => {
    const vb = 1e-3 * S.value * (0.532 + 49.185 / Math.abs(T.value));
    const sr = Math.exp(-5.88 * Math.sqrt(vb)), er = Math.max(0.05, 1 - 3.51 * vb);
    const hr = 1 / Math.sqrt(er), pr2 = sr / er;
    o.innerHTML = `Brine volume v<sub>b</sub> = ${(vb * 1000).toFixed(1)} ‰. Strength × ${sr.toFixed(2)} (1.76·e<sup>−5.88√v<sub>b</sub></sup> / 1.76); stiffness × ${er.toFixed(2)}.<br>
      True thickness = app reading × ${hr.toFixed(3)} (<b>${((hr - 1) * 100).toFixed(1)}%</b> thicker than read).<br>
      True capacity = app capacity × <b>${pr2.toFixed(2)}</b>. ${pr2 < 0.9 ? "<b class='bad'>The app would overstate what this ice carries.</b>" : ""}
      <span class="small">Salinities for the Bothnian Bay from Granskog et al. 2004; the sea-ice salinity and all temperatures are illustrative picks.</span>`;
  };
  S.on(upd); T.on(upd); upd();
}
