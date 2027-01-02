/**
 * La conexión de punta a punta con respuestas reales de la API (25/12/2026): envío según el nivel de garantías,
 * corregir solo un dato, compra mínima, lugar, combos, entrega, descargas y mensajes.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REGLAS } from '../ejemplo/datos';
import { crearRepositorioEjemplo } from '../ejemplo/repositorio-ejemplo';
import { simular } from '../simulador';
import { disponiblesDe } from '../sorteo';
import type * as C from './contrato';
import { actaParaApi, diaSorteoDesdeApi, entregaDesdeApi, extractoDesdeApi, nombreDescarga, rutaDescarga } from './cierre';
import { planDesdeApi, respaldoDesdeApi } from './premios';
import { borradorDesdeDetalle, crearRepositorioApi, estadoRifa, reglasDesdeParametros, ventasDesdeApi, type OpcionesApi } from './repositorio-api';
import { automaticasDesdeApi, conversacionDesdeApi, motivoReporte, tipoSoporte } from './social';

const leer = <T>(n: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`./__fixtures__/${n}.json`, import.meta.url)), 'utf8')) as T;

type Pedida = { clave: string; json: unknown };
type Respuesta = unknown | ((json: unknown) => unknown);

/** API de mentira: anota lo que se le pide y responde lo que se le diga. */
function api(rutas: Record<string, Respuesta>, opciones: Partial<OpcionesApi> = {}) {
  const pedidas: Pedida[] = [];
  const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const clave = `${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}`;
    const json = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    pedidas.push({ clave, json });
    if (!(clave in rutas)) return Response.json({ error: { codigo: 'NO_GRABADA', mensaje: clave } }, { status: 404 });
    const r = rutas[clave];
    const cuerpo = typeof r === 'function' ? (r as (j: unknown) => unknown)(json) : r;
    return cuerpo instanceof Response ? cuerpo : Response.json(cuerpo);
  }) as typeof fetch;
  const repo = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: falsa, token: () => 'token', guardarToken: () => undefined, ...opciones });
  return { repo, pedidas, claves: () => pedidas.filter((p) => !p.clave.startsWith('GET')).map((p) => p.clave), de: (clave: string) => pedidas.filter((p) => p.clave === clave).map((p) => p.json) };
}

const detalle = (cambios: Record<string, unknown> = {}) => ({ ...leer<Record<string, unknown>>('rifa-verificada'), codigo: 'RF-1', ...cambios });
const comunes = { 'GET /rifador/rifas': leer('rifas'), 'GET /entorno': leer('entorno-verificada'), 'GET /parametros': leer('parametros-dos-niveles'), 'GET /rifador/inicio': leer('inicio') };
const EVIDENCIAS = [
  { tipo: 'factura', archivo_ref: 'ARC-F', datos: { valor: 900000 } },
  { tipo: 'serial', archivo_ref: 'ARC-S', datos: { vin: '9FKAAAAAAAAAAAAA1', numero_motor: 'M1' } },
  { tipo: 'propiedad', archivo_ref: 'ARC-P', datos: {} },
];

describe('notificaciones de este navegador', () => {
  it('al salir se quita de la cuenta y después se cierra la sesión, con su cookie', async () => {
    const hechas: [string, RequestInit | undefined][] = [];
    let marca: string | null = 'hay-sesion';
    const falsa = (async (u: string | URL | Request, init?: RequestInit) => {
      hechas.push([`${init?.method ?? 'GET'} ${new URL(String(u)).pathname}`, init]);
      return Response.json({});
    }) as typeof fetch;
    const repo = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: falsa, sesionEnCookie: true, token: () => marca, guardarToken: (t) => void (marca = t) });
    await repo.registrarTelefono('este-navegador', 'web');
    await repo.cerrarSesion();
    expect(hechas.map(([c]) => c)).toEqual(['POST /usuarios/yo/dispositivos', 'DELETE /usuarios/yo/dispositivos/este-navegador', 'DELETE /acceso/sesiones/actual']);
    const cierre = hechas[2]?.[1];
    expect(cierre?.credentials).toBe('include');
    expect(new Headers(cierre?.headers).get('X-Clover-App')).toBe('rifadores');
    expect(new Headers(cierre?.headers).get('Authorization')).toBeNull();
    expect(marca).toBeNull();
  });
});

describe('avisarme cuando esté el sorteo con número al azar', () => {
  it('queda guardado en el servidor y dice si no se pudo', async () => {
    const a = api({ 'PUT /rifador/avisos/sorteo-aleatorio': () => new Response(null, { status: 204 }) });
    await expect(a.repo.avisarSorteoAleatorio()).resolves.toBeUndefined();
    expect(a.claves()).toEqual(['PUT /rifador/avisos/sorteo-aleatorio']);
    await expect(api({}).repo.avisarSorteoAleatorio()).rejects.toMatchObject({ codigoApi: 'NO_GRABADA' });
  });
});

