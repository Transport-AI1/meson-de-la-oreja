/* Panel privado. Todas las rutas exigen la cabecera x-panel-code.
     GET   /api/panel?desde=AAAA-MM&meses=2    reservas, cierres y ajustes
     POST  /api/panel  { accion, … }           crear | editar | cerrar-dia | config | ejemplo | quitar-ejemplo | borrar */
import { ahoraMadrid, asignar, CONFIG_PRUEBA, esFecha, esHora, ESTADOS, horasDe, mesasLibres, OCUPAN, sumar, validarConfig, validarReserva } from "../js/motor.js";
import { cambiarDia, cambiarMes, guardarConfig, leerConfig, leerMes } from "./_almacen.js";
import { cuerpo, exigirCodigo, Fallo, json, nuevaRef, nuevoId, ruta } from "./_http.js";

const masMes = (mes, n) => { const [y, m] = mes.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
const marca = (r) => { r.cambiado = new Date().toISOString(); return r; };

export const GET = ruta(async (req) => {
  await exigirCodigo(req);
  const q = new URL(req.url).searchParams;
  const desde = /^\d{4}-(0[1-9]|1[0-2])$/.test(q.get("desde") ?? "") ? q.get("desde") : ahoraMadrid().fecha.slice(0, 7);
  const n = Math.min(Math.max(Number(q.get("meses")) || 2, 1), 4);
  const [config, ...meses] = await Promise.all([leerConfig(), ...Array.from({ length: n }, (_, i) => leerMes(masMes(desde, i)))]);
  return json(200, { ok: true, config, desde, meses: n, dias: Object.assign({}, ...meses) });
});

const NOMBRES = ["Lucía Prueba", "Javier Prueba", "Carmen Prueba", "Antonio Prueba", "Marta Prueba", "Pablo Prueba", "Elena Prueba", "Rubén Prueba", "Sara Prueba", "Diego Prueba", "Paula Prueba", "Luis Prueba"];

const acciones = {
  async crear(d) { // reserva apuntada a mano (teléfono o barra): puede saltarse antelación, pero no duplicar mesa
    const config = await leerConfig();
    const { r, error } = validarReserva({ ...d, telefono: d.telefono || "600000000" }, { ...config, maxPersonas: 200 });
    if (error) throw new Fallo(400, error);
    if (!d.telefono) r.telefono = "";
    return cambiarDia(r.fecha, (dia) => {
      const mesas = asignar(config, dia, r.hora, r.personas);
      if (!mesas) throw new Fallo(409, `A las ${r.hora} no queda mesa para ${r.personas}.`);
      const nueva = { id: nuevoId(), ref: nuevaRef(), creado: new Date().toISOString(), ...r, mesas, estado: "confirmada", origen: "mesón" };
      dia.reservas.push(nueva);
      return { reserva: nueva };
    });
  },
  async editar(d) {
    if (!esFecha(d.fecha)) throw new Fallo(400, "Día no válido.");
    const config = await leerConfig();
    return cambiarDia(d.fecha, (dia) => {
      const r = dia.reservas.find((x) => x.id === d.id);
      if (!r) throw new Fallo(404, "Esa reserva ya no existe.");
      const estado = d.estado ?? r.estado, hora = d.hora ?? r.hora;
      if (!ESTADOS.includes(estado) || !esHora(hora)) throw new Fallo(400, "Cambio no válido.");
      let mesas = r.mesas;
      if (Array.isArray(d.mesas)) {
        mesas = [...new Set(d.mesas.map(String))];
        if (!mesas.length || mesas.some((m) => !config.mesas.some((x) => x.id === m))) throw new Fallo(400, "Elige una mesa que exista.");
      }
      if (OCUPAN.includes(estado)) {
        const libres = new Set(mesasLibres(config, dia, hora, r.id).map((x) => x.id));
        if (mesas.some((m) => !libres.has(m))) {
          if (d.mesas) throw new Fallo(409, "Esa mesa ya está ocupada a esa hora.");
          mesas = asignar(config, dia, hora, r.personas, r.id);
          if (!mesas) throw new Fallo(409, `A las ${hora} no queda mesa para ${r.personas}.`);
        }
      }
      Object.assign(r, { estado, hora, mesas });
      return { reserva: marca(r) };
    });
  },
  async "cerrar-dia"(d) {
    if (!esFecha(d.fecha)) throw new Fallo(400, "Día no válido.");
    return cambiarDia(d.fecha, (dia) => { dia.cerrado = d.cerrado === true; return { cerrado: dia.cerrado }; });
  },
  async config(d) {
    const { config, error } = validarConfig(d.config);
    if (error) throw new Fallo(400, error);
    await guardarConfig(config);
    return { config };
  },
  async borrar(d) { // borrado definitivo (p. ej. si un cliente pide que se eliminen sus datos)
    if (!esFecha(d.fecha)) throw new Fallo(400, "Día no válido.");
    return cambiarDia(d.fecha, (dia) => {
      const n = dia.reservas.length;
      dia.reservas = dia.reservas.filter((x) => x.id !== d.id);
      if (dia.reservas.length === n) throw new Fallo(404, "Esa reserva ya no existe.");
      return {};
    });
  },
  async ejemplo() {
    const config = await leerConfig(), hoy = ahoraMadrid().fecha;
    const porMes = {};
    for (let i = 0; i < 9; i++) { const f = sumar(hoy, i); (porMes[f.slice(0, 7)] ??= []).push([f, i]); }
    let total = 0;
    for (const [mes, fechas] of Object.entries(porMes)) {
      total += await cambiarMes(mes, (dias) => {
        let n = 0;
        for (const [f, i] of fechas) {
          const dia = (dias[f] ??= { reservas: [] });
          if (dia.cerrado || dia.reservas.some((r) => r.ejemplo)) continue;
          const horas = horasDe(config, f).flatMap((s) => s.horas);
          for (let k = 0; horas.length && k < [7, 5, 4, 6, 3][i % 5]; k++) {
            const hora = horas[(k * 5 + i * 2) % horas.length], personas = Math.min([2, 4, 3, 2, 6, 5, 8][(k + i) % 7], config.maxPersonas);
            const mesas = asignar(config, dia, hora, personas);
            if (!mesas) continue;
            const x = (k + i * 3) % NOMBRES.length;
            dia.reservas.push({
              id: nuevoId(), ref: nuevaRef(), creado: new Date().toISOString(), fecha: f, hora, personas, nombre: NOMBRES[x],
              telefono: `600 000 0${String(x + 10)}`, nota: k === 1 ? "Con carrito de bebé" : "", mesas,
              estado: k % 3 === 1 ? "pendiente" : "confirmada", origen: ["web", "asistente", "mesón"][k % 3], ejemplo: true
            });
            n++;
          }
        }
        return n;
      });
    }
    return { total };
  },
  async "quitar-ejemplo"() {
    const mes = ahoraMadrid().fecha.slice(0, 7);
    let total = 0;
    for (const n of [-1, 0, 1]) {
      const m = masMes(mes, n);
      if (!Object.values(await leerMes(m)).some((d) => d.reservas.some((r) => r.ejemplo))) continue;
      total += await cambiarMes(m, (dias) => {
        let q = 0;
        for (const d of Object.values(dias)) { const a = d.reservas.length; d.reservas = d.reservas.filter((r) => !r.ejemplo); q += a - d.reservas.length; }
        return q;
      });
    }
    return { total };
  },
  async "config-prueba"() { await guardarConfig(CONFIG_PRUEBA); return { config: CONFIG_PRUEBA }; }
};

export const POST = ruta(async (req) => {
  await exigirCodigo(req);
  const d = await cuerpo(req);
  if (!Object.hasOwn(acciones, d.accion)) throw new Fallo(400, "Petición no válida.");
  return json(200, { ok: true, ...(await acciones[d.accion](d)) });
});
