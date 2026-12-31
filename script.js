"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- little effects: hearts and a paw trail ---------- */
const fx = $("#fx");
function sprite(kind, x, y, size, color, frames, opts) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("width", size); s.setAttribute("height", size); s.style.fill = color;
  s.innerHTML = `<use href="#${kind}"/>`;
  (document.querySelector("dialog[open]") || fx).append(s);
  if (s.parentNode !== fx) Object.assign(s.style, { position: "fixed", left: 0, top: 0, pointerEvents: "none" });
  s.animate(frames.map(f => ({ transform: `translate(${x + f[0] - size / 2}px,${y + f[1] - size / 2}px) rotate(${f[2]}deg) scale(${f[3]})`, opacity: f[4] })), { fill: "both", ...opts }).onfinish = () => s.remove();
}
function hearts(x, y, n = 14, spread = 190) {
  if (calm) return;
  const cols = ["#eba39c", "#fdf1df", "#8a1b28", "#c23a45"];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, d = spread * (0.35 + Math.random() * 0.65), dx = Math.cos(a) * d, dy = Math.sin(a) * d - 60;
    const r = Math.random() * 80 - 40;
    sprite(Math.random() < 0.25 ? "paw" : "heart", x, y, 14 + Math.random() * 26, cols[i % 4],
      [[0, 0, 0, 0, 1], [dx * 0.8, dy * 0.8, r, 1.1, 1], [dx, dy + 130, r * 2, 0.6, 0]], { duration: 1200 + Math.random() * 900, easing: "cubic-bezier(.15,.7,.4,1)" });
  }
}
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
let tx = 0, ty = 0, foot = 1;
addEventListener("pointermove", e => {
  if (calm || e.pointerType !== "mouse") return;
  const dx = e.clientX - tx, dy = e.clientY - ty, d = Math.hypot(dx, dy);
  if (d < 64) return;
  tx = e.clientX; ty = e.clientY; foot = -foot;
  const a = Math.atan2(dy, dx), red = e.target.closest && e.target.closest("[data-red]");
  const ox = -Math.sin(a) * 11 * foot, oy = Math.cos(a) * 11 * foot, deg = a * 57.3 + 90;
  sprite("paw", tx + ox, ty + oy, 20, red ? "#fdf1df" : "#c23a45", [[0, 0, deg, 0.7, 0.42], [0, 0, deg, 1, 0.3], [0, 0, deg, 1, 0]], { duration: 1300 });
}, { passive: true });

/* ---------- 1. crossword ---------- */
/* dir 0 = across, 1 = down. Change a clue by editing its text. */
const WORDS = [
  { w: "BUNNY",  r: 0, c: 8, dir: 1, clue: "Your other cute name" },
  { w: "BURGER", r: 1, c: 2, dir: 1, clue: "Two buns together make a perfect ___" },
  { w: "DICKER", r: 1, c: 4, dir: 1, clue: "The part I love most about you, as a curse word for you" },
  { w: "BESTIE", r: 1, c: 6, dir: 1, clue: "We are more than lovers, we are ___" },
  { w: "KITTY",  r: 4, c: 4, dir: 0, clue: "My spirit animal" },
  { w: "MORER",  r: 6, c: 0, dir: 0, clue: "You love me more? I love you ___" }
];
const grid = $("#grid"), duo = $("#duo"), cells = new Map(), key = (r, c) => r + "," + c;
let cur = null, skipped = "", opened = false, moodT;

