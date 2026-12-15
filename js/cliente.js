/* Llamadas a la API de reservas, con una caché corta para no pedir dos veces lo mismo. */
const TEL = "913 24 13 22";
const SIN_RED = `No hay conexión con el sistema de reservas. Inténtalo de nuevo o llama al ${TEL}.`;
let config = null;
const dias = new Map();

async function pedir(url, opciones) {
  try {
    const r = await fetch(url, opciones);
    const d = await r.json();
    return { ...d, status: r.status };
  } catch { return { ok: false, status: 0, error: SIN_RED }; }
}
export async function cargarConfig() {
  if (config) return config;
  const d = await pedir("/api/mesas");
  if (!d.ok) throw new Error(d.error);
  return (config = d.config);
}
export async function disponibilidad(fecha) {
  const c = dias.get(fecha);
  if (c && Date.now() - c.t < 30_000) return c.dia;
  const d = await pedir(`/api/mesas?fecha=${fecha}`);
  if (!d.ok) throw new Error(d.error);
  config = d.config;
  dias.set(fecha, { t: Date.now(), dia: d.dia });
  return d.dia;
}
export const refrescar = () => dias.clear();
export async function enviar(accion, datos) {
  const r = await pedir("/api/mesas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accion, ...datos }) });
  if (accion !== "consultar") refrescar();
  return r;
}

/* Cita para el calendario del móvil, generada en el navegador. */
export function calendario({ fecha, hora, personas, ref }, duracion = 120) {
  const ini = fecha.replaceAll("-", "") + "T" + hora.replace(":", "") + "00";
  const f = new Date(Date.parse(`${fecha}T${hora}:00Z`) + duracion * 60_000).toISOString().slice(0, 19).replace(/[-:]/g, "");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//El Meson de la Oreja//Reservas//ES", "BEGIN:VEVENT", `UID:${ref}@meson-de-la-oreja`,
    `DTSTAMP:${new Date().toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`, `DTSTART;TZID=Europe/Madrid:${ini}`, `DTEND;TZID=Europe/Madrid:${f}`,
    `SUMMARY:El Mesón de la Oreja (mesa para ${personas})`, "LOCATION:Calle de Longares\\, 32\\, Madrid", `DESCRIPTION:Referencia ${ref}. Teléfono ${TEL}.`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
}
