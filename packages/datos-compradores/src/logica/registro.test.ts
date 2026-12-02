import { describe, expect, it } from 'vitest';
import { municipioPorCodigo, municipios } from '../ejemplo/municipios';
import type { CampoLeido, DatosJugador, LecturaDocumento } from '../tipos';
import {
  camposPorRevisar,
  datosDesdeLectura,
  distanciaKm,
  edadEn,
  esMayorDeEdad,
  estadoRegistroDe,
  filtrarMunicipios,
  hayErrores,
  lugarDe,
  municipioMasCercano,
  normalizarBusqueda,
  requiereConfirmacion,
  soloMunicipio,
  textoMunicipio,
  validarDatosJugador,
  vencimientoConfirmacion,
} from './registro';

const HOY = new Date('2026-12-01T10:00:00-05:00');

function medellin() {
  const m = municipioPorCodigo('05001');
  if (!m) throw new Error('Falta Medellín');
  return m;
}

function datos(cambios: Partial<DatosJugador> = {}): DatosJugador {
  return {
    tipoIdentificacion: 'CC',
    numeroIdentificacion: '1036654821',
    primerNombre: 'Laura',
    segundoNombre: 'Marcela',
    primerApellido: 'Restrepo',
    segundoApellido: 'Gómez',
    genero: 'femenino',
    fechaNacimiento: '1994-03-17',
    lugarNacimiento: lugarDe(medellin()),
    fechaExpedicion: '2012-03-27',
    lugarExpedicion: lugarDe(medellin()),
    correo: 'laura@ejemplo.com',
    celular: '300 000 0000',
    municipio: soloMunicipio(medellin()),
    direccion: 'Calle 00 # 00-00, apto. 000',
    autorizaDatos: true,
    ...cambios,
  };
}

const leido = <T>(valor: T | null, confianza = 0.97): CampoLeido<T> => ({ valor, confianza });

function lectura(cambios: Partial<LecturaDocumento> = {}): LecturaDocumento {
  const d = datos();
  return {
    tipoIdentificacion: leido(d.tipoIdentificacion),
    numeroIdentificacion: leido(d.numeroIdentificacion),
    primerNombre: leido(d.primerNombre),
    segundoNombre: leido(d.segundoNombre ?? null),
    primerApellido: leido(d.primerApellido),
    segundoApellido: leido(d.segundoApellido ?? null),
    genero: leido(d.genero),
    fechaNacimiento: leido(d.fechaNacimiento),
    lugarNacimiento: leido(d.lugarNacimiento),
    fechaExpedicion: leido(d.fechaExpedicion),
    lugarExpedicion: leido(d.lugarExpedicion),
    vencimientoDocumento: leido<string>(null, 0.99),
    ...cambios,
  };
}

describe('edad', () => {
  it('cuenta los años cumplidos el día del cumpleaños, en Colombia', () => {
    expect(edadEn('2008-12-01', '2026-12-01')).toBe(18);
    expect(edadEn('2008-12-02', '2026-12-01')).toBe(17);
    // 01/12/2026 a las 22:00 en Colombia ya es 02/12 en UTC: sigue siendo 01/12.
    expect(edadEn('2008-12-02', new Date('2026-12-02T03:00:00Z'))).toBe(17);
    expect(esMayorDeEdad('2008-12-01', HOY)).toBe(true);
    expect(esMayorDeEdad('2008-12-02', HOY)).toBe(false);
    expect(esMayorDeEdad('no es fecha', HOY)).toBe(false);
  });

  it('el 29 de febrero cumple el 1 de marzo en años no bisiestos', () => {
    expect(edadEn('2008-02-29', '2026-02-28')).toBe(17);
    expect(edadEn('2008-02-29', '2026-03-01')).toBe(18);
  });
});

