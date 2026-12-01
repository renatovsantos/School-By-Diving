/* Área do aluno e painel da escola (Firebase Authentication + Firestore).
   - Quem tem documento em admins/{uid} vê o painel: cadastra alunos e agenda aulas.
   - Quem tem documento ativo em students/{uid} vê as próprias aulas.
   As permissões de verdade ficam em firestore.rules; esta página só mostra o que o banco libera. */
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, initializeAuth, inMemoryPersistence, connectAuthEmulator, onAuthStateChanged,
  signInWithEmailAndPassword, signOut, sendPasswordResetEmail, createUserWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  collection, query, where, orderBy, limit, writeBatch, serverTimestamp, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const LEVELS = { basic: "Basic (A1–A2)", intermediate: "Intermediate (B1–B2)", advanced: "Advanced (C1–C2)" };
/* Frequência: um documento por aluno e por aula em attendance/{aula}_{aluno},
   para que, numa turma, um aluno não veja a presença dos colegas. */
const ATT = { present: "Presente", absent: "Falta", excused: "Falta justificada" };

/* Resumo de frequência a partir de uma lista de registros { status } */
function freq(records) {
  const n = { present: 0, absent: 0, excused: 0 };
  records.forEach((r) => { if (n[r.status] != null) n[r.status]++; });
  const total = n.present + n.absent + n.excused;
  return Object.assign(n, { total, pct: total ? Math.round((n.present / total) * 100) : null });
}
function freqText(f) {
  if (!f.total) return "Nenhuma aula finalizada ainda";
  let t = "Presença em " + f.present + " de " + f.total + (f.total === 1 ? " aula" : " aulas") + " (" + f.pct + "%)";
  if (f.excused) t += " · " + f.excused + (f.excused === 1 ? " falta justificada" : " faltas justificadas");
  return t;
}

/* ---------- Telas ---------- */
function view(name) {
  $$("[data-view]").forEach((v) => { v.hidden = v.dataset.view !== name; });
  window.scrollTo(0, 0);
}
function msg(id, text) {
  const n = $(id);
  n.textContent = text || "";
  n.hidden = !text;
}
function el(tag, attrs, children) {
  const n = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  });
  (children || []).forEach((c) => c != null && n.append(c));
  return n;
}

/* ---------- Firebase ---------- */
// Testes locais: abra area.html?emu em localhost com o Firebase Emulator rodando.
const EMU = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("emu");
const config = EMU ? { apiKey: "demo-key", authDomain: "localhost", projectId: "demo-sbd" } : firebaseConfig;

if (!EMU && (!config.apiKey || config.apiKey.includes("COLE_AQUI"))) {
  view("setup");
  throw new Error("Firebase não configurado: preencha js/firebase-config.js");
}

const app = initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);
auth.languageCode = "pt-BR";
if (EMU) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8085);
}

/* ---------- Datas ---------- */
const fmtDay = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function toLocalInput(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}
function endOf(c) { return new Date(c.start.getTime() + (c.durationMin || 60) * 60000); }