{ /* build the grid */
  let n = 0;
  const starts = new Map();
  [...WORDS].sort((a, b) => a.r - b.r || a.c - b.c).forEach(o => { const k = key(o.r, o.c); if (!starts.has(k)) starts.set(k, ++n); o.n = starts.get(k); });
  WORDS.forEach(o => {
    o.cells = [...o.w].map((ch, i) => {
      const r = o.r + (o.dir ? i : 0), c = o.c + (o.dir ? 0 : i), k = key(r, c);
      if (!cells.has(k)) cells.set(k, { r, c, ch, words: [] });
      cells.get(k).words.push(o);
      return cells.get(k);
    });
  });
  [...cells.values()].sort((a, b) => a.r - b.r || a.c - b.c).forEach(q => {
    const el = q.el = document.createElement("div");
    el.className = "cell"; el.style.gridArea = `${q.r + 1}/${q.c + 1}`;
    const num = starts.get(key(q.r, q.c));
    el.innerHTML = `${num ? `<small>${num}</small>` : ""}<input type="text" id="c${q.r}-${q.c}" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next" aria-label="Row ${q.r + 1}, column ${q.c + 1}">`;
    q.in = el.lastChild; grid.append(el);
    q.in.addEventListener("focus", () => { if (!cur || !q.words.includes(cur)) pick(q.words.find(o => !o.done) || q.words[0]); q.in.select(); });
    let had = false;
    q.in.addEventListener("pointerdown", () => { had = document.activeElement === q.in; });
    q.in.addEventListener("click", () => { if (had && q.words.length > 1) pick(q.words.find(o => o !== cur)); });
    q.in.addEventListener("input", () => {
      let v = q.in.value.toUpperCase().replace(/[^A-Z]/g, "");
      if (v.length > 1 && q.prev && v[0] === q.prev) v = v.slice(1);
      q.in.value = q.lock ? q.ch : "";
      Music.begin();
      type(q, v);
    });
    q.in.addEventListener("keydown", e => {
      const mv = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (mv) { e.preventDefault(); const t = cells.get(key(q.r + mv[0], q.c + mv[1])); if (t) { const o = t.words.find(o => o.dir === (mv[0] ? 1 : 0)); if (o) pick(o); t.in.focus(); } }
      else if (e.key === "Backspace" && (!q.in.value || q.lock)) { e.preventDefault(); const p = step(q, -1); if (p && !p.lock) p.in.value = p.prev = ""; }
      else if (e.key === "Enter") { const next = WORDS.find(o => !o.done && o !== cur); if (next) start(next); }
    });
  });
  [0, 1].forEach(d => WORDS.filter(o => o.dir === d).sort((a, b) => a.n - b.n).forEach(o => {
    const li = o.li = document.createElement("li");
    li.innerHTML = `<button type="button"><b>${o.n}</b><span>${o.clue}</span></button>`;
    li.firstChild.onclick = () => start(o);
    $(d ? "#down" : "#across").append(li);
  }));
  $("#score").innerHTML = '<svg><use href="#paw"/></svg>'.repeat(6);
}
function pick(o) {
  cur = o;
  $("#nowClue").textContent = `${o.n} ${o.dir ? "down" : "across"}: ${o.clue}`;
  cells.forEach(q => q.el.classList.toggle("word", q.words.includes(o)));
  WORDS.forEach(x => x.li.classList.toggle("now", x === o));
}
function start(o) { pick(o); (o.cells.find(q => !q.in.value) || o.cells[0]).in.focus(); }
function step(q, d) {
  if (!cur) return null;
  let i = cur.cells.indexOf(q) + d;
  skipped = "";
  while (d > 0 && cur.cells[i] && cur.cells[i].lock) skipped = cur.cells[i++].ch;
  const t = cur.cells[i];
  if (t) t.in.focus();
  return t;
}
/* takes one letter or a whole swiped word; retyping an already solved letter is fine */
function type(q, text) {
  let t = q;
  if (!text) { q.prev = ""; return; }
  for (const ch of text) {
    if (!t) break;
    if (skipped === ch) { skipped = ""; continue; }
    if (t.lock) { t = step(t, 1); if (ch === q.ch) { skipped = ""; continue; } if (!t) break; }
    t.in.value = t.prev = ch;
    t = step(t, 1);
  }
  check();
}
function mood(m, ms = 1300) { duo.classList.remove("yay", "love", "hmm"); if (m) duo.classList.add(m); clearTimeout(moodT); if (ms) moodT = setTimeout(() => duo.classList.remove(m), ms); }
function check() {
  let won = false;
  WORDS.forEach(o => {
    if (o.done) return;
    const typed = o.cells.map(q => q.in.value).join("");
    if (typed.length < o.w.length) { o.last = ""; return; }
    if (typed === o.w) {
      o.done = won = true; o.li.classList.add("done");
      o.cells.forEach((q, i) => { q.lock = true; q.in.readOnly = true; q.el.style.setProperty("--n", i); q.el.classList.add("done"); });
      hearts(...mid(o.cells[2].el), 12, 130);
      $("#say").textContent = o.w.toLowerCase() + " is right";
    } else if (typed !== o.last) {
      o.last = typed; mood("hmm", 900);
      o.cells.forEach(q => { if (!q.lock) { q.el.classList.add("bad"); setTimeout(() => q.el.classList.remove("bad"), 420); } });
      $("#say").textContent = "Not that word, try again";
    }
  });
  const n = WORDS.filter(o => o.done).length;
  $$("#score svg").forEach((s, i) => s.classList.toggle("on", i < n));
  $("#score").setAttribute("aria-label", n + " of 6 words found");
  if (!won) return;
  if (n < 6) { mood("yay"); setTimeout(() => { if (cur && cur.done && !opened) start(WORDS.find(o => !o.done)); }, 650); }
  else win();
}
function win() {
  if (opened) return;
  opened = true; mood("love", 0);
  document.activeElement.blur();
  try { localStorage.setItem("our2026", "1"); } catch {}
  $("#gate").scrollTo({ top: 0, behavior: "smooth" });
  $("#say").textContent = "All six. Opening.";
  [250, 700, 1150].forEach((t, i) => setTimeout(() => hearts(innerWidth * [0.5, 0.3, 0.7][i], innerHeight * 0.42, 22, 330), t));
  setTimeout(openDoors, calm ? 300 : 1900);
}
$("#treat").onclick = () => {
  Music.begin();
  const o = cur && !cur.done ? cur : WORDS.find(o => !o.done);
  if (!o) return;
  const q = o.cells.find(q => q.in.value !== q.ch);
  pick(o); q.in.value = q.prev = q.ch; mood("yay", 900); hearts(...mid(q.el), 6, 70); check();
  if (!opened && !o.done) step(q, 1);
};
try { $("#again").hidden = !localStorage.getItem("our2026"); } catch {}
$("#again").onclick = () => { Music.begin(); win(); };

