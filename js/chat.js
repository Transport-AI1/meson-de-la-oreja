/* El Mesón de la Oreja — asistente 24 h: conversación por texto y voz.
   Usa solo el navegador (Web Speech) y la API propia de reservas: sin coste por uso. */
import { ahoraMadrid, esFecha, fechaLarga, personasTxt, sumar } from "./motor.js";
import { calendario, cargarConfig, disponibilidad, enviar, refrescar } from "./cliente.js";
import { INICIO, nuevoEstado, responder, TEL } from "./cerebro.js";

const $ = (s) => document.querySelector(s);
const capa = $("#chat"), panel = capa.querySelector(".chat"), log = $("#chatLog"), ops = $("#chatOpciones"), form = $("#chatForm"), campo = $("#chatTexto"), mic = $("#chatMic"), btnVoz = $("#chatVoz");
const estado = nuevoEstado();
let abierto = false, empezado = false, ocupado = false, ultimoFoco = null, inicio = 0;

const crear = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };
const pausa = (n) => new Promise((r) => setTimeout(r, n));
const bajar = () => log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });

/* ---------- Conversación ---------- */
const burbuja = (texto, quien) => { log.append(crear("p", { className: `msg msg-${quien}`, textContent: texto })); bajar(); };

function tarjeta(m, hecha) {
  const filas = [["Mesa para", personasTxt(m.personas)], ["Día", fechaLarga(m.fecha)], ["Hora", m.hora], ["Nombre", m.nombre], ["Teléfono", m.telefono], ["Nota", m.nota]].filter(([, v]) => v);
  const c = crear("div", { className: "chat-card" + (hecha ? " is-done" : "") }, crear("p", { className: "chat-card-title", textContent: hecha ? `Reserva ${m.ref}` : "Tu reserva" }),
    crear("dl", {}, ...filas.map(([a, b]) => crear("div", {}, crear("dt", { textContent: a }), crear("dd", { textContent: b })))));
  if (hecha) c.append(crear("a", { className: "chat-card-link", href: calendario(m), download: "mesa-meson-de-la-oreja.ics", textContent: "Añadir al calendario" }));
  else c.append(crear("p", { className: "chat-card-legal", textContent: "Al confirmar, aceptas que El Mesón de la Oreja use estos datos solo para gestionar tu reserva." }));
  log.append(c); bajar();
}

function opciones(lista, conCalendario, config) {
  const nodos = lista.map((o) => {
    if (o.url) return crear("a", { className: "opt opt-link", href: o.url, textContent: o.texto, ...(o.url.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {}) });
    const b = crear("button", { type: "button", className: "opt", textContent: o.texto ?? o });
    b.addEventListener("click", () => decir(o.envia ?? o.texto ?? o, o.texto ?? o));
    return b;
  });
  if (conCalendario && config) {
    const hoy = ahoraMadrid().fecha, i = crear("input", { type: "date", min: hoy, max: sumar(hoy, config.maxDias) });
    i.setAttribute("aria-label", "Elegir otro día");
    i.addEventListener("change", () => { if (esFecha(i.value) && i.value >= hoy) decir(i.value, fechaLarga(i.value)); });
    i.addEventListener("click", () => { try { i.showPicker(); } catch {} });
    nodos.push(crear("label", { className: "opt opt-date" }, "Otro día", i));
  }
  nodos.forEach((n, k) => n.style.setProperty("--i", k));
  ops.replaceChildren(...nodos); ops.scrollLeft = 0;
}

async function decir(texto, visible = texto) {
  if (ocupado || !texto.trim()) return;
  ocupado = true; callar();
  burbuja(visible, "yo"); ops.replaceChildren();
  const puntos = crear("p", { className: "msg msg-el msg-wait" }, crear("i"), crear("i"), crear("i"));
  puntos.setAttribute("aria-label", "Escribiendo"); log.append(puntos); bajar();
  let x, config;
  try {
    config = await cargarConfig();
    const ctx = {
      config, hoy: ahoraMadrid().fecha, disponibilidad, refrescar,
      crear: (m) => enviar("crear", { ...m, consentimiento: true, ms: Date.now() - inicio, origen: "asistente" }),
      consultar: (d) => enviar("consultar", d), anular: (d) => enviar("anular", d)
    };
    [x] = await Promise.all([responder(texto, estado, ctx), pausa(420)]);
  } catch (e) {
    console.error(e);
    x = { textos: [`Ahora mismo no puedo consultar las mesas. Prueba en un momento o llama al ${TEL}.`], opciones: [{ texto: "Llamar al mesón", url: "tel:+34913241322" }, "Reservar mesa"] };
  }
  puntos.remove();
  for (const t of x.textos) burbuja(t, "el");
  if (x.tarjeta) tarjeta(x.tarjeta);
  if (x.hecha) tarjeta(x.hecha, true);
  opciones(x.opciones, x.calendario, config);
  bajar(); requestAnimationFrame(bajar);
  ocupado = false;
  if (vozActiva) hablar(x.textos.join(" "));
}

form.addEventListener("submit", (e) => { e.preventDefault(); if (ocupado) return; const t = campo.value; campo.value = ""; decir(t); });

/* ---------- Voz (la del propio navegador) ---------- */
const Reconocer = window.SpeechRecognition || window.webkitSpeechRecognition;
const sabeHablar = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
let vozActiva = false, oido = null, escuchando = false, turno = 0;

