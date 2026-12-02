// Renders the CV from /cv.json. One data file drives this page, the PDF (print stylesheet) and the Lab gallery.
const SITE = "https://pereradrian.github.io";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ext = (url) => /^https?:/.test(url) ? ' target="_blank" rel="noopener"' : "";
const abs = (url) => /^https?:/.test(url) ? url : SITE + (url.startsWith("/") ? url : "/" + url);
const pretty = (url) => abs(url).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const icon = (n) => window.KIT.icon(n);

function hero(cv) {
  const [first, ...rest] = cv.name.split(" ");
  const links = cv.links.map((l) => `<a href="${esc(l.url)}"${ext(l.url)}>${icon(l.type)}<span>${esc(l.label)}</span></a>`).join("");
  return `
    <div class="hero-text">
      <div class="hero-eyebrow kit-eyebrow"><span class="dot"></span>${esc(cv.location)}</div>
      <h1>${esc(first)} <span class="last">${esc(rest.join(" "))}</span></h1>
      <p class="hero-headline">${esc(cv.headline)}</p>
      <p class="hero-sub">${esc(cv.subheadline)}</p>
      <p class="hero-summary">${esc(cv.summary)}</p>
      <div class="hero-links">${links}</div>
    </div>
    <figure class="hero-photo" style="margin:0">
      <img src="${esc(cv.photo)}" alt="${esc(cv.name)}" width="520" height="520" data-fallback="${esc(cv.avatar)}">
      <figcaption class="hero-photo-cap">Madrid · ${new Date().getFullYear()}</figcaption>
    </figure>`;
}

const R = {
  experience: (cv) => `<div class="timeline">${cv.experience.map((e) => `
    <article class="item reveal ${e.end === "Present" ? "" : "is-past"}">
      <div class="item-top"><h3>${esc(e.role)}</h3><span class="when">${esc(e.start)} — ${esc(e.end)}</span></div>
      <div class="org"><a href="${esc(e.orgUrl)}"${ext(e.orgUrl)}>${esc(e.org)}</a> · ${esc(e.place)}</div>
      ${e.summary ? `<p>${esc(e.summary)}</p>` : ""}
      ${e.bullets?.length ? `<ul>${e.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
    </article>`).join("")}</div>`,

  education: (cv) => cv.education.map((e) => `
    <article class="item reveal">
      <div class="item-top"><h3>${esc(e.degree)}${e.note ? ` <span class="muted" style="font-weight:400;font-size:14px">· ${esc(e.note)}</span>` : ""}</h3><span class="when">${esc(e.start)} — ${esc(e.end)}</span></div>
      <div class="org">${esc(e.org)}</div>
      ${e.detail ? `<p class="muted">${esc(e.detail)}</p>` : ""}
    </article>`).join(""),

  publications: (cv) => cv.publications.map((p) => `
    <article class="item pub reveal">
      <div>
        <div class="item-top"><h3>${p.url ? `<a href="${esc(p.url)}"${ext(p.url)}>${esc(p.title)}</a>` : esc(p.title)}</h3><span class="when">${esc(p.date)}</span></div>
        <div class="org">${esc(p.venue)}</div>
        ${p.mentor ? `<div class="mentor">Supervised by <a href="${esc(p.mentor.url)}"${ext(p.mentor.url)}>${esc(p.mentor.name)}</a></div>` : ""}
        <p class="pub-abstract" style="margin-top:8px">${esc(p.abstract)}</p>
        ${p.links?.length ? `<div class="pub-links">${p.links.map((l) => `<a href="${esc(l.url)}"${ext(l.url)}>${esc(l.label)} ↗</a>`).join("")}</div>` : ""}
      </div>
      ${p.image ? `<div class="pub-fig"><img src="${esc(p.image)}" alt="" loading="lazy"></div>` : ""}
    </article>`).join(""),

  projects: (cv) => `<div class="proj-grid">${cv.projects.filter((p) => p.cv !== false).map((p) => {
    const extra = (p.links || []).filter((l) => l.url !== p.url);
    return `
    <div class="proj reveal" style="--p-accent:${esc(p.accent)}">
      <a class="proj-main" href="${esc(p.url)}"${ext(p.url)}>
        <div class="proj-top"><b>${esc(p.title)}</b><span class="cat">${esc(p.category)}</span></div>
        <p>${esc(p.tagline)}. <span class="no-print">${esc(p.description)}</span></p>
        <span class="url">${esc(pretty(p.url))}</span>
      </a>
      ${extra.length ? `<div class="proj-links no-print">${extra.map((l) => `<a href="${esc(l.url)}"${ext(l.url)}>${esc(l.label)} ↗</a>`).join("")}</div>${extra.filter((l) => /^https?:/.test(l.url)).map((l) => `<span class="url print-only">${esc(l.label)}: ${esc(pretty(l.url))}</span>`).join("")}` : ""}
    </div>`; }).join("")}</div>
    <p class="print-only print-more">Interactive experiments: pereradrian.github.io/gallery</p>`,

  skills: (cv) => `
    <div class="skill-areas reveal">${cv.skills.areas.map((a) => `<div><h3>${esc(a.name)}</h3><ul>${a.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}</div>
    <div class="tags reveal">${cv.skills.tools.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
    <p class="soft reveal">Also: ${cv.skills.soft.map(esc).join(" · ")}</p>`,

  certifications: (cv) => `<div class="compact certs">${(cv.certifications || []).map((c) => `
    <article class="item reveal"><div class="item-top"><h3>${esc(c.title)}</h3>${c.note ? `<span class="when">${esc(c.note)}</span>` : ""}</div></article>`).join("")}</div>`,

  courses: (cv) => `<div class="compact">${cv.courses.map((c) => `
    <article class="item reveal">
      <div class="item-top"><h3>${esc(c.title)}</h3><span class="when">${esc(c.date)} · ~${c.hours} h</span></div>
      <div class="org">${esc(c.org)}</div>
      <p class="muted">${esc(c.detail)}</p>
    </article>`).join("")}</div>`,

  achievements: (cv) => `<div class="compact">${cv.achievements.map((a) => `
    <article class="item reveal">
      <div class="item-top"><h3>${esc(a.title)}</h3><span class="when">${esc(a.date)}</span></div>
      <div class="org">${esc(a.org)}</div>
    </article>`).join("")}</div>`,

  languages: (cv) => cv.languages.map((l) => `<div class="lang reveal">${esc(l.name)}<span>${esc(l.level)}</span></div>`).join(""),
};

function labCards(cv) {
  return cv.projects.filter((p) => p.featured).slice(0, 4).map((p) => `
    <a class="lab-card" href="${esc(p.url)}" style="--card-accent:${esc(p.accent)}">
      <div class="lab-card-fallback"></div>
      <img src="/assets/thumbs/${esc(p.slug)}.jpg" alt="" loading="lazy" onerror="this.remove()">
      <div class="lab-card-label"><b>${esc(p.title)}</b><span>${esc(p.tagline)}</span></div>
    </a>`).join("");
}

// Ambient flow-field for the Lab band (cheap 2-D canvas, paused when off-screen).
function labBackground(canvas, accents) {
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, dpr = 1, visible = false, t = 0;
  const N = 420;
  const pts = Array.from({ length: N }, (_, i) => ({ x: Math.random(), y: Math.random(), c: accents[i % accents.length], a: Math.random() }));
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#07090c"; ctx.fillRect(0, 0, w, h);
  };
  const field = (x, y) => Math.sin(x * 3.1 + t * .3) * Math.cos(y * 2.7 - t * .2) * 2.4 + Math.sin((x + y) * 1.3 + t * .1);
  const step = () => {
    if (!visible) return;
    t += .008;
    ctx.fillStyle = "rgba(7,9,12,0.06)";
    ctx.fillRect(0, 0, w, h);
    for (const p of pts) {
      const ang = field(p.x * 2, p.y * 2);
      const nx = p.x + Math.cos(ang) * .0016 * (h / w), ny = p.y + Math.sin(ang) * .0016;
      ctx.strokeStyle = p.c; ctx.globalAlpha = .35 + .35 * p.a; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(nx * w, ny * h); ctx.stroke();
      p.x = nx; p.y = ny;
      if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 || Math.random() < .003) { p.x = Math.random(); p.y = Math.random(); }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(step);
  };
  resize();
  addEventListener("resize", resize);
  if (reduce) return;
  new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) requestAnimationFrame(step); }).observe(canvas);
}

