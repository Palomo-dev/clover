import { describe, expect, it } from 'vitest';
import { crearRepositorio } from '../index';
import type { EstadoNumero, Numero } from '../tipos';
import { DURACION_RESERVA_MS } from '../logica/reserva';
import { ETIQUETA_ASISTENTE, NOMBRE_ASISTENTE, guionAsistente, respuestaPorDefecto } from './social';
import { crearRepositorioEjemplo } from './repositorio';

const MOTO = 'moto-yamaha-mt03';
const CARRO = 'carro-electrico-2027';
const HOY_MS = Date.parse('2026-11-30T10:50:00-05:00');

/** Repositorio con un reloj que se puede adelantar. */
function conReloj(opciones: { pagoRechazado?: boolean; sesionIniciada?: boolean } = {}) {
  let t = HOY_MS;
  const repo = crearRepositorioEjemplo({ ...opciones, ahora: () => new Date(t) });
  return { repo, adelantar: (ms: number) => (t += ms) };
}

function contar(celdas: Numero[]): Record<EstadoNumero, number> {
  const c: Record<EstadoNumero, number> = { disponible: 0, reservado: 0, vendido: 0, tuyo: 0 };
  for (const celda of celdas) c[celda.estado]++;
  return c;
}

async function primeroCon(repo: ReturnType<typeof crearRepositorioEjemplo>, estado: EstadoNumero): Promise<string> {
  const celda = (await repo.numeros(MOTO, { desde: 0, hasta: 999 })).find((x) => x.estado === estado);
  if (!celda) throw new Error(`No hay celdas «${estado}»`);
  return celda.numero;
}

describe('cuadrícula de la Moto (1.000 boletos)', () => {
  it('cuadra con 640 vendidos (incluido el 0427 de Laura) y 18 reservados', async () => {
    const { repo } = conReloj();
    const celdas = await repo.numeros(MOTO, { desde: 0, hasta: 999 });
    expect(celdas).toHaveLength(1000);
    expect(celdas[0]?.numero).toBe('0000');
    expect(celdas[999]?.numero).toBe('0999');
    expect(contar(celdas)).toEqual({ vendido: 639, tuyo: 1, reservado: 18, disponible: 342 });
    expect(celdas.find((c) => c.numero === '0427')?.estado).toBe('tuyo');
  });

  it('es determinista entre instancias', async () => {
    const a = await conReloj().repo.numeros(MOTO, { desde: 0, hasta: 999 });
    const b = await conReloj().repo.numeros(MOTO, { desde: 0, hasta: 999 });
    expect(a).toEqual(b);
  });

  it('sin sesión, el 0427 sale como vendido', async () => {
    const { repo } = conReloj({ sesionIniciada: false });
    expect(await repo.sesion()).toBeNull();
    expect((await repo.buscarNumero(MOTO, '427')).estado).toBe('vendido');
  });

  it('agrupa en bloques de 100', async () => {
    const { repo } = conReloj();
    const bloques = await repo.bloques(MOTO);
    expect(bloques).toHaveLength(10);
    expect(bloques[0]).toMatchObject({ desde: '0000', hasta: '0099' });
    const suma = bloques.reduce(
      (s, b) => ({
        disponibles: s.disponibles + b.disponibles,
        reservados: s.reservados + b.reservados,
        vendidos: s.vendidos + b.vendidos,
        tuyos: s.tuyos + b.tuyos,
      }),
      { disponibles: 0, reservados: 0, vendidos: 0, tuyos: 0 },
    );
    expect(suma).toEqual({ disponibles: 342, reservados: 18, vendidos: 639, tuyos: 1 });
  });
});

