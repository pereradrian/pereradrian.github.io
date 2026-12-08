"""Teaching notes + references appended to every showcase's info drawer.

`python tools/inject_kit.py` renders them: for the pre-built demos they are merged into the injected
<template id="kit-info">; for kit-native pages they are (re)written between <!-- refs:start/end --> markers.
Wikipedia titles are encoded automatically. kind: "wiki" | "paper" | "web".
"""
from urllib.parse import quote


def W(title, label=None):
    return (label or title, "https://en.wikipedia.org/wiki/" + quote(title.replace(" ", "_")), "wiki")


def P(label, url):
    return (label, url, "paper")


def L(label, url):
    return (label, url, "web")


LESSONS = {
    "vae": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Neighbours look alike.</b> Training pushes similar digits close together, so the map is smooth: walking across it morphs one digit into another instead of jumping.</li>
  <li><b>The prior shapes the map.</b> The KL term pulls every encoding towards a standard normal, which is why the data fills a round blob around the origin rather than scattering.</li>
  <li><b>Blurry in-between digits.</b> Between clusters the decoder has to average, so 4↔9 or 3↔5 look smudged. Two numbers are not enough room for all of MNIST — try a bigger latent space to see crisper results.</li>
  <li><b>Why “variational”?</b> The encoder outputs a <i>distribution</i> (μ, σ), not a point; we sample z with the reparameterisation trick z = μ + σ·ε so gradients can flow.</li>
</ul>
<h3>Try this</h3>
<ul>
  <li>Switch on <i>Show data points</i> and see where each class lives.</li>
  <li>Hit <i>Train from scratch</i> and watch the map go from a blur to digits within the first epoch.</li>
</ul>""",
        refs=[
            W("Variational autoencoder"), W("Autoencoder"), W("Kullback–Leibler divergence"), W("MNIST database"),
            P("Kingma & Welling (2013), Auto-Encoding Variational Bayes", "https://arxiv.org/abs/1312.6114"),
            P("Doersch (2016), Tutorial on Variational Autoencoders", "https://arxiv.org/abs/1606.05908"),
            L("LeCun et al., the MNIST database", "https://yann.lecun.com/exdb/mnist/"),
        ],
    ),
    "celular_automata": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Same rule everywhere.</b> Every cell uses the same local rule — structure comes from the kernel and the growth function, not from any global plan.</li>
  <li><b>Stability is a balance.</b> A “creature” survives where the neighbourhood sum lands near μ; too crowded or too sparse and mass decays.</li>
  <li><b>Life-like behaviour.</b> Gliders, rotators and self-dividing blobs emerge without being programmed — a hint of how complexity can arise from simple physics.</li>
</ul>""",
        refs=[
            W("Lenia"), W("Conway's Game of Life", "Conway's Game of Life"),
            P("Chan (2019), Lenia — Biology of Artificial Life", "https://arxiv.org/abs/1812.05433"),
            L("Bert Chan's Lenia project page", "https://chakazul.github.io/lenia.html"),
        ],
    ),
    "reaction-diffusion": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Turing's idea.</b> Two substances diffusing at <i>different</i> speeds can destabilise a uniform state and create stable patterns — a candidate mechanism for animal coats and fingerprints.</li>
  <li><b>Tiny changes, new worlds.</b> Moving F or k by 0.005 flips spots into stripes into mitosis. The <i>Parameter map</i> preset shows the whole zoo at once.</li>
  <li><b>Locally simple.</b> Each pixel only looks at its eight neighbours.</li>
</ul>
<h3>Try this</h3>
<ul><li>Paint a thin line on <i>Spots</i> and watch it break into dots; erase part of a <i>Maze</i> and watch it heal.</li></ul>""",
        refs=[
            W("Reaction–diffusion system"), W("Turing pattern"),
            P("Turing (1952), The chemical basis of morphogenesis", "https://doi.org/10.1098/rstb.1952.0012"),
            P("Pearson (1993), Complex patterns in a simple system", "https://doi.org/10.1126/science.261.5118.189"),
            L("Karl Sims, Reaction-Diffusion Tutorial", "https://karlsims.com/rd.html"),
        ],
    ),
    "mandelbulb": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Not a mesh.</b> There are no triangles: each pixel casts a ray and steps forward by the distance estimate, which is guaranteed not to overshoot the surface (<i>sphere tracing</i>).</li>
  <li><b>Self-similarity.</b> Zoom in and the same bulbs appear at every scale — drag the power slider to see how the exponent n reshapes the whole object. n = 8 gives the classic Mandelbulb.</li>
  <li><b>2-D ancestor.</b> The Mandelbrot set iterates z ← z² + c on the complex plane; the “bulb” replaces complex squaring by a power in spherical coordinates, since 3-D numbers cannot be multiplied like complex numbers.</li>
</ul>""",
        refs=[
            W("Mandelbulb"), W("Mandelbox"), W("Menger sponge"), W("Mandelbrot set"), W("Ray marching"),
            P("Hart (1996), Sphere tracing: a geometric method for the antialiased ray tracing of implicit surfaces", "https://doi.org/10.1007/s003710050084"),
            L("Inigo Quilez, distance estimation for fractals", "https://iquilezles.org/articles/distancefractals/"),
        ],
    ),
    "penrose_tiling": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Order without repetition.</b> The tiling has five-fold symmetry — impossible for any periodic tiling — and no translation maps it onto itself.</li>
  <li><b>Local rules, global structure.</b> Matching rules on the edges force the pattern; you can never get “stuck”, yet you can never predict a faraway patch from a nearby one.</li>
  <li><b>Quasicrystals.</b> Real materials with this kind of order were discovered in 1982 (Shechtman, Nobel Prize 2011).</li>