/* Só aceita links http(s), inclusive relativos ao site (ex.: aulas.html#basic/simple-present). */
function safeUrl(v) {
  if (!v) return "";
  try {
    const u = new URL(v, location.href);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch (e) { return ""; }
}

function readClass(snap) {
  const d = snap.data();
  return Object.assign({ id: snap.id }, d, { start: d.start.toDate() });
}

/* Lista de aulas agrupada por dia. `actions(c)` devolve os botões de cada aula. */
function renderClasses(list, classes, opts) {
  list.replaceChildren();
  if (!classes.length) {
    list.append(el("li", { class: "empty", text: opts.empty }));
    return;
  }
  let lastDay = "";
  classes.forEach((c) => {
    const day = fmtDay.format(c.start);
    if (day !== lastDay) { list.append(el("li", { class: "day", text: day })); lastDay = day; }
    const canceled = c.status === "canceled";
    const done = c.status === "done";
    const details = [];
    if (opts.names) {
      const names = (c.studentIds || []).map((id) => opts.names(id));
      details.push(el("p", { text: names.length ? names.join(", ") : "Nenhum aluno" }));
    }
    if (opts.names && done && c.attendanceSummary) {
      const s = c.attendanceSummary;
      details.push(el("p", { class: "att-sum", text: s.present + (s.present === 1 ? " presente" : " presentes") + " · " + s.absent + (s.absent === 1 ? " falta" : " faltas") + (s.excused ? " · " + s.excused + " justificada" + (s.excused === 1 ? "" : "s") : "") }));
    }
    if (c.notes) details.push(el("p", { text: c.notes }));
    if (done && c.summary) details.push(el("p", { class: "summary" }, [el("b", { text: "Resumo: " }), document.createTextNode(c.summary)]));
    let badge = null;
    if (canceled) badge = el("span", { class: "badge", text: "Cancelada" });
    else if (opts.badge) badge = opts.badge(c);
    else if (done) badge = el("span", { class: "badge badge-done", text: "Finalizada" });
    list.append(el("li", { class: "cls" + (canceled ? " is-canceled" : "") + (done ? " is-done" : "") }, [
      el("div", { class: "cls-time" }, [
        el("b", { text: fmtTime.format(c.start) }),
        el("small", { text: "até " + fmtTime.format(endOf(c)) })
      ]),
      el("div", { class: "cls-main" }, [
        el("h3", {}, [document.createTextNode(c.title || "Aula"), badge])
      ].concat(details)),
      el("div", { class: "cls-actions" }, opts.actions(c))
    ]));
  });
}

/* ================================================================
   LOGIN
   ================================================================ */
let forgotMode = false;
function setForgot(on) {
  forgotMode = on;
  $("[data-pass-field]").hidden = on;
  $("#login-pass").required = !on;
  $("#login-title").textContent = on ? "Criar ou trocar senha" : "Entrar";
  $("#login-sub").textContent = on
    ? "Digite seu e-mail. Vamos enviar um link para você criar uma nova senha."
    : "Use o e-mail cadastrado na escola.";
  $("#login-submit").textContent = on ? "Enviar link" : "Entrar";
  $("#forgot-toggle").textContent = on ? "Voltar para o login" : "Esqueci minha senha";
  msg("#login-error"); msg("#login-ok");
}
$("#forgot-toggle").addEventListener("click", () => setForgot(!forgotMode));

const AUTH_ERRORS = {
  "auth/invalid-credential": "E-mail ou senha incorretos.",
  "auth/invalid-login-credentials": "E-mail ou senha incorretos.",
  "auth/wrong-password": "E-mail ou senha incorretos.",
  "auth/user-not-found": "E-mail ou senha incorretos.",
  "auth/invalid-email": "Esse e-mail não parece válido.",
  "auth/user-disabled": "Essa conta foi desativada. Fale com a escola.",
  "auth/too-many-requests": "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
  "auth/network-request-failed": "Sem conexão. Verifique sua internet e tente de novo."
};
const authError = (e) => AUTH_ERRORS[e && e.code] || "Não foi possível concluir. Tente de novo.";

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  msg("#login-error"); msg("#login-ok");
  const email = $("#login-email").value.trim();
  const pass = $("#login-pass").value;
  if (!email || (!forgotMode && !pass)) { msg("#login-error", forgotMode ? "Digite seu e-mail." : "Digite seu e-mail e sua senha."); return; }
  const btn = $("#login-submit");
  btn.disabled = true;
  try {
    if (forgotMode) {
      await sendPasswordResetEmail(auth, email);
      msg("#login-ok", "Se esse e-mail estiver cadastrado, você vai receber o link em alguns minutos. Confira também o spam.");
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
    }
  } catch (err) {
    // No modo "esqueci a senha", não revela se o e-mail existe.
    if (forgotMode && err.code === "auth/user-not-found") msg("#login-ok", "Se esse e-mail estiver cadastrado, você vai receber o link em alguns minutos. Confira também o spam.");
    else msg("#login-error", authError(err));
  } finally {
    btn.disabled = false;
  }
});

