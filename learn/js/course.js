// Course engine: chapter routing, progress, retrieval practice, predictions,
// self-explanation, glossary, numeric checks. No dependencies.
import { QUESTIONS } from "./questions.js";
import { GLOSSARY } from "./glossary.js";

const KEY = "songofice.learn.v1";
const store = { done: {}, q: {}, predict: {}, explain: {}, conf: [] };
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const chapters = $$("main > article[data-ch]");
const WIDGETS = {
  // widget name -> module that exports init(el)
  tone: "./w-sound.js", scope: "./w-sound.js", decibel: "./w-sound.js",
  fourier: "./w-spectrum.js", fftlab: "./w-spectrum.js", livespec: "./w-spectrum.js", parabola: "./w-spectrum.js",
  strikes: "./w-strikes.js", livestrikes: "./w-strikes.js",
  prominence: "./w-tone.js", aggregate: "./w-tone.js",
  stiffness: "./w-plate.js", dispersion: "./w-plate.js", coincidence: "./w-plate.js", hear: "./w-plate.js",
  fit: "./w-fit.js", water: "./w-fit.js", temperature: "./w-fit.js",
  beam: "./w-hold.js", westergaard: "./w-hold.js", hold: "./w-hold.js", sensitivity: "./w-hold.js",
  salt: "./w-salt.js", pipeline: "./w-pipeline.js",
};
const started = new WeakSet();

// ---------- routing ----------
function show(id) {
  const ch = chapters.find((c) => c.id === id) ?? chapters[0];
  for (const c of chapters) c.hidden = c !== ch;
  $$("#toc a").forEach((a) => a.toggleAttribute("aria-current", a.getAttribute("href") === "#" + ch.id));
  document.title = ch.dataset.title + " · How Song of Ice works";
  initChapter(ch);
  renderProgress();
  scrollTo({ top: 0 });
  $("#tocToggle")?.setAttribute("aria-expanded", "false");
  $("#toc").classList.remove("open");
}
addEventListener("hashchange", () => show(location.hash.slice(1)));

function initChapter(ch) {
  if (started.has(ch)) return;
  started.add(ch);
  warmup(ch);
  for (const el of $$("[data-widget]", ch)) {
    const name = el.dataset.widget, mod = WIDGETS[name];
    if (!mod) continue;
    import(mod).then((m) => m[name](el)).catch((e) => {
      el.insertAdjacentHTML("beforeend", `<p class="small bad">This interactive could not start: ${e.message}</p>`);
      console.error(e);
    });
  }
  for (const el of $$(".quiz[data-q]", ch)) renderQuestion(el, QUESTIONS[el.dataset.q]);
  const next = chapters[chapters.indexOf(ch) + 1];
  const nav = document.createElement("nav");
  nav.className = "chapter-nav";
  const prev = chapters[chapters.indexOf(ch) - 1];
  nav.innerHTML = (prev ? `<a class="button" href="#${prev.id}">← ${prev.dataset.title}</a>` : "<span></span>") +
    `<button class="primary done-btn" type="button">${store.done[ch.id] ? "✓ Done" : "Mark chapter done"}</button>` +
    (next ? `<a class="button" href="#${next.id}">${next.dataset.title} →</a>` : "<span></span>");
  ch.append(nav);
  $(".done-btn", nav).addEventListener("click", (e) => {
    store.done[ch.id] = Date.now(); save(); e.target.textContent = "✓ Done"; renderProgress();
    if (next) location.hash = next.id;
  });
}

// ---------- progress ----------
function renderProgress() {
  for (const a of $$("#toc a")) a.classList.toggle("done", !!store.done[a.getAttribute("href").slice(1)]);
  const n = chapters.filter((c) => store.done[c.id]).length;
  $("#progressBar").style.width = (100 * n / chapters.length) + "%";
  $("#progressText").textContent = `${n} of ${chapters.length} chapters`;
  const c = store.conf;
  const sure = c.filter((x) => x.sure), unsure = c.filter((x) => !x.sure);
  const pct = (a) => a.length ? Math.round(100 * a.filter((x) => x.ok).length / a.length) + "%" : "–";
  $("#calibration").textContent = c.length < 4 ? "Answer a few questions to see how well your confidence matches your accuracy."
    : `When you felt sure you were right ${pct(sure)} of the time (${sure.length} answers); when unsure, ${pct(unsure)} (${unsure.length}).`;
}

