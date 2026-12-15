import assert from "node:assert/strict";
import { test } from "node:test";
import { asignar, CONFIG_PRUEBA as C, configPublica, disponibilidad, telefonoValido, validarConfig, validarReserva } from "../js/motor.js";
import { leerFecha, leerHora, leerNombre, leerPersonas, leerRef, leerTelefono } from "../js/entender.js";
import { nuevoEstado, responder } from "../js/cerebro.js";

const HOY = "2026-12-15"; // martes
const ahora = { fecha: HOY, minuto: 12 * 60 };
const dia = (...rs) => ({ reservas: rs.map(([hora, mesas, estado = "pendiente"], i) => ({ id: "r" + i, hora, mesas, estado })) });

test("asigna la mesa más ajustada y junta cuando hace falta", () => {
  assert.deepEqual(asignar(C, dia(), "21:00", 2), ["1"]);
  assert.deepEqual(asignar(C, dia(), "21:00", 3), ["5"]);
  assert.equal(asignar(C, dia(), "21:00", 10).length, 2);
  assert.equal(asignar({ ...C, juntarMesas: false }, dia(), "21:00", 10), null);
});
test("la mesa se ocupa lo que dura y se libera al cancelar", () => {
  const solo = { ...C, mesas: [{ id: "1", plazas: 4 }] };
  assert.equal(asignar(solo, dia(["21:00", ["1"]]), "22:30", 2), null);
  assert.deepEqual(asignar(solo, dia(["13:00", ["1"]]), "15:00", 2), ["1"]);
  assert.deepEqual(asignar(solo, dia(["21:00", ["1"], "cancelada"]), "21:00", 2), ["1"]);
});
test("domingos, pasado, lejos, cierres y antelación", () => {
  assert.equal(disponibilidad(C, null, "2026-12-20", ahora).motivo, "cerrado");
  assert.equal(disponibilidad(C, null, "2026-12-14", ahora).motivo, "pasado");
  assert.equal(disponibilidad(C, null, "2027-06-01", ahora).motivo, "lejos");
  assert.equal(disponibilidad(C, { cerrado: true, reservas: [] }, "2026-12-16", ahora).motivo, "cerrado");
  assert.equal(disponibilidad(C, null, HOY, { fecha: HOY, minuto: 13 * 60 }).servicios[0].horas[0].hora, "14:00");
});
test("validaciones", () => {
  assert.ok(telefonoValido("600 123 123") && telefonoValido("+34 913 24 13 22") && !telefonoValido("12345") && !telefonoValido("123456789"));
  assert.ok(validarReserva({ fecha: HOY, hora: "21:00", personas: 2, nombre: "Ana", telefono: "600123123" }, C).error === "");
  assert.ok(validarReserva({ fecha: "2026-02-31", hora: "21:00", personas: 2, nombre: "Ana", telefono: "600123123" }, C).error);
  assert.ok(validarConfig(C).config); assert.ok(validarConfig({ ...C, mesas: [] }).error); assert.ok(validarConfig({ ...C, intervalo: 0 }).error);
  assert.ok(!("mesas" in configPublica(C)));
});
test("entiende fechas", () => {
  const f = (s) => leerFecha(s, HOY);
  assert.equal(f("mañana por la noche"), "2026-12-16"); assert.equal(f("mañana por la mañana"), "2026-12-16");
  assert.equal(f("este viernes a las 9"), "2026-12-18"); assert.equal(f("el 20 de marzo"), "2027-03-20");
  assert.equal(f("pasado mañana"), "2026-12-17"); assert.equal(f("el día 3"), "2027-01-03"); assert.equal(f("para 4 a las 9"), null);
  assert.equal(f("24/12"), "2026-12-24");
});
test("entiende horas y personas sin confundirlas", () => {
  assert.equal(leerHora("a las 9 y media"), "21:30"); assert.equal(leerHora("a las dos"), "14:00"); assert.equal(leerHora("21:30"), "21:30");
  assert.equal(leerHora("a las nueve menos cuarto"), "20:45"); assert.equal(leerHora("somos 4"), null); assert.equal(leerHora("a las 21h"), "21:00");
  assert.equal(leerPersonas("mesa para 4 el viernes a las 9"), 4); assert.equal(leerPersonas("para las 9"), null);
  assert.equal(leerPersonas("para 12 de marzo"), null); assert.equal(leerPersonas("2 adultos y un niño"), 3); assert.equal(leerPersonas("mi mujer y yo"), 2);
  assert.equal(leerPersonas("4", true), 4); assert.equal(leerPersonas("para el 20"), null);
});
test("entiende contacto", () => {
  assert.equal(leerTelefono("es el 600 12 31 23"), "600 12 31 23"); assert.equal(leerNombre("soy ana garcía", true), "Ana García");
  assert.equal(leerRef("or-7kx2m"), "OR-7KX2M"); assert.equal(leerRef("la oreja"), null);
});

