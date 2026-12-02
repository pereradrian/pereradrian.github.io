// Knight's tour with Warnsdorff's rule (+ look-ahead tie-break and bounded backtracking), animated.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");
const MOVES = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

let N = 8, tour = [], shown = 0, playing = true, speed = 10, nums = true, acc = 0;

function solve(n, start) {
  const seen = new Int32Array(n * n).fill(-1);
  const ok = (x, y) => x >= 0 && y >= 0 && x < n && y < n && seen[y * n + x] < 0;
  const degree = (x, y) => { let d = 0; for (const [dx, dy] of MOVES) if (ok(x + dx, y + dy)) d++; return d; };
  const path = [start];
  seen[start[1] * n + start[0]] = 0;
  let budget = 200000;
  function rec() {
    if (path.length === n * n) return true;
    if (--budget < 0) return false;
    const [x, y] = path[path.length - 1];
    const cand = [];
    for (const [dx, dy] of MOVES) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny)) continue;
      seen[ny * n + nx] = 1;
      let d2 = 9;
      for (const [ex, ey] of MOVES) if (ok(nx + ex, ny + ey)) d2 = Math.min(d2, degree(nx + ex, ny + ey));
      cand.push({ nx, ny, d: degree(nx, ny), d2, r: Math.random() });
      seen[ny * n + nx] = -1;
    }
    cand.sort((a, b) => a.d - b.d || a.d2 - b.d2 || a.r - b.r);
    for (const c of cand) {
      seen[c.ny * n + c.nx] = path.length;
      path.push([c.nx, c.ny]);
      if (rec()) return true;
      path.pop();
      seen[c.ny * n + c.nx] = -1;
    }
    return false;
  }
  const found = rec();
  return { path, found };
}

let solved = null;
function start(sq) {
  const s = sq || [Math.floor(Math.random() * N), Math.floor(Math.random() * N)];
  solved = solve(N, s);
  tour = solved.path; shown = 1; acc = 0;
  updateStat();
}
const closed = () => {
  if (tour.length !== N * N) return false;
  const [a, b] = [tour[0], tour[tour.length - 1]];
  const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]);
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};
function updateStat() {
  const done = shown >= tour.length;
  let s = `${N}×${N} · move <b>${Math.max(0, shown - 1)}</b> / ${N * N - 1}`;
  if (done) s += !solved.found ? " · <b>no tour from this square</b>" : closed() ? " · <b>closed tour ↺</b>" : " · <b>open tour</b>";
  $("stat").innerHTML = s;
}

// ---------------------------------------------------------------- render
let W = 0, H = 0, DPR = 1, board = { x: 0, y: 0, s: 0 };
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  layout();
}
function layout() {
  const size = Math.min(W - 32, H - 190);
  board = { s: size / N, x: (W - size) / 2, y: 104 + (H - 190 - size) / 2 };
}
const center = ([x, y]) => [board.x + (x + 0.5) * board.s, board.y + (y + 0.5) * board.s];

