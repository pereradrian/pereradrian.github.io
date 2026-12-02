// Prime spirals: Ulam, Sacks and polar (p, p).
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");
const mobile = matchMedia("(max-width: 760px)").matches;

const N = mobile ? 2_000_000 : 6_000_000;
const sieve = new Uint8Array(N + 3);   // 1 = composite
sieve[0] = sieve[1] = 1;
for (let i = 2; i * i <= N + 2; i++) if (!sieve[i]) for (let j = i * i; j <= N + 2; j += i) sieve[j] = 1;
const isPrime = (n) => !sieve[n];

const MODES = {
  Polar: { pos: (n) => [n * Math.cos(n), n * Math.sin(n)], z0: 0.35, z1: 0.00006 },
  Sacks: { pos: (n) => { const r = Math.sqrt(n), a = 2 * Math.PI * r; return [r * Math.cos(a), r * Math.sin(a)]; }, z0: 9, z1: 0.18 },
  Ulam: { pos: ulam, z0: 9, z1: 0.18, square: true },
};
function ulam(n) {
  if (n === 1) return [0, 0];
  const k = Math.ceil((Math.sqrt(n) - 1) / 2), t = 2 * k + 1, m = t * t, s = t - 1;
  if (n >= m - s) return [k - (m - n), -k];
  if (n >= m - 2 * s) return [-k, -k + (m - s - n)];
  if (n >= m - 3 * s) return [-k + (m - 2 * s - n), k];
  return [k, k - (m - 3 * s - n)];
}

let mode = "Polar", zoom = MODES.Polar.z0, auto = true, twins = false, pan = [0, 0];
let W = 0, H = 0, DPR = 1, img = null;
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  img = ctx.createImageData(canvas.width, canvas.height);
}
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function render() {
  const M = MODES[mode];
  const bg = hexRgb(KIT.cssVar("--bg")), ac = hexRgb(KIT.cssVar("--k-accent")), tx = hexRgb(KIT.cssVar("--text"));
  const light = KIT.theme === "light";
  const d = img.data, cw = canvas.width, ch = canvas.height;
  for (let i = 0; i < d.length; i += 4) { d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = 255; }
  const s = zoom * DPR, cx = cw / 2 + pan[0] * DPR, cy = ch / 2 + pan[1] * DPR;
  // how many n are visible?
  const reach = Math.hypot(cw, ch) / 2 / s + Math.hypot(pan[0], pan[1]) / zoom;
  let nMax;
  if (mode === "Polar") nMax = Math.min(N, Math.ceil(reach) + 1);
  else nMax = Math.min(N, Math.ceil((reach + 2) * (reach + 2) * (M.square ? 4 : 1)) + 1);
  const dot = Math.max(Math.round(1.5 * DPR), Math.min(6 * DPR, Math.round(s * (M.square ? 0.9 : 0.8)))) | 0;
  const half = dot >> 1;
  const blend = (px, py, col, a) => {
    if (px < 0 || py < 0 || px >= cw || py >= ch) return;
    const o = (py * cw + px) * 4;
    if (light) { d[o] += (col[0] - d[o]) * a; d[o + 1] += (col[1] - d[o + 1]) * a; d[o + 2] += (col[2] - d[o + 2]) * a; }
    else { d[o] = Math.min(255, d[o] + col[0] * a); d[o + 1] = Math.min(255, d[o + 1] + col[1] * a); d[o + 2] = Math.min(255, d[o + 2] + col[2] * a); }
  };
  const alphaP = mode === "Polar" ? Math.min(1, 0.55 + zoom * 2) : 1;
  let shown = 0;
  for (let n = 2; n <= nMax; n++) {
    if (!isPrime(n)) continue;
    const [x, y] = M.pos(n);
    const px = Math.round(cx + x * s), py = Math.round(cy - y * s);
    if (px < -dot || py < -dot || px >= cw + dot || py >= ch + dot) continue;
    const twin = twins && (isPrime(n + 2) || (n > 2 && isPrime(n - 2)));
    const col = twins ? (twin ? ac : tx) : ac;
    const a = twins && !twin ? 0.25 * alphaP : alphaP;
    if (dot <= 1) blend(px, py, col, a);
    else for (let yy = -half; yy < dot - half; yy++) for (let xx = -half; xx < dot - half; xx++) blend(px + xx, py + yy, col, a);
    shown++;
  }
  ctx.putImageData(img, 0, 0);
  $("stat").innerHTML = `${mode} · primes ≤ <b>${nMax.toLocaleString()}</b> · shown <b>${shown.toLocaleString()}</b> · zoom <b>${zoom < 0.01 ? zoom.toExponential(1) : zoom.toFixed(2)}</b>`;
}

let dirty = true, dir = -1, last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (auto) {
    const M = MODES[mode];
    zoom *= Math.exp(dir * dt * (mode === "Polar" ? 0.55 : 0.35));
    if (zoom < M.z1) { zoom = M.z1; dir = 1; }
    if (zoom > M.z0) { zoom = M.z0; dir = -1; }
    dirty = true;
  }
  if (dirty) { render(); dirty = false; }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- input
let drag = null; const pts = new Map();
const stopAuto = () => { if (auto) { auto = false; $("auto").setAttribute("aria-pressed", "false"); } hint.hide(); };
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY, p: [...pan] }; });
canvas.addEventListener("pointermove", (e) => {
  if (!pts.has(e.pointerId)) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()]; const d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    pts.set(e.pointerId, e);
    const [c, d] = [...pts.values()]; const d1 = Math.hypot(c.clientX - d.clientX, c.clientY - d.clientY);
    if (d0) zoomBy(d1 / d0, (c.clientX + d.clientX) / 2, (c.clientY + d.clientY) / 2);
    return;
  }
  pts.set(e.pointerId, e);
  if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3) { stopAuto(); pan = [drag.p[0] + e.clientX - drag.x, drag.p[1] + e.clientY - drag.y]; dirty = true; }
});
const up = (e) => { pts.delete(e.pointerId); if (!pts.size) drag = null; };
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
function zoomBy(f, cx, cy) {
  stopAuto();
  const ox = cx - W / 2, oy = cy - H / 2;
  pan = [ox - (ox - pan[0]) * f, oy - (oy - pan[1]) * f];
  zoom = Math.max(1e-5, Math.min(60, zoom * f));
  dirty = true;
}
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });

// ---------------------------------------------------------------- UI
$("modes").innerHTML = Object.keys(MODES).map((m) => `<button class="kit-chip${m === mode ? " is-active" : ""}" data-m="${m}">${m}</button>`).join("");
$("modes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-m]"); if (!b) return;
  mode = b.dataset.m; zoom = MODES[mode].z0; pan = [0, 0]; dir = -1;
  $("modes").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b));
  dirty = true;
});
$("auto").innerHTML = KIT.icon("play");
$("hl").innerHTML = KIT.icon("spark");
$("shot").innerHTML = KIT.icon("camera");
$("auto").addEventListener("click", () => { auto = !auto; $("auto").setAttribute("aria-pressed", auto); if (auto) pan = [0, 0]; });
$("hl").addEventListener("click", () => { twins = !twins; $("hl").setAttribute("aria-pressed", twins); dirty = true; });
$("shot").addEventListener("click", () => { const a = document.createElement("a"); a.download = `primes-${mode.toLowerCase()}-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
KIT.onTheme(() => (dirty = true));
addEventListener("resize", () => { resize(); dirty = true; });
resize();
requestAnimationFrame(loop);
const hint = KIT.hint("Watch the spiral arms turn into rays · scroll to take over", 4500);
