/** Lógica de regalos, pagos y avisos: sin pantallas. */
import { describe, expect, it } from 'vitest';
import type { AvisoRecibido, DetalleRegalo, Entrega, GanadorRegalo, Liquidacion } from '@clover/datos-rifadores';
import { haceCuanto, rutaDeAviso } from './marco/avisos';
import { faltaEnEntrega } from './f4/inicio-datos';
import { filaDePago, unAnoAntes } from './pagos/datos';
import { rangosDeExtracto } from './pagos/pagos';
import { enLista, etiquetaDe, falta, filaDe, textoCanal, tituloRegalo, vistaDe } from './regalos/logica';

const AHORA = '2026-12-25T10:00:00-05:00';

const gana = (estado: GanadorRegalo['estado'], extra: Partial<GanadorRegalo> = {}): GanadorRegalo => ({
  id: estado,
  alias: 'laura.r',
  puesto: 1,
  suplente: false,
  estado,
  elegido: '2026-12-25T09:00:00-05:00',
  avisos: 0,
  pruebas: [],
  puede: { verDatos: false, subirPrueba: false, responder: false },
  ...extra,
});
const ronda = (ganadores: GanadorRegalo[], extra: Partial<DetalleRegalo> = {}): DetalleRegalo => ({
  codigo: 'RG-1',
  nombre: '2 bonos de $ 100.000',
  tipo: 'bono',
  que: '2 bonos de $ 100.000',
  valor: 100_000,
  cantidad: 2,
  total: 200_000,
  estado: 'entregando',
  estadoTexto: 'Por entregar',
  elegirEn: '2026-12-25T18:00:00-05:00',
  participan: 300,
  conPrueba: true,
  puede: { cambiarFecha: false, elegirAhora: false, cancelar: false },
  ganadores,
  ...extra,
});

describe('regalos', () => {
  it('lo más urgente manda: lo atrasado, luego lo que no llegó, luego quien no responde', () => {
    const callado = gana('por_datos', { avisos: 3 });
    expect(vistaDe(ronda([callado, gana('en_revision'), gana('atrasado')]))).toBe('vencido');
    expect(vistaDe(ronda([callado, gana('en_revision')]))).toBe('reclamo');
    expect(vistaDe(ronda([callado, gana('enviado')]))).toBe('sin-datos');
    expect(vistaDe(ronda([]))).toBe('eligiendo');
  });

  it('quien dejó pasar el plazo no cuenta entre los entregados', () => {
    expect(etiquetaDe(ronda([gana('vencido'), gana('cumplido'), gana('por_entregar')])).texto).toBe('1 de 2 entregados');
  });

  it('solo se ofrece entregar cuando ya hay datos', () => {
    expect(filaDe(gana('por_datos'), AHORA).accion).toBe('recordar');
    expect(filaDe(gana('por_entregar'), AHORA).accion).toBe('entregar');
    expect(filaDe(gana('por_datos', { avisos: 3 }), AHORA)).toMatchObject({ estado: 'Sin respuesta', accion: 'escribir' });
  });

  it('dice cuánto falta y arma los textos', () => {
    expect(falta('2026-12-27T18:30:00-05:00', AHORA)).toBe('2 días 8 h');
    expect(falta(AHORA, AHORA)).toBe('Menos de 1 min');
    expect(tituloRegalo('producto', 3, 0, 'Casco')).toBe('3 × Casco');
    expect(tituloRegalo('bono', 2, 100_000, '')).toBe('2 bonos de compra de $\u00a0100.000');
    // Mientras falten datos, la vista previa muestra una frase completa.
    expect(tituloRegalo('bono', 1, 0, '')).toBe('1 bono de compra');
    expect(tituloRegalo('producto', 3, 0, ' ')).toBe('3 productos');
    expect(enLista(['Laura', 'Kike', 'Ana', 'Luz'])).toBe('Laura, Kike y 2 más');
    expect(textoCanal(ronda([gana('cumplido'), gana('vencido', { alias: 'otro' })]))).not.toContain('otro');
  });
});

const liq = (extra: Partial<Liquidacion> = {}): Liquidacion => ({
  rifaId: 'RF-1',
  ventas: 1_000_000,
  pasarela: 29_000,
  derechosAjustados: 0,
  devolucionDerechos: 0,
  comisionAjustada: 0,
  devolucionComision: 0,
  desembolso: 971_000,
  adelanto: 0,
  dobleAprobacion: false,
  cuentaTerminaEn: '4321',
  linea: [{ estado: 'Transferido', fecha: '2026-11-18' }],
  ...extra,
});
const rifa = { id: 'RF-1', titulo: 'Moto', fechaSorteo: '2026-12-25', ventas: 1_000_000 };

