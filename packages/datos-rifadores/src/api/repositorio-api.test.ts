/**
 * Pruebas del repositorio de la API con respuestas reales grabadas de la API de ensayo
 * (`__fixtures__/`, 30/11/2026 y, las de la segunda ronda, 01/12/2026) y, si `CLOVER_API_VIVA`
 * apunta a una API corriendo, contra ella.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REGLAS } from '../ejemplo/datos';
import { formatearPesos } from '../formato';
import { avisoPremioMinimo, simular, type ResultadoSimulador } from '../simulador';
import type * as C from './contrato';
import {
  categoriasDesdeApi,
  crearRepositorioApi,
  documentoDesdeApi,
  enBogota,
  liquidacionDesdeApi,
  operacionesSinRuta,
  reglasDesdeParametros,
  resultadoDesdeApi,
  rifaPasadaDesdeApi,
  rifadorDesdeApi,
  solicitudRegistro,
  ventaDesdeApi,
  ventasDeHoy,
  ventasDesdeApi,
} from './repositorio-api';

const leer = <T>(n: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`./__fixtures__/${n}.json`, import.meta.url)), 'utf8')) as T;

/** Rutas de la API de ensayo → archivo grabado. */
const GRABADAS: Record<string, string> = {
  'GET /parametros': 'parametros',
  'GET /entorno': 'entorno',
  'GET /rifador/perfil': 'perfil',
  'GET /rifador/verificacion': 'verificacion',
  'GET /rifador/cuenta-bancaria': 'cuenta',
  'GET /rifador/inicio': 'inicio',
  'GET /rifador/rifas': 'rifas',
  'GET /rifador/rifas/RF-00142': 'rifa',
  'GET /rifador/rifas/RF-00142/sorteo': 'sorteo',
  'GET /rifador/rifas/RF-00142/liquidacion': 'liquidacion',
  'GET /rifas/RF-00142/numeros': 'numeros',
  'GET /rifas/RF-00142/numeros/rango': 'rango',
  'GET /rifador/rifas/RF-00142/numeros/427': 'numero',
  'GET /rifador/rifas/RF-00142/ventas': 'ventas',
  'GET /rifador/rifas/RF-00142/ventas/recientes': 'ventas-recientes',
  'GET /rifador/perfil-publico': 'perfil-publico',
  'GET /rifador/historial': 'historial',
  'GET /rifador/documentos': 'documentos',
  'GET /categorias/catalogo': 'categorias',
};

function apiFalsa(opciones: { conSesion?: boolean } = {}) {
  const pedidas: string[] = [];
  let tokenEnviado = false;
  const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const metodo = (init?.method ?? 'GET').toUpperCase();
    const clave = `${metodo} ${url.pathname}`;
    pedidas.push(`${clave}${url.search}`);
    const h = new Headers(init?.headers);
    if (h.get('Authorization')) tokenEnviado = true;
    if (clave === 'POST /acceso/codigos') return Response.json({ canal: 'correo', destino: 'andres.gomez@ejemplo.com', expira_en: '2026-12-01T05:00:00Z', reenviar_desde: '2026-12-01T04:50:00Z' }, { status: 201 });
    if (clave === 'GET /ensayo/buzon') return Response.json([{ canal: 'correo', destino: 'x', asunto: 'Código', cuerpo: 'Tu código de Clover es 902273. Vence en 10 minutos.', creado_en: '2026-12-01T04:42:00Z' }]);
    if (clave === 'POST /acceso/sesiones') {
      const cuerpo = JSON.parse(String(init?.body)) as { codigo: string; app: string };
      if (cuerpo.codigo !== '902273' || cuerpo.app !== 'rifadores') return Response.json({ error: { codigo: 'CODIGO_INVALIDO', mensaje: 'El código no es válido.' } }, { status: 422 });
      return Response.json({ token: 'token-de-prueba', es_nuevo: false, usuario: {} }, { status: 201 });
    }
    const archivo = GRABADAS[clave];
    if (!archivo) return Response.json({ error: { codigo: 'NO_GRABADA', mensaje: clave } }, { status: 404 });
    if (opciones.conSesion && url.pathname.startsWith('/rifador') && !h.get('Authorization')) {
      return Response.json({ error: { codigo: 'SIN_SESION', mensaje: 'Entra para continuar.' } }, { status: 401 });
    }
    const cuerpo = leer<Record<string, unknown>>(archivo);
    return Response.json(cuerpo, { status: 'error' in cuerpo ? 404 : 200 });
  }) as typeof fetch;
  return { falsa, pedidas, tokenEnviado: () => tokenEnviado };
}

// ---------------------------------------------------------------- Simulador: local contra POST /simulaciones

