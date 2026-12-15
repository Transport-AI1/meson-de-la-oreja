/* El Mesón de la Oreja — qué responde el asistente y cómo lleva una reserva.
   Regla de la casa: si un dato no está confirmado, se dice y se pasa al teléfono. Nunca se inventa. */
import { DIAS, diaSemana, fechaLarga, horasDe, minutos, personasTxt, sumar } from "./motor.js";
import { leerFecha, leerHora, leerNombre, leerPersonas, leerRef, leerServicio, leerTelefono, plano } from "./entender.js";

export const TEL = "913 24 13 22";
const MAPA = { texto: "Cómo llegar", url: "https://www.google.com/maps/search/?api=1&query=El+Meson+de+la+Oreja+Calle+Longares+32+Madrid" };
const LLAMAR = { texto: "Llamar al mesón", url: "tel:+34913241322" };
export const INICIO = ["Reservar mesa", "¿Qué horario tenéis?", "¿Dónde estáis?", "¿Qué se come?"];

export const nuevoEstado = () => ({ fase: null, memo: {}, avisado: false, fallos: 0 });
const r = (textos, opciones = [], extra = {}) => ({ textos: [].concat(textos), opciones, ...extra });
const esSi = (t) => /^(si+|vale|ok|okey|claro|perfecto|correcto|confirmo|confirmar|confirmar reserva|de acuerdo|adelante|venga|eso es|esta bien|todo bien|genial)\b/.test(t);
const esNo = (t) => /^(no|nada|ninguna?|que va|paso|sin nota|asi esta bien)\b/.test(t);

const diasTxt = (dias) => {
  const o = [1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d));
  const seguidos = o.length > 2 && o.every((d, i) => !i || (d || 7) === (o[i - 1] || 7) + 1);
  return seguidos ? `de ${DIAS[o[0]]} a ${DIAS[o.at(-1)]}` : o.map((d) => DIAS[d]).join(", ").replace(/, ([^,]*)$/, " y $1");
};

/* ---------- Preguntas sueltas ---------- */
function horario(t, ctx) {
  const c = ctx.config, f = leerFecha(t, ctx.hoy);
  if (/\bdomingos?\b/.test(t) || (f && diaSemana(f) === 0)) {
    if (!c.servicios.some((s) => s.dias.includes(0))) return r(`Los domingos el mesón está cerrado.${f === ctx.hoy ? " Hoy es domingo, así que hoy no abrimos." : ""} ¿Te miro mesa para otro día?`, ["Reservar mesa"]);
  }
  if (c.provisional) return r(`Lo que sí es seguro es que los domingos cerramos. El horario exacto del resto de días no lo tengo confirmado y prefiero no decirte algo que no sea: te lo dicen en el ${TEL}. También puedo mirarte mesa y el mesón te confirma la hora.`, ["Reservar mesa", LLAMAR]);
  if (f) {
    const h = horasDe(c, f);
    return h.length ? r(`El ${fechaLarga(f)} damos mesa para ${h.map((s) => `${s.nombre.toLowerCase()} de ${s.horas[0]} a ${s.horas.at(-1)}`).join(" y ")}.`, ["Reservar mesa"]) : r(`El ${fechaLarga(f)} no abrimos.`, ["Reservar mesa"]);
  }
  return r(`Damos mesa así: ${c.servicios.map((s) => `${s.nombre.toLowerCase()}, de ${s.desde} a ${s.hasta} (${diasTxt(s.dias)})`).join("; ")}. Son las horas para sentarse a la mesa.`, ["Reservar mesa"]);
}
const noConsta = (que) => r(`${que} no lo tengo confirmado, y no quiero decirte algo que luego no sea. Te lo resuelven en un momento en el ${TEL}.`, [LLAMAR, "Reservar mesa"]);

