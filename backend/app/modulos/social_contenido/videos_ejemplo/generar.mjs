/**
 * Hace los videos de ejemplo de Descubrir: animaciones cortas con los dibujos de la marca, sin fotos de premios.
 * MP4 (H.264 básico, 720 × 1280, índice al comienzo), que es lo que reproducen iPhone, Android y la web.
 *
 *   node --experimental-strip-types backend/app/modulos/social_contenido/videos_ejemplo/generar.mjs
 *
 * Usa el Chrome del equipo (o la ruta de la variable CHROME) para dibujar y codificar. No descarga nada.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { colorear, ilustraciones } from '../../../../../packages/tokens/src/categorias.ts';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '../../../../..');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [ANCHO, ALTO, CUADROS, SEGUNDOS] = [720, 1280, 30, 15];
const PINO = '#063D27', TREBOL = '#00B86B', MENTA = '#B8F5D4', NEGRO = '#000000', BLANCO = '#FFFFFF';

/** Archivo → dibujo y colores. `combo` es el de las rifas con varios premios y `general`, el de las categorías sin video. */
const VIDEOS = {
  motos: { dibujos: ['motos'], fondo: PINO, forma: MENTA },
  tecnologia: { dibujos: ['tecnologia'], fondo: NEGRO, forma: MENTA },
  electrodomesticos: { dibujos: ['electrodomesticos'], fondo: '#0B5A3A', forma: MENTA },
  combo: { dibujos: ['electrodomesticos', 'tecnologia', 'hogar'], fondo: PINO, forma: BLANCO },
  general: { dibujos: [], fondo: PINO, forma: MENTA },
};

const kebab = (s) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const aSvg = (nodos, c) => nodos.map((n) => `<${n.tipo} ${Object.entries(colorear(n, c)).map(([k, v]) => `${kebab(k)}="${v}"`).join(' ')}>${n.hijos ? aSvg(n.hijos, c) : ''}</${n.tipo}>`).join('');
const svgDe = (nombre, fondo) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 48 48">${aSvg(ilustraciones[nombre], { tinta: NEGRO, acento: TREBOL, fondo })}</svg>`;

