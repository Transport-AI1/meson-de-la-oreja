/* El Mesón de la Oreja — formulario de reserva de mesa. */
import { ahoraMadrid, diaSemana, esFecha, fechaCorta, fechaLarga, personasTxt, sumar } from "./motor.js";
import { calendario, cargarConfig, disponibilidad, enviar, refrescar } from "./cliente.js";

const $ = (s) => document.querySelector(s);
const form = $("#reservaForm"), ticket = $("#ticket"), error = $("#rError"), boton = form.querySelector("[type=submit]");
const sel = { personas: 2, fecha: "", hora: "" };
let config, inicio = 0, peticion = 0;

const crear = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };
function pintar(campo, texto) {
  const e = ticket.querySelector(`[data-t="${campo}"]`);
  if (e.textContent === texto) return;
  e.textContent = texto; e.classList.remove("escrito"); void e.offsetWidth; e.classList.add("escrito");
}
function radio(grupo, valor, etiqueta, { marcado, apagado, extra } = {}) {
  const i = crear("input", { type: "radio", name: grupo, value: valor, checked: !!marcado, disabled: !!apagado });
  return crear("label", { className: "pill" + (apagado ? " is-off" : "") }, i, crear("span", {}, etiqueta, ...(extra ? [crear("small", { textContent: extra })] : [])));
}

function estadoBoton() {
  const listo = Boolean(sel.fecha && sel.hora);
  $("#rDatos").disabled = !listo;
  boton.disabled = !listo;
  boton.textContent = listo ? `Reservar mesa para ${sel.personas}` : "Elige mesa para continuar";
}

function pintarDias() {
  const hoy = ahoraMadrid().fecha, caja = $("#rDias");
  const fechas = Array.from({ length: Math.min(14, config.maxDias + 1) }, (_, i) => sumar(hoy, i));
  if (sel.fecha && !fechas.includes(sel.fecha)) fechas.unshift(sel.fecha);
  caja.replaceChildren(...fechas.map((f) => {
    const cerrado = !config.servicios.some((s) => s.dias.includes(diaSemana(f)));
    const [d, n, m] = fechaCorta(f).replace(/[.,]/g, "").split(" ");
    const l = radio("fecha", f, "", { marcado: f === sel.fecha, apagado: cerrado });
    l.className += " day";
    l.querySelector("span").replaceChildren(crear("small", { textContent: f === hoy ? "hoy" : d }), crear("b", { textContent: n }), crear("small", { textContent: cerrado ? "cerrado" : m }));
    l.querySelector("input").setAttribute("aria-label", fechaLarga(f) + (cerrado ? ", cerrado" : ""));
    return l;
  }));
}

async function pintarHoras() {
  const caja = $("#rHoras"), yo = ++peticion;
  if (!sel.fecha) return;
  caja.classList.add("cargando");
  let dia;
  try { dia = await disponibilidad(sel.fecha); }
  catch (e) { if (yo === peticion) { caja.classList.remove("cargando"); sel.hora = ""; caja.replaceChildren(crear("p", { className: "booking-hint", textContent: e.message })); estadoBoton(); } return; }
  if (yo !== peticion) return;
  caja.classList.remove("cargando");
  const cabe = (h) => h.hasta >= sel.personas;
  if (sel.hora && !dia.servicios.some((s) => s.horas.some((h) => h.hora === sel.hora && cabe(h)))) { sel.hora = ""; pintar("hora", "—"); }
  if (!dia.servicios.some((s) => s.horas.some(cabe))) {
    const t = { cerrado: "Ese día el mesón está cerrado.", lejos: `Por la web se puede reservar hasta con ${config.maxDias} días de antelación.`, pasado: "Ese día ya ha pasado." }[dia.motivo] ?? `No queda mesa para ${personasTxt(sel.personas)} ese día. Prueba otro o llama al 913 24 13 22.`;
    caja.replaceChildren(crear("p", { className: "booking-hint", textContent: t }));
  } else {
    caja.replaceChildren(...dia.servicios.map((s) => crear("div", { className: "hours-group" }, crear("p", { textContent: s.nombre }),
      crear("div", { className: "pills" }, ...s.horas.map((h, i) => {
        const l = radio("hora", h.hora, h.hora, { marcado: h.hora === sel.hora, apagado: !cabe(h), extra: cabe(h) ? "" : "completo" });
        l.style.setProperty("--i", i); return l;
      })))));
  }
  estadoBoton();
}

