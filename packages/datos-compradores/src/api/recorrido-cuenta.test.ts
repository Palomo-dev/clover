/**
 * Regalos, gustos, avisos, idioma, país y solicitudes CONTRA UNA BASE PROPIA, recién sembrada. Omitido por defecto:
 *
 *   CLOVER_API_RECORRIDO=1 CLOVER_API_URL=http://127.0.0.1:8022 npx vitest run src/api/recorrido-cuenta.test.ts
 */
import { describe, expect, it } from 'vitest';
import type { ErrorDatos } from '../repositorio';
import { etapaRegalo } from '../regalos';
import { crearRepositorioApi, type RepositorioApi } from './index';

const ACTIVO = process.env.CLOVER_API_RECORRIDO === '1';
const BASE = (process.env.CLOVER_API_URL ?? 'http://127.0.0.1:8022').replace(/\/+$/, '');
const CORRIDA = Date.now().toString(36);
const decir = (...x: unknown[]) => console.warn('[cuenta]', ...x.map((y) => (typeof y === 'string' ? y : JSON.stringify(y))));
const razon = (e: unknown): unknown => ({ falla: [(e as ErrorDatos).codigo, (e as ErrorDatos).message, (e as ErrorDatos).detalle] });
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pide y deja a la vista la respuesta tal cual, para poder contar un fallo con exactitud. */
async function crudo(metodo: string, ruta: string, token?: string, cuerpo?: unknown): Promise<{ estado: number; json: Record<string, unknown> }> {
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}) },
    ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
  });
  const texto = await r.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    json = { texto: texto.slice(0, 200) };
  }
  return { estado: r.status, json };
}

async function codigoDelBuzon(destino: string): Promise<string> {
  const buzon = (await crudo('GET', `/ensayo/buzon?destino=${encodeURIComponent(destino)}`)).json as unknown as { cuerpo: string; creado_en: string }[];
  const ultimo = [...buzon].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0];
  return /\b(\d{6})\b/.exec(ultimo?.cuerpo ?? '')?.[1] ?? '';
}

/** Entra con el repositorio y guarda el token que recibe, para las peticiones sueltas. */
async function entrar(correo: string): Promise<{ repo: RepositorioApi; token: string }> {
  let token = '';
  const repo = crearRepositorioApi({
    baseUrl: BASE,
    intervaloPagoMs: 300,
    fetch: async (u, i) => {
      const r = await fetch(u, i);
      const t = /"(?:token|token_acceso|access_token)":\s*"([^"]+)"/.exec(await r.clone().text().catch(() => ''))?.[1];
      if (t) token = t;
      return r;
    },
  });
  await repo.enviarCodigo(correo);
  await repo.verificarCodigo(correo, await codigoDelBuzon(correo));
  return { repo, token };
}