describe('rifa de 100.000 boletos', () => {
  it('cuenta por bloques de 1.000 y cuadra con vendidos y reservados', async () => {
    const { repo } = conReloj();
    const { rifa } = await repo.rifa(CARRO);
    expect(rifa.cifras).toBe(5);
    expect(rifa.reglaSorteo.usaSerie).toBe(true);
    const bloques = await repo.bloques(CARRO);
    expect(bloques).toHaveLength(100);
    expect(bloques[0]?.desde).toBe('00000');
    expect(bloques[99]?.hasta).toBe('99999');
    let total = 0;
    let vendidos = 0;
    let reservados = 0;
    for (const b of bloques) {
      total += b.disponibles + b.reservados + b.vendidos + b.tuyos;
      vendidos += b.vendidos;
      reservados += b.reservados;
    }
    expect(total).toBe(100000);
    expect(vendidos).toBe(38420);
    expect(reservados).toBe(600);
  });

  it('baja de nivel con un rango', async () => {
    const { repo } = conReloj();
    const bloques = await repo.bloques(CARRO, { desde: 0, hasta: 999 });
    expect(bloques).toHaveLength(10);
    expect(bloques[1]).toMatchObject({ desde: '00100', hasta: '00199' });
  });

  it('trae hasta 1.000 números por llamada', async () => {
    const { repo } = conReloj();
    const celdas = await repo.numeros(CARRO, { desde: 0, hasta: 999 });
    expect(celdas).toHaveLength(1000);
    expect(celdas[427]?.numero).toBe('00427');
    await expect(repo.numeros(CARRO, { desde: 0, hasta: 1000 })).rejects.toMatchObject({ codigo: 'rango_invalido' });
    await expect(repo.numeros(CARRO, { desde: 99999, hasta: 100000 })).rejects.toMatchObject({
      codigo: 'rango_invalido',
    });
  });

  it('busca un número con las cifras de la rifa', async () => {
    const { repo } = conReloj();
    expect((await repo.buscarNumero(CARRO, '427')).numero).toBe('00427');
    await expect(repo.buscarNumero(CARRO, '100000')).rejects.toMatchObject({ codigo: 'rango_invalido' });
  });

  it('elige al azar solo disponibles', async () => {
    const { repo } = conReloj();
    const elegidos = await repo.alAzar(CARRO, 5);
    expect(elegidos).toHaveLength(5);
    expect(new Set(elegidos).size).toBe(5);
    for (const n of elegidos) {
      expect(n).toMatch(/^\d{5}$/);
      expect((await repo.buscarNumero(CARRO, n)).estado).toBe('disponible');
    }
    await expect(repo.alAzar(CARRO, 0)).rejects.toMatchObject({ codigo: 'rango_invalido' });
  });
});