function draw(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = KIT.cssVar("--bg"), text = KIT.cssVar("--text"), acc = KIT.cssVar("--k-accent"), line = KIT.cssVar("--line");
  const light = KIT.theme === "light";
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  layout();
  const { x: bx, y: by, s } = board;
  // squares
  const order = new Int32Array(N * N).fill(-1);
  for (let i = 0; i < Math.min(shown, tour.length); i++) order[tour[i][1] * N + tour[i][0]] = i;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dark = (x + y) % 2 === 1;
    ctx.fillStyle = dark ? (light ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.045)") : (light ? "rgba(0,0,0,.015)" : "rgba(255,255,255,.012)");
    ctx.fillRect(bx + x * s, by + y * s, s, s);
    const k = order[y * N + x];
    if (k >= 0) {
      const age = (shown - k) / (N * N);
      ctx.globalAlpha = 0.1 + 0.25 * Math.max(0, 1 - age * 3);
      ctx.fillStyle = acc;
      ctx.fillRect(bx + x * s + 1, by + y * s + 1, s - 2, s - 2);
      ctx.globalAlpha = 1;
      if (nums && s > 22) {
        ctx.fillStyle = text; ctx.globalAlpha = 0.55;
        ctx.font = `400 ${Math.max(9, s * 0.22)}px 'IBM Plex Mono', monospace`;
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(String(k + 1), bx + x * s + 4, by + y * s + 3);
        ctx.globalAlpha = 1;
      }
    }
  }
  ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, s * N, s * N);
  // path
  const m = Math.min(shown, tour.length);
  if (m > 1) {
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    for (const [w, a] of [[s * 0.22, 0.12], [Math.max(1.5, s * 0.05), 0.95]]) {
      ctx.strokeStyle = acc; ctx.globalAlpha = a; ctx.lineWidth = w;
      ctx.beginPath();
      tour.slice(0, m).forEach((p, i) => { const [cx, cy] = center(p); i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); });
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (m === tour.length && closed()) {
      ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = text;
      const [ax, ay] = center(tour[0]), [ex, ey] = center(tour[tour.length - 1]);
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ax, ay); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // nodes
  for (let i = 0; i < m; i++) {
    const [cx, cy] = center(tour[i]);
    ctx.fillStyle = i === 0 ? text : acc;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, s * (i === 0 ? 0.1 : 0.06)), 0, 7); ctx.fill();
  }
  // knight
  if (m) {
    const head = tour[m - 1];
    const [cx, cy] = center(head);
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, 7); ctx.fill();
    ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = text; ctx.font = `${s * 0.5}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("♞", cx, cy + s * 0.03);
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (playing && shown < tour.length) {
    acc += dt * speed;
    while (acc >= 1 && shown < tour.length) { shown++; acc -= 1; }
    updateStat();
  }
  draw(now);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- input / UI
canvas.addEventListener("pointerdown", (e) => {
  const x = Math.floor((e.clientX - board.x) / board.s), y = Math.floor((e.clientY - board.y) / board.s);
  if (x < 0 || y < 0 || x >= N || y >= N) return;
  hint.hide(); start([x, y]); playing = true; $("play").innerHTML = KIT.icon("pause");
});
$("size").innerHTML = [5, 6, 7, 8, 10, 12, 16].map((n) => `<option value="${n}"${n === 8 ? " selected" : ""}>${n} × ${n}</option>`).join("");
$("size").addEventListener("change", (e) => { N = +e.target.value; speed = Math.max(speed, N * 1.2); $("speed").value = speed; resize(); start(); });
$("play").innerHTML = KIT.icon("pause");
$("step").innerHTML = KIT.icon("step");
$("reset").innerHTML = KIT.icon("shuffle");
const togglePlay = () => { playing = !playing; if (playing && shown >= tour.length) start(tour[0]); $("play").innerHTML = KIT.icon(playing ? "pause" : "play"); };
$("play").addEventListener("click", togglePlay);
$("step").addEventListener("click", () => { playing = false; $("play").innerHTML = KIT.icon("play"); if (shown < tour.length) shown++; updateStat(); });
$("reset").addEventListener("click", () => { start(); playing = true; $("play").innerHTML = KIT.icon("pause"); });
$("speed").addEventListener("input", (e) => (speed = +e.target.value));
$("nums").addEventListener("click", () => { nums = !nums; $("nums").setAttribute("aria-pressed", nums); $("nums").classList.toggle("is-active", nums); });
$("nums").classList.add("is-active");
addEventListener("keydown", (e) => {
  if (e.target.closest("select,input")) return;
  if (e.key === " ") { e.preventDefault(); togglePlay(); }
  else if (e.key === "ArrowRight") $("step").click();
  else if (e.key === "r") $("reset").click();
});
addEventListener("resize", resize);
resize();
start([0, 0]);
requestAnimationFrame(loop);
const hint = KIT.hint("Click any square to start the tour there", 4000);
