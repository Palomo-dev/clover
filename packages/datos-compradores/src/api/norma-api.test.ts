/**
 * Norma de Coljuegos en el repositorio de API (fetch falso con respuestas del contrato del 01/12/2026):
 * sesión única (A-06), ubicación de la compra (A-08), registro antes de pagar, parámetros (A-01 a A-03, A-12),
 * premio (C12–C14) y los campos que la API todavía no expone (A-09, A-10, A-14), leídos con tolerancia.
 */
import { describe, expect, it } from 'vitest';
import type * as C from './contrato';
import { mapeo as M } from './index';
import { errorApi, errorDe, repoDePrueba } from './prueba-servidor';

const MOTO = 'RF-00142';
const RESERVA = '5b0f0c55-0000-4000-8000-000000000001';
const BOLETO = '0b6fe908-cf33-466f-bbf0-5674a6122543';

const creada: C.ReservaCreada = {
  id: RESERVA,
  estado: 'activa',
  rifa_codigo: MOTO,
  numeros: [700],
  numeros_texto: ['0700'],
  cantidad: 1,
  precio_unitario: 80000,
  total: 80000,
  total_texto: '$ 80.000',
  expira_en: '2026-12-01T00:10:00-05:00',
  segundos_restantes: 600,
  token_reserva: null,
  siguiente_paso: 'Paga',
  creada_en: '2026-12-01T00:00:00-05:00',
};

const reemplazada = {
  estado: 401,
  cuerpo: errorApi('SESION_REEMPLAZADA', 'Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí.', {
    motivo: 'reemplazada',
  }),
};

/** Premio como lo arma `entregas.reclamo` del backend (la salida no tiene esquema en el OpenAPI). */
function premio(cambios: Record<string, unknown> = {}) {
  return {
    boleto_id: BOLETO,
    rifa_id: '1f0c-…',
    rifa_codigo: 'RF-00210',
    premio: { nombre: 'Moto Yamaha MT-03 2027', valor: 32000000 },
    numero: '0427',
    rifador: { id: 'x', nombre: 'Motos del Valle', verificado: true },
    titular: { nombre: 'Laura R.', documento_ultimos4: '4821' },
    estado: 'propuesta_rifador',
    variante: 'propuesta',
    plazo: '2027-01-31T23:59:00-05:00',
    dias_restantes: 29,
    plazo_por_vencer: false,
    vence_entrega: '2027-01-31T23:59:00-05:00',
    pausada: false,
    pasos: { identidad: 'hecho', entrega: 'pendiente', declaracion: 'pendiente' },
    fechas: { identidad: '2027-01-02T09:41:00-05:00', identidad_enviada: '2027-01-02T09:40:00-05:00', entrega: null, declaracion: null },
    verificacion: { modalidad: 'biometria', intentos: 2, rechazo: null },
    entrega: {
      propuesta_por: 'rifador',
      fecha: '2027-01-05',
      franja: '09:00-12:00',
      lugar: 'Calle 10 # 40-20, Medellín',
      quien_entrega: 'Andrés G.',
      envio: 'Por cuenta del rifador, sin costo para ti',
      comentario: null,
      propuesta_en: '2027-01-02T10:00:00-05:00',
      acordada: false,
      confirmada_en: null,
      acta: null,
      acta_firmada: false,
      declaracion_subida: false,
      recibido: false,
      direccion: null,
    },
    declaracion: { estado: 'pendiente', subida_en: null, nota: null },
    franjas: ['09:00-12:00', '12:00-15:00', '15:00-18:00'],
    aviso: 'Reclamar tu premio no tiene costo.',
    ...cambios,
  };
}

const archivoSubido = (referencia: string) => ({
  estado: 201,
  cuerpo: {
    referencia,
    proposito: 'identidad',
    nombre: 'x.jpg',
    tipo_contenido: 'image/jpeg',
    tamano: 10,
    sha256: 'x',
    creado_en: '2026-12-01T00:00:00-05:00',
    url_contenido: `/archivos/${referencia}/contenido`,
  },
});