const TEMAS = [
  ["persona", /\b(hablar con (una persona|alguien|el meson|vosotros)|persona real|eres (un robot|una maquina|humano|una ia|real))\b/, () => r(`Soy el asistente automático del mesón: contesto a cualquier hora, pero si prefieres hablar con una persona, llama al ${TEL}.`, [LLAMAR])],
  ["alergias", /\b(alergi\w*|alergen\w*|gluten|celiac\w*|lactosa|intoleran\w*|frutos secos|marisco|vegetarian\w*|vegan\w*|sin sal)\b/, () => r(`Con las alergias y los ingredientes no me la juego: confírmalo siempre con el personal antes de pedir, en el ${TEL} o en el propio mesón. Si reservas conmigo, lo dejo apuntado para que lo vean.`, ["Reservar mesa", LLAMAR])],
  ["pulpo", /\bpulpo\b/, () => r("Ahora mismo el pulpo no está en la carta. Te recomiendo la oreja, que para algo da nombre a la casa, y las tapas y raciones.", ["Reservar mesa"])],
  ["donde", /\b(donde (esta\w*|queda\w*|os)|direccion|ubicacion|como (se )?lleg\w*|en que calle|mapa|por donde|que zona|que barrio)\b/, () => r("Estamos en la calle de Longares, 32, en San Blas-Canillejas, Madrid.", [MAPA, "Reservar mesa"])],
  ["transporte", /\b(aparca\w*|parking|metro|autobus|bus|cercanias|transporte)\b/, () => r("No tengo datos confirmados de aparcamiento ni de qué parada queda mejor. La dirección es calle de Longares, 32: en el mapa te sale la ruta desde donde estés.", [MAPA])],
  ["precio", /\b(precios?|cuanto (cuesta|vale|es|sale)|carta|menu|baratos?|caros?|menu del dia)\b/, () => r(`No tengo la carta con precios actualizada, así que no te digo cifras que puedan estar mal. Lo que hay es cocina tradicional, tapas y raciones, con la oreja como plato de la casa. Precios y menú del día, en el ${TEL}.`, [LLAMAR, "Reservar mesa"])],
  ["llevar", /\b(para llevar|a domicilio|domicilio|reparto|recoger|glovo|just eat|uber)\b/, () => noConsta("Si hay comida para llevar o a domicilio")],
  ["pagos", /\b(tarjeta|bizum|efectivo|pagar|pago|tickets? restaurante|factura)\b/, () => noConsta("Las formas de pago")],
  ["servicios", /\b(terraza|perr[oa]s?|mascotas?|accesible|silla de ruedas|minusvalid\w*|tronas?|wifi|futbol|tele|television|musica|aire acondicionado)\b/, (t) => {
    const q = /terraza/.test(t) ? "Si hay mesa en terraza" : /perr|mascota/.test(t) ? "Si se puede entrar con mascota" : /accesible|ruedas|minusv/.test(t) ? "La accesibilidad del local" : /trona/.test(t) ? "Si hay tronas" : "Ese detalle";
    return r(`${q} no lo tengo confirmado. Puedes preguntarlo en el ${TEL} o, si reservas conmigo, lo apunto en la nota para que te lo digan.`, ["Reservar mesa", LLAMAR]);
  }],
  ["premio", /\b(premios?|ruta de (la |las )?tapas?|ganad\w*|reconocimiento)\b/, () => r("El mesón recuerda con orgullo el primer premio de la IV Ruta de Tapas de San Blas-Canillejas, en 2016.", ["¿Qué se come?", "Reservar mesa"])],
  ["dueno", /\b(duen[oa]s?|propietari[oa]|alfonso|quien (lleva|regenta))\b/, () => r("El propietario es Alfonso Salas. Es quien sale tras la barra en la foto de la web.", ["Reservar mesa"])],
  ["caracoles", /\bcaracoles\b/, () => r(`En la web verás una ración de caracoles sobre nuestra barra, pero no sé si hoy hay. Pregúntalo en el ${TEL}.`, [LLAMAR])],
  ["comida", /\b(especialidad\w*|que (se come|teneis de comer|hay de comer|me recomiendas|recomendais|poneis|comida)|platos?|tapas?|raciones|racion|orejas?|tipo de (comida|cocina)|bocadillos?|pinchos?)\b/, () => r("Cocina tradicional, tapas y raciones para compartir. La especialidad es la oreja, la que da nombre a la casa. Lo que hay cada día puede cambiar, así que pregunta por ello al llegar.", ["Reservar mesa", "¿Qué precios tenéis?"])],
  ["telefono", /\b(telefono|numero|contact\w*|llamar|whatsapp|correo|email)\b/, (t) => r(`El teléfono del mesón es el ${TEL}.${/whatsapp|correo|email/.test(t) ? " No tengo confirmado que atiendan por otra vía." : ""}`, [LLAMAR])],
  ["horario", /\b(horarios?|a que hora (abr|cerr|cierr)\w*|cuando (abr|cerr|cierr)\w*|abiertos?|abris|abre|abren|cerrais|cierra|cerrados?|que dias)\b/, horario]
];

