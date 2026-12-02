// Latent Space Explorer — a 2-D VAE on MNIST, fully client-side with TF.js.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
await new Promise((res) => (window.tf ? res() : addEventListener("load", res, { once: true })));
const tf = window.tf;
await tf.ready();

const LAT = 2, H1 = 512, H2 = 256, PIX = 784;
const L = 3.2;                       // half-height of the visible latent window
const touch = matchMedia("(pointer: coarse)").matches;
const DIGIT_COLORS = ["#ff6b6b", "#ffa94d", "#ffd43b", "#a9e34b", "#51cf66", "#3bc9db", "#4dabf7", "#9775fa", "#e599f7", "#f783ac"];

// ---------------------------------------------------------------- model
function makeDecoder() {
  const d1 = tf.layers.dense({ units: H2, activation: "relu", inputShape: [LAT] });
  const d2 = tf.layers.dense({ units: H1, activation: "relu" });
  const d3 = tf.layers.dense({ units: PIX, activation: "sigmoid" });
  const m = tf.sequential({ layers: [d1, d2, d3] });
  return { m, layers: [d1, d2, d3], apply: (z) => m.apply(z) };
}
function makeEncoder() {
  const e1 = tf.layers.dense({ units: H1, activation: "relu", inputShape: [PIX] });
  const e2 = tf.layers.dense({ units: H2, activation: "relu" });
  const body = tf.sequential({ layers: [e1, e2] });
  const mu = tf.layers.dense({ units: LAT, inputShape: [H2] });
  const lv = tf.layers.dense({ units: LAT, inputShape: [H2], kernelInitializer: "zeros", biasInitializer: "zeros" });
  const muM = tf.sequential({ layers: [mu] }), lvM = tf.sequential({ layers: [lv] });
  return { apply: (x) => { const h = body.apply(x); return [muM.apply(h), lvM.apply(h)]; }, dispose: () => { body.dispose(); muM.dispose(); lvM.dispose(); } };
}
function dequant(q) {
  const bin = atob(q.data), out = new Float32Array(bin.length), s = (q.max - q.min) / 255;
  for (let i = 0; i < bin.length; i++) out[i] = q.min + bin.charCodeAt(i) * s;
  return tf.tensor(out, q.shape);
}

let decoder = makeDecoder();
let encoder = null;
let mode = "loading";            // "pretrained" | "training" | "trained"
let pretrainedWeights = null;
let dots = null;                 // { z: Float32Array, y: string }

async function loadPretrained() {
  setStatus("busy", "Loading weights…");
  if (!pretrainedWeights) {
    const [w, lat] = await Promise.all([fetch("data/decoder.json").then((r) => r.json()), fetch("data/latents.json").then((r) => r.json())]);
    pretrainedWeights = ["d1", "d2", "d3"].map((k) => [dequant(w.layers[k].kernel), dequant(w.layers[k].bias)]);
    pretrainedWeights.dots = { z: Float32Array.from(lat.z), y: lat.y };
  }
  decoder.apply(tf.zeros([1, 2])).dispose(); // make sure the layers are built
  decoder.layers.forEach((l, i) => l.setWeights(pretrainedWeights[i]));
  dots = pretrainedWeights.dots;
  mode = "pretrained";
  setStatus("ok", "Pretrained · 40 epochs");
  refreshAll();
}

// ---------------------------------------------------------------- geometry
const tilesC = $("tiles"), over = $("overlay");
const tctx = tilesC.getContext("2d"), octx = over.getContext("2d");
let W = 0, H = 0, DPR = 1, S = 1;   // S = css px per latent unit
const toZ = (px, py) => [(px - W / 2) / S, -(py - H / 2) / S];
const toPx = (z) => [W / 2 + z[0] * S, H / 2 - z[1] * S];

function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  S = H / (2 * L);
  for (const c of [tilesC, over]) { c.width = W * DPR; c.height = H * DPR; }
  octx.setTransform(DPR, 0, 0, DPR, 0, 0);
  renderTiles();
}

// ---------------------------------------------------------------- colours
let ink = [255, 255, 255], paper = [10, 12, 15], accent = [255, 138, 92];
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function readColors() {
  const light = KIT.theme === "light";
  paper = hexRgb(KIT.cssVar("--bg"));
  ink = light ? [24, 26, 30] : [240, 236, 230];
  accent = hexRgb(KIT.cssVar("--k-accent") || "#ff8a5c");
}
readColors();

