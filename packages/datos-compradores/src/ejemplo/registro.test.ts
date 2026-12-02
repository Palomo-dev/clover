/** Registro del jugador (§3.3.2.1) en el repositorio de ejemplo. */
import { describe, expect, it } from 'vitest';
import { ErrorDatos } from '../repositorio';
import type { DatosJugador } from '../tipos';
import { camposPorRevisar, datosDesdeLectura } from '../logica/registro';
import { crearRepositorioEjemplo, type OpcionesEjemplo } from './repositorio';

const HOY_MS = Date.parse('2026-12-01T10:00:00-05:00');
const FOTO = { uri: 'file:///cedula-frente.jpg' };

function conReloj(opciones: OpcionesEjemplo = {}) {
  let t = HOY_MS;
  const repo = crearRepositorioEjemplo({ ...opciones, ahora: () => new Date(t) });
  return { repo, irA: (iso: string) => (t = Date.parse(iso)) };
}

async function error(promesa: Promise<unknown>): Promise<ErrorDatos> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof ErrorDatos) return e;
    throw e;
  }
  throw new Error('Se esperaba un error');
}

describe('estado del registro', () => {
  it('Laura ya está registrada y confirmó el 30/11/2026', async () => {
    const { repo } = conReloj();
    const estado = await repo.estadoRegistro();
    expect(estado).toMatchObject({
      completo: true,
      requiereConfirmacion: false,
      confirmadoEn: '2026-11-30T10:05:00-05:00',
      vence: '2027-11-30T10:05:00-05:00',
    });
    expect(estado.datos?.numeroIdentificacion.endsWith('4821')).toBe(true);
    expect(estado.datos?.municipio.codigoDane).toBe('05001');
  });

  it('una cuenta nueva no tiene registro', async () => {
    const { repo } = conReloj();
    await repo.registrar({
      contacto: 'andres@ejemplo.com',
      nombre: 'Andrés',
      apellido: 'Gómez',
      tipoDocumento: 'CC',
      documento: '80123456',
      mayorDeEdad: true,
      aceptaTerminos: true,
    });
    expect(await repo.estadoRegistro()).toMatchObject({ completo: false, requiereConfirmacion: false, puedeComprar: false });
    expect(await conReloj({ registroPendiente: true }).repo.estadoRegistro()).toMatchObject({
      completo: false,
      requiereConfirmacion: false,
      faltan: expect.arrayContaining(['numeroIdentificacion', 'municipio']),
    });
  });

  it('pide sesión', async () => {
    const { repo } = conReloj({ sesionIniciada: false });
    expect((await error(repo.estadoRegistro())).codigo).toBe('sin_sesion');
  });

  it('a los 12 meses pide confirmar los datos, y confirmar renueva el plazo', async () => {
    const { repo, irA } = conReloj();
    irA('2027-11-30T10:04:00-05:00');
    expect((await repo.estadoRegistro()).requiereConfirmacion).toBe(false);
    irA('2027-11-30T10:05:00-05:00');
    expect((await repo.estadoRegistro()).requiereConfirmacion).toBe(true);
    const confirmado = await repo.confirmarDatosVigentes();
    expect(confirmado).toMatchObject({ requiereConfirmacion: false, confirmadoEn: '2027-11-30T10:05:00-05:00', vence: '2028-11-30T10:05:00-05:00' });
  });

  it('`registroVencido` fuerza la pantalla de confirmación', async () => {
    const { repo } = conReloj({ registroVencido: true });
    expect(await repo.estadoRegistro()).toMatchObject({ completo: true, requiereConfirmacion: true, confirmadoEn: '2025-11-20T10:05:00-05:00' });
  });

  it('confirmar sin registro falla con `registro_incompleto`', async () => {
    const { repo } = conReloj({ registroPendiente: true });
    expect((await error(repo.confirmarDatosVigentes())).codigo).toBe('registro_incompleto');
  });
});

describe('lectura de la cédula (simulada)', () => {
  it('completa: todos los campos con confianza alta, nada por revisar', async () => {
    const { repo } = conReloj();
    const l = await repo.leerDocumento({ frente: FOTO, reverso: FOTO });
    expect(l.primerNombre).toEqual({ valor: 'Laura', confianza: expect.any(Number), fuente: 'codigo_barras' });
    expect(l.numeroIdentificacion.valor).toBe('1036654821');
    expect(l.lugarNacimiento.valor?.municipio?.codigoDane).toBe('05001');
    expect(l.referencia).toMatch(/^ARC-\d{7}$/);
    expect(camposPorRevisar(l)).toEqual([]);
    expect(await repo.leerDocumento({ frente: FOTO }, { simular: 'completa' })).toMatchObject({ primerApellido: { valor: 'Restrepo' } });
  });

  it('parcial: deja tres campos por revisar', async () => {
    const { repo } = conReloj();
    const l = await repo.leerDocumento({ frente: FOTO }, { simular: 'parcial' });
    expect(l.lugarExpedicion.valor).toBeNull();
    expect(camposPorRevisar(l)).toEqual(['segundoApellido', 'fechaExpedicion', 'lugarExpedicion']);
  });

  it('ilegible: falla con `documento_ilegible`', async () => {
    const { repo } = conReloj();
    const e = await error(repo.leerDocumento({ frente: FOTO }, { simular: 'ilegible' }));
    expect(e.codigo).toBe('documento_ilegible');
    expect(e.message).toMatch(/^No pudimos leer tu cédula\./);
    expect((await error(conReloj({ lecturaDocumento: 'ilegible' }).repo.leerDocumento({ frente: FOTO }))).codigo).toBe(
      'documento_ilegible',
    );
  });

  it('sin registro lee una persona de ejemplo mayor de edad con el nombre de la cuenta', async () => {
    const { repo } = conReloj({ registroPendiente: true });
    const l = await repo.leerDocumento({ frente: FOTO });
    expect(l.primerNombre.valor).toBe('Laura');
    expect(l.primerApellido.valor).toBe('Restrepo');
    expect(l.numeroIdentificacion.valor?.endsWith('4821')).toBe(true);
    expect(l.fechaNacimiento.valor).toBe('1990-06-12');
  });
});