function comparar(local: ResultadoSimulador, api: C.SimulacionSalida) {
  expect(local.adelanto).toEqual({ derechos: api.pago_previo.derechos, comision: api.pago_previo.comision, poliza: api.pago_previo.poliza, total: api.pago_previo.total });
  expect(local.premioMinimo).toBe(api.regla_40.premio_minimo);
  expect(local.totalEmitido).toBe(api.regla_40.total_emitido);
  expect(local.cumplePremioMinimo).toBe(api.regla_40.cumple);
  expect(avisoPremioMinimo(local, api.regla_40.valor_premio, (p) => formatearPesos(p).replace('\u00a0', ' '))).toBe(api.regla_40.mensaje);
  const pares: [ResultadoSimulador['siVendeTodo'], C.EscenarioSalida | undefined][] = [
    [local.siVendeTodo, api.escenarios.find((e) => e.nombre === 'todo')],
    [local.siVende60, api.escenarios.find((e) => e.nombre === 'parcial')],
  ];
  for (const [l, a] of pares) {
    expect(a, 'la API trae el escenario').toBeDefined();
    if (!a) continue;
    expect({
      vendidos: l.vendidos, ventas: l.ventas, pasarela: l.pasarela, derechos: l.derechosAjustados, devDerechos: l.devolucionDerechos,
      comision: l.comisionAjustada, devComision: l.devolucionComision, desembolso: l.desembolso, teQuedan: l.teQuedan, ganancia: l.ganancia,
    }).toEqual({
      vendidos: a.boletos_vendidos, ventas: a.ventas, pasarela: a.costo_pasarela, derechos: a.derechos_causados, devDerechos: a.devolucion_derechos,
      comision: a.comision_causada, devComision: a.devolucion_comision, desembolso: a.desembolso, teQuedan: a.te_quedan, ganancia: a.ganancia_estimada,
    });
  }
}

const CASOS: { archivo: string; entrada: C.SimulacionEntrada }[] = [
  { archivo: 'sim-moto', entrada: { cantidad: 1000, precio: 80_000, valor_premio: 32_000_000 } },
  { archivo: 'sim-moto-propia', entrada: { cantidad: 1000, precio: 80_000, valor_premio: 32_000_000, poliza: 'propia' } },
  { archivo: 'sim-100000', entrada: { cantidad: 100_000, precio: 2_000, valor_premio: 90_000_000 } },
  { archivo: 'sim-incumple', entrada: { cantidad: 1000, precio: 120_000, valor_premio: 32_000_000 } },
];

const reglasApi = reglasDesdeParametros(leer<C.ParametrosSalida>('parametros'), REGLAS);
const local = (e: C.SimulacionEntrada) =>
  simular({ boletos: e.cantidad, precio: e.precio, valorPremio: e.valor_premio, polizaPropia: e.poliza === 'propia', porcentajes: reglasApi.porcentajes, escenarioParcial: reglasApi.escenarioParcial });

describe('simulador: la cuenta local da lo mismo que POST /simulaciones (respuestas grabadas)', () => {
  for (const c of CASOS) {
    it(c.archivo, () => comparar(local(c.entrada), leer<C.SimulacionSalida>(c.archivo)));
  }
  it('el ejemplo paga $ 18.240.000 por adelantado en los dos lados', () => {
    expect(leer<C.SimulacionSalida>('sim-moto').pago_previo.total).toBe(18_240_000);
    expect(local(CASOS[0]!.entrada).adelanto.total).toBe(18_240_000);
  });
});

const VIVA = process.env.CLOVER_API_VIVA;
describe.skipIf(!VIVA)(`simulador contra la API en vivo (${VIVA ?? 'sin CLOVER_API_VIVA'})`, () => {
  for (const c of CASOS) {
    // Las cifras grabadas y la cuenta con pago previo son de una rifa autorizada: se pide ese nivel, no el que trae la API por defecto.
    it(c.archivo, async () => {
      const r = await fetch(`${VIVA}/simulaciones`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...c.entrada, nivel_garantias: 'cinco_garantias' }) });
      expect(r.ok).toBe(true);
      const params = (await (await fetch(`${VIVA}/parametros`)).json()) as C.ParametrosSalida;
      const reglas = reglasDesdeParametros(params, REGLAS, 'cinco_garantias');
      const l = simular({ boletos: c.entrada.cantidad, precio: c.entrada.precio, valorPremio: c.entrada.valor_premio, polizaPropia: c.entrada.poliza === 'propia', porcentajes: reglas.porcentajes, escenarioParcial: reglas.escenarioParcial });
      comparar(l, (await r.json()) as C.SimulacionSalida);
    });
  }
});

// ---------------------------------------------------------------- Traducciones