describe('reservar y pagar', () => {
  it('reserva, marca como tuyo y al pagar crea el boleto', async () => {
    const { repo } = conReloj();
    const [numero] = await repo.alAzar(MOTO, 1);
    if (!numero) throw new Error('Sin disponibles');
    const reserva = await repo.reservar(MOTO, [numero]);
    expect(reserva.numeros).toEqual([numero]);
    expect(reserva.total).toBe(80000);
    expect(Date.parse(reserva.vence) - Date.parse(reserva.creadaEn)).toBe(DURACION_RESERVA_MS);
    expect((await repo.buscarNumero(MOTO, numero)).estado).toBe('tuyo');
    expect((await repo.rifa(MOTO)).rifa.reservados).toBe(19);

    const pago = await repo.pagar(reserva.id, 'pse');
    expect(pago.estado).toBe('aprobado');
    if (pago.estado !== 'aprobado') return;
    const [boleto] = pago.boletos;
    expect(boleto?.numero).toBe(numero);
    expect(boleto?.titular).toBe('Laura R.');
    expect(boleto?.estado).toBe('en_venta');
    expect(boleto?.codigo).toMatch(new RegExp(`^CLV-${numero}-[A-Z0-9]{4}$`));

    const { rifa } = await repo.rifa(MOTO);
    expect(rifa.vendidos).toBe(641);
    expect(rifa.reservados).toBe(18);
    expect(await repo.boletos()).toHaveLength(5);
    expect((await repo.buscarNumero(MOTO, numero)).estado).toBe('tuyo');
  });

  it('no deja reservar un número vendido ni el 0427 de Laura', async () => {
    const { repo } = conReloj();
    const vendido = await primeroCon(repo, 'vendido');
    await expect(repo.reservar(MOTO, [vendido])).rejects.toMatchObject({
      codigo: 'no_disponible',
      detalle: { numeros: [vendido] },
    });
    await expect(repo.reservar(MOTO, ['0427'])).rejects.toMatchObject({ codigo: 'no_disponible' });
  });

  it('no deja reservar más del máximo', async () => {
    const { repo } = conReloj();
    const muchos = await repo.alAzar(MOTO, 10);
    await expect(repo.reservar(MOTO, [...muchos, '9999'])).rejects.toMatchObject({ codigo: 'no_disponible' });
  });

  it('si la reserva venció, no cobra y libera el número', async () => {
    const { repo, adelantar } = conReloj();
    const [numero] = await repo.alAzar(MOTO, 1);
    if (!numero) throw new Error('Sin disponibles');
    const reserva = await repo.reservar(MOTO, [numero]);
    adelantar(DURACION_RESERVA_MS + 1000);
    expect(await repo.pagar(reserva.id, 'nequi')).toEqual({ estado: 'reserva_vencida' });
    expect((await repo.buscarNumero(MOTO, numero)).estado).toBe('disponible');
    expect((await repo.rifa(MOTO)).rifa.reservados).toBe(18);
  });

  it('con pago rechazado no hay cobro y los números quedan libres (C8)', async () => {
    const { repo } = conReloj({ pagoRechazado: true });
    const [numero] = await repo.alAzar(MOTO, 1);
    if (!numero) throw new Error('Sin disponibles');
    const reserva = await repo.reservar(MOTO, [numero]);
    expect(await repo.pagar(reserva.id, 'tarjeta')).toEqual({
      estado: 'rechazado',
      motivo: 'La pasarela de pagos rechazó el pago. No se hizo ningún cobro.',
      referencia: expect.stringMatching(/^PG-[0-9A-Z]{10}$/),
    });
    // La reserva sigue viva hasta que venza: el mismo pago se puede intentar otra vez.
    expect(await repo.reserva(reserva.id)).toEqual(reserva);
    expect((await repo.buscarNumero(MOTO, numero)).estado).not.toBe('disponible');
    expect((await repo.rifa(MOTO)).rifa.reservados).toBe(19);
    await repo.liberarReserva(reserva.id);
    expect((await repo.reserva(reserva.id)).vigente).toBe(false);
    expect((await repo.rifa(MOTO)).rifa.reservados).toBe(18);
  });

  it('después de un rechazo, la misma reserva se puede pagar', async () => {
    const { repo } = conReloj();
    const reserva = await repo.reservar(MOTO, await repo.alAzar(MOTO, 1));
    expect((await repo.pagar(reserva.id, 'pse', { simularRechazo: true })).estado).toBe('rechazado');
    expect(await repo.pagar(reserva.id, 'pse')).toMatchObject({ estado: 'aprobado', boletos: [{ numero: reserva.numeros[0] }] });
  });

  it('simula un rechazo por llamada con simularRechazo', async () => {
    const { repo } = conReloj();
    const [a, b] = await repo.alAzar(MOTO, 2);
    if (!a || !b) throw new Error('Sin disponibles');
    const primera = await repo.reservar(MOTO, [a]);
    expect(await repo.pagar(primera.id, 'pse', { simularRechazo: true })).toMatchObject({ estado: 'rechazado' });
    expect((await repo.reserva(primera.id)).vigente).toBeUndefined();
    const segunda = await repo.reservar(MOTO, [b]);
    expect((await repo.pagar(segunda.id, 'pse')).estado).toBe('aprobado');
  });

  it('reserva sin sesión, se lee sin sesión y se asocia al ingresar (C4 → C5)', async () => {
    const { repo } = conReloj({ sesionIniciada: false });
    const [numero] = await repo.alAzar(MOTO, 1);
    if (!numero) throw new Error('Sin disponibles');
    const reserva = await repo.reservar(MOTO, [numero]);
    expect((await repo.reserva(reserva.id)).numeros).toEqual([numero]);
    await expect(repo.asociarReserva(reserva.id)).rejects.toMatchObject({ codigo: 'sin_sesion' });
    await expect(repo.pagar(reserva.id, 'pse')).rejects.toMatchObject({ codigo: 'sin_sesion' });
    await repo.verificarCodigo('laura@ejemplo.com', '123456');
    expect(await repo.asociarReserva(reserva.id)).toEqual(reserva);
    expect((await repo.pagar(reserva.id, 'nequi')).estado).toBe('aprobado');
  });

  it('no asocia una reserva vencida', async () => {
    const { repo, adelantar } = conReloj({ sesionIniciada: false });
    const [numero] = await repo.alAzar(MOTO, 1);
    if (!numero) throw new Error('Sin disponibles');
    const reserva = await repo.reservar(MOTO, [numero]);
    adelantar(DURACION_RESERVA_MS + 1000);
    await repo.verificarCodigo('laura@ejemplo.com', '123456');
    await expect(repo.asociarReserva(reserva.id)).rejects.toMatchObject({ codigo: 'reserva_vencida' });
  });

  it('cada instancia es independiente', async () => {
    const a = conReloj().repo;
    const b = conReloj().repo;
    const [numero] = await a.alAzar(MOTO, 1);
    if (!numero) throw new Error('Sin disponibles');
    await a.reservar(MOTO, [numero]);
    expect((await b.buscarNumero(MOTO, numero)).estado).toBe('disponible');
  });
});

