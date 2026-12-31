/** Regalos, respaldo, atención, avisos, idioma y asistente: el ejemplo, lo que se manda a la API y sus errores. */
import { describe, expect, it } from 'vitest';
import { crearRepositorioApi } from '../api';
import { bloqueDesdeApi } from '../api/asistente';
import { partirEventos } from '../api/en-vivo';
import { mensajeDesdeApi } from '../api/social';
import { datosEntregaDesdeApi } from '../api/regalos';
import { crearRepositorioEjemplo } from '../ejemplo';
import { formatearPesos } from '../formato';
import { pendientesDeBorrador, frasePendientes } from './asistente';
import { validarRegalo } from './regalos';
import { pasosDelCaso, type CasoRespaldoRifa } from './respaldo';
import { enlaceVivo } from './vivo';

function api(rutas: Record<string, unknown>) {
  const pedidas: { clave: string; json: unknown }[] = [];
  const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const clave = `${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}${url.search}`;
    pedidas.push({ clave, json: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined });
    const r = rutas[clave];
    return r instanceof Response ? r.clone() : r === undefined ? Response.json({ error: { codigo: 'NO_GRABADA', mensaje: clave } }, { status: 404 }) : Response.json(r);
  }) as typeof fetch;
  return { repo: crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: falsa, token: () => 'token', guardarToken: () => undefined }), pedidas };
}
const falla = (estado: number, codigo: string, mensaje: string) => Response.json({ error: { codigo, mensaje, detalles: {} } }, { status: estado });
const ejemplo = () => crearRepositorioEjemplo();
const RIFA = 'RF-00142';

describe('regalos', () => {
  const nuevo = { tipo: 'bono' as const, descripcion: 'Tienda', valor: 100_000, cantidad: 2, acepta: true, clave: 'c1' };

  it('dice qué falta con los topes de la rifa', () => {
    const de = { valorMinimo: 20_000, ganadoresMaximo: 10, antesDe: '2027-01-14T23:00:00-05:00' };
    const ahora = '2026-11-30T09:41:00-05:00';
    const revisar = (c: Partial<typeof nuevo> & { enFecha?: boolean; elegirEn?: string }) => validarRegalo({ ...nuevo, enFecha: false, ...c }, de, ahora, formatearPesos, (i) => i.slice(0, 10));
    expect(revisar({})).toEqual({});
    expect(revisar({ descripcion: ' a ', valor: 1000, cantidad: 11 })).toMatchObject({ descripcion: expect.stringContaining('tienda'), valor: expect.stringContaining('20.000'), cantidad: expect.stringContaining('1 a 10') });
    expect(revisar({ enFecha: true }).elegirEn).toContain('Elige la fecha');
    expect(revisar({ enFecha: true, elegirEn: '2026-11-30T09:43:00-05:00' }).elegirEn).toContain('5 minutos');
    expect(revisar({ enFecha: true, elegirEn: '2027-01-15T09:00:00-05:00' }).elegirEn).toContain('2027-01-14');
  });

  it('del titular de la cuenta no sale nada: solo adónde entregar', () => {
    const d = datosEntregaDesdeApi({ alias: 'laura.r', que: 'Bono', datos: { titular: 'Laura Restrepo', documento: '52.000.000', medio: 'nequi', numero: '3001234567' }, nota: 'n' });
    expect(JSON.stringify(d)).not.toMatch(/Restrepo|52\.000/);
    expect(d).toMatchObject({ filas: [{ etiqueta: 'Medio', valor: 'Nequi' }, { etiqueta: 'Número', valor: '3001234567' }], copiar: '3001234567' });
  });

  it('con cuenta de banco salen el nombre y el documento, que el banco pide', () => {
    const datos = { titular: 'Laura Restrepo', documento: '52000000', medio: 'cuenta', banco: 'Banco Uno', tipo_cuenta: 'ahorros', numero: '000123' };
    const d = datosEntregaDesdeApi({ alias: 'laura.r', que: '1 regalo de $ 100.000', datos, nota: 'n' });
    expect(d.filas.map((f) => f.valor)).toEqual(['Cuenta bancaria', '000123', 'Banco Uno', 'Ahorros', 'Laura Restrepo', '52000000']);
    expect(d.copiar).toBe('000123');
  });

  it('sin fecha se elige de una vez, y el no del servidor llega con su texto', async () => {
    const a = api({ [`POST /rifador/rifas/${RIFA}/regalos`]: falla(409, 'REGALO_ATRASADO', 'Entrega primero el que está atrasado.') });
    await expect(a.repo.crearRegalo(RIFA, nuevo)).rejects.toMatchObject({ codigoApi: 'REGALO_ATRASADO', message: 'Entrega primero el que está atrasado.' });
    expect(a.pedidas[0]?.json).toEqual({ tipo: 'bono', descripcion: 'Tienda', valor: 100_000, cantidad: 2, ahora_mismo: true, acepta: true, clave_cliente: 'c1' });
  });

  it('en el ejemplo se programa, se cambia de fecha y se cancela; también en dinero', async () => {
    const repo = ejemplo();
    const antes = await repo.obtenerRegalos(RIFA);
    expect(antes.tipos.find((t) => t.tipo === 'dinero')?.disponible).toBe(true);
    expect((await repo.crearRegalo(RIFA, { ...nuevo, tipo: 'dinero', descripcion: '', clave: 'c0', elegirEn: '2026-12-09T18:00:00-05:00' })).que).toBe(`2 regalos de ${formatearPesos(100_000)}`);
    const r = await repo.crearRegalo(RIFA, { ...nuevo, elegirEn: '2026-12-10T18:00:00-05:00' });
    expect(r).toMatchObject({ estado: 'programado', puede: { cancelar: true } });
    expect(await repo.cambiarFechaRegalo(r.codigo, '2026-12-11T18:00:00-05:00')).toMatchObject({ elegirEn: '2026-12-11T18:00:00-05:00' });
    expect(await repo.cancelarRegalo(r.codigo)).toMatchObject({ estado: 'cancelado' });
  });
});