describe('sesión única (A-06)', () => {
  it('401 SESION_REEMPLAZADA → `sesion_reemplazada`, olvida el token y avisa con alPerderSesion', async () => {
    const avisos: string[] = [];
    const { repo, token } = repoDePrueba({ 'GET /cuenta/jugador': reemplazada }, { alPerderSesion: (m) => avisos.push(m) });
    const e = await errorDe(repo.estadoRegistro());
    expect(e.codigo).toBe('sesion_reemplazada');
    expect(e.message).toMatch(/^Abriste Clover en otro dispositivo/);
    expect(token()).toBeNull();
    expect(avisos).toEqual(['reemplazada']);
    // Sin token, lo siguiente pide sesión sin llamar.
    expect((await errorDe(repo.estadoRegistro())).codigo).toBe('sin_sesion');
  });

  it('otro 401 con sesión avisa «vencida»; `sesion()` devuelve null; cerrar sesión no avisa', async () => {
    const avisos: string[] = [];
    const sinSesion = { estado: 401, cuerpo: errorApi('NO_AUTENTICADO', 'Ingresa de nuevo.') };
    const primero = repoDePrueba({ 'GET /usuarios/yo/cuenta': sinSesion }, { alPerderSesion: (m) => avisos.push(m) });
    expect(await primero.repo.sesion()).toBeNull();
    expect(avisos).toEqual(['vencida']);

    const segundo = repoDePrueba({ 'GET /usuarios/yo/cuenta': reemplazada, 'DELETE /acceso/sesiones/actual': reemplazada }, { alPerderSesion: (m) => avisos.push(m) });
    expect(await segundo.repo.sesion()).toBeNull();
    expect(avisos).toEqual(['vencida', 'reemplazada']);

    const tercero = repoDePrueba({ 'DELETE /acceso/sesiones/actual': reemplazada }, { alPerderSesion: (m) => avisos.push(m) });
    await tercero.repo.cerrarSesion();
    expect(tercero.token()).toBeNull();
    expect(avisos).toHaveLength(2);
  });
});

describe('ubicación de la compra (A-08) y registro antes de pagar', () => {
  it('reservar y pagar mandan la ubicación con precisión y hora; sin ubicación, no mandan el campo', async () => {
    const { repo, llamadas } = repoDePrueba({
      [`POST /rifas/${MOTO}/reservas`]: { estado: 201, cuerpo: creada },
      [`POST /reservas/${RESERVA}/pagos`]: { estado: 422, cuerpo: errorApi('X', 'corta aquí') },
    });
    const ubicacion = { latitud: 6.2476, longitud: -75.5658, precision: 12.6, capturadaEn: '2026-12-01T10:00:00-05:00' };
    await repo.reservar(MOTO, ['0700'], { ubicacion });
    await errorDe(repo.pagar(RESERVA, 'pse', { ubicacion }));
    const esperada = { latitud: 6.2476, longitud: -75.5658, precision_m: 13, capturada_en: '2026-12-01T10:00:00-05:00' };
    expect(llamadas[0]?.cuerpo).toEqual({ numeros: [700], ubicacion: esperada });
    expect(llamadas[1]?.cuerpo).toEqual({ medio: 'pse', ubicacion: esperada });
    await repo.reservar(MOTO, ['0700']);
    expect(llamadas[2]?.cuerpo).toEqual({ numeros: [700] });
  });

  it('pagar sin registro: `registro_incompleto` con lo que falta y la pantalla; vencido: `registro_por_actualizar`', async () => {
    let respuesta = {
      estado: 422,
      cuerpo: errorApi('DATOS_JUGADOR_INCOMPLETOS', 'Completa tu registro antes de confirmarlo.', {
        faltan: ['primer_nombre', 'municipio', 'lugar_nacimiento'],
        pantalla: 'registro_jugador',
      }),
    };
    const { repo } = repoDePrueba({ [`POST /reservas/${RESERVA}/pagos`]: () => respuesta });
    const e = await errorDe(repo.pagar(RESERVA, 'pse'));
    expect(e.codigo).toBe('registro_incompleto');
    expect(e.detalle).toMatchObject({ faltan: ['primerNombre', 'municipio', 'lugarNacimiento'], pantalla: 'registro_jugador' });
    respuesta = {
      estado: 409,
      cuerpo: errorApi('DATOS_JUGADOR_POR_ACTUALIZAR', 'Han pasado 12 meses desde que confirmaste tus datos.', {
        faltan: [],
        pantalla: 'registro_jugador',
      }),
    };
    const vencido = await errorDe(repo.pagar(RESERVA, 'pse'));
    expect(vencido.codigo).toBe('registro_por_actualizar');
    expect(vencido.detalle).toMatchObject({ pantalla: 'registro_jugador' });
  });

  it('423 VENTAS_SUSPENDIDAS → `ventas_suspendidas` con el motivo; 422 UBICACION_REQUERIDA → `ubicacion_requerida`', async () => {
    const { repo } = repoDePrueba({
      [`POST /rifas/${MOTO}/reservas`]: { estado: 423, cuerpo: errorApi('VENTAS_SUSPENDIDAS', 'Las ventas están suspendidas.', { motivo: 'Revisión de Coljuegos' }) },
      [`POST /reservas/${RESERVA}/pagos`]: { estado: 422, cuerpo: errorApi('UBICACION_REQUERIDA', 'Para comprar necesitamos tu ubicación.') },
    });
    const e = await errorDe(repo.reservar(MOTO, ['0700']));
    expect(e).toMatchObject({ codigo: 'ventas_suspendidas', detalle: { motivo: 'Revisión de Coljuegos' } });
    expect((await errorDe(repo.pagar(RESERVA, 'pse'))).codigo).toBe('ubicacion_requerida');
  });
});

