import { describe, expect, it } from 'vitest';
import type { Operaciones } from './contrato';
import { controlDe } from './control';

type Api = Operaciones['GET /cuenta/control']['salida'];
const PLAZO = { plazo: '6_meses', nombre: '6 meses', hasta: '2027-06-23T00:00:00-05:00', minimo_hasta: '2027-06-23T00:00:00-05:00', texto: 'Hasta el 23/06/2027' };
const base = {
  estado: 'libre',
  moneda: 'MXN',
  gastado: { dia: 0, semana: 500, mes: 900 },
  ultimo_mes: 1200,
  en_reserva: 100,
  mes: { boletos: 3, rifas: 2 },
  limites: [
    { periodo: 'mes', moneda: 'MXN', valor: 1500, lleva: 900, en_reserva: 100, queda: 500, porcentaje: 67, renueva_en: '2027-01-01T05:00:00Z', desde: '2026-12-01T05:00:00Z', obligatorio_hasta: null, cambio: { quitar: true, valor: null, confirmar_desde: '2026-12-30T05:00:00Z', confirmar_hasta: '2027-01-06T05:00:00Z', se_puede_confirmar: false } },
    { periodo: 'dia', moneda: 'MXN', valor: 250, lleva: 0, en_reserva: 100, queda: 150, porcentaje: 40, renueva_en: '2026-12-27T05:00:00Z', desde: '2026-12-01T05:00:00Z', obligatorio_hasta: '2027-03-01T05:00:00Z', cambio: null },
  ],
  falta_en_esta_moneda: false,
  pausa: null,
  autoexclusion: null,
  opciones: { botones: { dia: [250], semana: [500], mes: [1500] }, botones_volver: [150], pausas: [{ horas: 24, nombre: '24 horas', hasta: '2026-12-27T05:00:00Z' }], autoexclusion: [PLAZO, { ...PLAZO, plazo: 'sin_fecha', nombre: 'Sin fecha', hasta: null }], espera_subir_dias: 7, confirmar_dias: 7, espera_volver_dias: 7, limite_volver_meses: 3 },
  preguntar_limite: null,
  linea_ayuda: '800 911 2000',
  por_sortear: 4,
} as unknown as Api;

describe('«Tu control» del servidor', () => {
  it('conserva la moneda y la línea del país y ordena del día al mes', () => {
    const c = controlDe(base);
    expect(c).toMatchObject({ moneda: 'MXN', lineaAyuda: '800 911 2000', ultimoMes: 1200, enReserva: 100, porSortear: 4, faltaEnEstaMoneda: false });
    expect(c.limites.map((l) => l.periodo)).toEqual(['dia', 'mes']);
    expect(c.limites[0]).toMatchObject({ obligatorioHasta: expect.any(String), queda: 150 });
    expect(c.limites[1]!.cambio).toMatchObject({ quitar: true, sePuedeConfirmar: false });
    expect(c.limites[1]!.cambio).not.toHaveProperty('valor');
  });
  it('lo que no viene no se inventa', () => {
    const c = controlDe(base);
    for (const k of ['pausa', 'autoexclusion', 'preguntarLimite']) expect(c).not.toHaveProperty(k);
    expect(c.opciones.plazos[1]).not.toHaveProperty('hasta');
  });
  it('trae la autoexclusión con su regreso en espera', () => {
    const c = controlDe({
      ...base,
      estado: 'autoexclusion',
      autoexclusion: { codigo: 'CLV-AE-00031', plazo: '6_meses', desde: '2026-06-23T05:00:00Z', hasta: '2026-12-23T05:00:00Z', dias_restantes: 0, cumplida: true, puede_pedir_volver: false, volver_desde: '2026-12-23T05:00:00Z', regreso: { confirmar_desde: '2026-12-30T05:00:00Z', confirmar_hasta: '2027-01-06T05:00:00Z', se_puede_confirmar: false, periodo: 'mes', limite: 150, moneda: 'MXN' } },
    } as unknown as Api);
    expect(c.autoexclusion).toMatchObject({ codigo: 'CLV-AE-00031', diasRestantes: 0, cumplida: true, regreso: { limite: 150, moneda: 'MXN', periodo: 'mes' } });
  });
});
