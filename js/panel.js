/* El Mesón de la Oreja — panel privado de reservas. */
import { ahoraMadrid, DIAS, diaSemana, esFecha, fechaCorta, fechaLarga, horasDe, minutos, OCUPAN, personasTxt, sumar } from "./motor.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const CLAVE = "meson-panel";
const ESTADO = { pendiente: "Por confirmar", confirmada: "Confirmada", sentada: "En la mesa", cancelada: "Cancelada", "no-vino": "No vino" };
const st = { codigo: sessionStorage.getItem(CLAVE) ?? "", vista: "dia", fecha: ahoraMadrid().fecha, hora: "", dias: {}, config: null, cargados: new Set(), filtro: "activas", busca: "", leido: 0 };

let reloj;
function avisar(t, malo) { const e = $("#tostada"); e.textContent = t; e.className = "tostada ver" + (malo ? " mala" : ""); clearTimeout(reloj); reloj = setTimeout(() => (e.className = "tostada"), 3800); }

async function api(url, datos) {
  let r, d;
  try {
    r = await fetch(url, { method: datos ? "POST" : "GET", headers: { "x-panel-code": encodeURI(st.codigo), ...(datos ? { "content-type": "application/json" } : {}) }, body: datos && JSON.stringify(datos) });
    d = await r.json();
  } catch { throw new Error("Sin conexión. Revisa internet y vuelve a intentarlo."); }
  if (r.status === 401) { salir(); throw new Error("Código incorrecto."); }
  if (!d.ok) throw new Error(d.error);
  return d;
}
async function cargar(mes = ahoraMadrid().fecha.slice(0, 7), n = 3) {
  const d = await api(`/api/panel?desde=${mes}&meses=${n}`);
  const [y, m] = mes.split("-").map(Number);
  for (let i = 0; i < n; i++) {
    const k = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7);
    for (const f of Object.keys(st.dias)) if (f.startsWith(k)) delete st.dias[f];
    st.cargados.add(k);
  }
  Object.assign(st.dias, d.dias); st.config = d.config; st.leido = Date.now();
}
async function hacer(datos, ok) {
  try { const d = await api("/api/panel", datos); await cargar(st.fecha.slice(0, 7) < ahoraMadrid().fecha.slice(0, 7) ? st.fecha.slice(0, 7) : undefined); pintar(); if (ok) avisar(ok); return d; }
  catch (e) { avisar(e.message, true); return null; }
}

const reservasDe = (f) => [...(st.dias[f]?.reservas ?? [])].sort((a, b) => a.hora.localeCompare(b.hora) || a.creado.localeCompare(b.creado));
const viva = (r) => OCUPAN.includes(r.estado);
const suma = (rs) => rs.reduce((s, r) => s + r.personas, 0);
const wa = (r) => {
  const d = r.telefono.replace(/\D/g, "").replace(/^00/, ""), n = d.length === 9 ? "34" + d : d;
  const t = { confirmada: `Hola, ${r.nombre.split(" ")[0]}. Te confirmamos la mesa en El Mesón de la Oreja: ${fechaLarga(r.fecha)} a las ${r.hora}, ${personasTxt(r.personas)}. Referencia ${r.ref}. ¡Os esperamos!`, cancelada: `Hola, ${r.nombre.split(" ")[0]}. Tu reserva del ${fechaLarga(r.fecha)} a las ${r.hora} en El Mesón de la Oreja ha quedado cancelada. Referencia ${r.ref}.` }[r.estado] ?? `Hola, ${r.nombre.split(" ")[0]}. Te escribimos de El Mesón de la Oreja por tu reserva del ${fechaLarga(r.fecha)} a las ${r.hora}.`;
  return `https://wa.me/${n}?text=${encodeURIComponent(t)}`;
};