/* ---------- Reserva paso a paso ---------- */
const cercanas = (dia, hora, n, cuantas = 4) => dia.servicios.flatMap((s) => s.horas).filter((h) => h.hasta >= n)
  .sort((a, b) => Math.abs(minutos(a.hora) - minutos(hora)) - Math.abs(minutos(b.hora) - minutos(hora))).slice(0, cuantas).map((h) => h.hora).sort();
const turno = (s) => (minutos(s.horas[0].hora) < 17 * 60 ? "comida" : "cena");

async function diasConSitio(ctx, desde, n) {
  const out = [];
  for (let i = 0; i < 9 && out.length < 3; i++) {
    const f = sumar(desde, i);
    if (f > sumar(ctx.hoy, ctx.config.maxDias)) break;
    if (!horasDe(ctx.config, f).length) continue;
    const d = await ctx.disponibilidad(f);
    if (d.abierto && d.servicios.some((s) => s.horas.some((h) => h.hasta >= n))) out.push(f);
  }
  return out;
}

export async function siguiente(e, ctx) {
  const m = e.memo, c = ctx.config;
  if (m.personas > c.maxPersonas) {
    const n = m.personas; e.fase = null; e.memo = {};
    return r(`Para ${n} personas es mejor organizarlo hablando: por aquí llego hasta ${c.maxPersonas}. Llama al ${TEL} y lo preparan contigo.`, [LLAMAR]);
  }
  if (!m.personas) { e.fase = "personas"; return r("¿Para cuántas personas es la mesa?", ["2", "3", "4", "5", "6"].filter((x) => +x <= c.maxPersonas)); }

  if (!m.fecha) {
    e.fase = "fecha";
    const fs = await diasConSitio(ctx, ctx.hoy, m.personas);
    return r(`Mesa para ${m.personas}. ¿Qué día os viene bien?`, fs.map((f) => ({ texto: f === ctx.hoy ? "Hoy" : f === sumar(ctx.hoy, 1) ? "Mañana" : fechaLarga(f), envia: f })), { calendario: true });
  }
  const dia = await ctx.disponibilidad(m.fecha);
  const hay = dia.abierto && dia.servicios.some((s) => s.horas.some((h) => h.hasta >= m.personas));
  if (!hay) {
    const f = m.fecha; delete m.fecha; delete m.hora; e.fase = "fecha";
    const otros = await diasConSitio(ctx, f < ctx.hoy || dia.motivo === "lejos" ? ctx.hoy : sumar(f, 1), m.personas);
    const porque = dia.motivo === "pasado" ? "Ese día ya ha pasado." : dia.motivo === "lejos" ? `Por aquí solo puedo reservar con ${c.maxDias} días de margen.`
      : dia.motivo === "cerrado" ? (diaSemana(f) === 0 ? "Los domingos el mesón cierra." : `El ${fechaLarga(f)} el mesón está cerrado.`) : `El ${fechaLarga(f)} no me queda mesa para ${m.personas}.`;
    return r(`${porque} ${otros.length ? "Te puedo ofrecer estos días:" : `Dime otro día o llama al ${TEL}.`}`, otros.map((x) => ({ texto: fechaLarga(x), envia: x })), { calendario: true });
  }
  const horas = dia.servicios.flatMap((s) => s.horas);
  const aviso = c.provisional && !e.avisado ? " Ojo: el horario de reservas aún es orientativo, el mesón te confirma la hora." : "";
  if (m.hora && !horas.some((h) => h.hora === m.hora && h.hasta >= m.personas)) {
    const pedida = m.hora; delete m.hora; e.fase = "hora"; if (aviso) e.avisado = true;
    const existe = horas.some((h) => h.hora === pedida);
    return r(`A las ${pedida} ${existe ? `ya no me queda mesa para ${m.personas}` : "no damos mesa"}. Lo más cercano el ${fechaLarga(m.fecha)}:${aviso}`, cercanas(dia, pedida, m.personas));
  }
  if (!m.hora) {
    e.fase = "hora"; if (aviso) e.avisado = true;
    let ss = dia.servicios.map((s) => ({ ...s, horas: s.horas.filter((h) => h.hasta >= m.personas) })).filter((s) => s.horas.length);
    const pedido = m.servicio && ss.filter((s) => turno(s) === m.servicio);
    const sin = pedido && !pedido.length;
    if (pedido?.length) ss = pedido;
    return r(`${sin ? `Para ${m.servicio === "cena" ? "cenar" : "comer"} ya no me queda mesa ese día, pero sí a otra hora. ` : ""}El ${fechaLarga(m.fecha)} tengo sitio para ${personasTxt(m.personas)}. ¿A qué hora?${aviso}`,
      ss.flatMap((s) => s.horas.map((h) => h.hora)));
  }
  if (!m.nombre) { e.fase = "nombre"; return r(`Hecho: ${fechaLarga(m.fecha)} a las ${m.hora}, ${personasTxt(m.personas)}. ¿A nombre de quién la pongo?`); }
  if (!m.telefono) { e.fase = "telefono"; return r(`Gracias, ${m.nombre.split(" ")[0]}. ¿Un teléfono para que el mesón pueda avisarte?`); }
  if (m.nota === undefined) { e.fase = "nota"; return r("¿Algo que deba saber el mesón? Una alergia, una trona, un cumpleaños…", ["No, nada"]); }
  e.fase = "confirmar";
  return r("Repásalo. Si está bien, confirma y la envío al mesón.", ["Confirmar reserva", "Cambiar algo", "Cancelar"], { tarjeta: { ...m }, consentimiento: true });
}

