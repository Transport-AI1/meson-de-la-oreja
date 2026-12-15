/* El Mesón de la Oreja — motor de reservas de mesa.
   Lógica pura, compartida por la web, el asistente, el panel y el servidor. */

/* Punto de partida SOLO para probar. El mesón no ha confirmado ni horario ni mesas:
   mientras `provisional` sea true, la web lo avisa. Se cambia en el panel → Ajustes.
   Lo único confirmado es que los domingos está cerrado. */
export const CONFIG_PRUEBA = {
  provisional: true,
  servicios: [
    { id: "comida", nombre: "Comida", desde: "13:00", hasta: "15:30", dias: [1, 2, 3, 4, 5, 6] },
    { id: "cena", nombre: "Cena", desde: "20:30", hasta: "22:30", dias: [1, 2, 3, 4, 5, 6] }
  ],
  mesas: [
    { id: "1", plazas: 2 }, { id: "2", plazas: 2 }, { id: "3", plazas: 2 }, { id: "4", plazas: 2 },
    { id: "5", plazas: 4 }, { id: "6", plazas: 4 }, { id: "7", plazas: 4 }, { id: "8", plazas: 4 },
    { id: "9", plazas: 6 }, { id: "10", plazas: 6 }
  ],
  intervalo: 30,      // minutos entre una hora de reserva y la siguiente
  duracion: 120,      // minutos que se guarda la mesa
  antelacion: 60,     // minutos mínimos de antelación
  maxDias: 60,        // hasta cuántos días vista se puede reservar
  maxPersonas: 10,    // grupos mayores: por teléfono
  juntarMesas: true,
  autoconfirmar: false
};

export const ESTADOS = ["pendiente", "confirmada", "sentada", "cancelada", "no-vino"];
export const OCUPAN = ["pendiente", "confirmada", "sentada"];

/* ---------- Fechas y horas (siempre hora de Madrid) ---------- */
const DIA = 86_400_000;
const ms = (iso) => Date.parse(iso + "T00:00:00Z");
export const aISO = (n) => new Date(n).toISOString().slice(0, 10);
export const esFecha = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(ms(s)) && aISO(ms(s)) === s;
export const sumar = (iso, dias) => aISO(ms(iso) + dias * DIA);
export const diaSemana = (iso) => new Date(ms(iso)).getUTCDay(); // 0 = domingo
export const esHora = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
export const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function ahoraMadrid(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, minuto: Number(p.hour) * 60 + Number(p.minute) };
}

const fmt = (o) => { const f = new Intl.DateTimeFormat("es-ES", { ...o, timeZone: "UTC" }); return (iso) => f.format(new Date(ms(iso))); };
const larga = fmt({ weekday: "long", day: "numeric", month: "long" });
export const fechaLarga = (iso) => larga(iso).replace(",", "");
export const fechaCorta = fmt({ weekday: "short", day: "numeric", month: "short" });
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const personasTxt = (n) => `${n} ${n === 1 ? "persona" : "personas"}`;

/* ---------- Mesas ---------- */
const activas = (dia) => (dia?.reservas ?? []).filter((r) => OCUPAN.includes(r.estado));

export function mesasLibres(config, dia, hora, salvo) {
  const m = minutos(hora);
  const ocupadas = new Set();
  for (const r of activas(dia)) {
    if (r.id !== salvo && Math.abs(minutos(r.hora) - m) < config.duracion) r.mesas.forEach((x) => ocupadas.add(x));
  }
  return config.mesas.filter((x) => !ocupadas.has(x.id));
}

/* La mesa más ajustada; si no hay, la combinación de 2 o 3 que menos plazas desperdicia. */
export function asignar(config, dia, hora, personas, salvo) {
  const libres = mesasLibres(config, dia, hora, salvo).sort((a, b) => a.plazas - b.plazas);
  const una = libres.find((x) => x.plazas >= personas);
  if (una) return [una.id];
  if (!config.juntarMesas) return null;
  let mejor = null;
  const probar = (g) => {
    const p = g.reduce((s, x) => s + x.plazas, 0);
    if (p >= personas && (!mejor || g.length < mejor.g.length || (g.length === mejor.g.length && p < mejor.p))) mejor = { g, p };
  };
  for (let i = 0; i < libres.length; i++) for (let j = i + 1; j < libres.length; j++) {
    probar([libres[i], libres[j]]);
    for (let k = j + 1; k < libres.length; k++) probar([libres[i], libres[j], libres[k]]);
  }
  return mejor ? mejor.g.map((x) => x.id) : null;
}

/* ---------- Horas ---------- */
export function horasDe(config, fecha) {
  const d = diaSemana(fecha);
  return config.servicios.filter((s) => s.dias.includes(d)).map((s) => {
    const horas = [];
    for (let m = minutos(s.desde); m <= minutos(s.hasta); m += config.intervalo) horas.push(aHora(m));
    return { id: s.id, nombre: s.nombre, horas };
  }).filter((s) => s.horas.length);
}