describe('verificador público', () => {
  it('valida el boleto 0427 de Laura sin sesión', async () => {
    const { repo } = conReloj({ sesionIniciada: false });
    const r = await repo.verificarBoleto('CLV-0427-7KQ2');
    expect(r.valido).toBe(true);
    if (!r.valido) return;
    expect(r.boleto.numero).toBe('0427');
    expect(r.boleto.titular).toBe('Laura R.');
    expect(r.rifa.nombre).toBe('Moto Yamaha MT-03 2027');
    expect(r.rifador).toEqual({ nombre: 'Motos del Valle S.A.S.', verificado: true });
    expect(r.historial.map((x) => x.titulo)).toEqual([
      'Rifa autorizada',
      'En venta',
      'Cierre de ventas',
      'Sorteo',
      'Resultado',
      'Entrega del premio',
    ]);
    expect(r.historial[0]?.fecha).toBe('2026-11-03T09:00:00-05:00');
    expect(r.historial[3]?.hecho).toBe(false);
  });

  it('acepta minúsculas y espacios', async () => {
    const { repo } = conReloj();
    expect((await repo.verificarBoleto(' clv-0058-3mz8 ')).valido).toBe(true);
  });

  it('distingue código mal escrito de código que no existe', async () => {
    const { repo } = conReloj();
    expect(await repo.verificarBoleto('CLV-0427-7KQ9')).toEqual({ valido: false, motivo: 'no_existe' });
    expect(await repo.verificarBoleto('CLV-427')).toEqual({ valido: false, motivo: 'formato' });
  });
});

describe('mensajes', () => {
  it('trae la bandeja con el asistente fijado primero', async () => {
    const { repo } = conReloj();
    const lista = await repo.conversaciones();
    expect(lista).toHaveLength(7);
    expect(lista[0]?.id).toBe('asistente');
    expect(lista[0]?.nombre).toBe(NOMBRE_ASISTENTE);
    expect(lista.reduce((s, c) => s + c.noLeidos, 0)).toBe(4);
  });

  it('hace eco local con el teléfono oculto y sin respuesta simulada', async () => {
    const { repo } = conReloj();
    const antes = await repo.mensajes('c-motos-del-valle');
    const m = await repo.enviarMensaje('c-motos-del-valle', 'Llámame al 310 123 4567');
    expect(m.texto).toBe('Llámame al [teléfono oculto]');
    expect(m.ocultos).toEqual(['telefono']);
    expect(m.estado).toBe('enviado');
    expect(await repo.mensajes('c-motos-del-valle')).toHaveLength(antes.length + 1);
  });

  it('no envía números de tarjeta ni escribe en un canal', async () => {
    const { repo } = conReloj();
    await expect(repo.enviarMensaje('asistente', '4111 1111 1111 1111')).rejects.toMatchObject({ codigo: 'bloqueado' });
    await expect(repo.enviarMensaje('canal-moto-yamaha-mt03', 'Hola')).rejects.toMatchObject({ codigo: 'bloqueado' });
  });

  it('el hilo del asistente empieza con su presentación como inteligencia artificial', async () => {
    const { repo } = conReloj();
    const [primero] = await repo.mensajes('asistente');
    expect(primero?.autor).toBe('asistente');
    expect(primero?.texto).toContain('una inteligencia artificial');
    expect(ETIQUETA_ASISTENTE).toBe('Inteligencia artificial');
  });
});