const ctx = (extra = {}) => ({
  config: configPublica(C), hoy: HOY, disponibilidad: async (f) => disponibilidad(C, null, f, ahora), refrescar() {},
  crear: async (m) => ({ ok: true, reserva: { ref: "OR-7KX2M", estado: "pendiente", ...m } }), consultar: async () => ({ ok: true, reserva: { estado: "pendiente", fecha: "2026-12-18", hora: "21:00", personas: 4 } }), anular: async () => ({ ok: true }), ...extra
});
async function charla(frases, c = ctx()) { const e = nuevoEstado(); let x; const log = []; for (const f of frases) { x = await responder(f, e, c); log.push(x); } return { e, x, log }; }

test("reserva completa en una conversación", async () => {
  const { x, log } = await charla(["Quiero mesa para 4 el viernes a las 9", "Ana García", "600 123 123", "no, nada", "Confirmar reserva"]);
  assert.equal(log[0].textos[0].includes("viernes 18 de diciembre a las 21:00"), true, log[0].textos[0]);
  assert.deepEqual([log[3].tarjeta.personas, log[3].tarjeta.hora, log[3].tarjeta.nombre, log[3].tarjeta.nota], [4, "21:00", "Ana García", ""]);
  assert.ok(x.hecha && x.textos[0].includes("OR-7KX2M"));
});
test("domingo: lo dice y ofrece otro día", async () => {
  const { x } = await charla(["mesa para 2 el domingo"]);
  assert.match(x.textos[0], /domingos/); assert.equal(x.opciones.length, 3);
});
test("contesta a mitad de reserva y retoma", async () => {
  const { x, e } = await charla(["quiero reservar", "¿dónde estáis?"]);
  assert.match(x.textos[0], /Longares/); assert.match(x.textos[1], /personas/); assert.equal(e.fase, "personas");
});
test("no inventa horario, precios ni servicios", async () => {
  for (const q of ["¿qué horario tenéis?", "¿cuánto cuesta la oreja?", "¿tenéis terraza?", "¿se puede pagar con tarjeta?", "¿tenéis wifi?"]) {
    const { x } = await charla([q]);
    assert.match(x.textos.join(" "), /913 24 13 22/, q); assert.doesNotMatch(x.textos.join(" "), /\d+ ?€|\d{1,2}:\d{2}/, q);
  }
});
test("grupo grande pasa al teléfono; anular funciona; cancelar a medias no envía", async () => {
  assert.match((await charla(["mesa para 25 personas el sábado"])).x.textos[0], /913 24 13 22/);
  assert.match((await charla(["quiero anular mi reserva", "OR-7KX2M", "600123123", "sí, anúlala"])).x.textos[0], /Anulada/);
  let n = 0; const c = ctx({ crear: async () => { n++; } });
  assert.match((await charla(["mesa para 2 mañana a las 9", "cancelar"], c)).x.textos[0], /No he enviado nada/); assert.equal(n, 0);
});
test("cambiar un dato antes de confirmar", async () => {
  const { x } = await charla(["mesa para 2 mañana a las 9", "Luis", "600123123", "no", "Cambiar algo", "La hora", "21:30"]);
  assert.equal(x.tarjeta.hora, "21:30"); assert.equal(x.tarjeta.nombre, "Luis");
});
test("no confunde peticiones con nombres ni «un cumpleaños» con una persona", async () => {
  const { x, e } = await charla(["mesa para 2 mañana a las 9", "quiero hablar con una persona"]);
  assert.match(x.textos[0], /asistente automático/); assert.equal(e.memo.nombre, undefined); assert.equal(e.memo.personas, 2);
  assert.equal(leerPersonas("es para un cumpleaños, somos 8 el 24 de diciembre"), 8);
  assert.match((await charla(["¿y el domingo?"])).x.textos[0], /cerrado/);
});