$("#logout").addEventListener("click", () => signOut(auth));

/* ---------- Quem entrou? ---------- */
onAuthStateChanged(auth, async (user) => {
  $("#who").hidden = !user;
  $("#logout").hidden = !user;
  if (!user) { setForgot(false); view("login"); return; }
  $("#who").textContent = user.email;
  view("loading");
  try {
    const admin = await getDoc(doc(db, "admins", user.uid));
    if (admin.exists()) { await startAdmin(user); return; }
    const stu = await getDoc(doc(db, "students", user.uid));
    if (stu.exists() && stu.data().active) { await startStudent(user, stu.data()); return; }
    view("noaccess");
  } catch (err) {
    console.error(err);
    view("noaccess");
  }
});

/* ================================================================
   ALUNO
   ================================================================ */
async function startStudent(user, me) {
  $("#st-hello").textContent = "Olá, " + (me.name || "").split(" ")[0] + "!";
  $("#st-level").textContent = "Nível " + (LEVELS[me.level] || "");
  $("#st-lessons").href = "aulas.html#" + (LEVELS[me.level] ? me.level : "basic");
  view("student");

  const [snap, attSnap] = await Promise.all([
    getDocs(query(collection(db, "classes"), where("studentIds", "array-contains", user.uid))),
    // Se as regras novas ainda não foram publicadas, a página funciona sem a frequência.
    getDocs(query(collection(db, "attendance"), where("studentId", "==", user.uid)))
      .catch((err) => { console.error(err); return { docs: [] }; })
  ]);
  const all = snap.docs.map(readClass).sort((a, b) => a.start - b.start);
  const mine = {};
  attSnap.docs.forEach((d) => { mine[d.data().classId] = d.data().status; });
  $("#st-freq").textContent = freqText(freq(attSnap.docs.map((d) => d.data())));

  const today = startOfToday();
  const next = all.filter((c) => c.start >= today);
  const past = all.filter((c) => c.start < today).reverse();
  // Na aula finalizada, o aluno vê a própria presença no lugar de "Finalizada".
  const badge = (c) => {
    const st = c.status === "done" && mine[c.id];
    return st ? el("span", { class: "badge badge-" + st, text: ATT[st] }) : null;
  };

  const now = new Date();
  renderClasses($("#st-next"), next, {
    empty: "Nenhuma aula agendada por enquanto.",
    badge,
    actions: (c) => {
      const out = [];
      const meet = safeUrl(c.meetLink);
      const lesson = safeUrl(c.lessonLink);
      if (meet && c.status !== "canceled" && endOf(c) > now) out.push(el("a", { class: "btn btn-sm", href: meet, target: "_blank", rel: "noopener", text: "Entrar na aula" }));
      if (lesson) out.push(el("a", { class: "btn btn-ghost btn-sm", href: lesson, text: "Ver lição" }));
      return out;
    }
  });
  renderClasses($("#st-past"), past, {
    empty: "Suas aulas concluídas vão aparecer aqui.",
    badge,
    actions: (c) => {
      const lesson = safeUrl(c.lessonLink);
      return lesson ? [el("a", { class: "btn btn-ghost btn-sm", href: lesson, text: "Rever lição" })] : [];
    }
  });
}

$("#st-password").addEventListener("click", async () => {
  try {
    await sendPasswordResetEmail(auth, auth.currentUser.email);
    $("#st-status").textContent = "Enviamos um link para " + auth.currentUser.email + " para você criar uma nova senha.";
  } catch (err) {
    $("#st-status").textContent = authError(err);
  }
});

/* ================================================================
   PAINEL DA ESCOLA
   ================================================================ */
let students = [];          // [{ id, name, email, level, active }]
let when = "next";          // "next" | "past"
let editing = null;         // aula em edição, ou null para nova
let attendance = [];        // [{ id, classId, studentId, status, start: Date, title }]

const nameOf = (id) => { const s = students.find((x) => x.id === id); return s ? s.name : "(aluno removido)"; };