describe('pagos', () => {
  it('una rifa que aún no vende no sale en la lista', () => {
    expect(filaDePago({ ...rifa, estado: 'Borrador' }, null, '2026-12-25')).toBeNull();
    expect(filaDePago({ ...rifa, estado: 'En venta' }, null, '2026-12-25')).toMatchObject({ va: 'Guardada', guardada: true });
  });

  it('lo que el banco devolvió se dice con su motivo y sigue guardado', () => {
    const f = filaDePago({ ...rifa, estado: 'Premio entregado' }, liq({ devuelto: { motivo: 'El número de cuenta no existe' } }), '2026-12-25');
    expect(f).toMatchObject({ falla: true, guardada: true, detalle: 'El número de cuenta no existe' });
  });

  it('con el premio entregado y sin liquidación todavía no pide entregar otra vez', () => {
    expect(filaDePago({ ...rifa, estado: 'Premio entregado' }, null, '2026-12-25')).toMatchObject({ va: 'En revisión', guardada: true, boton: { texto: 'Ver' } });
    expect(filaDePago({ ...rifa, estado: 'Ganador no vendido' }, null, '2026-12-25')).toMatchObject({ situacion: 'Ganador no vendido', va: 'Guardada', boton: { href: '/rifas/RF-1/sorteo' } });
  });

  it('el plazo del pago es el del servidor', () => {
    const aprobada = liq({ linea: [{ estado: 'Aprobado', fecha: '2026-12-24' }] });
    expect(filaDePago({ ...rifa, estado: 'Premio entregado' }, aprobada, '2026-12-25', 3)?.detalle).toBe('Llega en máximo 3 días hábiles');
    expect(filaDePago({ ...rifa, estado: 'Premio entregado' }, aprobada, '2026-12-25')?.detalle).toBe('Llega en 1 día hábil');
  });

  it('las cifras de Pagos cubren los últimos 12 meses, también en enero', () => {
    expect(unAnoAntes('2027-01-09')).toBe('2026-01-09');
  });

  it('en enero, el mes anterior es diciembre del otro año', () => {
    expect(rangosDeExtracto('2027-01-09')).toEqual([
      { nombre: 'Enero', desde: '2027-01-01', hasta: '2027-01-09' },
      { nombre: 'Diciembre', desde: '2026-12-01', hasta: '2026-12-31' },
      { nombre: 'Todo 2027', desde: '2027-01-01', hasta: '2027-01-09' },
    ]);
  });
});

describe('lo que falta en una entrega', () => {
  const e = (x: Partial<Entrega>): Entrega => ({ rifaId: 'RF-1', estado: 'Por coordinar', vence: '2027-02-28T23:59:00-05:00', ...x });
  const combo = (...estados: string[]) => e({ combo: { total: estados.length, entregados: 0, texto: '', premios: estados.map((estado, i) => ({ id: String(i), estado, vence: '2027-02-28T23:59:00-05:00' })) } as unknown as Entrega['combo'] });

  it('con el acta en revisión no hay nada que hacer', () => {
    expect(faltaEnEntrega(e({ estado: 'Pendiente de validación' }), '2027-02-06')).toBe('nada');
    expect(faltaEnEntrega(combo('acta_en_revision', 'validada'), '2027-02-06')).toBe('nada');
  });
  it('en un combo manda el premio que más frena', () => {
    expect(faltaEnEntrega(combo('acta_en_revision', 'por_corregir'), '2027-02-06')).toBe('corregir');
    expect(faltaEnEntrega(combo('cita_acordada', 'por_coordinar'), '2027-02-06')).toBe('coordinar');
    expect(faltaEnEntrega(combo('cita_acordada', 'validada'), '2027-02-06')).toBe('acta');
  });
  it('pasado el plazo dice que está atrasada, y no después de registrar el acta', () => {
    expect(faltaEnEntrega(e({}), '2027-02-28')).toBe('coordinar');
    expect(faltaEnEntrega(e({}), '2027-03-02')).toBe('atrasada');
    expect(faltaEnEntrega(combo('acta_en_revision', 'cita_acordada'), '2027-03-02')).toBe('atrasada');
    expect(faltaEnEntrega(e({ estado: 'Pendiente de validación' }), '2027-03-02')).toBe('nada');
  });
});

describe('avisos', () => {
  const ahora = Date.parse(AHORA);
  it('dice hace cuánto, en hora de Bogotá', () => {
    expect(haceCuanto('2026-12-25T09:57:00-05:00', ahora)).toBe('hace 3 min');
    expect(haceCuanto('2026-12-25T00:10:00-05:00', ahora)).toBe('Hoy, 00:10');
    expect(haceCuanto('2026-12-24T23:50:00-05:00', ahora)).toBe('Ayer');
    expect(haceCuanto('2026-12-20T08:00:00-05:00', ahora)).toBe('20/12/2026');
  });

  it('nunca lleva a una dirección de afuera', () => {
    const a = (ruta: string, pantalla = 'rifa', datos: Record<string, string> = {}) => rutaDeAviso({ enlace: { pantalla, ruta, datos } } as unknown as AvisoRecibido);
    expect(a('/rifas/RF-1')).toBe('/rifas/RF-1');
    expect(a('//otro.sitio')).toBeNull();
    expect(a('/\\\\otro.sitio')).toBeNull();
    expect(a('https://otro.sitio')).toBeNull();
    expect(a('/x', 'reclamo', { reclamo: 'SP-1' })).toBe('/historial?vista=caso&caso=SP-1');
  });
});