function apuntar(t, e, ctx) {
  const m = e.memo; let algo = false;
  const p = leerPersonas(t, e.fase === "personas"), f = leerFecha(t, ctx.hoy), s = leerServicio(t);
  const h = leerHora(t, e.fase === "hora");
  if (p) { m.personas = p; algo = true; }
  if (f) { if (m.fecha && f !== m.fecha && !h) delete m.hora; m.fecha = f; algo = true; }
  if (h) { m.hora = h; algo = true; }
  if (s) { m.servicio = s; if (e.fase === "hora" || e.fase === "fecha") algo = true; }
  return algo;
}

const datosRef = (e) => ({ ref: e.memo.ref, telefono: e.memo.telRef });
async function gestionar(e, ctx) { // consultar o anular una reserva ya hecha
  const g = e.gestion;
  if (!e.memo.ref) { e.fase = "ref"; return r("Dime la referencia de la reserva. Empieza por OR, por ejemplo OR-7KX2M."); }
  if (!e.memo.telRef) { e.fase = "tel-ref"; return r("¿Y el teléfono con el que reservaste? Es para comprobar que es tuya."); }
  const x = await ctx.consultar(datosRef(e));
  if (!x.ok) { e.fase = null; e.memo = {}; return r(`${x.error} Si no la encuentras, en el ${TEL} te ayudan.`, ["Consultar mi reserva", LLAMAR]); }
  const v = x.reserva, est = { pendiente: "pendiente de que el mesón la confirme", confirmada: "confirmada", cancelada: "cancelada", sentada: "en curso", "no-vino": "cerrada" }[v.estado];
  const base = `Tu mesa del ${fechaLarga(v.fecha)} a las ${v.hora}, ${personasTxt(v.personas)}, está ${est}.`;
  if (g === "anular" && ["pendiente", "confirmada"].includes(v.estado)) { e.fase = "anular-ok"; return r(`${base} ¿La anulo?`, ["Sí, anúlala", "No, déjala"]); }
  e.fase = null; const ref = { ...e.memo }; e.memo = {};
  if (["pendiente", "confirmada"].includes(v.estado)) { e.ultima = ref; return r(g === "cambiar" ? `${base} Para cambiarla, llama al ${TEL}; o la anulas aquí y haces otra.` : base, ["Anular esta reserva", LLAMAR]); }
  return r(base, ["Reservar mesa"]);
}

