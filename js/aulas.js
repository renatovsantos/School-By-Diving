/* Página de aulas: troca de nível, abertura das lições pelo endereço (#basic/simple-present),
   índice "In this lesson" e medidor de profundidade. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const LEVELS = ["basic", "intermediate", "advanced", "vocabulary"]; // "vocabulary" é um tema, separado dos níveis

  /* ---------- Medidor de profundidade e altura do cabeçalho ---------- */
  let ticking = false;
  function updateDepth() {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    const d = Math.round(p * 40) + " m";
    $("#pill-read").textContent = d;
    $("#gauge-read").textContent = d;
    $("#gauge-dot").style.top = "calc(1.1rem + (100% - 2.2rem) * " + p.toFixed(4) + ")";
  }
  function queueDepth() { if (!ticking) { ticking = true; requestAnimationFrame(updateDepth); } }
  function syncHeader() {
    document.documentElement.style.setProperty("--hh", $(".site-header").offsetHeight + "px");
    queueDepth();
  }
  window.addEventListener("scroll", queueDepth, { passive: true });
  window.addEventListener("resize", syncHeader);

  /* ---------- Índice de cada lição, montado a partir das partes ---------- */
  const narrow = window.matchMedia("(max-width: 900px)").matches;
  $$("[data-lesson]").forEach((lesson) => {
    const list = $("[data-toc] ol", lesson);
    if (!list) return;
    if (narrow) $("[data-toc]", lesson).open = false; // no celular o índice começa fechado
    $$(".part", lesson).forEach((part, i) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "#" + part.id;
      a.dataset.target = part.id;
      const n = document.createElement("span");
      n.textContent = String(i + 1).padStart(2, "0");
      a.append(n, document.createTextNode($("h3", part).textContent));
      li.append(a);
      list.append(li);
    });
  });

  /* Os links do índice rolam até a parte sem trocar o endereço, que guarda o nível e a lição. */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-target]");
    if (!a) return;
    e.preventDefault();
    const part = document.getElementById(a.dataset.target);
    if (!part) return;
    part.scrollIntoView({ block: "start" });
    part.setAttribute("tabindex", "-1");
    part.focus({ preventScroll: true });
    const toc = a.closest("details");
    if (toc && window.matchMedia("(max-width: 900px)").matches) toc.open = false;
  });

  /* Destaca no índice a parte que está na tela */
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        $$("a[data-target]").forEach((a) => a.classList.toggle("on", a.dataset.target === en.target.id));
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    $$(".part").forEach((p) => io.observe(p));
  }

  /* ---------- Nível e lição a partir do endereço ---------- */
  function parse() {
    const parts = decodeURIComponent(location.hash.replace(/^#/, "")).split("/");
    const level = LEVELS.indexOf(parts[0]) >= 0 ? parts[0] : "basic";
    const panel = $("[data-panel='" + level + "']");
    const lesson = parts[1] && $("[data-lesson='" + parts[1] + "']", panel) ? parts[1] : null;
    return { level, lesson };
  }

  function render(focus) {
    const { level, lesson } = parse();
    $$("[data-level]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.level === level)));
    $$("[data-panel]").forEach((p) => {
      const on = p.dataset.panel === level;
      p.hidden = !on;
      if (!on) return;
      $("[data-list]", p).hidden = !!lesson;
      $$("[data-lesson]", p).forEach((l) => { l.hidden = l.dataset.lesson !== lesson; });
    });
    if (lesson) {
      const art = $("[data-lesson='" + lesson + "']");
      window.scrollTo(0, art.getBoundingClientRect().top + window.scrollY - $(".site-header").offsetHeight - 16);
      if (focus) $("h2", art).focus({ preventScroll: true });
    }
    syncHeader();
  }

  $$("[data-level]").forEach((b) => b.addEventListener("click", () => {
    if (location.hash !== "#" + b.dataset.level) location.hash = b.dataset.level;
    else render();
  }));

  window.addEventListener("hashchange", () => {
    // Links do índice não chegam aqui (o clique é interceptado acima)
    render(true);
  });

  render(false);
})();
