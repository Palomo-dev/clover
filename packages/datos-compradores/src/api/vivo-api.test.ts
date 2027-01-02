/** El en vivo contra un servidor falso: qué se lee, qué se manda y que el pulso sale sin sesión. */
import { describe, expect, it } from 'vitest';
import { crearRepositorioApi } from './index';
import { errorApi, errorDe, repoDePrueba } from './prueba-servidor';

const RUTA = '/rifas/RF-00142/en-vivo';
const comentario = (id: number, mas: object = {}) => ({ id, autor: 'comprador', alias: 'andres.m', foto_url: null, texto: '¡Qué belleza!', responde_a: null, en: '2027-01-09T19:10:00-05:00', ...mas });
const PULSO = {
  en_vivo: true,
  estado: 'en_vivo',
  inicio: '2027-01-09T19:00:00-05:00',
  video: 'https://stream.ejemplo.com/uno.m3u8',
  llega_video: true,
  conectados: 128,
  me_gusta: 842,
  vendidos: 640,
  disponibles: 360,
  en_venta: false,
  fijado: 7,
  comentarios: [comentario(7), comentario(8, { autor: 'rifador', alias: 'Motos del Valle', foto_url: '/fotos/mv.jpg', responde_a: 7 }), comentario(9, { autor: 'raro' })],
};
const PAGINA = {
  rifa: { codigo: 'RF-00142', nombre_premio: 'Moto Yamaha MT-03 2027', foto_url: '/fotos/moto.jpg', precio_boleto: 80000, compra_minima: 1, disponibles: 360, vendidos: 640, fecha_sorteo: '2027-02-05T23:00:00-05:00', en_venta: true, estado: 'en_venta' },
  rifador: { codigo: 'US-200005', nombre: 'Motos del Valle', verificado: true, foto_url: null },
  programado_para: '2027-01-09T19:00:00-05:00',
  anterior: { estado: 'lista', video: 'https://stream.ejemplo.com/viejo.m3u8', visible: true, duracion_segundos: 2280, fecha: '2027-01-02T19:00:00-05:00', hasta: '2027-04-02' },
  ahora: { en_vivo: false, estado: 'terminado', comentarios: [] },
  mio: { sigue: true, me_gusta: false, recordar: true, puede_comentar: true, es_mio: false },
  motivos_reporte: [{ codigo: 'ofende', texto: 'Ofende o amenaza' }],
};