describe('asistente', () => {
  it('encuentra la regla sin tildes ni mayúsculas', async () => {
    const { repo } = conReloj();
    const r = await repo.preguntarAsistente('QUE GARANTIAS TIENE');
    expect(r.texto).toBe('Tiene las cinco garantías de Clover al día. Cada una tiene su comprobante en la ficha.');
    expect(r.garantiasDe).toBe(MOTO);
  });

  it('nunca recomienda números por suerte', async () => {
    const { repo } = conReloj();
    const r = await repo.preguntarAsistente('¿Qué número tiene más probabilidad?');
    expect(r.texto).toContain('No te recomiendo números por suerte');
    expect(r.confirmacion).toBeUndefined();
  });

  it('busca por presupuesto y dice por qué', async () => {
    const { repo } = conReloj();
    const r = await repo.preguntarAsistente('Busco una moto con boletos de menos de $ 100.000.');
    expect(r.rifas).toEqual([MOTO]);
    expect(r.texto).toContain('te interesan las motos');
  });

  it('para reservar pide confirmación y no reserva solo', async () => {
    const { repo } = conReloj();
    const [libre] = await repo.alAzar(MOTO, 1);
    if (!libre) throw new Error('Sin disponibles');
    const r = await repo.preguntarAsistente(`Quiero el ${libre}`);
    expect(r.texto).toBe(`Sí, el ${libre} está disponible. Este es el resumen:`);
    expect(r.confirmacion).toMatchObject({ accion: 'reservar', rifaId: MOTO, numeros: [libre] });
    expect((await repo.buscarNumero(MOTO, libre)).estado).toBe('disponible');
  });

  it('si el número ya no está libre, ofrece otros', async () => {
    const { repo } = conReloj();
    const r = await repo.preguntarAsistente('Quiero un boleto de la moto. ¿Está libre el 0427?');
    expect(r.texto).toMatch(/^El 0427 ya no está disponible\. Estos están libres: \d{4}, \d{4}, \d{4}\.$/);
    expect(r.confirmacion).toBeUndefined();
  });

  it('cuenta los boletos de Laura', async () => {
    const { repo } = conReloj();
    const r = await repo.preguntarAsistente('¿Cómo van mis boletos?');
    expect(r.texto).toBe('Tienes 4 boletos:');
    expect(r.boletos).toEqual(['b-0427', 'b-0037', 'b-0058', 'b-0012']);
  });

  it('responde por defecto cuando no entiende', async () => {
    const { repo } = conReloj();
    expect(await repo.preguntarAsistente('xyz')).toEqual(respuestaPorDefecto);
  });

  it('el guion no promete ganar', () => {
    for (const { respuesta } of guionAsistente) {
      expect(respuesta.texto).not.toMatch(/gana seguro|vas a ganar|tu suerte/i);
    }
  });
});

