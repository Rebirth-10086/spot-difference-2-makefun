"use strict";
/* LOOPBACK — the room replays every 12 seconds.
   Left: frozen SNAPSHOT. Right: the same room LIVE and animated.
   Spot what changed before the loop resets and the alarm trips. */
const cv = document.getElementById("cv");
const ctx = cv.getContext("2d");
const W = 1280, H = 720;

/* ---------- seeded rng ---------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- content: 16 rooms, 48 props, 24 change kinds ---------- */
const ROOMS = [
  ["Parlor Loop", "#2a2340", "#3d3163", "#ffb86b"], ["Kitchen Rewind", "#33241c", "#4d3626", "#ffd166"],
  ["Greenhouse Tape", "#17301f", "#234a2e", "#9be15d"], ["Library Static", "#241d33", "#372b52", "#c3a6ff"],
  ["Harbor Watch", "#122636", "#1c3d57", "#6bd5ff"], ["Bakery Reel", "#38220f", "#55351a", "#ffb26b"],
  ["Observatory", "#10162e", "#1c2650", "#8fd0ff"], ["Toy Room", "#33182e", "#4d2545", "#ff8fd0"],
  ["Cellar Signal", "#221a12", "#382b1c", "#e0b36b"], ["Rooftop Feed", "#1a2038", "#28325c", "#ffd76b"],
  ["Aquarium Cam", "#0d2b33", "#15414d", "#6bffd8"], ["Workshop Loop", "#2b2118", "#43331f", "#ffb86b"],
  ["Winter Cabin", "#1d2733", "#2c3d4f", "#bfe3ff"], ["Market Stall", "#33200f", "#4f3317", "#ffc46b"],
  ["Clock Tower", "#26203a", "#3a3160", "#ffe08a"], ["Moon Garden", "#16281f", "#22402f", "#d8ffb0"],
];
const PROPS = ["🕯️","🕰️","📚","🪴","🧸","🎩","☕","🍎","🔑","🧦","🎻","🪟","🧺","🍞","🧀","🍷",
  "🎨","🧵","🪁","🔭","🧭","⚓","🛎️","📻","🧲","🎲","♟️","🪆","🧶","🍄","🌻","🦉",
  "🐈","🪑","🛋️","🖼️","🧳","🎒","👒","🧤","🪞","🧼","🪥","🍯","🧂","🥄","🍽️","🫖"];
const MODES = [
  { id: "loop", name: "LOOP", desc: "12s loops · alarm meter" },
  { id: "blitz", name: "BLITZ", desc: "60s · room rush" },
  { id: "zen", name: "ZEN", desc: "no timer · just look" },
];
/* 24 change kinds; each mutates a prop state copy for the LIVE panel */
const CHANGES = [
  ["recolor", p => { p.hue = (p.hue + 140) % 360; }],
  ["grow", p => { p.scale *= 1.38; }],
  ["shrink", p => { p.scale *= 0.68; }],
  ["vanish", p => { p.gone = true; }],
  ["appear", p => { p.appeared = true; }],
  ["flip", p => { p.flip = !p.flip; }],
  ["tilt-left", p => { p.rot -= 0.42; }],
  ["tilt-right", p => { p.rot += 0.42; }],
  ["shift-left", p => { p.dx -= 26; }],
  ["shift-right", p => { p.dx += 26; }],
  ["lift", p => { p.dy -= 22; }],
  ["drop", p => { p.dy += 22; }],
  ["swap", (p, q) => { const t = p.glyph; p.glyph = q.glyph; q.glyph = t; }],
  ["twin", p => { p.twin = true; }],
  ["glow", p => { p.glow = true; }],
  ["dim", p => { p.alpha = 0.45; }],
  ["badge", p => { p.badge = true; }],
  ["ring", p => { p.ring = true; }],
  ["stripes", p => { p.stripes = true; }],
  ["shadow", p => { p.shadow = true; }],
  ["frost", p => { p.frost = true; }],
  ["ember", p => { p.ember = true; }],
  ["spin", p => { p.spin = true; }],
  ["bob", p => { p.bob = true; }],
];

/* ---------- state ---------- */
const S = {
  screen: "title", room: 0, seedIdx: 0, mode: 0,
  props: [], diffs: [], found: new Set(), score: 0, combo: 0, bestCombo: 0,
  alarm: 0, loopT: 12, blitzT: 60, loops: 0, mistakes: 0, hints: 0,
  msg: "", msgT: 0, shake: 0, hintIdx: -1, hintT: 0, lastFindAt: 0,
  reticle: { x: 0.5, y: 0.5 }, muted: false, startedAt: 0, elapsed: 0,
  progress: JSON.parse(localStorage.getItem("loopback-progress") || "{}"),
  daily: false,
};
const PANEL = { y: 118, h: 512, w: 596, lx: 28, rx: 656 };
const FOOTER = "16 rooms · 320 loops · 24 change kinds · 48 props · 3 modes · daily seed";

