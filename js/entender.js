/* El Mesón de la Oreja — comprensión del español del asistente: día, hora, personas y contacto.
   Sin servicios externos: todo ocurre en el navegador. */
import { aHora, aISO, diaSemana, esFecha, minutos, sumar, telefonoValido } from "./motor.js";

export const plano = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[¿?¡!,;"“”«»()]/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();

const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, veinte: 20 };
const N = `(\\d{1,2}|${Object.keys(NUM).sort((a, b) => b.length - a.length).join("|")})`;
const num = (s) => NUM[s] ?? Number(s);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MES = `(${MESES.join("|")}|setiembre|ene|feb|mar|abr|may|jun|jul|ago|sept|sep|oct|nov|dic)`;
const mesN = (s) => (s === "setiembre" ? 9 : MESES.findIndex((m) => m.startsWith(s.slice(0, 3))) + 1);
const SEMANA = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function armar(d, m, hoy, y) {
  const hacer = (a) => { const s = aISO(Date.UTC(a, m - 1, d)); return esFecha(s) && Number(s.slice(8)) === d ? s : null; };
  if (y) return hacer(y < 100 ? 2000 + y : y);
  const a = Number(hoy.slice(0, 4)), f = hacer(a);
  return f && f >= hoy ? f : hacer(a + 1);
}

export function leerFecha(texto, hoy) {
  const t = plano(texto).replace(/\b(por|de|a) la manana\b/g, " ");
  let m;
  if ((m = t.match(/\b\d{4}-\d{2}-\d{2}\b/)) && esFecha(m[0])) return m[0];
  if ((m = t.match(new RegExp(`\\b(\\d{1,2})(?: de)? ${MES}\\b(?: del? (\\d{4}))?`)))) return armar(+m[1], mesN(m[2]), hoy, m[3] ? +m[3] : 0);
  if ((m = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/)) && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12) return armar(+m[1], +m[2], hoy, m[3] ? +m[3] : 0);
  if (/\bpasado manana\b/.test(t)) return sumar(hoy, 2);
  if (/\bmanana\b/.test(t)) return sumar(hoy, 1);
  if (/\b(hoy|esta noche|este mediodia|esta tarde|ahora mismo)\b/.test(t)) return hoy;
  if ((m = t.match(new RegExp(`\\b(${SEMANA.join("|")})\\b( que viene)?`)))) {
    const salto = (SEMANA.indexOf(m[1]) - diaSemana(hoy) + 7) % 7 || 7;
    return sumar(hoy, salto);
  }
  // «el 20», «el día 20»: el próximo día 20
  if ((m = t.match(/\b(?:el|para el)(?: dia)? (\d{1,2})\b(?! ?(?:personas|:|h\b|de ))/)) || (m = t.match(/\bdia (\d{1,2})\b/))) {
    const d = +m[1]; let [y, mm] = hoy.split("-").map(Number);
    for (let i = 0; i < 3 && d >= 1; i++, mm++) {
      const s = aISO(Date.UTC(y, mm - 1, d));
      if (Number(s.slice(8)) === d && s >= hoy) return s;
    }
  }
  return null;
}

export function leerServicio(texto) {
  const t = plano(texto);
  if (/\b(cena|cenar|cenas|noche)\b/.test(t)) return "cena";
  if (/\b(comer|comida|comidas|mediodia|almorzar|almuerzo)\b/.test(t)) return "comida";
  return null;
}