</ul>""",
        refs=[
            W("Penrose tiling"), W("Golden ratio"), W("Quasicrystal"),
            L("Martin Gardner (1977), Mathematical Games, Scientific American", "https://www.jstor.org/stable/24953856"),
        ],
    ),
    "mlp_interpolator": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Learning is curve-fitting.</b> The network starts with random weights and moves them downhill along the error surface — one tiny step per training iteration.</li>
  <li><b>Capacity matters.</b> With too few neurons the curve underfits; with many it can hit every point and wiggle wildly in between (overfitting).</li>
  <li><b>Universality.</b> A single hidden layer with enough neurons can approximate any continuous function on a bounded interval.</li>
</ul>""",
        refs=[
            W("Backpropagation"), W("Universal approximation theorem"), W("Multilayer perceptron"),
            P("Rumelhart, Hinton & Williams (1986), Learning representations by back-propagating errors", "https://doi.org/10.1038/323533a0"),
            P("Cybenko (1989), Approximation by superpositions of a sigmoidal function", "https://doi.org/10.1007/BF02551274"),
        ],
    ),
    "collatz": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Everything flows to 1.</b> No number has ever been found that doesn't — but nobody has proved it. Paul Erdős said “mathematics may not be ready for such problems”.</li>
  <li><b>Hailstones.</b> Trajectories rise and fall unpredictably (27 climbs to 9232 before collapsing in 111 steps).</li>
  <li><b>The tree.</b> Run in reverse, every number n has the predecessor 2n and — when (n−1)/3 is an odd integer — a second one. That gives a binary tree rooted at 1; every counterexample would have to live outside of it.</li>
</ul>""",
        refs=[
            W("Collatz conjecture"),
            P("Lagarias (1985), The 3x+1 problem and its generalizations", "https://doi.org/10.1080/00029890.1985.11971633"),
            P("Tao (2019), Almost all orbits of the Collatz map attain almost bounded values", "https://arxiv.org/abs/1909.03562"),
        ],
    ),
    "primes": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Ulam's doodle.</b> Stanisław Ulam discovered the diagonal lines in 1963 while bored in a meeting. They come from quadratics such as n² + n + 41 that produce many primes.</li>
  <li><b>Residue classes.</b> Primes avoid multiples of small numbers, so they cluster on arms of constant residue; Dirichlet proved every coprime residue class contains infinitely many primes.</li>
  <li><b>π shows up.</b> In polar mode the arms are rays because 355/113 ≈ π is an extremely good rational approximation: p and p + 710 sit almost at the same angle.</li>
</ul>""",
        refs=[
            W("Ulam spiral"), W("Dirichlet's theorem on arithmetic progressions"), W("Prime number theorem"),
            P("Stein, Ulam & Wells (1964), A visual display of some properties of the distribution of primes", "https://doi.org/10.2307/2312120"),
        ],
    ),
    "roots": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Randomness + a bias.</b> Each tip does a random walk, but a pull towards gravity (gravitropism) makes the whole system grow downwards, like a real root.</li>
  <li><b>Branching.</b> Laterals sprout from older parts of the root, preferentially deeper ones — which spreads the system out the way roots search for water.</li>
  <li><b>Parameters as biology.</b> Increase <i>Wander</i> for stressed, tortuous roots; reduce <i>Gravitropism</i> for shallow, spreading systems.</li>
