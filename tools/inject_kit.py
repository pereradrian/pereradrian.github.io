"""Inject the shared AMP kit (top bar, theme, info drawer) into the pre-built legacy demos.

Run after copying a fresh Vite build of a demo into this repo:
    python tools/inject_kit.py
It is idempotent: everything between <!-- kit:start --> and <!-- kit:end --> is replaced.
Per-demo style overrides live in <demo>/kit-overrides.css; the info drawer text lives in DEMOS below.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lessons import render as lessons  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]

DEMOS = {
    "celular_automata": dict(
        title="Lenia", slug="lenia", accent="#b38cff", accent_light="#6b3fd1", dark_class=True,

        info="""
<p class="kit-eyebrow">Simulation · Cellular automata</p>
<h2>Lenia</h2>
<p><a href="https://en.wikipedia.org/wiki/Lenia" target="_blank" rel="noopener">Lenia</a> (Bert Chan, 2019) is a continuous generalisation of Conway's Game of Life: space, time and cell states are all real-valued. Each cell looks at a smooth ring-shaped neighbourhood, and a bell-shaped growth function decides whether it gains or loses mass.</p>
<div class="kit-math">Aᵗ⁺ᐞᵗ = clip( Aᵗ + Δt · G(K ∗ Aᵗ), 0, 1 )
G(u) = 2·exp(−(u − μ)² / 2σ²) − 1</div>
<p>With the right kernel K and growth parameters (μ, σ), stable “creatures” emerge that glide, rotate and divide — lifelike behaviour from a single local rule.</p>
<h3>Controls</h3>
<ul><li>Play / pause, reset and step with the dock at the bottom.</li></ul>
""",
    ),
    "penrose_tiling": dict(
        title="Penrose Field", slug="penrose", accent="#7fd1c7", accent_light="#1f7a70", dark_class=True,

        info="""
<p class="kit-eyebrow">Math · Aperiodic tilings</p>
<h2>Penrose Field</h2>
<p>Penrose's kite-and-dart tiling (P2) covers the plane with just two shapes yet never repeats periodically. Its structure is governed by the golden ratio φ = (1 + √5)/2: the ratio of kites to darts tends to φ, and every finite patch appears again infinitely often.</p>
<p>The field is built by <b>deflation</b>: starting from a “sun” or “star”, every Robinson triangle is repeatedly split into smaller triangles scaled by 1/φ, and pairs of triangles form the kites and darts.</p>
<div class="kit-math">kites : darts  →  φ ≈ 1.618
each step scales tiles by 1/φ ≈ 0.618</div>
<p>Click to start the field; change the kite and dart colours or regenerate it from the controls.</p>
""",
    ),
    "mlp_interpolator": dict(
        title="MLP Interpolator", slug="mlp", accent="#ff5ca8", accent_light="#c2185b", dark_class=False,

        info="""
<p class="kit-eyebrow">Machine learning · React</p>
<h2>MLP Interpolator</h2>
<p>A small multi-layer perceptron learns a 1-D function from the points you place. Each training step runs a forward pass, measures the squared error and back-propagates its gradient through every weight — you can watch the network diagram and the fitted curve change as it learns.</p>
<div class="kit-math">ŷ = W₃ σ(W₂ σ(W₁ x + b₁) + b₂) + b₃
L = ½ Σ (ŷᵢ − yᵢ)²,   W ← W − η ∂L/∂W</div>
<ul><li>Click in the <b>Training data</b> box to add points; <kbd>Ctrl</kbd>+<kbd>Z</kbd> removes the last one.</li><li>Use the buttons to evaluate, train and reset the network.</li></ul>
""",
    ),
    "binance_arbitrage_detector": dict(
        title="Arbitrage Detector", slug="binance", accent="#f0b90b", accent_light="#a16207", dark_class=True,

        info="""
