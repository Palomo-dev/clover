/** Combos, lugar, respaldo y código de entrega contra la API: lo que se manda, lo que se lee y los errores. */
import { describe, expect, it } from 'vitest';
import { errorApi, errorDe, repoDePrueba } from './prueba-servidor';

const RESPALDO = {
  codigo: 'RC-00142', nombre: 'Respaldo de entrega Clover', estado: 'activo', estado_texto: 'Activo', emitido: '2026-11-20T09:00:00-05:00',
  responde: 'Clover S.A.S.', texto: 'Clover responde.', rifa: { codigo: 'RF-00142', premio: 'Moto Yamaha MT-03 2027', premios: ['Moto Yamaha MT-03 2027'] },
  rifador: 'Motos del Valle S.A.S.', cubre_hasta: 32000000, cubre_hasta_texto: '$ 32.000.000', dias_entrega: 30, usos: 0,
  aviso: 'No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.', enlace: 'goclover.app/rc/00142', documento: '/respaldos/RC-00142/documento.pdf',
};
const PASOS = [
  { clave: 'pediste', texto: 'Pediste que Clover responda', hecho: true },
  { clave: 'rifador', texto: 'Hablamos con el rifador', hecho: false },
  { clave: 'premio', texto: 'Conseguimos tu premio', hecho: false },
  { clave: 'entrega', texto: 'Te lo entregamos', hecho: false },
];
const premio = (mas: Record<string, unknown> = {}) => ({
  rifa_codigo: 'RF-00142', premio: { id: 'p1', nombre: 'Nevera', valor: 3200000 }, respaldo: 'RC-00142', enlace: 'goclover.app/rc/00142', aviso: 'Aviso', puede_pedir: true,
  por_que_no: null, vence_rifador: '2026-12-26T23:59:00-05:00', caso: null, acciones: { responder_propuesta: false, confirmar_recibido: false }, ...mas,
});
const CASO = { codigo: 'CR-1', estado: 'por_llamar', motivo: 'no_entregado', pedido_en: '2026-12-27T10:20:00-05:00', direccion: 'Calle 00 # 00-00', pasos: PASOS };