function saveProgress() { localStorage.setItem("loopback-progress", JSON.stringify(S.progress)); }
function roomSeed(room, idx) { return 1000003 * (room + 1) + 7919 * idx + 17; }
function dailySeed() {
  const d = new Date();
  return d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
}

/* ---------- puzzle generation: slot grid, one change per slot ---------- */
function buildPuzzle(room, seedIdx) {
  const rnd = mulberry32(roomSeed(room, seedIdx));
  const cols = 6, rows = 4, slots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) slots.push([c, r]);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const usedGlyphs = new Set();
  const props = slots.map(([c, r], i) => {
    let g;
    do { g = PROPS[Math.floor(rnd() * PROPS.length)]; } while (usedGlyphs.has(g));
    usedGlyphs.add(g);
    return {
      slot: i, c, r,
      x: (c + 0.5) / cols + (rnd() - 0.5) * 0.03,
      y: (r + 0.55) / rows + (rnd() - 0.5) * 0.04,
      glyph: g, scale: 0.92 + rnd() * 0.2, rot: (rnd() - 0.5) * 0.08,
      hue: 0, flip: false, dx: 0, dy: 0, alpha: 1,
      anim: ["sway", "flicker", "tail", "steam", "blink", "still"][Math.floor(rnd() * 6)],
      phase: rnd() * Math.PI * 2,
    };
  });
  const diffCount = clamp(5 + Math.floor(room / 2) + (seedIdx % 3), 5, 12);
  const order = props.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const diffs = [];
  const taken = new Set();
  for (const idx of order) {
    if (diffs.length >= diffCount) break;
    if (taken.has(idx)) continue;
    const [kind, apply] = CHANGES[Math.floor(rnd() * CHANGES.length)];
    const live = JSON.parse(JSON.stringify(props[idx]));
    if (kind === "appear") { props[idx].gone = true; live.gone = false; live.appeared = true; }
    else if (kind === "swap") {
      const other = order.find(o => o !== idx && !taken.has(o));
      if (other === undefined) continue;
      const liveOther = JSON.parse(JSON.stringify(props[other]));
      apply(live, liveOther);
      diffs.push({ idx, kind, live, partner: other, livePartner: liveOther });
      taken.add(idx); taken.add(other);
      continue;
    } else apply(live);
    diffs.push({ idx, kind, live });
    taken.add(idx);
  }
  return { props, diffs };
}

function startRoom(room, seedIdx, mode, keepScore) {
  S.room = room; S.seedIdx = seedIdx; S.mode = mode;
  const { props, diffs } = buildPuzzle(room, seedIdx);
  S.props = props; S.diffs = diffs; S.found = new Set();
  S.combo = 0; S.alarm = 0; S.loopT = 12; S.loops = 0; S.mistakes = 0; S.hints = 0;
  if (!keepScore) { S.score = 0; S.blitzT = 60; }
  S.screen = "play"; S.startedAt = performance.now(); S.elapsed = 0;
  S.msg = "The loop is live — spot what changed."; S.msgT = 3;
}

/* ---------- audio ---------- */
let AC = null;
function beep(freq, dur, type, gain) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.06, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio optional */ }
}