describe('sesión, preguntas y cuenta', () => {
  it('verifica el código de ejemplo', async () => {
    const { repo } = conReloj({ sesionIniciada: false });
    await expect(repo.verificarCodigo('laura@ejemplo.com', '000000')).rejects.toMatchObject({ codigo: 'codigo_invalido' });
    expect(await repo.verificarCodigo('laura@ejemplo.com', '123456')).toEqual({ existe: true });
    expect((await repo.sesion())?.alias).toBe('laura.r');
  });

  it('filtra las preguntas de la Moto', async () => {
    const { repo } = conReloj();
    expect(await repo.preguntas(MOTO)).toHaveLength(4);
    expect(await repo.preguntas(MOTO, { filtro: 'respondidas' })).toHaveLength(2);
    expect(await repo.preguntas(MOTO, { filtro: 'sin_responder' })).toHaveLength(1);
    await expect(repo.preguntar(MOTO, 'Llámenme al 310 123 4567 por favor')).rejects.toMatchObject({
      codigo: 'bloqueado',
    });
  });

  it('abre un reclamo con el número siguiente', async () => {
    const { repo } = conReloj();
    const { id } = await repo.abrirReclamo('Mi boleto', 'No me llegó el correo con mi boleto de la moto.');
    expect(id).toBe('REC-2026-0047');
    expect((await repo.cuenta()).reclamos[0]?.id).toBe('REC-2026-0047');
  });
});

describe('crearRepositorio', () => {
  it('usa los datos de ejemplo por defecto', () => {
    expect(crearRepositorio().modo).toBe('ejemplo');
  });

  it('con modo api usa la API y nunca datos de ejemplo', async () => {
    const api = crearRepositorio({ modo: 'api', baseUrl: 'http://localhost:8000' });
    expect(api.modo).toBe('api');
    expect((api as { faltantes?: string[] }).faltantes).toEqual([]);
  });
});

describe('comunidad y grupos', () => {
  it('sigue a compradores, pide entrar por enlace y administra el grupo', async () => {
    const { repo } = conReloj();
    await repo.seguir('andres-m', true);
    expect((await repo.seguidos()).map((p) => p.id)).toContain('andres-m');
    expect((await repo.comunidad()).personas.some((p) => p.id === 'tienda-motos-ya')).toBe(false);
    expect((await repo.buscarEnComunidad('car')).personas.map((p) => p.alias)).toEqual(['caro.g']);
    const g = await repo.grupoPorEnlace('M3D4L');
    expect(g.estado).toBe('miembro');
    await repo.quitarMiembro(g.id, 'caro-g');
    expect((await repo.grupo(g.id)).miembros.map((m) => m.id)).not.toContain('caro-g');
    await repo.salirDeGrupo(g.id);
    expect((await repo.unirseAGrupo(g.id, 'M3D4L')).estado).toBe('solicitado');
    expect(await repo.privacidad()).toMatchObject({ mostrarCiudad: false, mostrarGrupos: false, mostrarRifas: false });
    expect((await repo.entregasDeRifador('motos-del-valle')).length).toBeGreaterThan(0);
  });
});

describe('filtros del catálogo', () => {
  it('filtra por precio mínimo, lotería y tamaño', async () => {
    const { repo } = conReloj();
    const todas = await repo.rifas();
    const caras = await repo.rifas({ precioMinimo: 80000 });
    expect(caras.length).toBeGreaterThan(0);
    expect(caras.length).toBeLessThan(todas.length);
    expect(caras.every((r) => r.precioBoleto >= 80000)).toBe(true);

    const medellin = await repo.rifas({ loteria: 'Medellín' });
    expect(medellin.map((r) => r.id)).toContain(MOTO);
    expect(medellin.every((r) => r.loteria === 'Medellín')).toBe(true);

    const de1000 = await repo.rifas({ tamano: 'hasta_1000' });
    expect(de1000.map((r) => r.id)).toContain(MOTO);
    expect(de1000.every((r) => r.cantidadBoletos > 100 && r.cantidadBoletos <= 1000)).toBe(true);
    const de100 = await repo.rifas({ tamano: 'hasta_100' });
    expect(de100.every((r) => r.cantidadBoletos <= 100)).toBe(true);
    expect(de100.map((r) => r.id)).not.toContain(MOTO);
  });

  it('ordena por las más recientes', async () => {
    const { repo } = conReloj();
    const recientes = await repo.rifas({ orden: 'recientes' });
    expect(recientes).toHaveLength((await repo.rifas()).length);
  });
});