// ---------- questions ----------
// Spaced retrieval: each chapter opens with two questions from earlier chapters, preferring
// ones answered wrong or long ago (a simple Leitner scheme: box 0..4, higher = seen correct more often).
function warmup(ch) {
  const box = $(".warmup", ch);
  if (!box) return;
  const idx = chapters.indexOf(ch);
  const pool = Object.entries(QUESTIONS).filter(([, q]) => chapters.findIndex((c) => c.id === q.ch) < idx && !q.noWarmup);
  if (!pool.length) { box.remove(); return; }
  const score = ([id]) => { const s = store.q[id]; if (!s) return 1.5 + Math.random(); return s.box * 2 - (Date.now() - s.t) / 864e5 + Math.random(); };
  pool.sort((a, b) => score(a) - score(b));
  box.innerHTML = `<h3>Warm-up: from earlier chapters</h3><p class="small">Recalling something you learned a while ago makes it stick far better than re-reading it.</p>`;
  for (const [id, q] of pool.slice(0, 2)) {
    const d = document.createElement("div"); d.className = "quiz"; box.append(d); renderQuestion(d, q, id);
  }
}

function renderQuestion(el, q, id = el.dataset.q) {
  if (!q) { el.textContent = "Missing question " + id; return; }
  el.innerHTML = `<p class="q">${q.prompt}</p>`;
  let chosen = null;
  const form = document.createElement("div"); form.className = "q-body"; el.append(form);
  if (q.options) {
    q.options.forEach((o, i) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "opt"; b.innerHTML = o.text;
      b.addEventListener("click", () => { $$(".opt", form).forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); chosen = i; conf.hidden = false; });
      form.append(b);
    });
  } else {
    form.innerHTML = `<label class="num">${q.label ?? "Your answer"} <input type="text" inputmode="decimal" autocomplete="off"> ${q.unit ?? ""}</label>`;
    $("input", form).addEventListener("input", (e) => { chosen = e.target.value; conf.hidden = !chosen; });
  }
  const conf = document.createElement("div"); conf.className = "conf"; conf.hidden = true;
  conf.innerHTML = `<span class="small">How sure are you?</span> <button type="button" data-s="1">Sure</button> <button type="button" data-s="0">Guessing</button>`;
  el.append(conf);
  const fb = document.createElement("div"); fb.className = "feedback"; fb.hidden = true; el.append(fb);
  conf.addEventListener("click", (e) => {
    const s = e.target.dataset.s; if (s == null) return;
    let ok, msg;
    if (q.options) { ok = !!q.options[chosen].correct; msg = q.options[chosen].why ?? ""; }
    else {
      const v = parseFloat(String(chosen).replace(",", ".").replace(/\s/g, ""));
      ok = isFinite(v) && Math.abs(v - q.answer) <= (q.tol ?? 0.05) * Math.abs(q.answer);
      msg = isFinite(v) ? "" : "That isn't a number.";
    }
    const sure = s === "1";
    store.conf.push({ ok, sure }); if (store.conf.length > 200) store.conf.shift();
    const st = store.q[id] ?? { box: 0 };
    st.box = ok ? Math.min(4, st.box + 1) : 0; st.t = Date.now(); store.q[id] = st; save();
    fb.hidden = false; fb.className = "feedback " + (ok ? "good" : "bad");
    const surprise = !ok && sure ? " <em>You were sure, and that's the best moment to learn: confident errors that get corrected are remembered well.</em>" : "";
    fb.innerHTML = `<b>${ok ? "Right." : "Not quite."}</b> ${msg} ${q.explain ?? ""}${surprise}`;
    if (q.options) $$(".opt", form).forEach((b, i) => { b.disabled = true; if (q.options[i].correct) b.classList.add("right"); });
    else $("input", form).disabled = true;
    conf.hidden = true;
    const again = document.createElement("button"); again.type = "button"; again.className = "link"; again.textContent = "Try again";
    again.addEventListener("click", () => renderQuestion(el, q, id)); fb.append(" ", again);
    renderProgress();
  });
}

