/* Almacenamiento gratuito: un JSON privado por mes.
     config.json              ajustes del mesón
     meses/AAAA-MM.json       { dias: { "AAAA-MM-DD": { cerrado, reservas: [] } } }
   En Vercel: Vercel Blob privado. En local: carpeta .data/
   Cada escritura comprueba que nadie haya cambiado el archivo entretanto (ETag),
   así dos reservas a la vez nunca se quedan con la misma mesa. */
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { CONFIG_PRUEBA } from "../js/motor.js";

const enNube = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL);
const LOCAL = join(process.cwd(), ".data");
const espera = (n) => new Promise((r) => setTimeout(r, n));

async function leer(ruta) {
  if (enNube()) {
    // Si la lectura llega comprimida (a partir de ~1 KB), el ETag trae el prefijo W/ y al guardar no coincidiría
    const r = await get(ruta, { access: "private", useCache: false });
    return r?.stream ? { dato: await new Response(r.stream).json(), etag: r.blob.etag.replace(/^W\//, "") } : { dato: null };
  }
  try { return { dato: JSON.parse(await readFile(join(LOCAL, ruta), "utf8")) }; }
  catch (e) { if (e.code === "ENOENT") return { dato: null }; throw e; }
}

async function escribir(ruta, dato, etag) {
  const texto = JSON.stringify(dato);
  if (enNube()) {
    await put(ruta, texto, { access: "private", contentType: "application/json", addRandomSuffix: false, ...(etag ? { ifMatch: etag } : { allowOverwrite: false }) });
    return;
  }
  await mkdir(dirname(join(LOCAL, ruta)), { recursive: true });
  await writeFile(join(LOCAL, ruta), texto);
}

let cola = Promise.resolve(); // en local, una escritura detrás de otra
async function cambiar(ruta, vacio, fn) {
  const intento = async () => {
    for (let i = 0; ; i++) {
      const { dato, etag } = await leer(ruta);
      const d = dato ?? vacio();
      const res = await fn(d); // si lanza, no se guarda nada
      try { await escribir(ruta, d, etag); return res; }
      catch (e) {
        const choque = e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(String(e?.message));
        if (!choque || i >= 20) throw e;
        await espera(40 + Math.random() * Math.min(160 * (i + 1), 900));
      }
    }
  };
  if (enNube()) return intento();
  const p = cola.then(intento);
  cola = p.catch(() => {});
  return p;
}

const rutaMes = (mes) => `meses/${mes}.json`;
const diaVacio = () => ({ reservas: [] });

export const leerConfig = async () => ({ ...CONFIG_PRUEBA, ...((await leer("config.json")).dato ?? {}) });
export const guardarConfig = (c) => cambiar("config.json", () => ({}), (d) => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, c); });
export const leerMes = async (mes) => (await leer(rutaMes(mes))).dato?.dias ?? {};
export const leerDia = async (fecha) => (await leerMes(fecha.slice(0, 7)))[fecha] ?? diaVacio();
export const cambiarMes = (mes, fn) => cambiar(rutaMes(mes), () => ({ dias: {} }), (d) => fn(d.dias));
export const cambiarDia = (fecha, fn) => cambiarMes(fecha.slice(0, 7), (dias) => fn((dias[fecha] ??= diaVacio())));