describe('parámetros (`GET /parametros`)', () => {
  const parametro = (clave: string, valor: unknown): C.ParametroSalida => ({
    clave,
    valor,
    unidad: '',
    texto: null,
    fuente: 'ley',
    referencia: '',
    descripcion: '',
  });

  it('con los parámetros de hoy en ensayo: 10 minutos, 30 días, 3 horas antes, medios sin código de la norma', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /parametros': {
        cuerpo: {
          parametros: [
            parametro('reserva_minutos', 10),
            parametro('plazo_reclamo_premio_dias', 30),
            parametro('cierre_ventas_horas_antes', 3),
            parametro('edad_minima', 18),
            parametro('jugador_actualizacion_meses', 12),
            parametro('registro_jugador_antes_de_comprar', true),
            parametro('sesion_unica', true),
            parametro('ubicacion_compra_requerida', true),
            parametro('max_numeros_por_compra', 10),
            parametro('medios_pago', ['pse', 'tarjeta', 'nequi', 'daviplata']),
            parametro('entrega_franjas', ['09:00-12:00', '12:00-15:00']),
            parametro('derechos_explotacion_pb', 1400),
            parametro('premio_minimo_pb', 3000),
            parametro('identidad_ganador_retencion_meses', 6),
          ],
          tamanos_rifa: [],
        },
      },
    });
    const p = await repo.parametros();
    expect(p).toMatchObject({
      reservaMinutos: 10,
      plazoReclamoPremio: { cantidad: 30, unidad: 'dias' },
      cierreVentas: { regla: 'horas_antes', horasAntes: 3 },
      edadMinima: 18,
      actualizacionJugadorMeses: 12,
      sesionUnica: true,
      franjasEntrega: ['Entre 09:00 y 12:00', 'Entre 12:00 y 15:00'],
      textos: { reserva: '10 minutos', plazoReclamo: '30 días', cierreVentas: '3 horas antes del sorteo', actualizacionJugador: '12 meses' },
    });
    expect(p.mediosPago[0]).toEqual({ codigo: 'pse', nombre: 'PSE' });
    expect(p).toMatchObject({ derechosExplotacionPb: 1400, premioMinimoPb: 3000, retencionIdentidadMeses: 6 });
    expect(p.textos).toMatchObject({ derechosExplotacion: '14 %', premioMinimo: '30 %', retencionIdentidad: '6 meses' });
    expect(p.ventasSuspendidas).toBeUndefined();
    await repo.parametros();
    expect(llamadas).toHaveLength(1);
  });

  it('a quien compra solo se le ofrecen los medios que hoy cobra alguna pasarela; si no hay ninguno, todos', async () => {
    const con = async (hoy: string[]) => {
      const { repo } = repoDePrueba({ 'GET /parametros': { cuerpo: { parametros: [parametro('medios_pago', ['pse', 'nequi', 'daviplata'])], medios_que_se_cobran: hoy, tamanos_rifa: [] } } });
      return (await repo.parametros()).mediosPago.map((m) => m.codigo);
    };
    expect(await con(['pse', 'nequi'])).toEqual(['pse', 'nequi']);
    expect(await con([])).toEqual(['pse', 'nequi', 'daviplata']);
  });

  it('con los de la norma (plan A-01, A-02, A-12, A-14), cuando la API los publique', async () => {
    const { repo } = repoDePrueba({
      'GET /parametros': {
        cuerpo: {
          parametros: [
            parametro('plazo_reclamo_premio_meses', 12),
            parametro('plazo_reclamo_premio_dias', 365),
            parametro('cierre_ventas_regla', 'dia_habil_anterior'),
            parametro('cierre_ventas_hora', '18:00'),
            parametro('medios_pago', [
              { codigo: 'pse', nombre: 'PSE', codigo_coljuegos: 'BC', estado: 'activo' },
              { codigo: 'nequi', nombre: 'Nequi', codigo_coljuegos: 'IN', estado: 'activo' },
              { codigo: 'daviplata', nombre: 'Daviplata', codigo_coljuegos: 'IN', estado: 'inactivo' },
            ]),
            parametro('ventas_suspendidas', { motivo: 'Orden de Coljuegos', desde: '2026-12-01T08:00:00-05:00' }),
          ],
          tamanos_rifa: [],
        },
      },
    });
    const p = await repo.parametros();
    expect(p).toMatchObject({
      plazoReclamoPremio: { cantidad: 12, unidad: 'meses' },
      cierreVentas: { regla: 'dia_habil_anterior', hora: '18:00' },
      mediosPago: [
        { codigo: 'pse', nombre: 'PSE', codigoColjuegos: 'BC' },
        { codigo: 'nequi', nombre: 'Nequi', codigoColjuegos: 'IN' },
      ],
      ventasSuspendidas: { motivo: 'Orden de Coljuegos', desde: '2026-12-01T08:00:00-05:00' },
      textos: { plazoReclamo: 'un año', cierreVentas: 'un día hábil antes del sorteo, a las 18:00' },
    });
  });
});