async function startAdmin() {
  view("admin");
  // Alunos antes das aulas: a lista de aulas usa os nomes e o filtro por aluno.
  await Promise.all([loadAttendance(), loadStudents()]);
  await loadClasses();
}

async function loadAttendance() {
  // Se as regras novas ainda não foram publicadas, o painel funciona sem a frequência.
  const snap = await getDocs(collection(db, "attendance")).catch((err) => { console.error(err); return { docs: [] }; });
  attendance = snap.docs.map((d) => Object.assign({ id: d.id }, d.data(), { start: d.data().start.toDate() }));
}

/* ---------- Abas ---------- */
$$("[data-tab]").forEach((b) => b.addEventListener("click", () => {
  $$("[data-tab]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  $$("[data-tabpanel]").forEach((p) => { p.hidden = p.dataset.tabpanel !== b.dataset.tab; });
}));

/* ---------- Teste de nivelamento (aba só do painel da escola) ---------- */
const testUrl = new URL("nivelamento.html", location.href).href;
$("#test-link").value = testUrl;
$("#test-whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(
  "Olá! Este é o teste de nivelamento de inglês da School By Diving. São 20 questões, cerca de 15 minutos. " +
  "Ao terminar, baixe o PDF do resultado e envie para a escola: " + testUrl);
$("#test-link").addEventListener("focus", (e) => e.target.select());
$("#test-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(testUrl);
    $("#test-status").textContent = "Link copiado. Agora é só colar na conversa.";
  } catch (err) {
    $("#test-link").select();
    $("#test-status").textContent = "Não foi possível copiar sozinho. O link está selecionado: use Ctrl + C.";
  }
});
$$("[data-when]").forEach((b) => b.addEventListener("click", () => {
  when = b.dataset.when;
  $$("[data-when]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  loadClasses();
}));

/* ---------- Filtro de aulas por aluno ---------- */
const filterSel = $("#filter-student");
function fillFilter() {
  const cur = filterSel.value;
  filterSel.replaceChildren(el("option", { value: "", text: "Todos os alunos" }));
  students.forEach((s) => filterSel.append(el("option", { value: s.id, text: s.name + (s.active ? "" : " (inativo)") })));
  filterSel.value = students.some((s) => s.id === cur) ? cur : "";
}
filterSel.addEventListener("change", loadClasses);

/* Abre a aba Aulas já filtrada por um aluno (botão "Aulas" na lista de alunos). */
function showClassesOf(id) {
  filterSel.value = id;
  $("[data-tab=classes]").click();
  loadClasses();
}

/* ---------- Alunos ---------- */
async function loadStudents() {
  const snap = await getDocs(collection(db, "students"));
  students = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
  $("#count-students").textContent = students.filter((s) => s.active).length + " ativos";
  fillFilter();
  renderStudents();
}

function renderStudents() {
  const q = $("#s-search").value.trim().toLowerCase();
  const list = $("#adm-students");
  list.replaceChildren();
  const shown = students.filter((s) => !q || (s.name + " " + s.email).toLowerCase().includes(q));
  if (!shown.length) {
    list.append(el("li", { class: "empty", text: students.length ? "Nenhum aluno encontrado." : "Nenhum aluno cadastrado ainda." }));
    return;
  }
  shown.forEach((s) => {
    const level = el("select", { "aria-label": "Nível de " + s.name, onchange: async (e) => {
      await updateDoc(doc(db, "students", s.id), { level: e.target.value });
      s.level = e.target.value;
    } }, Object.entries(LEVELS).map(([v, t]) => el("option", { value: v, text: t, selected: s.level === v })));
    const f = freq(attendance.filter((a) => a.studentId === s.id));
    list.append(el("li", { class: "stu" + (s.active ? "" : " is-off") }, [
      el("div", { class: "stu-id" }, [
        el("b", {}, [document.createTextNode(s.name), s.active ? null : el("span", { class: "badge", text: "Inativo" })]),
        el("span", { text: s.email }),
        el("span", { class: "stu-freq" + (f.total && f.pct < 75 ? " is-low" : ""), text: freqText(f) })
      ]),
      el("div", { class: "stu-ctl" }, [
        level,
        el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Aulas", onclick: () => showClassesOf(s.id) }),
        el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Frequência", onclick: () => openHistory(s) }),
        el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Reenviar senha", onclick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try { await sendPasswordResetEmail(auth, s.email); b.textContent = "E-mail enviado"; }
          catch (err) { b.textContent = "Falhou"; b.disabled = false; }
        } }),
        el("button", { class: "btn btn-ghost btn-sm", type: "button", text: s.active ? "Desativar" : "Reativar", onclick: async () => {
          if (s.active && !confirm("Desativar " + s.name + "? O acesso às aulas fica bloqueado, mas o cadastro e o histórico ficam guardados.")) return;
          await updateDoc(doc(db, "students", s.id), { active: !s.active });
          await loadStudents();
        } })
      ])
    ]));
  });
}
$("#s-search").addEventListener("input", renderStudents);

