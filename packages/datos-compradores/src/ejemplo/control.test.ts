import { describe, expect, it } from 'vitest';
import { bajanConEl, choqueDe, faltaDePausa, frenoDe, hastaPausa, lineaDeAyuda, losOtros, plataCorta, plazosParaAlargar, proximaRenovacion, seRenueva, textoCambio, trasLaCompra, ultimoDia } from '../logica/control';
import { crearRepositorioEjemplo, type OpcionesEjemplo } from './repositorio';

/** Miércoles 23/12/2026 18:20 en Colombia. */
const HOY = '2026-12-23T18:20:00-05:00';
const DIA = 86_400_000;
function abrir(control?: OpcionesEjemplo['control']) {
  let t = Date.parse(HOY);
  const r = crearRepositorioEjemplo({ ahora: () => new Date(t), ...(control ? { control } : {}) });
  return { r, pasar: (dias: number) => (t += dias * DIA) };
}
const libres = async (r: ReturnType<typeof crearRepositorioEjemplo>, rifa: string, n: number) => (await r.alAzar(rifa, n)).map(String);
const freno = async (p: Promise<unknown>) => frenoDe(await p.then(() => null, (e: unknown) => e));

describe('límites de gasto', () => {
  it('toda cuenta empieza sin límites y con los valores de su país', async () => {
    const c = await abrir().r.control();
    expect(c).toMatchObject({ estado: 'libre', moneda: 'COP', limites: [], lineaAyuda: '106' });
    expect(c.opciones.botones.mes).toEqual([300_000, 500_000, 1_000_000, 2_000_000]);
  });
  it('en otro país cambian la moneda, los valores y la línea', async () => {
    const c = await abrir('mx').r.control();
    expect(c).toMatchObject({ moneda: 'MXN', lineaAyuda: '800 911 2000' });
    expect(c.limites.map((l) => l.valor)).toEqual([1000, 1500]);
    expect(choqueDe(c, 'semana', 2000)?.error).toBe('Es más que tu límite del mes: MXN 1.500.');
  });
  it('bajar rige ya y arrastra los más cortos; subir espera 7 días y se confirma', async () => {
    const { r, pasar } = abrir();
    await r.ponerLimite('dia', 200_000);
    expect(bajanConEl(await r.control(), 'mes', 100_000).map((l) => l.periodo)).toEqual(['dia']);
    expect(await r.ponerLimite('mes', 100_000)).toMatchObject({ resultado: 'puesto', tambienBajaron: ['dia'] });
    expect(await r.ponerLimite('mes', 300_000)).toMatchObject({ resultado: 'en_espera' });
    await expect(r.confirmarCambioLimite('mes')).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
    pasar(7);
    expect((await r.confirmarCambioLimite('mes')).limites.find((l) => l.periodo === 'mes')?.valor).toBe(300_000);
  });
  it('si no responde, el límite queda como estaba', async () => {
    const { r, pasar } = abrir();
    await r.ponerLimite('mes', 100_000);
    await r.quitarLimite('mes');
    pasar(15);
    expect((await r.control()).limites[0]).toMatchObject({ valor: 100_000 });
    expect((await r.control()).limites[0]?.cambio).toBeUndefined();
  });
  it('frena la compra que lo pasa, dice cuántos alcanzan y no reserva nada', async () => {
    const { r } = abrir('limites');
    const antes = (await r.control()).limites[0];
    expect(antes).toMatchObject({ periodo: 'semana', lleva: 160_000, queda: 40_000, porcentaje: 80 });
    const { rifa } = await r.rifa('lavadora-20kg');
    const numeros = await libres(r, rifa.id, Math.floor(40_000 / rifa.precioBoleto) + 1);
    const f = await freno(r.reservar(rifa.id, numeros));
    expect(f).toMatchObject({ tipo: 'limite', queda: 40_000, alcanzan: Math.floor(40_000 / rifa.precioBoleto) });
    expect((await r.control()).enReserva).toBe(0);
  });
  it('lo reservado cuenta, y pagar esa reserva no la suma dos veces', async () => {
    const { r } = abrir();
    const { rifa } = await r.rifa('lavadora-20kg');
    const precio = rifa.precioBoleto;
    await r.ponerLimite('dia', precio);
    const reserva = await r.reservar(rifa.id, await libres(r, rifa.id, 1));
    expect((await r.control()).limites[0]).toMatchObject({ enReserva: precio, queda: 0 });
    expect(await r.pagar(reserva.id, 'pse')).toMatchObject({ estado: 'aprobado' });
    expect(trasLaCompra(await r.control(), precio)?.queda).toBe(-precio);
    expect(await freno(r.reservar(rifa.id, await libres(r, rifa.id, 1)))).toMatchObject({ titulo: 'Llegaste a tu límite', alcanzan: 0 });
  });
  it('con el límite en otra moneda, primero pone uno en la de su país', async () => {
    const { r } = abrir('otra_moneda');
    expect((await r.control()).faltaEnEstaMoneda).toBe(true);
    const numeros = await libres(r, 'lavadora-20kg', 1);
    expect(await freno(r.reservar('lavadora-20kg', numeros))).toMatchObject({ tipo: 'falta_limite' });
    await r.ponerLimite('mes', 1_000_000);
    await expect(r.reservar('lavadora-20kg', numeros)).resolves.toBeTruthy();
  });
  it('pregunta una sola vez al mes', async () => {
    const { r } = abrir('pregunta');
    expect((await r.control()).preguntarLimite?.gastado).toBe(1_090_000);
    await r.preguntaLimiteVista();
    expect((await r.control()).preguntarLimite).toBeUndefined();
  });
});