describe('cuenta, reclamos y verificador (última tanda)', () => {
  it('verifica el CLV-0311-9TX4 como anulado y trae los datos de la rifa', async () => {
    const { repo } = conReloj({ sesionIniciada: false });
    const r = await repo.verificarBoleto('CLV-0311-9TX4');
    expect(r.valido).toBe(true);
    if (!r.valido) return;
    expect(r.boleto).toMatchObject({ numero: '0311', estado: 'anulado' });
    expect(r.anulacion?.motivo).toBeTruthy();
    expect(r.rifa).toMatchObject({ id: MOTO, vendidos: 640, estado: 'en_venta', cifras: 4 });
    expect(r.rifa.reglaSorteo.cifrasQueCuentan).toBe(3);
    expect(r.rifa.cierreVentas).toMatch(/-05:00$/);
    const valido = await repo.verificarBoleto('CLV-0427-7KQ2');
    expect(valido.valido && valido.anulacion).toBeFalsy();
  });

  it('el reclamo del premio trae las fechas de cada paso y la declaración', async () => {
    const { repo } = conReloj();
    const r = await repo.reclamo('b-0058');
    expect(r.fechas?.identidad?.slice(0, 10)).toBe('2026-12-01');
    expect(r.fechas?.entrega?.slice(0, 10)).toBe('2026-12-01');
    expect(r.entrega?.confirmadaEn?.slice(0, 10)).toBe('2026-12-01');
    const subido = await repo.subirDeclaracion('b-0058', { nombre: 'declaracion.pdf', tamano: 245760 });
    expect(subido.declaracion).toEqual({ nombre: 'declaracion.pdf', tamano: 245760 });
  });

  it('actualiza la cuenta y lee un reclamo con sus mensajes', async () => {
    const { repo } = conReloj();
    const c = await repo.actualizarCuenta({ ciudad: 'Envigado', alias: 'lau.r' });
    expect(c).toMatchObject({ ciudad: 'Envigado', alias: 'lau.r', nombre: 'Laura' });
    await expect(repo.actualizarCuenta({ correo: 'no-es-correo' })).rejects.toMatchObject({ codigo: 'desconocido' });
    const detalle = await repo.reclamoCuenta('REC-2026-0012');
    expect(detalle.mensajes.map((m) => m.autor)).toEqual(['yo', 'soporte']);
    const { id } = await repo.abrirReclamo('Cobro', 'Me cobraron dos veces el mismo boleto de la moto.', MOTO);
    expect((await repo.reclamoCuenta(id)).mensajes[0]?.texto).toContain('dos veces');
    expect((await repo.escribirEnReclamo(id, 'Fue el 28 de noviembre.')).mensajes).toHaveLength(2);
    expect((await repo.cerrarReclamo(id)).estado).toBe('cerrado');
    await expect(repo.escribirEnReclamo(id, 'Otra cosa')).rejects.toThrow('ya está cerrado');
  });
});

describe('C16 con las reglas de la API (segunda ronda)', () => {
  it('con boletos a su nombre, el nombre no cambia (datos_nominativos)', async () => {
    const { repo } = conReloj();
    const e = await repo.actualizarCuenta({ nombre: 'Laura María' }).catch((x: unknown) => x);
    expect(e).toMatchObject({ codigo: 'datos_nominativos', detalle: { codigoApi: 'DATOS_NOMINATIVOS' } });
    // El mismo nombre no es un cambio.
    expect(await repo.actualizarCuenta({ nombre: 'Laura', apellido: 'Restrepo' })).toMatchObject({ nombre: 'Laura' });
  });

  it('el correo y el celular cambian solo con código', async () => {
    const { repo } = conReloj();
    await expect(repo.actualizarCuenta({ celular: '3105551234' })).rejects.toMatchObject({ codigo: 'desconocido' });
    await expect(repo.pedirCambioContacto('laura@ejemplo.com')).rejects.toMatchObject({ detalle: { codigoApi: 'MISMO_DESTINO' } });
    expect(await repo.pedirCambioContacto('3105551234')).toEqual({ enviadoA: '310 555 1234' });
    await expect(repo.confirmarCambioContacto('3105551234', '000000')).rejects.toMatchObject({ codigo: 'codigo_invalido' });
    await expect(repo.confirmarCambioContacto('3115551234', '123456')).rejects.toMatchObject({ codigo: 'codigo_invalido' });
    expect(await repo.confirmarCambioContacto('310 555 1234', '123456')).toMatchObject({ celular: '310 555 1234' });
    expect((await repo.sesion())?.celular).toBe('310 555 1234');
  });

  it('resultados y pasos del premio siempre quedan activas', async () => {
    const { repo } = conReloj();
    await repo.guardarNotificaciones({
      mensajes: false,
      canales: false,
      resultados: false,
      recordatorios: false,
      novedades: false,
      pasosPremio: false,
      correo: false,
    });
    expect((await repo.cuenta()).notificaciones).toMatchObject({ resultados: true, pasosPremio: true, mensajes: false });
  });

  it('con boletos por sortear la cuenta no se elimina (cuenta_con_boletos)', async () => {
    const { repo } = conReloj();
    await expect(repo.eliminarCuenta()).rejects.toMatchObject({ codigo: 'cuenta_con_boletos' });
    expect(await repo.sesion()).not.toBeNull();
  });
});