describe('respaldo después de publicar', () => {
  it('con póliza de aseguradora no hay respaldo, y eso no es un error', async () => {
    const a = api({ [`GET /rifador/rifas/${RIFA}/respaldo`]: falla(409, 'RESPALDO_NO_APLICA', 'Lleva póliza.') });
    expect(await a.repo.respaldoDeRifa(RIFA)).toBeNull();
  });

  it('otro error sí llega, y un código ajeno a Clover se dice', async () => {
    const a = api({ [`GET /rifador/rifas/${RIFA}/respaldo`]: falla(404, 'RIFA_NO_ENCONTRADA', 'No existe.'), 'GET /respaldos/99999': falla(404, 'RESPALDO_NO_EXISTE', 'Ese código no es de Clover.') });
    await expect(a.repo.respaldoDeRifa(RIFA)).rejects.toMatchObject({ codigoApi: 'RIFA_NO_ENCONTRADA' });
    await expect(a.repo.verificarRespaldo('99999')).rejects.toMatchObject({ codigoApi: 'RESPALDO_NO_EXISTE' });
    await expect(ejemplo().verificarRespaldo('99999')).rejects.toMatchObject({ codigoApi: 'RESPALDO_NO_EXISTE' });
  });

  it('cuenta los pasos: con deuda, el caso no está del todo cerrado', () => {
    const caso = (estado: CasoRespaldoRifa['estado'], debes?: number): CasoRespaldoRifa => ({ codigo: 'C', estado, pedido: '', ...(debes === undefined ? {} : { cuenta: { compra: 1, deTusVentas: 0, teCobramos: 1, pagaste: 0, debes } }) });
    expect([caso('por_llamar'), caso('por_cotizar'), caso('compra_aprobada'), caso('entregado', 500), caso('entregado', 0)].map(pasosDelCaso)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('mensajes, grupos, preguntas y soporte', () => {
  it('la ficha de quien compra trae su alias, nunca su nombre ni su documento', async () => {
    const f = await ejemplo().obtenerFichaComprador('CV-laura');
    expect(f).toMatchObject({ alias: 'laura.r' });
    expect(Object.keys(f).sort()).toEqual(['alias', 'compras', 'conversacionId', 'enCloverDesde', 'primeraCompra', 'teSigueDesde']);
  });

  it('un canal no se archiva', async () => {
    await expect(ejemplo().ajustarConversacion('CV-canal', { archivada: true })).rejects.toMatchObject({ codigoApi: 'NO_SE_ARCHIVA' });
  });

  it('sacar a alguien lo quita y baja la cuenta; cerrar el grupo es para siempre', async () => {
    const repo = ejemplo();
    const miembros = async () => (await repo.listarGrupos()).find((g) => g.id === 'GR-1')?.miembros ?? 0;
    const habia = await miembros();
    await repo.sacarDelGrupo('GR-1', 'US-102');
    expect(await miembros()).toBe(habia - 1);
    expect((await repo.listarMiembrosGrupo('GR-1')).map((m) => m.nombre)).not.toContain('laura.r');
    await repo.cerrarGrupo('GR-1');
    await expect(repo.invitarAlGrupo('GR-1', ['US-107'])).rejects.toMatchObject({ codigoApi: 'GRUPO_EN_REVISION' });
    await expect(repo.cerrarGrupo('GR-2')).rejects.toMatchObject({ codigo: 'no-autorizado' });
  });

  it('una pregunta se oculta y vuelve a su lugar', async () => {
    const repo = ejemplo();
    const ids = async () => (await repo.listarPreguntas()).map((p) => p.id);
    const antes = await ids();
    const una = antes[1] ?? '';
    await repo.ocultarPregunta(una);
    expect(await ids()).not.toContain(una);
    expect((await repo.listarPreguntasOcultas()).map((p) => p.id)).toEqual([una]);
    await repo.mostrarPregunta(una);
    expect(await ids()).toEqual(antes);
  });

  it('un caso se responde y se cierra; cerrado ya no recibe mensajes', async () => {
    const repo = ejemplo();
    expect((await repo.responderCaso('SP-2207', ' Aquí va ')).mensajes.at(-1)).toMatchObject({ autor: 'yo', texto: 'Aquí va' });
    expect(await repo.cerrarCaso('SP-2207')).toMatchObject({ abierto: false, situacion: 'cerrado' });
    await expect(repo.responderCaso('SP-2207', 'Otra cosa')).rejects.toMatchObject({ codigoApi: 'CASO_CERRADO' });
  });

  it('en la API: ajustes solo con lo que cambia, invitaciones con su razón y casos escalados «en trámite»', async () => {
    const caso = { codigo: 'SP-1', tipo: 'otro', asunto: 'A', estado: 'escalado', estado_texto: 'En trámite', abierto: true, cerrado_en: null, creado_en: '2026-12-01T10:00:00-05:00', mensajes: [{ id: 'm', autor: 'Clover', autor_tipo: 'sistema', texto: 'Hola', adjuntos: [1, 2], creado_en: '2026-12-01T10:00:00-05:00' }] };
    const a = api({
      'PATCH /conversaciones/CV-1/ajustes': {},
      'POST /grupos/GR-1/invitaciones': { invitaciones: [{ usuario: 'US-1', invitado: true, razon: null }, { usuario: 'US-2', invitado: false, razon: 'no_recibe_invitaciones' }] },
      'GET /rifador/soporte/SP-1': caso,
      'POST /reportes': {},
    });
    await a.repo.ajustarConversacion('CV-1', { silenciada: true });
    expect(a.pedidas[0]?.json).toEqual({ silenciada: true });
    expect(await a.repo.invitarAlGrupo('GR-1', ['US-1', 'US-2'])).toEqual({ invitadas: 1, fuera: [{ persona: 'US-2', razon: 'no_recibe_invitaciones' }] });
    expect(await a.repo.obtenerCaso('SP-1')).toMatchObject({ situacion: 'en_tramite', mensajes: [{ autor: 'sistema', adjuntos: 2, instante: '2026-12-01T10:00:00-05:00' }] });
    await a.repo.reportarPregunta('PR-1', 'Es una estafa');
    expect(a.pedidas.at(-1)?.json).toMatchObject({ objeto_tipo: 'pregunta', objeto_id: 'PR-1', detalle: 'Es una estafa' });
  });
});

describe('personas bloqueadas, mensajes leídos y archivos del asistente', () => {
  it('lista a quien está bloqueado por su alias y lo desbloquea por su código', async () => {
    const { repo, pedidas } = api({
      'GET /cuenta/bloqueos?limite=50': { items: [{ codigo: 'US-7', alias: 'laura.r', nombre: 'Laura R.', bloqueado_en: '2026-12-26T03:00:00-05:00' }], siguiente_cursor: null },
      'DELETE /bloqueos/US-7': new Response(null, { status: 204 }),
    });
    expect(await repo.listarBloqueados()).toEqual([{ persona: 'US-7', alias: 'laura.r', desde: '2026-12-26T03:00:00-05:00' }]);
    await repo.desbloquearPersona('US-7');
    expect(pedidas.at(-1)?.clave).toBe('DELETE /bloqueos/US-7');
  });

  it('un video para subtítulos no se sube como si fuera una evidencia', async () => {
    const propositos: (string | null)[] = [];
    const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
      if (String(entrada).endsWith('/archivos')) {
        propositos.push(String((init?.body as FormData).get('proposito')));
        return Response.json({ referencia: 'ARC-1', nombre: 'a', tipo: 'x', tamano: 1 }, { status: 201 });
      }
      return Response.json({ id: 'M1', autor: 'asistente', texto: 'Listo', bloques: [], sugerencias: [], creado_en: '2026-12-26T10:00:00-05:00' }, { status: 201 });
    }) as typeof fetch;
    const repo = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: falsa, token: () => 'token', guardarToken: () => undefined });
    const archivo = new Blob(['x']);
    await repo.enviarAlAsistente('C1', 'Lee mi factura', { archivo, nombre: 'factura.pdf' });
    await repo.enviarAlAsistente('C1', 'Ponle subtítulos a mi video', { archivo, nombre: 'moto.mp4', proposito: 'video_contenido' });
    expect(propositos).toEqual(['evidencia', 'video_contenido']);
  });

  it('dice de quién es cada mensaje y si ya lo leyeron, y no pone alias a lo propio', () => {
    const base = { secuencia: 1, tipo: 'texto', texto: 'Hola', avisos: [], estado: 'visible', enviado_en: '2026-12-26T10:00:00-05:00' };
    const ajeno = mensajeDesdeApi({ ...base, id: '1', autor: { nombre: 'diana.s', es_yo: false } } as never, 'CV-1');
    const propio = mensajeDesdeApi({ ...base, id: '2', visto: true, autor: { nombre: 'Motos del Valle', es_yo: true } } as never, 'CV-1');
    expect(ajeno.alias).toBe('diana.s');
    expect(ajeno.leido).toBeUndefined();
    expect(propio.alias).toBeUndefined();
    expect(propio.leido).toBe(true);
  });
});

describe('avisos y preferencias', () => {
  it('un icono que la app no conoce sale con la campana, y sin enlace no lleva a ninguna parte', async () => {
    const a = api({ 'GET /avisos?app=rifadores&por_pagina=20': { items: [{ id: '1', tipo: 't', icono: 'cohete', titulo: 'T', detalle: null, enlace: null, leido: false, creado_en: '2026-12-01T10:00:00-05:00' }], total: 1 } });
    expect((await a.repo.listarAvisos()).avisos[0]).toMatchObject({ icono: 'campana', detalle: '', enlace: null, instante: '2026-12-01T10:00:00-05:00' });
  });

  it('guarda solo la preferencia que cambió', async () => {
    const a = api({ 'PUT /usuarios/yo/notificaciones': { mensajes: true, preguntas: true, revisiones: true, resumen_ventas: false, sorteo_entrega: true } });
    expect(await a.repo.guardarPreferenciasAvisos({ resumenVentas: false })).toMatchObject({ resumenVentas: false, mensajes: true });
    expect(a.pedidas[0]?.json).toEqual({ resumen_ventas: false });
  });

  it('en el ejemplo, leerlos todos deja la cuenta en cero', async () => {
    const repo = ejemplo();
    expect(await repo.contarAvisosSinLeer()).toBeGreaterThan(0);
    await repo.marcarAvisosLeidos();
    expect(await repo.contarAvisosSinLeer()).toBe(0);
  });
});

describe('idioma, país y textos legales', () => {
  it('no ofrece un idioma que la app no conoce', async () => {
    const a = api({ 'GET /idiomas': [{ codigo: 'es', nombre: 'Español' }, { codigo: 'fr', nombre: 'Français' }] });
    expect(await a.repo.listarIdiomas()).toEqual([{ codigo: 'es', nombre: 'Español' }]);
  });

  it('un texto sin revisar llega marcado como borrador', async () => {
    const t = { clave: 'terminos', idioma: 'en', version: '2', titulo: 'Terms', corto: [], puntos: [], vale: false, aviso: 'Vale el español.', revision: 'por_revisar', revision_texto: 'Por revisar por abogado' };
    const a = api({ 'GET /textos-legales/terminos?idioma=en': t });
    expect(await a.repo.leerTextoLegal('terminos', 'en')).toMatchObject({ vale: false, aviso: 'Vale el español.', porRevisar: 'Por revisar por abogado' });
  });

  it('si el texto cambió mientras se leía, no se da por aceptado', async () => {
    const a = api({ 'POST /usuarios/yo/textos-legales': falla(409, 'TEXTO_CON_OTRA_VERSION', 'Hay una versión nueva.') });
    await expect(a.repo.aceptarTextoLegal({ clave: 'terminos', version: '1', idioma: 'es' })).rejects.toMatchObject({ codigoApi: 'TEXTO_CON_OTRA_VERSION' });
  });
});

describe('asistente', () => {
  it('dice lo que falta mirando el borrador', () => {
    const vacio = pendientesDeBorrador(null, 0);
    expect([vacio.listos, vacio.total]).toEqual([0, 6]);
    expect(frasePendientes(vacio)).toContain('lo que necesita');
    const deEjemplo = pendientesDeBorrador(null, 18_240_000, true);
    expect(deEjemplo.listos).toBe(4);
    expect(deEjemplo.pie).toContain('18.240.000');
    expect(frasePendientes({ listos: 5, total: 6 })).toContain('Te falta 1 cosa.');
    expect(frasePendientes({ listos: 6, total: 6 })).toContain('No te falta nada');
  });

  it('en el ejemplo no cambia nada hasta confirmar, y lo resuelto no se repite', async () => {
    const repo = ejemplo();
    const { id } = await repo.crearCharlaAsistente({ rifaId: RIFA });
    const m = await repo.enviarAlAsistente(id, 'Ayúdame a mejorar la descripción');
    const b = m.bloques.find((x) => x.tipo === 'sugerencia');
    if (b?.tipo !== 'sugerencia') throw new Error('sin sugerencia');
    expect(b.cambio).not.toBeNull();
    expect(await repo.confirmarCambioAsistente(b.accionId)).toMatchObject({ puedeDeshacer: true });
    await expect(repo.confirmarCambioAsistente(b.accionId)).rejects.toMatchObject({ codigoApi: 'ACCION_YA_RESUELTA' });
    await repo.deshacerCambioAsistente(b.accionId);
    await repo.borrarCharlaAsistente(id);
    await expect(repo.obtenerCharlaAsistente(id)).rejects.toMatchObject({ codigo: 'no-encontrado' });
  });

  it('no promete que alguien gana ni recibe números de tarjeta', async () => {
    const repo = ejemplo();
    const { id } = await repo.crearCharlaAsistente();
    const m = await repo.enviarAlAsistente(id, 'Escribe que van a ganar seguro');
    expect(m.texto).toContain('no lo puedo escribir');
    expect(m.bloques).toEqual([]);
    await expect(repo.enviarAlAsistente(id, 'Mi tarjeta es 4111 1111 1111 1111')).rejects.toMatchObject({ codigo: 'invalido' });
  });

  it('de la API solo muestra las tarjetas que conoce', () => {
    expect(bloqueDesdeApi({ tipo: 'algo_nuevo' })).toBeNull();
    expect(bloqueDesdeApi({ tipo: 'opciones', opciones: [{ destino: 'soporte', texto: 'x' }] })).toBeNull();
    expect(bloqueDesdeApi({ tipo: 'opciones', opciones: [{ destino: 'pausa', texto: 'Sí, por hoy no' }] })).toEqual({ tipo: 'pausa', texto: 'Sí, por hoy no' });
    expect(bloqueDesdeApi({ tipo: 'pendientes', listos: 1, total: 2, filas: [{ texto: 'A', listo: false, paso: 'inventado' }] })).toMatchObject({ filas: [{ paso: 'premio' }], pie: null });
    expect(bloqueDesdeApi({ tipo: 'datos_detectados', accion_id: 'A1', filas: [{ etiqueta: 'Motor', valor: '—', estado: 'revisar', texto_estado: 'Revísalo' }], nota: '', confirmacion: { cambios: ['Valor: $ 1.000'] } })).toMatchObject({
      tipo: 'factura',
      accionId: 'A1',
      filas: [{ revisar: true, nota: 'Revísalo' }],
      cambios: [{ etiqueta: 'Valor', valor: '$ 1.000' }],
    });
  });

  it('al confirmar manda el sí expreso, y una propuesta vencida lo dice', async () => {
    const a = api({ 'POST /asistente/acciones/A1/confirmacion': { aviso: 'Listo.', deshacer: true, aplicado_en: 'rifa' }, 'POST /asistente/acciones/A2/confirmacion': falla(409, 'ACCION_VENCIDA', 'Esta propuesta venció. Pídela de nuevo.') });
    expect(await a.repo.confirmarCambioAsistente('A1')).toEqual({ donde: 'rifa', aviso: 'Listo.', puedeDeshacer: true });
    expect(a.pedidas[0]?.json).toEqual({ confirmo: true });
    await expect(a.repo.confirmarCambioAsistente('A2')).rejects.toMatchObject({ codigoApi: 'ACCION_VENCIDA', message: 'Esta propuesta venció. Pídela de nuevo.' });
  });
});

describe('videos, automáticas y mensajes al instante', () => {
  it('la revisión previa separa lo que cumple, lo que falta y lo que mira una persona', async () => {
    const a = api({
      'POST /rifador/videos/revision-previa': {
        chequeos: [
          { clave: 'vertical', titulo: 'Vertical (9:16)', estado: 'cumple', evidencia: '1080 × 1920' },
          { clave: 'fecha_y_precio', titulo: 'Fecha del sorteo y precio', estado: 'no_cumple', evidencia: 'No se lee la fecha.' },
          { clave: 'solo_adultos', titulo: 'Solo adultos en cámara', estado: 'no_aplica', evidencia: '' },
        ],
        pie: 'La decisión final la toma una persona.',
      },
    });
    const r = await a.repo.revisarVideoAntes({ rifaId: RIFA, texto: ' Mira la moto ', duracionSegundos: 29.6, ancho: 1080, alto: 1920 });
    expect(a.pedidas[0]?.json).toEqual({ rifa_codigo: RIFA, texto: 'Mira la moto', duracion_segundos: 30, ancho: 1080, alto: 1920 });
    expect(r).toMatchObject({ cumplen: ['Vertical (9:16)'], observaciones: [{ codigo: 'fecha_y_precio', texto: 'No se lee la fecha.' }], porMirar: ['Solo adultos en cámara'] });
  });

  it('una respuesta reportada no se vuelve a ofrecer, y el reporte llega con su código', async () => {
    const repo = ejemplo();
    const [una] = await repo.listarRespuestasAutomaticas();
    await repo.reportarRespuestaAutomatica(una?.id ?? '', 'tono');
    expect((await repo.listarRespuestasAutomaticas())[0]).toMatchObject({ reportada: true, puedesReportarla: false });
    const a = api({ 'POST /asistente/respuestas-automaticas/reporte': {} });
    await a.repo.reportarRespuestaAutomatica('R1', 'no_debia', '  ');
    expect(a.pedidas[0]?.json).toEqual({ registro_id: 'R1', motivo_codigo: 'no_debia' });
  });

  it('cuenta en cuántas rifas están encendidas con una sola petición', async () => {
    const a = api({ 'GET /rifador/respuestas-automaticas': { items: [{ codigo: RIFA, activa: true }, { codigo: 'RF-2', activa: false }, { codigo: 'RF-3', activa: true }] } });
    expect(await a.repo.contarAutomaticas()).toBe(2);
    expect(a.pedidas).toHaveLength(1);
  });

  it('el registro lleva a la conversación por el código que manda la API', async () => {
    const fila = { id: 'R1', cuando: '2026-11-30T09:39:00-05:00', pregunta: '¿?', respuesta: null, rifa: { codigo: RIFA }, tema_nombre: null, estado_texto: 'Pasada a ti', motivo: null, se_puede_reportar: false, reporte: null };
    const a = api({
      'GET /rifador/respuestas-automaticas/registro?por_pagina=100': { items: [{ ...fila, conversacion_codigo: 'CV-000001' }, { ...fila, id: 'R2', conversacion_codigo: 'CV-000002' }, { ...fila, id: 'R3', conversacion_codigo: null }] },
    });
    expect((await a.repo.listarRespuestasAutomaticas()).map((r) => r.conversacionId)).toEqual(['CV-000001', 'CV-000002', null]);
  });

  it('la foto de un premio se pide liviana y con la sesión, por su referencia', async () => {
    const a = api({ 'GET /archivos/ARC-FOTO1/contenido?ancho=800': new Response('webp') });
    expect(await (await a.repo.leerFotoPremio('ARC-FOTO1', 800)).text()).toBe('webp');
    await expect(ejemplo().leerFotoPremio('ARC-FOTO1', 320)).rejects.toMatchObject({ codigo: 'no-encontrado' });
  });

  it('la portada y el archivo de un video se piden por su código', async () => {
    const a = api({ 'GET /videos/VD-00008/portada': new Response('jpg'), 'GET /videos/VD-00008/contenido': new Response('mp4') });
    expect(await (await a.repo.leerPortadaVideo('VD-00008')).text()).toBe('jpg');
    expect(await (await a.repo.leerArchivoVideo('VD-00008')).text()).toBe('mp4');
    await expect(ejemplo().leerArchivoVideo('VD-00008')).rejects.toMatchObject({ codigo: 'no-encontrado' });
  });

  it('parte el flujo del servidor aunque un evento llegue en dos pedazos', () => {
    const uno = partirEventos('retry: 3000\n\nevent: listo\nid: 7\ndata: {}\n\n: ping\n\nevent: mens');
    expect(uno.eventos).toEqual([{ tipo: 'listo', id: '7', datos: '{}' }]);
    expect(partirEventos(`${uno.resto}aje\nid: 8\ndata: {"a":1}\n\n`)).toEqual({ eventos: [{ tipo: 'mensaje', id: '8', datos: '{"a":1}' }], resto: '' });
  });

  it('avisa por cada mensaje nuevo y se detiene con la señal o al cerrarse la sesión', async () => {
    const corte = new AbortController();
    const a = api({ 'GET /mensajes/eventos': new Response('event: listo\nid: 7\ndata: {}\n\nevent: mensaje\nid: 8\ndata: {}\n\n') });
    let llegaron = 0;
    await a.repo.escucharMensajes(() => {
      llegaron += 1;
      corte.abort();
    }, corte.signal);
    expect(llegaron).toBe(1);
    const cerrada = api({ 'GET /mensajes/eventos': falla(403, 'CUENTA_EXPULSADA', 'Tu cuenta está cerrada.') });
    await cerrada.repo.escucharMensajes(() => undefined, new AbortController().signal);
  });
});

describe('el en vivo', () => {
  const base = `/rifador/rifas/${RIFA}/en-vivo`;
  const vista = {
    rifa: { codigo: RIFA, nombre_premio: 'Moto' },
    puede: false,
    por_que_no: { codigo: 'EN_VIVO_CORTADO', texto: 'Clover cerró tu último en vivo.' },
    estado: 'nada',
    programado_para: null,
    inicio: null,
    seguidores: 312,
    minutos_maximo: 60,
    segundos_volver: 120,
    ultimo: {
      estado: 'cortado',
      inicio: '2026-12-31T10:00:00-05:00',
      fin: '2026-12-31T10:38:00-05:00',
      fin_motivo: 'clover',
      cifras: { boletos: 23, seguidores_nuevos: 19, personas: 286, pico: 128, me_gusta: 40, preguntas_sin_responder: 4, segundos: 2280 },
      grabacion: { estado: 'lista', video: 'https://v', visible: true, duracion_segundos: 2280, fecha: '2026-12-31', hasta: '2027-03-31' },
      corte: { motivo: 'Ofende o amenaza', detalle: null, levantado: false },
    },
  };

  it('lee lo que dice el servidor: por qué no, cómo le fue y cuántos días queda la grabación', async () => {
    const v = await api({ [`GET ${base}`]: vista }).repo.obtenerVivo(RIFA);
    expect(v).toMatchObject({ puede: false, porQueNo: { codigo: 'EN_VIVO_CORTADO' }, seguidores: 312, segundosVolver: 120 });
    expect(v.ultimo).toMatchObject({ motivo: 'clover', cifras: { boletos: 23, preguntasSinResponder: 4 }, grabacion: { dias: 90, visible: true }, corte: { motivo: 'Ofende o amenaza', levantado: false } });
  });

  it('manda cada acción por su ruta', async () => {
    const a = api({
      [`POST ${base}/sala`]: { url: 'wss://sala', permiso: 'p' },
      [`POST ${base}/salir`]: { ...vista, estado: 'en_vivo' },
      [`POST ${base}/latido`]: { estado: 'terminado', fin_motivo: 'tiempo', segundos_restantes: null },
      [`PUT ${base}/programado`]: { ...vista, estado: 'programado', programado_para: '2027-01-09T19:00:00-05:00' },
      [`PUT ${base}/fijado`]: { ok: true },
      [`PUT ${base}/grabacion`]: vista,
      [`POST ${base}/comentarios/7/callar`]: { ok: true },
      [`POST /rifas/${RIFA}/en-vivo/comentarios`]: { ok: true },
      [`DELETE /rifas/${RIFA}/en-vivo/comentarios/7`]: { ok: true },
      [`POST /rifas/${RIFA}/en-vivo/reportes`]: { ok: true },
      [`GET /rifas/${RIFA}/en-vivo/pulso`]: { en_vivo: true, estado: 'en_vivo', conectados: 5, me_gusta: 2, fijado: 7, comentarios: [{ id: 7, autor: 'comprador', alias: 'laura.r', foto_url: null, texto: 'Hola', responde_a: null, en: '2026-12-31T10:00:00-05:00' }] },
    });
    expect(await a.repo.abrirSalaVivo(RIFA)).toEqual({ url: 'wss://sala', permiso: 'p' });
    expect((await a.repo.salirEnVivo(RIFA, false)).estado).toBe('en_vivo');
    expect(await a.repo.latidoVivo(RIFA)).toEqual({ estado: 'terminado', motivo: 'tiempo' });
    expect((await a.repo.programarVivo(RIFA, '2027-01-09T19:00:00-05:00')).programadoPara).toBe('2027-01-09T19:00:00-05:00');
    await a.repo.fijarComentarioVivo(RIFA, null);
    await a.repo.mostrarGrabacionVivo(RIFA, false);
    await a.repo.callarEnVivo(RIFA, 7);
    await a.repo.comentarVivo(RIFA, 'Sí', 7);
    await a.repo.quitarComentarioVivo(RIFA, 7);
    await a.repo.reportarComentarioVivo(RIFA, 7, 'ofende');
    expect(await a.repo.pulsoVivo(RIFA)).toEqual({ enVivo: true, conectados: 5, meGusta: 2, fijado: 7, comentarios: [{ id: 7, autor: 'comprador', alias: 'laura.r', texto: 'Hola' }] });
    const json = (clave: string) => a.pedidas.find((p) => p.clave === clave)?.json;
    expect(json(`POST ${base}/salir`)).toEqual({ avisar: false });
    expect(json(`PUT ${base}/fijado`)).toEqual({ comentario_id: null });
    expect(json(`POST /rifas/${RIFA}/en-vivo/comentarios`)).toEqual({ texto: 'Sí', responde_a: 7 });
    expect(json(`POST /rifas/${RIFA}/en-vivo/reportes`)).toEqual({ motivo: 'ofende', comentario_id: 7 });
  });

  it('el no del servidor llega con su texto', async () => {
    const a = api({ [`PUT ${base}/programado`]: falla(422, 'HORA_MUY_PRONTO', 'Elige una hora con al menos 15 minutos de anticipación.') });
    await expect(a.repo.programarVivo(RIFA, '2026-12-31T10:00:00-05:00')).rejects.toMatchObject({ codigoApi: 'HORA_MUY_PRONTO', message: 'Elige una hora con al menos 15 minutos de anticipación.' });
  });

  it('el enlace es el mismo antes, durante y después', () => {
    expect(enlaceVivo('https://goclover.app/r/RF-00142', RIFA)).toBe('https://goclover.app/rifas/RF-00142/en-vivo');
    expect(enlaceVivo('goclover.app/r/moto', RIFA)).toBe('https://goclover.app/rifas/RF-00142/en-vivo');
    expect(enlaceVivo('', RIFA)).toBe('');
  });

  it('en el ejemplo se programa, se prepara, sale y termina', async () => {
    const repo = ejemplo();
    await expect(repo.programarVivo(RIFA, '2026-11-30T09:45:00-05:00')).rejects.toMatchObject({ codigoApi: 'HORA_MUY_PRONTO' });
    expect(await repo.programarVivo(RIFA, '2026-12-05T19:00:00-05:00')).toMatchObject({ estado: 'programado' });
    await repo.abrirSalaVivo(RIFA);
    expect(await repo.quitarVivo(RIFA)).toMatchObject({ estado: 'programado' });
    await repo.abrirSalaVivo(RIFA);
    expect(await repo.salirEnVivo(RIFA, true)).toMatchObject({ estado: 'en_vivo' });
    await repo.comentarVivo(RIFA, 'Hola');
    expect((await repo.pulsoVivo(RIFA)).comentarios.at(-1)).toMatchObject({ autor: 'rifador', texto: 'Hola' });
    expect(await repo.terminarVivo(RIFA)).toMatchObject({ estado: 'nada', ultimo: { motivo: 'rifador' } });
  });
});