describe('respaldo de entrega', () => {
  it('lee el respaldo público y acepta el código sin letras', async () => {
    const { repo, llamadas } = repoDePrueba({ 'GET /respaldos/142': { cuerpo: RESPALDO } }, { sinSesion: true });
    expect(await repo.respaldo('142')).toMatchObject({ codigo: 'RC-00142', estado: 'activo', cubreHasta: 32000000, rifa: { id: 'RF-00142' }, rifador: 'Motos del Valle S.A.S.' });
    // El servidor completa el código: se manda como lo escribieron.
    expect(llamadas.at(-1)?.ruta).toBe('/respaldos/142');
  });

  it('la fecha del sorteo viene dentro de la rifa', async () => {
    const rifa = { ...(RESPALDO as { rifa: object }).rifa, sorteo: '2026-12-26T22:30:00-05:00' };
    const { repo } = repoDePrueba({ 'GET /respaldos/RC-00142': { cuerpo: { ...RESPALDO, rifa } } }, { sinSesion: true });
    expect((await repo.respaldo('RC-00142')).fechaSorteo).toContain('2026-12-26');
  });

  it('la página pública trae la fecha del sorteo', async () => {
    const { repo } = repoDePrueba({ 'GET /respaldos/RC-00142': { cuerpo: { ...RESPALDO, sorteo: '2026-12-26T22:30:00-05:00' } } }, { sinSesion: true });
    expect((await repo.respaldo('RC-00142')).fechaSorteo).toBe('2026-12-26T22:30:00-05:00');
  });

  it('con el premio ya entregado dice que la entrega se cerró', async () => {
    const { repo } = repoDePrueba({ 'GET /premios/b1/respaldo': { cuerpo: premio({ puede_pedir: false, por_que_no: { codigo: 'ENTREGA_CERRADA', texto: 'Ya recibiste este premio.' } }) } });
    expect(await repo.respaldoPremio('b1')).toMatchObject({ puedePedir: false, porQueNo: { codigo: 'ENTREGA_CERRADA', texto: 'Ya recibiste este premio.' } });
  });

  it('un código que no es de Clover se dice con el mensaje del servidor', async () => {
    const mensaje = 'El código RC-99999 no es de Clover. No compres un boleto que muestre ese respaldo.';
    const { repo } = repoDePrueba({ 'GET /respaldos/RC-99999': { estado: 404, cuerpo: errorApi('RESPALDO_NO_EXISTE', mensaje) } });
    expect(await errorDe(repo.respaldo('RC-99999'))).toMatchObject({ codigo: 'no_encontrado', message: mensaje });
  });

  it('un estado desconocido nunca se da por activo', async () => {
    const { repo } = repoDePrueba({ 'GET /respaldos/RC-00142': { cuerpo: { ...RESPALDO, estado: 'otro' } } });
    expect((await repo.respaldo('RC-00142')).estado).not.toBe('activo');
  });

  it('pide, responde y confirma, por premio', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /premios/b1/respaldo': { cuerpo: premio() },
      'POST /premios/b1/respaldo': { estado: 201, cuerpo: premio({ puede_pedir: false, caso: CASO }) },
      'POST /premios/b1/respaldo/respuesta': { cuerpo: premio({ puede_pedir: false, caso: { ...CASO, estado: 'compra_aprobada' }, acciones: { responder_propuesta: false, confirmar_recibido: true } }) },
      'POST /premios/b1/respaldo/recibido': { cuerpo: premio({ puede_pedir: false, caso: { ...CASO, estado: 'entregado' } }) },
    });
    expect(await repo.respaldoPremio('b1', { premioId: 'p1' })).toMatchObject({ puedePedir: true, premio: 'Nevera', valorPremio: 3200000 });
    expect(llamadas.at(-1)?.consulta).toEqual({ premio: 'p1' });
    const pedido = await repo.pedirRespaldo('b1', { motivo: 'no_entregado', direccion: 'Calle 00 # 00-00, Medellín' });
    expect(pedido.caso?.pasos.map((p) => p.hecho)).toEqual([true, false, false, false]);
    expect(llamadas.at(-1)?.cuerpo).toMatchObject({ motivo: 'no_entregado', direccion: 'Calle 00 # 00-00, Medellín' });
    expect((await repo.responderRespaldo('b1', true)).puedeConfirmar).toBe(true);
    expect(llamadas.at(-1)?.cuerpo).toEqual({ acepta: true });
    expect((await repo.confirmarRespaldo('b1')).caso?.estado).toBe('entregado');
  });

  it('la franja de la cita se dice en palabras', async () => {
    const { repo } = repoDePrueba({ 'GET /premios/b1/respaldo': { cuerpo: premio({ caso: { ...CASO, estado: 'compra_aprobada', cita: { fecha: '2027-03-03', franja: '08:00-12:00' } } }) } });
    expect((await repo.respaldoPremio('b1')).caso?.cita?.franja).toBe('Entre 08:00 y 12:00');
  });

  it.each([
    ['PLAZO_VIGENTE', 'plazo_vigente'],
    ['RESPALDO_YA_PEDIDO', 'paso_no_disponible'],
    ['SIN_RESPALDO', 'paso_no_disponible'],
  ])('%s → %s', async (deLaApi, codigo) => {
    const { repo } = repoDePrueba({ 'POST /premios/b1/respaldo': { estado: 409, cuerpo: errorApi(deLaApi, 'No se puede.') } });
    expect((await errorDe(repo.pedirRespaldo('b1', { motivo: 'danado', direccion: 'Calle 00 # 00-00' }))).codigo).toBe(codigo);
  });
});

describe('código de entrega y lugar', () => {
  it.each([
    ['CODIGO_YA_USADO', 'codigo_usado'],
    ['CODIGO_NO_DISPONIBLE', 'paso_no_disponible'],
  ])('%s → %s', async (deLaApi, codigo) => {
    const { repo } = repoDePrueba({ 'POST /premios/b1/codigo': { estado: 409, cuerpo: errorApi(deLaApi, 'Ya no.') } });
    expect((await errorDe(repo.pedirCodigoEntrega('b1'))).codigo).toBe(codigo);
  });

  it.each([
    [422, 'LUGAR_DESCONOCIDO', 'lugar_desconocido'],
    [403, 'FUERA_DEL_LUGAR_DE_VENTA', 'fuera_de_lugar'],
    [422, 'COMPRA_MINIMA', 'compra_minima'],
  ])('al reservar, %i %s → %s', async (estado, deLaApi, codigo) => {
    const { repo } = repoDePrueba({ 'POST /rifas/RF-1/reservas': { estado, cuerpo: errorApi(deLaApi, 'Mensaje') } });
    expect((await errorDe(repo.reservar('RF-1', ['001']))).codigo).toBe(codigo);
  });
});

