/** Lo que el servidor sumó al respaldo y al resultado: fechas de los pasos, premio aceptado, cierre y número sin vender. */
import { describe, expect, it } from 'vitest';
import { pasosDelCaso } from '../logica/compra-y-entrega';
import type * as C from './contrato';
import { resultadoDe } from './mapeo';
import { respaldoPremioDe, respaldoPublicoDe } from './mapeo-respaldo';

const PASO_EN = '2026-12-26T09:05:00-05:00';
const premio = (caso: Record<string, unknown>) =>
  respaldoPremioDe({
    rifa_codigo: 'RF-00195',
    premio: 'Nevera',
    caso: { codigo: 'CR-00001', estado: 'compra_aprobada', motivo: 'no_entregado', pedido_en: '2026-12-25T10:00:00-05:00', ...caso },
  });

describe('API · respaldo', () => {
  it('trae la fecha de cada paso hecho y ninguna en los que faltan', () => {
    const { caso } = premio({
      pasos: [
        { clave: 'pediste', texto: 'Pediste el respaldo', hecho: true, en: '2026-12-25T10:00:00-05:00' },
        { clave: 'rifador', texto: 'Llamamos al rifador', hecho: true, en: PASO_EN },
        { clave: 'premio', texto: 'Conseguimos el premio', hecho: false, en: null },
      ],
    });
    expect(caso?.pasos.map((p) => p.en)).toEqual(['2026-12-25T10:00:00-05:00', PASO_EN, undefined]);
    const pasos = pasosDelCaso(caso!);
    expect(pasos[1]).toMatchObject({ estado: 'hecho', texto: expect.stringContaining('26/12/2026') });
    expect(pasos[2]).toMatchObject({ estado: 'actual' });
    expect(pasos[2]).not.toHaveProperty('texto');
  });

  it('distingue el premio que se propone del que ya se aceptó', () => {
    const equivalente = { descripcion: 'Nevera LG 420 L', valor: 3_100_000, por_que: 'La otra ya no se vende' };
    expect(premio({ propuesta: null, equivalente_aceptado: equivalente }).caso).toMatchObject({
      equivalenteAceptado: { descripcion: 'Nevera LG 420 L', valor: 3_100_000, porQue: 'La otra ya no se vende' },
    });
    expect(premio({ propuesta: null, equivalente_aceptado: equivalente }).caso).not.toHaveProperty('propuesta');
    expect(premio({ propuesta: equivalente, equivalente_aceptado: null }).caso).not.toHaveProperty('equivalenteAceptado');
  });

  it('el respaldo público dice cuándo se cerró, solo si se cerró', () => {
    expect(respaldoPublicoDe({ codigo: 'RC-00198', estado: 'cerrado', cerrado_en: PASO_EN }).cerradoEn).toBe(PASO_EN);
    expect(respaldoPublicoDe({ codigo: 'RC-00142', estado: 'activo', cerrado_en: null })).not.toHaveProperty('cerradoEn');
  });
});

describe('API · resultado con un número sin vender', () => {
  const base = {
    rifa_codigo: 'RF-00151',
    estado: 'confirmado',
    fecha_sorteo: '2026-12-02T23:00:00-05:00',
    confirmado_en: '2026-12-02T23:40:00-05:00',
    loteria: 'Lotería de Manizales',
    numero_premio_mayor: '5491',
    numero_ganador: '0091',
    boletos_vendidos: 88,
    fuentes: [],
    ganador_vendido: false,
    nuevo_sorteo: null,
  } as unknown as C.ResultadoPublico;

  it('lo marca y trae la nueva fecha si ya la hay', () => {
    expect(resultadoDe(base)?.sinVender).toEqual({});
    const nuevo = { id: 'x', intento: 2, loteria: 'Lotería de Manizales', fecha_sorteo: '2026-12-09T23:00:00-05:00' };
    expect(resultadoDe({ ...base, nuevo_sorteo: nuevo })?.sinVender).toEqual({ nuevaFecha: '2026-12-09T23:00:00-05:00' });
  });

  it('con número al azar no hay premio mayor: van las cifras que dieron el boleto', () => {
    const r = resultadoDe({ ...base, loteria: 'Número aleatorio', numero_premio_mayor: null, cifras_ganadoras: '34', numero_ganador: '0034', ganador_vendido: true });
    expect(r).toMatchObject({ loteria: '', premioMayor: '34', numeroGanador: '0034' });
  });

  it.each([true, null])('con ganador_vendido %s no lo marca', (vendido) => {
    expect(resultadoDe({ ...base, ganador_vendido: vendido })).not.toHaveProperty('sinVender');
  });
});