function randomPassword() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => n.toString(36).padStart(2, "0")).join("") + "A!9";
}

/* Cria a conta do aluno numa instância separada do Firebase, para a sessão da escola não ser trocada.
   A senha aleatória nunca é mostrada: o aluno cria a própria pelo e-mail de redefinição. */
$("#student-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  msg("#student-error"); msg("#student-ok");
  const name = $("#s-name").value.trim();
  const email = $("#s-email").value.trim().toLowerCase();
  const level = $("#s-level").value;
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg("#student-error", "Preencha o nome e um e-mail válido."); return; }
  const btn = $("#student-form button[type=submit]");
  btn.disabled = true;
  let second = null;
  try {
    second = initializeApp(config, "cadastro-" + Date.now());
    const secondAuth = initializeAuth(second, { persistence: inMemoryPersistence });
    if (EMU) connectAuthEmulator(secondAuth, "http://127.0.0.1:9099", { disableWarnings: true });
    const cred = await createUserWithEmailAndPassword(secondAuth, email, randomPassword());
    await signOut(secondAuth);
    await setDoc(doc(db, "students", cred.user.uid), { name, email, level, active: true, createdAt: serverTimestamp() });
    await sendPasswordResetEmail(auth, email);
    msg("#student-ok", "Cadastro de " + name + " feito. Enviamos para " + email + " o link para criar a senha.");
    $("#student-form").reset();
    await loadStudents();
  } catch (err) {
    console.error(err);
    msg("#student-error", err.code === "auth/email-already-in-use"
      ? "Esse e-mail já tem conta. Se for um aluno desativado, use \"Reativar\" na lista."
      : authError(err));
  } finally {
    if (second) deleteApp(second).catch(() => {});
    btn.disabled = false;
  }
});

