# pereradrian.github.io

Personal site of Adrián Muñoz Perera: a professional CV plus **the Lab**, a 3-D gallery of interactive experiments.
Static files only — GitHub Pages serves this repository as is, no build step.

| Path | What it is |
| --- | --- |
| `/` (`index.html`) | CV page, rendered from `cv.json`. **Download CV** serves `assets/cv/Adrian_Munoz_Perera_CV.pdf`, built from the same page by `tools/build_cv_pdf.py`. |
| `/gallery/` | The Lab: floating portals in Three.js. Drag / scroll / arrows to browse, click to fly in. |
| `/vae/` | VAE Playground — 2-D VAE on MNIST in TF.js (pretrained or trained live in the browser). |
| `/reaction-diffusion/`, `/mandelbulb/`, `/collatz/`, `/primes/`, `/roots/`, `/knights-tour/` | New showcases built on the shared kit. |
| `/celular_automata/`, `/penrose_tiling/`, `/mlp_interpolator/`, `/binance_arbitrage_detector/`, `/subastas_boe/`, `/js_worlds/` | Pre-built legacy demos with the kit injected. |

## Editing content

Everything about you lives in **`cv.json`** — experience, education, publications, skills, courses, achievements and the project list.
The CV page, the printed PDF and the Lab gallery all read it.

Project fields: `slug` (thumbnail at `assets/thumbs/<slug>.jpg`), `url`, `category` (gallery filter), `accent`,
`featured` (shown in the CV's Lab teaser), `gallery: false` (CV only), `print: false` (hidden in the PDF to keep it at two pages).

**Photo:** drop a square headshot at `assets/images/headshot.jpg`. Until then the drawing (`profile.jpeg`) is used and hidden from the PDF.

## Rebuilding the CV PDF

After editing `cv.json` (or `assets/cv/cv.css`) run:

```
python tools/build_cv_pdf.py
```

It prints the page with headless Chrome/Edge and the browser header/footer disabled (no URL, date or page numbers in the margins) and writes
`assets/cv/Adrian_Munoz_Perera_CV.pdf`. Commit the result. The print stylesheet also works with Ctrl+P, but browsers add their own header/footer there.

## Shared design kit

`assets/kit/kit.css` + `assets/kit/kit.js` give every page the same tokens (dark / light), top bar, info drawer (`<template id="kit-info">`),
controls (`kit-dock`, `kit-btn`, `kit-chip`, `kit-range`, …) and theme toggle. Kit variables that could clash with other CSS are prefixed (`--k-accent`, `--k-muted`).

Legacy demos are Vite builds copied in from other repos. After replacing one, re-run:

```
python tools/inject_kit.py
```

## VAE weights

`tools/vae/train_vae.py` trains the model with PyTorch and exports `vae/data/` (8-bit decoder weights, latent samples, MNIST sprite sheets).

## Local preview

```
python -m http.server 8765
```