async function main() {
  const cv = await fetch("/cv.json", { cache: "no-cache" }).then((r) => r.json());
  document.getElementById("hero").innerHTML = hero(cv);
  for (const node of document.querySelectorAll("[data-render]")) node.innerHTML = R[node.dataset.render](cv);
  document.getElementById("lab-cards").innerHTML = labCards(cv);
  document.getElementById("year").textContent = new Date().getFullYear();

  const img = document.querySelector(".hero-photo img");
  const fallback = () => { img.onerror = null; img.src = img.dataset.fallback; img.parentElement.classList.add("is-avatar"); };
  img.onerror = fallback;
  if (img.complete && img.naturalWidth === 0) fallback();

  labBackground(document.querySelector(".lab-bg"), cv.projects.filter((p) => p.featured).map((p) => p.accent));

  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((n) => io.observe(n));

  const links = [...document.querySelectorAll(".cv-nav a")];
  const spy = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
  }), { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll(".cv-section[id]").forEach((s) => spy.observe(s));

  document.getElementById("main").removeAttribute("aria-busy");
  if (new URLSearchParams(location.search).has("pdf")) {
    // building the downloadable PDF: absolute links to the live site, proper title
    document.title = "Adrián Muñoz Perera — CV";
    document.querySelectorAll("a[href]").forEach((a) => { const h = a.getAttribute("href"); if (!/^(https?:|mailto:|#)/.test(h)) a.setAttribute("href", abs(h)); });
    document.documentElement.setAttribute("data-pdf", "ready");
  }
}

// Chrome: icons, theme button, PDF button.
document.querySelectorAll("[data-icon]").forEach((b) => b.insertAdjacentHTML("afterbegin", icon(b.dataset.icon)));
const themeBtn = document.getElementById("theme-btn");
const paintTheme = (t) => { themeBtn.innerHTML = icon(t === "light" ? "moon" : "sun"); };
paintTheme(window.KIT.theme);
window.KIT.onTheme(paintTheme);
themeBtn.addEventListener("click", () => window.KIT.toggleTheme());

addEventListener("beforeprint", () => document.querySelectorAll(".reveal").forEach((n) => n.classList.add("in")));

main().catch((err) => {
  console.error(err);
  document.getElementById("hero").innerHTML = `<p>Could not load <a href="/cv.json">cv.json</a>.</p>`;
});