describe('parámetros y catálogo de tamaños desde la API', () => {
  it('porcentajes y reglas iguales a los del ejemplo', () => {
    expect(reglasApi.porcentajes).toEqual(REGLAS.porcentajes);
    expect(REGLAS.porcentajes.premioMinimo.valor).toBe(30);
    expect(reglasApi.diasMinimosSorteo).toBe(30);
    expect(reglasApi.rifasPorMes).toBe(2);
    expect(reglasApi.horasCierreAntesDelSorteo).toBe(3);
    expect(reglasApi.escenarioParcial).toBe(60);
  });
  it('el catálogo de /parametros coincide con el del ejemplo, 100.000 incluido', () => {
    expect(reglasApi.tamanos).toEqual(REGLAS.tamanos);
  });
  it('acepta el formato anterior de lista sola', () => {
    const lista = leer<C.ParametrosSalida>('parametros').parametros;
    expect(reglasDesdeParametros(lista, REGLAS).porcentajes.pasarela).toEqual({ valor: 2.9, origen: 'supuesto' });
  });
  it('arma la solicitud de registro de persona natural y jurídica', () => {
    expect(solicitudRegistro('juridica', { razonSocial: 'Motos del Valle S.A.S.', nit: '900.000.000-0', representante: 'Andrés Gómez', cedulaRepresentante: '1.000.000.000', certificado: 'camara.pdf', mayorDeEdad: true, aceptaTerminos: true, autorizaDatos: true })).toEqual({
      tipo_persona: 'juridica', razon_social: 'Motos del Valle S.A.S.', nit: '900000000-0', representante_nombre: 'Andrés Gómez', representante_cedula: '1000000000',
      certificado_camara_ref: 'camara.pdf', mayor_de_edad: true, acepta_terminos: true, autoriza_datos: true,
    });
    expect(solicitudRegistro('natural', { nombre: 'Laura Restrepo', cedula: '1.234.567.890', mayorDeEdad: true, aceptaTerminos: true, autorizaDatos: false })).toEqual({
      tipo_persona: 'natural', nombre_completo: 'Laura Restrepo', numero_cedula: '1234567890', mayor_de_edad: true, acepta_terminos: true, autoriza_datos: false,
    });
  });

  it('liquidación esperando la entrega: ningún paso hecho y la cuenta del rifador', () => {
    const l = liquidacionDesdeApi(
      { rifa_codigo: 'RF-1', ventas: 2_000_000, costo_pasarela: 58_000, derechos_causados: 280_000, devolucion_derechos: 10_920_000, comision_causada: 160_000, devolucion_comision: 6_240_000, desembolso: 19_102_000, pagado_por_adelantado: 18_240_000, estado_desembolso: 'espera_entrega', calculada_en: '2027-01-09T04:40:00Z', nota: null } as unknown as C.LiquidacionSalida,
      20_000_000,
      '0112',
    );
    expect(l.linea).toEqual([{ estado: 'Entrega registrada', actual: true }]);
    expect(l.cuentaTerminaEn).toBe('0112');
    expect(l.desembolso).toBe(19_102_000);
  });

  it('liquidación de la segunda ronda: línea del desembolso, doble aprobación y cuenta de destino', () => {
    const l = liquidacionDesdeApi(leer<C.LiquidacionSalida>('liquidacion-linea'), 0);
    // «Liquidación calculada» no es un paso de la línea del rifador; la entrega es el paso actual, sin fecha.
    expect(l.linea).toHaveLength(1);
    expect(l.linea[0]).toMatchObject({ estado: 'Entrega registrada', actual: true });
    expect(l.linea[0]?.fecha).toBeUndefined();
    expect(l.dobleAprobacion).toBe(true);
    expect(l.textoDobleAprobacion).toBe('Por ser mayor que $ 20.000.000, tu desembolso lo aprueban dos personas de Clover.');
    expect(l.cuentaDestino).toEqual({ banco: 'Banco Ejemplo', tipo: 'Ahorros', titular: 'Paula Andrea Prueba Web', terminaEn: '0112' });
    expect(l.cuentaTerminaEn).toBe('0112');
    expect(l.desembolso).toBe(44_010_514);
    expect(l.estadoTexto).toBe('Espera la entrega del premio');
  });

  it('categorías: una sola lista, la de la API (11, Viajes por validar)', () => {
    const c = categoriasDesdeApi(leer<C.CatalogoCategorias>('categorias'));
    expect(c).toHaveLength(11);
    expect(c[0]).toEqual({ codigo: 'motos', nombre: 'Motos', grupo: 'motos', grupoNombre: 'Motos', estado: 'habilitada', disponibleParaCrear: true });
    expect(c.find((x) => x.codigo === 'viajes')?.estado).toBe('por validar');
    expect(c.find((x) => x.codigo === 'celulares')?.grupoNombre).toBe('Tecnología');
  });

  it('ventas de una rifa: hoy, total, compradores y los últimos 7 días', () => {
    const v = ventasDesdeApi(leer<C.VentasRifaRespuesta>('ventas'));
    expect([v.vendidos, v.reservados, v.disponibles, v.recaudo, v.compradoresDistintos]).toEqual([645, 0, 355, 51_600_000, 11]);
    expect(v.hoy).toEqual({ boletos: 5, recaudo: 400_000 });
    expect(v.ultimosDias).toHaveLength(7);
    expect(v.ultimosDias.at(-1)).toEqual({ fecha: '2026-12-01', boletos: 5 });
  });

  it('ventas: cuántas compras y desde qué departamentos; si no se nombra ninguno, no hay lista', () => {
    const base = leer<C.VentasRifaRespuesta>('ventas');
    const v = ventasDesdeApi({ ...base, compras: 90, por_departamento: [{ nombre: 'Antioquia', boletos: 600 }, { nombre: 'Otros o sin dato', boletos: 45 }] });
    expect(v.compras).toBe(90);
    expect(v.porDepartamento).toEqual([{ nombre: 'Antioquia', boletos: 600 }, { nombre: 'Otros o sin dato', boletos: 45 }]);
    expect(ventasDesdeApi({ ...base, compras: 1, por_departamento: [] }).porDepartamento).toBeUndefined();
  });

  it('una venta reciente: números, comprador, medio y hora', () => {
    const v = ventaDesdeApi(leer<C.Pagina_VentaReciente_>('ventas-recientes').items[0]!);
    expect(v.boletos).toEqual([645]);
    expect(v.comprador).toEqual({ alias: 'Comprador', nombre: 'Comprador', ciudad: '' });
    expect(v.medio).toBe('PSE');
    expect(v.total).toBe(80_000);
    expect(v.instante).toBe('2026-12-01T10:05:53-05:00');
    expect(ventaDesdeApi({ ...leer<C.Pagina_VentaReciente_>('ventas-recientes').items[0]!, numeros: '0427, 0428', medio: 'tarjeta' })).toMatchObject({ boletos: [427, 428], medio: 'Tarjeta débito o crédito' });
  });

  it('R15: datos del ganador para coordinar la entrega', () => {
    const r = resultadoDesdeApi(leer<C.SorteoRifador>('sorteo-ganador'));
    expect(r?.boletoGanador).toBe(427);
    expect(r?.ganador).toEqual({ alias: 'Compradora D.', nombre: 'Compradora De Prueba', ciudad: '', verificado: '' });
    expect(r?.ganadorEntrega).toMatchObject({ numero: '0427', nombreCompleto: 'Compradora De Prueba', verificacionIdentidad: 'pendiente', verificacionTexto: 'Verificando identidad' });
    expect(r?.resultadoPublicado).toBe('2027-01-08T23:40:00-05:00');
    expect(r?.ventasCerradas).toBe('2027-01-08T20:01:00-05:00');
    expect(r?.lineaGanador?.map((p) => [p.paso, p.estado])).toEqual([
      ['resultado_publicado', 'hecho'],
      ['ganador_notificado', 'pendiente'],
      ['verificando_identidad', 'pendiente'],
      ['identidad_verificada', 'pendiente'],
    ]);
  });

  it('R18: historial y documentos', () => {
    const h = leer<C.Pagina_HistorialFila_>('historial').items.map(rifaPasadaDesdeApi);
    expect(h.map((x) => [x.id, x.boletoGanador, x.cifras, x.entregado, x.estado])).toEqual([
      ['RF-00203', 35427, 5, '', 'Sorteada'],
      ['RF-00202', 427, 4, '', 'Sorteada'],
    ]);
    expect(h[1]?.ganadorTexto).toBe('Ganó el N.º 0427');
    const d = leer<{ items: C.DocumentoRifador[] }>('documentos').items.map(documentoDesdeApi);
    expect(d.map((x) => [x.id, x.estado, x.grupo])).toEqual([
      ['certificado_camara', 'Verificado', 'empresa'],
      ['verificacion_identidad', 'Verificado', 'empresa'],
      ['certificacion_bancaria', 'Verificado', 'empresa'],
      ['poliza-RF-00142', 'Vigente', 'rifas'],
    ]);
    expect(d[3]?.vence).toBe('2027-05-17');
    // El archivo solo cuando el servidor lo da.
    const cert = leer<{ items: C.DocumentoRifador[] }>('documentos').items[0]!;
    expect('archivo' in documentoDesdeApi(cert)).toBe(false);
    expect(documentoDesdeApi({ ...cert, archivo_ref: 'ARC-1' } as C.DocumentoRifador).archivo).toBe('ARC-1');
  });

  it('R19: perfil público con seguidores en null (la capa social no existe aún)', () => {
    const r = rifadorDesdeApi(leer<C.PerfilRifadorRespuesta>('perfil'), null, leer<C.PerfilPublicoRespuesta>('perfil-publico'), null);
    expect(r.seguidores).toBeNull();
    expect(r.descripcion).toBe('');
    expect(r.ciudad).toBe('Cali');
    expect([r.rifasRealizadas, r.premiosEntregados]).toEqual([12, 12]);
    // Sin entregas ni reclamos el servidor manda null y la pantalla no pinta «0 de 0».
    expect([r.entregasATiempo, r.reclamosResueltos]).toEqual([undefined, undefined]);
    const con = { ...leer<C.PerfilPublicoRespuesta>('perfil-publico'), entregas_a_tiempo: { cuantos: 5, total: 6, texto: '5 de 6 a tiempo' }, reclamos_resueltos: { cuantos: 1, total: 1, texto: '1 de 1 resueltos' } };
    const c = rifadorDesdeApi(leer<C.PerfilRifadorRespuesta>('perfil'), null, con, null);
    expect([c.entregasATiempo, c.reclamosResueltos]).toEqual([{ cuantos: 5, total: 6 }, { cuantos: 1, total: 1 }]);
    // Sin `GET /usuarios/yo` no se inventa el contacto (antes salía el del ejemplo).
    expect([r.correo, r.celular]).toEqual(['', '']);
  });

  it('ventas de hoy de una rifa cuando hay varias en venta', () => {
    const inicio = { ventas_hoy: { boletos: 25, recaudo: 2_000_000 }, rifas_activas: [{}, {}] } as unknown as C.InicioRespuesta;
    expect(ventasDeHoy(inicio, 0, 2_000)).toEqual({ boletos: 0, recaudo: 0 });
    expect(ventasDeHoy(inicio, 25, 80_000)).toEqual({ boletos: 25, recaudo: 2_000_000 });
    const una = { ventas_hoy: { boletos: 25, recaudo: 2_000_000 }, rifas_activas: [{}] } as unknown as C.InicioRespuesta;
    expect(ventasDeHoy(una, 640, 80_000)).toEqual({ boletos: 25, recaudo: 2_000_000 });
  });

  it('lee las fechas de la API tal como vienen, con la zona de Bogotá (sin convertir)', () => {
    expect(enBogota('2027-01-15T23:00:00-05:00')).toEqual({ fecha: '2027-01-15', hora: '23:00', instante: '2027-01-15T23:00:00-05:00' });
    expect(enBogota('2026-12-01T10:05:53.729664-05:00').instante).toBe('2026-12-01T10:05:53-05:00');
    expect(enBogota('2027-05-17')).toEqual({ fecha: '2027-05-17', hora: '00:00', instante: '2027-05-17T00:00:00-05:00' });
  });
});