describe('enviar una rifa: la ruta depende del nivel de garantías', () => {
  it('«Verificada por Clover» se envía sin pago previo', async () => {
    const a = api({ ...comunes, 'GET /rifador/rifas/RF-1': detalle({ estado: 'borrador' }), 'POST /rifador/rifas/RF-1/envio': detalle({ estado: 'en_revision' }) });
    const r = await a.repo.pagarYEnviar('RF-1');
    expect(a.claves()).toEqual(['POST /rifador/rifas/RF-1/envio']);
    expect(a.de('POST /rifador/rifas/RF-1/envio')[0]).toMatchObject({ confirma_veracidad: true, acepta_reglamento: true });
    expect(r.pago).toMatchObject({ aprobado: true, sinPago: true });
    expect(r.rifa.nivelGarantias).toBe('verificada');
  });

  it('una rifa autorizada sigue pagando antes de enviarse', async () => {
    const a = api({
      ...comunes,
      'GET /rifador/rifas/RF-1': detalle({ estado: 'borrador', nivel_garantias: 'cinco_garantias', nivel_nombre: 'Cinco garantías' }),
      'POST /rifador/rifas/RF-1/pago-previo': { referencia: 'PG-1', monto: 1000 },
      'POST /ensayo/pasarela/PG-1/resultado': { efecto: 'aplicado' },
    });
    await a.repo.pagarYEnviar('RF-1', 'pse').catch(() => undefined);
    expect(a.claves()[0]).toBe('POST /rifador/rifas/RF-1/pago-previo');
    expect(a.claves()).not.toContain('POST /rifador/rifas/RF-1/envio');
  });
});

describe('el pago por adelantado: solo se da por hecho si la pasarela lo aprobó', () => {
  const pago = (estado: string, url: string | null = null) => ({ referencia: 'PG-1', tipo: 'pago_previo_rifa', estado, monto: 18_240_000, medio: 'nequi', motivo: null, creado_en: '2027-01-01T09:00:00-05:00', resuelto_en: estado === 'pendiente' ? null : '2027-01-01T09:02:00-05:00', url_pasarela: url });
  const rutas = (estado: string, url: string) => ({
    ...comunes,
    'GET /rifador/rifas/RF-1': detalle({ estado: 'borrador', nivel_garantias: 'cinco_garantias', pago_previo: { referencia: 'PG-1', estado: 'pendiente' } }),
    'POST /rifador/rifas/RF-1/pago-previo': { ...pago('pendiente', url) },
    'GET /pagos/PG-1': pago(estado, estado === 'pendiente' ? url : null),
    'POST /ensayo/pasarela/PG-1/resultado': { efecto: 'aplicado' },
  });
  const PAGINA = 'https://pasarela.prueba/p/1';

  it.each([
    ['aprobado', { aprobado: true, monto: 18_240_000, medio: 'nequi', pagadoEn: '2027-01-01T09:02:00-05:00' }],
    ['rechazado', { aprobado: false }],
    ['pendiente', { aprobado: false, pendiente: true }],
  ])('con una pasarela de verdad abre su página y dice «%s» si eso contestó', async (estado, espera) => {
    const abiertas: string[] = [];
    const a = api(rutas(estado, PAGINA), { abrirPasarela: async (u: string) => void abiertas.push(u), esperaPagoMs: 5, intervaloPagoMs: 1 });
    const r = await a.repo.pagarYEnviar('RF-1', 'nequi');
    expect(abiertas).toEqual([PAGINA]);
    expect(r.pago).toMatchObject(espera);
    expect('pendiente' in r.pago).toBe(estado === 'pendiente');
    // Nunca se aprueba solo.
    expect(a.claves()).not.toContain('POST /ensayo/pasarela/PG-1/resultado');
  });

  it('si ya había un pago abierto, sigue con ese y no cobra otro', async () => {
    const abiertas: string[] = [];
    const ocupado = () => Response.json({ error: { codigo: 'PAGO_PREVIO_PENDIENTE', mensaje: 'Tu banco está confirmando el pago.' } }, { status: 409 });
    const a = api({ ...rutas('pendiente', PAGINA), 'POST /rifador/rifas/RF-1/pago-previo': ocupado }, { abrirPasarela: async (u: string) => void abiertas.push(u), esperaPagoMs: 0 });
    expect((await a.repo.pagarYEnviar('RF-1')).pago).toMatchObject({ referencia: 'PG-1', pendiente: true });
    expect(abiertas).toEqual([PAGINA]);
  });

  it('al volver de la pasarela pregunta por ese pago, sin abrir nada', async () => {
    const a = api(rutas('rechazado', PAGINA));
    expect((await a.repo.resultadoPagoPrevio('RF-1', 'PG-1')).pago).toMatchObject({ aprobado: false, referencia: 'PG-1' });
    expect(a.claves()).toEqual([]);
  });
});