/* ---------- drawing helpers ---------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color, align, weight) {
  ctx.fillStyle = color; ctx.font = `${weight || 600} ${size}px "Segoe UI",system-ui,sans-serif`;
  ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

function drawRoomBackdrop(px, live, t) {
  const [name, dark, mid, accent] = ROOMS[S.room];
  const g = ctx.createLinearGradient(0, PANEL.y, 0, PANEL.y + PANEL.h);
  g.addColorStop(0, mid); g.addColorStop(1, dark);
  ctx.fillStyle = g; rr(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.fill();
  ctx.save(); rr(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.clip();
  // window with rain (live) / frozen streaks (snapshot)
  const wx = px + PANEL.w - 150, wy = PANEL.y + 26;
  ctx.fillStyle = "rgba(140,190,255,.16)"; rr(wx, wy, 118, 150, 8); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 3; rr(wx, wy, 118, 150, 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(wx + 59, wy); ctx.lineTo(wx + 59, wy + 150); ctx.stroke();
  ctx.strokeStyle = "rgba(180,220,255,.55)"; ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const rx = wx + 8 + ((i * 37) % 104);
    const ry = wy + ((i * 53 + (live ? t * 90 : 0)) % 140);
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 13); ctx.stroke();
  }
  // shelves
  for (let r = 0; r < 4; r++) {
    const sy = PANEL.y + ((r + 0.92) / 4) * PANEL.h;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(px + 14, sy, PANEL.w - 28, 7);
    ctx.fillStyle = accent + "55"; ctx.fillRect(px + 14, sy, PANEL.w - 28, 2);
  }
  // fairy lights
  for (let i = 0; i < 16; i++) {
    const lx = px + 24 + i * ((PANEL.w - 48) / 15);
    const ly = PANEL.y + 18 + Math.sin(i * 1.3) * 6;
    const on = !live || Math.sin(t * 3 + i * 1.7) > -0.2;
    ctx.fillStyle = on ? accent : "rgba(255,255,255,.18)";
    ctx.beginPath(); ctx.arc(lx, ly, on ? 4 : 3, 0, 7); ctx.fill();
    if (on && live) { ctx.fillStyle = accent + "33"; ctx.beginPath(); ctx.arc(lx, ly, 10, 0, 7); ctx.fill(); }
  }
  // floor
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.fillRect(px, PANEL.y + PANEL.h - 34, PANEL.w, 34);
  ctx.restore();
  ctx.strokeStyle = live ? "#ff5d73" : "rgba(255,255,255,.4)";
  ctx.lineWidth = live ? 3 : 2; rr(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.stroke();
}

function drawProp(p, px, live, t) {
  if (p.gone) return;
  let x = clamp(px + p.x * PANEL.w + (p.dx || 0), px + 34, px + PANEL.w - 34);
  let y = clamp(PANEL.y + p.y * PANEL.h + (p.dy || 0), PANEL.y + 40, PANEL.y + PANEL.h - 34);
  let rot = p.rot || 0, scale = p.scale || 1;
  if (live) {
    const ph = p.phase || 0;
    if (p.anim === "sway") rot += Math.sin(t * 1.6 + ph) * 0.05;
    if (p.anim === "tail") rot += Math.sin(t * 3.2 + ph) * 0.09;
    if (p.anim === "flicker") scale *= 1 + Math.sin(t * 9 + ph) * 0.03;
    if (p.anim === "steam") y += Math.sin(t * 2 + ph) * 2.5;
    if (p.bob) y += Math.sin(t * 4 + ph) * 7;
    if (p.spin) rot += t * 1.8;
  }
  const size = 54 * scale;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  if (p.flip) ctx.scale(-1, 1);
  ctx.globalAlpha = p.alpha == null ? 1 : p.alpha;
  if (p.shadow) { ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.beginPath(); ctx.ellipse(6, size * 0.42, size * 0.42, 8, 0, 0, 7); ctx.fill(); }
  if (p.glow) { ctx.fillStyle = "rgba(255,214,107,.35)"; ctx.beginPath(); ctx.arc(0, 0, size * 0.62, 0, 7); ctx.fill(); }
  if (p.ember) { ctx.fillStyle = "rgba(255,110,60,.4)"; ctx.beginPath(); ctx.arc(0, size * 0.2, size * 0.5, 0, 7); ctx.fill(); }
  if (p.frost) { ctx.fillStyle = "rgba(190,230,255,.45)"; ctx.beginPath(); ctx.arc(0, 0, size * 0.55, 0, 7); ctx.fill(); }
  ctx.font = `${size}px "Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (p.hue) ctx.filter = `hue-rotate(${p.hue}deg) saturate(1.5)`;
  ctx.fillText(p.glyph, 0, 2);
  if (p.twin) ctx.fillText(p.glyph, size * 0.55, 6);
  ctx.filter = "none";
  if (p.stripes) {
    ctx.strokeStyle = "rgba(255,93,115,.85)"; ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-size * 0.4, i * size * 0.22); ctx.lineTo(size * 0.4, i * size * 0.22 - 8); ctx.stroke(); }
  }
  if (p.ring) { ctx.strokeStyle = "#ffd76b"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, size * 0.58, 0, 7); ctx.stroke(); }
  if (p.badge) {
    ctx.fillStyle = "#ff5d73"; ctx.beginPath(); ctx.arc(size * 0.34, -size * 0.34, 11, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "700 14px sans-serif"; ctx.fillText("!", size * 0.34, -size * 0.34 + 1);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function livePropFor(i) {
  const d = S.diffs.find(d => d.idx === i);
  if (d) return d.live;
  const d2 = S.diffs.find(d => d.partner === i);
  if (d2) return d2.livePartner;
  return S.props[i];
}

function drawPanel(px, live, t) {
  drawRoomBackdrop(px, live, t);
  ctx.save(); rr(px, PANEL.y, PANEL.w, PANEL.h, 12); ctx.clip();
  for (let i = 0; i < S.props.length; i++) {
    drawProp(live ? livePropFor(i) : S.props[i], px, live, t);
  }
  if (!live) { ctx.fillStyle = "rgba(214,178,120,.14)"; ctx.fillRect(px, PANEL.y, PANEL.w, PANEL.h); }
  if (live) {
    ctx.fillStyle = "rgba(255,255,255,.045)";
    for (let y = PANEL.y; y < PANEL.y + PANEL.h; y += 5) ctx.fillRect(px, y, PANEL.w, 2);
  }
  // found markers on both panels
  for (const di of S.found) {
    const d = S.diffs[di], p = S.props[d.idx];
    const mx = px + p.x * PANEL.w, my = PANEL.y + p.y * PANEL.h;
    ctx.strokeStyle = "#5dff9d"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(mx, my, 40, 0, 7); ctx.stroke();
    ctx.fillStyle = "#5dff9d"; ctx.beginPath(); ctx.arc(mx + 28, my - 28, 12, 0, 7); ctx.fill();
    text("✓", mx + 28, my - 27, 15, "#062b16", "center", 800);
  }
  // hint pulse
  if (live && S.hintIdx >= 0 && S.hintT > 0) {
    const p = S.props[S.diffs[S.hintIdx].idx];
    const mx = px + p.x * PANEL.w, my = PANEL.y + p.y * PANEL.h;
    const r = 46 + Math.sin(t * 6) * 10;
    ctx.strokeStyle = "#ffd76b"; ctx.lineWidth = 4; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
  // panel label
  const label = live ? "● LIVE LOOP" : "SNAPSHOT 23:59:48";
  ctx.fillStyle = live ? "#ff5d73" : "rgba(20,16,40,.85)";
  rr(px + 14, PANEL.y + 12, live ? 128 : 196, 30, 8); ctx.fill();
  text(label, px + 26, PANEL.y + 28, 16, "#fff", "left", 800);
}

/* ---------- screens ---------- */
function drawHeader(t) {
  const accent = ROOMS[S.room][3];
  text("LOOPBACK", 28, 32, 34, "#ffd76b", "left", 900);
  text("The room replays every 12 seconds.", 28, 64, 15, "#aab4e8", "left", 600);
  const remain = S.diffs.length - S.found.size;
  text(`${ROOMS[S.room][0]} · Loop ${S.seedIdx + 1}/20 · ${MODES[S.mode].name}`, 640, 30, 19, "#fff", "center", 800);
  text(`FOUND ${S.found.size}   ·   ${remain} REMAIN   ·   COMBO ×${Math.max(1, S.combo)}`, 640, 60, 18, accent, "center", 800);
  text(`SCORE ${S.score}`, 1252, 30, 20, "#fff", "right", 800);
  const best = S.progress.best || 0;
  text(`Best ${best}`, 1252, 58, 14, "#8b95c9", "right", 600);
  // loop ring / blitz clock / alarm
  const cx = 640, cy = 92;
  if (S.mode === 0) {
    ctx.strokeStyle = "rgba(255,255,255,.2)"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7); ctx.stroke();
    ctx.strokeStyle = S.loopT < 3 ? "#ff5d73" : "#5dff9d";
    ctx.beginPath(); ctx.arc(cx, cy, 15, -Math.PI / 2, -Math.PI / 2 + (S.loopT / 12) * Math.PI * 2); ctx.stroke();
    text(`${Math.ceil(S.loopT)}`, cx, cy + 1, 15, "#fff", "center", 800);
    text(`loop ${S.loops + 1}`, cx + 26, cy, 14, "#aab4e8", "left", 600);
    // alarm bar
    ctx.fillStyle = "rgba(255,255,255,.15)"; rr(cx - 150, cy - 6, 110, 12, 6); ctx.fill();
    ctx.fillStyle = S.alarm > 0.66 ? "#ff5d73" : "#ffb86b";
    if (S.alarm > 0) { rr(cx - 150, cy - 6, 110 * clamp(S.alarm, 0, 1), 12, 6); ctx.fill(); }
    text("ALARM", cx - 158, cy, 12, "#ff8fa0", "right", 800);
  } else if (S.mode === 1) {
    text(`⏱ ${Math.max(0, S.blitzT).toFixed(1)}s`, cx, cy, 20, S.blitzT < 10 ? "#ff5d73" : "#5dff9d", "center", 900);
  } else {
    text("ZEN — no timer", cx, cy, 15, "#aab4e8", "center", 700);
  }
  if (S.msgT > 0) text(S.msg, 640, 652, 16, "#ffd76b", "center", 700);
  text(FOOTER, 640, 682, 14, "#8b95c9", "center", 700);
  text("Click a change · Arrows+Enter mark · H hint · R restart · Esc rooms · M mute", 640, 706, 12, "#59628f", "center", 600);
}