describe('pausa y autoexclusión', () => {
  it('en pausa no ve rifas ni compra, suelta lo apartado y termina sola', async () => {
    const { r, pasar } = abrir();
    const numeros = await libres(r, 'lavadora-20kg', 2);
    await r.reservar('lavadora-20kg', numeros);
    expect(await r.tomarPausa(168)).toMatchObject({ estado: 'pausa', enReserva: 0 });
    expect(await r.rifas()).toEqual([]);
    expect(await freno(r.reservar('lavadora-20kg', numeros))).toMatchObject({ tipo: 'pausa' });
    await expect(r.tomarPausa(720)).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
    pasar(7.1);
    expect((await r.control()).estado).toBe('libre');
  });
  it('la autoexclusión pide el código, no se acorta y sus boletos siguen', async () => {
    const { r } = abrir();
    expect((await r.pedirCodigoAutoexclusion('6_meses')).destino).toMatch(/^la\*\*\*@/);
    await expect(r.autoexcluirse('6_meses', '000000')).rejects.toMatchObject({ codigo: 'codigo_invalido' });
    const c = await r.autoexcluirse('6_meses', '482190');
    expect(c).toMatchObject({ estado: 'autoexclusion', autoexclusion: { diasRestantes: 182, cumplida: false } });
    expect((await r.boletos()).length).toBeGreaterThan(0);
    await expect(r.rifa('moto-yamaha-mt03')).resolves.toBeTruthy();
    await expect(r.rifa('lavadora-20kg')).rejects.toMatchObject({ codigo: 'rifas_ocultas' });
    await expect(r.pedirCodigoRegreso()).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
  });
  it('al cumplirse sigue activa; volver pide límite, 7 días y otra confirmación', async () => {
    const { r, pasar } = abrir('cumplida');
    expect((await r.control()).autoexclusion).toMatchObject({ cumplida: true, puedePedirVolver: true });
    await r.pedirCodigoRegreso();
    await r.pedirRegreso({ periodo: 'mes', limite: 50_000, codigo: '482190' });
    await expect(r.confirmarRegreso()).rejects.toMatchObject({ codigo: 'paso_no_disponible' });
    pasar(7);
    const c = await r.confirmarRegreso();
    expect(c).toMatchObject({ estado: 'libre', limites: [{ periodo: 'mes', valor: 50_000 }] });
    await expect(r.quitarLimite('mes')).rejects.toMatchObject({ detalle: { codigoApi: 'LIMITE_OBLIGATORIO' } });
  });
});