describe('premio (C12–C14)', () => {
  it('ya no se delega: premios, reclamo y las acciones van a /premios', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /premios': { cuerpo: [premio()] },
      [`GET /premios/${BOLETO}`]: { cuerpo: premio() },
      [`POST /premios/${BOLETO}/entrega/contrapropuesta`]: { cuerpo: premio({ variante: 'coordinar', pasos: { identidad: 'hecho', entrega: 'en_revision', declaracion: 'pendiente' } }) },
      [`POST /premios/${BOLETO}/entrega/aceptacion`]: { cuerpo: premio({ variante: 'declaracion' }) },
      [`POST /premios/${BOLETO}/recibido`]: { cuerpo: { ok: true } },
    });
    for (const m of ['reclamo', 'enviarVerificacion', 'aceptarEntrega', 'proponerEntrega', 'subirDeclaracion', 'confirmarRecibido']) {
      expect(repo.faltantes).not.toContain(m);
    }
    const [primero] = await repo.premios();
    expect(primero).toMatchObject({
      boletoId: BOLETO,
      rifaId: 'RF-00210',
      plazo: '2027-01-31T23:59:00-05:00',
      pasos: { identidad: 'hecho', entrega: 'pendiente', declaracion: 'pendiente' },
      fechas: { identidad: '2027-01-02T09:41:00-05:00' },
      variante: 'propuesta',
      diasRestantes: 29,
      premio: { nombre: 'Moto Yamaha MT-03 2027', valor: 32000000 },
      numero: '0427',
      franjas: ['Entre 09:00 y 12:00', 'Entre 12:00 y 15:00', 'Entre 15:00 y 18:00'],
      aviso: 'Reclamar tu premio no tiene costo.',
      entrega: {
        fecha: '2027-01-05T09:00:00-05:00',
        franja: 'Entre 09:00 y 12:00',
        lugar: 'Calle 10 # 40-20, Medellín',
        quienEntrega: 'Andrés G.',
        acordada: false,
        acta: '',
      },
    });
    expect((await repo.reclamo(BOLETO)).variante).toBe('propuesta');

    const contra = await repo.proponerEntrega(BOLETO, '2027-01-06T12:00:00-05:00', 'Entre 12:00 y 15:00', ' Mejor en la tarde ');
    expect(llamadas.at(-1)?.cuerpo).toEqual({ fecha: '2027-01-06', franja: '12:00-15:00', comentario: 'Mejor en la tarde' });
    expect(contra.pasos.entrega).toBe('en_revision');

    await repo.aceptarEntrega(BOLETO, '  ');
    expect(llamadas.at(-1)?.cuerpo).toEqual({ direccion: null });

    // Una respuesta sin el premio entero: se vuelve a leer.
    expect((await repo.confirmarRecibido(BOLETO)).boletoId).toBe(BOLETO);
    expect(llamadas.slice(-2).map((l) => `${l.metodo} ${l.ruta}`)).toEqual([`POST /premios/${BOLETO}/recibido`, `GET /premios/${BOLETO}`]);
    expect(llamadas.at(-2)?.cuerpo).toEqual({ confirmo: true });
  });

  it('verificación: sube las tres fotos con el propósito identidad y manda las referencias; en persona, sin fotos', async () => {
    let n = 0;
    const { repo, llamadas } = repoDePrueba({
      'POST /archivos': () => archivoSubido(`ARC-${++n}`),
      [`POST /premios/${BOLETO}/verificacion`]: (l) =>
        (l.cuerpo as { biometria_autorizada: boolean }).biometria_autorizada
          ? {
              cuerpo: premio({
                variante: 'rechazado',
                pasos: { identidad: 'rechazado', entrega: 'pendiente', declaracion: 'pendiente' },
                verificacion: {
                  modalidad: 'biometria',
                  intentos: 1,
                  rechazo: { motivo_codigo: 'borrosa', motivo: 'La foto salió borrosa.', foto_a_repetir: 'cedula_reverso', intento: 1, contacto_persona: false },
                },
              }),
            }
          : { cuerpo: premio({ verificacion: { modalidad: 'en_persona', intentos: 1, rechazo: null, verificada: false, en_la_app: 'disponible' } }) },
    });
    const r = await repo.enviarVerificacion(
      BOLETO,
      { cedula: ['ARC-YA-SUBIDA', { uri: 'file:///reverso.jpg' }], selfie: new Blob(['x'], { type: 'image/jpeg' }) },
      { simular: 'rechazada' },
    );
    expect(llamadas.filter((l) => l.ruta === '/archivos').map((l) => (l.cuerpo as { formulario: { proposito: string } }).formulario.proposito)).toEqual([
      'identidad',
      'identidad',
    ]);
    expect(llamadas.at(-1)?.cuerpo).toEqual({
      biometria_autorizada: true,
      cedula_frente_ref: 'ARC-YA-SUBIDA',
      cedula_reverso_ref: 'ARC-1',
      selfie_ref: 'ARC-2',
      escenario: 'rechazada',
    });
    expect(r.rechazo).toEqual({ motivo: 'La foto salió borrosa.', fotoARepetir: 'cedula_reverso', intento: 1, contactoPersona: false });

    const enPersona = await repo.enviarVerificacion(BOLETO, { cedula: [], selfie: '' }, { biometriaAutorizada: false });
    expect(llamadas.at(-1)?.cuerpo).toEqual({ biometria_autorizada: false });
    expect(enPersona).toMatchObject({ modalidadIdentidad: 'en_persona', identidadVista: false, enLaApp: 'disponible' });
  });

  it('declaración: sube el archivo (declaracion_jurada) y recuerda su nombre; sin contenido, pide elegirlo de nuevo', async () => {
    const { repo, llamadas } = repoDePrueba({
      'POST /archivos': archivoSubido('ARC-DECL'),
      [`PUT /premios/${BOLETO}/declaracion`]: { cuerpo: premio({ declaracion: { estado: 'recibida', subida_en: '2027-01-05T10:00:00-05:00', nota: null } }) },
    });
    const archivo = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const r = await repo.subirDeclaracion(BOLETO, { nombre: 'declaracion.pdf', tamano: 8, contenido: archivo });
    expect(llamadas[0]?.cuerpo).toMatchObject({ formulario: { proposito: 'declaracion_jurada', archivo: { nombre: 'declaracion.pdf' } } });
    expect(llamadas[1]?.cuerpo).toEqual({ archivo_ref: 'ARC-DECL' });
    expect(r.declaracion).toEqual({ nombre: 'declaracion.pdf', tamano: 8 });
    // En la web de la app móvil la foto llega como dirección `data:` o `blob:`; tiene que viajar como archivo.
    await repo.subirDeclaracion(BOLETO, { nombre: 'firmada.jpg', tamano: 8, contenido: { uri: 'data:image/jpeg;base64,iVBORw0KGgo=', nombre: 'firmada.jpg' } });
    expect(llamadas[2]?.cuerpo).toMatchObject({ formulario: { proposito: 'declaracion_jurada', archivo: { nombre: 'firmada.jpg', tipo: 'image/jpeg' } } });
    const e = await errorDe(repo.subirDeclaracion(BOLETO, { nombre: 'declaracion.pdf', tamano: 8 }));
    expect(e.codigo).toBe('desconocido');
  });

  it('combo: la entrega se hace premio por premio (`?premio=`)', async () => {
    const combo = {
      nombre: 'Combo para el hogar',
      valor: 10200000,
      total: 2,
      entregados: 1,
      texto: 'Ya vas en 1 de 2',
      premios: [
        { id: 'P-1', orden: 1, nombre: 'Nevera', valor: 3200000, recibido_en: '2027-01-05T10:00:00-05:00', estado_texto: 'Recibido' },
        { id: 'P-2', orden: 2, nombre: 'Televisor', valor: 2900000, recibido_en: null, estado_texto: 'Por coordinar' },
      ],
    };
    const cuerpo = premio({ combo, premio: { id: 'P-2', orden: 2, nombre: 'Televisor', valor: 2900000 } });
    const { repo, llamadas } = repoDePrueba({
      [`GET /premios/${BOLETO}`]: { cuerpo },
      [`POST /premios/${BOLETO}/recibido`]: { cuerpo },
    });
    const r = await repo.reclamo(BOLETO);
    expect(r).toMatchObject({ premioId: 'P-2', combo: { total: 2, entregados: 1, premios: [{ id: 'P-1', entregado: true }, { id: 'P-2', entregado: false }] } });
    await repo.confirmarRecibido(BOLETO);
    expect(llamadas.at(-1)?.consulta).toEqual({ premio: 'P-2' });
    await repo.reclamo(BOLETO, { premioId: 'P-1' });
    expect(llamadas.at(-1)?.consulta).toEqual({ premio: 'P-1' });
  });
});