describe('reglas y cuentas por nivel', () => {
  const parametros = leer<C.ParametrosSalida>('parametros-dos-niveles');
  it('verificada: 30 %, sin derechos, sin póliza y sin pago previo', () => {
    const v = reglasDesdeParametros(parametros, REGLAS, 'verificada');
    expect([v.nivelGarantias, v.porcentajes.premioMinimo.valor, v.porcentajes.derechos.valor, v.porcentajes.poliza.valor, v.porcentajes.sinPagoPrevio]).toEqual(['verificada', 30, 0, 0, true]);
    expect(v.compraMinima).toEqual({ topeBoletos: 100, topePesos: 100_000 });
    expect(v.combo).toEqual({ minimo: 2, maximo: 5 });
  });
  it('cinco garantías: el mismo 30 % y pago previo', () => {
    const c = reglasDesdeParametros(parametros, REGLAS, 'cinco_garantias');
    expect([c.porcentajes.premioMinimo.valor, c.porcentajes.derechos.valor, c.porcentajes.sinPagoPrevio]).toEqual([30, 14, undefined]);
  });
  it('el simulador da lo mismo que la API en una rifa verificada', () => {
    const s = leer<C.SimulacionSalida>('sim-verificada');
    const r = simular({ boletos: 100, precio: 50_000, valorPremio: 2_600_000, porcentajes: reglasDesdeParametros(parametros, REGLAS, 'verificada').porcentajes, escenarioParcial: 60 });
    expect(r.adelanto.total).toBe(0);
    for (const [local, i] of [[r.siVendeTodo, 0], [r.siVende60, 1]] as const) {
      const e = s.escenarios[i]!;
      expect([local.desembolso, local.pasarela, local.comisionAjustada, local.teQuedan, local.ganancia]).toEqual([e.desembolso, e.costo_pasarela, e.comision_causada, e.te_quedan, e.ganancia_estimada]);
    }
  });
});