describe('validarDatosJugador', () => {
  it('acepta datos completos', () => {
    expect(validarDatosJugador(datos(), HOY)).toEqual({});
  });

  it('dice qué está mal en cada campo', () => {
    const e = validarDatosJugador(
      datos({
        numeroIdentificacion: '12',
        primerNombre: '',
        segundoApellido: 'G0mez',
        fechaNacimiento: '2010-05-05',
        fechaExpedicion: '2030-01-01',
        lugarExpedicion: { texto: ' ' },
        correo: 'laura@',
        celular: '123',
        autorizaDatos: false,
      }),
      HOY,
    );
    expect(e.numeroIdentificacion).toMatch(/entre 6 y 10 cifras/);
    expect(e.primerNombre).toBe('Escribe tu primer nombre como aparece en tu documento.');
    expect(e.segundoApellido).toBe('Revisa tu segundo apellido: solo letras.');
    expect(e.fechaNacimiento).toBe('Para comprar debes tener 18 años cumplidos.');
    expect(e.fechaExpedicion).toBe('La fecha de expedición no puede ser futura.');
    expect(e.lugarExpedicion).toBe('Escribe el lugar de expedición.');
    expect(e.correo).toMatch(/Revisa el correo/);
    expect(e.celular).toMatch(/10 cifras/);
    expect(e.autorizaDatos).toMatch(/autorizar el tratamiento/);
    expect(e.segundoNombre).toBeUndefined();
    expect(hayErrores(e)).toBe(true);
  });

  it('el segundo nombre y el segundo apellido son opcionales', () => {
    const { segundoNombre: _n, segundoApellido: _a, ...sinSegundos } = datos();
    expect(validarDatosJugador(sinSegundos, HOY)).toEqual({});
  });

  it('revisa fechas imposibles y la expedición de la cédula antes de los 18', () => {
    expect(validarDatosJugador(datos({ fechaNacimiento: '1994-02-30' }), HOY).fechaNacimiento).toMatch(/Revisa la fecha/);
    expect(validarDatosJugador(datos({ fechaExpedicion: '2010-01-01' }), HOY).fechaExpedicion).toMatch(/desde los 18 años/);
    expect(validarDatosJugador(datos({ fechaExpedicion: '1990-01-01' }), HOY).fechaExpedicion).toMatch(/posterior a la de nacimiento/);
  });

  it('con cédula de extranjería pide el vencimiento y que no esté vencida', () => {
    const ce = { tipoIdentificacion: 'CE' as const, numeroIdentificacion: 'E123456' };
    expect(validarDatosJugador(datos(ce), HOY).vencimientoDocumento).toMatch(/fecha de vencimiento/);
    expect(validarDatosJugador(datos({ ...ce, vencimientoDocumento: '2026-11-30' }), HOY).vencimientoDocumento).toBe(
      'Tu documento está vencido.',
    );
    expect(validarDatosJugador(datos({ ...ce, vencimientoDocumento: '2028-01-01' }), HOY)).toEqual({});
  });

  it('PPT y PEP también piden el vencimiento (plan Coljuegos A-05)', () => {
    for (const tipo of ['PPT', 'PEP'] as const) {
      const d = { tipoIdentificacion: tipo, numeroIdentificacion: 'X1234567' };
      expect(validarDatosJugador(datos(d), HOY).vencimientoDocumento).toMatch(/fecha de vencimiento/);
      expect(validarDatosJugador(datos({ ...d, vencimientoDocumento: '2028-01-01' }), HOY)).toEqual({});
    }
  });

  it('pide la dirección de residencia (plan Coljuegos A-05)', () => {
    expect(validarDatosJugador(datos({ direccion: '' }), HOY).direccion).toBe('Escribe tu dirección de residencia.');
    expect(validarDatosJugador(datos({ direccion: 'Cra' }), HOY).direccion).toMatch(/Revisa la dirección/);
  });

  it('pide el municipio desde el que compra', () => {
    const e = validarDatosJugador(datos({ municipio: { codigoDane: '', nombre: '', departamento: '' } }), HOY);
    expect(e.municipio).toBe('Elige el municipio desde el que compras.');
  });
});