const vozEspanola = () => {
  const v = speechSynthesis.getVoices();
  return v.find((x) => /^es[-_]ES$/i.test(x.lang) && x.localService) ?? v.find((x) => /^es[-_]ES$/i.test(x.lang)) ?? v.find((x) => /^es/i.test(x.lang)) ?? null;
};
const paraVoz = (t) => t.replaceAll(TEL, "nueve uno tres, dos cuatro, uno tres, dos dos").replace(/OR-([A-Z0-9]{5})/g, (_, c) => `O, R, ${c.split("").join(", ")}`).replace(/(\d{1,2}):00/g, "$1").replace(/(\d{1,2}):(\d\d)/g, "$1 y $2");
function callar() { turno++; if (sabeHablar) try { speechSynthesis.cancel(); } catch {} }
function hablar(texto, intento = 0) {
  if (!sabeHablar || !abierto) return;
  callar(); const yo = turno; let arranco = false;
  setTimeout(() => { // Android necesita un respiro tras cancelar
    if (yo !== turno) return;
    const u = Object.assign(new SpeechSynthesisUtterance(paraVoz(texto)), { lang: "es-ES", rate: 0.96 });
    const v = vozEspanola(); if (v) u.voice = v;
    u.onstart = () => { arranco = true; };
    speechSynthesis.speak(u);
    setTimeout(() => { if (yo === turno && !arranco) { try { speechSynthesis.resume(); } catch {} } }, 200);
    setTimeout(() => { if (yo === turno && !arranco && !intento) hablar(texto, 1); }, 1900);
  }, 120);
}
function ponerVoz(si) { vozActiva = si && sabeHablar; btnVoz.setAttribute("aria-pressed", String(vozActiva)); if (!vozActiva) callar(); }
btnVoz.hidden = !sabeHablar;
if (sabeHablar) speechSynthesis.getVoices();
btnVoz.addEventListener("click", () => ponerVoz(!vozActiva));

function dejarDeOir() { if (oido) try { oido.abort(); } catch {} escuchando = false; mic.classList.remove("is-on"); mic.setAttribute("aria-label", "Hablar"); campo.placeholder = "Escribe aquí…"; }
if (Reconocer && window.isSecureContext) {
  mic.hidden = false;
  mic.addEventListener("click", () => {
    if (escuchando) return dejarDeOir();
    callar();
    oido = Object.assign(new Reconocer(), { lang: "es-ES", interimResults: true, maxAlternatives: 1, continuous: false });
    let final = "";
    oido.onstart = () => { escuchando = true; mic.classList.add("is-on"); mic.setAttribute("aria-label", "Dejar de escuchar"); campo.placeholder = "Te escucho…"; };
    oido.onresult = (e) => { const t = Array.from(e.results, (r) => r[0].transcript).join(" "); campo.value = t; if (e.results[e.results.length - 1].isFinal) final = t; };
    oido.onerror = (e) => {
      const m = { "not-allowed": "No tengo permiso para usar el micrófono. Puedes activarlo en los ajustes del navegador o escribirme.", "service-not-allowed": "Este navegador no deja usar el micrófono. Escríbeme y te contesto igual.", "no-speech": "No te he oído. Prueba otra vez.", "audio-capture": "No encuentro ningún micrófono. Escríbeme y te contesto igual.", network: "El reconocimiento de voz no está disponible ahora. Escríbeme." }[e.error];
      if (m) burbuja(m, "el");
    };
    oido.onend = () => { dejarDeOir(); if (final) { campo.value = ""; ponerVoz(true); decir(final); } };
    try { oido.start(); } catch { dejarDeOir(); }
  });
}

const lanzador = $(".voice-launcher"), reserva = $("#reservaForm");
if (lanzador && reserva && "IntersectionObserver" in window) new IntersectionObserver(([x]) => lanzador.classList.toggle("is-aside", x.isIntersecting), { rootMargin: "-30% 0px 0px 0px" }).observe(reserva);

/* ---------- Abrir y cerrar ---------- */
function abrir(e) {
  ultimoFoco = e?.currentTarget ?? document.activeElement;
  abierto = true; inicio ||= Date.now();
  capa.classList.add("open"); capa.setAttribute("aria-hidden", "false"); document.body.classList.add("is-locked");
  if (!empezado) {
    empezado = true;
    burbuja("¡Hola! Soy el asistente del mesón. Te reservo mesa en un minuto o te cuento lo que necesites. ¿Qué te apetece?", "el");
    opciones(INICIO);
  }
  // En el móvil no se abre el teclado de golpe: taparía la conversación
  setTimeout(() => (matchMedia("(pointer: fine)").matches ? campo : $("#chatCerrar")).focus({ preventScroll: true }), 60);
}
function cerrar() {
  abierto = false; callar(); dejarDeOir();
  capa.classList.remove("open"); capa.setAttribute("aria-hidden", "true");
  if (!document.body.classList.contains("menu-open")) document.body.classList.remove("is-locked");
  ultimoFoco?.focus?.({ preventScroll: true });
}
document.querySelectorAll("[data-open-voice]").forEach((b) => b.addEventListener("click", abrir));
$("#chatCerrar").addEventListener("click", cerrar);
capa.addEventListener("click", (e) => { if (e.target === capa) cerrar(); });
document.addEventListener("keydown", (e) => {
  if (!abierto) return;
  if (e.key === "Escape") return cerrar();
  if (e.key !== "Tab") return;
  const f = [...panel.querySelectorAll("button, a, input, [tabindex='0']")].filter((x) => !x.hidden && x.offsetParent);
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) { callar(); if (escuchando) dejarDeOir(); } });