form.addEventListener("change", (e) => {
  const { name, value, id } = e.target;
  inicio ||= Date.now();
  error.textContent = "";
  if (name === "personas") { sel.personas = Number(value); pintar("personas", personasTxt(sel.personas)); pintarHoras(); estadoBoton(); }
  if (name === "fecha" || (id === "rOtro" && esFecha(value))) {
    sel.fecha = value; pintar("fecha", fechaLarga(value));
    if (id === "rOtro") { pintarDias(); $("#rDias").scrollTo({ left: 0, behavior: "smooth" }); }
    pintarHoras();
  }
  if (name === "hora") { sel.hora = value; pintar("hora", value); estadoBoton(); }
});
form.elements.nombre.addEventListener("input", (e) => pintar("nombre", e.target.value.trim() || "—"));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = form.elements;
  const falla = f.nombre.value.trim().length < 2 ? ["Escribe un nombre para la reserva.", f.nombre]
    : f.telefono.value.replace(/\D/g, "").length < 9 ? ["Escribe un teléfono de contacto.", f.telefono]
    : !f.consentimiento.checked ? ["Necesitamos tu permiso para guardar los datos.", f.consentimiento] : null;
  if (falla) { error.textContent = falla[0]; falla[1].focus(); return; }
  boton.disabled = true; boton.textContent = "Guardando tu mesa…";
  const r = await enviar("crear", { ...sel, nombre: f.nombre.value, telefono: f.telefono.value, nota: f.nota.value, web: f.web.value, consentimiento: true, ms: Date.now() - inicio, origen: "web" });
  if (!r.ok) {
    estadoBoton(); error.textContent = r.error;
    if (r.status === 409) pintarHoras();
    return;
  }
  terminar(r.reserva);
});

function terminar(x) {
  const ok = x.estado === "confirmada";
  ticket.classList.add("is-done");
  pintar("pie", `Referencia ${x.ref}`);
  const otra = crear("button", { type: "button", className: "button button-line", textContent: "Hacer otra reserva" });
  const fin = crear("div", { className: "booking-done", tabIndex: -1 },
    crear("p", { className: "kicker", textContent: ok ? "Mesa confirmada" : "Solicitud enviada" }),
    crear("h3", { textContent: ok ? "Os esperamos." : "Mesa guardada." }),
    crear("p", { textContent: `${fechaLarga(x.fecha).replace(/^./, (c) => c.toUpperCase())} a las ${x.hora}, ${personasTxt(x.personas)}. ${ok ? "" : "El mesón te la confirmará en tu teléfono."}` }),
    crear("p", { className: "booking-ref" }, "Tu referencia ", crear("strong", { textContent: x.ref })),
    crear("p", { className: "booking-hint", textContent: "Guárdala: con ella puedes consultar o anular la reserva en el asistente." }),
    crear("div", { className: "booking-done-actions" },
      crear("a", { className: "button button-dark", href: calendario(x), download: "mesa-meson-de-la-oreja.ics", textContent: "Añadir al calendario" }), otra));
  form.classList.add("is-done"); form.append(fin);
  fin.focus({ preventScroll: true });
  form.scrollIntoView({ block: "nearest" });
  otra.addEventListener("click", () => {
    fin.remove(); form.reset(); form.classList.remove("is-done"); ticket.classList.remove("is-done");
    Object.assign(sel, { personas: 2, fecha: "", hora: "" }); inicio = 0;
    for (const k of ["fecha", "hora", "nombre"]) pintar(k, "—");
    pintar("personas", personasTxt(2)); pintar("pie", "Calle de Longares, 32 · San Blas");
    refrescar(); iniciar();
  });
}

async function iniciar() {
  try { config = await cargarConfig(); }
  catch (e) { error.textContent = e.message; return; }
  const hoy = ahoraMadrid().fecha;
  $("#reservaAviso").hidden = !config.provisional;
  $("#rPersonas").replaceChildren(...Array.from({ length: config.maxPersonas }, (_, i) => radio("personas", i + 1, String(i + 1), { marcado: i + 1 === sel.personas })));
  $("#rGrupo").textContent = `¿Sois más de ${config.maxPersonas}? Llama al 913 24 13 22 y lo organizamos.`;
  Object.assign($("#rOtro"), { min: hoy, max: sumar(hoy, config.maxDias), value: "" });
  $("#rHoras").replaceChildren(crear("p", { className: "booking-hint", textContent: "Elige antes el día." }));
  pintar("personas", personasTxt(sel.personas));
  pintarDias(); estadoBoton();
}

// Solo se pregunta al servidor cuando alguien se acerca a la sección
const seccion = $("#reservar");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); iniciar(); } }, { rootMargin: "700px 0px" });
  io.observe(seccion);
} else iniciar();