function drawPlay(t) {
  ctx.fillStyle = "#0b0e1a"; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
  drawHeader(t);
  drawPanel(PANEL.lx, false, t);
  drawPanel(PANEL.rx, true, t);
  // VS badge
  ctx.fillStyle = "#ffd76b"; ctx.beginPath(); ctx.arc(640, PANEL.y + PANEL.h / 2, 26, 0, 7); ctx.fill();
  text("VS", 640, PANEL.y + PANEL.h / 2 + 1, 19, "#241a00", "center", 900);
  // reticle on live panel
  const rx = PANEL.rx + S.reticle.x * PANEL.w, ry = PANEL.y + S.reticle.y * PANEL.h;
  ctx.strokeStyle = "rgba(255,215,107,.9)"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(rx, ry, 20, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx - 28, ry); ctx.lineTo(rx - 12, ry); ctx.moveTo(rx + 12, ry); ctx.lineTo(rx + 28, ry);
  ctx.moveTo(rx, ry - 28); ctx.lineTo(rx, ry - 12); ctx.moveTo(rx, ry + 12); ctx.lineTo(rx, ry + 28);
  ctx.stroke();
  ctx.restore();
}

function drawTitle(t) {
  ctx.fillStyle = "#0b0e1a"; ctx.fillRect(0, 0, W, H);
  if (!S.props.length) { const p = buildPuzzle(0, 0); S.props = p.props; S.diffs = p.diffs; }
  drawPanel(PANEL.lx, false, t);
  // right side menu over a dimmed live panel
  drawPanel(PANEL.rx, true, t);
  ctx.fillStyle = "rgba(8,10,24,.88)"; rr(PANEL.rx + 30, PANEL.y + 24, PANEL.w - 60, PANEL.h - 48, 16); ctx.fill();
  ctx.strokeStyle = "#ffd76b"; ctx.lineWidth = 2; rr(PANEL.rx + 30, PANEL.y + 24, PANEL.w - 60, PANEL.h - 48, 16); ctx.stroke();
  const cx = PANEL.rx + PANEL.w / 2;
  text("LOOPBACK", cx, PANEL.y + 76, 52, "#ffd76b", "center", 900);
  text("The room replays every 12 seconds.", cx, PANEL.y + 118, 19, "#fff", "center", 700);
  text("Snapshot vs live loop — spot what changed", cx, PANEL.y + 146, 16, "#aab4e8", "center", 600);
  text("before the loop resets and the alarm trips.", cx, PANEL.y + 170, 16, "#aab4e8", "center", 600);
  MODES.forEach((m, i) => {
    const y = PANEL.y + 222 + i * 62;
    ctx.fillStyle = i === S.mode ? "#ff5d73" : "rgba(255,255,255,.08)";
    rr(cx - 210, y - 24, 420, 48, 12); ctx.fill();
    text(`${i + 1}. ${m.name} — ${m.desc}`, cx, y + 1, 18, "#fff", "center", 800);
  });
  text("ENTER play · ←/→ room · D daily seed", cx, PANEL.y + 428, 15, "#8b95c9", "center", 600);
  text(FOOTER, 640, 702, 13, "#6f79ad", "center", 600);
  text("LOOPBACK", 28, 34, 34, "#ffd76b", "left", 900);
  text("16 rooms · pick a room below with ←/→, mode with 1/2/3", 28, 66, 15, "#aab4e8", "left", 600);
  text(`${ROOMS[S.room][0]} · Loop ${S.seedIdx + 1}/20`, 640, 40, 19, "#fff", "center", 800);
}