describe('municipios', () => {
  it('municipio por ubicación en Medellín, y null fuera de Colombia', async () => {
    const { repo } = conReloj();
    expect(await repo.municipioPorUbicacion({ latitud: 6.2518, longitud: -75.5636, precision: 30 })).toEqual({
      codigoDane: '05001',
      nombre: 'Medellín',
      departamento: 'Antioquia',
      aproximado: true,
    });
    expect(await repo.municipioPorUbicacion({ latitud: 25.7617, longitud: -80.1918 })).toBeNull();
  });

  it('busca «medellin» y «bogota» sin tildes', async () => {
    const { repo } = conReloj();
    expect((await repo.buscarMunicipios('medellin'))[0]?.codigoDane).toBe('05001');
    expect((await repo.buscarMunicipios('bogota'))[0]).toEqual({ codigoDane: '11001', nombre: 'Bogotá, D.C.', departamento: 'Bogotá, D.C.' });
  });
});

describe('guardar los datos del jugador', () => {
  async function borradorDeLaCedula(repo: ReturnType<typeof crearRepositorioEjemplo>): Promise<DatosJugador> {
    const l = await repo.leerDocumento({ frente: FOTO });
    const medellin = (await repo.buscarMunicipios('medellin'))[0];
    if (!medellin) throw new Error('Falta Medellín');
    return {
      ...datosDesdeLectura(l, { correo: 'laura@ejemplo.com', celular: '3000000000', municipio: medellin }),
      direccion: 'Calle 00 # 00-00, apto. 000',
      autorizaDatos: true,
    } as DatosJugador;
  }

  it('guarda, deja el registro completo y confirmado hoy', async () => {
    const { repo } = conReloj({ registroPendiente: true });
    const datos = await borradorDeLaCedula(repo);
    const estado = await repo.guardarDatosJugador({ ...datos, numeroIdentificacion: '1.019.784.821' });
    expect(estado).toMatchObject({ completo: true, requiereConfirmacion: false, confirmadoEn: '2026-12-01T10:00:00-05:00' });
    expect(estado.datos?.numeroIdentificacion).toBe('1019784821');
    expect(estado.datos?.celular).toBe('300 000 0000');
    expect(await repo.estadoRegistro()).toEqual(estado);
  });

  it('un menor de edad no se registra: `menor_de_edad`', async () => {
    const { repo } = conReloj({ registroPendiente: true });
    const datos = await borradorDeLaCedula(repo);
    const e = await error(repo.guardarDatosJugador({ ...datos, fechaNacimiento: '2008-12-02', fechaExpedicion: '2026-12-01' }));
    expect(e.codigo).toBe('menor_de_edad');
    expect(e.message).toBe('Para comprar en Clover debes tener 18 años cumplidos.');
    expect((await repo.estadoRegistro()).completo).toBe(false);
  });

  it('datos inválidos: `desconocido` con los errores por campo', async () => {
    const { repo } = conReloj({ registroPendiente: true });
    const datos = await borradorDeLaCedula(repo);
    const e = await error(repo.guardarDatosJugador({ ...datos, celular: '12', autorizaDatos: false }));
    expect(e.codigo).toBe('desconocido');
    expect(e.detalle).toEqual({
      campos: {
        celular: 'Revisa el celular. Son 10 cifras y empieza por 3.',
        autorizaDatos: 'Para registrarte debes autorizar el tratamiento de tus datos.',
      },
    });
  });
});

describe('ubicación al comprar y registro exigido', () => {
  it('reservar y pagar aceptan la ubicación (no la exigen)', async () => {
    const { repo } = conReloj();
    const ubicacion = { latitud: 6.2518, longitud: -75.5636 };
    const [libre] = await repo.alAzar('moto-yamaha-mt03', 1);
    const reserva = await repo.reservar('moto-yamaha-mt03', [libre ?? '0002'], { ubicacion });
    expect(reserva).not.toHaveProperty('ubicacion');
    const pago = await repo.pagar(reserva.id, 'pse', { ubicacion });
    expect(pago.estado).toBe('aprobado');
  });

  it('con `exigirRegistro`, pagar sin registro falla con `registro_incompleto`', async () => {
    const { repo } = conReloj({ registroPendiente: true, exigirRegistro: true });
    const [libre] = await repo.alAzar('moto-yamaha-mt03', 1);
    const reserva = await repo.reservar('moto-yamaha-mt03', [libre ?? '0002']);
    expect((await error(repo.pagar(reserva.id, 'pse'))).codigo).toBe('registro_incompleto');
  });
});
