/* Reservas, parte pública.
     GET  /api/mesas?fecha=AAAA-MM-DD   horas con sitio (sin datos personales)
     GET  /api/mesas                    solo los ajustes públicos
     POST /api/mesas                    { accion: "crear" | "consultar" | "anular", … } */
import { ahoraMadrid, asignar, configPublica, disponibilidad, esFecha, minutos, OCUPAN, telefonoClave, validarReserva } from "../js/motor.js";
import { cambiarDia, leerConfig, leerDia, leerMes } from "./_almacen.js";
import { cuerpo, Fallo, json, nuevaRef, nuevoId, pausa, ruta } from "./_http.js";

export const GET = ruta(async (req) => {
  const fecha = new URL(req.url).searchParams.get("fecha");
  if (fecha !== null && !esFecha(fecha)) throw new Fallo(400, "Día no válido.");
  const [config, dia] = await Promise.all([leerConfig(), fecha ? leerDia(fecha) : null]);
  return json(200, { ok: true, config: configPublica(config), dia: fecha ? disponibilidad(config, dia, fecha) : undefined });
});

const resumen = ({ ref, fecha, hora, personas, nombre, estado }) => ({ ref, fecha, hora, personas, nombre, estado });

async function buscar(d) {
  const ref = String(d.ref ?? "").toUpperCase().replace(/\s/g, ""), tel = telefonoClave(d.telefono);
  const hoy = ahoraMadrid().fecha;
  const mes = (n) => { const [y, m] = hoy.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  if (/^OR-[A-Z0-9]{5}$/.test(ref) && tel.length >= 9) {
    for (let n = 0; n <= 6; n++) {
      for (const [fecha, dia] of Object.entries(await leerMes(mes(n)))) {
        const r = fecha >= hoy && dia.reservas.find((x) => x.ref === ref && telefonoClave(x.telefono) === tel);
        if (r) return r;
      }
    }
  }
  await pausa(700);
  throw new Fallo(404, "No encuentro ninguna reserva próxima con esa referencia y ese teléfono.");
}

export const POST = ruta(async (req) => {
  const d = await cuerpo(req);
  if (d.accion === "consultar") return json(200, { ok: true, reserva: resumen(await buscar(d)) });
  if (d.accion === "anular") {
    const r = await buscar(d);
    if (!["pendiente", "confirmada"].includes(r.estado)) throw new Fallo(409, "Esa reserva ya no está activa.");
    const fin = await cambiarDia(r.fecha, (dia) => {
      const x = dia.reservas.find((y) => y.id === r.id);
      x.estado = "cancelada"; x.anuladaPor = "cliente"; x.cambiado = new Date().toISOString();
      return x;
    });
    return json(200, { ok: true, reserva: resumen(fin) });
  }
  if (d.accion !== "crear") throw new Fallo(400, "Petición no válida.");

  // Antirobots: campo trampa, o un formulario relleno en menos de 2,5 segundos
  if (d.web) return json(200, { ok: true, reserva: { ref: "OR-00000", estado: "pendiente" } });
  if (!(Number(d.ms) >= 2500)) throw new Fallo(400, "Ha ido demasiado rápido. Inténtalo otra vez.");
  if (d.consentimiento !== true) throw new Fallo(400, "Necesitamos tu permiso para guardar los datos de la reserva.");

  const config = await leerConfig();
  const { r, error } = validarReserva(d, config);
  if (error) throw new Fallo(400, error);

  const guardada = await cambiarDia(r.fecha, (dia) => {
    const hueco = disponibilidad(config, dia, r.fecha);
    if (!hueco.abierto) throw new Fallo(409, hueco.motivo === "cerrado" ? "Ese día el mesón está cerrado." : "Ese día no se puede reservar por la web.");
    if (!hueco.servicios.some((s) => s.horas.some((h) => h.hora === r.hora))) throw new Fallo(409, "Esa hora ya no se puede reservar.");
    const tel = telefonoClave(r.telefono);
    if (dia.reservas.some((x) => OCUPAN.includes(x.estado) && telefonoClave(x.telefono) === tel && Math.abs(minutos(x.hora) - minutos(r.hora)) < config.duracion))
      throw new Fallo(409, "Ya hay una reserva con ese teléfono a esa hora. Si quieres cambiarla, llama al 913 24 13 22.");
    const mesas = asignar(config, dia, r.hora, r.personas);
    if (!mesas) throw new Fallo(409, `A las ${r.hora} ya no queda mesa para ${r.personas}. Prueba otra hora.`);
    const nueva = {
      id: nuevoId(), ref: nuevaRef(), creado: new Date().toISOString(), ...r, mesas,
      estado: config.autoconfirmar ? "confirmada" : "pendiente", origen: d.origen === "asistente" ? "asistente" : "web", consentimiento: true
    };
    dia.reservas.push(nueva);
    return nueva;
  });
  return json(201, { ok: true, reserva: resumen(guardada) });
});