describe('repositorio de la API (respuestas grabadas)', () => {
  const nuevo = () => {
    const f = apiFalsa({ conSesion: true });
    let token: string | null = null;
    const repo = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: f.falsa, correoEnsayo: 'andres.gomez@ejemplo.com', token: () => token, guardarToken: (t) => (token = t) });
    return { repo, f, token: () => token };
  };

  it('en ensayo entra solo con el código del buzón y luego manda el token', async () => {
    const { repo, f, token } = nuevo();
    const s = await repo.obtenerSesion();
    expect(token()).toBe('token-de-prueba');
    expect(f.tokenEnviado()).toBe(true);
    expect(s?.rifador.nombre).toBe('Motos del Valle S.A.S.');
    expect(s?.rifador.nit).toBe('900.000.000-0');
    expect(s?.rifador.cuentaBancaria?.terminaEn).toBe('4321');
    expect(s?.ensayo).toBe(true);
    expect(f.pedidas.slice(0, 5)).toEqual(['GET /entorno', 'POST /acceso/codigos', 'GET /ensayo/buzon?destino=andres.gomez%40ejemplo.com', 'POST /acceso/sesiones', 'GET /rifador/perfil']);
  });

  it('muchas pantallas a la vez sin sesión: una sola entrada de ensayo', async () => {
    const { repo, f } = nuevo();
    await Promise.all([repo.obtenerInicio(), repo.obtenerRifador(), repo.listarRifas(), repo.obtenerRifa('RF-00142'), repo.obtenerVerificacion()]);
    expect(f.pedidas.filter((p) => p === 'POST /acceso/codigos')).toHaveLength(1);
    expect(f.pedidas.filter((p) => p === 'POST /acceso/sesiones')).toHaveLength(1);
  });

  it('el avance trae solo lo que ya sirvió; el respaldo es el reverso', async () => {
    const falsa = (async (entrada: string | URL | Request) =>
      Response.json(new URL(String(entrada)).pathname === '/identidad/avance' ? { frente: 'ARC-F', respaldo: 'ARC-R', selfie: null } : { es_ensayo: true, hora_servidor: '2026-12-29T10:00:00-05:00' })) as typeof fetch;
    expect(await crearRepositorioApi({ url: 'http://api', fetch: falsa, token: () => 't', guardarToken: () => undefined }).avanceIdentidad()).toEqual({ frente: 'ARC-F', reverso: 'ARC-R' });
  });

  it('una verificación sin enviar es null: no cuenta como hecha', async () => {
    const con = async (estado: string, visible: string) => {
      const base = leer<Record<string, unknown>>('verificacion');
      const falsa = (async (entrada: string | URL | Request) =>
        Response.json(new URL(String(entrada)).pathname === '/rifador/verificacion' ? { ...base, estado, estado_visible: visible } : { es_ensayo: true, hora_servidor: '2026-12-29T10:00:00-05:00' })) as typeof fetch;
      return crearRepositorioApi({ url: 'http://api', fetch: falsa, token: () => 't', guardarToken: () => undefined }).obtenerVerificacion();
    };
    expect(await con('sin_enviar', 'Sin enviar')).toBeNull();
    expect((await con('aprobada', 'Aprobada'))?.estado).toBe('Aprobada');
  });

  it('inicio: ventas de hoy, cupo y la rifa de la moto', async () => {
    const i = await nuevo().repo.obtenerInicio();
    expect(i.hoy).toBe('2026-11-30');
    expect(i.ventasHoy).toEqual({ boletos: 30, recaudo: 2_400_000 });
    expect(i.cupo).toEqual({ mes: 'noviembre', usadas: 1, maximo: 2 });
    expect(i.rifasActivas.map((r) => [r.id, r.titulo, r.vendidos, r.estado])).toEqual([['RF-00142', 'Moto Yamaha MT-03 2027', 640, 'En venta']]);
    // Sin el módulo de mensajes la API no da el contador: null («—»), no el del ejemplo.
    expect(i.mensajesSinLeer).toBeNull();
    expect(i.preguntasSinResponder).toBeNull();
  });

  it('detalle de la rifa: sorteo en hora de Bogotá, autorización y línea de tiempo', async () => {
    const r = await nuevo().repo.obtenerRifa('RF-00142');
    expect([r.fechaSorteo, r.horaSorteo, r.loteria, r.boletos, r.precio, r.autorizacion]).toEqual(['2027-01-15', '23:00', 'medellin', 1000, 80_000, 'Res. 0000 de 2026']);
    expect(r.premio.valor).toBe(32_000_000);
    expect(r.linea.map((h) => h.estado)).toEqual(['En revisión', 'Con observaciones', 'En revisión', 'Radicada', 'Autorizada', 'En venta']);
    expect(r.linea[1]?.nota).toBe('Pedimos la factura legible.');
  });

  it('números: conteos, bloques, un tramo y buscar un número', async () => {
    const { repo } = nuevo();
    const v = await repo.obtenerVentas('RF-00142');
    // Los disponibles salen del conteo de números, grabado 5 ventas antes que las ventas.
    expect([v.vendidos, v.reservados, v.disponibles, v.recaudo]).toEqual([645, 0, 360, 51_600_000]);
    const bloques = await repo.obtenerBloques('RF-00142');
    expect(bloques.reduce((s, b) => s + b.disponibles, 0)).toBe(v.disponibles);
    expect(bloques).toHaveLength(10);
    expect(bloques.reduce((s, b) => s + b.vendidos, 0)).toBe(640);
    const tramo = await repo.obtenerMapa('RF-00142', { desde: 400, hasta: 499 });
    expect(tramo.estados).toHaveLength(100);
    expect(tramo.estados[27]).toBe('Vendido');
    expect(await repo.obtenerNumero('RF-00142', 427)).toEqual({ numero: 427, estado: 'Vendido', comprador: 'laura.r', comprado: '2026-12-01T10:15:00-05:00' });
    await expect(repo.obtenerNumero('RF-00142', 1000)).rejects.toMatchObject({ codigo: 'invalido' });
  });

  it('sin resultado ni liquidación todavía: null, sin inventar', async () => {
    const { repo } = nuevo();
    expect(await repo.obtenerResultado('RF-00142')).toBeNull();
    expect(await repo.obtenerLiquidacion('RF-00142')).toBeNull();
  });

  it('R14: ventas recientes desde la API, con el límite pedido', async () => {
    const { repo, f } = nuevo();
    const v = await repo.listarVentasRecientes('RF-00142', 5);
    expect(v).toHaveLength(5);
    expect(f.pedidas).toContain('GET /rifador/rifas/RF-00142/ventas/recientes?pagina=1&por_pagina=5');
  });

  it('historial y categorías salen de la API', async () => {
    const { repo } = nuevo();
    expect((await repo.listarHistorial()).map((h) => h.id)).toEqual(['RF-00203', 'RF-00202']);
    expect((await repo.obtenerCategorias()).map((c) => c.nombre)).toContain('Computadores y tecnología');
  });

  it('los errores de la API llegan con su mensaje y su código estable', async () => {
    const { repo } = nuevo();
    await expect(repo.obtenerRifa('RF-99999')).rejects.toMatchObject({ codigo: 'no-encontrado', codigoApi: 'NO_GRABADA' });
  });

  it('lo que la API aún no trae avisa que no está; nunca sale un dato del ejemplo', async () => {
    const { repo } = nuevo();
    expect(operacionesSinRuta(repo)).toEqual(['registrarEntrega']);
    await expect(repo.registrarEntrega('RF-00142', { fecha: '2027-01-20', lugar: 'Cali', acta: 'acta.pdf', declaracion: 'declaracion.pdf' })).rejects.toMatchObject({ codigo: 'no-disponible' });
    // La API de mentira no tiene estas rutas: tiene que llegar el error, no la lista del ejemplo.
    await expect(repo.listarVideos()).rejects.toMatchObject({ codigoApi: 'NO_GRABADA' });
    await expect(repo.listarGrupos()).rejects.toMatchObject({ codigoApi: 'NO_GRABADA' });
  });

  it('un error de red llega con mensaje para la pantalla', async () => {
    const caido = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    await expect(crearRepositorioApi({ url: 'http://x', fetch: caido }).obtenerReglas()).rejects.toMatchObject({ codigo: 'red' });
  });
});