function drawRooms(t) {
  ctx.fillStyle = "#0b0e1a"; ctx.fillRect(0, 0, W, H);
  text("LOOPBACK — ROOM ARCHIVE", 640, 52, 34, "#ffd76b", "center", 900);
  text("Every room replays. Clear loops, earn stars, unlock the next tape.", 640, 88, 16, "#aab4e8", "center", 600);
  for (let i = 0; i < 16; i++) {
    const c = i % 4, r = Math.floor(i / 4);
    const x = 90 + c * 285, y = 128 + r * 128, w = 260, h = 108;
    const [name, dark, mid, accent] = ROOMS[i];
    const stars = (S.progress.rooms && S.progress.rooms[i]) || 0;
    const unlocked = i === 0 || ((S.progress.rooms || {})[i - 1] || 0) > 0;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, mid); g.addColorStop(1, dark);
    ctx.fillStyle = g; rr(x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = i === S.room ? "#ffd76b" : "rgba(255,255,255,.25)";
    ctx.lineWidth = i === S.room ? 3 : 1.5; rr(x, y, w, h, 14); ctx.stroke();
    text(`${i + 1}. ${name}`, x + 18, y + 28, 19, "#fff", "left", 800);
    text(unlocked ? (stars > 0 ? `★${stars} cleared · 20 loops` : "20 loops · not cleared yet") : "🔒 locked",
      x + 18, y + 58, 15, stars > 0 ? accent : "#aab4e8", "left", 700);
    text("● REC", x + w - 52, y + 26, 13, "#ff5d73", "left", 800);
  }
  text("Click a room · Esc title", 640, 688, 14, "#8b95c9", "center", 600);
}

