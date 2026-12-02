/* AMP kit — shared chrome for every page of pereradrian.github.io
 *
 * Include in <head> (NOT deferred) so the theme applies before first paint:
 *   <link rel="stylesheet" href="/assets/kit/kit.css">
 *   <script src="/assets/kit/kit.js" data-title="Lenia" data-slug="lenia"
 *           data-accent="#b38cff" data-accent-light="#6b3fd1"
 *           data-repo="https://github.com/..." ></script>
 * Optional: <template id="kit-info"> … </template> in <body> fills the ⓘ drawer.
 * data-chrome="none" skips the top bar (used by the CV page, which has its own header).
 *
 * API (window.KIT): theme, setTheme(t), toggleTheme(), onTheme(fn), cssVar(name), icon(name),
 *                   hint(text, ms), navigate(url)
 */
(function () {
  "use strict";
  var script = document.currentScript || {};
  var cfg = (script && script.dataset) || {};
  var root = document.documentElement;
  var STORE = "amp-theme";

  function read() { try { return localStorage.getItem(STORE); } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(STORE, v); } catch (e) { /* private mode */ } }

  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  var stored = read();
  var theme = stored === "light" || stored === "dark" ? stored : (mq && mq.matches ? "light" : "dark");
  var listeners = [];

  function applyAccent() {
    var a = theme === "light" ? (cfg.accentLight || cfg.accent) : cfg.accent;
    if (a) root.style.setProperty("--k-accent", a); else root.style.removeProperty("--k-accent");
  }
  function setTheme(t, persist) {
    theme = t === "light" ? "light" : "dark";
    root.setAttribute("data-theme", theme);
    if (cfg.darkClass) {
      // legacy React/shadcn demos theme themselves with <html class="dark">
      root.classList.toggle("dark", theme === "dark");
      try { localStorage.setItem("theme", theme); } catch (e) { /* ignore */ }
    }
    applyAccent();
    if (persist) write(theme);
    if (KIT.themeBtn) KIT.themeBtn.innerHTML = icon(theme === "light" ? "moon" : "sun");
    listeners.forEach(function (fn) { try { fn(theme); } catch (e) { console.error(e); } });
    try { window.dispatchEvent(new CustomEvent("kit:theme", { detail: theme })); } catch (e) { /* old browsers */ }
  }
  if (mq && mq.addEventListener) mq.addEventListener("change", function (e) { if (!read()) setTheme(e.matches ? "light" : "dark"); });

  var ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
    linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2zM4 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 19h16"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    step: '<path d="M5 4.5v15l10-7.5zM17 4h2v16h-2z"/>',
    shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    cube: '<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>',
    brush: '<path d="M18 3l3 3-9 9-3-3zM9 12l-4 4c-1 1-1 3-2 4 2 0 4 0 5-1l4-4"/>',
    eraser: '<path d="M20 20H9L4 15l10-10 6 6-7 7M7 12l6 6"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  }

  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }

  var hintEl = null, hintTimer = 0;
  function hint(text, ms) {
    if (!hintEl) { hintEl = el("div", { "class": "kit-hint hide", role: "status" }); document.body.appendChild(hintEl); }
    hintEl.innerHTML = text;
    requestAnimationFrame(function () { hintEl.classList.remove("hide"); });
    clearTimeout(hintTimer);
    if (ms !== 0) hintTimer = setTimeout(function () { hintEl.classList.add("hide"); }, ms || 3200);
    return { hide: function () { hintEl.classList.add("hide"); } };
  }

  function navigate(url) {
    var v = el("div", { "class": "kit-veil out" });
    document.body.appendChild(v);
    requestAnimationFrame(function () { requestAnimationFrame(function () { v.classList.remove("out"); }); });
    setTimeout(function () { location.href = url; }, 420);
  }

  function buildChrome() {
    if (cfg.chrome === "none") return;
    var slug = cfg.slug || "";
    var bar = el("nav", { "class": "kit-bar", "aria-label": "Site" });

    var left = el("div", { "class": "kit-pill" });
    left.appendChild(el("a", { "class": "kit-crumb", href: "/", title: "Adrián Muñoz Perera — CV" },
      '<span class="kit-mark">AM</span><span class="kit-crumb-label">Adrián Muñoz</span>'));
    left.appendChild(el("span", { "class": "kit-crumb-sep", "aria-hidden": "true" }, "/"));
    left.appendChild(el("a", { "class": "kit-crumb", href: "/gallery/" + (slug ? "#" + slug : ""), style: "padding-left:10px" }, "Lab"));
    if (cfg.title) {
      left.appendChild(el("span", { "class": "kit-crumb-sep", "aria-hidden": "true" }, "/"));
      left.appendChild(el("span", { "class": "kit-crumb-title" }, cfg.title));
    }
    bar.appendChild(left);

    var right = el("div", { "class": "kit-pill" });
    var tpl = document.getElementById("kit-info");
    if (tpl) {
      var drawer = el("aside", { "class": "kit-drawer", id: "kit-drawer", "aria-label": "About this project", "aria-hidden": "true" });
      drawer.appendChild(tpl.content ? tpl.content.cloneNode(true) : document.createRange().createContextualFragment(tpl.innerHTML));
      document.body.appendChild(drawer);
      var ib = el("button", { "class": "kit-icon-btn", type: "button", title: "About this project", "aria-controls": "kit-drawer", "aria-expanded": "false" }, icon("info"));
      var toggle = function (open) {
        open = open == null ? !drawer.classList.contains("open") : open;
        drawer.classList.toggle("open", open);
        drawer.setAttribute("aria-hidden", String(!open));
        ib.setAttribute("aria-expanded", String(open));
      };
      ib.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
      drawer.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
      KIT.toggleInfo = toggle;
      right.appendChild(ib);
    }
    if (cfg.repo) right.appendChild(el("a", { "class": "kit-icon-btn", href: cfg.repo, target: "_blank", rel: "noopener", title: "Source code" }, icon("github")));
    var tb = el("button", { "class": "kit-icon-btn", type: "button", title: "Toggle light / dark" }, icon(theme === "light" ? "moon" : "sun"));
    tb.addEventListener("click", function (e) { e.stopPropagation(); KIT.toggleTheme(); });
    KIT.themeBtn = tb;
    right.appendChild(tb);
    bar.appendChild(right);
    // keep pointer events on the bar from reaching canvases underneath
    ["pointerdown", "mousedown", "touchstart", "wheel"].forEach(function (t) {
      bar.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    });
    document.body.appendChild(bar);
  }

  var KIT = window.KIT = {
    get theme() { return theme; },
    setTheme: function (t) { setTheme(t, true); },
    toggleTheme: function () { setTheme(theme === "light" ? "dark" : "light", true); },
    onTheme: function (fn) { listeners.push(fn); },
    cssVar: function (name) { return getComputedStyle(root).getPropertyValue(name).trim(); },
    icon: icon,
    hint: hint,
    navigate: navigate,
    config: cfg
  };

  setTheme(theme, false);
  if (cfg.darkClass) [60, 400, 1200].forEach(function (ms) { setTimeout(function () { root.classList.toggle("dark", theme === "dark"); }, ms); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildChrome);
  else buildChrome();
})();