describe('plazos y primera propuesta', () => {
  const RECLAMO = {
    boleto_id: 'b1', rifa_codigo: 'RF-00142', plazo: '2027-12-26T23:59:00-05:00', pasos: { identidad: 'hecho', entrega: 'pendiente', declaracion: 'pendiente' },
    premio: { id: 'p1', nombre: 'Nevera', valor: 3200000 }, entrega: null, puede_proponer: true, vence_reclamo: '2027-12-26T23:59:00-05:00', vence_entrega: '2027-01-25T23:59:00-05:00',
  };
  const enCombo = (mas: Record<string, unknown>) => ({ ...RECLAMO, combo: { nombre: 'Combo', valor: 1, total: 1, entregados: 0, premios: [{ id: 'p1', orden: 1, nombre: 'Nevera', valor: 3200000, estado: 'por_coordinar', vence: '2027-12-26T23:59:00-05:00', ...mas }] } });

  it('cada plazo llega con su nombre y `vence` ya no se lee', async () => {
    const { repo } = repoDePrueba({ 'GET /premios/b1': { cuerpo: enCombo({ vence_reclamo: '2027-12-26T23:59:00-05:00', vence_entrega: null }) } });
    const p = (await repo.reclamo('b1')).combo?.premios[0];
    expect(p).toMatchObject({ venceReclamo: '2027-12-26T23:59:00-05:00' });
    expect(p?.venceEntrega).toBeUndefined();
    expect(p?.vence).toBeUndefined();
  });

  it('dice de quién es la fecha propuesta y cuándo entregó Clover', async () => {
    const leer = async (mas: Record<string, unknown>) => {
      const { repo } = repoDePrueba({ 'GET /premios/b1': { cuerpo: enCombo(mas) } });
      return (await repo.reclamo('b1')).combo?.premios[0];
    };
    expect((await leer({ estado_interno: 'propuesta_rifador' }))?.propuesta).toBe('rifador');
    expect((await leer({ estado_interno: 'propuesta_ganador' }))?.propuesta).toBe('mia');
    expect((await leer({ estado: 'entregado', recibido_en: null, validada_en: '2027-03-03T10:03:00-05:00' }))?.recibidoEn).toBe('2027-03-03T10:03:00-05:00');
  });

  it('quien ganó propone primero, con la dirección', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /premios/b1': { cuerpo: RECLAMO },
      'POST /premios/b1/entrega/contrapropuesta': { cuerpo: { ...RECLAMO, puede_proponer: false, pasos: { identidad: 'hecho', entrega: 'en_revision', declaracion: 'pendiente' } } },
    });
    expect(await repo.reclamo('b1')).toMatchObject({ puedeProponer: true, venceEntrega: '2027-01-25T23:59:00-05:00' });
    const r = await repo.proponerEntrega('b1', '2027-01-05T09:00:00-05:00', 'Entre 09:00 y 12:00', undefined, { direccion: ' Calle 00 # 00-00, Medellín ' });
    expect(r.puedeProponer).toBe(false);
    expect(llamadas.at(-1)?.cuerpo).toEqual({ fecha: '2027-01-05', franja: '09:00-12:00', comentario: null, direccion: 'Calle 00 # 00-00, Medellín' });
  });
});

describe('reserva sin sesión', () => {
  it('al volver a cargar la página conserva su código y lo manda', async () => {
    const pedidos: Record<string, string>[] = [];
    const guardados: Record<string, string>[] = [];
    const { repo } = repoDePrueba(
      {},
      {
        sinSesion: true,
        tokensReserva: { leer: () => ({ 'res-1': 'codigo-1' }), guardar: (t) => void guardados.push(t) },
        fetch: async (_url, init) => {
          pedidos.push(init?.headers as Record<string, string>);
          return new Response(JSON.stringify(errorApi('RESERVA_NO_ENCONTRADA', 'Ya no está.')), { status: 404, headers: { 'Content-Type': 'application/json' } });
        },
      },
    );
    await errorDe(repo.reserva('res-1'));
    expect(pedidos[0]?.['X-Token-Reserva']).toBe('codigo-1');
  });
});