describe('categorías y disponibilidad en vivo (segunda ronda)', () => {
  it('trae la lista única y filtra por grupo, categorías y tramo', async () => {
    const { repo } = conReloj();
    const { grupos, categorias } = await repo.catalogoCategorias();
    expect(grupos.map((g) => g.nombre)).toEqual([
      'Motos',
      'Carros',
      'Tecnología',
      'Electrodomésticos',
      'Hogar',
      'Deportes y bicicletas',
      'Instrumentos musicales',
      'Videojuegos',
      'Herramientas',
      'Viajes',
    ]);
    expect(categorias).toHaveLength(11);
    const tecnologia = await repo.rifas({ grupo: 'tecnologia' });
    expect(tecnologia.map((r) => r.id)).toEqual(['portatil-14']);
    expect(tecnologia[0]).toMatchObject({ categoriaCodigo: 'computadores-y-tecnologia', grupo: 'tecnologia', grupoNombre: 'Tecnología' });
    expect((await repo.rifas({ categoria: 'Tecnología' })).map((r) => r.id)).toEqual(['portatil-14']);
    expect((await repo.rifas({ categorias: ['carros', 'Motos'] })).map((r) => r.id).sort()).toEqual([CARRO, MOTO].sort());
    expect((await repo.rifas({ cantidadMin: 101, cantidadMax: 1000 })).every((r) => r.cantidadBoletos === 1000)).toBe(true);
  });

  it('conteos y suscripción: emite al suscribirse y al reservar, pagar o liberar', async () => {
    const { repo } = conReloj();
    const inicial = await repo.conteos(MOTO);
    expect(inicial).toMatchObject({ rifaId: MOTO, emitidos: 1000, vendidos: 640, reservados: 18, disponibles: 342, ventasAbiertas: true });
    const vistos: { version: number; reservados: number; vendidos: number }[] = [];
    const cancelar = repo.suscribirConteos(MOTO, (c) => vistos.push(c));
    await new Promise((r) => setTimeout(r, 0));
    expect(vistos).toHaveLength(1);
    const [a = '', b = ''] = await repo.alAzar(MOTO, 2);
    const r1 = await repo.reservar(MOTO, [a]);
    expect(vistos.at(-1)).toMatchObject({ reservados: 19 });
    await repo.liberarReserva(r1.id);
    expect(vistos.at(-1)).toMatchObject({ reservados: 18 });
    const r2 = await repo.reservar(MOTO, [b]);
    await repo.pagar(r2.id, 'pse');
    expect(vistos.at(-1)).toMatchObject({ reservados: 18, vendidos: 641 });
    expect(new Set(vistos.map((v) => v.version)).size).toBe(vistos.length);
    cancelar();
    await repo.reservar(MOTO, await repo.alAzar(MOTO, 1));
    expect(vistos).toHaveLength(5);
  });

  it('al azar no repite los excluidos', async () => {
    const { repo } = conReloj();
    const primeros = await repo.alAzar(CARRO, 5);
    const otros = await repo.alAzar(CARRO, 5, primeros);
    expect(otros.some((n) => primeros.includes(n))).toBe(false);
  });
});
