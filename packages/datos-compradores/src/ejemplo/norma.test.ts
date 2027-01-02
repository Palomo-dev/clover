/**
 * Norma de Coljuegos en el repositorio de ejemplo: las mismas reglas que la API (sesión única, ventas suspendidas,
 * registro antes de pagar, parámetros, premios, hash determinista y estado de la norma).
 */
import { describe, expect, it } from 'vitest';
import { identidadEnPersona, identidadVista, pasoIdentidad } from '../logica/compra-y-entrega';
import { ErrorDatos } from '../repositorio';
import { crearRepositorioEjemplo } from './repositorio';

const MOTO = 'moto-yamaha-mt03';

async function errorDe(promesa: Promise<unknown>): Promise<ErrorDatos> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof ErrorDatos) return e;
    throw e;
  }
  throw new Error('Se esperaba un error');
}

/** Un reloj fijo antes del cierre de la moto. */
const ahora = () => new Date('2026-12-01T10:00:00-05:00');

describe('ejemplo · norma de Coljuegos', () => {
  it('sesión reemplazada (A-06): la siguiente llamada con sesión falla una vez, cierra la sesión y avisa', async () => {
    const avisos: string[] = [];
    const repo = crearRepositorioEjemplo({ sesionReemplazada: true, alPerderSesion: (m) => avisos.push(m) });
    const e = await errorDe(repo.boletos());
    expect(e.codigo).toBe('sesion_reemplazada');
    expect(e.message).toMatch(/otro dispositivo/);
    expect(avisos).toEqual(['reemplazada']);
    expect(await repo.sesion()).toBeNull();
    expect((await errorDe(repo.boletos())).codigo).toBe('sin_sesion');
  });

  it('ventas suspendidas (A-14): reservar falla con el motivo; la rifa y los conteos lo dicen; parámetros globales', async () => {
    const repo = crearRepositorioEjemplo({ ahora, ventasSuspendidas: { motivo: 'Revisión de Coljuegos' } });
    const e = await errorDe(repo.reservar(MOTO, ['0700']));
    expect(e).toMatchObject({ codigo: 'ventas_suspendidas', detalle: { motivo: 'Revisión de Coljuegos' } });
    expect((await repo.rifa(MOTO)).rifa.ventasSuspendidas).toEqual({ motivo: 'Revisión de Coljuegos' });
    expect(await repo.conteos(MOTO)).toMatchObject({ ventasAbiertas: false, ventasSuspendidas: { motivo: 'Revisión de Coljuegos' } });
    expect((await repo.parametros()).ventasSuspendidas).toEqual({ motivo: 'Revisión de Coljuegos' });

    const soloUna = crearRepositorioEjemplo({ ahora, ventasSuspendidas: { rifas: ['iphone-17-pro'] } });
    expect((await soloUna.reservar(MOTO, ['0700'])).numeros).toEqual(['0700']);
    expect((await soloUna.parametros()).ventasSuspendidas).toBeUndefined();
  });

  it('parámetros de la norma: reserva 10, reclamo 12 meses, cierre un día hábil antes, 18 años, 12 meses', async () => {
    const p = await crearRepositorioEjemplo().parametros();
    expect(p).toMatchObject({
      reservaMinutos: 10,
      plazoReclamoPremio: { cantidad: 12, unidad: 'meses' },
      cierreVentas: { regla: 'dia_habil_anterior' },
      edadMinima: 18,
      actualizacionJugadorMeses: 12,
      sesionUnica: true,
      ubicacionRequerida: true,
      textos: { reserva: '10 minutos', plazoReclamo: 'un año', cierreVentas: 'un día hábil antes del sorteo' },
    });
    expect(p.mediosPago.map((m) => `${m.codigo}:${m.codigoColjuegos}`)).toEqual(['pse:BC', 'tarjeta:CR', 'nequi:IN', 'daviplata:IN']);
    expect((await crearRepositorioEjemplo({ parametros: { reservaMinutos: 15 } }).parametros()).textos.reserva).toBe('15 minutos');
  });

  it('pagar exige el registro: sin hacer, `registro_incompleto` con lo que falta; vencido, `registro_por_actualizar`', async () => {
    const sinRegistro = crearRepositorioEjemplo({ ahora, exigirRegistro: true, registroPendiente: true });
    const r1 = await sinRegistro.reservar(MOTO, ['0700']);
    const e1 = await errorDe(sinRegistro.pagar(r1.id, 'pse'));
    expect(e1).toMatchObject({ codigo: 'registro_incompleto', detalle: { pantalla: 'registro_jugador' } });
    expect((e1.detalle as { faltan: string[] }).faltan).toContain('municipio');
    expect(await sinRegistro.estadoRegistro()).toMatchObject({ completo: false, puedeComprar: false, faltan: expect.arrayContaining(['primerNombre']) });

    const vencido = crearRepositorioEjemplo({ ahora, exigirRegistro: true, registroVencido: true });
    const r2 = await vencido.reservar(MOTO, ['0701']);
    expect((await errorDe(vencido.pagar(r2.id, 'pse'))).codigo).toBe('registro_por_actualizar');
    expect(await vencido.estadoRegistro()).toMatchObject({ completo: true, requiereConfirmacion: true, puedeComprar: false });
  });

  it('hash del boleto (A-09): determinista, en cada boleto y en el verificador, que lo recalcula', async () => {
    const a = crearRepositorioEjemplo();
    const b = crearRepositorioEjemplo();
    const [boletoA] = await a.boletos();
    const [boletoB] = await b.boletos();
    expect(boletoA?.boleto.hashBoleto).toMatch(/^[0-9a-f]{64}$/);
    expect(boletoA?.boleto.hashBoleto).toBe(boletoB?.boleto.hashBoleto);
    const v = await a.verificarBoleto('CLV-0427-7KQ2');
    expect(v).toMatchObject({ valido: true, hash: boletoA?.boleto.hashBoleto, hashCoincide: true, boleto: { estadoColjuegos: 'V' } });
    // Un boleto recién comprado también trae su hash.
    const repo = crearRepositorioEjemplo({ ahora });
    const reserva = await repo.reservar(MOTO, ['0702']);
    const pago = await repo.pagar(reserva.id, 'pse');
    expect(pago.estado === 'aprobado' && pago.boletos[0]?.hashBoleto).toMatch(/^[0-9a-f]{64}$/);
  });

  it('estado de la norma de los números (A-10): D, R y V; al cierre, N', async () => {
    const repo = crearRepositorioEjemplo({ ahora });
    await repo.reservar(MOTO, ['0700']);
    const celdas = await repo.numeros(MOTO, { desde: 0, hasta: 999 });
    const norma = new Set(celdas.map((c) => `${c.estado}:${c.estadoColjuegos}`));
    expect(norma).toContain('disponible:D');
    expect(norma).toContain('vendido:V');
    expect((await repo.buscarNumero(MOTO, '0700')).estadoColjuegos).toBe('R');
    const cerrada = crearRepositorioEjemplo({ ahora: () => new Date('2027-06-01T10:00:00-05:00') });
    const libre = (await cerrada.numeros(MOTO, { desde: 0, hasta: 999 })).find((c) => c.estado === 'disponible');
    expect(libre?.estadoColjuegos).toBe('N');
  });

  it('premios, verificación en persona y rechazada, declaración con contenido, departamentos', async () => {
    const repo = crearRepositorioEjemplo();
    const premios = await repo.premios();
    expect(premios.map((p) => p.boletoId)).toEqual(['b-0058']);
    const rechazada = await repo.enviarVerificacion('b-0058', { cedula: ['a.jpg', 'b.jpg'], selfie: 'c.jpg' }, { simular: 'rechazada' });
    expect(rechazada).toMatchObject({ pasos: { identidad: 'rechazado' }, rechazo: { fotoARepetir: 'cedula_reverso', intento: 1 } });
    const enPersona = await repo.enviarVerificacion('b-0058', { cedula: [], selfie: '' }, { biometriaAutorizada: false });
    expect(enPersona).toMatchObject({ modalidadIdentidad: 'en_persona', enLaApp: 'disponible', pasos: { identidad: 'hecho' } });
    expect(identidadVista(enPersona)).toBe(false);
    expect(identidadEnPersona(enPersona)).toEqual({ texto: 'Muestras tu cédula al recibir', enlace: 'Verificarme aquí mismo' });
    const mirando = await repo.enviarVerificacion('b-0058', { cedula: ['a.jpg', 'b.jpg'], selfie: 'c.jpg' });
    expect([pasoIdentidad(mirando), mirando.pasos.identidad]).toEqual(['en_revision', 'hecho']);
    const enLaApp = await repo.enviarVerificacion('b-0058', { cedula: ['a.jpg', 'b.jpg'], selfie: 'c.jpg' }, { simular: 'aprobada' });
    expect(identidadVista(enLaApp)).toBe(true);
    expect(identidadEnPersona(enLaApp)).toBeUndefined();
    const conArchivo = await repo.subirDeclaracion('b-0058', { nombre: 'declaracion.pdf', tamano: 12, contenido: { uri: 'file:///d.pdf' } });
    expect(conArchivo.declaracion).toEqual({ nombre: 'declaracion.pdf', tamano: 12 });
    const deptos = (await repo.departamentos?.()) ?? [];
    expect(deptos.find((d) => d.codigo === '05')).toMatchObject({ nombre: 'Antioquia' });
    expect((await repo.buscarMunicipios('', { departamento: '05' })).every((m) => m.codigoDane.startsWith('05'))).toBe(true);
  });

  it('la lectura simulada dice de dónde salió cada dato y su id', async () => {
    const l = await crearRepositorioEjemplo({ registroPendiente: true }).leerDocumento({ frente: { uri: 'file:///f.jpg' } }, { simular: 'parcial' });
    expect(l.lecturaId).toMatch(/^lectura-/);
    expect(l.tipoIdentificacion.fuente).toBe('codigo_barras');
    expect(l.lugarExpedicion).toEqual({ valor: null, confianza: 0.2, fuente: 'no_leido' });
  });

  it('una cuenta nueva (sin sesión todavía) puede leer el documento antes de registrarse', async () => {
    const repo = crearRepositorioEjemplo({ sesionIniciada: false, latenciaMs: 0 });
    await repo.verificarCodigo('nueva.persona@ejemplo.test', '123456');
    expect(await repo.sesion()).toBeNull();
    const l = await repo.leerDocumento({ frente: { uri: 'file:///f.jpg' } });
    expect(l.numeroIdentificacion.valor).toBeTruthy();
    // Guardar sí pide sesión: primero `registrar` con lo leído.
    expect((await errorDe(repo.estadoRegistro())).codigo).toBe('sin_sesion');
  });

  it('parámetros: los porcentajes y la retención de la norma, con su texto', async () => {
    const p = await crearRepositorioEjemplo({ latenciaMs: 0 }).parametros();
    expect(p).toMatchObject({ derechosExplotacionPb: 1400, premioMinimoPb: 3000, retencionIdentidadMeses: 6 });
    expect(p.textos).toMatchObject({ derechosExplotacion: '14 %', premioMinimo: '30 %', retencionIdentidad: '6 meses', reserva: '10 minutos' });
  });
});