function fila(r, conDia) {
  const b = (e, t, c = "") => `<button class="b ${c}" data-estado="${e}">${t}</button>`;
  const acc = { pendiente: b("confirmada", "Confirmar", "b-fuerte") + b("cancelada", "Rechazar"), confirmada: b("sentada", "Han llegado", "b-fuerte") + b("no-vino", "No vinieron") + b("cancelada", "Cancelar"), sentada: b("confirmada", "Deshacer"), cancelada: b("pendiente", "Recuperar"), "no-vino": b("confirmada", "Deshacer") }[r.estado];
  return `<li class="res e-${r.estado}" data-id="${esc(r.id)}" data-fecha="${r.fecha}">
    <div class="res-hora"><strong>${r.hora}</strong>${conDia ? `<span>${fechaCorta(r.fecha)}</span>` : ""}</div>
    <div class="res-quien"><p><strong>${esc(r.nombre)}</strong><span class="chapa">${ESTADO[r.estado]}</span>${r.ejemplo ? '<span class="chapa chapa-ej">Ejemplo</span>' : ""}</p>
      <p class="res-mini">${personasTxt(r.personas)} · ${r.mesas.length > 1 ? "Mesas" : "Mesa"} ${esc(r.mesas.join(" + "))} <button class="enlace" data-mover>Cambiar hora o mesa</button></p>
      ${r.nota ? `<p class="res-nota">${esc(r.nota)}</p>` : ""}
      <p class="res-mini">${r.telefono ? `<a href="tel:${esc(r.telefono.replace(/[^\d+]/g, ""))}">${esc(r.telefono)}</a> · <a href="${esc(wa(r))}" target="_blank" rel="noopener noreferrer">Avisar por WhatsApp</a> · ` : ""}${esc(r.ref)} · por ${{ web: "la web", asistente: "el asistente" }[r.origen] ?? "el mesón"}</p></div>
    <div class="res-acc">${acc}${["cancelada", "no-vino"].includes(r.estado) ? '<button class="b b-texto" data-borrar>Borrar datos</button>' : ""}</div></li>`;
}

/* ---------- Día ---------- */
function plano(f, hora) {
  const rs = reservasDe(f).filter(viva);
  return st.config.mesas.map((m) => {
    const r = rs.find((x) => x.mesas.includes(m.id) && minutos(hora) >= minutos(x.hora) && minutos(hora) < minutos(x.hora) + st.config.duracion);
    const luego = !r && rs.find((x) => x.mesas.includes(m.id) && minutos(x.hora) > minutos(hora));
    return `<div class="mesa p${m.plazas <= 2 ? 2 : m.plazas <= 4 ? 4 : 6} ${r ? "m-" + r.estado : "m-libre"}"><span>Mesa ${esc(m.id)}</span><strong>${r ? esc(r.nombre.split(" ")[0]) : "Libre"}</strong><small>${r ? `${r.hora} · ${r.personas} de ${m.plazas}` : luego ? `hasta las ${luego.hora}` : `${m.plazas} plazas`}</small></div>`;
  }).join("");
}
function vistaDia() {
  const f = st.fecha, hoy = ahoraMadrid(), rs = reservasDe(f), act = rs.filter(viva), cerrado = st.dias[f]?.cerrado;
  const horas = [...new Set([...horasDe(st.config, f).flatMap((s) => s.horas), ...act.map((r) => r.hora)])].sort();
  if (!horas.includes(st.hora)) {
    const ya = f === hoy.fecha ? horas.filter((h) => minutos(h) <= hoy.minuto).at(-1) : null;
    st.hora = ya ?? act[0]?.hora ?? horas[0] ?? "";
  }
  const pend = act.filter((r) => r.estado === "pendiente").length;
  const grupos = horasDe(st.config, f).map((s) => [s.nombre, rs.filter((r) => s.horas.includes(r.hora))]);
  const sueltas = rs.filter((r) => !grupos.some(([, g]) => g.includes(r)));
  if (sueltas.length) grupos.push(["Otras horas", sueltas]);
  return `<section class="dia-cab">
      <div class="dia-nav"><button class="b" data-dia="-1" aria-label="Día anterior">←</button><button class="b" data-dia="0">Hoy</button><button class="b" data-dia="1" aria-label="Día siguiente">→</button><input type="date" id="irDia" value="${f}" aria-label="Ir a un día"></div>
      <h1>${fechaLarga(f)}</h1>
      <p class="resumen"><span><strong>${act.length}</strong> ${act.length === 1 ? "reserva" : "reservas"}</span><span><strong>${suma(act)}</strong> comensales</span><span class="${pend ? "ojo" : ""}"><strong>${pend}</strong> por confirmar</span></p>
      <button class="b" id="cerrarDia">${cerrado ? "Volver a abrir el día" : "Cerrar este día"}</button>
    </section>
    ${cerrado ? '<p class="nota-cierre">Día cerrado: la web y el asistente no ofrecen mesa. Las reservas que ya había siguen aquí.</p>' : ""}
    <div class="dia-cols">
      <section>${rs.length ? grupos.filter(([, g]) => g.length).map(([n, g]) => `<h2>${esc(n)} <small>${suma(g.filter(viva))} comensales</small></h2><ul class="lista">${g.map((r) => fila(r)).join("")}</ul>`).join("") : `<div class="vacio"><p>${diaSemana(f) === 0 && !horas.length ? "Domingo: el mesón cierra." : "Sin reservas este día."}</p><p>Las que entren por la web o el asistente aparecen aquí solas.</p></div>`}</section>
      ${horas.length ? `<section class="sala"><h2>La sala a las <select id="horaSala" aria-label="Hora del plano">${horas.map((h) => `<option${h === st.hora ? " selected" : ""}>${h}</option>`).join("")}</select></h2><div class="plano" id="plano">${plano(f, st.hora)}</div>
      <p class="leyenda"><i class="m-libre"></i>Libre<i class="m-pendiente"></i>Por confirmar<i class="m-confirmada"></i>Confirmada<i class="m-sentada"></i>En la mesa</p></section>` : ""}
    </div>`;
}