/** Corre en la página: dibuja cada cuadro y devuelve los fragmentos H.264. */
async function codificar({ svgs, fondo, forma, ANCHO, ALTO, CUADROS, SEGUNDOS, C }) {
  const letra = new FontFace('Jakarta', 'url(/letra.woff2)', { weight: '200 800' });
  document.fonts.add(await letra.load());
  const imagenes = await Promise.all(svgs.map(async (s) => { const i = new Image(); i.src = `data:image/svg+xml;utf8,${encodeURIComponent(s)}`; await i.decode(); return i; }));
  const lienzo = new OffscreenCanvas(ANCHO, ALTO), x = lienzo.getContext('2d', { alpha: false });
  const suave = (t) => { const u = Math.min(1, Math.max(0, t)); return 1 - (1 - u) ** 3; };
  const caja = (cx, cy, l, r) => { x.beginPath(); x.roundRect(cx - l / 2, cy - l / 2, l, l, [r, 0, r, r]); x.fill(); };
  const texto = (t, y, tam, color, a) => { x.globalAlpha = a; x.fillStyle = color; x.font = `800 ${tam}px Jakarta`; x.textAlign = 'center'; x.letterSpacing = `${-tam * 0.035}px`; x.fillText(t, ANCHO / 2, y); x.globalAlpha = 1; };
  const simbolo = (y, s, a, l = 330) => {
    x.save(); x.globalAlpha = a; x.translate(ANCHO / 2, y); x.rotate(Math.sin(s * 1.4) * 0.06); x.fillStyle = C.TREBOL;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.beginPath(); x.ellipse(sx * l * 0.24, sy * l * 0.24, l * 0.235, l * 0.235, 0, 0, 7); x.fill(); }
    x.restore();
  };
  const NUMEROS = ['0427', '1180', '0036', '2751', '0903', '1544'];
  const pinta = (s) => {
    x.fillStyle = fondo; x.fillRect(0, 0, ANCHO, ALTO);
    for (let i = 0; i < 9; i++) { x.globalAlpha = 0.1; x.fillStyle = C.TREBOL; caja(((i * 263) % 720), ((i * 197 + s * 42) % 1440) - 80, 120, 46); }
    x.globalAlpha = 1;
    /* Tres momentos de 5 s: el premio, los números y el sorteo. Cada uno entra y sale suave. */
    const m = Math.min(2, Math.floor(s / 5)), t = s - m * 5, a = suave(t / 0.45) * (1 - suave((t - 4.7) / 0.3)), sube = (1 - suave(t / 0.6)) * 70;
    if (m === 0) {
      const varios = imagenes.length > 1;
      imagenes.forEach((img, i) => {
        const e = suave((t - i * 0.25) / 0.6), l = (varios ? 236 : 430) * (0.75 + 0.25 * e), cx = varios ? [225, 495, 360][i] : 360, cy = (varios ? [510, 510, 772][i] : 590) + sube + Math.sin(s * 2.2 + i) * 8;
        x.globalAlpha = e * (1 - suave((t - 4.7) / 0.3)); x.fillStyle = forma; caja(cx, cy, l, l * 0.3); x.drawImage(img, cx - l * 0.36, cy - l * 0.36, l * 0.72, l * 0.72); x.globalAlpha = 1;
      });
      if (!imagenes.length) simbolo(590 + sube, s, a);
      texto(varios ? 'Varios premios,' : 'Conoce', 252, 66, C.MENTA, a); texto(varios ? 'una sola rifa' : 'esta rifa', 324, 66, C.BLANCO, a);
    } else if (m === 1) {
      texto('Elige', 300, 76, C.MENTA, a); texto('tus números', 382, 76, C.BLANCO, a);
      NUMEROS.forEach((n, i) => {
        const e = suave((t - 0.12 * i) / 0.4) * (1 - suave((t - 4.7) / 0.3)), elegido = t > 1.1 + i * 0.35 && i % 2 === 0, cx = 200 + (i % 2) * 320, cy = 500 + Math.floor(i / 2) * 130 + (1 - e) * 50;
        x.globalAlpha = e; x.fillStyle = elegido ? C.TREBOL : C.BLANCO; x.beginPath(); x.roundRect(cx - 140, cy - 52, 280, 104, [34, 0, 34, 34]); x.fill();
        x.fillStyle = C.NEGRO; x.font = '800 50px Jakarta'; x.letterSpacing = '0px'; x.textAlign = 'center'; x.fillText(n, cx, cy + 18); x.globalAlpha = 1;
      });
    } else {
      simbolo(480 + sube, s, a);
      texto('Sigue el sorteo', 762, 66, C.BLANCO, a); texto('en Clover', 836, 66, C.MENTA, a);
    }
    x.globalAlpha = 0.75; x.fillStyle = C.BLANCO; x.font = '600 24px Jakarta'; x.letterSpacing = '0px'; x.textAlign = 'center'; x.fillText('Video de ejemplo', 360, 164); x.globalAlpha = 1;
  };
  const partes = []; let avcC = null, fallo = null;
  const cod = new VideoEncoder({
    error: (e) => { fallo = e; },
    output: (c, meta) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); if (meta?.decoderConfig?.description) avcC = new Uint8Array(meta.decoderConfig.description.slice(0)); partes.push({ clave: c.type === 'key', b }); },
  });
  cod.configure({ codec: 'avc1.42E01F', width: ANCHO, height: ALTO, bitrate: 650_000, framerate: CUADROS, avc: { format: 'avc' }, latencyMode: 'quality' });
  for (let i = 0; i < CUADROS * SEGUNDOS; i++) {
    pinta(i / CUADROS);
    const v = new VideoFrame(lienzo, { timestamp: Math.round((i * 1e6) / CUADROS), duration: Math.round(1e6 / CUADROS) });
    cod.encode(v, { keyFrame: i % (CUADROS * 2) === 0 }); v.close();
    if (cod.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
  }
  await cod.flush();
  if (fallo || !avcC) throw fallo ?? new Error('sin avcC');
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  return { avcC: b64(avcC), partes: partes.map((p) => ({ clave: p.clave, b: b64(p.b) })) };
}