describe('campos de la norma que la API todavía no expone (lectura tolerante)', () => {
  it('hash del boleto y si coincide (A-09), estado de la norma (A-10), ventas suspendidas (A-14)', () => {
    expect(M.estadoColjuegosDe({ estado_coljuegos: 'g' })).toBe('G');
    expect(M.estadoColjuegosDe({ estado_coljuegos: { codigo: 'N', texto: 'No vendido' } })).toBe('N');
    expect(M.estadoColjuegosDe({ estado_coljuegos: 'X' })).toBeUndefined();
    expect(M.estadoColjuegosDe({})).toBeUndefined();
    expect(M.hashDe({ hash_boleto: 'ab12' })).toBe('ab12');
    expect(M.ventasSuspendidasDe({ ventas_suspendidas: true })).toEqual({});
    expect(M.ventasSuspendidasDe({ ventas_suspendidas_en: '2026-12-01T08:00:00-05:00', ventas_suspendidas_motivo: 'Revisión' })).toEqual({
      motivo: 'Revisión',
      desde: '2026-12-01T08:00:00-05:00',
    });
    expect(M.ventasSuspendidasDe({ ventas_suspendidas: false })).toBeUndefined();
    expect(M.ventasSuspendidasDe({ ventas_suspendidas: { activo: false } })).toBeUndefined();
  });
});
