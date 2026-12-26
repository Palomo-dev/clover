/**
 * Entrega, código, respaldo y recordatorio CONTRA UNA BASE PROPIA sembrada con `scripts.sembrar`. Omitido por defecto:
 *
 *   CLOVER_API_RECORRIDO=1 CLOVER_API_URL=http://127.0.0.1:8021 CLOVER_GANADORA=correo npx vitest run src/api/recorrido-entrega.test.ts
 *
 * Nunca apuntarlo a la base compartida: pide códigos y un respaldo de verdad.
 */
import { describe, expect, it } from 'vitest';
import type { ErrorDatos } from '../repositorio';
import { crearRepositorioApi } from './index';

const ACTIVO = process.env.CLOVER_API_RECORRIDO === '1';
const BASE = (process.env.CLOVER_API_URL ?? 'http://127.0.0.1:8012').replace(/\/+$/, '');
const decir = (...x: unknown[]) => process.stdout.write(`[entrega] ${x.map((y) => (typeof y === 'string' ? y : JSON.stringify(y))).join(' ')}\n`);
const razon = (e: unknown) => ({ codigo: (e as ErrorDatos).codigo, mensaje: (e as ErrorDatos).message, detalle: (e as ErrorDatos).detalle });

async function entrar(correo = process.env.CLOVER_GANADORA ?? 'laura@ejemplo.com') {
  const repo = crearRepositorioApi({ baseUrl: BASE });
  await repo.enviarCodigo(correo);
  const buzon = (await (await fetch(`${BASE}/ensayo/buzon?destino=${encodeURIComponent(correo)}`)).json()) as { cuerpo: string; creado_en: string }[];
  const ultimo = [...buzon].sort((x, y) => Date.parse(y.creado_en) - Date.parse(x.creado_en))[0];
  expect((await repo.verificarCodigo(correo, /\b(\d{6})\b/.exec(ultimo?.cuerpo ?? '')?.[1] ?? '')).existe).toBe(true);
  return repo;
}

describe.skipIf(!ACTIVO)('entrega y respaldo contra una base propia', () => {
  it('cada respaldo dice su estado sin sesión', async () => {
    const repo = crearRepositorioApi({ baseUrl: BASE });
    for (const n of [182, 188, 189, 193, 195, 197, 198, 199]) decir(n, await repo.respaldo(`RC-00${n}`).catch(razon));
    expect(await repo.respaldo('188')).toMatchObject({ codigo: 'RC-00188' });
    expect((await repo.respaldo('RC-99999').catch(razon)) as object).toMatchObject({ codigo: 'no_encontrado' });
  }, 60_000);

  it('quien ganó ve su premio, su código y su respaldo', async () => {
    const repo = await entrar();
    for (const { boleto, rifa } of (await repo.boletos()).filter((b) => b.boleto.estado === 'ganador')) {
      decir('RIFA', rifa.id, boleto.id, boleto.numero);
      const r = await repo.reclamo(boleto.id).catch(razon);
      decir(' reclamo', r);
      decir(' respaldo', await repo.respaldoPremio(boleto.id).catch(razon));
      const uno = await repo.pedirCodigoEntrega(boleto.id).catch(razon);
      decir(' código', 'codigoEntrega' in uno ? uno.codigoEntrega : uno);
    }
    const [venta] = await repo.rifas();
    if (!venta) throw new Error('Sin rifas en venta');
    decir('recordar', venta.id, await repo.recordarSorteo(venta.id, true).catch(razon), await repo.recordarSorteo(venta.id, false).catch(razon));
    for (const t of ['Quiero 1 boleto de los audífonos', '¿Por qué no puedo comprar la nevera?']) decir('asistente', t, await repo.preguntarAsistente(t).catch(razon));
  }, 100_000);

  // CLOVER_COMBO_GANADO: boleto de un combo con la identidad aprobada y el primer premio con fecha propuesta por el rifador.
  it.skipIf(!process.env.CLOVER_COMBO_GANADO)('un combo se recibe premio por premio', async () => {
    const repo = await entrar();
    const id = process.env.CLOVER_COMBO_GANADO ?? '';
    const premios = (await repo.reclamo(id)).combo?.premios ?? [];
    const [uno, dos] = premios.map((p) => ({ premioId: p.id }));
    if (!uno || !dos) throw new Error('No es un combo');
    decir('uno', await repo.reclamo(id, uno));
    decir('aceptar', await repo.aceptarEntrega(id, 'Carrera 1 # 2-3, Medellín', uno).catch(razon));
    decir('otra fecha', await repo.proponerEntrega(id, '2027-02-05', 'Entre 12:00 y 15:00', 'Por la tarde', dos).catch(razon));
    decir('declaración', await repo.subirDeclaracion(id, 'declaracion.pdf', uno).catch(razon));
    decir('recibí', await repo.confirmarRecibido(id, uno).catch(razon));
    decir('respaldo del segundo', await repo.respaldoPremio(id, dos).catch(razon));
    decir('pedir antes de tiempo', await repo.pedirRespaldo(id, { motivo: 'no_entregado', direccion: 'Carrera 1 # 2-3, Medellín' }, dos).catch(razon));
    decir('combo', (await repo.reclamo(id)).combo);
  }, 100_000);

  // CLOVER_PREMIO_VENCIDO: boleto cuyo plazo de entrega ya pasó.
  it.skipIf(!process.env.CLOVER_PREMIO_VENCIDO)('vencido el plazo, se pide que Clover responda', async () => {
    const repo = await entrar();
    const id = process.env.CLOVER_PREMIO_VENCIDO ?? '';
    decir('mal pedido', await repo.pedirRespaldo(id, { motivo: 'no_entregado', direccion: 'x' }).catch(razon));
    decir('pedir', await repo.pedirRespaldo(id, { motivo: 'no_entregado', direccion: 'Carrera 1 # 2-3, Medellín' }).catch(razon));
    decir('pedir otra vez', await repo.pedirRespaldo(id, { motivo: 'no_entregado', direccion: 'Carrera 1 # 2-3, Medellín' }).catch(razon));
    decir('responder', await repo.responderRespaldo(id, true).catch(razon));
    decir('confirmar', await repo.confirmarRespaldo(id).catch(razon));
  }, 60_000);
});