/* ---------- Aulas ---------- */
async function loadClasses() {
  const ref = collection(db, "classes");
  const todayDate = startOfToday();
  const today = Timestamp.fromDate(todayDate);
  const sid = filterSel.value;
  let classes;
  if (sid) {
    // Um aluno: todas as aulas dele (sem limite), separadas por período aqui mesmo.
    const snap = await getDocs(query(ref, where("studentIds", "array-contains", sid)));
    classes = snap.docs.map(readClass)
      .filter((c) => (when === "next" ? c.start >= todayDate : c.start < todayDate))
      .sort((a, b) => (when === "next" ? a.start - b.start : b.start - a.start));
  } else {
    const q = when === "next"
      ? query(ref, where("start", ">=", today), orderBy("start"), limit(200))
      : query(ref, where("start", "<", today), orderBy("start", "desc"), limit(100));
    classes = (await getDocs(q)).docs.map(readClass);
    if (when === "next") { const n = classes.filter((c) => c.status !== "canceled").length; $("#count-classes").textContent = n + (n === 1 ? " agendada" : " agendadas"); }
  }
  const info = $("#filter-info");
  info.hidden = !sid;
  if (sid) {
    const n = classes.filter((c) => c.status !== "canceled").length;
    info.textContent = nameOf(sid) + ": " + n + (n === 1 ? " aula " : " aulas ") + (when === "next" ? (n === 1 ? "agendada" : "agendadas") : (n === 1 ? "anterior" : "anteriores"))
      + " · " + freqText(freq(attendance.filter((a) => a.studentId === sid)));
  }
  renderClasses($("#adm-classes"), classes, {
    empty: sid
      ? (when === "next" ? "Nenhuma aula agendada para " + nameOf(sid) + "." : "Nenhuma aula anterior de " + nameOf(sid) + ".")
      : (when === "next" ? "Nenhuma aula agendada. Clique em \"Agendar aula\"." : "Nenhuma aula anterior."),
    names: nameOf,
    actions: (c) => {
      const out = [];
      const meet = safeUrl(c.meetLink);
      if (meet) out.push(el("a", { class: "btn btn-ghost btn-sm", href: meet, target: "_blank", rel: "noopener", text: "Link" }));
      // Finalizar fica disponível a partir do horário de início da aula.
      if (c.status === "done") out.push(el("button", { class: "btn btn-sm", type: "button", text: "Frequência", onclick: () => openFinish(c) }));
      else if (c.status !== "canceled" && c.start <= new Date()) out.push(el("button", { class: "btn btn-sm", type: "button", text: "Finalizar", onclick: () => openFinish(c) }));
      out.push(el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Editar", onclick: () => openClass(c) }));
      if (c.status !== "done") out.push(el("button", { class: "btn btn-ghost btn-sm", type: "button", text: c.status === "canceled" ? "Reativar" : "Cancelar", onclick: async () => {
        await updateDoc(doc(db, "classes", c.id), { status: c.status === "canceled" ? "scheduled" : "canceled" });
        loadClasses();
      } }));
      out.push(el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Excluir", onclick: async () => {
        const warn = c.status === "done" ? " A frequência registrada nessa aula também será apagada." : "";
        if (!confirm("Excluir a aula \"" + (c.title || "Aula") + "\" de " + fmtDay.format(c.start) + "?" + warn + " Isso não pode ser desfeito.")) return;
        const batch = writeBatch(db);
        attendance.filter((a) => a.classId === c.id).forEach((a) => batch.delete(doc(db, "attendance", a.id)));
        batch.delete(doc(db, "classes", c.id));
        await batch.commit();
        await loadAttendance();
        renderStudents();
        loadClasses();
      } }));
      return out;
    }
  });
}

/* ---------- Janela de aula ---------- */
const dlg = $("#class-dialog");
$$("[data-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));

function renderPicks(selected) {
  const box = $("#c-students");
  box.replaceChildren();
  const active = students.filter((s) => s.active || selected.includes(s.id));
  if (!active.length) { box.append(el("p", { class: "fine", text: "Cadastre alunos na aba Alunos primeiro." })); return; }
  active.forEach((s) => box.append(el("label", { class: "pick", "data-q": (s.name + " " + s.email).toLowerCase() }, [
    el("input", { type: "checkbox", value: s.id, checked: selected.includes(s.id) }),
    el("span", { text: s.name }),
    el("small", { text: s.level || "" })
  ])));
}
$("#c-filter").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  $$(".pick", dlg).forEach((p) => { p.hidden = q && !p.dataset.q.includes(q); });
});

function openClass(c) {
  editing = c || null;
  $("#cd-title").textContent = c ? "Editar aula" : "Agendar aula";
  $("#c-title").value = c ? c.title || "" : "";
  const d = c ? c.start : (() => { const x = new Date(); x.setDate(x.getDate() + 1); x.setHours(19, 0, 0, 0); return x; })();
  $("#c-start").value = toLocalInput(d);
  $("#c-duration").value = c ? c.durationMin || 60 : 60;
  $("#c-meet").value = c ? c.meetLink || "" : "";
  $("#c-lesson").value = c ? c.lessonLink || "" : "";
  $("#c-notes").value = c ? c.notes || "" : "";
  $("#c-repeat").value = "1";
  $("#c-repeat-wrap").hidden = !!c;
  $("#c-filter").value = "";
  renderPicks(c ? c.studentIds || [] : []);
  msg("#class-error");
  dlg.showModal();
  $("#c-title").focus();
}
$("#new-class").addEventListener("click", () => openClass(null));