function paint(img, off, v, tint) {
  // v in [0,1] → paper→ink, optionally tinted with the accent
  for (let i = 0; i < 3; i++) {
    const target = tint ? ink[i] * (1 - tint) + accent[i] * tint : ink[i];
    img[off + i] = paper[i] + (target - paper[i]) * v;
  }
  img[off + 3] = 255;
}

// ---------------------------------------------------------------- background manifold
let tileBusy = false, tilePending = false, tileGrid = null;
function renderTiles() {
  if (mode === "loading") return;
  if (tileBusy) { tilePending = true; return; }
  tileBusy = true;
  const tile = touch ? 40 : W > 1600 ? 52 : 46;
  const cols = Math.ceil(W / tile) + 1, rows = Math.ceil(H / tile) + 1;
  const ox = (W - cols * tile) / 2, oy = (H - rows * tile) / 2;
  const zs = new Float32Array(cols * rows * 2);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const [zx, zy] = toZ(ox + (c + 0.5) * tile, oy + (r + 0.5) * tile);
    zs[(r * cols + c) * 2] = zx; zs[(r * cols + c) * 2 + 1] = zy;
  }
  const out = tf.tidy(() => decoder.apply(tf.tensor2d(zs, [cols * rows, 2])));
  out.data().then((px) => {
    out.dispose();
    const iw = cols * 28, ih = rows * 28;
    const id = new ImageData(iw, ih), d = id.data;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const base = (r * cols + c) * PIX;
      for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
        const off = ((r * 28 + y) * iw + c * 28 + x) * 4;
        paint(d, off, px[base + y * 28 + x], 0.15);
      }
    }
    const tmp = new OffscreenCanvasOr(iw, ih);
    tmp.getContext("2d").putImageData(id, 0, 0);
    tctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    tctx.fillStyle = `rgb(${paper})`; tctx.fillRect(0, 0, W, H);
    tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = "high";
    tctx.drawImage(tmp, ox, oy, cols * tile, rows * tile);
    // faint tile grid + axes
    tctx.strokeStyle = `rgba(${ink},0.05)`; tctx.lineWidth = 1;
    tctx.beginPath();
    for (let c = 0; c <= cols; c++) { tctx.moveTo(ox + c * tile + 0.5, 0); tctx.lineTo(ox + c * tile + 0.5, H); }
    for (let r = 0; r <= rows; r++) { tctx.moveTo(0, oy + r * tile + 0.5); tctx.lineTo(W, oy + r * tile + 0.5); }
    tctx.stroke();
    tileGrid = { tile, cols, rows, ox, oy };
    tileBusy = false;
    if (tilePending) { tilePending = false; renderTiles(); }
  });
}
function OffscreenCanvasOr(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- decode a single point / the path strip
const outC = $("out"), outCtx = outC.getContext("2d");
const outImg = new ImageData(28, 28);
function decodeOne(z) {
  return tf.tidy(() => decoder.apply(tf.tensor2d([z[0], z[1]], [1, 2])).dataSync());
}
let lastZ = null;
function showOutput(z, force) {
  if (mode === "loading" || !z) return;
  if (!force && lastZ && Math.abs(lastZ[0] - z[0]) < 1e-4 && Math.abs(lastZ[1] - z[1]) < 1e-4) return;
  lastZ = z.slice();
  const px = decodeOne(z);
  for (let i = 0; i < PIX; i++) paint(outImg.data, i * 4, px[i], 0.35);
  outCtx.putImageData(outImg, 0, 0);
  $("zread").textContent = `z = (${z[0].toFixed(2)}, ${z[1].toFixed(2)})`;
}
const strip = $("strip");
strip.innerHTML = Array.from({ length: 9 }, () => '<canvas width="28" height="28"></canvas>').join("");
const stripCs = [...strip.children];
function renderStrip() {
  if (!A || !B || mode === "loading") { stripCs.forEach((c) => c.getContext("2d").clearRect(0, 0, 28, 28)); return; }
  const zs = [];
  for (let i = 0; i < 9; i++) { const t = i / 8; zs.push(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t); }
  const px = tf.tidy(() => decoder.apply(tf.tensor2d(zs, [9, 2])).dataSync());
  stripCs.forEach((c, i) => {
    const im = new ImageData(28, 28);
    for (let j = 0; j < PIX; j++) paint(im.data, j * 4, px[i * PIX + j], 0.35);
    c.getContext("2d").putImageData(im, 0, 0);
  });
}

// ---------------------------------------------------------------- interaction: A, B and the travelling dot
let A = null, B = null, hover = null, t = 0, playing = false, dir = 1;
const help = $("help");
function updateHelp() {
  if (touch) help.innerHTML = !A ? "<b>Tap</b> anywhere to set point A." : !B ? "Now <b>tap</b> to set point B." : "Tap again to start a new segment.";
  else help.innerHTML = !A ? "<b>Left-click</b> to set A · <b>right-click</b> to set B." : !B ? "<b>Right-click</b> to set B." : "Left-click / right-click to move A or B.";
  $("play").disabled = $("t").disabled = !(A && B);
}
function setA(z) { A = z; if (touch) B = null; segmentChanged(); }
function setB(z) { B = z; if (!A) A = [0, 0]; segmentChanged(); }
function segmentChanged() {
  t = 0; dir = 1;
  playing = !!(A && B);
  $("play").innerHTML = KIT.icon(playing ? "pause" : "play");
  updateHelp(); renderStrip(); hintH.hide();
}
const evZ = (e) => { const r = over.getBoundingClientRect(); return toZ(e.clientX - r.left, e.clientY - r.top); };
over.addEventListener("contextmenu", (e) => e.preventDefault());
over.addEventListener("pointerdown", (e) => {
  if (mode === "loading") return;
  const z = evZ(e);
  if (e.pointerType === "touch" || touch) { if (!A || (A && B)) { A = z; B = null; segmentChanged(); } else setB(z); return; }
  if (e.button === 2) setB(z); else if (e.button === 0) setA(z);
});
over.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") hover = evZ(e); });
over.addEventListener("pointerleave", () => (hover = null));

$("t").addEventListener("input", (e) => { t = +e.target.value; playing = false; $("play").innerHTML = KIT.icon("play"); });
$("play").addEventListener("click", () => { playing = !playing; $("play").innerHTML = KIT.icon(playing ? "pause" : "play"); });
$("play").innerHTML = KIT.icon("play");

// ---------------------------------------------------------------- overlay drawing loop
let showDots = false, lastTs = performance.now();
function drawOverlay(now) {
  const dt = Math.min((now - lastTs) / 1000, 0.05); lastTs = now;
  octx.clearRect(0, 0, W, H);
  const acc = `rgb(${accent})`, inkS = `rgb(${ink})`;

  if (showDots && dots) {
    const n = dots.y.length;
    for (let i = 0; i < n; i++) {
      const [x, y] = toPx([dots.z[i * 2], dots.z[i * 2 + 1]]);
      octx.fillStyle = DIGIT_COLORS[+dots.y[i]];
      octx.globalAlpha = 0.75;
      octx.fillRect(x - 1.6, y - 1.6, 3.2, 3.2);
    }
    octx.globalAlpha = 1;
  }

  // axes ticks
  octx.fillStyle = `rgba(${ink},0.35)`; octx.font = "10px 'IBM Plex Mono', monospace";
  for (let v = -3; v <= 3; v++) { const [x] = toPx([v, 0]); if (x > 0 && x < W) octx.fillText(v.toString(), x + 3, H - 8); }

  let z = null;
  if (A && B) {
    if (playing) { t += dir * dt / 2.6; if (t > 1) { t = 1; dir = -1; } if (t < 0) { t = 0; dir = 1; } $("t").value = t; }
    const e = t * t * (3 - 2 * t);
    z = [A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e];
    const [ax, ay] = toPx(A), [bx, by] = toPx(B), [zx, zy] = toPx(z);
    // segment with glow
    octx.lineCap = "round";
    octx.strokeStyle = acc; octx.globalAlpha = 0.25; octx.lineWidth = 8;
    octx.beginPath(); octx.moveTo(ax, ay); octx.lineTo(bx, by); octx.stroke();
    octx.globalAlpha = 1; octx.lineWidth = 2; octx.setLineDash([6, 6]);
    octx.beginPath(); octx.moveTo(ax, ay); octx.lineTo(bx, by); octx.stroke();
    octx.setLineDash([]);
    // travelled part
    octx.lineWidth = 3;
    octx.beginPath(); octx.moveTo(ax, ay); octx.lineTo(zx, zy); octx.stroke();
    // moving dot
    octx.fillStyle = acc; octx.beginPath(); octx.arc(zx, zy, 9, 0, 7); octx.fill();
    octx.fillStyle = `rgb(${paper})`; octx.beginPath(); octx.arc(zx, zy, 3.5, 0, 7); octx.fill();
    // the decoded output, previewed right at the dot
    octx.globalAlpha = 0.95;
    octx.imageSmoothingEnabled = true;
    const sz = touch ? 56 : 72, off = 16;
    const px = zx + off + sz > W ? zx - off - sz : zx + off, py = Math.max(8, Math.min(H - sz - 8, zy - sz / 2));
    octx.drawImage(outC, px, py, sz, sz);
    octx.strokeStyle = acc; octx.lineWidth = 1.5; octx.strokeRect(px, py, sz, sz);
    octx.globalAlpha = 1;
    $("tv").textContent = `t = ${e.toFixed(2)}`;
    const k = Math.round(e * 8);
    stripCs.forEach((c, i) => c.classList.toggle("on", i === k));
    $("badge").textContent = "A → B";
  } else if (hover) {
    z = hover; $("badge").textContent = "hover";
  } else if (A) {
    z = A; $("badge").textContent = "A";
  }
  // endpoints
  for (const [p, lbl] of [[A, "A"], [B, "B"]]) {
    if (!p) continue;
    const [x, y] = toPx(p);
    octx.strokeStyle = inkS; octx.lineWidth = 2;
    octx.fillStyle = `rgba(${paper},0.85)`;
    octx.beginPath(); octx.arc(x, y, 13, 0, 7); octx.fill(); octx.stroke();
    octx.fillStyle = inkS; octx.font = "600 12px 'IBM Plex Mono', monospace"; octx.textAlign = "center"; octx.textBaseline = "middle";
    octx.fillText(lbl, x, y + 0.5);
    octx.textAlign = "start"; octx.textBaseline = "alphabetic";
  }
  // hover crosshair
  if (hover && !touch) {
    const [x, y] = toPx(hover);
    octx.strokeStyle = `rgba(${ink},0.5)`; octx.lineWidth = 1;
    octx.beginPath(); octx.moveTo(x - 10, y); octx.lineTo(x + 10, y); octx.moveTo(x, y - 10); octx.lineTo(x, y + 10); octx.stroke();
  }
  if (z) showOutput(z);
  requestAnimationFrame(drawOverlay);
}

// ---------------------------------------------------------------- live training (streamed MNIST)
const CHUNKS = 3, PER = 10000;
let stopTraining = null;
const lossHist = [];
async function loadChunk(k) {
  const img = new Image();
  img.decoding = "async";
  img.src = `data/mnist_${k}.png`;
  await img.decode();
  const c = OffscreenCanvasOr(2800, 2800), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const rgba = g.getImageData(0, 0, 2800, 2800).data;
  const out = new Uint8Array(PER * PIX);
  for (let n = 0; n < PER; n++) {
    const r = Math.floor(n / 100), cc = n % 100;
    for (let y = 0; y < 28; y++) {
      const row = ((r * 28 + y) * 2800 + cc * 28) * 4;
      for (let x = 0; x < 28; x++) out[n * PIX + y * 28 + x] = rgba[row + x * 4];
    }
  }
  return out;
}

async function train() {
  if (stopTraining) return;
  let alive = true;
  stopTraining = () => { alive = false; };
  mode = "training";
  $("train").hidden = false;
  $("train-btn").textContent = "Stop";
  setStatus("busy", "Streaming MNIST…");
  // fresh networks
  decoder.m.dispose();
  decoder = makeDecoder();
  encoder?.dispose?.();
  encoder = makeEncoder();
  const opt = tf.train.adam(1e-3);
  const labelsTxt = await fetch("data/labels.txt").then((r) => r.text());
  const data = [];               // Uint8Array chunks
  let loaded = 0, step = 0, seen = 0;
  lossHist.length = 0;
  renderTiles();

  // stream the chunks in the background while training on what has arrived
  (async () => {
    for (let k = 0; k < CHUNKS && alive; k++) {
      const chunk = await loadChunk(k);
      if (!alive) return;
      data.push(chunk); loaded += PER;
      $("s-data").textContent = `${loaded / 1000}k`;
      setStatus("busy", loaded < CHUNKS * PER ? `Training · streaming ${k + 2}/${CHUNKS}` : "Training");
    }
  })();

  const BS = 128;
  const probeN = 1500;
  const batchBuf = new Float32Array(BS * PIX);
  while (alive) {
    if (!loaded) { await new Promise((r) => setTimeout(r, 60)); continue; }
    for (let b = 0; b < BS; b++) {
      const n = (Math.random() * loaded) | 0, ch = data[(n / PER) | 0], o = (n % PER) * PIX;
      for (let i = 0; i < PIX; i++) batchBuf[b * PIX + i] = ch[o + i] / 255;
    }
    const loss = tf.tidy(() => {
      const x = tf.tensor2d(batchBuf, [BS, PIX]);
      return opt.minimize(() => {
        const [mu, lv] = encoder.apply(x);
        const z = mu.add(tf.exp(lv.mul(0.5)).mul(tf.randomNormal(mu.shape)));
        const r = decoder.apply(z).clipByValue(1e-6, 1 - 1e-6);
        const bce = x.mul(r.log()).add(tf.scalar(1).sub(x).mul(tf.scalar(1).sub(r).log())).sum().neg();
        const kl = tf.scalar(-0.5).mul(tf.scalar(1).add(lv).sub(mu.square()).sub(lv.exp()).sum());
        return bce.add(kl).div(BS);
      }, true);
    });
    step++; seen += BS;
    if (step % 5 === 0) {
      const v = (await loss.data())[0];
      lossHist.push(v); if (lossHist.length > 240) lossHist.shift();
      $("s-loss").textContent = v.toFixed(1);
      $("s-step").textContent = step;
      $("s-epoch").textContent = (seen / Math.max(loaded, 1)).toFixed(2);
      drawSpark();
    }
    loss.dispose();
    if (step % 30 === 0) {
      renderTiles();
      renderStrip();
      lastZ = null;
      // where do real digits land now?
      const n = Math.min(probeN, loaded);
      const probe = new Float32Array(n * PIX);
      for (let i = 0; i < n; i++) { const ch = data[0]; for (let j = 0; j < PIX; j++) probe[i * PIX + j] = ch[i * PIX + j] / 255; }
      const mu = tf.tidy(() => encoder.apply(tf.tensor2d(probe, [n, PIX]))[0]);
      dots = { z: await mu.data(), y: labelsTxt.slice(0, n) };
      mu.dispose();
    }
    if (step % 2 === 0) await tf.nextFrame();
  }
  stopTraining = null;
  mode = "trained";
  $("train-btn").textContent = "Train from scratch";
  setStatus("ok", `Your model · ${step} steps`);
}

function drawSpark() {
  const c = $("spark"), g = c.getContext("2d");
  const w = c.clientWidth * DPR, h = c.clientHeight * DPR;
  if (c.width !== w) c.width = w;
  c.height = h;
  g.clearRect(0, 0, w, h);
  if (lossHist.length < 2) return;
  const lo = Math.min(...lossHist), hi = Math.max(...lossHist.slice(-200));
  g.strokeStyle = `rgb(${accent})`; g.lineWidth = 1.5 * DPR; g.beginPath();
  lossHist.forEach((v, i) => {
    const x = (i / (lossHist.length - 1)) * w, y = h - 3 - ((Math.min(v, hi) - lo) / Math.max(hi - lo, 1e-6)) * (h - 6);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
}

// ---------------------------------------------------------------- UI wiring
function setStatus(kind, text) {
  const s = $("status");
  s.className = "vae-status " + kind;
  s.querySelector("span").textContent = text;
}
function refreshAll() { renderTiles(); renderStrip(); lastZ = null; showOutput(A || [0, 0], true); }

$("train-btn").addEventListener("click", () => { if (stopTraining) stopTraining(); else train(); });
$("pre-btn").addEventListener("click", async () => {
  if (stopTraining) { stopTraining(); await new Promise((r) => setTimeout(r, 120)); }
  decoder.m.dispose();
  decoder = makeDecoder();
  $("train").hidden = true;
  await loadPretrained();
});
$("dots-btn").addEventListener("click", () => {
  showDots = !showDots;
  $("dots-btn").setAttribute("aria-pressed", showDots);
  $("dots-btn").classList.toggle("is-active", showDots);
  $("legend").hidden = !showDots;
});
$("legend").innerHTML = DIGIT_COLORS.map((c, i) => `<span><i style="background:${c}"></i>${i}</span>`).join("");
$("collapse").addEventListener("click", () => {
  const p = $("panel"); p.classList.toggle("collapsed");
  $("collapse").textContent = p.classList.contains("collapsed") ? "More" : "Hide";
});
KIT.onTheme(() => { readColors(); refreshAll(); drawSpark(); });
addEventListener("resize", resize);

updateHelp();
if (matchMedia("(max-width: 760px)").matches) { $("panel").classList.add("collapsed"); $("collapse").textContent = "More"; }
const hintH = KIT.hint(touch ? "Tap twice: A then B — watch the digit morph" : "Left-click sets A · right-click sets B", 0);
setTimeout(() => hintH.hide(), 6000);
resize();
// decoder must be built before setWeights
decoder.apply(tf.zeros([1, 2])).dispose();
await loadPretrained();
$("train-btn").disabled = false; $("pre-btn").disabled = false;
requestAnimationFrame(drawOverlay);
