/** Transparencia del sorteo (diseno/sorteo): TR1 tipo de sorteo, TR2 día del sorteo, TR3 sello de los boletos. */
import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo } from './ejemplo/repositorio-ejemplo';
import { REGLAS } from './ejemplo/datos';
import { DIA_SORTEO_GANADOR, DIA_SORTEO_SIN_VENDER, RIFA_TRACER, SELLO_MOTO, SELLO_MOTO_DEMORADOS } from './ejemplo/transparencia';
import { tiposPermitidos } from './transparencia';

describe('TR1 · tipo de sorteo', () => {
  it('la lotería sigue para rifas de hasta 10.000 boletos; el número aleatorio la acompaña en todos los tamaños', () => {
    expect(tiposPermitidos(100)).toEqual(['loteria', 'aleatorio']);
    expect(tiposPermitidos(10_000)).toEqual(['loteria', 'aleatorio']);
    expect(tiposPermitidos(100_000)).toEqual(['aleatorio']);
  });
  it('el costo del sorteo con número aleatorio no está decidido: no viene', () => {
    expect(REGLAS.sorteoAleatorio?.disponible).toBe(true);
    expect(REGLAS.sorteoAleatorio?.costo).toBeUndefined();
  });
});

describe('TR2 · día del sorteo (variante A: transmite Clover)', () => {
  it('la rifa de ejemplo del diseño: Yamaha Tracer 9 GT 2027, 100.000 boletos, 05/02/2027 a las 20:00', async () => {
    const repo = crearRepositorioEjemplo();
    const r = await repo.obtenerRifa('RF-00231');
    expect([r.titulo, r.boletos, r.precio, r.premio.valor, r.tipoSorteo, r.fechaSorteo, r.horaSorteo, r.cierreVentas]).toEqual([
      'Yamaha Tracer 9 GT 2027', 100_000, 2_000, 82_000_000, 'aleatorio', '2027-02-05', '20:00', '2027-02-04T23:00:00-05:00',
    ]);
    // El premio cumple el mínimo de lo emitido.
    expect(r.premio.valor).toBeGreaterThanOrEqual((REGLAS.porcentajes.premioMinimo.valor / 100) * r.boletos * r.precio);
    const d = await repo.obtenerDiaSorteo('RF-00231');
    expect(d?.estado).toBe('preparacion');
    expect(d?.conduce).toBe('clover');
    expect(d?.preparacion.map((p) => p.titulo)).toEqual(['Ventas cerradas', 'Boletería reportada a la autoridad', 'Lista de vendidos sellada', 'Prueba de transmisión', 'Sorteo en vivo']);
    expect(await repo.obtenerDiaSorteo(RIFA_TRACER.id === 'RF-00142' ? 'x' : 'RF-00142')).toBeNull();
  });
  it('con ganador vendido y sin vender (próximo a reprogramar)', () => {
    expect(DIA_SORTEO_GANADOR.resultado).toMatchObject({ numero: '31508', vendido: true, ganador: { nombre: 'Ana P.', ciudad: 'Bucaramanga' } });
    expect(DIA_SORTEO_SIN_VENDER.resultado).toMatchObject({ numero: '86203', vendido: false });
    expect(DIA_SORTEO_SIN_VENDER.reprogramacion).toMatchObject({ fechaPropuesta: '2027-02-12', horaPropuesta: '20:00', boletosQueSiguen: 71_904 });
  });
  it('pedir reprogramación queda enviada con la fecha propuesta', async () => {
    const repo = crearRepositorioEjemplo();
    const d = await repo.pedirReprogramacion('RF-00231', { fecha: '2027-02-19', hora: '19:00' });
    expect(d.estado).toBe('sin_vender');
    expect(d.reprogramacion).toMatchObject({ fechaPropuesta: '2027-02-19', horaPropuesta: '19:00' });
    expect(d.reprogramacion?.enviada).toMatch(/-05:00$/);
    expect((await repo.obtenerDiaSorteo('RF-00231'))?.reprogramacion?.enviada).toBeTruthy();
  });
});

describe('TR3 · sello de los boletos', () => {
  it('normal: 640 vendidos, 634 sellados, 6 sellando; con demorados: 2 con su intento', async () => {
    const s = await crearRepositorioEjemplo().obtenerSello('RF-00142');
    expect(s).toEqual(SELLO_MOTO);
    expect(s && s.sellados + s.sellando + s.demorados).toBe(640);
    expect(SELLO_MOTO_DEMORADOS.sellados + SELLO_MOTO_DEMORADOS.sellando + SELLO_MOTO_DEMORADOS.demorados).toBe(640);
    expect(SELLO_MOTO_DEMORADOS.listaDemorados.map((d) => [d.numero, d.intento, d.intentos])).toEqual([['0611', 3, 6], ['0612', 3, 6]]);
  });
  it('el reporte de sellos en CSV trae una fila por boleto vendido', async () => {
    const csv = await crearRepositorioEjemplo().reporteSellos('RF-00142');
    const filas = csv.trim().split('\n');
    expect(filas[0]).toBe('numero,huella,estado,registro,fecha');
    expect(filas).toHaveLength(641);
    expect(filas.filter((f) => f.includes(',sellado,'))).toHaveLength(634);
  });
});
