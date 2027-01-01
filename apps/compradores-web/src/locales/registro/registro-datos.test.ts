import { describe, expect, it } from 'vitest';
import { conBarras, datosDe, fechaEscrita, fechaIso, formularioDe, partirEnDos, porRevisarDe, DATOS_REVISION } from './registro-datos';

describe('formulario de una sola pantalla', () => {
  it('parte nombres y apellidos, con «de la» pegado al que sigue', () => {
    expect(partirEnDos('Laura Marcela')).toEqual(['Laura', 'Marcela']);
    expect(partirEnDos('  De la Cruz   Pérez ')).toEqual(['De la Cruz', 'Pérez']);
    expect(partirEnDos('Ana')).toEqual(['Ana', '']);
  });

  it('pone las barras de la fecha y la pasa a la forma de la norma', () => {
    expect(conBarras('1403')).toBe('14/03');
    expect(conBarras('14032012999')).toBe('14/03/2012');
    expect(fechaIso('14/03/2012')).toBe('2012-03-14');
    expect(fechaIso('14/03')).toBe('14/03');
    expect(fechaEscrita('2012-03-14')).toBe('14/03/2012');
  });

  it('va y vuelve sin perder datos', () => {
    expect(datosDe(DATOS_REVISION, formularioDe(DATOS_REVISION), true)).toEqual(DATOS_REVISION);
  });

  it('solo autoriza si la persona autorizó', () => {
    expect(datosDe(DATOS_REVISION, formularioDe(DATOS_REVISION), false).autorizaDatos).toBe(false);
  });

  it('junta lo que se revisa en un mismo campo', () => {
    expect(porRevisarDe(['primerNombre', 'segundoNombre', 'fechaExpedicion'])).toEqual(['nombres', 'fechaExpedicion']);
  });
});
