/* Servidor local: sirve la web y ejecuta las mismas funciones de /api que en producción, guardando en .data/
     npm run dev   →  http://localhost:4210   (el código del panel se lee de CODIGO-PANEL.txt) */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL(".", import.meta.url));
const PUERTO = Number(process.env.PORT || 4210);
process.env.PANEL_CODE ||= (await readFile(join(RAIZ, "CODIGO-PANEL.txt"), "utf8").catch(() => "")).match(/\S+\s*$/)?.[0].trim() ?? "";
const API = { "/api/mesas": await import("./api/mesas.js"), "/api/panel": await import("./api/panel.js") };
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8" };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PUERTO}`);
  if (API[url.pathname]) {
    const trozos = []; for await (const t of req) trozos.push(t);
    const fn = API[url.pathname][req.method];
    const r = fn ? await fn(new Request(url, { method: req.method, headers: req.headers, body: trozos.length ? Buffer.concat(trozos) : undefined })) : new Response("", { status: 405 });
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
  }
  let p = normalize(decodeURIComponent(url.pathname));
  if (p === "/panel") p = "/panel/";
  if (p.endsWith("/")) p += "index.html";
  if (/^\/(\.|api|node_modules|pruebas|CODIGO|dev-server|package)/.test(p)) { res.writeHead(404); return res.end("No encontrado"); }
  try {
    const f = await readFile(join(RAIZ, p));
    res.writeHead(200, { "content-type": TIPO[extname(p)] ?? "application/octet-stream", "cache-control": "no-store" }); res.end(f);
  } catch { res.writeHead(404); res.end("No encontrado"); }
}).listen(PUERTO, () => console.log(`Mesón en http://localhost:${PUERTO}`));