describe('guardar y corregir los datos de una prueba', () => {
  const conPruebas = (cambios = {}) => detalle({ estado: 'borrador', evidencias: EVIDENCIAS, ...cambios });
  it('cambiar solo el motor llega a la API con el mismo archivo; lo que no cambió no se manda', async () => {
    const a = api({ ...comunes, 'GET /rifador/rifas/RF-1': conPruebas(), 'POST /rifador/rifas/RF-1/evidencias': conPruebas() });
    await a.repo.guardarBorrador({
      id: 'RF-1', paso: 4, premio: { fotos: 0, tieneVideo: false }, actualizado: '',
      evidencias: [
        { id: 'factura', nombre: '', estado: 'Cargada', archivo: 'ARC-F', datos: { valor: 900000 } },
        { id: 'serial', nombre: '', estado: 'Cargada', archivo: 'ARC-S', datos: { vin: '9FKAAAAAAAAAAAAA1', numero_motor: 'M2' } },
      ],
    });
    expect(a.de('POST /rifador/rifas/RF-1/evidencias')).toEqual([{ tipo: 'serial', archivo_ref: 'ARC-S', datos: { vin: '9FKAAAAAAAAAAAAA1', numero_motor: 'M2' } }]);
  });

  it('las fotos se guardan aunque todavía no haya nombre, y quitarlas todas o quitar el video también', async () => {
    const vacia = detalle({ estado: 'borrador' }) as unknown as C.RifaDetalle;
    const con = { ...vacia, premio: { ...vacia.premio, nombre: null, fotos: ['ARC-1', 'ARC-2'], video: 'ARC-V' } };
    const sin = { ...vacia, premio: { ...vacia.premio, nombre: null, fotos: [], video: null } };
    const guardar = async (actual: typeof con | typeof sin, premio: Parameters<ReturnType<typeof api>['repo']['guardarBorrador']>[0]['premio']) => {
      const a = api({ ...comunes, 'GET /rifador/rifas/RF-1': actual, 'PUT /rifador/rifas/RF-1/premio': actual });
      await a.repo.guardarBorrador({ id: 'RF-1', paso: 1, premio, evidencias: [], actualizado: '' });
      return a.de('PUT /rifador/rifas/RF-1/premio')[0];
    };
    expect(await guardar(sin, { fotos: 1, fotosRef: ['ARC-1'], tieneVideo: false })).toMatchObject({ fotos: ['ARC-1'], nombre: null });
    expect(await guardar(con, { fotos: 0, fotosRef: [], tieneVideo: false })).toMatchObject({ fotos: [], video: null });
    expect(await guardar(sin, { fotos: 0, fotosRef: [], tieneVideo: false })).toBeUndefined();
  });

  it('corregir en observación sin archivo nuevo: manda el dato y reenvía', async () => {
    const devuelta = conPruebas({ estado: 'con_observaciones', observaciones: 'Corrige el número de motor.' });
    let actual = devuelta;
    const a = api({ ...comunes, 'GET /rifador/rifas/RF-1': () => actual, 'POST /rifador/rifas/RF-1/evidencias': devuelta, 'POST /rifador/rifas/RF-1/reenvio': () => (actual = conPruebas({ estado: 'en_revision' })) });
    const r = await a.repo.corregirRifa('RF-1', 'serial', undefined, { numero_motor: 'M9' });
    expect(a.claves()).toEqual(['POST /rifador/rifas/RF-1/evidencias', 'POST /rifador/rifas/RF-1/reenvio']);
    expect(a.de('POST /rifador/rifas/RF-1/evidencias')[0]).toEqual({ tipo: 'serial', archivo_ref: 'ARC-S', datos: { vin: '9FKAAAAAAAAAAAAA1', numero_motor: 'M9' } });
    expect(r.estado).toBe('En revisión');
  });

  it('el «todo el país» con el que nace el borrador no cuenta como elegido ni se guarda solo', async () => {
    const con = (elegido: boolean) => {
      const d = detalle({ estado: 'borrador' }) as unknown as C.RifaDetalle;
      return { ...d, sorteo: { ...d.sorteo, lugar: { ...d.sorteo.lugar, tipo: 'pais' as const, codigos: [] }, lugar_elegido: elegido } };
    };
    expect(borradorDesdeDetalle(con(true)).lugar?.tipo).toBe('pais');
    const b = borradorDesdeDetalle(con(false));
    expect(b.lugar).toBeUndefined();
    const a = api({ ...comunes, 'GET /rifador/rifas/RF-1': con(false), 'PUT /rifador/rifas/RF-1/sorteo': con(false), 'PUT /rifador/rifas/RF-1/numeros': con(false), 'PUT /rifador/rifas/RF-1/premio': con(false) });
    await a.repo.guardarBorrador({ ...b, id: 'RF-1' });
    expect(a.de('PUT /rifador/rifas/RF-1/sorteo').filter((x) => x && typeof x === 'object' && 'lugar' in x)).toEqual([]);
  });

  it('una factura que no es un PDF de verdad solo ofrece PDF, no foto', async () => {
    const a = api({ 'POST /archivos': () => Response.json({ error: { codigo: 'TIPO_NO_PERMITIDO', mensaje: 'Este archivo no es JPG, PDF o PNG. Sube un archivo JPG, PDF o PNG.' } }, { status: 415 }) });
    await expect(a.repo.subirArchivo('evidencia', new Blob(['hola'], { type: 'application/pdf' }), 'factura.pdf')).rejects.toMatchObject({ codigoApi: 'TIPO_NO_PERMITIDO', message: 'Este archivo no es PDF. Sube un archivo PDF.' });
    await expect(a.repo.subirArchivo('evidencia_foto', new Blob(['hola'], { type: 'image/png' }), 'serial.png')).rejects.toMatchObject({ message: 'Este archivo no es JPG, PDF o PNG. Sube un archivo JPG, PDF o PNG.' });
  });

  it('los boletos que quedan son los del servidor: el número de uno devuelto no vuelve a la venta', async () => {
    const a = api({
      ...comunes,
      'GET /rifador/rifas/RF-1/ventas': { rifa_codigo: 'RF-1', estado: 'en_venta', estado_visible: 'En venta', emitidos: 1000, total: { boletos: 226, recaudo: 226_000, porcentaje: 22 }, hoy: { boletos: 0, recaudo: 0, texto: '' }, reservados_ahora: 0, compradores_distintos: 9, por_dia: [] },
      'GET /rifas/RF-1/numeros': { conteos: { emitidos: 1000, disponibles: 773, reservados: 0, vendidos: 226 }, bloques: [] },
    });
    expect(await a.repo.obtenerVentas('RF-1')).toMatchObject({ vendidos: 226, recaudo: 226_000, disponibles: 773 });
    expect(disponiblesDe({ boletos: 1000, vendidos: 226, reservados: 0, disponibles: 773 })).toBe(773);
    expect(disponiblesDe({ boletos: 1000, vendidos: 226, reservados: 4 })).toBe(770);
  });

  it('los compradores: una fila por persona, con todas las páginas que hagan falta', async () => {
    const persona = (n: number, mas = {}) => ({ clave: `c${n}`, alias: 'Comprador', foto_url: null, boletos: 2, numero: null, ultima_compra: '2026-12-01T10:00:00-05:00', ...mas });
    let pagina = 0;
    const a = api({
      ...comunes,
      'GET /rifador/rifas/RF-1/compradores': () => {
        pagina += 1;
        return pagina === 1
          ? { items: Array.from({ length: 100 }, (_, i) => persona(i)), total: 101, pagina: 1, por_pagina: 100, paginas: 2 }
          : { items: [persona(99), persona(100, { alias: 'ana.m', boletos: 1, numero: 7 })], total: 101, pagina: 2, por_pagina: 100, paginas: 2 };
      },
    });
    const r = await a.repo.listarCompradores('RF-1', { orden: 'boletos', cuantos: 150 });
    expect([r.total, r.items.length, new Set(r.items.map((x) => x.clave)).size]).toEqual([101, 101, 101]);
    expect(r.items.at(-1)).toEqual({ clave: 'c100', alias: 'ana.m', boletos: 1, numero: 7, ultimaCompra: '2026-12-01T10:00:00-05:00' });
  });

  it('compra mínima, lugar, y la póliza no se manda en una verificada', async () => {
    const a = api({
      ...comunes, 'GET /rifador/rifas/RF-1': detalle({ estado: 'borrador' }),
      'PUT /rifador/rifas/RF-1/numeros': detalle(), 'PUT /rifador/rifas/RF-1/sorteo': detalle(), 'PUT /rifador/rifas/RF-1/tipo-sorteo': detalle(),
    });
    await a.repo.guardarBorrador({
      id: 'RF-1', paso: 3, premio: { fotos: 0, tieneVideo: false }, evidencias: [], actualizado: '', boletos: 100, precio: 20_000,
      compraMinima: { cantidad: 3 }, lugar: { tipo: 'municipio', codigos: ['05001'] }, tipoSorteo: 'aleatorio', fechaSorteo: '2027-02-03', horaSorteo: '20:00',
      poliza: { modo: 'aliada', valorAsegurado: 1, costo: 1, vigente: true },
    });
    expect(a.de('PUT /rifador/rifas/RF-1/numeros')[0]).toEqual({ cantidad: 100, precio: 20_000, compra_minima: 3 });
    expect(a.de('PUT /rifador/rifas/RF-1/tipo-sorteo')[0]).toEqual({ tipo_sorteo: 'gna' });
    expect(a.de('PUT /rifador/rifas/RF-1/sorteo')[0]).toEqual({ loteria: null, fecha: '2027-02-03', hora: '20:00', lugar: { tipo: 'municipio', codigos: ['05001'] } });
    expect(a.claves().some((c) => c.endsWith('/poliza'))).toBe(false);
  });
});

