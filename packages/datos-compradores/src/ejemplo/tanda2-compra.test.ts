/** Combos, compra mínima, lugar, respaldo y código de entrega con los datos de ejemplo. */
import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo, type OpcionesEjemplo } from './index';

const crear = (o: OpcionesEjemplo = {}) => crearRepositorioEjemplo({ rifasNuevas: true, ahora: () => new Date('2026-11-30T10:00:00-05:00'), ...o });
const ids = (l: { id: string }[]) => l.map((r) => r.id);
/** Cali y Medellín, cerca del centro. */
const CALI = { latitud: 3.43, longitud: -76.52 };
const MEDELLIN = { latitud: 6.246, longitud: -75.58 };

describe('combos y compra mínima', () => {
  it('no cambian el catálogo por defecto', async () => {
    const normales = await crearRepositorioEjemplo({ ahora: () => new Date('2026-11-30T10:00:00-05:00') }).rifas({ todas: true });
    expect(normales.some((r) => r.esCombo || r.compraMinima || r.lugar)).toBe(false);
  });

  it('el combo dice sus premios, quién gana y cuándo se entrega cada uno', async () => {
    const repo = crear();
    expect(ids(await repo.rifas({ combos: true })).sort()).toEqual(['combo-apartamento', 'combo-hogar']);
    const { rifa } = await repo.rifa('combo-apartamento');
    expect(rifa.premios?.reduce((t, p) => t + (p.valor ?? 0), 0)).toBe(rifa.valorPremio);
    expect(rifa.premios?.map((p) => p.entregaDias)).toEqual([90, 30, 30]);
  });

  it('exige el mínimo, y si quedan menos boletos los vende sueltos', async () => {
    const repo = crear();
    expect(ids(await repo.rifas({ sinMinimo: true }))).not.toContain('carro-minimo-5');
    const cinco = await repo.alAzar('carro-minimo-5', 5);
    await expect(repo.reservar('carro-minimo-5', cinco.slice(0, 2))).rejects.toMatchObject({ codigo: 'compra_minima', detalle: { minimo: 5, elegidos: 2 } });
    expect((await repo.reservar('carro-minimo-5', cinco)).total).toBe(10_000);
    expect(ids(await repo.rifas({ todas: true }))).not.toContain('carro-minimo-ultimos');
    expect(await repo.alAzar('carro-minimo-ultimos', 3)).toEqual(['08116', '47703', '90251']);
    expect((await repo.reservar('carro-minimo-ultimos', ['08116'])).numeros).toEqual(['08116']);
  });
});

describe('rifas por lugar', () => {
  it('muestra las de la ciudad de Laura, y las de otra ciudad cuando la elige', async () => {
    const repo = crear();
    expect(ids(await repo.rifas())).toContain('nevera-mabe-medellin');
    expect(ids(await repo.rifas())).not.toContain('iphone-17-cali');
    expect(ids(await repo.rifas({ municipio: '76001' }))).toEqual(expect.arrayContaining(['iphone-17-cali', 'honda-cb125f-valle']));
    expect(await repo.lugarCatalogo()).toMatchObject({ lugar: { municipioNombre: 'Medellín', origen: 'registro' }, fuera: 2 });
    expect((await repo.rifa('iphone-17-cali')).rifa.puedeComprarAqui).toBe(false);
  });

  it('sin ciudad solo salen las de todo el país', async () => {
    const repo = crear({ sesionIniciada: false });
    expect((await repo.rifas()).every((r) => !r.lugar || r.lugar.tipo === 'pais')).toBe(true);
    expect((await repo.lugarCatalogo()).lugar).toEqual({ origen: 'desconocido' });
    await expect(repo.reservar('nevera-mabe-medellin', ['100'])).rejects.toMatchObject({ codigo: 'lugar_desconocido' });
  });

  it('al comprar cuenta dónde está el dispositivo, no el registro', async () => {
    const repo = crear();
    const [n = ''] = await repo.alAzar('iphone-17-cali', 1);
    await expect(repo.reservar('iphone-17-cali', [n])).rejects.toMatchObject({ codigo: 'fuera_de_lugar' });
    const r = await repo.reservar('iphone-17-cali', [n], { ubicacion: CALI });
    await expect(repo.pagar(r.id, 'pse', { ubicacion: MEDELLIN })).rejects.toMatchObject({ codigo: 'fuera_de_lugar', detalle: { tuLugar: { municipioNombre: 'Medellín' } } });
    expect((await repo.pagar(r.id, 'pse', { ubicacion: CALI })).estado).toBe('aprobado');
  });
});