$("#class-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  msg("#class-error");
  const title = $("#c-title").value.trim();
  const startVal = $("#c-start").value;
  const durationMin = parseInt($("#c-duration").value, 10);
  const studentIds = $$("#c-students input:checked").map((i) => i.value);
  const meetLink = $("#c-meet").value.trim();
  const lessonLink = $("#c-lesson").value.trim();
  const notes = $("#c-notes").value.trim();
  const repeat = parseInt($("#c-repeat").value, 10) || 1;

  if (!title) return msg("#class-error", "Dê um título para a aula.");
  if (!startVal) return msg("#class-error", "Escolha a data e o horário.");
  if (!(durationMin >= 15 && durationMin <= 240)) return msg("#class-error", "A duração deve ficar entre 15 e 240 minutos.");
  if (!studentIds.length) return msg("#class-error", "Escolha pelo menos um aluno.");
  if (meetLink && !/^https:\/\//i.test(meetLink)) return msg("#class-error", "O link da aula deve começar com https://");
  if (lessonLink && !safeUrl(lessonLink)) return msg("#class-error", "O link da lição não é válido.");

  const start = new Date(startVal);
  const data = { title, durationMin, studentIds, meetLink, lessonLink, notes };
  const btn = $("#class-save");
  btn.disabled = true;
  try {
    if (editing) {
      const batch = writeBatch(db);
      const upd = Object.assign({}, data, { start: Timestamp.fromDate(start), updatedAt: serverTimestamp() });
      if (editing.status === "done") {
        const f = freq(attendance.filter((a) => a.classId === editing.id && studentIds.includes(a.studentId)));
        upd.attendanceSummary = { present: f.present, absent: f.absent, excused: f.excused };
      }
      batch.update(doc(db, "classes", editing.id), upd);
      // Aula já finalizada: a frequência acompanha a nova data e título;
      // quem saiu da aula perde o registro (a frequência é refeita em "Frequência").
      attendance.filter((a) => a.classId === editing.id).forEach((a) => {
        if (studentIds.includes(a.studentId)) batch.update(doc(db, "attendance", a.id), { title, start: Timestamp.fromDate(start) });
        else batch.delete(doc(db, "attendance", a.id));
      });
      await batch.commit();
      if (editing.status === "done") { await loadAttendance(); renderStudents(); }
    } else {
      const batch = writeBatch(db);
      const seriesId = repeat > 1 ? crypto.randomUUID() : null;
      for (let i = 0; i < repeat; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + 7 * i);
        batch.set(doc(collection(db, "classes")), Object.assign({}, data, {
          start: Timestamp.fromDate(d), status: "scheduled", seriesId, createdAt: serverTimestamp()
        }));
      }
      await batch.commit();
    }
    dlg.close();
    await loadClasses();
  } catch (err) {
    console.error(err);
    msg("#class-error", "Não foi possível salvar. Verifique sua conexão e tente de novo.");
  } finally {
    btn.disabled = false;
  }
});

/* ---------- Finalizar aula e marcar presença ---------- */
const fin = $("#finish-dialog");
let finishing = null;
$$("[data-close]", fin).forEach((b) => b.addEventListener("click", () => fin.close()));