describe('municipios', () => {
  it('la lista tiene códigos DANE de 5 cifras, sin repetir, y todas las capitales', () => {
    expect(municipios.length).toBeGreaterThanOrEqual(100);
    expect(new Set(municipios.map((m) => m.codigoDane)).size).toBe(municipios.length);
    for (const m of municipios) expect(m.codigoDane).toMatch(/^\d{5}$/);
    const capitales = municipios.filter((m) => m.codigoDane.endsWith('001'));
    // Bogotá y las capitales de los otros 31 departamentos (la de Cundinamarca es Bogotá).
    expect(capitales).toHaveLength(32);
    expect(municipios).toHaveLength(125);
    expect(municipioPorCodigo('05088')?.nombre).toBe('Bello');
    expect(municipioPorCodigo('25754')?.nombre).toBe('Soacha');
  });

  it('normaliza sin tildes ni mayúsculas', () => {
    expect(normalizarBusqueda('  Bogotá, D.C. ')).toBe('bogota d c');
    expect(normalizarBusqueda('ITAGÜÍ')).toBe('itagui');
    expect(normalizarBusqueda('Nariño')).toBe('narino');
  });

  it('busca por nombre, palabra, departamento o código', () => {
    expect(filtrarMunicipios(municipios, 'medellin')[0]).toEqual({ codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' });
    expect(filtrarMunicipios(municipios, 'BOGOTA')[0]?.codigoDane).toBe('11001');
    expect(filtrarMunicipios(municipios, 'cucuta')[0]?.codigoDane).toBe('54001');
    expect(filtrarMunicipios(municipios, 'cali')[0]?.codigoDane).toBe('76001');
    expect(filtrarMunicipios(municipios, 'itagui').map((m) => m.nombre)).toEqual(['Itagüí']);
    expect(filtrarMunicipios(municipios, 'risaralda').map((m) => m.nombre)).toContain('Dosquebradas');
    expect(filtrarMunicipios(municipios, '0508').map((m) => m.codigoDane)).toEqual(['05088']);
    expect(filtrarMunicipios(municipios, '  ')).toEqual([]);
    expect(filtrarMunicipios(municipios, 'atlantico', 3)).toHaveLength(3);
  });

  it('muestra el municipio con su departamento, sin repetir el de Bogotá', () => {
    expect(textoMunicipio(medellin())).toBe('Medellín, Antioquia');
    const bogota = municipioPorCodigo('11001');
    expect(bogota && textoMunicipio(bogota)).toBe('Bogotá, D.C.');
  });

  it('halla el municipio más cercano a una ubicación', () => {
    // Parque Berrío, Medellín.
    expect(municipioMasCercano(municipios, { latitud: 6.2509, longitud: -75.5684 })?.codigoDane).toBe('05001');
    // Parque principal de Envigado.
    expect(municipioMasCercano(municipios, { latitud: 6.1709, longitud: -75.5868 })?.codigoDane).toBe('05266');
    // Plaza de Bolívar, Bogotá.
    expect(municipioMasCercano(municipios, { latitud: 4.5981, longitud: -74.0761 })?.codigoDane).toBe('11001');
    // San Andrés isla.
    expect(municipioMasCercano(municipios, { latitud: 12.5847, longitud: -81.7006 })?.codigoDane).toBe('88001');
  });

  it('devuelve null fuera de Colombia o lejos de cualquier municipio', () => {
    expect(municipioMasCercano(municipios, { latitud: 40.4168, longitud: -3.7038 })).toBeNull(); // Madrid
    expect(municipioMasCercano(municipios, { latitud: -0.1807, longitud: -78.4678 })).toBeNull(); // Quito
    expect(municipioMasCercano(municipios, { latitud: Number.NaN, longitud: -75 })).toBeNull();
    expect(municipioMasCercano(municipios, { latitud: 6.25, longitud: -75.57 }, 0.1)).toBeNull();
  });

  it('mide distancias con haversine', () => {
    const d = distanciaKm({ latitud: 6.2466, longitud: -75.5818 }, { latitud: 4.6493, longitud: -74.107 });
    expect(d).toBeGreaterThan(230);
    expect(d).toBeLessThan(250);
  });
});

describe('lectura de la cédula', () => {
  it('no marca nada en una lectura completa (sin segundo nombre ni vencimiento con CC)', () => {
    expect(camposPorRevisar(lectura({ segundoNombre: leido<string>(null, 0.95) }))).toEqual([]);
  });

  it('marca lo que no se leyó o se leyó con confianza baja', () => {
    const l = lectura({
      lugarExpedicion: { valor: null, confianza: 0.2 },
      segundoApellido: { valor: 'Gómez', confianza: 0.48 },
      fechaExpedicion: { valor: '2012-03-27', confianza: 0.84 },
      primerNombre: { valor: null, confianza: 0.99 },
    });
    expect(camposPorRevisar(l)).toEqual(['primerNombre', 'segundoApellido', 'fechaExpedicion', 'lugarExpedicion']);
  });

  it('con cédula de extranjería pide revisar el vencimiento si no se leyó', () => {
    const l = lectura({ tipoIdentificacion: leido('CE' as const), vencimientoDocumento: leido<string>(null, 0.3) });
    expect(camposPorRevisar(l)).toEqual(['vencimientoDocumento']);
  });

  it('prellena el formulario: lo leído gana y lo demás sale de la base', () => {
    const l = lectura({ lugarExpedicion: { valor: null, confianza: 0.2 }, segundoApellido: { valor: 'Gomez', confianza: 0.5 } });
    const borrador = datosDesdeLectura(l, {
      correo: 'laura@ejemplo.com',
      celular: '300 000 0000',
      primerNombre: 'Lau',
      lugarExpedicion: { texto: 'Envigado, Antioquia' },
      vencimientoDocumento: '2030-01-01',
    });
    expect(borrador.primerNombre).toBe('Laura');
    expect(borrador.segundoApellido).toBe('Gomez');
    expect(borrador.lugarExpedicion).toEqual({ texto: 'Envigado, Antioquia' });
    expect(borrador.correo).toBe('laura@ejemplo.com');
    expect(borrador.lugarNacimiento?.municipio?.codigoDane).toBe('05001');
    expect(borrador.vencimientoDocumento).toBeUndefined();
  });
});

describe('confirmación cada 12 meses', () => {
  it('vence 12 meses después, con o sin hora', () => {
    expect(vencimientoConfirmacion('2026-11-30T10:05:00-05:00')).toBe('2027-11-30T10:05:00-05:00');
    expect(vencimientoConfirmacion('2026-12-01T02:00:00Z')).toBe('2027-11-30T21:00:00-05:00');
    expect(vencimientoConfirmacion('2028-02-29')).toBe('2029-02-28');
  });

  it('pide confirmar al cumplirse los 12 meses', () => {
    const confirmado = '2026-11-30T10:05:00-05:00';
    expect(requiereConfirmacion(confirmado, new Date('2027-11-30T10:04:59-05:00'))).toBe(false);
    expect(requiereConfirmacion(confirmado, new Date('2027-11-30T10:05:00-05:00'))).toBe(true);
    expect(requiereConfirmacion('2025-11-30', new Date('2026-11-30T00:00:00-05:00'))).toBe(true);
    expect(requiereConfirmacion(undefined, HOY)).toBe(false);
  });

  it('arma el estado del registro', () => {
    expect(estadoRegistroDe(undefined, undefined, HOY)).toEqual({ completo: false, requiereConfirmacion: false });
    const e = estadoRegistroDe(datos(), '2026-11-30T10:05:00-05:00', HOY);
    expect(e).toMatchObject({ completo: true, requiereConfirmacion: false, vence: '2027-11-30T10:05:00-05:00' });
  });
});