describe('textos', () => {
  it('cuentan lo que falta y cuándo se renueva', () => {
    expect(faltaDePausa(new Date(HOY), '2026-12-29T22:20:00-05:00')).toEqual({ cifra: '6', resto: 'días y 4 horas' });
    expect(faltaDePausa(new Date(HOY), '2026-12-23T19:20:00-05:00')).toEqual({ cifra: '1', resto: 'hora' });
    expect(seRenueva({ periodo: 'mes', renuevaEn: '2027-01-01T00:00:00-05:00' })).toBe('Se renueva el 1 ene');
    expect([0, 1500, 210_000, 1_250_000].map(plataCorta)).toEqual(['0', '1.500', '210 mil', '1,3 M']);
  });
  it('la línea de otro país no dice lo que solo vale para la de Colombia', () => {
    expect(lineaDeAyuda('113, opción 5')).toMatchObject({ marcar: 'tel:113', corto: 'Gratis y en reserva' });
    expect(lineaDeAyuda('800 911 2000').marcar).toBe('tel:8009112000');
    expect(lineaDeAyuda('106').largo).toContain('Ministerio de Salud');
  });
});

describe('fechas de «Tu control»', () => {
  /** Sábado 26/12/2026 a las 23:30 en Colombia: en UTC ya es domingo. */
  const sabado = new Date('2026-12-26T23:30:00-05:00');
  it('cada periodo se renueva a medianoche de Colombia', () => {
    expect(proximaRenovacion('dia', sabado).toISOString()).toBe('2026-12-27T05:00:00.000Z');
    expect(proximaRenovacion('semana', sabado).toISOString()).toBe('2026-12-28T05:00:00.000Z');
    expect(proximaRenovacion('mes', sabado).toISOString()).toBe('2027-01-01T05:00:00.000Z');
    /* Un lunes, la semana que sigue es la del otro lunes. */
    expect(proximaRenovacion('semana', new Date('2026-12-28T00:10:00-05:00')).toISOString()).toBe('2027-01-04T05:00:00.000Z');
  });
  it('dice hasta cuándo va la pausa según lo lejos que quede', () => {
    const ahora = new Date(HOY);
    expect(hastaPausa(ahora, '2026-12-24T18:20:00-05:00')).toBe('Hasta mañana a las 18:20');
    expect(hastaPausa(ahora, '2026-12-30T18:20:00-05:00')).toBe('Hasta el miércoles 30 a las 18:20');
    expect(hastaPausa(ahora, '2027-01-22T18:20:00-05:00')).toBe('Hasta el 22 de enero a las 18:20');
  });
  it('el último día es el anterior a la renovación', () => {
    expect(ultimoDia({ renuevaEn: '2026-12-28T00:00:00-05:00' })).toBe('domingo 27');
    expect(ultimoDia({ renuevaEn: '2027-01-01T00:00:00-05:00' })).toBe('jueves 31');
  });
  it('el cambio en espera dice cuándo confirmarlo, y al llegar el día lo pregunta', async () => {
    const { r, pasar } = abrir();
    await r.ponerLimite('mes', 300_000);
    await r.ponerLimite('mes', 500_000);
    const del = async () => (await r.control()).limites[0]!;
    expect(textoCambio(await del())).toBe('Pediste subirlo a $ 500.000. Confírmalo el 30/12.');
    pasar(7);
    expect(textoCambio(await del())).toBe('¿Todavía quieres subirlo a $ 500.000? Tienes hasta el 06/01.');
    await r.cancelarCambioLimite('mes');
    await r.quitarLimite('mes');
    expect(textoCambio(await del())).toMatch(/^Pediste quitarlo\./);
  });
  it('nombra los otros límites y los plazos que de verdad alargan', async () => {
    const { r } = abrir();
    for (const [p, v] of [['dia', 100_000], ['semana', 300_000], ['mes', 500_000]] as const) await r.ponerLimite(p, v);
    const c = await r.control();
    expect(losOtros(c, 'dia')).toBe('El de la semana y el del mes no cambian.');
    expect(losOtros({ ...c, limites: c.limites.slice(0, 2) }, 'semana')).toBe('El del día no cambia.');
    expect(losOtros({ ...c, limites: c.limites.slice(0, 1) }, 'dia')).toBe('');
    const x = await abrir('excluido').r.control();
    expect(plazosParaAlargar(x).map((p) => p.plazo)).not.toContain('6_meses');
    expect(plazosParaAlargar(await abrir('sin_fecha').r.control())).toEqual([]);
  });
});
