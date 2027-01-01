import type { RifaPasada } from '@clover/datos-rifadores';
import { describe, expect, it } from 'vitest';
import { falta, tituloRegalo } from '../../regalos/celular/logica';
import { quedan } from './entrega-combo';
import { ajustarTrazos, firmaSirve, recuadro } from './firma';
import { porAnio, reputacionDe } from './historial';
import { detalleDocumento } from './historial-documentos';
import { cuandoSale, gruposApp } from './liquidacion';
import { aPasosApp } from './marco-rifa';
import { estadoMinima } from './panel';
import { formatearCuenta, textoUltimas } from './sorteo';

const liso = (t: string) => t.replace(/\u00a0/g, ' ');

describe('la firma con el dedo', () => {
  it('un toque o una rayita no cuentan como firma', () => {
    expect(firmaSirve([])).toBe(false);
    expect(firmaSirve(['M10 10', 'M10 10 L30 10'])).toBe(false);
    expect(firmaSirve(['M10 10 L50 10', 'M10 20 L50 20'])).toBe(true);
  });
  it('se acomoda al papel del servidor sin deformarse y sin salirse', () => {
    const [trazo = ''] = ajustarTrazos(['M0 0 L100 50']);
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = (trazo.match(/[\d.]+/g) ?? []).map(Number);
    expect((x2 - x1) / (y2 - y1)).toBeCloseTo(2);
    expect(Math.min(x1, y1)).toBeGreaterThanOrEqual(20);
    expect(x2).toBeLessThanOrEqual(556);
    expect(y2).toBeLessThanOrEqual(200);
  });
  it('sin trazos, el recuadro no se rompe', () => expect(recuadro([])).toBe('0 0 1 1'));
});

describe('los plazos', () => {
  it('dice cuánto queda, también el último día y cuando ya pasó', () => {
    expect(['2027-03-02', '2027-03-01', '2027-02-28', '2027-02-27'].map((v) => quedan('2027-02-28', v))).toEqual(['quedan 2 días', 'queda 1 día', 'vence hoy', 'venció']);
  });
  it('el pago que sale solo dice hoy, mañana o la fecha, en hora de Colombia', () => {
    const ahora = Date.parse('2027-01-15T22:00:00-05:00');
    expect(cuandoSale('2027-01-15T23:30:00-05:00', ahora)).toBe('Te enviamos hoy');
    expect(cuandoSale('2027-01-16T08:00:00-05:00', ahora)).toBe('Te enviamos mañana');
    expect(cuandoSale('2027-01-18T08:00:00-05:00', ahora)).toBe('Te enviamos el 18/01/2027');
  });
  it('la cuenta regresiva se vacía al llegar a cero', () => {
    expect([46 * 86_400 + 37_140, 86_400, 10_080, 0, -5].map(formatearCuenta)).toEqual(['46 días 10:19:00', '1 día 00:00:00', '02:48:00', '', '']);
  });
  it('lo que falta para un regalo no mezcla días con minutos', () => {
    const ahora = '2027-01-01T10:00:00-05:00';
    expect(['2027-01-05T18:05:00-05:00', '2027-01-01T11:05:00-05:00', '2027-01-01T10:00:20-05:00'].map((h) => falta(h, ahora))).toEqual(['4 días 8 horas', '1 hora 5 minutos', 'Menos de 1 minuto']);
  });
});

describe('textos del panel, el sorteo y los regalos', () => {
  it('la compra mínima avisa cuando quedan menos boletos que el mínimo', () => {
    expect([estadoMinima(undefined, 9), estadoMinima({ cantidad: 1 }, 9), estadoMinima({ cantidad: 5 }, 9), estadoMinima({ cantidad: 5 }, 3), estadoMinima({ cantidad: 5 }, 0)]).toEqual([null, 'sin mínimo', 'desde 5', 'últimos 3', 'desde 5']);
  });
  it('con una sola cifra va en singular', () => {
    expect(textoUltimas('7')).toBe('Cuenta la última cifra: 7.');
    expect(textoUltimas('0427')).toContain('cifras: 0427.');
  });
  it('el nombre del regalo cuenta los premios', () => {
    expect([tituloRegalo('bono', 1, 100_000, ''), tituloRegalo('bono', 2, 0, ''), tituloRegalo('producto', 3, 0, 'Casco'), tituloRegalo('producto', 1, 0, ' casco ')].map(liso)).toEqual(['1 bono de $ 100.000', '2 bonos de compra', '3 × Casco', 'Casco']);
  });
  it('una fecha va en el renglón de la fecha y lo demás como texto', () => {
    expect(aPasosApp([{ titulo: 'A', detalle: '02/10/2026', estado: 'hecho' }, { titulo: 'B', detalle: 'Cuando corrijas', estado: 'pendiente' }])).toEqual([
      { titulo: 'A', estado: 'hecho', fecha: '02/10/2026' },
      { titulo: 'B', estado: 'pendiente', texto: 'Cuando corrijas' },
    ]);
  });
});

describe('historial y liquidación', () => {
  it('cuenta las rifas por año, del más nuevo al más viejo', () => {
    expect(porAnio(['2025-05-01', '2026-01-01', '2026-02-01', ''].map((fechaSorteo) => ({ fechaSorteo }) as RifaPasada))).toEqual([{ anio: '2026', cuantas: 2 }, { anio: '2025', cuantas: 1 }]);
  });
  it('sin seguidores conocidos muestra los premios entregados, no un cero inventado', () => {
    const base = { rifasRealizadas: 12, premiosEntregados: 11 } as Parameters<typeof reputacionDe>[0];
    expect(reputacionDe({ ...base, seguidores: null }).map((x) => x.rotulo)).toEqual(['Rifas realizadas', 'Premios entregados']);
    expect(reputacionDe({ ...base, seguidores: 3400 })[1]).toEqual({ rotulo: 'Seguidores', valor: '3.400' });
  });
  it('un documento no repite cuándo vence', () => {
    expect(detalleDocumento({ detalle: 'Vence el 02/01/2027', fecha: '2026-01-02', vence: '2027-01-02' })).toBe('Vence el 02/01/2027');
    expect(detalleDocumento({ detalle: '', fecha: '2026-01-02', vence: '2027-01-02' })).toBe('Actualizado 02/01/2026 · Vence 02/01/2027');
  });
  it('ordenar los grupos de la cuenta no cambia ningún valor', () => {
    const grupos = [{ titulo: 'Comisión de Clover', neto: -8, filas: [{ concepto: 'Comisión', valor: -8 }] }, { titulo: 'Ventas', neto: 100, filas: [{ concepto: 'Boletos vendidos', valor: 100 }] }] as unknown as Parameters<typeof gruposApp>[0];
    const r = gruposApp(grupos);
    expect(r.map((g) => g.neto).sort()).toEqual(grupos.map((g) => g.neto).sort());
    expect(r.flatMap((g) => g.filas.map((f) => f.valor)).sort()).toEqual([-8, 100].sort());
  });
});