/* their eyes, tilting board and paw layers follow the pointer */
addEventListener("pointermove", e => {
  if (opened || calm) return;
  const [cx, cy] = mid(duo), a = Math.atan2(e.clientY - cy, e.clientX - cx), d = Math.min(7, Math.hypot(e.clientX - cx, e.clientY - cy) / 24);
  $("#pupils").setAttribute("transform", `translate(${Math.cos(a) * d} ${Math.sin(a) * d * 0.8})`);
  if (e.pointerType !== "mouse") return;
  const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
  $("#board").style.cssText = `--rx:${-y * 7}deg;--ry:${x * 9}deg`;
  $$("#gate .paws").forEach(p => p.style.transform = `translate(${-x * p.dataset.depth * 2}px,${-y * p.dataset.depth * 2}px)`);
}, { passive: true });

/* the page tears down a wavy seam and slides apart */
function openDoors() {
  const gate = $("#gate"), top = gate.scrollTop;
  const seam = shift => { const p = []; for (let i = 0; i <= 60; i++) p.push(`calc(50% + ${(Math.sin(i / 60 * Math.PI * 9) * 24 + shift).toFixed(1)}px) ${(i / 60 * 100).toFixed(2)}%`); return p; };
  const doors = ["l", "r"].map(side => {
    const d = document.createElement("div"), left = side === "l";
    d.className = "door " + side; d.setAttribute("aria-hidden", "true"); d.inert = true;
    const clip = s => left ? `polygon(0 0,${seam(s).join()},0 100%)` : `polygon(100% 0,${seam(s).join()},100% 100%)`;
    const lin = document.createElement("div"), copy = gate.cloneNode(true);
    lin.className = "lining"; lin.style.clipPath = clip(left ? 14 : -14);
    copy.style.clipPath = clip(0); copy.style.overflow = "hidden";
    const src = gate.querySelectorAll("input");
    copy.querySelectorAll("input").forEach((x, i) => { x.value = src[i].value; });
    d.append(lin, copy); document.body.append(d); copy.scrollTop = top;
    return d;
  });
  gate.remove();
  document.body.classList.remove("locked");
  $("#main").inert = false;
  $("meta[name=theme-color]").content = "#c23a45";
  scrollTo(0, 0);
  film.measure(); film.enter();
  requestAnimationFrame(() => requestAnimationFrame(() => doors.forEach(d => d.classList.add("go"))));
  setTimeout(() => doors.forEach(d => d.remove()), 2100);
}