// ---------------------------------------------------------------- Segunda ronda contra la API en vivo

describe.skipIf(!VIVA)(`segunda ronda contra la API en vivo (${VIVA ?? 'sin CLOVER_API_VIVA'})`, () => {
  const conectar = async (correo: string) => {
    let token: string | null = null;
    const repo = crearRepositorioApi({ url: VIVA, correoEnsayo: correo, token: () => token, guardarToken: (t) => (token = t) });
    await repo.obtenerSesion();
    const crudo = async (ruta: string, init: RequestInit = {}) => {
      const r = await fetch(`${VIVA}${ruta}`, { ...init, headers: { Authorization: `Bearer ${token ?? ''}` } });
      return { estado: r.status, cuerpo: r.status === 204 ? null : ((await r.json()) as unknown), tipo: r.headers.get('content-type') };
    };
    return { repo, crudo };
  };
  // Cuenta sembrada (Motos del Valle, RF-00142 en venta) y la de una rifa ya liquidada de la base que se esté probando:
  // `CLOVER_API_VIVA_CUENTA=correo,RF-00213`. Sin ella, esas pruebas se omiten.
  const [correoLiquidada = '', liquidada = ''] = (process.env.CLOVER_API_VIVA_CUENTA ?? '').split(',');
  let semilla: ReturnType<typeof conectar> | undefined;
  let prueba: ReturnType<typeof conectar> | undefined;
  const deSemilla = () => (semilla ??= conectar('andres.gomez@ejemplo.com'));
  const dePrueba = () => (prueba ??= conectar(correoLiquidada));

  it.skipIf(!liquidada)('toda fecha sale con la zona de Bogotá (-05:00) y el JSON dice charset utf-8', async () => {
    const s = await deSemilla();
    const p = await dePrueba();
    const respuestas = await Promise.all([
      s.crudo('/entorno'),
      s.crudo('/rifador/inicio'),
      s.crudo('/rifador/perfil'),
      s.crudo('/rifador/rifas/RF-00142'),
      s.crudo('/rifador/rifas/RF-00142/ventas'),
      s.crudo('/rifador/rifas/RF-00142/ventas/recientes?pagina=1&por_pagina=20'),
      s.crudo('/rifador/documentos'),
      s.crudo('/rifador/perfil-publico'),
      p.crudo(`/rifador/rifas/${liquidada}/sorteo`),
      p.crudo(`/rifador/rifas/${liquidada}/liquidacion`),
      p.crudo('/rifador/historial?pagina=1&por_pagina=20'),
      p.crudo('/rifador/verificacion'),
    ]);
    const fechas: string[] = [];
    const recorrer = (v: unknown): void => {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) fechas.push(v);
      else if (Array.isArray(v)) v.forEach(recorrer);
      else if (v && typeof v === 'object') Object.values(v).forEach(recorrer);
    };
    for (const r of respuestas) {
      expect(r.estado).toBe(200);
      expect(r.tipo).toMatch(/application\/json; charset=utf-8/i);
      recorrer(r.cuerpo);
    }
    expect(fechas.length).toBeGreaterThan(20);
    expect(fechas.filter((f) => !f.endsWith('-05:00'))).toEqual([]);
  });

  it('categorías: la lista de la API', async () => {
    const { repo } = await deSemilla();
    const c = await repo.obtenerCategorias();
    expect(c.map((x) => x.codigo)).toEqual(expect.arrayContaining(['motos', 'carros', 'celulares', 'computadores-y-tecnologia', 'videojuegos', 'herramientas', 'viajes']));
    expect(new Set(c.map((x) => x.codigo)).size).toBe(c.length);
  });

  it('R14: ventas por día, recientes y enlace de la rifa', async () => {
    const { repo } = await deSemilla();
    const [v, recientes, rifa] = await Promise.all([repo.obtenerVentas('RF-00142'), repo.listarVentasRecientes('RF-00142', 10), repo.obtenerRifa('RF-00142')]);
    expect(v.ultimosDias).toHaveLength(7);
    expect(v.ultimosDias.reduce((s, d) => s + d.boletos, 0)).toBeLessThanOrEqual(v.vendidos);
    expect(v.ultimosDias.at(-1)?.boletos).toBe(v.hoy.boletos);
    expect(v.vendidos + v.reservados + v.disponibles).toBe(rifa.boletos);
    expect(recientes.length).toBeGreaterThan(0);
    expect(recientes.every((x) => x.boletos.length > 0 && x.total > 0)).toBe(true);
    expect(rifa.enlace).toMatch(/\/r\/RF-00142$/);
  });

  it.skipIf(!liquidada)('R15 y R17: ganador ya verificado, línea del desembolso y cuenta de destino', async () => {
    const { repo } = await dePrueba();
    const r = await repo.obtenerResultado(liquidada);
    expect(r?.ganadorEntrega?.nombreCompleto).toBeTruthy();
    expect(r?.ganadorEntrega?.verificacionIdentidad).toBe('verificada');
    expect(r?.resultadoPublicado).toMatch(/-05:00$/);
    const l = await repo.obtenerLiquidacion(liquidada);
    expect(l?.cuentaDestino?.terminaEn).toMatch(/^\d{4}$/);
    expect(l?.linea.length).toBeGreaterThan(0);
  });

  it.skipIf(!liquidada)('R18: la rifa terminada está en el historial', async () => {
    const p = await dePrueba();
    expect((await p.repo.listarHistorial()).map((h) => h.id)).toContain(liquidada);
  });

  it('R18 y R19: documentos, perfil público y contadores', async () => {
    const s = await deSemilla();
    const docs = await s.repo.listarDocumentos();
    expect(docs.map((d) => d.tipo)).toEqual(expect.arrayContaining(['certificado_camara', 'certificacion_bancaria', 'poliza']));
    const rifador = await s.repo.obtenerRifador();
    expect(rifador.correo).toBe('andres.gomez@ejemplo.com');
    const inicio = await s.repo.obtenerInicio();
    // Un número o «no lo sé»; nunca un dato del ejemplo.
    for (const n of [rifador.seguidores, inicio.mensajesSinLeer, inicio.preguntasSinResponder]) expect(n === null || Number.isInteger(n)).toBe(true);
  });

  it.skipIf(!liquidada)('R19: editar el perfil público y rechazo de teléfonos', async () => {
    const { repo } = await dePrueba();
    const r = await repo.actualizarPerfil({ descripcion: 'Rifas de prueba de la web de Clover.', ciudad: 'Cali' });
    expect([r.descripcion, r.ciudad]).toEqual(['Rifas de prueba de la web de Clover.', 'Cali']);
    await expect(repo.actualizarPerfil({ descripcion: 'Escríbeme al 3001234567 y te separo números.' })).rejects.toMatchObject({ codigo: 'invalido' });
  });

  it.skipIf(!liquidada)('archivos: sube por referencia y los errores de tipo y tamaño llegan con su mensaje', async () => {
    const { repo, crudo } = await dePrueba();
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const a = await repo.subirArchivo('foto_premio', new Blob([png], { type: 'image/png' }), 'foto.png');
    expect(a.referencia).toMatch(/^ARC-/);
    expect(a.tipo).toBe('image/png');
    await expect(repo.subirArchivo('evidencia', new Blob(['hola'], { type: 'text/plain' }), 'notas.txt')).rejects.toMatchObject({
      codigo: 'invalido',
      codigoApi: 'TIPO_NO_PERMITIDO',
      message: 'Este archivo no es PDF. Sube un archivo PDF.',
    });
    const relleno = new Uint8Array(10 * 1024 * 1024 + 10).fill(48);
    await expect(repo.subirArchivo('evidencia', new Blob(['%PDF-1.4\n', relleno], { type: 'application/pdf' }), 'grande.pdf')).rejects.toMatchObject({
      codigoApi: 'ARCHIVO_DEMASIADO_GRANDE',
      message: 'El archivo pesa más de 10 MB. Sube uno más liviano.',
    });
    expect((await crudo(`/archivos/${a.referencia}`, { method: 'DELETE' })).estado).toBe(204);
  });

  it.skipIf(!liquidada)('descartar un borrador: DELETE y ya no está', async () => {
    const { repo } = await dePrueba();
    expect(await repo.obtenerBorrador()).toBeNull();
    const b = await repo.guardarBorrador({ id: '', paso: 1, premio: { nombre: 'Borrador para descartar', fotos: 0, tieneVideo: false }, evidencias: [], actualizado: '' });
    expect(b.id).toMatch(/^RF-/);
    await repo.descartarBorrador();
    expect(await repo.obtenerBorrador()).toBeNull();
  });
});