// ---------- predict -> observe -> explain ----------
for (const p of $$(".predict")) {
  const id = p.dataset.id, reveal = p.nextElementSibling?.classList.contains("reveal") ? p.nextElementSibling : null;
  if (reveal && !store.predict[id]) reveal.hidden = true;
  for (const b of $$("button[data-v]", p)) {
    if (store.predict[id] === b.dataset.v) b.classList.add("sel");
    b.addEventListener("click", () => {
      store.predict[id] = b.dataset.v; save();
      $$("button[data-v]", p).forEach((x) => x.classList.toggle("sel", x === b));
      if (reveal) { reveal.hidden = false; reveal.classList.add("just"); }
      const out = $(".predict-note", p); if (out) out.hidden = false;
    });
  }
}

// ---------- explain it yourself ----------
for (const ex of $$(".explain")) {
  const id = ex.dataset.id, ta = $("textarea", ex), model = $(".model", ex), btn = $("button", ex);
  ta.value = store.explain[id] ?? "";
  model.hidden = true;
  ta.addEventListener("input", () => { store.explain[id] = ta.value; save(); });
  btn.addEventListener("click", () => { model.hidden = !model.hidden; btn.textContent = model.hidden ? "Compare with our explanation" : "Hide our explanation"; });
}

// ---------- fill-in steps of worked examples ----------
for (const inp of $$("input[data-answer]")) {
  const check = () => {
    const v = parseFloat(inp.value.replace(",", ".").replace(/\s/g, "")), a = +inp.dataset.answer, tol = +(inp.dataset.tol ?? 0.03);
    const ok = isFinite(v) && Math.abs(v - a) <= tol * Math.abs(a);
    inp.classList.toggle("ok", ok); inp.classList.toggle("no", !ok && inp.value !== "");
    const hint = inp.parentElement.querySelector(".hint"); if (hint) hint.hidden = ok || inp.value === "";
    const after = inp.closest(".step")?.nextElementSibling;
    if (ok && after?.classList.contains("after")) after.hidden = false;
  };
  inp.addEventListener("change", check); inp.addEventListener("keyup", (e) => e.key === "Enter" && check());
  inp.closest(".step")?.nextElementSibling?.classList.contains("after") && (inp.closest(".step").nextElementSibling.hidden = true);
}
for (const b of $$("button.show-step")) b.addEventListener("click", () => { const t = b.nextElementSibling; t.hidden = !t.hidden; });

// ---------- glossary: tap a term for its definition ----------
const pop = document.createElement("div"); pop.className = "gloss-pop"; pop.hidden = true; pop.setAttribute("role", "dialog"); document.body.append(pop);
for (const t of $$("[data-term]")) {
  t.setAttribute("tabindex", "0"); t.setAttribute("role", "button"); t.classList.add("term");
  const open = (e) => {
    e.stopPropagation();
    const g = GLOSSARY[t.dataset.term]; if (!g) return;
    pop.innerHTML = `<b>${g.term}</b> ${g.def}`;
    pop.hidden = false;
    const r = t.getBoundingClientRect(), pw = Math.min(320, innerWidth - 32);
    pop.style.width = pw + "px";
    pop.style.left = Math.max(16, Math.min(innerWidth - pw - 16, r.left + scrollX)) + "px";
    pop.style.top = (r.bottom + scrollY + 6) + "px";
  };
  t.addEventListener("click", open);
  t.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open(e)));
}
document.addEventListener("click", () => (pop.hidden = true));
document.addEventListener("keydown", (e) => e.key === "Escape" && (pop.hidden = true));

// ---------- glossary page ----------
const gl = $("#glossaryList");
if (gl) gl.innerHTML = Object.values(GLOSSARY).sort((a, b) => a.term.localeCompare(b.term)).map((g) => `<dt>${g.term}</dt><dd>${g.def}</dd>`).join("");

// ---------- table of contents ----------
$("#toc ol").innerHTML = chapters.map((c) => `<li><a href="#${c.id}">${c.dataset.title}</a></li>`).join("");
$("#tocToggle").addEventListener("click", (e) => {
  const open = $("#toc").classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", String(open));
});
$("#reset").addEventListener("click", () => {
  if (!$("#reset").dataset.armed) { $("#reset").dataset.armed = "1"; $("#reset").textContent = "Click again to erase your progress"; return; }
  for (const k of Object.keys(store)) store[k] = Array.isArray(store[k]) ? [] : {};
  save(); location.reload();
});

show(location.hash.slice(1) || chapters[0].id);