describe.skipIf(!ACTIVO)('cuenta y comunidad contra una base propia', () => {
  it('regalo: sale, deja los datos, dice que no llegó y confirma', async () => {
    const rifador = await entrar('andres.gomez@ejemplo.com');
    const gente = await Promise.all(['laura', 'andres.m', 'pao.v', 'juanca88', 'diana.s', 'karen.h'].map((x) => entrar(`${x}@ejemplo.com`)));
    const nuevo = await crudo('POST', '/rifador/rifas/RF-00142/regalos', rifador.token, {
      tipo: 'bono', descripcion: 'Motos del Valle', valor: 100_000, cantidad: 6, ahora_mismo: true, acepta: true, clave_cliente: CORRIDA,
    });
    decir('programar', nuevo.estado, nuevo.json);
    expect(nuevo.estado).toBe(201);
    const codigo = String(nuevo.json.codigo);
    const laura = gente[0];
    if (!laura) throw new Error('sin laura');
    decir('de la rifa', await laura.repo.regalosDeRifa('RF-00142').catch(razon));
    let suyo = await laura.repo.regalo(codigo);
    for (let i = 0; i < 50 && !['entregando', 'cumplido'].includes(suyo.estado); i += 1) {
      await pausa(4000);
      suyo = await laura.repo.regalo(codigo);
    }
    decir('prueba pública', await crearRepositorioApi({ baseUrl: BASE }).pruebaRegalo(codigo).catch(razon));
    const todos = await Promise.all(gente.map((g) => g.repo.regalo(codigo)));
    decir('cómo le fue a cada quien', todos.map((r) => [r.estado, r.participas, r.miPuesto, r.mio?.estado, etapaRegalo(r, new Date())]));
    const i = todos.findIndex((r) => r.mio?.puede.dejarDatos);
    const quien = gente[i];
    if (!quien) throw new Error('No le salió a nadie con cuenta');
    decir('te salió, crudo', (await crudo('GET', `/regalos/${codigo}`, quien.token)).json);
    decir('correo malo', await quien.repo.dejarDatosRegalo(codigo, { correo: 'no-es-correo' }).catch(razon));
    const con = await quien.repo.dejarDatosRegalo(codigo, { correo: 'regalo@ejemplo.com' });
    decir('con datos', con.mio);
    expect(con.mio?.estado).toBe('por_entregar');
    decir('confirmar antes de tiempo', await quien.repo.confirmarRegalo(codigo).catch(razon));
    const ronda = await crudo('GET', `/rifador/regalos/${codigo}`, rifador.token);
    const ganador = (ronda.json.ganadores as { id: string; estado: string }[]).find((g) => g.estado === 'por_entregar');
    const foto = new FormData();
    foto.append('archivo', new Blob([PNG], { type: 'image/png' }), 'comprobante.png');
    foto.append('proposito', 'prueba_regalo');
    const subida = await fetch(`${BASE}/archivos`, { method: 'POST', headers: { authorization: `Bearer ${rifador.token}` }, body: foto });
    const archivo = (await subida.json()) as { referencia?: string };
    decir('archivo', subida.status, archivo);
    const prueba = await crudo('POST', `/rifador/regalos/${codigo}/ganadores/${ganador?.id}/prueba`, rifador.token, { archivo_ref: archivo.referencia });
    decir('prueba', prueba.estado, prueba.json);
    const enviado = await quien.repo.regalo(codigo);
    decir('enviado', enviado.mio, etapaRegalo(enviado, new Date()));
    decir('abrir la prueba', (await crudo('GET', `/regalos/${codigo}/ganadores/${ganador?.id}/archivo`, quien.token)).estado);
    const reclamo = await quien.repo.avisarRegaloNoLlego(codigo, { motivo: 'no_veo', detalle: 'Revisé el correo y nada.' }).catch(razon);
    decir('no llegó', reclamo);
    decir('no llegó otra vez', await quien.repo.avisarRegaloNoLlego(codigo, { motivo: 'no_veo' }).catch(razon));
    decir('confirmado', await quien.repo.confirmarRegalo(codigo, { mensaje: 'Llegó perfecto.', mostrar: true }).catch(razon));
    decir('mis regalos', (await quien.repo.regalos()).map((r) => [r.id, r.estado, r.mio?.estado, etapaRegalo(r, new Date())]));
    for (const que of ['lista', 'documento'] as const) decir(que, await quien.repo.descargarPruebaRegalo(codigo, que).then((d) => [d.nombre, d.tipo, d.contenido.size], razon));
    decir('avisos', await quien.repo.avisos(), await quien.repo.avisosNoLeidos());
    const [primero] = (await quien.repo.avisos({ soloNoLeidos: true })).avisos;
    if (primero) decir('leído', await quien.repo.leerAviso(primero.id));
    expect(await quien.repo.leerTodosLosAvisos()).toBe(0);
  }, 300_000);

  it('gustos, por qué, no me interesa, idioma y país', async () => {
    const { repo, token } = await entrar('laura@ejemplo.com');
    const g = await repo.gustos();
    decir('gustos', g);
    const cat = g.agregar[0]?.codigo ?? g.categorias[0]?.codigo;
    if (cat) decir('agregada', (await repo.ajustarGusto(cat, { elegida: true, ajuste: 'mas' })).categorias);
    expect((await repo.guardarGustos({ aprender: false, distinto: false }))).toMatchObject({ aprender: false, mostrar: { distinto: false } });
    await repo.guardarGustos({ aprender: true, distinto: true });
    const videos = await repo.descubrir();
    decir('videos', videos.map((v) => [v.video.id, v.rifa.id]));
    for (const v of [videos.find((x) => !x.rifa.esCombo), videos.find((x) => x.rifa.esCombo)]) {
      if (!v) continue;
      const p = await repo.porQueVideo(v.video.id);
      decir('por qué', p);
      const motivo = p.motivos[0];
      if (motivo) decir('no me interesa', await repo.noMeInteresa(v.video.id, [{ motivo, ...(p.premios?.[0] ? { premios: [p.premios[0].id] } : {}) }]).catch(razon));
    }
    decir('borrado', (await repo.borrarGustos()).categorias);
    decir('sin sesión', await crearRepositorioApi({ baseUrl: BASE }).porQueVideo(videos[0]?.video.id ?? 'x').catch(razon));
    decir('idiomas y países', await repo.idiomas(), await repo.paises(), await repo.region());
    expect(await repo.guardarRegion({ idioma: 'en' })).toMatchObject({ idioma: 'en' });
    decir('otro país', await repo.guardarRegion({ pais: 'MX' }).catch(razon), (await crudo('GET', '/perfil', token)).estado);
    decir('avísame', await repo.avisarmeDePais('MX').catch(razon));
    decir('legal', await repo.textoLegal('terminos', { idioma: 'en' }).catch(razon));
    decir('por aceptar', await repo.textosPorAceptar().catch(razon));
    await repo.guardarRegion({ idioma: 'es' });
  }, 120_000);

  it('solicitud de mensaje, leerla no avisa; enlace de grupo sin sesión', async () => {
    const [a, b] = [await entrar('andres.m@ejemplo.com'), await entrar('diana.s@ejemplo.com')];
    const [ca, cb] = [await a.repo.perfilComprador('andres.m'), await b.repo.perfilComprador('diana.s')];
    decir('enviada', await a.repo.enviarMensaje(`nueva-${cb.id}`, `Hola, ${CORRIDA}`).catch(razon));
    const s = (await b.repo.solicitudesMensajes()).find((x) => x.contraparteId === ca.id);
    decir('solicitud', s);
    if (s) {
      decir('b la abre', await b.repo.mensajes(s.id));
      const deA = (await a.repo.conversaciones()).find((c) => c.contraparteId === cb.id);
      if (deA) decir('a mira después', deA, (await crudo('GET', `/conversaciones/${deA.id}/mensajes`, a.token)).json);
      if (deA) decir('a insiste', await a.repo.enviarMensaje(deA.id, 'Otro más').catch(razon));
      await b.repo.responderSolicitudMensaje(s.id, true);
      expect((await b.repo.solicitudesMensajes()).some((x) => x.id === s.id)).toBe(false);
    }
    const grupo = await a.repo.crearGrupo(`G ${CORRIDA}`, [], { descripcion: 'De prueba', publico: true, categoria: 'motos' });
    const codigo = grupo.enlaceInvitacion.split('/').pop() ?? '';
    decir('enlace sin sesión', await crearRepositorioApi({ baseUrl: BASE }).grupoPorEnlace(codigo).catch(razon), await b.repo.grupoPorEnlace(codigo).catch(razon));
    decir('enlace malo', await b.repo.grupoPorEnlace('NOEXISTE').catch(razon));
    decir('pide', (await b.repo.unirseAGrupo(grupo.id, codigo)).estado);
    await b.repo.retirarseDeGrupo(grupo.id);
    expect((await b.repo.grupoPorEnlace(codigo)).estado).toBe('fuera');
  }, 120_000);
});

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