/* ---------- MP4 ---------- */
const u32 = (...n) => { const b = Buffer.alloc(4 * n.length); n.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
const u16 = (...n) => { const b = Buffer.alloc(2 * n.length); n.forEach((v, i) => b.writeUInt16BE(v, i * 2)); return b; };
const atomo = (tipo, ...p) => { const c = Buffer.concat(p); return Buffer.concat([u32(c.length + 8), Buffer.from(tipo, 'latin1'), c]); };
const MATRIZ = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
function mp4({ avcC, partes }) {
  const muestras = partes.map((p) => Buffer.from(p.b, 'base64')), n = muestras.length, dur = n * 1000, escala = CUADROS * 1000;
  const armar = (inicio) => atomo('moov',
    atomo('mvhd', u32(0, 0, 0, escala, dur, 0x10000), u16(0x100, 0), u32(0, 0), MATRIZ, u32(0, 0, 0, 0, 0, 0, 2)),
    atomo('trak',
      atomo('tkhd', u32(3, 0, 0, 1, 0, dur, 0, 0), u16(0, 0, 0, 0), MATRIZ, u32(ANCHO << 16, ALTO << 16)),
      atomo('mdia', atomo('mdhd', u32(0, 0, 0, escala, dur), u16(0x55c4, 0)), atomo('hdlr', u32(0, 0), Buffer.from('vide'), u32(0, 0, 0), Buffer.from('Clover\0')),
        atomo('minf', atomo('vmhd', u32(1, 0, 0)), atomo('dinf', atomo('dref', u32(0, 1), atomo('url ', u32(1)))),
          atomo('stbl',
            atomo('stsd', u32(0, 1), atomo('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(ANCHO, ALTO), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), atomo('avcC', Buffer.from(avcC, 'base64')))),
            atomo('stts', u32(0, 1, n, 1000)),
            atomo('stss', u32(0, partes.filter((p) => p.clave).length, ...partes.flatMap((p, i) => (p.clave ? [i + 1] : [])))),
            atomo('stsc', u32(0, 1, 1, n, 1)), atomo('stsz', u32(0, 0, n, ...muestras.map((m) => m.length))), atomo('stco', u32(0, 1, inicio)))))));
  const ftyp = atomo('ftyp', Buffer.from('isom'), u32(0x200), Buffer.from('isomiso2avc1mp41'));
  const moov = armar(ftyp.length + armar(0).length + 8);
  return Buffer.concat([ftyp, moov, atomo('mdat', ...muestras)]);
}

/* ---------- Chrome ---------- */
const servidor = createServer((q, r) => (q.url === '/letra.woff2' ? r.end(readFileSync(join(RAIZ, 'packages/tokens/fuentes/web/PlusJakartaSans-wght.woff2'))) : r.setHeader('content-type', 'text/html').end('<!doctype html><title>videos</title>')));
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const PUERTO = 9497;
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'clover-videos-'))}`, 'about:blank'], { stdio: 'ignore' });
try {
  let pestana;
  for (let i = 0; i < 50 && !pestana; i++) { await new Promise((r) => setTimeout(r, 200)); pestana = await fetch(`http://127.0.0.1:${PUERTO}/json/new?http://127.0.0.1:${servidor.address().port}/`, { method: 'PUT' }).then((r) => r.json(), () => null); }
  const ws = new WebSocket(pestana.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const espera = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); espera.get(m.id)?.(m); };
  const evaluar = (expression) => new Promise((r) => { espera.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  await new Promise((r) => setTimeout(r, 500));
  for (const [nombre, v] of Object.entries(VIDEOS)) {
    const datos = { svgs: v.dibujos.map((d) => svgDe(d, v.forma)), fondo: v.fondo, forma: v.forma, ANCHO, ALTO, CUADROS, SEGUNDOS, C: { TREBOL, MENTA, NEGRO, BLANCO } };
    const r = await evaluar(`(${codificar})(${JSON.stringify(datos)})`);
    if (!r.result?.result?.value) throw new Error(JSON.stringify(r.result?.exceptionDetails ?? r).slice(0, 600));
    const archivo = mp4(r.result.result.value); writeFileSync(join(AQUI, `${nombre}.mp4`), archivo);
    console.log(nombre, `${Math.round(archivo.length / 1024)} KB`, r.result.result.value.partes.length, 'cuadros');
  }
} finally { chrome.kill(); servidor.close(); }
process.exit(0);