describe('combos', () => {
  const combo = leer<C.RifaDetalle>('rifa-combo');
  it('el plan trae los premios en orden, su suma y sus pruebas', () => {
    const p = planDesdeApi(combo.plan_premios);
    expect(p.esCombo).toBe(true);
    expect(p.premios.map((x) => x.orden)).toEqual([1, 2, 3]);
    expect(p.suma).toBe(10_200_000);
    expect(p.premios.every((x) => x.listo && x.pruebas.length > 0)).toBe(true);
  });
  it('agregar un premio devuelve solo el premio: se vuelve a leer la rifa', async () => {
    const a = api({ ...comunes, 'POST /rifador/rifas/RF-1/premios': { id: 'x', nombre: 'Licuadora' }, 'GET /rifador/rifas/RF-1': combo });
    expect((await a.repo.agregarPremio('RF-1', { nombre: 'Licuadora' })).premios).toHaveLength(3);
    expect(a.de('POST /rifador/rifas/RF-1/premios')[0]).toEqual({ nombre: 'Licuadora' });
  });
  it('en el ejemplo se arma igual, sin servidor', async () => {
    const e = crearRepositorioEjemplo();
    const b = await e.guardarBorrador({ id: '', paso: 1, premio: { nombre: 'Nevera', valor: 1_000_000, fotos: 3, tieneVideo: false }, evidencias: [], actualizado: '' });
    await e.cambiarModoPremio(b.id, true);
    const p = await e.agregarPremio(b.id, { nombre: 'Televisor', valor: 2_000_000 });
    expect([p.esCombo, p.premios.length, p.suma]).toEqual([true, 2, 3_000_000]);
    expect((await e.ordenarPremios(b.id, [p.premios[1]!.id, p.premios[0]!.id])).premios[0]?.nombre).toBe('Televisor');
  });
});