function drawEnd(t, won) {
  drawPlay(t);
  ctx.fillStyle = "rgba(6,8,20,.72)"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#141a33"; rr(390, 190, 500, 330, 20); ctx.fill();
  ctx.strokeStyle = won ? "#5dff9d" : "#ff5d73"; ctx.lineWidth = 3; rr(390, 190, 500, 330, 20); ctx.stroke();
  text(won ? "LOOP BROKEN ✓" : "ALARM TRIPPED ✗", 640, 248, 38, won ? "#5dff9d" : "#ff5d73", "center", 900);
  const stars = won ? clamp(3 - S.mistakes - S.hints - Math.floor(S.loops / 3), 1, 3) : 0;
  if (won) text("★".repeat(stars) + "☆".repeat(3 - stars), 640, 298, 36, "#ffd76b", "center", 900);
  text(`${ROOMS[S.room][0]} · Loop ${S.seedIdx + 1}/20 · ${MODES[S.mode].name}`, 640, 342, 17, "#fff", "center", 700);
  text(`Score ${S.score} · Best combo ×${Math.max(1, S.bestCombo)} · ${S.elapsed.toFixed(1)}s`, 640, 374, 16, "#aab4e8", "center", 600);
  ctx.fillStyle = "#ff5d73"; rr(490, 412, 300, 52, 14); ctx.fill();
  text(won ? "NEXT LOOP →" : "REWIND & RETRY", 640, 439, 19, "#fff", "center", 900);
  text("Enter next · Esc rooms", 640, 492, 14, "#8b95c9", "center", 600);
}

/* ---------- gameplay ---------- */
function markAt(nx, ny) {
  if (S.screen !== "play") return;
  let best = -1, bestD = 1e9;
  S.diffs.forEach((d, di) => {
    if (S.found.has(di)) return;
    const p = S.props[d.idx];
    const dist = Math.hypot((p.x - nx) * PANEL.w, (p.y - ny) * PANEL.h);
    if (dist < bestD) { bestD = dist; best = di; }
  });
  const now = performance.now();
  if (best >= 0 && bestD < 52) {
    S.found.add(best);
    S.combo = now - S.lastFindAt < 4000 ? S.combo + 1 : 1;
    S.lastFindAt = now;
    S.bestCombo = Math.max(S.bestCombo, S.combo);
    const gain = 100 * S.combo + (S.mode === 0 ? Math.ceil(S.loopT) * 5 : 0);
    S.score += gain;
    S.msg = `Found: ${S.diffs[best].kind}  +${gain}  ·  combo ×${S.combo}`;
    S.msgT = 2.4;
    if (S.hintIdx === best) S.hintIdx = -1;
    beep(660 + S.combo * 60, 0.14, "sine", 0.07);
    if (S.found.size >= S.diffs.length) finishRoom(true);
  } else {
    S.mistakes++; S.combo = 0; S.shake = 9;
    if (S.mode === 0) S.alarm = clamp(S.alarm + 0.18, 0, 1);
    if (S.mode === 1) S.blitzT = Math.max(0, S.blitzT - 3);
    S.msg = "Nothing changed there — alarm rises."; S.msgT = 2;
    beep(160, 0.2, "square", 0.05);
    if (S.alarm >= 1) finishRoom(false);
  }
}