export function leerHora(texto, esperando = false) {
  const t = plano(texto);
  const ajustar = (h, min) => {
    if (h > 23 || min > 59) return null;
    const manana = /\bde la manana\b/.test(t);
    if (h >= 1 && h <= 11 && !manana && !/\b0\d[:.]/.test(t)) h += 12; // «a las 9» en un mesón son las 21:00; «a las 2», las 14:00
    return aHora(h * 60 + min);
  };
  let m;
  if ((m = t.match(/\b(\d{1,2})(?::|\.| h | h)(\d{2})\b/)) && +m[2] < 60) return ajustar(+m[1], +m[2]);
  const cola = "(?: (y media|y cuarto|menos cuarto|y diez|y veinte|menos diez|menos veinte))?";
  m = t.match(new RegExp(`\\b(?:a|sobre|hacia|para|de|desde|tipo|mejor|son)? ?las? ${N}${cola}\\b(?! (?:personas|mesas))`)) || t.match(/\b(\d{1,2}) ?(?:h|horas)\b/);
  if (!m && esperando) m = t.match(new RegExp(`^(?:pues |mejor )?${N}${cola}$`));
  if (!m) return null;
  const extra = { "y media": 30, "y cuarto": 15, "menos cuarto": -15, "y diez": 10, "y veinte": 20, "menos diez": -10, "menos veinte": -20 }[m[2]] ?? 0;
  const base = ajustar(num(m[1]), 0);
  return base ? aHora(minutos(base) + extra) : null;
}

export function leerPersonas(texto, esperando = false) {
  const t = plano(texto).replace(/\b(con|por) una persona\b/g, " ");
  let m;
  const ninos = (m = t.match(new RegExp(`\\b${N} (?:nin[oa]s?|bebes?|crios?|peques?)\\b`))) ? num(m[1]) : 0;
  if ((m = t.match(new RegExp(`\\b${N} adult[oa]s?\\b`)))) return num(m[1]) + ninos;
  if (/\b(pareja|mi (mujer|marido|novi[oa]|chic[oa]|espos[oa]) y yo|nosotros dos)\b/.test(t)) return 2 + ninos;
  if ((m = t.match(new RegExp(`\\b${N} (?:personas?|comensales|amig[oa]s|pax|cubiertos)\\b`)))) return num(m[1]);
  if ((m = t.match(new RegExp(`\\b(?:mesa (?:de|para)|grupo de|familia de|somos|seriamos|seremos|vamos a ser|vamos|iremos|para|unos)(?: unos| unas)? (?!una? )${N}\\b(?! ?(?:de |[:/.-]\\d|h\\b|dias?|horas?|y media|y cuarto|${MES}))`)))) return num(m[1]);
  if (/\b(voy|ire|estoy|como|ceno) sol[oa]\b|\bsol[oa] yo\b|\bpara mi sol[oa]\b/.test(t)) return 1;
  if (esperando && (m = t.match(new RegExp(`^(?:pues |seriamos |somos |para |creo que )*${N}\\b(?! (?:de|y))`)))) return num(m[1]);
  return null;
}

export function leerTelefono(texto) {
  const m = String(texto).match(/(?:\+\d{1,3}[\s.-]?)?(?:\d[\s.-]?){9,13}/);
  if (!m) return null;
  const t = m[0].trim().replace(/[.-]+$/, "");
  return telefonoValido(t) ? t : "malo";
}

export const leerRef = (texto) => {
  const m = String(texto).toUpperCase().match(/\bOR[\s-]?([A-Z0-9]{5})\b/);
  return m && /\d|[A-Z]{5}/.test(m[1]) && /OR[\s-]/.test(m[0]) ? `OR-${m[1]}` : null;
};

const mayus = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Los|Y)\b/g, (x) => x.toLowerCase()).replace(/^./, (x) => x.toUpperCase());
export function leerNombre(texto, esperando = false) {
  const limpio = String(texto).replace(/(?:\+\d{1,3}[\s.-]?)?(?:\d[\s.-]?){9,13}/, " ").replace(/[.,;!¡]+/g, " ").replace(/\s+/g, " ").trim();
  const m = limpio.match(/\b(?:me llamo|mi nombre es|a nombre de|al nombre de|ponlo a|de parte de)\s+([\p{L}'-]+(?:\s+[\p{L}'-]+){0,3})/iu);
  if (m) return mayus(m[1].replace(/\s+(y|para|el|mi|tel[eé]fono|con)(\s.*)?$/i, ""));
  if (!esperando) return null;
  const s = limpio.replace(/^(?:soy|pues|es|a|yo soy)\s+/i, "");
  return /^[\p{L}'-]+(?:\s+[\p{L}'-]+){0,4}$/u.test(s) && s.length >= 2 && s.length <= 50 ? mayus(s) : null;
}