</ul>""",
        refs=[
            W("Gravitropism"), W("Root"), W("L-system"),
            L("Prusinkiewicz & Lindenmayer, The Algorithmic Beauty of Plants", "https://algorithmicbotany.org/papers/#abop"),
        ],
    ),
    "pendulum": dict(
        refs=[
            W("Double pendulum"), W("Chaos theory"), W("Lagrangian mechanics"), W("Runge–Kutta methods"), W("Lyapunov exponent"), W("Butterfly effect"),
            P("Shinbrot, Grebogi, Wisdom & Yorke (1992), Chaos in a double pendulum", "https://doi.org/10.1119/1.16860"),
            L("Eric Weisstein, Double Pendulum (ScienceWorld)", "https://scienceworld.wolfram.com/physics/DoublePendulum.html"),
        ],
    ),
    "attractors": dict(
        refs=[
            W("Attractor"), W("Lorenz system"), W("Rössler attractor"), W("Thomas' cyclically symmetric attractor"), W("Butterfly effect"),
            P("Lorenz (1963), Deterministic nonperiodic flow", "https://doi.org/10.1175/1520-0469(1963)020%3C0130:DNF%3E2.0.CO;2"),
            P("Rössler (1976), An equation for continuous chaos", "https://doi.org/10.1016/0375-9601(76)90101-8"),
        ],
    ),
    "laminar": dict(
        refs=[
            W("Lattice Boltzmann methods"), W("Reynolds number"), W("Kármán vortex street"), W("Strouhal number"), W("Laminar flow"), W("Navier–Stokes equations"),
            P("Bhatnagar, Gross & Krook (1954), A model for collision processes in gases", "https://doi.org/10.1103/PhysRev.94.511"),
            L("Krüger et al. (2017), The Lattice Boltzmann Method: Principles and Practice", "https://doi.org/10.1007/978-3-319-44649-3"),
        ],
    ),
    "waves": dict(
        refs=[
            W("Wave equation"), W("Euler–Bernoulli beam theory"), W("Klein–Gordon equation"), W("Sine-Gordon equation"), W("Soliton"), W("Heat equation"),
            W("Dispersion relation"), W("Boundary value problem"), W("Courant–Friedrichs–Lewy condition"), W("Symplectic integrator"),
        ],
    ),
    "smoothlife": dict(
        refs=[
            W("Conway's Game of Life"), W("Cellular automaton"), W("Lenia"),
            P("Rafler (2011), Generalization of Conway's Game of Life to a continuous domain - SmoothLife", "https://arxiv.org/abs/1111.1567"),
        ],
    ),
    "knights-tour": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>A greedy rule that works.</b> Visiting the most constrained square first (Warnsdorff, 1823) finds a tour almost instantly, while brute force would explore astronomically many paths.</li>
  <li><b>Closed vs open.</b> If the last square is one knight-move from the first, the tour is a cycle. Closed tours exist on every even board from 6×6 up; none exist on boards with an odd number of squares.</li>
  <li><b>Hard in general.</b> Finding a Hamiltonian path in an arbitrary graph is NP-complete, but this special graph is friendly.</li>
</ul>""",
        refs=[
            W("Knight's tour"), W("Hamiltonian path"),
            P("Euler (1759), Solution d'une question curieuse qui ne paroît soumise à aucune analyse", "https://scholarlycommons.pacific.edu/euler-works/309/"),
        ],
    ),
    "binance_arbitrage_detector": dict(
        teach="""
<h3>What to notice</h3>
<ul>
  <li><b>Logs turn products into sums.</b> A cycle of trades multiplies rates; taking −log makes it a sum, so “profit” becomes “negative cycle”.</li>
  <li><b>Bellman–Ford</b> relaxes every edge V−1 times; if an edge can still be relaxed on pass V, a negative cycle exists.</li>
  <li><b>Reality check.</b> Fees (≈0.1% per trade) usually exceed the tiny mismatches, and traders with faster infrastructure remove them first.</li>
</ul>""",
        refs=[
            W("Arbitrage"), W("Bellman–Ford algorithm"),
            L("CLRS, Introduction to Algorithms, Ch. 24 (Problem 24-3: currency arbitrage)", "https://mitpress.mit.edu/9780262046305/introduction-to-algorithms/"),
        ],
    ),
}


def render(slug):
    """Return the HTML to append to a demo's info drawer."""
    d = LESSONS.get(slug)
    if not d:
        return ""
    out = d.get("teach", "")
    refs = d.get("refs", [])
    if refs:
        tag = {"wiki": "Wikipedia", "paper": "Paper", "web": "Link"}
        items = "".join(
            f'<li><a href="{u}" target="_blank" rel="noopener">{l.replace("&", "&amp;")}</a> <span class="kit-mono" style="color:var(--k-muted);font-size:11px">{tag[k]}</span></li>'
            for l, u, k in refs
        )
        out += f"\n<h3>References &amp; further reading</h3>\n<ul>{items}</ul>\n"
    return out