describe('respaldo, sorteo y entrega', () => {
  it('el respaldo dice su nombre y que no es un seguro ni una póliza', () => {
    const r = respaldoDesdeApi(leer('respaldo'));
    expect(r).toMatchObject({ nombre: 'Respaldo de entrega Clover', estado: 'pendiente', puedeFirmar: true, cubreHasta: 900_000, aviso: 'No es un seguro ni una póliza: es un compromiso de Clover S.A.S.' });
  });
  it('publicar sin firmar llega con el mensaje y el código de la API', async () => {
    const a = api({ ...comunes, 'POST /rifador/rifas/RF-1/publicacion': () => Response.json({ error: { codigo: 'RESPALDO_SIN_FIRMAR', mensaje: 'Antes de publicar, firma el compromiso.' } }, { status: 409 }) });
    await expect(a.repo.publicarRifa('RF-1')).rejects.toMatchObject({ codigoApi: 'RESPALDO_SIN_FIRMAR', message: 'Antes de publicar, firma el compromiso.' });
  });
  it('el día del sorteo aleatorio, en hora de Bogotá', () => {
    expect(diaSorteoDesdeApi(leer('dia-sorteo'))).toMatchObject({ rifaId: 'RF-00231', tipo: 'aleatorio', hora: '20:00', estado: 'preparacion' });
  });
  it('la identidad verificada de quien ganó sale de la entrega, porque la ruta del sorteo siempre dice «pendiente»', async () => {
    const pendiente = {
      numero: '0427', nombre_publico: 'Laura P.', nombre_completo: 'Laura Prueba', ciudad: null, verificacion_identidad: 'pendiente', verificacion_identidad_texto: 'Verificando identidad',
      resultado_publicado_en: null, notificado_en: null, identidad_verificada_en: null, linea_tiempo: [{ paso: 'identidad_verificada', titulo: 'Identidad verificada', estado: 'pendiente', fecha: null }],
    };
    const sorteo = {
      rifa_codigo: 'RF-1', cierre_ventas_en: null, ventas_cerradas_en: null, resultado_publicado_en: null, cierre: { vendidos: 5 }, ganador: null, ganador_entrega: pendiente,
      resultado: { loteria: 'Lotería de Medellín', fecha_sorteo: '2027-01-29T23:00:00-05:00', confirmado_en: '2027-01-29T23:40:00-05:00', numero_premio_mayor: '5427', numero_ganador: '0427', cifras: 3, ganador_vendido: true, serie: null },
    };
    const entrega = leer<Record<string, unknown> & { ganador: Record<string, unknown> }>('entrega');
    const con = (ganador: Record<string, unknown>) => api({ ...comunes, 'GET /rifador/rifas/RF-1/sorteo': sorteo, 'GET /rifador/rifas/RF-1/entrega': { ...entrega, ganador: { ...entrega.ganador, ...ganador } } }).repo.obtenerResultado('RF-1');
    expect((await con({ nombre_completo: null }))?.ganadorEntrega?.verificacionIdentidad).toBe('pendiente');
    expect(await con({ nombre_completo: 'Laura Prueba', identidad_verificada_en: '2027-02-01T10:00:31-05:00' })).toMatchObject({
      ganador: { nombre: 'Laura Prueba', verificado: '2027-02-01' },
      ganadorEntrega: { verificacionIdentidad: 'verificada' },
      lineaGanador: [{ estado: 'hecho' }],
    });
    // Muestra su cédula al recibir: ya se coordina, pero no se dice que esté verificada.
    pendiente.verificacion_identidad_texto = 'Muestra su cédula el día de la entrega';
    expect(await con({ nombre_completo: 'Laura Prueba', identidad_verificada_en: null, verificacion_en_persona: true })).toMatchObject({
      ganadorEntrega: { nombreCompleto: 'Laura Prueba', verificacionIdentidad: 'verificada', verificacionTexto: 'Muestra su cédula el día de la entrega' },
      lineaGanador: [{ estado: 'pendiente' }],
    });
  });
  it('la declaración de quien ganó va por su referencia', async () => {
    const a = api({ ...comunes, 'PUT /rifador/rifas/RF-1/entrega/declaracion-ganador': leer('entrega') });
    await a.repo.guardarDeclaracionGanador('RF-1', 'ARC-D');
    expect(a.de('PUT /rifador/rifas/RF-1/entrega/declaracion-ganador')[0]).toEqual({ archivo_ref: 'ARC-D' });
  });
  it('la entrega y el acta', () => {
    expect(entregaDesdeApi(leer('entrega')).rifaId).toBe('RF-00194');
    expect(actaParaApi({ codigo: 'PW4S-WF5S', tarjetaPropiedadRef: 'ARC-T', firmaEntregaRef: 'ARC-1', aceptaDeclaracion: true }, '2027-02-04T10:00:00-05:00')).toMatchObject({
      codigo_verificacion: 'PW4S-WF5S', tarjeta_propiedad_ref: 'ARC-T', firma_entrega_ref: 'ARC-1', firma_entrega_en: '2027-02-04T10:00:00-05:00', declaracion_rifador_aceptada: true,
    });
  });
});