/* ---------- Próximas ---------- */
const listado = () => {
  const hoy = ahoraMadrid().fecha, q = st.busca.toLowerCase().trim();
  return Object.keys(st.dias).filter((f) => f >= hoy).sort().flatMap(reservasDe)
    .filter((r) => (st.filtro === "activas" ? viva(r) : st.filtro === "pendiente" ? r.estado === "pendiente" : !viva(r)))
    .filter((r) => !q || [r.nombre, r.telefono, r.telefono.replace(/\D/g, ""), r.ref].some((x) => x.toLowerCase().includes(q)));
};
const listaHtml = () => { const l = listado(); return l.length ? `<ul class="lista">${l.map((r) => fila(r, true)).join("")}</ul>` : `<div class="vacio"><p>${st.busca ? "Nada con esa búsqueda." : "No hay reservas aquí."}</p></div>`; };
const vistaTodas = () => `<section class="todas-cab"><h1>Próximas reservas</h1>
    <div class="filtros"><div class="grupo">${[["activas", "Activas"], ["pendiente", "Por confirmar"], ["no", "Canceladas"]].map(([k, t]) => `<button class="b${st.filtro === k ? " b-fuerte" : ""}" data-filtro="${k}" aria-pressed="${st.filtro === k}">${t}</button>`).join("")}</div>
    <input type="search" id="busca" placeholder="Nombre, teléfono o referencia" aria-label="Buscar" value="${esc(st.busca)}"><button class="b" id="csv">Descargar Excel (CSV)</button></div></section><div id="lista">${listaHtml()}</div>`;