/* Disponibilidad de un día. `hasta` = grupo más grande que cabe a esa hora (0 = completo). No lleva datos personales. */
export function disponibilidad(config, dia, fecha, ahora = ahoraMadrid()) {
  const base = { fecha, abierto: false, servicios: [] };
  if (fecha < ahora.fecha) return { ...base, motivo: "pasado" };
  if (fecha > sumar(ahora.fecha, config.maxDias)) return { ...base, motivo: "lejos" };
  if (dia?.cerrado) return { ...base, motivo: "cerrado" };
  const servicios = horasDe(config, fecha);
  if (!servicios.length) return { ...base, motivo: "cerrado" };
  const corte = fecha === ahora.fecha ? ahora.minuto + config.antelacion : -1;
  return {
    fecha, abierto: true,
    servicios: servicios.map((s) => ({
      id: s.id, nombre: s.nombre,
      horas: s.horas.filter((h) => minutos(h) >= corte).map((hora) => {
        let n = config.maxPersonas;
        while (n > 0 && !asignar(config, dia, hora, n)) n--;
        return { hora, hasta: n };
      })
    })).filter((s) => s.horas.length)
  };
}

/* ---------- Datos del cliente ---------- */
const limpio = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const telefonoValido = (t) => {
  const d = String(t ?? "").replace(/[\s().-]/g, "");
  return /^(\+34|0034)?[6-9]\d{8}$/.test(d) || /^(\+|00)(?!34)\d{9,14}$/.test(d);
};
export const telefonoClave = (t) => String(t ?? "").replace(/\D/g, "").replace(/^00/, "").replace(/^34(?=\d{9}$)/, "");

export function validarReserva(d, config) {
  const r = {
    fecha: d?.fecha, hora: d?.hora, personas: Number(d?.personas),
    nombre: limpio(d?.nombre, 60), telefono: limpio(d?.telefono, 22), nota: limpio(d?.nota, 300)
  };
  let error = "";
  if (!esFecha(r.fecha)) error = "Elige un día.";
  else if (!esHora(r.hora)) error = "Elige una hora.";
  else if (!Number.isInteger(r.personas) || r.personas < 1) error = "Dinos cuántas personas sois.";
  else if (r.personas > config.maxPersonas) error = `Para más de ${config.maxPersonas} personas, llama al mesón.`;
  else if (r.nombre.length < 2) error = "Escribe un nombre para la reserva.";
  else if (!telefonoValido(r.telefono)) error = "Revisa el teléfono: no parece correcto.";
  return { r, error };
}

export function validarConfig(c) {
  const ent = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  if (!c || !Array.isArray(c.servicios) || !Array.isArray(c.mesas)) return { error: "Faltan datos." };
  const servicios = c.servicios.slice(0, 6).map((s, i) => ({
    id: limpio(s.id, 20) || `s${i}`, nombre: limpio(s.nombre, 24), desde: s.desde, hasta: s.hasta,
    dias: [...new Set((s.dias ?? []).map(Number))].filter((d) => ent(d, 0, 6)).sort()
  }));
  if (!servicios.length) return { error: "Tiene que haber al menos un servicio." };
  for (const s of servicios) {
    if (!s.nombre) return { error: "Ponle nombre a cada servicio." };
    if (!esHora(s.desde) || !esHora(s.hasta) || minutos(s.hasta) < minutos(s.desde)) return { error: `Revisa las horas de «${s.nombre}».` };
  }
  const mesas = c.mesas.slice(0, 60).map((m) => ({ id: limpio(m.id, 12), plazas: Number(m.plazas) }));
  if (!mesas.length) return { error: "Añade al menos una mesa." };
  if (mesas.some((m) => !m.id || !ent(m.plazas, 1, 30))) return { error: "Cada mesa necesita nombre y entre 1 y 30 plazas." };
  if (new Set(mesas.map((m) => m.id)).size !== mesas.length) return { error: "Hay dos mesas con el mismo nombre." };
  const n = { intervalo: [10, 120], duracion: [30, 300], antelacion: [0, 2880], maxDias: [1, 180], maxPersonas: [1, 40] };
  const nums = {};
  for (const [k, [min, max]] of Object.entries(n)) {
    nums[k] = Number(c[k]);
    if (!ent(nums[k], min, max)) return { error: `Valor fuera de rango en los ajustes (${k}).` };
  }
  return { config: { provisional: c.provisional === true, servicios, mesas, ...nums, juntarMesas: c.juntarMesas !== false, autoconfirmar: c.autoconfirmar === true } };
}

/* Lo que puede ver cualquiera (sin detalle de mesas). */
export const configPublica = (c) => ({
  provisional: c.provisional, maxDias: c.maxDias, maxPersonas: c.maxPersonas, autoconfirmar: c.autoconfirmar,
  servicios: c.servicios.map(({ id, nombre, desde, hasta, dias }) => ({ id, nombre, desde, hasta, dias }))
});