export async function responder(texto, e, ctx) {
  const t = plano(texto);
  if (!t) return r("No te he entendido. ¿Me lo repites?", INICIO);
  const enReserva = ["personas", "fecha", "hora", "nombre", "telefono", "nota", "confirmar", "cambiar"].includes(e.fase);

  if (e.fase === "anular-ok") {
    if (esSi(t) || /\banula/.test(t)) {
      const x = await ctx.anular(datosRef(e)); e.fase = null; e.memo = {};
      return x.ok ? r("Anulada. Gracias por avisar: así la mesa queda libre para otra persona.", ["Reservar mesa"]) : r(x.error, [LLAMAR]);
    }
    e.fase = null; e.memo = {};
    return r("Perfecto, la dejo como está. Os esperamos.", INICIO);
  }
  if (e.fase === "ref" || e.fase === "tel-ref" || e.fase) {
    if (/^(cancelar|dejalo|olvidalo|empezar de nuevo|salir|da igual|nada dejalo|ya no quiero)\b/.test(t)) { e.fase = null; e.memo = {}; return r("Sin problema, lo dejo. No he enviado nada. ¿Te ayudo con otra cosa?", INICIO); }
  }

  // Reservas ya hechas
  const ref = leerRef(texto);
  if (/\banular esta reserva\b/.test(t) && e.ultima) { e.gestion = "anular"; e.memo = { ...e.ultima }; return gestionar(e, ctx); }
  if (!enReserva || ref) {
    const anular = /\b(anul\w*|cancel\w*)\b/.test(t), cambio = /\b(cambi\w*|modific\w*|retras\w*|adelant\w*)\b/.test(t), mirar = /\b(consult\w*|mirar|ver|comprob\w*|confirmada|estado|cambiar|modificar) .*\breserva\b|\btengo (hecha )?una reserva\b/.test(t);
    if (anular || mirar || ref || ["ref", "tel-ref"].includes(e.fase)) {
      if (anular || mirar) { e.gestion = anular ? "anular" : cambio ? "cambiar" : "mirar"; if (!["ref", "tel-ref"].includes(e.fase)) e.memo = {}; }
      e.gestion ??= "mirar";
      if (ref) e.memo.ref = ref;
      const tel = leerTelefono(texto);
      if (tel && tel !== "malo") e.memo.telRef = tel;
      if (e.fase === "ref" && !ref) return r("Esa referencia no me cuadra. Es OR, un guion y cinco letras o números. Te salió al terminar la reserva.", [LLAMAR, "Déjalo"]);
      if (e.fase === "tel-ref" && !e.memo.telRef) return r("Ese teléfono no parece completo. ¿Me lo repites?", ["Déjalo"]);
      return gestionar(e, ctx);
    }
  }

  if (e.fase === "confirmar") {
    if (/\b(cambiar|cambia|modificar|corregir)\b/.test(t) && !apuntar(t, e, ctx)) { e.fase = "cambiar"; return r("¿Qué cambiamos?", ["El día", "La hora", "Las personas", "El nombre", "El teléfono", "La nota"]); }
    if (esSi(t)) {
      const m = e.memo, x = await ctx.crear(m);
      if (x.ok) {
        e.fase = null; e.memo = {}; e.ultima = { ref: x.reserva.ref, telRef: m.telefono };
        const ok = x.reserva.estado === "confirmada";
        return r([`${ok ? "Mesa confirmada" : "Enviada al mesón"}. Tu referencia es ${x.reserva.ref}: guárdala por si quieres consultarla o anularla.`, ok ? "Os esperamos en la calle de Longares, 32." : `La mesa queda guardada y pendiente de que el mesón te la confirme en el ${m.telefono}.`], [MAPA, "Anular esta reserva"], { hecha: { ...m, ...x.reserva } });
      }
      if (x.status === 409) { delete m.hora; ctx.refrescar(); const s = await siguiente(e, ctx); s.textos.unshift(x.error); return s; }
      return r(`${x.error} Tus datos siguen aquí: puedes volver a intentarlo.`, ["Confirmar reserva", LLAMAR]);
    }
    if (esNo(t)) { e.fase = "cambiar"; return r("¿Qué cambiamos?", ["El día", "La hora", "Las personas", "El nombre", "El teléfono", "La nota"]); }
  }
  if (e.fase === "cambiar") {
    const k = [[/\b(dia|fecha)\b/, "fecha"], [/\bhora\b/, "hora"], [/\bpersonas|cuantos\b/, "personas"], [/\bnombre\b/, "nombre"], [/\btelefono\b/, "telefono"], [/\bnota\b/, "nota"]].find(([re]) => re.test(t))?.[1];
    if (apuntar(t, e, ctx)) return siguiente(e, ctx);
    if (k) { delete e.memo[k]; if (k === "fecha") delete e.memo.hora; return siguiente(e, ctx); }
    return siguiente(e, ctx);
  }

  const pregunta = /[?¿]/.test(texto) || /^(que|cual|cuando|cuanto|como|donde|quien|hay|teneis|tienen|se puede|puedo|aceptais|abris|admitis)\b/.test(t);
  const tema = TEMAS.find(([, re]) => re.test(t))
    // «¿y el domingo?»
    ?? (!enReserva && /^y? ?(el|los|este) (lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?$/.test(t) ? TEMAS.find(([k]) => k === "horario") : undefined);

  if (e.fase === "nota") {
    if (pregunta && tema) { const x = tema[2](t, ctx), s = await siguiente(e, ctx); return { ...s, textos: [...x.textos, ...s.textos] }; }
    e.memo.nota = esNo(t) && t.split(" ").length <= 4 ? "" : texto.trim().slice(0, 300);
    return siguiente(e, ctx);
  }
  if (e.fase === "telefono") {
    const tel = leerTelefono(texto);
    if (tel && tel !== "malo") { e.memo.telefono = tel; return siguiente(e, ctx); }
    if (tel === "malo" || (/\d/.test(t) && !tema)) return r("Ese teléfono no me cuadra: necesito nueve cifras, o el prefijo si es de fuera. ¿Me lo repites?");
  }
  if (e.fase === "telefono" && !tema && /^(no|prefiero no|paso)\b/.test(t)) return r(`Lo entiendo, pero sin teléfono el mesón no puede avisarte si hay algún cambio. Solo se usa para esta reserva. Si lo prefieres, reserva llamando al ${TEL}.`, [LLAMAR, "Cancelar"]);
  if (e.fase === "nombre" && !pregunta && !tema && !/^(no|quiero|prefiero)\b/.test(t) && !/\b(mejor|cambia|somos|a las|para el|manana|hoy)\b/.test(t)) {
    const n = leerNombre(texto, true);
    if (n) { e.memo.nombre = n; const tel = leerTelefono(texto); if (tel && tel !== "malo") e.memo.telefono = tel; return siguiente(e, ctx); }
  }

  const quiere = /\b(reserv\w*|mesas?|sitio|hueco|disponib\w*|apuntame|quiero (comer|cenar|ir)|queremos (comer|cenar|ir)|para (comer|cenar))\b/.test(t);
  const n0 = leerNombre(texto); if (n0 && (quiere || enReserva)) e.memo.nombre = n0;

  // Pregunta clara (aunque estemos a mitad de reserva): se contesta y se retoma
  if (tema && (pregunta || !quiere) && !(tema[0] === "horario" && quiere)) {
    const x = tema[2](t, ctx);
    if (!enReserva && !(quiere && tema[0] !== "precio")) return x;
    apuntar(t, e, ctx);
    const s = await siguiente(e, ctx);
    return { ...s, textos: [...x.textos, ...s.textos] };
  }
  if (tema && quiere && ["servicios", "alergias"].includes(tema[0])) { // «mesa para 2 en la terraza»
    apuntar(t, e, ctx); e.memo.nota = texto.trim().slice(0, 300);
    const s = await siguiente(e, ctx);
    return { ...s, textos: [tema[0] === "alergias" ? "Apuntado para que lo vea el mesón; confírmalo también con el personal antes de pedir." : "Eso no lo tengo confirmado, pero lo apunto para que te lo digan.", ...s.textos] };
  }

  const antes = { ...e.memo }, dato = apuntar(t, e, ctx);
  const fuerte = dato && (e.memo.personas !== antes.personas || e.memo.fecha !== antes.fecha || e.memo.hora !== antes.hora);
  if (enReserva && dato) return siguiente(e, ctx);
  if (quiere || fuerte) return siguiente(e, ctx);

  if (enReserva) {
    const s = await siguiente(e, ctx);
    const pista = { personas: "Dime solo el número de personas.", fecha: "Dime el día, por ejemplo «el viernes» o «20 de marzo».", hora: "Elige una de estas horas o dime otra.", telefono: "Para guardar la mesa necesito un teléfono.", nombre: "Necesito un nombre para la reserva." }[e.fase] ?? "";
    return { ...s, textos: [pregunta ? `Eso no lo tengo confirmado; te lo dicen en el ${TEL}.` : `No te he entendido. ${pista}`.trim(), ...(pregunta || e.fase === "confirmar" ? s.textos : [])].filter(Boolean) };
  }
  if (/\b(hola|buenas|buenos dias|hey|que tal)\b/.test(t)) return r("¡Hola! Te ayudo con lo que necesites: reservar mesa, cómo llegar o qué se come en la casa.", INICIO);
  if (/\b(adios|hasta luego|gracias|chao)\b/.test(t)) return r("¡A ti! Te esperamos en el mesón.", ["Reservar mesa"]);
  e.fallos++;
  return r(e.fallos > 1 ? `Perdona, eso se me escapa. En el ${TEL} te lo aclaran seguro.` : "Eso no lo tengo. Puedo reservarte mesa, consultar o anular una reserva y contarte dónde estamos o qué se come.", [...INICIO.slice(0, 3), LLAMAR]);
}