function csv() {
  const celda = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const t = [["Día", "Hora", "Personas", "Nombre", "Teléfono", "Mesas", "Estado", "Nota", "Referencia", "Entró por"], ...listado().map((r) => [r.fecha, r.hora, r.personas, r.nombre, r.telefono, r.mesas.join(" + "), ESTADO[r.estado], r.nota, r.ref, r.origen])].map((l) => l.map(celda).join(";")).join("\r\n");
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["﻿" + t], { type: "text/csv" })), download: `reservas-meson-${ahoraMadrid().fecha}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Ajustes ---------- */
const filaServicio = (s = { id: "s" + Date.now().toString(36), nombre: "", desde: "13:00", hasta: "15:00", dias: [1, 2, 3, 4, 5, 6] }) => `<fieldset class="servicio" data-id="${esc(s.id)}"><div class="campos"><label>Nombre<input data-k="nombre" value="${esc(s.nombre)}" maxlength="24"></label><label>Primera mesa<input type="time" data-k="desde" value="${s.desde}"></label><label>Última mesa<input type="time" data-k="hasta" value="${s.hasta}"></label><button type="button" class="b b-texto" data-quitar>Quitar</button></div><div class="semana">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" value="${d}"${s.dias.includes(d) ? " checked" : ""}><span>${DIAS[d].slice(0, 3)}</span></label>`).join("")}</div></fieldset>`;
const filaMesa = (m = { id: "", plazas: 4 }) => `<div class="fila-mesa"><label>Mesa<input data-k="id" value="${esc(m.id)}" maxlength="12"></label><label>Plazas<input type="number" data-k="plazas" min="1" max="30" value="${m.plazas}"></label><button type="button" class="b b-texto" data-quitar aria-label="Quitar mesa">×</button></div>`;
function vistaAjustes() {
  const c = st.config, n = (k, t, a, min, max) => `<label>${t}<input type="number" name="${k}" min="${min}" max="${max}" value="${c[k]}"><small>${a}</small></label>`;
  const hayEj = Object.values(st.dias).some((d) => d.reservas.some((r) => r.ejemplo));
  return `<form id="ajustes"><h1>Ajustes</h1>
    <section><h2>Cuándo se da mesa</h2><p class="ayuda">La primera y la última hora a la que alguien puede sentarse. Los días sin marcar, la web no ofrece mesa.</p><div id="servicios">${c.servicios.map(filaServicio).join("")}</div><button type="button" class="b" id="masServicio">Añadir servicio</button></section>
    <section><h2>Las mesas</h2><p class="ayuda">El sistema da la más pequeña en la que quepan.</p><div id="mesas">${c.mesas.map(filaMesa).join("")}</div><button type="button" class="b" id="masMesa">Añadir mesa</button>
      <label class="si"><input type="checkbox" name="juntarMesas"${c.juntarMesas ? " checked" : ""}><span>Juntar mesas para grupos grandes</span></label></section>
    <section><h2>Reglas</h2><div class="reglas">${n("duracion", "Tiempo por mesa", "minutos que se guarda", 30, 300)}${n("intervalo", "Cada cuánto", "minutos entre horas", 10, 120)}${n("antelacion", "Antelación mínima", "minutos antes", 0, 2880)}${n("maxDias", "Reservar hasta", "días vista", 1, 180)}${n("maxPersonas", "Grupo máximo", "más grandes, por teléfono", 1, 40)}</div>
      <label class="si"><input type="checkbox" name="autoconfirmar"${c.autoconfirmar ? " checked" : ""}><span>Confirmar solas las reservas de la web<small>Si no, entran como «Por confirmar», aunque la mesa ya queda guardada.</small></span></label>
      <label class="si"><input type="checkbox" name="real"${c.provisional ? "" : " checked"}><span>Este horario y estas mesas son los de verdad<small>Al marcarlo, la web deja de avisar de que es orientativo y el asistente lo da como bueno.</small></span></label></section>
    <p class="error" id="errorAjustes" role="alert"></p><button class="b b-cobre" type="submit">Guardar ajustes</button>
    <section class="demo"><h2>Reservas de ejemplo</h2><p class="ayuda">Para enseñar el panel lleno. Van marcadas como «Ejemplo» y ocupan mesa hasta que las quites.</p><button type="button" class="b" id="${hayEj ? "quitarEjemplo" : "ponerEjemplo"}">${hayEj ? "Quitar las de ejemplo" : "Cargar reservas de ejemplo"}</button></section></form>`;
}
function leerAjustes(f) {
  const v = (n) => Number(f.elements[n].value);
  return {
    servicios: $$(".servicio", f).map((s) => ({ id: s.dataset.id, nombre: $('[data-k="nombre"]', s).value.trim(), desde: $('[data-k="desde"]', s).value, hasta: $('[data-k="hasta"]', s).value, dias: $$(".semana input:checked", s).map((i) => Number(i.value)) })),
    mesas: $$(".fila-mesa", f).map((m) => ({ id: $('[data-k="id"]', m).value.trim(), plazas: Number($('[data-k="plazas"]', m).value) })),
    duracion: v("duracion"), intervalo: v("intervalo"), antelacion: v("antelacion"), maxDias: v("maxDias"), maxPersonas: v("maxPersonas"),
    juntarMesas: f.elements.juntarMesas.checked, autoconfirmar: f.elements.autoconfirmar.checked, provisional: !f.elements.real.checked
  };
}

