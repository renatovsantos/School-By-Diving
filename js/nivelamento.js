/* Teste de nivelamento: monta as perguntas, corrige, mostra o resultado e gera o PDF.
   As perguntas ficam em js/nivelamento-perguntas.js (LEVELS e QUESTIONS). */
(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const LETTERS = ["A", "B", "C", "D"];
  const STORE_KEY = "sbd-placement-v1";
  const ZONES = { A1: "z-surface", A2: "z-surface", B1: "z-deep", B2: "z-deep", C1: "z-abyss", C2: "z-abyss" };
  const DESCRIPTIONS = {
    A1: "You can understand and use everyday expressions and very basic phrases: introducing yourself, talking about your routine and asking simple questions.",
    A2: "You can handle simple, everyday conversations: shopping, directions, past events and plans, using common sentences and expressions.",
    B1: "You can talk about experiences, give opinions and deal with most situations you are likely to meet while travelling or at work.",
    B2: "You can interact with fluency and spontaneity in meetings, interviews and debates, and understand the main ideas of complex texts.",
    C1: "You can express yourself fluently and precisely, build clear arguments and understand demanding texts, including implicit meaning.",
    C2: "You can understand virtually everything you read or hear and express yourself with near-native precision and nuance in any context."
  };
  const BEGINNER = "You are just starting out, which is a great place to begin. Your course will start at the surface, with level A1.";

  let student = "";
  let answers = new Array(QUESTIONS.length).fill(null);
  let pdfUrl = null;

  /* ---------- Armazenamento local (só conveniência; o teste funciona sem ele) ---------- */
  function save(extra) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(Object.assign({ student, answers }, extra || {}))); } catch (e) {}
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch (e) { return null; }
  }
  function clearStore() { try { localStorage.removeItem(STORE_KEY); } catch (e) {} }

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

  /* ---------- Etapas ---------- */
  function showStep(name) {
    $$("[data-step]").forEach((el) => { el.hidden = el.dataset.step !== name; });
    window.scrollTo(0, 0);
    syncHeader();
  }

  /* ---------- Montagem das perguntas ---------- */
  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v);
    });
    (children || []).forEach((c) => n.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
    return n;
  }

  function buildQuiz() {
    const host = $("#quiz-sections");
    host.textContent = "";
    let n = 0;
    LEVELS.forEach((lv, li) => {
      const items = QUESTIONS.map((q, i) => ({ q, i })).filter((x) => x.q.level === lv.code);
      const qs = el("div", { class: "qs" });
      items.forEach(({ q, i }) => {
        n += 1;
        const legendKids = [el("span", { class: "q-num", text: "Question " + n + " of " + QUESTIONS.length })];
        if (q.text) legendKids.push(el("p", { class: "q-text", text: q.text }));
        legendKids.push(el("span", { class: "q-prompt", text: q.prompt }));
        const opts = el("div", { class: "opts" });
        q.options.forEach((o, oi) => {
          const input = el("input", { type: "radio", name: "q" + i, value: String(oi) });
          if (answers[i] === oi) input.checked = true;
          opts.appendChild(el("label", { class: "opt" }, [input, el("span", { class: "letter", "aria-hidden": "true", text: LETTERS[oi] }), el("span", { text: o })]));
        });
        qs.appendChild(el("fieldset", { class: "q", id: "q-" + i, "data-q": String(i) }, [el("legend", {}, legendKids), opts]));
      });
      const head = el("div", { class: "level-head" }, [
        el("span", { class: "depth-n", text: lv.depth }),
        el("h2", { text: lv.name }),
        el("span", { class: "code", text: lv.code })
      ]);
      const sec = el("section", { class: "section " + ZONES[lv.code], "aria-label": "Level " + lv.code }, [el("div", { class: "wrap" }, [head, qs])]);
      if (li > 0 && ZONES[lv.code] === ZONES[LEVELS[li - 1].code]) sec.style.borderTop = "1px solid var(--line)";
      host.appendChild(sec);
    });
    updateProgress();
  }

  function updateProgress() {
    const done = answers.filter((a) => a !== null).length;
    $("#answered-count").textContent = done;
    $("#answered-bar").style.setProperty("--p", (done / QUESTIONS.length).toFixed(3));
  }

  $("#quiz-form").addEventListener("change", (e) => {
    const t = e.target;
    if (t.type !== "radio") return;
    const i = Number(t.name.slice(1));
    answers[i] = Number(t.value);
    const box = $("#q-" + i);
    if (box) box.classList.remove("q-missing");
    $("#quiz-error").hidden = true;
    updateProgress();
    save();
  });

  /* ---------- Correção ---------- */
  function grade() {
    const per = LEVELS.map((lv) => {
      const idx = QUESTIONS.map((q, i) => i).filter((i) => QUESTIONS[i].level === lv.code);
      const correct = idx.filter((i) => answers[i] === QUESTIONS[i].answer).length;
      return { code: lv.code, name: lv.name, depth: lv.depth, total: idx.length, correct, passed: correct > idx.length / 2 };
    });
    let reached = -1;
    for (let k = 0; k < per.length; k++) { if (per[k].passed) reached = k; else break; }
    const score = answers.reduce((s, a, i) => s + (a === QUESTIONS[i].answer ? 1 : 0), 0);
    const level = reached >= 0 ? LEVELS[reached] : LEVELS[0];
    return { per, reached, score, level, date: new Date() };
  }

  /* ---------- Resultado na página ---------- */
  function renderResult(r) {
    const lvl = r.level;
    $("#r-eyebrow").textContent = "Result for " + student + " · " + lvl.name + ", " + lvl.depth;
    $("#r-title").textContent = "Your level: " + lvl.code;
    $("#r-lead").textContent = r.reached >= 0 ? DESCRIPTIONS[lvl.code] : BEGINNER;
    $("#r-score").textContent = r.score;
    $("#r-date").textContent = "Taken on " + formatDate(r.date) + ". " + Math.round((r.score / QUESTIONS.length) * 100) + "% correct.";

    const list = $("#r-levels");
    list.textContent = "";
    r.per.forEach((p, k) => {
      const chip = el("span", { class: "chip " + (p.passed ? "ok" : "no"), text: p.passed ? "Passed" : "Not yet" });
      const h3 = el("h3", {}, [p.name + " ", el("span", { class: "code", text: p.code }), chip]);
      const bar = el("div", { class: "bar-track" }, [el("span")]);
      const li = el("li", { class: "level" + (k <= r.reached ? " is-reached" : "") }, [
        el("span", { class: "depth-n", text: p.depth }),
        el("div", {}, [h3, el("p", { class: "level-score", text: p.correct + " of " + p.total + " correct" }), bar])
      ]);
      li.style.setProperty("--d", String((p.correct / p.total) * 40));
      list.appendChild(li);
    });

    const rev = $("#r-review");
    rev.textContent = "";
    QUESTIONS.forEach((q, i) => {
      const ok = answers[i] === q.answer;
      const kids = [
        el("div", { class: "r-top" }, [
          el("span", { class: "q-num", text: "Question " + (i + 1) + " · " + q.level }),
          el("span", { class: "chip " + (ok ? "ok" : "no"), text: ok ? "Correct" : "Incorrect" })
        ])
      ];
      if (q.text) kids.push(el("p", { class: "r-a", text: "“" + q.text + "”" }));
      kids.push(el("p", { class: "r-q", text: q.prompt }));
      kids.push(el("p", { class: "r-a" }, ["Your answer: ", el("b", { text: answers[i] === null ? "(no answer)" : LETTERS[answers[i]] + ") " + q.options[answers[i]] })]));
      if (!ok) kids.push(el("p", { class: "r-a" }, ["Correct answer: ", el("b", { text: LETTERS[q.answer] + ") " + q.options[q.answer] })]));
      rev.appendChild(el("li", {}, kids));
    });

    makePdf(r);
  }

  function formatDate(d) {
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  }

  /* ---------- PDF ---------- */
  function pdfSafe(s) {
    return String(s).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/[–—]/g, "-").replace(/·/g, "-");
  }
  function slug(s) {
    return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "student";
  }

  function makePdf(r) {
    const link = $("#pdf-link");
    const status = $("#pdf-status");
    if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; }
    link.hidden = true;
    if (!window.jspdf || !window.jspdf.jsPDF) {
      status.textContent = "The PDF could not be created because the PDF tool did not load. Check your internet connection and reload the page: your answers are saved.";
      return;
    }
    try {
      const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
      const W = 210, M = 18, CW = W - M * 2, BOTTOM = 280;
      const INK = [10, 36, 51], MUTED = [70, 96, 108], TEAL = [11, 111, 130], ACCENT = [255, 106, 43], DEEP = [11, 58, 80], LINE = [191, 213, 214];
      let y = 0;

      function header() {
        doc.setFillColor(...DEEP); doc.rect(0, 0, W, 30, "F");
        doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(16);
        doc.text("School By Diving", M, 14);
        doc.setFont("helvetica", "normal"); doc.setFontSize(10);
        doc.text("English Placement Test - Result", M, 21);
        doc.setFillColor(...ACCENT); doc.rect(0, 30, W, 1.2, "F");
        y = 42;
      }
      function ensure(h) { if (y + h > BOTTOM) { doc.addPage(); header(); } }
      function para(text, size, color, style, gap) {
        doc.setFont("helvetica", style || "normal"); doc.setFontSize(size); doc.setTextColor(...color);
        const lines = doc.splitTextToSize(pdfSafe(text), CW);
        const lh = size * 0.42;
        lines.forEach((ln) => { ensure(lh); doc.text(ln, M, y); y += lh; });
        y += gap || 0;
      }

      header();

      // Dados do aluno e nível
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...MUTED);
      doc.text("STUDENT", M, y); doc.text("DATE", M + 110, y); y += 5;
      doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...INK);
      doc.text(doc.splitTextToSize(pdfSafe(student), 105)[0], M, y);
      doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.text(formatDate(r.date), M + 110, y);
      y += 10;

      doc.setDrawColor(...LINE); doc.setFillColor(248, 252, 251); doc.roundedRect(M, y, CW, 30, 3, 3, "FD");
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...MUTED);
      doc.text("ESTIMATED LEVEL", M + 6, y + 8); doc.text("SCORE", M + 120, y + 8);
      doc.setFont("helvetica", "bold"); doc.setFontSize(22); doc.setTextColor(...TEAL);
      doc.text(r.level.code, M + 6, y + 21);
      doc.setFontSize(13); doc.setTextColor(...INK); doc.text(pdfSafe(r.level.name) + " (" + r.level.depth + ")", M + 24, y + 21);
      doc.setFontSize(22); doc.setTextColor(...ACCENT); doc.text(r.score + "/" + QUESTIONS.length, M + 120, y + 21);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...MUTED);
      doc.text(Math.round((r.score / QUESTIONS.length) * 100) + "% correct", M + 148, y + 21);
      y += 38;

      para(r.reached >= 0 ? DESCRIPTIONS[r.level.code] : BEGINNER, 11, INK, "normal", 6);

      // Tabela por nível
      para("Results by level", 13, INK, "bold", 2);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...MUTED);
      doc.text("LEVEL", M, y); doc.text("DEPTH", M + 70, y); doc.text("CORRECT", M + 100, y); doc.text("STATUS", M + 135, y);
      y += 2; doc.setDrawColor(...LINE); doc.line(M, y, M + CW, y); y += 5.5;
      r.per.forEach((p) => {
        ensure(8);
        doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...INK);
        doc.text(p.code, M, y);
        doc.setFont("helvetica", "normal"); doc.text(pdfSafe(p.name), M + 10, y);
        doc.text(p.depth, M + 70, y);
        doc.text(p.correct + " of " + p.total, M + 100, y);
        doc.setTextColor(...(p.passed ? TEAL : ACCENT)); doc.setFont("helvetica", "bold");
        doc.text(p.passed ? "Passed" : "Not yet", M + 135, y);
        y += 2.5; doc.line(M, y, M + CW, y); y += 5.5;
      });
      y += 4;

      // Revisão das respostas
      para("Answer review", 13, INK, "bold", 3);
      QUESTIONS.forEach((q, i) => {
        const ok = answers[i] === q.answer;
        ensure(22);
        doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...(ok ? TEAL : ACCENT));
        doc.text("Question " + (i + 1) + " - " + q.level + " - " + (ok ? "Correct" : "Incorrect"), M, y); y += 4.5;
        if (q.text) para('"' + q.text + '"', 9.5, MUTED, "italic", 0.5);
        para(q.prompt, 10.5, INK, "bold", 0.5);
        para("Your answer: " + (answers[i] === null ? "(no answer)" : LETTERS[answers[i]] + ") " + q.options[answers[i]]), 10, INK, "normal", 0);
        if (!ok) para("Correct answer: " + LETTERS[q.answer] + ") " + q.options[q.answer], 10, MUTED, "normal", 0);
        y += 4;
      });

      // Rodapé com numeração
      const pages = doc.getNumberOfPages();
      for (let pg = 1; pg <= pages; pg++) {
        doc.setPage(pg);
        doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUTED);
        doc.text("This result is an estimate for class placement. School By Diving - English online, live classes from A1 to C2.", M, 290);
        doc.text(pg + "/" + pages, W - M, 290, { align: "right" });
      }

      const blob = doc.output("blob");
      pdfUrl = URL.createObjectURL(blob);
      link.href = pdfUrl;
      link.download = "placement-test-" + slug(student) + ".pdf";
      link.hidden = false;
      status.textContent = "Your PDF is ready to download.";
    } catch (err) {
      status.textContent = "Sorry, the PDF could not be created. Please reload the page and try again.";
    }
  }

  /* ---------- Fluxo ---------- */
  $("#start-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("#aluno").value.trim().replace(/\s+/g, " ");
    const err = $("#start-error");
    if (name.length < 2) { err.textContent = "Please enter your name to start."; err.hidden = false; $("#aluno").focus(); return; }
    err.hidden = true;
    if (name !== student) answers = new Array(QUESTIONS.length).fill(null);
    student = name;
    save();
    buildQuiz();
    showStep("quiz");
  });

  $("#quiz-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const missing = answers.map((a, i) => (a === null ? i : -1)).filter((i) => i >= 0);
    $$(".q").forEach((q) => q.classList.toggle("q-missing", missing.indexOf(Number(q.dataset.q)) >= 0));
    const err = $("#quiz-error");
    if (missing.length) {
      err.textContent = (missing.length === 1 ? "Question " : "Questions ") + missing.map((i) => i + 1).join(", ") + (missing.length === 1 ? " is" : " are") + " still unanswered.";
      err.hidden = false;
      const first = $("#q-" + missing[0]);
      first.scrollIntoView({ block: "start" });
      const inp = first.querySelector("input");
      if (inp) inp.focus({ preventScroll: true });
      return;
    }
    err.hidden = true;
    const r = grade();
    save({ finished: r.date.toISOString() });
    showStep("result");
    renderResult(r);
    $("#r-title").focus({ preventScroll: true });
  });

  $("#restart-btn").addEventListener("click", () => {
    answers = new Array(QUESTIONS.length).fill(null);
    clearStore();
    save();
    if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; }
    $("#aluno").value = student;
    showStep("intro");
    $("#aluno").focus();
  });

  /* ---------- Início: retoma um teste em andamento ou concluído ---------- */
  const saved = load();
  if (saved && typeof saved.student === "string" && Array.isArray(saved.answers) && saved.answers.length === QUESTIONS.length) {
    student = saved.student;
    answers = saved.answers.map((a) => (typeof a === "number" && a >= 0 && a <= 3 ? a : null));
    $("#aluno").value = student;
    if (saved.finished && answers.every((a) => a !== null)) {
      const r = grade();
      r.date = new Date(saved.finished);
      showStep("result");
      renderResult(r);
    } else if (student && answers.some((a) => a !== null)) {
      buildQuiz();
      showStep("quiz");
    } else {
      showStep("intro");
    }
  } else {
    showStep("intro");
  }
  updateDepth();
})();
