import { timingSafeEqual, createHash, randomInt, randomUUID } from "node:crypto";

export class Fallo extends Error { constructor(estado, mensaje) { super(mensaje); this.estado = estado; } }
export const json = (estado, cuerpo) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export const pausa = (n) => new Promise((r) => setTimeout(r, n));

export async function cuerpo(req) {
  const t = await req.text();
  if (t.length > 20_000) throw new Fallo(413, "Demasiados datos.");
  try { const d = JSON.parse(t); if (d && typeof d === "object") return d; } catch {}
  throw new Fallo(400, "Petición no válida.");
}

/* Envuelve cada ruta: errores previstos con su mensaje, el resto sin filtrar detalles. */
export const ruta = (fn) => async (req) => {
  try { return await fn(req); }
  catch (e) {
    if (e instanceof Fallo) return json(e.estado, { ok: false, error: e.message });
    console.error(e);
    return json(500, { ok: false, error: "Algo ha fallado. Inténtalo de nuevo o llama al 913 24 13 22." });
  }
};

const huella = (s) => createHash("sha256").update(s).digest();
export async function exigirCodigo(req) {
  const bueno = process.env.PANEL_CODE;
  if (bueno && timingSafeEqual(huella(req.headers.get("x-panel-code") ?? ""), huella(bueno))) return;
  await pausa(900); // frena a quien prueba códigos
  throw new Fallo(401, "Código incorrecto.");
}

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I/L
export const nuevaRef = () => "OR-" + Array.from({ length: 5 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
export const nuevoId = () => randomUUID().slice(0, 13);
