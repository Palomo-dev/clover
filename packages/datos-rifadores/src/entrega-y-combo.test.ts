/** Lógica que comparten la app y la web: qué falta en una entrega, arreglos del combo, compra mínima y lugar de venta. */
import { describe, expect, it } from 'vitest';
import { arreglosCombo, faltaEnPremio, leerSitio } from './combo';
import { errorMinimo, maximoMinimo, opcionesMinimo, tablaMinimos, TOPES_MINIMA } from './compra-minima';
import { faltaEnEntrega } from './entrega-pendiente';
import { eleccionDe, lugarDe, type EleccionLugar } from './lugar';
import type { Entrega, EntregaPremio, PremioCombo } from './tipos';

const HOY = '2027-01-31';
const entrega = (x: Partial<Entrega>): Entrega => ({ rifaId: 'RF-1', estado: 'Pendiente', ...x }) as Entrega;
const combo = (...premios: Partial<EntregaPremio>[]) => entrega({ combo: { total: premios.length, entregados: 0, texto: '', ayuda: '', premios: premios as EntregaPremio[] } });

describe('qué le falta a una entrega', () => {
  it('de un solo premio', () => {
    expect(faltaEnEntrega(null, HOY)).toBe('coordinar');
    expect(faltaEnEntrega(entrega({ vence: '2027-02-28T23:59:00-05:00' }), HOY)).toBe('coordinar');
    expect(faltaEnEntrega(entrega({ acordada: true }), HOY)).toBe('acta');
    expect(faltaEnEntrega(entrega({ vence: '2027-01-30T23:59:00-05:00' }), HOY)).toBe('atrasada');
    // El mismo día del plazo todavía está a tiempo.
    expect(faltaEnEntrega(entrega({ vence: '2027-01-31T23:59:00-05:00' }), HOY)).toBe('coordinar');
    expect(faltaEnEntrega(entrega({ estado: 'Pendiente de validación', vence: '2027-01-30' }), HOY)).toBe('nada');
    expect(faltaEnEntrega(entrega({ correccion: 'Falta la firma', puedeRegistrarActa: true }), HOY)).toBe('corregir');
  });
  it('de un combo manda el premio más urgente', () => {
    expect(faltaEnEntrega(combo({ estado: 'validada' }, { estado: 'por_coordinar' }), HOY)).toBe('coordinar');
    expect(faltaEnEntrega(combo({ estado: 'cita_acordada' }, { estado: 'acta_en_revision' }), HOY)).toBe('acta');
    expect(faltaEnEntrega(combo({ estado: 'por_coordinar', vence: '2027-01-30' }, { estado: 'validada' }), HOY)).toBe('atrasada');
    expect(faltaEnEntrega(combo({ estado: 'atrasado' }, { estado: 'por_corregir' }), HOY)).toBe('corregir');
    expect(faltaEnEntrega(combo({ estado: 'validada' }, { estado: 'acta_en_revision' }), HOY)).toBe('nada');
  });
});

describe('un combo que no llega al mínimo', () => {
  const base = { suma: 16_400_000, premios: 2, maximo: 5, boletos: 1000, precio: 80_000, minimoPct: 30, tamanos: [{ boletos: 100, texto: '100' }, { boletos: 1000, texto: '1.000' }] };
  it('propone bajar el precio, agregar un premio o vender menos boletos, y con cada uno cumple', () => {
    const a = arreglosCombo(base);
    expect(a.map((x) => x.clave)).toEqual(['precio', 'premio', 'boletos']);
    const [precio, premio, boletos] = a.map((x) => x.valor) as [number, number, number];
    expect(base.suma).toBeGreaterThanOrEqual(base.boletos * precio * 0.3);
    expect(base.suma + premio).toBe(24_000_000);
    expect(base.suma).toBeGreaterThanOrEqual(boletos * base.precio * 0.3);
  });
  it('si cumple no propone nada, y con el máximo de premios no ofrece otro', () => {
    expect(arreglosCombo({ ...base, precio: 50_000 })).toEqual([]);
    expect(arreglosCombo({ ...base, premios: 5 }).map((x) => x.clave)).not.toContain('premio');
  });
  it('dice qué le falta a un premio', () => {
    const p = { nombre: 'Moto', valor: 1, fotosRef: ['a', 'b', 'c'], tipo: 'vehiculo', pruebas: [] } as unknown as PremioCombo;
    expect(faltaEnPremio(p)).toBeNull();
    expect(faltaEnPremio({ ...p, fotosRef: ['a'] })).toBe('Faltan fotos');
    expect(faltaEnPremio({ ...p, tipo: 'vivienda' })).toBe('Faltan datos de la vivienda');
    expect(leerSitio('Barrio Niquía, Bello')).toEqual({ barrio: 'Niquía', ciudad: 'Bello' });
  });
});

describe('compra mínima', () => {
  it('nadie queda obligado a pagar más del tope', () => {
    expect(maximoMinimo(8_000, TOPES_MINIMA)).toBe(12);
    expect(maximoMinimo(500, TOPES_MINIMA)).toBe(100);
    expect(maximoMinimo(80_000, TOPES_MINIMA)).toBe(1);
    expect(opcionesMinimo(12)).toEqual([5, 10]);
    expect(errorMinimo(12, 8_000, TOPES_MINIMA)).toBeNull();
    expect(errorMinimo(13, 8_000, TOPES_MINIMA)).toMatch(/^13 boletos son \$\s104\.000\. Nadie puede quedar obligado/);
    expect(errorMinimo(1, 8_000, TOPES_MINIMA)).toBe('Escribe un número de 2 a 12.');
    expect(errorMinimo(1, 50_000, TOPES_MINIMA)).toBe('Para este boleto solo puede ser 2.');
    expect(tablaMinimos(TOPES_MINIMA).at(-1)).toEqual({ precio: 50_000, hasta: 2 });
  });
});

describe('dónde se vende', () => {
  const medellin = { codigo: '05001', nombre: 'Medellín', departamentoCodigo: '05', departamento: 'Antioquia' };
  const vacia: EleccionLugar = { opcion: null, municipio: null, departamentos: [], municipios: null };
  it('dice qué falta elegir', () => {
    expect(lugarDe(vacia)).toEqual({ falta: 'opcion' });
    expect(lugarDe({ ...vacia, opcion: 'municipio' })).toEqual({ falta: 'municipio' });
    expect(lugarDe({ ...vacia, opcion: 'departamento' })).toEqual({ falta: 'departamento' });
    expect(lugarDe({ ...vacia, opcion: 'departamento', departamentos: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }], municipios: [] })).toEqual({ falta: 'municipios' });
  });
  it('lo guardado se vuelve a abrir igual', () => {
    for (const e of [
      { ...vacia, opcion: 'pais' as const },
      { ...vacia, opcion: 'municipio' as const, municipio: medellin },
      { ...vacia, opcion: 'departamento' as const, departamentos: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }] },
      { ...vacia, opcion: 'departamento' as const, departamentos: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }], municipios: [medellin, { ...medellin, codigo: '05266', nombre: 'Envigado' }] },
    ]) {
      const r = lugarDe(e);
      expect('lugar' in r && eleccionDe(r.lugar)).toEqual(e);
    }
  });
});
