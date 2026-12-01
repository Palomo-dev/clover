import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo } from './repositorio-ejemplo';

describe('repositorio de ejemplo', () => {
  it('inicio con la rifa en venta, ventas de hoy y cupo', async () => {
    const repo = crearRepositorioEjemplo();
    const inicio = await repo.obtenerInicio();
    expect(inicio.rifasActivas.map((r) => r.titulo)).toEqual(['Moto Yamaha MT-03 2027']);
    expect(inicio.ventasHoy).toEqual({ boletos: 38, recaudo: 3_040_000 });
    expect(inicio.cupo).toEqual({ mes: 'noviembre', usadas: 1, maximo: 2 });
    expect(inicio.mensajesSinLeer).toBe(8);
  });

  it('ventas de la moto: 640 vendidos y $ 51.200.000', async () => {
    const v = await crearRepositorioEjemplo().obtenerVentas('RF-00142');
    expect(v).toMatchObject({ vendidos: 640, reservados: 18, disponibles: 342, recaudo: 51_200_000, compradoresDistintos: 412 });
  });

  it('el chat oculta el teléfono al enviar', async () => {
    const repo = crearRepositorioEjemplo();
    const m = await repo.enviarMensaje('CV-laura', 'Llámame al 3001234567');
    expect(m.texto).toBe('Llámame al ••••');
    expect(m.avisos).toEqual(['telefono']);
  });

  it('sin cupo no deja enviar a revisión', async () => {
    const repo = crearRepositorioEjemplo({ sinCupo: true });
    await repo.guardarBorrador({ id: 'BR-1', paso: 6, premio: { nombre: 'Moto' }, evidencias: [], actualizado: '' });
    await expect(repo.pagarYEnviar('BR-1')).rejects.toMatchObject({ codigo: 'sin-cupo' });
  });

  it('pagar y enviar crea la rifa en revisión con pago simulado', async () => {
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({ id: 'BR-2', paso: 6, premio: { nombre: 'Moto Yamaha MT-03 2027', valor: 32_000_000 }, boletos: 1000, precio: 80_000, loteria: 'medellin', fechaSorteo: '2027-01-15', evidencias: [], actualizado: '' });
    const { rifa, pago } = await repo.pagarYEnviar('BR-2');
    expect(rifa.estado).toBe('En revisión');
    expect(pago.simulado).toBe(true);
    expect(await repo.obtenerBorrador()).toBeNull();
  });

  it('las respuestas públicas no se publican con teléfono', async () => {
    const repo = crearRepositorioEjemplo();
    await expect(repo.responderPregunta('PR-1', 'Llama al 300 123 4567')).rejects.toMatchObject({ codigo: 'invalido' });
  });

  it('rifa de 100.000: por bloques, buscar un número y resultado con serie', async () => {
    const repo = crearRepositorioEjemplo();
    expect((await repo.listarRifas()).map((r) => r.id)).toEqual(['RF-00142']);
    expect((await crearRepositorioEjemplo({ ensayo: true }).listarRifas()).map((r) => r.id)).toEqual(['RF-00142', 'RF-00150']);
    const bloques = await repo.obtenerBloques('RF-00150');
    expect(bloques).toHaveLength(10);
    expect(bloques[0]).toMatchObject({ desde: 0, hasta: 9999 });
    expect(bloques.reduce((s, b) => s + b.vendidos, 0)).toBe(41_250);
    expect(bloques.reduce((s, b) => s + b.reservados, 0)).toBe(120);
    const tramo = await repo.obtenerMapa('RF-00150', { desde: 35_400, hasta: 35_499 });
    expect(tramo).toMatchObject({ total: 100_000, desde: 35_400 });
    expect(tramo.estados).toHaveLength(100);
    expect(await repo.obtenerNumero('RF-00150', 35_427)).toEqual({ numero: 35_427, estado: 'Vendido', comprador: 'laura.r' });
    await expect(repo.obtenerNumero('RF-00150', 100_000)).rejects.toMatchObject({ codigo: 'invalido' });
    expect((await repo.obtenerResultado('RF-00150'))?.seriePremioMayor).toBe('123');
  });

  it('cada llamada devuelve una copia', async () => {
    const repo = crearRepositorioEjemplo();
    const a = await repo.obtenerRifa('RF-00142');
    a.titulo = 'cambiado';
    expect((await repo.obtenerRifa('RF-00142')).titulo).toBe('Moto Yamaha MT-03 2027');
  });
});
