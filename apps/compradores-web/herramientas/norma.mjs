// Norma de Coljuegos (plan A-01 a A-14) en vivo contra la API, con Chrome sin ventana y un perfil temporal que se borra.
//
// Uso (desde apps/compradores-web, con el servidor en 3101 y la API en 8000):
//   node herramientas/norma.mjs compra --token=<t> [--negar] [--ancho=1440]
//       A-08: reserva y paga en RF-00142 con la ubicación concedida (Medellín, por CDP) o negada (--negar) y dice si
//       `ubicacion` viajó en POST /rifas/{codigo}/reservas y POST /reservas/{id}/pagos. Con ubicación paga y abre C12
//       del boleto nuevo (sin premio). Imprime el id del boleto y su código.
//   node herramientas/norma.mjs sesion --token=<t> --correo=<correo de esa cuenta> [--ancho=1440]
//       A-06: en C4 con dos números elegidos abre OTRA sesión de la misma cuenta por la API (código del buzón de
//       ensayo), pulsa «Reservar» y espera el aviso; «Ingresar de nuevo», ingresa con un código nuevo y comprueba que
//       vuelve a C4 con la selección. Imprime el token nuevo (el anterior ya no sirve).
//   node herramientas/norma.mjs fotos --token=<t> --boleto=<id> --codigo=<código corto> [--ancho=1440|390]
//       Capturas de capturas/norma/. La API todavía no expone la huella, `estado_coljuegos` ni `ventas_suspendidas`:
//       se agregan a SUS respuestas en el navegador (Fetch de CDP) para ver cómo se ven; nada cambia en la API.
//
// Nunca usa la cuenta de Laura (la sesión única cerraría su sesión en otros dispositivos).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const WEB = 'http://localhost:3101';
const API = 'http://127.0.0.1:8000';
const RIFA = 'RF-00142';
const MEDELLIN = { latitude: 6.2442, longitude: -75.5812, accuracy: 30 };
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CARPETA = join(RAIZ, 'capturas', 'norma');

const argv = process.argv.slice(2);
const modo = argv[0];
const opcion = (n) => argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
let token = opcion('token');
const ancho = Number(opcion('ancho') ?? 1440);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
if (!['compra', 'sesion', 'fotos'].includes(modo ?? '') || !token) {
  console.error('Uso: node herramientas/norma.mjs compra|sesion|fotos --token=<t> […]');
  process.exit(2);
}

// ---- API de ensayo: abrir otra sesión con el código del buzón ---------------------------------
async function codigoDelBuzon(correo, desde) {
  for (let i = 0; i < 20; i++) {
    const lista = await (await fetch(`${API}/ensayo/buzon?destino=${encodeURIComponent(correo)}`)).json();
    // El buzón viene del más nuevo al más viejo.
    const ultimo = lista.filter((m) => Date.parse(m.creado_en) >= desde).sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0];
    const m = ultimo && /(\d{6})/.exec(ultimo.cuerpo);
    if (m) return m[1];
    await espera(500);
  }
  throw new Error('No llegó el código al buzón de ensayo');
}
/** Cuándo se pidió el último código (la API pide esperar un minuto para reenviar). */
let ultimoCodigo = 0;
async function otraSesion(correo) {
  // Si se pidió un código hace menos de un minuto, la API pide esperar: se reintenta.
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${API}/acceso/codigos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ canal: 'correo', destino: correo }) });
    if (r.ok) break;
    await espera(5000);
  }
  const desde = Date.now() - 2000;
  ultimoCodigo = Date.now();
  const codigo = await codigoDelBuzon(correo, desde);
  const r = await fetch(`${API}/acceso/sesiones`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ canal: 'correo', destino: correo, codigo, app: 'compradores' }),
  });
  return (await r.json()).token;
}

// ---- Chrome -------------------------------------------------------------------------------------
const perfil = mkdtempSync(join(tmpdir(), 'cw-norma-'));
const puerto = 9600 + Math.floor(Math.random() * 150);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });

async function navegador() {
  for (let i = 0; i < 50; i++) {
    try {
      return (await (await fetch(`http://127.0.0.1:${puerto}/json/version`)).json()).webSocketDebuggerUrl;
    } catch {
      await espera(200);
    }
  }
  throw new Error('Chrome no respondió');
}