/* ---------- 2. film strip on a big slow reel ---------- */
const nice = d => { const [, m, day] = d.split("-").map(Number); return `${day} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1]}`; };
const film = (() => {
  const reel = $("#reel"), stage = $("#stage"), drum = $("#drum"), cap = $("#caption"), walker = $("#walker"), scrub = $("#scrub"), ball = $("#ball");
  const items = [{ end: "Once upon a 2026" }, ...PHOTOS, { end: "To be continued in 2027" }];
  let pos = 0, vel = 0, target = null, R = 1400, max = 1, edge = 0, hover = null, lit = null, raf = 0, still = 0, visible = true, dragging = false, moved = 0;

  items.forEach((p, i) => {
    const el = p.el = document.createElement(p.end ? "div" : "button");
    el.className = "fr" + (p.end ? " end" : "");
    if (p.end) el.innerHTML = `<span class="pic"><svg viewBox="0 0 100 100"><use href="#${i ? "heart" : "paw"}"/></svg>${p.end}</span>`;
    else {
      el.type = "button"; el.setAttribute("aria-label", `${nice(p.date)}: ${p.caption}. Open`);
      const st = p.pos ? ` style="object-position:${p.pos}"` : "";
      el.innerHTML = `<span class="pic"><img src="photos/duo/${p.id}.jpg" alt="" draggable="false" decoding="async"${st}><img class="c" src="photos/film/${p.id}.jpg" alt="" draggable="false" decoding="async"${st}>${p.video ? '<span class="play"><svg viewBox="0 0 30 34"><path d="M3 4q0-4 4-2l19 12q3 3 0 6L7 32q-4 2-4-2z"/></svg></span>' : ""}</span>`;
      el.addEventListener("click", () => { if (moved < 7) box.open(i - 1, el); });
      el.addEventListener("focus", () => { if (el.matches(":focus-visible")) go(p.s); });
      el.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { hover = p; wake(); } });
      el.addEventListener("pointerleave", () => { if (hover === p) { hover = null; wake(); } });
    }
    drum.append(el);
  });
  const shots = items.slice(1, -1);
  { let last = ""; shots.forEach((p, i) => { const m = nice(p.date).split(" ")[1].slice(0, 3); if (m !== last) { last = m; const s = document.createElement("span"); s.textContent = m; s.style.left = i / (shots.length - 1) * 100 + "%"; $("#months").append(s); } }); }

  function measure() {
    const W = innerWidth, sh = stage.clientHeight, keep = max > 1 ? near() : shots[0], old = max,
      aim = target === null ? null : shots.reduce((b, p) => Math.abs(p.s - target) < Math.abs(b.s - target) ? p : b);
    if (!sh) return;
    const H = clamp(Math.min(sh * 0.8, W * 1.25), 200, 680), hole = Math.round(H * 0.085), ph = H - hole * 2;
    R = Math.max(900, W * 0.95);
    drum.style.setProperty("--hole-h", hole + "px");
    let s = 0;
    items.forEach(p => {
      const wide = !p.end && p.w > p.h;
      p.fw = Math.round(Math.min(ph * (wide ? 1.36 : 0.76), W * 0.8) + 14);
      const half = Math.asin(p.fw / 2 / R); p.s = s + half * R; s += half * 2 * R; p.rr = R * Math.cos(half); /* edges meet exactly */
      Object.assign(p.el.style, { width: p.fw + 1 + "px", height: H + "px", marginLeft: -p.fw / 2 + "px", marginTop: -H / 2 + "px" });
    });
    const s0 = shots[0].s; items.forEach(p => p.s -= s0);
    max = shots[shots.length - 1].s; if (aim) { pos *= max / old; target = aim.s; } else pos = keep.s; /* a resize never interrupts the reel */
    const cw = clamp(H * (W < 600 ? 0.3 : 0.36), 92, 190);
    Object.assign(walker.style, { width: cw + "px", left: Math.min(W * 0.2, 250) - cw / 2 + "px", top: -H / 2 - cw * 0.6 + "px", transform: "translateZ(40px)" });
    wake();
  }
  function go(s) { target = clamp(s, 0, max); wake(); }
  function near() { let b = shots[0]; shots.forEach(p => { if (Math.abs(p.s - pos) < Math.abs(b.s - pos)) b = p; }); return b; }
  function nudge(d) { const i = shots.indexOf(target === null ? near() : shots.reduce((b, p) => Math.abs(p.s - target) < Math.abs(b.s - target) ? p : b)); go(shots[clamp(i + d, 0, shots.length - 1)].s); }

  function draw() {
    items.forEach(p => {
      const a = (p.s - pos) / R, on = Math.abs(a) < 1.15;
      p.el.style.visibility = on ? "" : "hidden";
      if (on) p.el.style.transform = `translate3d(${(p.rr * Math.sin(a)).toFixed(1)}px,0,${(p.rr * Math.cos(a) - R).toFixed(1)}px) rotateY(${(a * 57.2958).toFixed(2)}deg)`;
    });
    const now = hover || near();
    if (now !== lit) {
      lit && lit.el.classList.remove("lit"); lit = now; lit.el.classList.add("lit");
      cap.firstChild.textContent = nice(now.date); cap.lastChild.textContent = now.caption;
    }
    const f = clamp(pos / max, 0, 1), i = shots.indexOf(near()), a = shots[i], b = shots[clamp(i + (pos > a.s ? 1 : -1), 0, shots.length - 1)];
    const t = clamp((i + (b === a ? 0 : (pos - a.s) / Math.abs(b.s - a.s))) / (shots.length - 1), 0, 1), w = ball.parentNode.clientWidth;
    ball.style.transform = `translateX(${t * w}px) rotate(${t * w / 18 * 57.3}deg)`;
    $("#wound").style.transform = `scaleX(${t})`;
    if (document.activeElement !== scrub) scrub.value = f * 1000;
    reel.style.setProperty("--gx", (-pos * 0.22).toFixed(1) + "px");
    $("#prev").disabled = pos < 2; $("#next").disabled = pos > max - 2;
  }
  let lastT = 0;
  function tick(t) {
    raf = 0;
    const k = clamp((t - lastT) / 16.7, 0.3, 3); lastT = t;
    const before = pos;
    if (target !== null) {
      pos += (target - pos) * (1 - Math.pow(0.9, k)); vel = 0;
      if (Math.abs(target - pos) < 0.5) { pos = target; target = null; }
    } else if (!dragging) {
      if (edge) vel += (edge * 15 - vel) * 0.08 * k; else vel *= Math.pow(0.94, k);
      pos += vel * k;
    }
    if (pos < 0 && target === null && !dragging) { pos += -pos * 0.2 * k; if (vel < 0) vel = 0; if (pos > -0.5) pos = 0; }
    if (pos > max && target === null && !dragging) { pos -= (pos - max) * 0.2 * k; if (vel > 0) vel = 0; if (pos < max + 0.5) pos = max; }
    const dv = pos - before, walking = Math.abs(dv) > 0.7;
    walker.classList.toggle("walk", walking);
    if (walking) walker.classList.toggle("back", dv < 0);
    draw();
    still = Math.abs(dv) < 0.05 && !dragging ? still + 1 : 0;
    if (still < 12 && visible) raf = requestAnimationFrame(tick);
  }
  function wake() { still = 0; if (!raf && visible) { lastT = performance.now(); raf = requestAnimationFrame(tick); } }

  /* mouse near a side: it reels by itself, faster towards the edge */
  reel.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || dragging) return;
    const r = stage.getBoundingClientRect(), x = e.clientX / innerWidth, inside = e.clientY > r.top && e.clientY < r.bottom && !e.target.closest(".nudge");
    const z = 0.2, old = edge;
    edge = !inside ? 0 : x > 1 - z ? ((x - 1 + z) / z) ** 1.4 : x < z ? -(((z - x) / z) ** 1.4) : 0;
    if (edge) { target = null; wake(); } else if (old) wake();
    $("#prev").classList.toggle("on", edge < 0); $("#next").classList.toggle("on", edge > 0);
    if (!calm) drum.style.setProperty("--tilt", ((0.5 - e.clientY / innerHeight) * 9).toFixed(2) + "deg");
  });
  const stopEdge = () => { edge = 0; $("#prev").classList.remove("on"); $("#next").classList.remove("on"); };
  reel.addEventListener("pointerleave", stopEdge);

  /* drag or swipe */
  let sx = 0, lx = 0, lt = 0, down = false;
  stage.addEventListener("pointerdown", e => { if (e.button || e.target.closest(".nudge")) return; down = true; moved = 0; sx = lx = e.clientX; lt = e.timeStamp; target = null; vel = 0; });
  addEventListener("pointermove", e => {
    if (!down) return;
    moved = Math.max(moved, Math.abs(e.clientX - sx));
    if (moved < 7) return;
    if (!dragging) { dragging = true; stopEdge(); stage.classList.add("drag"); }
    const d = lx - e.clientX, dt = Math.max(1, e.timeStamp - lt);
    pos += d * (pos < 0 || pos > max ? 0.35 : 1.15); vel = vel * 0.5 + d / dt * 16.7 * 0.5; lx = e.clientX; lt = e.timeStamp; wake();
  }, { passive: true });
  const up = () => { if (!down) return; down = dragging = false; stage.classList.remove("drag"); vel = clamp(vel, -60, 60); wake(); };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);

  /* sideways scroll reels, up and down still scrolls the page */
  reel.addEventListener("wheel", e => {
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    if (Math.abs(dx) <= Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
    e.preventDefault(); target = null; vel = 0; pos = clamp(pos + dx * 1.2, 0, max); wake();
  }, { passive: false });
  $("#prev").onclick = () => nudge(-1); $("#next").onclick = () => nudge(1);
  scrub.addEventListener("input", () => go(scrub.value / 1000 * max));
  scrub.addEventListener("change", () => scrub.blur());
  addEventListener("keydown", e => {
    if (!visible || document.body.classList.contains("locked") || $("#box").open || e.target === scrub) return;
    if (e.key === "ArrowRight") { e.preventDefault(); nudge(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); nudge(-1); }
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(reel);
  new ResizeObserver(measure).observe(stage);
  return {
    measure,
    enter() { if (!calm) { pos = Math.min(max, 2600); } go(0); },
    show(i) { go(shots[i].s); }, frame: i => shots[i].el
  };
})();

/* ---------- opened picture ---------- */
const box = (() => {
  const dlg = $("#box"), card = $("#card"), media = $("#media");
  let i = 0, busy = false;
  function fit() {
    const p = PHOTOS[i], small = innerWidth <= 800;
    const mw = innerWidth - (small ? 52 : 240), mh = innerHeight - (small ? 270 : 170), s = Math.min(mw / p.w, mh / p.h);
    media.style.width = p.w * s + "px"; media.style.height = p.h * s + "px"; card.style.maxWidth = "calc(100vw - 24px)";
  }
  function fill() {
    const p = PHOTOS[i];
    media.innerHTML = p.video
      ? `<video src="photos/${p.id}.mp4" poster="photos/full/${p.id}.jpg" controls playsinline autoplay></video>`
      : `<img src="photos/full/${p.id}.jpg" alt="${nice(p.date)}, ${p.caption}" style="background:url(photos/film/${p.id}.jpg) center/contain no-repeat" draggable="false">`;
    const v = media.querySelector("video");
    Music.duck(!!v);
    if (v) { v.onpause = () => Music.duck(false); v.onplay = () => Music.duck(true); }
    $("#boxDate").textContent = nice(p.date); $("#boxCap").textContent = p.caption;
    $("#boxPrev").disabled = i === 0; $("#boxNext").disabled = i === PHOTOS.length - 1;
    fit();
    [i - 1, i + 1].forEach(j => { if (PHOTOS[j]) new Image().src = `photos/full/${PHOTOS[j].id}.jpg`; });
  }
  function flyFrom(el, rev) {
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect();
    const f = [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width}) rotate(-8deg)`, opacity: 0.3 }, { transform: getComputedStyle(card).transform, opacity: 1 }];
    return card.animate(rev ? f.reverse() : f, { duration: calm ? 1 : rev ? 300 : 560, easing: "cubic-bezier(.2,.9,.25,1.08)" });
  }
  function move(d) {
    const n = i + d;
    if (busy || !PHOTOS[n]) return;
    busy = true;
    const T = getComputedStyle(card).transform, out = { duration: calm ? 1 : 200, easing: "ease-in", fill: "forwards" };
    const a = card.animate([{ transform: T, opacity: 1 }, { transform: `translateX(${-d * 60}vw) rotate(${-d * 14}deg)`, opacity: 0 }], out);
    a.onfinish = () => {
      i = n; fill(); film.show(i); a.cancel();
      card.animate([{ transform: `translateX(${d * 60}vw) rotate(${d * 14}deg)`, opacity: 0 }, { transform: T, opacity: 1 }], { duration: calm ? 1 : 420, easing: "cubic-bezier(.2,.9,.25,1.08)" });
      busy = false;
    };
  }
  function close() {
    if (!dlg.open || busy) return;
    busy = true;
    const el = film.frame(i);
    flyFrom(el, true).onfinish = () => { busy = false; dlg.close(); };
  }
  dlg.addEventListener("close", () => { media.innerHTML = ""; Music.duck(false); film.frame(i).focus({ preventScroll: true }); });
  dlg.addEventListener("cancel", e => { e.preventDefault(); close(); });
  $("#boxPrev").onclick = () => move(-1); $("#boxNext").onclick = () => move(1); $("#boxClose").onclick = close;
  dlg.addEventListener("keydown", e => { if (e.target.tagName === "VIDEO") return; if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); });
  let acc = 0, quiet = 0;
  dlg.addEventListener("wheel", e => {
    e.preventDefault();
    const now = performance.now(); if (now - quiet > 180) acc = 0; quiet = now;
    if (busy || acc === Infinity) return;
    acc += e.deltaX || (e.shiftKey ? e.deltaY : 0);
    if (Math.abs(acc) > 60) { move(Math.sign(acc)); acc = Infinity; }
  }, { passive: false });
  let sx = null, sy = 0;
  dlg.addEventListener("pointerdown", e => { sx = e.target.closest("button,video") ? null : e.clientX; sy = e.clientY; });
  dlg.addEventListener("pointerup", e => {
    if (sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
    else if (Math.hypot(dx, dy) < 7 && !e.target.closest(".card")) close();
  });
  dlg.addEventListener("pointermove", e => { if (calm || e.pointerType !== "mouse") return; card.style.setProperty("--ry", (e.clientX / innerWidth - 0.5) * 9 + "deg"); card.style.setProperty("--rx", (0.5 - e.clientY / innerHeight) * 9 + "deg"); });
  addEventListener("resize", () => { if (dlg.open) fit(); });
  return { open(n, el) { i = n; fill(); dlg.showModal(); $("#boxClose").blur(); flyFrom(el); film.show(i); } };
})();

/* ---------- 3. letter: words ink in as you read ---------- */
{
  const paper = $("#paper"), words = [];
  const wrap = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const f = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(t => { if (!t.trim()) f.append(t); else { const s = document.createElement("span"); s.className = "w"; s.textContent = t; words.push(s); f.append(s); } });
      n.replaceWith(f);
    } else wrap(n);
  });
  $$("#paper p").forEach(wrap);
  const marks = $$("#paper mark, #paper .sign"), sec = $("#letter"), drift = $$("#letter [data-scroll]");
  let at = 0, q = false, bye = false;
  const run = () => {
    q = false;
    const r = sec.getBoundingClientRect();
    if (r.top > innerHeight || r.bottom < 0) return;
    sec.classList.toggle("open", r.top < innerHeight * 0.3);
    if (!calm) drift.forEach(d => d.style.transform = `translateY(${(r.top * d.dataset.scroll).toFixed(1)}px)`);
    const line = innerHeight * 0.74;
    while (at < words.length && words[at].getBoundingClientRect().top < line) words[at++].classList.add("in");
    marks.forEach(m => { if (m.getBoundingClientRect().top < line) m.classList.add("in"); });
    if (at === words.length && !bye) { bye = true; hearts(...mid($(".bye")), 26, 300); }
  };
  addEventListener("scroll", () => { if (!q) { q = true; requestAnimationFrame(run); } }, { passive: true });
}

/* ---------- 4. the end ---------- */
$$(".bond path").forEach(p => p.setAttribute("pathLength", 1));
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { $("#end").classList.add("in"); o.disconnect(); setTimeout(() => hearts(...mid($("#pals")), 30, 380), 2000); } }, { threshold: 0.45 }).observe($("#end"));
$("#pals").onclick = () => hearts(...mid($("#pals")), 18, 300);