describe('en vivo contra la API', () => {
  it('lee la página, con la grabación y lo de quien mira', async () => {
    const { repo } = repoDePrueba({ [`GET ${RUTA}`]: { cuerpo: PAGINA } });
    const p = await repo.enVivo('RF-00142');
    expect(p.rifa).toMatchObject({ id: 'RF-00142', nombre: 'Moto Yamaha MT-03 2027', foto: 'http://api.prueba/fotos/moto.jpg', precioBoleto: 80000, enVenta: true });
    expect(p.rifador).toEqual({ id: 'US-200005', nombre: 'Motos del Valle', verificado: true });
    expect(p.anterior).toMatchObject({ video: 'https://stream.ejemplo.com/viejo.m3u8', duracionSegundos: 2280 });
    expect(Date.parse(p.programadoPara ?? '')).toBe(Date.parse('2027-01-09T19:00:00-05:00'));
    expect(p.mio).toEqual({ sigue: true, meGusta: false, recordar: true, puedeComentar: true, esMio: false });
    expect(p.ahora).toEqual({ enVivo: false, estado: 'terminado' });
  });

  it('sin nada programado ni grabado, no inventa: esos datos no están', async () => {
    const { repo } = repoDePrueba({ [`GET ${RUTA}`]: { cuerpo: { ...PAGINA, programado_para: null, anterior: null, mio: null } } }, { sinSesion: true });
    const p = await repo.enVivo('RF-00142');
    expect(['programadoPara', 'anterior', 'mio'].filter((k) => k in p)).toEqual([]);
  });

  const AL_AIRE = (unoDe: number) => ({ ...PAGINA, mio: undefined, ahora: { ...PULSO, presencia: { uno_de: unoDe }, cada_ms: unoDe > 1 ? 5000 : 2000 } });
  const MIO = { cuerpo: { ...PAGINA.mio, oculta: false } };

  it('la página es la de todos, pedida sin sesión, y lo de quien mira va aparte', async () => {
    const { repo, llamadas } = repoDePrueba({ [`GET ${RUTA}/publico`]: { cuerpo: AL_AIRE(1) }, [`GET ${RUTA}/mio`]: MIO });
    const p = await repo.enVivo('RF-00142');
    expect(p.mio).toEqual({ sigue: true, meGusta: false, recordar: true, puedeComentar: true, esMio: false });
    expect(p.ahora).toMatchObject({ cadaMs: 2000 });
    expect('unoDe' in p.ahora || 'mioPendiente' in p).toBe(false);
    expect(llamadas.map((l) => [l.ruta.slice(RUTA.length), l.autorizacion !== undefined])).toEqual([['/publico', false], ['/mio', true]]);
  });

  it('con mucha gente, lo de quien mira no se pide al entrar: queda pendiente', async () => {
    const { repo, llamadas } = repoDePrueba({ [`GET ${RUTA}/publico`]: { cuerpo: AL_AIRE(42) }, [`GET ${RUTA}/mio`]: MIO });
    const p = await repo.enVivo('RF-00142');
    expect(p.ahora).toMatchObject({ unoDe: 42, cadaMs: 5000 });
    expect([p.mioPendiente, p.mio, llamadas.length]).toEqual([true, undefined, 1]);
    expect(await repo.mioEnVivo('RF-00142')).toMatchObject({ sigue: true });
  });

  it('trae el otro camino del video solo si lo hay', async () => {
    const con = (video_respaldo: unknown) => repoDePrueba({ [`GET ${RUTA}/pulso`]: { cuerpo: { ...PULSO, video_respaldo } } }).repo.pulsoEnVivo('RF-00142');
    expect(await con('https://video.ejemplo.com/uno.m3u8')).toMatchObject({ video: 'https://stream.ejemplo.com/uno.m3u8', videoRespaldo: 'https://video.ejemplo.com/uno.m3u8' });
    for (const sin of [null, undefined]) expect('videoRespaldo' in (await con(sin))).toBe(false);
  });

  it('dice cuál dirección es la de Clover y a cuáles no les llega video', async () => {
    const con = (mas: object) => repoDePrueba({ [`GET ${RUTA}/pulso`]: { cuerpo: { ...PULSO, ...mas } } }).repo.pulsoEnVivo('RF-00142');
    const DOS = 'https://video.ejemplo.com/uno.m3u8';
    expect(await con({ video_camino: 'mux', video_llega: true, video_respaldo: DOS, video_respaldo_camino: 'propio', video_respaldo_llega: false })).toMatchObject({ videoPropio: DOS, sinSenal: [DOS] });
    const uno = await con({ video_camino: 'mux', video_llega: true, video_respaldo: null, video_respaldo_camino: null, video_respaldo_llega: false });
    expect('videoPropio' in uno || 'sinSenal' in uno).toBe(false);
  });

  it('sin sesión no se pide nada más; si lo de quien mira falla, la página se ve igual', async () => {
    const sin = repoDePrueba({ [`GET ${RUTA}/publico`]: { cuerpo: AL_AIRE(1) } }, { sinSesion: true });
    expect('mioPendiente' in (await sin.repo.enVivo('RF-00142'))).toBe(false);
    expect(sin.llamadas).toHaveLength(1);
    const falla = repoDePrueba({ [`GET ${RUTA}/publico`]: { cuerpo: AL_AIRE(1) }, [`GET ${RUTA}/mio`]: { estado: 429, cuerpo: errorApi('MUCHA_GENTE', 'Hay mucha gente.') } });
    expect((await falla.repo.enVivo('RF-00142')).mioPendiente).toBe(true);
  });

  it('una rifa que no existe no se busca dos veces', async () => {
    const { repo, llamadas } = repoDePrueba({ [`GET ${RUTA}/publico`]: { estado: 404, cuerpo: errorApi('RIFA_NO_ENCONTRADA', 'No encontramos esa rifa.') } });
    expect((await errorDe(repo.enVivo('RF-00142'))).codigo).toBe('no_encontrado');
    expect(llamadas).toHaveLength(1);
  });

  it('el pulso va sin sesión, sin cookies y sin un solo encabezado propio', async () => {
    const idas: { url: string; init: RequestInit | undefined }[] = [];
    const espia: typeof fetch = async (entrada, init) => {
      idas.push({ url: String(entrada), init });
      return new Response(JSON.stringify(PULSO), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    for (const sesionEnCookie of [false, true]) {
      const repo = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: espia, EventSource: null, token: () => 'un-token', guardarToken: () => undefined, sesionEnCookie });
      repo.usarIdioma('en');
      const p = await repo.pulsoEnVivo('RF-00142');
      expect(p).toMatchObject({ enVivo: true, estado: 'en_vivo', llegaVideo: true, conectados: 128, meGusta: 842, enVenta: false, fijado: '7' });
      expect(p.enVivo && p.comentarios.map((c) => [c.id, c.autor, c.respondeA])).toEqual([['7', 'comprador', undefined], ['8', 'rifador', '7'], ['9', 'comprador', undefined]]);
    }
    const pulsos = idas.filter((x) => x.url.endsWith('/pulso'));
    expect(pulsos).toHaveLength(2);
    for (const { init } of pulsos) {
      expect(init?.credentials).toBe('omit');
      expect([...new Headers(init?.headers).keys()]).toEqual([]);
    }
  });

  it('sin red, el pulso falla con sin_conexion y no toca la sesión', async () => {
    const { repo, token } = repoDePrueba({ [`GET ${RUTA}/pulso`]: { estado: 401, cuerpo: errorApi('NO_AUTENTICADO', 'x') } });
    await errorDe(repo.pulsoEnVivo('RF-00142'));
    expect(token()).toBe('token-de-prueba');
    const caido = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: () => Promise.reject(new TypeError('red')), EventSource: null });
    expect((await errorDe(caido.pulsoEnVivo('RF-00142'))).codigo).toBe('sin_conexion');
  });

  it('comentar devuelve el id; si no pasa, llega el motivo en palabras', async () => {
    let rechaza = false;
    const { repo, llamadas } = repoDePrueba({
      [`POST ${RUTA}/comentarios`]: () => (rechaza ? { estado: 422, cuerpo: errorApi('COMENTARIO_CON_CONTACTO', 'Por seguridad, no escribas teléfonos.') } : { estado: 201, cuerpo: { id: 31 } }),
    });
    expect(await repo.comentarEnVivo('RF-00142', 'Hola')).toEqual({ id: '31' });
    expect(llamadas.at(-1)).toMatchObject({ cuerpo: { texto: 'Hola' }, autorizacion: 'Bearer token-de-prueba' });
    rechaza = true;
    expect((await errorDe(repo.comentarEnVivo('RF-00142', '300'))).message).toBe('Por seguridad, no escribas teléfonos.');
  });

  it('me gusta, recordar, reportar, quitar y presencia van a su ruta', async () => {
    const nada = { estado: 200, cuerpo: null };
    const { repo, llamadas } = repoDePrueba({
      [`PUT ${RUTA}/me-gusta`]: { cuerpo: { me_gusta: 843 } },
      [`PUT ${RUTA}/recordatorio`]: nada,
      [`DELETE ${RUTA}/recordatorio`]: nada,
      [`POST ${RUTA}/reportes`]: nada,
      [`DELETE ${RUTA}/comentarios/31`]: nada,
      [`POST ${RUTA}/presencia`]: nada,
    });
    expect(await repo.meGustaEnVivo('RF-00142')).toBe(843);
    await repo.recordarEnVivo('RF-00142', true);
    await repo.recordarEnVivo('RF-00142', false);
    await repo.reportarEnVivo('RF-00142', { motivo: 'ofende', detalle: '  ', comentarioId: '31' });
    await repo.quitarComentarioEnVivo('RF-00142', '31');
    await repo.presenciaEnVivo('RF-00142', 'una-sesion');
    expect(llamadas.map((l) => `${l.metodo} ${l.ruta.slice(RUTA.length)}`)).toEqual(['PUT /me-gusta', 'PUT /recordatorio', 'DELETE /recordatorio', 'POST /reportes', 'DELETE /comentarios/31', 'POST /presencia']);
    expect(llamadas[3]?.cuerpo).toEqual({ motivo: 'ofende', comentario_id: 31 });
    expect(llamadas[5]?.cuerpo).toEqual({ sesion: 'una-sesion' });
  });

  it('sin sesión, lo que pide cuenta ni siquiera sale', async () => {
    const { repo, llamadas } = repoDePrueba({}, { sinSesion: true });
    for (const p of [repo.comentarEnVivo('RF-00142', 'x'), repo.meGustaEnVivo('RF-00142'), repo.recordarEnVivo('RF-00142', true), repo.reportarEnVivo('RF-00142', { motivo: 'otro' })])
      expect((await errorDe(p)).codigo).toBe('sin_sesion');
    expect(llamadas).toEqual([]);
  });

  it('la lista trae quién está y quién viene', async () => {
    const fila = { rifa: { codigo: 'RF-00142', nombre_premio: 'Moto', foto_url: null }, rifador: PAGINA.rifador };
    const { repo } = repoDePrueba({ 'GET /en-vivos': { cuerpo: { ahora: [{ ...fila, conectados: 128, inicio: null }], proximos: [{ ...fila, programado_para: '2027-01-09T19:00:00-05:00', recordar: true }, { ...fila, programado_para: '2027-01-10T19:00:00-05:00' }] } } });
    const l = await repo.enVivos();
    expect(l.ahora[0]).toMatchObject({ rifa: { id: 'RF-00142', nombre: 'Moto' }, conectados: 128 });
    expect(l.ahora[0]?.rifa.foto).toBeUndefined();
    // Sin sesión el servidor no dice si ya lo pidió: no se inventa un «no».
    expect(l.proximos.map((p) => p.recordar)).toEqual([true, undefined]);
  });

  it('el aviso del en vivo trae la ruta de su página', async () => {
    const aviso = { id: '1', tipo: 'en_vivo', icono: 'campana', titulo: 'Motos del Valle está en vivo', detalle: 'Moto', enlace: { pantalla: 'en_vivo', ruta: RUTA, datos: { rifa: 'RF-00142' } }, leido: false, creado_en: '2027-01-09T19:00:00-05:00' };
    const { repo } = repoDePrueba({ 'GET /avisos': { cuerpo: { items: [aviso], total: 1, pagina: 1, paginas: 1 } } });
    expect((await repo.avisos()).avisos[0]?.enlace).toEqual({ pantalla: 'en_vivo', ruta: RUTA, datos: { rifa: 'RF-00142' } });
  });
});