let salida = 0;
try {
  const ws = new WebSocket(await navegador());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let n = 0;
  const pendientes = new Map();
  const oyentes = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendientes.has(m.id)) {
      pendientes.get(m.id)(m);
      pendientes.delete(m.id);
    } else if (m.method) for (const o of oyentes) o(m);
  });
  let sesionPagina;
  const cdp = (method, params = {}, deNavegador = false) =>
    new Promise((ok, mal) => {
      const id = ++n;
      pendientes.set(id, (m) => (m.error ? mal(new Error(`${method}: ${m.error.message}`)) : ok(m.result)));
      ws.send(JSON.stringify({ id, method, params, ...(deNavegador ? {} : { sessionId: sesionPagina }) }));
    });

  const { targetInfos } = await cdp('Target.getTargets', {}, true);
  const pagina = targetInfos.find((t) => t.type === 'page');
  sesionPagina = (await cdp('Target.attachToTarget', { targetId: pagina.targetId, flatten: true }, true)).sessionId;
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');

  // Peticiones a la API con cuerpo (para ver si `ubicacion` viajó).
  const enviadas = [];
  oyentes.push((m) => {
    if (m.method === 'Network.requestWillBeSent' && m.params.request.url.startsWith(API) && !['GET', 'OPTIONS'].includes(m.params.request.method)) {
      enviadas.push({ id: m.params.requestId, metodo: m.params.request.method, url: m.params.request.url, cuerpo: m.params.request.postData ?? null });
    }
  });
  const errores = [];
  oyentes.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
  });

  const evaluar = async (expresion) => {
    const r = await cdp('Runtime.evaluate', { expression: expresion, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const esperar = async (expresion, ms = 15000, que = expresion) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if (await evaluar(expresion).catch(() => false)) return;
      await espera(250);
    }
    throw new Error(`No pasó a tiempo: ${que}`);
  };
  const ruta = () => evaluar('location.pathname + location.search');
  const ir = async (r, ms = 2500) => {
    await cdp('Page.navigate', { url: `${WEB}${r}` });
    await esperar('document.readyState === "complete"');
    await espera(ms);
  };
  /** Clic al primer botón o enlace visible cuyo texto o aria-label coincide. */
  const clic = (texto) =>
    evaluar(`(() => {
      const t = ${JSON.stringify(texto)};
      const visibles = [...document.querySelectorAll('button, a, [role="gridcell"], label')].filter((b) => b.offsetParent !== null || b.getClientRects().length);
      const el = visibles.find((b) => (b.getAttribute('aria-label') ?? '') === t || b.textContent.trim() === t || b.textContent.trim().startsWith(t));
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    })()`);
  const escribir = async (selector, texto) => {
    await evaluar(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await cdp('Input.insertText', { text: texto });
  };
  const dimension = async (w) => {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: w < 768 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 768 });
    if (w < 768) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  };
  const foto = async (nombre, selector) => {
    if (selector) await evaluar(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'center' })`).catch(() => undefined);
    await espera(400);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    mkdirSync(CARPETA, { recursive: true });
    const archivo = join(CARPETA, `${nombre}-${ancho}.png`);
    writeFileSync(archivo, Buffer.from(data, 'base64'));
    console.log(`  foto: capturas/norma/${nombre}-${ancho}.png`);
  };
  const ponerToken = async (t) => {
    await ir('/rifas', 500);
    await evaluar(`localStorage.setItem('clover-compradores-token', ${JSON.stringify(t)}); localStorage.setItem('clover-compradores-sesion', 'si'); true`);
  };
  const ubicacion = async (dar) => {
    if (dar) {
      await cdp('Browser.grantPermissions', { origin: WEB, permissions: ['geolocation'] }, true);
      await cdp('Emulation.setGeolocationOverride', MEDELLIN);
    } else {
      await cdp('Browser.setPermission', { origin: WEB, permission: { name: 'geolocation' }, setting: 'denied' }, true);
    }
  };
  /** Elige `cuantos` números disponibles de C4 (si el bloque que abre está agotado, va al primero con disponibles). */
  const elegirNumeros = async (cuantos) => {
    await esperar('document.querySelectorAll(\'[role="gridcell"]\').length > 0', 20000, 'cuadrícula de C4');
    const libresYa = await evaluar('document.querySelectorAll(\'[role="gridcell"]:not([aria-disabled])\').length');
    if (libresYa < cuantos) {
      await evaluar(`(() => {
        const b = [...document.querySelectorAll('.cw-num__bloque')].find((r) => r.offsetParent !== null && !r.disabled && /\\d+ libres?$/.test(r.textContent) && Number(/(\\d+) libres?$/.exec(r.textContent)[1]) >= ${cuantos});
        b?.click();
        return Boolean(b);
      })()`);
    }
    await esperar(`document.querySelectorAll('[role="gridcell"]:not([aria-disabled])').length >= ${cuantos}`, 20000, 'números libres en C4');
    const elegidos = [];
    for (let i = 0; i < cuantos; i++) {
      // Uno por uno, como una persona: cada clic ve la selección anterior.
      elegidos.push(
        await evaluar(`(() => {
          const c = [...document.querySelectorAll('[role="gridcell"]:not([aria-disabled])')].filter((x) => x.getAttribute('aria-selected') !== 'true').pop();
          c.click();
          return c.textContent.trim();
        })()`),
      );
      await espera(400);
    }
    return elegidos;
  };
  /** Cuerpo JSON de la última petición a la API cuya URL coincide (si el evento no lo trajo, se pide a Chrome). */
  const cuerpoDe = async (re) => {
    const p = [...enviadas].reverse().find((x) => re.test(x.url));
    if (!p) return undefined;
    const texto = p.cuerpo ?? (await cdp('Network.getRequestPostData', { requestId: p.id }).then((r) => r.postData).catch(() => null));
    return texto ? JSON.parse(texto) : null;
  };

  await dimension(ancho);

  if (modo === 'compra') {
    const negar = argv.includes('--negar');
    await ponerToken(token);
    await ubicacion(!negar);
    await ir(`/rifas/${RIFA}/numeros`);
    const numeros = await elegirNumeros(1);
    console.log(`C4: elegido ${numeros.join(', ')}`);
    await clic('Reservar');
    await esperar('/\\/compra\\/[^/]+\\/(pago|registro)/.test(location.pathname)', 20000, 'C6 después de reservar');
    const reserva = await cuerpoDe(/\/rifas\/[^/]+\/reservas$/);
    console.log(`POST /rifas/${RIFA}/reservas · ubicacion: ${JSON.stringify(reserva?.ubicacion ?? null)}`);
    console.log(`C6: ${await ruta()}`);
    await espera(2500);
    if (negar) {
      const aviso = await evaluar(`[...document.querySelectorAll('.cl-aviso, .cw-tarjeta')].map((a) => a.textContent.trim()).find((t) => /ubicación/.test(t)) ?? null`);
      console.log(`C6 · aviso de ubicación: ${aviso}`);
      await foto('C6-ubicacion-negada', '.cw-com__form');
      await clic('Salir de la compra').catch(() => undefined);
    } else {
      await clic('PSE');
      await espera(300);
      await clic('Pagar');
      await esperar('!!document.querySelector(".cw-pasarela .cl-btn--compra")', 10000, 'pasarela');
      await evaluar('document.querySelector(".cw-pasarela .cl-btn--compra").click(), true');
      await esperar('/\\/boleto$/.test(location.pathname)', 60000, 'C7');
      const pago = await cuerpoDe(/\/reservas\/[^/]+\/pagos$/);
      console.log(`POST /reservas/{id}/pagos · ubicacion: ${JSON.stringify(pago?.ubicacion ?? null)} · medio: ${pago?.medio ?? '?'}`);
      await esperar('!!document.querySelector(".cl-boleto")', 20000, 'boleto en C7');
      const boleto = await evaluar(`(async () => {
        const r = await fetch(${JSON.stringify(`${API}/boletos?por_pagina=100`)}, { headers: { authorization: 'Bearer ' + localStorage.getItem('clover-compradores-token') } });
        const d = await r.json();
        const boletos = (d.items ?? []).flatMap((i) => i.boletos ?? []);
        const b = boletos.find((x) => x.numero_texto === ${JSON.stringify(numeros[0])});
        return b ? { id: b.id, codigo: b.codigo_corto ?? b.codigo_verificacion } : null;
      })()`);
      console.log(`Boleto nuevo: ${JSON.stringify(boleto)}`);
      const huella = await evaluar('!!document.querySelector(\'[aria-label="Huella del boleto"]\')');
      console.log(`C7 · huella visible: ${huella} (la API todavía no manda hash_boleto)`);
      if (boleto) {
        await ir(`/boletos/${boleto.id}/premio`, 4000);
        const estado = await evaluar(`document.querySelector('.cl-estado__titulo')?.textContent ?? document.querySelector('h1')?.textContent ?? ''`);
        console.log(`C12 sin premio: «${estado}»`);
        await foto('C12-sin-premio', '.cl-estado');
      }
    }
  }

  if (modo === 'sesion') {
    const correo = opcion('correo');
    if (!correo) throw new Error('Falta --correo=');
    await ponerToken(token);
    await ir(`/rifas/${RIFA}/numeros`);
    const numeros = await elegirNumeros(2);
    console.log(`C4: elegidos ${numeros.join(', ')} (sin reservar)`);
    await espera(800);
    const nuevo = await otraSesion(correo);
    console.log('Otra sesión de la misma cuenta abierta por la API (como si fuera el celular).');
    await clic('Reservar');
    await esperar('!!document.querySelector(\'[role="dialog"]\')', 15000, 'aviso de sesión reemplazada');
    const dialogo = await evaluar('document.querySelector(\'[role="dialog"]\').innerText');
    console.log(`Aviso: ${dialogo.replace(/\n+/g, ' | ')}`);
    await foto('sesion-reemplazada');
    await clic('Ingresar de nuevo');
    await esperar('location.pathname === "/ingresar"', 10000, '/ingresar');
    console.log(`Lleva a: ${await ruta()}`);
    // Vuelve a ingresar con un código nuevo (otra vez la sesión única: la del paso anterior queda cerrada).
    await espera(1500);
    await clic('Correo');
    await espera(300);
    await escribir('input[type="email"]', correo);
    // Ingresar pide decir que se tienen 18 años o más.
    await evaluar('document.querySelector("main .cl-casilla input:not(:checked)")?.click()');
    // La API pide esperar un minuto entre códigos (`ESPERA_PARA_REENVIAR`).
    await espera(Math.max(0, ultimoCodigo + 62000 - Date.now()));
    const desde = Date.now() - 2000;
    await clic('Enviar código');
    const codigo = await codigoDelBuzon(correo, desde);
    await esperar('!!document.querySelector(\'[aria-label="Cifra 1"]\')', 10000, 'campo del código');
    await escribir('[aria-label="Cifra 1"]', codigo);
    const volver = decodeURIComponent(/volver=([^&]+)/.exec(await ruta())?.[1] ?? '');
    await esperar(`location.pathname + location.search === ${JSON.stringify(volver)}`, 20000, `volver a ${volver}`);
    await espera(4000);
    const enC6 = /\/compra\/[^/]+\/pago/.test(volver);
    const texto = await evaluar('document.body.innerText');
    const siguen = numeros.filter((x) => texto.includes(x));
    console.log(`Al volver: ${await ruta()} · ${enC6 ? 'la reserva' : 'la selección'} con ${siguen.join(', ') || 'NADA'} (antes: ${numeros.join(', ')})`);
    if (siguen.length !== numeros.length) salida = 1;
    await foto('sesion-de-vuelta', enC6 ? '.cw-com__lado' : '.cw-num__tuyos');
    token = await evaluar("localStorage.getItem('clover-compradores-token')");
    console.log(`Token vigente ahora: ${token}`);
    void nuevo;
  }

  if (modo === 'fotos') {
    const boletoId = opcion('boleto');
    const codigo = opcion('codigo');
    if (!boletoId || !codigo) throw new Error('Faltan --boleto= y --codigo=');
    const hash = createHash('sha256').update(`muestra:${codigo}`).digest('hex');
    // Lo que la API todavía no manda, agregado a sus respuestas en este navegador.
    let reglas = {};
    await cdp('Fetch.enable', { patterns: [{ urlPattern: `${API}/*`, requestStage: 'Response' }] });
    oyentes.push(async (m) => {
      if (m.method !== 'Fetch.requestPaused' || m.sessionId !== sesionPagina) return;
      const { requestId, request, responseStatusCode, responseHeaders = [] } = m.params;
      const url = new URL(request.url);
      const cambiar = request.method === 'GET' && responseStatusCode === 200 && !url.pathname.endsWith('/eventos') ? cambioPara(url.pathname) : null;
      if (!cambiar) return void cdp('Fetch.continueRequest', { requestId }).catch(() => undefined);
      try {
        const { body, base64Encoded } = await cdp('Fetch.getResponseBody', { requestId });
        const json = JSON.parse(base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body);
        cambiar(json);
        const cabeceras = responseHeaders.filter((c) => !/^(content-length|content-encoding|etag)$/i.test(c.name));
        await cdp('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: cabeceras, body: Buffer.from(JSON.stringify(json)).toString('base64') });
      } catch {
        await cdp('Fetch.continueRequest', { requestId }).catch(() => undefined);
      }
    });
    const conHuella = (x) => {
      if (Array.isArray(x)) return x.forEach(conHuella);
      if (x && typeof x === 'object') {
        const cod = x.codigo_verificacion ?? x.codigo_corto ?? x.codigo;
        if (typeof cod === 'string' && /CLV-/.test(cod) && ('numero' in x || 'numero_texto' in x)) x.hash_boleto = hash;
        Object.values(x).forEach(conHuella);
      }
    };
    const cambioPara = (p) => {
      if (reglas.huella && /^\/boletos(\/|$)/.test(p)) return conHuella;
      if (reglas.verificador !== undefined && p.startsWith('/verificador/')) return (j) => Object.assign(j, { hash, hash_coincide: reglas.verificador });
      if (reglas.pausa && (p === `/rifas/${RIFA}` || p === `/rifas/${RIFA}/conteos`)) return (j) => Object.assign(j, { ventas_suspendidas: { motivo: reglas.pausa } });
      if (reglas.noVendido && p === `/rifas/${RIFA}/numeros/rango`) {
        // Después del cierre: lo que no se vendió pasa a N (No vendido).
        const marcar = (x) => {
          if (Array.isArray(x)) return x.forEach(marcar);
          if (x && typeof x === 'object') {
            if (x.estado === 'disponible' && 'tuyo' in x && !x.tuyo) x.estado_coljuegos = 'N';
            Object.values(x).forEach(marcar);
          }
        };
        return marcar;
      }
      return null;
    };

    await ponerToken(token);
    const fotos = [
      { nombre: 'C7-huella', reglas: { huella: true }, ruta: `/compra/${boletoId}/boleto`, foco: '[aria-label="Huella del boleto"]' },
      { nombre: 'C10-huella', reglas: { huella: true }, ruta: `/boletos/${boletoId}`, foco: '[aria-label="Huella del boleto"]' },
      { nombre: 'C15-huella-coincide', reglas: { verificador: true }, ruta: `/verificar?codigo=${codigo}`, foco: '[aria-label="Huella del boleto"]' },
      { nombre: 'C15-huella-no-coincide', reglas: { verificador: false }, ruta: `/verificar?codigo=${codigo}`, foco: '[aria-label="Huella del boleto"]' },
      { nombre: 'C2-ventas-en-pausa', reglas: { pausa: 'Coljuegos pidió revisar esta rifa.' }, ruta: `/rifas/${RIFA}`, foco: ancho < 768 ? '#c2-pausa-movil' : '#c2-pausa' },
      { nombre: 'C4-ventas-en-pausa', reglas: { pausa: 'Coljuegos pidió revisar esta rifa.' }, ruta: `/rifas/${RIFA}/numeros`, foco: '#c4-pausa' },
      { nombre: 'C4-no-vendido', reglas: { noVendido: true }, ruta: `/rifas/${RIFA}/numeros`, foco: '.cw-num__leyenda', bloque: '0700' },
    ];
    const solo = opcion('solo');
    for (const f of fotos.filter((x) => !solo || x.nombre === solo)) {
      reglas = f.reglas;
      await ir(f.ruta, 4500);
      if (f.bloque) {
        // El bloque que abre C4 está agotado: se va a uno con números sin vender.
        await evaluar(`[...document.querySelectorAll('.cw-num__bloque')].find((r) => r.offsetParent !== null && r.textContent.startsWith(${JSON.stringify(f.bloque)}))?.click()`);
        await espera(2500);
      }
      const hay = await evaluar(`!!document.querySelector(${JSON.stringify(f.foco)})`);
      console.log(`${f.nombre}: ${hay ? 'se ve' : 'NO SE VE'} (${f.foco})`);
      if (!hay) salida = 1;
      await foto(f.nombre, f.foco);
    }
    reglas = {};
  }

  if (argv.includes('--depurar')) for (const e of enviadas) console.log(`  ${e.metodo} ${e.url} · cuerpo en el evento: ${e.cuerpo ? 'sí' : 'no'}`);
  if (errores.length) {
    console.log(`Excepciones en la página: ${errores.join(' · ')}`);
    salida = 1;
  }
  ws.close();
} catch (e) {
  console.error(`Falló: ${e.message}`);
  salida = 1;
} finally {
  chrome.kill();
  // Chrome tarda en soltar los archivos del perfil: se reintenta hasta borrarlo.
  for (let i = 0; i < 10; i++) {
    await espera(800);
    try {
      rmSync(perfil, { recursive: true, force: true });
      break;
    } catch {
      /* todavía en uso */
    }
  }
}
process.exit(salida);
