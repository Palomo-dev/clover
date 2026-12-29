// sirve.mjs carpeta puerto : sirve la app compilada; las rutas sin archivo devuelven index.html
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const raiz = path.resolve(process.argv[2]); const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json", ".jpg": "image/jpeg" };
http.createServer((q, r) => {
  let f = path.join(raiz, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(raiz, "index.html");
  r.writeHead(200, { "content-type": T[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(r);
}).listen(Number(process.argv[3]), "127.0.0.1");