/* ---------- Pintar y navegar ---------- */
function pintar() {
  $("#avisoPrueba").hidden = !st.config.provisional;
  $$(".barra [data-vista]").forEach((b) => b.toggleAttribute("aria-current", b.dataset.vista === st.vista));
  $("#vista").innerHTML = { dia: vistaDia, todas: vistaTodas, ajustes: vistaAjustes }[st.vista]();
}
async function irA(f) {
  if (!esFecha(f)) return;
  st.fecha = f; st.hora = "";
  if (!st.cargados.has(f.slice(0, 7))) try { await cargar(f.slice(0, 7), 1); } catch (e) { avisar(e.message, true); return; }
  pintar();
}
function dialogo(html) { const d = $("#dlg"); d.innerHTML = html; d.showModal(); return d; }

function dlgNueva() {
  const hs = (f) => horasDe(st.config, f).flatMap((s) => s.horas), f = st.vista === "dia" && st.fecha >= ahoraMadrid().fecha ? st.fecha : ahoraMadrid().fecha;
  const d = dialogo(`<form id="fNueva"><h2>Apuntar reserva</h2><div class="campos2"><label>Día<input type="date" name="fecha" value="${f}" required></label><label>Hora<input type="time" name="hora" value="${hs(f)[0] ?? "21:00"}" required></label><label>Personas<input type="number" name="personas" min="1" max="200" value="2" required></label><label>Teléfono <small>opcional</small><input type="tel" name="telefono"></label><label class="todo">Nombre<input name="nombre" maxlength="60" required></label><label class="todo">Nota <small>opcional</small><input name="nota" maxlength="300"></label></div><p class="error" role="alert"></p><div class="dlg-fin"><button type="button" class="b" data-cerrar>Cancelar</button><button class="b b-cobre">Guardar</button></div></form>`);
  $("form", d).addEventListener("submit", async (e) => {
    e.preventDefault(); const x = Object.fromEntries(new FormData(e.target));
    try { await api("/api/panel", { accion: "crear", ...x }); d.close(); await cargar(); st.vista = "dia"; await irA(x.fecha); avisar("Reserva apuntada."); }
    catch (er) { $(".error", d).textContent = er.message; }
  });
}
function dlgMover(r) {
  const d = dialogo(`<form><h2>${esc(r.nombre)}, ${personasTxt(r.personas)}</h2><label>Hora<input type="time" name="hora" value="${r.hora}" required></label><fieldset class="elige"><legend>Mesa</legend>${st.config.mesas.map((m) => `<label><input type="checkbox" name="mesa" value="${esc(m.id)}"${r.mesas.includes(m.id) ? " checked" : ""}><span>${esc(m.id)}<small>${m.plazas} pl.</small></span></label>`).join("")}</fieldset><p class="error" role="alert"></p><div class="dlg-fin"><button type="button" class="b" data-cerrar>Cancelar</button><button class="b b-cobre">Guardar</button></div></form>`);
  $("form", d).addEventListener("submit", async (e) => {
    e.preventDefault(); const fd = new FormData(e.target), mesas = fd.getAll("mesa"), cambia = mesas.join() !== r.mesas.join();
    try { await api("/api/panel", { accion: "editar", fecha: r.fecha, id: r.id, hora: fd.get("hora"), ...(cambia ? { mesas } : {}) }); d.close(); await cargar(); pintar(); avisar("Cambio guardado."); }
    catch (er) { $(".error", d).textContent = er.message; }
  });
}
function preguntar(texto, boton) {
  return new Promise((si) => {
    const d = dialogo(`<form method="dialog"><p>${esc(texto)}</p><div class="dlg-fin"><button class="b" value="no">Volver</button><button class="b b-fuerte" value="si">${esc(boton)}</button></div></form>`);
    d.returnValue = ""; d.addEventListener("close", () => si(d.returnValue === "si"), { once: true });
  });
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const li = b.closest(".res"), r = li && st.dias[li.dataset.fecha]?.reservas.find((x) => x.id === li.dataset.id);
  if (b.matches("[data-cerrar]")) return $("#dlg").close();
  if (b.dataset.vista) { st.vista = b.dataset.vista; pintar(); window.scrollTo(0, 0); return $("#vista").focus({ preventScroll: true }); }
  if (b.id === "salir") return salir();
  if (b.id === "nueva") return dlgNueva();
  if (b.dataset.dia) return irA(b.dataset.dia === "0" ? ahoraMadrid().fecha : sumar(st.fecha, Number(b.dataset.dia)));
  if (b.dataset.filtro) { st.filtro = b.dataset.filtro; return pintar(); }
  if (b.id === "csv") return csv();
  if (b.dataset.estado && r) {
    b.disabled = true;
    const x = await hacer({ accion: "editar", fecha: r.fecha, id: r.id, estado: b.dataset.estado }, b.dataset.estado === "confirmada" && r.telefono ? "Confirmada. Puedes avisar por WhatsApp desde la reserva." : `${ESTADO[b.dataset.estado]}: ${r.nombre}.`);
    if (!x) b.disabled = false;
    return;
  }
  if (b.matches("[data-mover]") && r) return dlgMover(r);
  if (b.matches("[data-borrar]") && r) { if (await preguntar(`¿Borrar del todo la reserva y los datos de ${r.nombre}? No se puede deshacer.`, "Borrar")) hacer({ accion: "borrar", fecha: r.fecha, id: r.id }, "Datos borrados."); return; }
  if (b.id === "cerrarDia") {
    const c = !st.dias[st.fecha]?.cerrado, n = reservasDe(st.fecha).filter(viva).length;
    if (c && n && !(await preguntar(`Ese día ya hay ${n} ${n === 1 ? "reserva" : "reservas"}. Cerrar no las cancela: tendrás que avisar tú.`, "Cerrar el día"))) return;
    return hacer({ accion: "cerrar-dia", fecha: st.fecha, cerrado: c }, c ? "Día cerrado en la web." : "Día abierto otra vez.");
  }
  if (b.id === "masServicio") return $("#servicios").insertAdjacentHTML("beforeend", filaServicio());
  if (b.id === "masMesa") return $("#mesas").insertAdjacentHTML("beforeend", filaMesa({ id: String(1 + Math.max(0, ...$$('[data-k="id"]').map((i) => Number(i.value) || 0))), plazas: 4 }));
  if (b.matches("[data-quitar]")) return b.closest(".servicio, .fila-mesa").remove();
  if (b.id === "ponerEjemplo") { b.disabled = true; return hacer({ accion: "ejemplo" }, "Reservas de ejemplo cargadas."); }
  if (b.id === "quitarEjemplo") { b.disabled = true; return hacer({ accion: "quitar-ejemplo" }, "Reservas de ejemplo quitadas."); }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "irDia") irA(e.target.value);
  if (e.target.id === "horaSala") { st.hora = e.target.value; $("#plano").innerHTML = plano(st.fecha, st.hora); }
});
document.addEventListener("input", (e) => { if (e.target.id === "busca") { st.busca = e.target.value; $("#lista").innerHTML = listaHtml(); } });
document.addEventListener("submit", async (e) => {
  if (e.target.id === "ajustes") {
    e.preventDefault();
    try { const d = await api("/api/panel", { accion: "config", config: leerAjustes(e.target) }); st.config = d.config; pintar(); avisar("Ajustes guardados. La web y el asistente ya los usan."); }
    catch (er) { $("#errorAjustes").textContent = er.message; }
  }
  if (e.target.id === "entrar") { e.preventDefault(); st.codigo = $("#codigo").value.trim().toUpperCase(); entrar(); }
});

async function entrar() {
  const b = $("#entrar button"); b.disabled = true; $("#errorEntrar").textContent = "";
  try { await cargar(); sessionStorage.setItem(CLAVE, st.codigo); $("#codigo").value = ""; $("#puerta").hidden = true; $("#app").hidden = false; pintar(); }
  catch (e) { $("#errorEntrar").textContent = e.message; }
  b.disabled = false;
}
function salir() { sessionStorage.removeItem(CLAVE); Object.assign(st, { codigo: "", dias: {}, config: null, cargados: new Set() }); if ($("#dlg").open) $("#dlg").close(); $("#vista").innerHTML = ""; $("#app").hidden = true; $("#puerta").hidden = false; }

// Se pone al día solo: al volver a la pestaña y cada 5 minutos (sin molestar si se está editando)
const alDia = async () => {
  if (!st.config || document.hidden || $("#dlg").open || st.vista === "ajustes" || document.activeElement?.id === "busca" || Date.now() - st.leido < 60_000) return;
  try { await cargar(); pintar(); } catch {}
};
document.addEventListener("visibilitychange", alDia); setInterval(alDia, 300_000);
if (st.codigo) entrar();