function finishRoom(won) {
  S.elapsed = (performance.now() - S.startedAt) / 1000;
  if (won) {
    S.score += S.mode === 0 ? Math.round((1 - S.alarm) * 300) : 200;
    const stars = clamp(3 - S.mistakes - S.hints - Math.floor(S.loops / 3), 1, 3);
    S.progress.rooms = S.progress.rooms || {};
    S.progress.rooms[S.room] = Math.max(S.progress.rooms[S.room] || 0, stars);
    S.progress.best = Math.max(S.progress.best || 0, S.score);
    saveProgress();
    beep(880, 0.25, "sine", 0.08); setTimeout(() => beep(1174, 0.3, "sine", 0.08), 140);
  } else beep(110, 0.5, "sawtooth", 0.07);
  S.screen = won ? "won" : "lost";
}

function nextLoop() {
  if (S.mode === 1) {
    const nr = (S.room + 1) % 16;
    startRoom(nr, (S.seedIdx + 1) % 20, 1, true);
  } else if (S.seedIdx < 19) startRoom(S.room, S.seedIdx + 1, S.mode, true);
  else startRoom(Math.min(15, S.room + 1), 0, S.mode, true);
}

function useHint() {
  if (S.screen !== "play") return;
  const remaining = S.diffs.map((_, i) => i).filter(i => !S.found.has(i));
  if (!remaining.length) return;
  S.hintIdx = remaining[Math.floor(Math.random() * remaining.length)];
  S.hintT = 2.6; S.hints++; S.score = Math.max(0, S.score - 50);
  S.msg = "Hint: watch the dashed ring. −50"; S.msgT = 2;
  beep(990, 0.12, "triangle", 0.06);
}

/* ---------- input ---------- */
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)];
}
cv.addEventListener("mousemove", e => {
  const [x, y] = canvasPos(e);
  if (x >= PANEL.rx && x <= PANEL.rx + PANEL.w && y >= PANEL.y && y <= PANEL.y + PANEL.h) {
    S.reticle.x = (x - PANEL.rx) / PANEL.w;
    S.reticle.y = (y - PANEL.y) / PANEL.h;
  }
});
cv.addEventListener("click", e => {
  const [x, y] = canvasPos(e);
  if (S.screen === "title") {
    MODES.forEach((m, i) => {
      const my = PANEL.y + 222 + i * 62, cx = PANEL.rx + PANEL.w / 2;
      if (Math.abs(x - cx) < 210 && Math.abs(y - my) < 24) { S.mode = i; startRoom(S.room, S.seedIdx, i, false); }
    });
    return;
  }
  if (S.screen === "rooms") {
    for (let i = 0; i < 16; i++) {
      const c = i % 4, r = Math.floor(i / 4);
      const bx = 90 + c * 285, by = 128 + r * 128;
      const unlocked = i === 0 || ((S.progress.rooms || {})[i - 1] || 0) > 0;
      if (unlocked && x >= bx && x <= bx + 260 && y >= by && y <= by + 108) {
        S.room = i; startRoom(i, 0, S.mode, false); return;
      }
    }
    return;
  }
  if (S.screen === "won" || S.screen === "lost") {
    if (x >= 490 && x <= 790 && y >= 412 && y <= 464) {
      if (S.screen === "won") nextLoop(); else startRoom(S.room, S.seedIdx, S.mode, false);
    }
    return;
  }
  // play: clicking either panel marks that spot
  for (const px of [PANEL.lx, PANEL.rx]) {
    if (x >= px && x <= px + PANEL.w && y >= PANEL.y && y <= PANEL.y + PANEL.h) {
      markAt((x - px) / PANEL.w, (y - PANEL.y) / PANEL.h);
      return;
    }
  }
});
window.addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if (k === "m") { S.muted = !S.muted; return; }
  if (S.screen === "title") {
    if (k === "1" || k === "2" || k === "3") S.mode = Number(k) - 1;
    else if (k === "arrowright") { S.room = (S.room + 1) % 16; const p = buildPuzzle(S.room, S.seedIdx); S.props = p.props; S.diffs = p.diffs; }
    else if (k === "arrowleft") { S.room = (S.room + 15) % 16; const p = buildPuzzle(S.room, S.seedIdx); S.props = p.props; S.diffs = p.diffs; }
    else if (k === "d") { S.daily = true; startRoom(dailySeed() % 16, dailySeed() % 20, S.mode, false); }
    else if (k === "enter" || k === " ") startRoom(S.room, S.seedIdx, S.mode, false);
    else if (k === "escape") S.screen = "rooms";
    return;
  }
  if (S.screen === "rooms") { if (k === "escape" || k === "enter") S.screen = "title"; return; }
  if (S.screen === "won" || S.screen === "lost") {
    if (k === "enter" || k === " ") { if (S.screen === "won") nextLoop(); else startRoom(S.room, S.seedIdx, S.mode, false); }
    else if (k === "escape") S.screen = "rooms";
    return;
  }
  // play
  const step = 0.045;
  if (k === "arrowleft") S.reticle.x = clamp(S.reticle.x - step, 0, 1);
  else if (k === "arrowright") S.reticle.x = clamp(S.reticle.x + step, 0, 1);
  else if (k === "arrowup") S.reticle.y = clamp(S.reticle.y - step, 0, 1);
  else if (k === "arrowdown") S.reticle.y = clamp(S.reticle.y + step, 0, 1);
  else if (k === "enter" || k === " ") markAt(S.reticle.x, S.reticle.y);
  else if (k === "h") useHint();
  else if (k === "r") startRoom(S.room, S.seedIdx, S.mode, false);
  else if (k === "escape") S.screen = "rooms";
  if (k.startsWith("arrow") || k === " ") e.preventDefault();
});

