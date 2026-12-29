import { describe, expect, it } from 'vitest';
import type { PremioComboReclamo, RespaldoPremio } from '@clover/datos-compradores';
import { ciudadDeDireccion, diaYMes, franjaConArticulo, franjaCorta, momentoCaso, pasosDelCaso } from './caso';
import { estadoDelCodigo } from './codigo-entrega';
import { casillasDe, citaIcs, enumerar, filaDePremio, loQueSigue, porFecha } from './entrega';

const premio = (d: Partial<PremioComboReclamo>) => ({ id: 'p', orden: 1, nombre: 'Renault Kwid 2027', categoriaCodigo: 'carro', entregado: false, ...d }) as PremioComboReclamo;
const caso = (d: object) => ({ puedePedir: false, caso: { pasos: [], ...d } }) as unknown as RespaldoPremio;

describe('entrega de un combo', () => {
  const fila = (d: Partial<PremioComboReclamo>, extra = {}) => filaDePremio(premio(d), { responde: 'Clover', ...extra });

  it('cada estado dice qué pasa y qué se puede hacer', () => {
    expect(fila({ entregado: true, recibidoEn: '2027-03-09T12:00:00-05:00' })).toMatchObject({ apoyo: 'Recibido el 09/03/2027', accion: 'acta' });
    expect(fila({ entregado: true, nombre: 'Moto Honda CB 125F', categoriaCodigo: 'moto' }).chapa.texto).toBe('Recibida');
    expect(fila({ estadoCodigo: 'cita_acordada' })).toMatchObject({ accion: 'recibi', apoyo: 'Con fecha acordada' });
    expect(fila({ estadoCodigo: 'en_escritura' }).accion).toBe('pasos');
    expect(fila({ vencida: true, venceEntrega: '2027-03-28T12:00:00-05:00' })).toMatchObject({ accion: 'pedir', apoyo: 'Debía llegar el 28/03/2027' });
    expect(fila({ vencida: true, pausada: true }).accion).toBeNull();
    expect(fila({ vencida: true }, { pedidoEl: '2027-03-29T12:00:00-05:00', conRespaldo: true })).toMatchObject({ accion: 'respaldo', chapa: { texto: 'Responde Clover' } });
    expect(fila({ estadoCodigo: 'espera_identidad' }).accion).toBe('verificar');
  });

  it('una propuesta, una cita que no ha llegado y un acta por confirmar piden cosas distintas', () => {
    expect(fila({ propuesta: 'mia' })).toMatchObject({ accion: 'propuesta', chapa: { texto: 'Fecha propuesta' } });
    expect(fila({ propuesta: 'rifador' })).toMatchObject({ accion: 'propuesta', chapa: { texto: 'Responde tú' } });
    const cita = { fecha: '2027-02-05', franja: 'Entre 09:00 y 12:00' };
    const el = (hoy: string) => fila({ estadoCodigo: 'cita_acordada', cita } as never, { hoy: new Date(hoy) }).accion;
    expect(el('2027-02-04T23:00:00-05:00')).toBe('cita');
    expect(el('2027-02-05T08:00:00-05:00')).toBe('recibi');
    expect(fila({ estadoCodigo: 'acta_en_revision' })).toMatchObject({ accion: 'recibi', chapa: { texto: 'Confirma tú' } });
  });

  it('nombra los premios como se dicen', () => {
    expect(enumerar(['la moto', 'el carro', 'el apartamento'])).toBe('la moto, el carro y el apartamento');
    expect(casillasDe(premio({}))[0]).toBe('Está nuevo y es el de la rifa.');
    expect(casillasDe(premio({ nombre: 'Apartamento en Bello', categoriaCodigo: 'vivienda' }), 'vivienda')[1]).toMatch(/escritura/);
    expect(loQueSigue([])).toBe('Con este ya los tienes todos.');
    expect(loQueSigue([premio({})])).toBe('Solo confirmas este premio. El carro sigue pendiente.');
  });

  it('ordena lo recibido primero y después lo que llega antes', () => {
    const orden = porFecha([
      premio({ id: 'tarde', venceEntrega: '2027-05-27T12:00:00-05:00' }),
      premio({ id: 'pronto', venceEntrega: '2027-03-28T12:00:00-05:00' }),
      premio({ id: 'ya', entregado: true }),
    ]);
    expect(orden.map((p) => p.id)).toEqual(['ya', 'pronto', 'tarde']);
  });

  it('la cita de la notaría sale en hora de Colombia', () => {
    const ics = citaIcs({ notaria: 'Notaría 00, Bello', fecha: '2027-04-08', hora: '9:00' }, 'Firma', 'b-1');
    expect(ics).toContain('DTSTART:20270408T140000Z');
    expect(ics).toContain('LOCATION:Notaría 00\\, Bello');
  });
});

describe('código de entrega', () => {
  it('pasa de sin pedir a visible, usado o bloqueado', () => {
    expect(estadoDelCodigo(undefined)).toBe('sin-pedir');
    expect(estadoDelCodigo({ generadoEn: '2026-12-05T10:00:00-05:00', bloqueado: false } as never)).toBe('pedido');
    expect(estadoDelCodigo({ generadoEn: 'x', bloqueado: true } as never)).toBe('bloqueado');
    expect(estadoDelCodigo({ codigo: '482913', bloqueado: true } as never)).toBe('visible');
    expect(estadoDelCodigo({ codigo: '482913', validadoEn: 'x' } as never)).toBe('usado');
  });
});

describe('respaldo pedido', () => {
  it('sabe en qué va', () => {
    expect(momentoCaso({ puedePedir: true } as RespaldoPremio)).toBe('pedir');
    expect(momentoCaso({ puedePedir: false } as RespaldoPremio)).toBe('espera');
    expect(momentoCaso(caso({ estado: 'espera_ganador', propuesta: {} }))).toBe('propuesta');
    expect(momentoCaso(caso({ estado: 'espera_ganador' }))).toBe('curso');
    expect(momentoCaso(caso({ estado: 'compra_aprobada' }))).toBe('comprado');
    expect(momentoCaso(caso({ estado: 'compra_aprobada', cita: {} }))).toBe('acordado');
    expect(momentoCaso(caso({ estado: 'entregado' }))).toBe('cumplido');
  });

  it('dice fechas y franjas sin ceros', () => {
    expect(diaYMes('2027-01-05T10:00:00-05:00')).toBe('5 de enero');
    expect(franjaCorta('Entre 09:00 y 12:00')).toBe('9:00 a 12:00');
    expect(franjaConArticulo('Entre 09:00 y 12:00')).toBe('Entre las 9:00 y las 12:00');
  });

  it('solo toma la ciudad si la escribieron', () => {
    expect(ciudadDeDireccion('Calle 00 # 00-00, Medellín')).toBe('Medellín');
    expect(ciudadDeDireccion('Calle 00 # 00-00, apto 301')).toBeUndefined();
    expect(ciudadDeDireccion('Calle 00 # 00-00')).toBeUndefined();
  });

  it('marca como actual el primer paso sin hacer', () => {
    const pasos = pasosDelCaso({ pedidoEn: '2026-12-26T10:00:00-05:00', pasos: [{ clave: 'pediste', texto: 'Lo pediste', hecho: true }, { clave: 'compra', texto: 'Compramos', hecho: false }, { clave: 'entrega', texto: 'Lo recibes', hecho: false }] } as never);
    expect(pasos.map((p) => p.estado)).toEqual(['hecho', 'actual', 'pendiente']);
    expect(pasos[0]?.texto).toContain('26/12/2026');
  });
});