describe('descargas', () => {
  it('cada documento en su ruta y formato', () => {
    expect(rutaDescarga({ clave: 'reporte_ventas', rifaId: 'RF-1', formato: 'xlsx' })).toBe('/rifador/rifas/RF-1/reporte-ventas.xlsx');
    expect(rutaDescarga({ clave: 'comprobante_publicacion', rifaId: 'RF-1' })).toBe('/rifador/rifas/RF-1/comprobante-publicacion.pdf');
    expect(rutaDescarga({ clave: 'acta_resultado', rifaId: 'RF-1' })).toBe('/rifas/RF-1/acta-resultado.pdf');
    expect(rutaDescarga({ clave: 'archivo', archivo: 'ARC-1' })).toBe('/archivos/ARC-1/contenido');
    expect(rutaDescarga({ clave: 'archivo' })).toBeNull();
  });
  it('el nombre es el del servidor', () => {
    expect(nombreDescarga('attachment; filename="clover-afiche-qr-rf-1.pdf"', 'x.pdf')).toBe('clover-afiche-qr-rf-1.pdf');
    expect(nombreDescarga(null, 'x.pdf')).toBe('x.pdf');
  });
  it('baja el archivo de la API; en el ejemplo da null y lo hace el navegador', async () => {
    const a = api({ ...comunes, 'GET /rifador/rifas/RF-1/afiche.pdf': () => new Response('%PDF-1.7', { headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="afiche.pdf"' } }) });
    const d = await a.repo.descargarDocumento({ clave: 'afiche', rifaId: 'RF-1' });
    expect([d?.nombre, await d?.contenido.text()]).toEqual(['afiche.pdf', '%PDF-1.7']);
    expect(await crearRepositorioEjemplo().descargarDocumento({ clave: 'afiche', rifaId: 'RF-1' })).toBeNull();
  });
});

describe('mensajes, canal y grupos', () => {
  const bandeja = leer<{ items: Parameters<typeof conversacionDesdeApi>[0][] }>('bandeja');
  it('la bandeja separa compradores, canales y grupos', () => {
    expect(bandeja.items.map((c) => conversacionDesdeApi(c).tipo)).toEqual(['canal', 'grupo', 'comprador', 'canal', 'canal']);
  });
  it('en el canal se publica una novedad; en un chat, un mensaje; el bloqueo se cruza con la lista', async () => {
    const mensaje = { id: 'm', texto: 'Hola', tipo: 'texto', enviado_en: '2026-12-25T05:00:00-05:00', mio: true, estado: 'visible', avisos: [] };
    const a = api({
      ...comunes, 'GET /mensajes/bandeja': bandeja, 'GET /cuenta/bloqueos': { items: [{ codigo: 'US-200008' }] },
      'POST /rifador/rifas/RF-00142/canal/novedades': mensaje, 'POST /conversaciones/CV-000001/mensajes': mensaje,
    });
    const lista = await a.repo.listarConversaciones();
    expect(lista.filter((c) => c.bloqueada).map((c) => c.id)).toEqual(['CV-000001']);
    await a.repo.enviarMensaje('CV-000004', 'Hola');
    await a.repo.enviarMensaje('CV-000001', 'Hola');
    expect(a.claves()).toEqual(['POST /rifador/rifas/RF-00142/canal/novedades', 'POST /conversaciones/CV-000001/mensajes']);
  });
  it('desbloquear a una persona quita el bloqueo en el servidor', async () => {
    const a = api({ ...comunes, 'GET /mensajes/bandeja': bandeja, 'GET /cuenta/bloqueos': { items: [] }, 'DELETE /bloqueos/US-200008': {} });
    await a.repo.listarConversaciones();
    expect((await a.repo.desbloquearConversacion('CV-000001')).bloqueada).toBeFalsy();
    expect(a.claves()).toEqual(['DELETE /bloqueos/US-200008']);
  });
  it('escribir a Soporte abre un caso con el tipo que entiende la API', async () => {
    const caso = { numero: 'SP-0003', asunto: 'Mi plata', estado: 'abierto', abierto_en: '2026-12-25T05:00:00-05:00', respuesta_antes_de: null, respuesta_final: null, rifa: null };
    const a = api({ ...comunes, 'POST /rifador/soporte': caso });
    expect(await a.repo.abrirCasoSoporte({ tema: 'Mi plata', texto: ' La liquidación no me cuadra. ', rifaId: 'RF-1' })).toMatchObject({ id: 'SP-0003', estado: 'Abierto' });
    expect(a.de('POST /rifador/soporte')[0]).toEqual({ tipo: 'liquidacion', descripcion: 'La liquidación no me cuadra.', asunto: 'Mi plata', rifa_codigo: 'RF-1' });
    expect(['Una rifa', 'Un comprador', 'Mis documentos', 'Otra cosa'].map(tipoSoporte)).toEqual(['rifa', 'pago', 'cuenta', 'otro']);
  });
  it('entrar a un grupo por enlace es una solicitud', async () => {
    const a = api({ ...comunes, 'GET /grupos/enlace/8XHT4YN9': { codigo: 'CV-000016', nombre: 'Amigos de la moto' }, 'POST /grupos/CV-000016/union': { mi_estado: 'solicitado', codigo: 'CV-000016', nombre: 'Amigos de la moto' } });
    expect(await a.repo.unirseAGrupo('https://goclover.app/g/8XHT4YN9')).toEqual({ grupo: 'Amigos de la moto', estado: 'pendiente' });
    expect(a.de('POST /grupos/CV-000016/union')[0]).toEqual({ enlace: '8XHT4YN9' });
  });
  it('respuestas automáticas: solo los temas que la API ofrece', () => {
    const c = automaticasDesdeApi(leer('automaticas'));
    expect(c.rifaId).toBe('RF-00142');
    expect(c.temasDisponibles).toContain('ganador');
    expect(c.temasDisponibles).not.toContain('pago');
  });
  it('el motivo del reporte va con la clave de la API', () => {
    expect(motivoReporte('Me pide pagar o cobrar por fuera')).toBeTruthy();
  });
});

describe('de la entrega al pago, con lo que manda el servidor', () => {
  type Entrada = Parameters<typeof entregaDesdeApi>[0];
  const entrega = (x: Record<string, unknown>) => entregaDesdeApi({ ...leer<Record<string, unknown>>('entrega'), ...x } as unknown as Entrada);
  const cita = { propuesta_por: 'ganador', fecha: '2027-02-06', franja: '15:00-18:00', lugar: null, quien_entrega: null, telefono_entrega: null, direccion_ganador: 'Carrera 1 # 2-3', comentario: 'Por la tarde', acordada: false, declaracion_subida: false };

  it('«Ganador no vendido» es un estado propio, no «Ventas cerradas»', () => {
    expect(estadoRifa('ganador_no_vendido', 'Ganador no vendido')).toBe('Ganador no vendido');
  });
  it('las ventas traen el estado de la rifa en ese momento', () => {
    const v = leer<C.VentasRifaRespuesta>('ventas');
    expect(ventasDesdeApi({ ...v, estado: 'sorteada', estado_visible: 'Sorteada' }).estado).toBe('Sorteada');
    expect(ventasDesdeApi({ ...v, estado: 'ganador_no_vendido', estado_visible: 'Ganador no vendido' }).estado).toBe('Ganador no vendido');
  });
  it('el extracto conserva los nombres y las cifras del PDF', () => {
    const resumen = [
      { clave: 'vendido', texto: 'Vendido', valor: 26_680_000 },
      { clave: 'transferido', texto: 'Te transferimos', valor: 23_023_440 },
      { clave: 'guardadas', texto: 'Ventas guardadas', valor: 840_000 },
      { clave: 'te_queda', texto: 'Te queda después de comisión y pasarela', valor: 748_440 },
    ];
    const x = extractoDesdeApi({ desde: '2027-01-01', hasta: '2027-02-06', resumen, por_rifa: [] } as unknown as Parameters<typeof extractoDesdeApi>[0]);
    expect(x.resumen.map((r) => [r.texto, r.valor])).toEqual(resumen.map((r) => [r.texto, r.valor]));
  });
  it('si quien ganó propone primero, llegan su dirección, su comentario y lo que falta para aceptar', () => {
    const e = entrega({ acta: null, coordinacion: cita, faltan_para_aceptar: ['lugar', 'quien_entrega', 'telefono'] });
    expect(e).toMatchObject({ propuestaPor: 'ganador', acordada: false, direccionGanador: 'Carrera 1 # 2-3', comentarioGanador: 'Por la tarde', faltaParaAceptar: true });
    expect(e.lugar).toBeUndefined();
  });
  it('aceptar esa cita manda dónde, quién entrega y su teléfono', async () => {
    const a = api({ ...comunes, 'POST /rifador/rifas/RF-1/entrega/aceptacion': leer('entrega') });
    await a.repo.aceptarEntrega('RF-1', undefined, { lugar: 'Calle 10', quienEntrega: 'Andrea', telefono: '3001234567' });
    expect(a.de('POST /rifador/rifas/RF-1/entrega/aceptacion')[0]).toEqual({ lugar: 'Calle 10', quien_entrega: 'Andrea', telefono: '3001234567' });
  });
  it('la corrección dice el motivo y lo que escribió la persona que revisó', () => {
    expect(entrega({ correccion: { motivo_codigo: 'foto_sin_serial', motivo: 'La foto no muestra el serial', detalle: 'Súbela otra vez.', cuando: null } }).correccion).toBe('La foto no muestra el serial. Súbela otra vez.');
    expect(entrega({ correccion: null }).correccion).toBeUndefined();
  });
  it('el acta se baja por rifa y, en un combo, por premio', () => {
    expect(rutaDescarga({ clave: 'acta_entrega', rifaId: 'RF-1' })).toBe('/rifador/rifas/RF-1/acta-entrega.pdf');
    expect(rutaDescarga({ clave: 'acta_entrega', rifaId: 'RF-1', premioId: 'p-2' })).toBe('/rifador/rifas/RF-1/acta-entrega.pdf?premio=p-2');
  });
});

describe('documentos y ayuda', () => {
  const camara = { id: 'certificado_camara', titulo: 'Certificado', estado: 'verificado' };
  it('renovar el certificado manda el archivo nuevo y dice en qué va', async () => {
    const items = [{ ...camara, renovacion: { estado: 'en_revision', estado_visible: 'En revisión', enviada_en: '2026-12-28T10:00:00-05:00', motivo: null } }];
    const a = api({ 'POST /archivos': { referencia: 'ARC-9' }, 'POST /rifador/documentos/certificado': { items } });
    const [d] = await a.repo.renovarCertificado(new Blob(['%PDF'], { type: 'application/pdf' }), 'camara.pdf');
    expect(a.de('POST /rifador/documentos/certificado')).toEqual([{ archivo_ref: 'ARC-9' }]);
    expect(d?.renovacion).toEqual({ estado: 'en revisión', enviada: '2026-12-28' });
  });
  it('las preguntas frecuentes son las del servidor', async () => {
    const secciones = [{ titulo: 'Tu plata', preguntas: [{ clave: 'cobro', pregunta: '¿Cuánto cobra Clover?', respuesta: 'El 8 %.' }] }];
    expect(await api({ 'GET /ayuda/preguntas': { secciones } }).repo.preguntasFrecuentes()).toEqual(secciones);
  });
});