/* ---------- main loop ---------- */
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;
  if (S.msgT > 0) S.msgT -= dt;
  if (S.hintT > 0) S.hintT -= dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 30);
  if (S.screen === "play") {
    S.elapsed = (now - S.startedAt) / 1000;
    if (S.mode === 0) {
      S.loopT -= dt;
      if (S.loopT <= 0) {
        S.loops++; S.loopT = 12; S.combo = 0;
        S.alarm = clamp(S.alarm + 0.22, 0, 1);
        S.msg = `Loop reset #${S.loops} — the room replays, alarm rises.`; S.msgT = 2.4;
        beep(220, 0.18, "triangle", 0.06);
        if (S.alarm >= 1) finishRoom(false);
      }
    } else if (S.mode === 1) {
      S.blitzT -= dt;
      if (S.blitzT <= 0) finishRoom(S.found.size >= S.diffs.length);
    }
  }
  if (S.screen === "title") drawTitle(t);
  else if (S.screen === "rooms") drawRooms(t);
  else if (S.screen === "won") drawEnd(t, true);
  else if (S.screen === "lost") drawEnd(t, false);
  else drawPlay(t);
  requestAnimationFrame(frame);
}

/* ---------- screenshot staging (?shot=cover|rooms|blitz|zen) ---------- */
function stageShot(name) {
  if (name === "cover") {
    startRoom(4, 5, 0, false);
    S.score = 2450; S.combo = 5; S.bestCombo = 5; S.loopT = 8.4; S.alarm = 0.34; S.loops = 1;
    S.progress.best = 3120;
    [0, 1, 2, 3, 4].forEach(i => { if (S.diffs[i]) S.found.add(i); });
    S.msg = "Combo ×5 · the live room keeps moving — changes hide in the motion";
    S.msgT = 99; S.reticle = { x: 0.62, y: 0.38 };
  } else if (name === "rooms") {
    S.progress.rooms = { 0: 3, 1: 2, 2: 3, 3: 1, 4: 2, 5: 3, 6: 2, 7: 1, 8: 2, 9: 3, 10: 1 };
    S.room = 11; S.screen = "rooms";
  } else if (name === "blitz") {
    startRoom(6, 7, 1, false);
    S.score = 3200; S.combo = 4; S.bestCombo = 6; S.blitzT = 38.6; S.progress.best = 4100;
    [0, 1, 2].forEach(i => { if (S.diffs[i]) S.found.add(i); });
    S.msg = "Blitz: clear the room, the next tape rolls instantly"; S.msgT = 99;
    S.reticle = { x: 0.3, y: 0.6 };
  } else if (name === "zen") {
    startRoom(15, 2, 2, false);
    S.score = 860; S.combo = 3; S.progress.best = 4100;
    [0, 1].forEach(i => { if (S.diffs[i]) S.found.add(i); });
    S.hintIdx = S.diffs.findIndex((_, i) => !S.found.has(i)); S.hintT = 99;
    S.msg = "Zen: no alarm, no clock — just you and the loop"; S.msgT = 99;
    S.reticle = { x: 0.78, y: 0.3 };
  }
}
const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShot(shot);
window.__loopback = S;
requestAnimationFrame(frame);