<p class="kit-eyebrow">Tools · Finance · Graphs</p>
<h2>Arbitrage Detector</h2>
<p>Currencies are nodes, live Binance exchange rates are edges. Taking edge weights w = −log(rate) turns “a loop of trades that multiplies my money” into “a cycle with negative total weight”, which the Bellman–Ford algorithm detects in O(V·E).</p>
<div class="kit-math">Π rateᵢ > 1   ⇔   Σ −log(rateᵢ) < 0</div>
<p>Profits shown are theoretical: fees, slippage and latency are ignored, and real opportunities vanish in milliseconds.</p>
""",
    ),
    "subastas_boe": dict(
        title="Poxas do BOE", slug="subastas", accent="#a78bfa", accent_light="#6d28d9", dark_class=False,

        info="""
<p class="kit-eyebrow">Tools · Open data</p>
<h2>Poxas do BOE</h2>
<p>A fast, filterable table of public auctions published by the Spanish Official State Gazette (BOE): vehicles, real estate and other goods, with dates, claimed amounts and appraisal values.</p>
<ul><li>Switch category with the tabs.</li><li>Type in the header inputs to filter any column; hover a cell to read truncated text.</li></ul>
""",
    ),
    "js_worlds": dict(
        title="JS Worlds (archive)", slug="", accent="#7cc4ff", accent_light="#1d6fd6", dark_class=False,

        info="""
<p class="kit-eyebrow">Archive · Three.js</p>
<h2>JS Worlds</h2>
<p>My first Three.js experiments. The torus now lives on as the horizon of the <a href="/gallery/">Lab</a>.</p>
""",
    ),
}

START, END = "<!-- kit:start -->", "<!-- kit:end -->"


def head_block(slug_dir, c):
    attrs = [f'data-title="{c["title"]}"', f'data-accent="{c["accent"]}"', f'data-accent-light="{c["accent_light"]}"']
    if c["slug"]:
        attrs.insert(1, f'data-slug="{c["slug"]}"')
    if c["dark_class"]:
        attrs.append('data-dark-class="true"')
    css = f'\n    <link rel="stylesheet" href="/{slug_dir}/kit-overrides.css">' if (ROOT / slug_dir / "kit-overrides.css").exists() else ""
    return (f'{START}\n    <link rel="icon" href="/assets/images/favicon.png">\n    <link rel="stylesheet" href="/assets/kit/kit.css">'
            f'{css}\n    <script src="/assets/kit/kit.js" {" ".join(attrs)}></script>\n    {END}')


def body_block(c, d):
    return f'{START}\n    <template id="kit-info">{c["info"]}{lessons(d)}    </template>\n    {END}'


def strip(html):
    return re.sub(rf"\s*{re.escape(START)}.*?{re.escape(END)}", "", html, flags=re.S)


for d, c in DEMOS.items():
    p = ROOT / d / "index.html"
    html = strip(p.read_text(encoding="utf8"))
    html = re.sub(r'\s*<link rel="icon"[^>]*>', "", html)
    html = html.replace("</head>", f"    {head_block(d, c)}\n  </head>", 1)
    html = html.replace("</body>", f"    {body_block(c, d)}\n  </body>", 1)
    p.write_text(html, encoding="utf8")
    print("injected", d)


# Kit-native pages: keep the lessons block between markers inside <template id="kit-info">
RS, RE = "<!-- refs:start -->", "<!-- refs:end -->"
NATIVE = ["vae", "reaction-diffusion", "mandelbulb", "collatz", "primes", "roots", "knights-tour", "attractors", "pendulum", "laminar", "waves"]
for d in NATIVE:
    p = ROOT / d / "index.html"
    html = re.sub(rf"\s*{re.escape(RS)}.*?{re.escape(RE)}", "", p.read_text(encoding="utf8"), flags=re.S)
    i = html.index('<template id="kit-info">')
    j = html.index("</template>", i)
    html = html[:j] + RS + chr(10) + lessons(d) + RE + chr(10) + "  " + html[j:]
    p.write_text(html, encoding="utf8")
    print("lessons", d)