describe('entrega de un combo y código de entrega', () => {
  it('cada premio va por su lado, y al recibir el último quedan todos', async () => {
    const repo = crear();
    expect((await repo.boletos()).some((b) => b.boleto.numero === '4427')).toBe(false);
    const r = await repo.reclamo('b-4427');
    expect(r).toMatchObject({ premioId: 'pr-carro', combo: { entregados: 1, total: 3 } });
    expect((await repo.reclamo('b-4427', { premioId: 'pr-apto' })).vivienda?.pasos).toHaveLength(5);
    expect((await repo.confirmarRecibido('b-4427', { premioId: 'pr-carro' })).combo).toMatchObject({ entregados: 2, texto: 'Ya vas en 2 de 3' });
    await expect(repo.confirmarRecibido('b-4427', { premioId: 'pr-carro' })).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
    await expect(repo.confirmarRecibido('b-4427', { premioId: 'pr-apto' })).rejects.toMatchObject({ codigo: 'no_disponible' });
    await expect(repo.reclamo('b-4427', { premioId: 'otro' })).rejects.toMatchObject({ codigo: 'no_encontrado' });
  });

  it('cada código nuevo es distinto, no se guarda a la vista y no sale si ya se usó', async () => {
    const repo = crear();
    const uno = (await repo.pedirCodigoEntrega('b-0058')).codigoEntrega?.codigo;
    const dos = (await repo.pedirCodigoEntrega('b-0058')).codigoEntrega?.codigo;
    expect(uno).toBeTruthy();
    expect(dos).not.toBe(uno);
    const despues = (await repo.reclamo('b-0058')).codigoEntrega;
    expect(despues?.codigo).toBeUndefined();
    expect(despues?.generadoEn).toBeTruthy();
    await expect(repo.pedirCodigoEntrega('b-0058-codigo-usado')).rejects.toMatchObject({ codigo: 'codigo_usado' });
    expect((await repo.pedirCodigoEntrega('b-0058-codigo-bloqueado')).codigoEntrega?.bloqueado).toBe(false);
  });
});

describe('respaldo de entrega', () => {
  it('se comprueba sin sesión, con o sin las letras', async () => {
    const repo = crear({ sesionIniciada: false });
    expect(await repo.respaldo('142')).toMatchObject({ codigo: 'RC-00142', estado: 'activo', cubreHasta: 32_000_000 });
    await expect(repo.respaldo('RC-99999')).rejects.toMatchObject({ codigo: 'no_encontrado' });
    await expect(repo.respaldo('hola')).rejects.toMatchObject({ codigo: 'no_encontrado' });
  });

  it('va de pedirlo a recibirlo', async () => {
    const repo = crear();
    const pedido = { motivo: 'no_entregado' as const, direccion: 'Calle 00 # 00-00, Medellín' };
    await expect(repo.pedirRespaldo('b-0058', pedido)).rejects.toMatchObject({ codigo: 'plazo_vigente' });
    await expect(repo.pedirRespaldo('b-0058-dia30', { ...pedido, direccion: 'Casa' })).rejects.toMatchObject({ detalle: { campos: { direccion: expect.any(String) } } });
    expect((await repo.pedirRespaldo('b-0058-dia30', pedido)).caso?.pasos.filter((p) => p.hecho)).toHaveLength(1);
    await expect(repo.pedirRespaldo('b-0058-dia30', pedido)).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
    await expect(repo.confirmarRespaldo('b-0058-propuesta')).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
    expect((await repo.responderRespaldo('b-0058-propuesta', true)).puedeConfirmar).toBe(true);
    expect((await repo.confirmarRespaldo('b-0058-propuesta')).caso?.estado).toBe('entregado');
  });

  it('si prefiere esperar la original, Clover sigue buscando', async () => {
    const r = await crear().responderRespaldo('b-0058-propuesta', false);
    expect(r).toMatchObject({ puedeResponder: false, puedeConfirmar: false });
    expect(r.caso?.propuesta).toBeUndefined();
  });
});

describe('asistente', () => {
  it('propone el mínimo con números libres y explica por qué una rifa no se vende donde estás', async () => {
    const repo = crear();
    const r = await repo.preguntarAsistente('Quiero 1 boleto del carro eléctrico');
    expect(r.texto).toContain('Esa rifa se compra desde 5 boletos. Son $ 10.000 en total.');
    expect(r.confirmacion?.numeros).toHaveLength(5);
    expect(await repo.preguntarAsistente('¿Por qué no puedo comprar el iPhone?')).toMatchObject({ porLugar: { rifaId: 'iphone-17-cali', ciudad: 'Medellín' } });
  });
});