function openFinish(c) {
  finishing = c;
  const done = c.status === "done";
  $("#fd-title").textContent = done ? "Frequência da aula" : "Finalizar aula";
  $("#fd-when").textContent = (c.title || "Aula") + " · " + fmtDay.format(c.start) + ", " + fmtTime.format(c.start);
  $("#f-summary").value = c.summary || "";
  $("#finish-reopen").hidden = !done;
  $("#finish-save").textContent = done ? "Salvar frequência" : "Finalizar aula";
  msg("#finish-error");
  const box = $("#f-students");
  box.replaceChildren();
  const ids = c.studentIds || [];
  if (!ids.length) box.append(el("p", { class: "fine", text: "Essa aula não tem alunos. Edite a aula para incluir." }));
  ids.forEach((id, i) => {
    const prev = attendance.find((a) => a.classId === c.id && a.studentId === id);
    const cur = prev ? prev.status : "present"; // padrão: presente
    box.append(el("fieldset", { class: "att-row" }, [
      el("legend", { text: nameOf(id) }),
      el("div", { class: "att-opts" }, Object.entries(ATT).map(([v, t]) => el("label", { class: "att-opt att-" + v }, [
        el("input", { type: "radio", name: "att-" + i, value: v, "data-student": id, checked: cur === v }),
        el("span", { text: v === "excused" ? "Justificada" : t })
      ])))
    ]));
  });
  fin.showModal();
}

$("#all-present").addEventListener("click", () => {
  $$("#f-students input[value=present]").forEach((i) => { i.checked = true; });
});

$("#finish-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const c = finishing;
  const ids = c.studentIds || [];
  const marks = {};
  $$("#f-students input:checked").forEach((i) => { marks[i.dataset.student] = i.value; });
  if (ids.some((id) => !marks[id])) return msg("#finish-error", "Marque a presença de todos os alunos.");
  const btn = $("#finish-save");
  btn.disabled = true;
  try {
    const batch = writeBatch(db);
    const f = freq(ids.map((id) => ({ status: marks[id] })));
    ids.forEach((id) => batch.set(doc(db, "attendance", c.id + "_" + id), {
      classId: c.id, studentId: id, status: marks[id], start: Timestamp.fromDate(c.start), title: c.title || "Aula", updatedAt: serverTimestamp()
    }));
    // Registros de alunos que não estão mais na aula
    attendance.filter((a) => a.classId === c.id && !ids.includes(a.studentId)).forEach((a) => batch.delete(doc(db, "attendance", a.id)));
    batch.update(doc(db, "classes", c.id), {
      status: "done", summary: $("#f-summary").value.trim(),
      attendanceSummary: { present: f.present, absent: f.absent, excused: f.excused }, doneAt: serverTimestamp()
    });
    await batch.commit();
    fin.close();
    await loadAttendance();
    renderStudents();
    await loadClasses();
  } catch (err) {
    console.error(err);
    msg("#finish-error", "Não foi possível salvar. Verifique sua conexão e tente de novo.");
  } finally {
    btn.disabled = false;
  }
});

/* Desfaz a finalização: a aula volta a "agendada" e a frequência dela é apagada. */
$("#finish-reopen").addEventListener("click", async () => {
  const c = finishing;
  if (!confirm("Reabrir a aula? A frequência registrada nela será apagada.")) return;
  const batch = writeBatch(db);
  attendance.filter((a) => a.classId === c.id).forEach((a) => batch.delete(doc(db, "attendance", a.id)));
  batch.update(doc(db, "classes", c.id), { status: "scheduled", attendanceSummary: null, doneAt: null });
  await batch.commit();
  fin.close();
  await loadAttendance();
  renderStudents();
  await loadClasses();
});

/* ---------- Histórico de frequência de um aluno ---------- */
const hist = $("#history-dialog");
$$("[data-close]", hist).forEach((b) => b.addEventListener("click", () => hist.close()));

function openHistory(s) {
  const recs = attendance.filter((a) => a.studentId === s.id).sort((a, b) => b.start - a.start);
  $("#hd-title").textContent = s.name;
  $("#hd-sum").textContent = freqText(freq(recs));
  const list = $("#hd-list");
  list.replaceChildren();
  if (!recs.length) list.append(el("li", { class: "empty", text: "Nenhuma aula finalizada com esse aluno." }));
  recs.forEach((a) => list.append(el("li", { class: "hist-row" }, [
    el("span", { class: "hist-date", text: a.start.toLocaleDateString("pt-BR") }),
    el("span", { text: a.title }),
    el("span", { class: "badge badge-" + a.status, text: ATT[a.status] || a.status })
  ])));
  hist.showModal();
}
