import { describe, expect, it } from 'vitest';
import { REGLAS } from './ejemplo/datos';
import { formatearPesos } from './formato';
import { aplicarPorcentaje, avisoPremioMinimo, calcularEscenario, simular, type EntradaSimulador } from './simulador';
import type { Porcentajes } from './tipos';

const moto: EntradaSimulador = { boletos: 1000, precio: 80_000, valorPremio: 32_000_000, porcentajes: REGLAS.porcentajes };

describe('simulador · rifa de la moto (diseno/rifa/COMUN.md)', () => {
  const r = simular(moto);

  it('total emitido y premio mínimo del 30 %', () => {
    expect(r.totalEmitido).toBe(80_000_000);
    expect(r.premioMinimo).toBe(24_000_000);
    expect(r.cumplePremioMinimo).toBe(true);
    expect(r.faltaAlPremio).toBe(0);
  });

  it('paga por adelantado $ 18.240.000 = derechos + comisión + póliza', () => {
    expect(r.adelanto).toEqual({ derechos: 11_200_000, comision: 6_400_000, poliza: 640_000, total: 18_240_000 });
    expect(formatearPesos(r.adelanto.total)).toBe('$\u00a018.240.000');
  });

  it('con póliza propia el adelanto es $ 17.600.000', () => {
    expect(simular({ ...moto, polizaPropia: true }).adelanto.total).toBe(17_600_000);
  });

  it('si vende todo: le quedan $ 59.440.000 y gana $ 27.440.000', () => {
    const e = r.siVendeTodo;
    expect(e.vendidos).toBe(1000);
    expect(e.pasarela).toBe(2_320_000);
    expect(e.devolucionDerechos).toBe(0);
    expect(e.devolucionComision).toBe(0);
    expect(e.desembolso).toBe(77_680_000);
    expect(e.teQuedan).toBe(59_440_000);
    expect(e.ganancia).toBe(27_440_000);
  });

  it('si vende el 60 %: le quedan $ 35.408.000 y gana $ 3.408.000', () => {
    const e = r.siVende60;
    expect(e.vendidos).toBe(600);
    expect(e.porcentajeVendido).toBe(60);
    expect(e.ventas).toBe(48_000_000);
    expect(e.pasarela).toBe(1_392_000);
    expect(e.derechosAjustados).toBe(6_720_000);
    expect(e.devolucionDerechos).toBe(4_480_000);
    expect(e.comisionAjustada).toBe(3_840_000);
    expect(e.devolucionComision).toBe(2_560_000);
    expect(e.desembolso).toBe(53_648_000);
    expect(e.teQuedan).toBe(35_408_000);
    expect(e.ganancia).toBe(3_408_000);
    // Comprobación de COMUN.md
    expect(48_000_000 - 6_720_000 - 3_840_000 - 1_392_000 - 640_000).toBe(e.teQuedan);
  });

  it('liquidación real con 900 vendidos: desembolso $ 71.672.000 (R17)', () => {
    const e = calcularEscenario(moto, 900);
    expect(e.ventas).toBe(72_000_000);
    expect(e.pasarela).toBe(2_088_000);
    expect(e.devolucionDerechos).toBe(1_120_000);
    expect(e.devolucionComision).toBe(640_000);
    expect(e.desembolso).toBe(71_672_000);
    expect(e.teQuedan).toBe(53_432_000);
    expect(e.ganancia).toBe(21_432_000);
  });
});

describe('aviso del premio mínimo (R8, variante de error)', () => {
  it('a $ 120.000 el premio debe valer $ 36.000.000', () => {
    const r = simular({ ...moto, precio: 120_000 });
    expect(r.cumplePremioMinimo).toBe(false);
    expect(r.premioMinimo).toBe(36_000_000);
    expect(r.faltaAlPremio).toBe(4_000_000);
    expect(avisoPremioMinimo(r, moto.valorPremio, (p) => formatearPesos(p))).toBe(
      'Con este precio, el premio debe valer al menos $\u00a036.000.000. El tuyo vale $\u00a032.000.000. Baja el precio o la cantidad de boletos.',
    );
  });

  it('sin aviso cuando cumple', () => {
    expect(avisoPremioMinimo(simular(moto), moto.valorPremio, (p) => formatearPesos(p))).toBeNull();
  });
});

describe('simulador con 100.000 boletos (tamaño por validar)', () => {
  it('100.000 × $ 2.000 con premio de $ 90.000.000', () => {
    const r = simular({ boletos: 100_000, precio: 2_000, valorPremio: 90_000_000, porcentajes: REGLAS.porcentajes });
    expect(r.totalEmitido).toBe(200_000_000);
    expect(r.premioMinimo).toBe(60_000_000);
    expect(r.cumplePremioMinimo).toBe(true);
    expect(r.adelanto).toEqual({ derechos: 28_000_000, comision: 16_000_000, poliza: 1_800_000, total: 45_800_000 });
    expect(r.siVendeTodo.pasarela).toBe(5_800_000);
    expect(r.siVendeTodo.desembolso).toBe(194_200_000);
    expect(r.siVendeTodo.teQuedan).toBe(148_400_000);
    expect(r.siVende60.vendidos).toBe(60_000);
    expect(r.siVende60.ventas).toBe(120_000_000);
    // 120.000.000 − 3.480.000 + (28.000.000 − 16.800.000) + (16.000.000 − 9.600.000) = 134.120.000
    expect(r.siVende60.desembolso).toBe(134_120_000);
    expect(r.siVende60.teQuedan).toBe(88_320_000);
    expect(r.siVende60.ganancia).toBe(-1_680_000);
  });
});

describe('los porcentajes son parámetros', () => {
  it('cambiar la comisión y la pasarela cambia las cuentas', () => {
    const otros: Porcentajes = {
      ...REGLAS.porcentajes,
      comision: { valor: 5, origen: 'supuesto' },
      pasarela: { valor: 3.5, origen: 'supuesto' },
    };
    const r = simular({ ...moto, porcentajes: otros });
    expect(r.adelanto.comision).toBe(4_000_000);
    expect(r.siVendeTodo.pasarela).toBe(2_800_000);
  });

  it('marca cada porcentaje como ley o supuesto', () => {
    expect(REGLAS.porcentajes.derechos.origen).toBe('ley');
    expect(REGLAS.porcentajes.premioMinimo.origen).toBe('supuesto');
    expect(REGLAS.porcentajes.comision.origen).toBe('supuesto');
    expect(REGLAS.porcentajes.poliza.origen).toBe('supuesto');
    expect(REGLAS.porcentajes.pasarela.origen).toBe('supuesto');
  });

  it('aplica decimales sin errores de coma flotante', () => {
    expect(aplicarPorcentaje(80_000_000, 2.9)).toBe(2_320_000);
    expect(aplicarPorcentaje(72_000_000, 2.9)).toBe(2_088_000);
    expect(aplicarPorcentaje(100, 2.9)).toBe(3);
  });
});
