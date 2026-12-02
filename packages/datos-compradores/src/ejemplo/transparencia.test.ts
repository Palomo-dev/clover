import { describe, expect, it, vi } from 'vitest';
import { ErrorDatos } from '../repositorio';
import { huellaCorta, relojSorteo, ultimasCifras, verificarPruebaInclusion } from '../logica/transparencia';
import { crearRepositorioEjemplo, type OpcionesEjemplo } from './repositorio';
import { BOLETO_TRACER_LAURA, NUMERO_AZAR_SIN_VENDER, NUMERO_AZAR_TRACER, RIFA_TRACER_CODIGO, RIFA_TRACER_ID } from './transparencia';

const HOY = new Date('2026-12-01T10:05:00-05:00');
const repoCon = (o: OpcionesEjemplo = {}) => crearRepositorioEjemplo({ ahora: () => HOY, ...o });

describe('TC1 · sello del boleto 0427 de la MT-03', () => {
  it('TC1a sellado: bloque 978.416, junto con 1.284 boletos más, prueba que verifica', async () => {
    const s = await repoCon().selloBoleto('b-0427');
    expect(s).toMatchObject({
      estado: 'sellado',
      titulo: 'Tu boleto tiene sello público',
      etiquetaTalon: 'Sello público · bloque 978.416',
      codigo: 'CLV-0427-7KQ2',
      selladoEn: '2026-11-30T23:58:00-05:00',
      selladoJuntoCon: 1284,
      registro: { nombre: 'Registro público de Bitcoin', detalle: 'Bitcoin, con OpenTimestamps', bloque: 978416, confirmado: true },
    });
    expect(huellaCorta(s.huella)).toBe('a3f9…5e2b');
    expect(huellaCorta(s.registro.transaccion ?? '')).toBe('5c1e…b07a');
    expect(s.prueba && verificarPruebaInclusion(s.prueba)).toBe(true);
    expect(s.prueba?.pasos).toHaveLength(11);
    expect(s.pasos.map((p) => p.titulo)).toEqual(['Compra', 'Huella guardada', 'Sello público']);
    expect(s.pasos[2]?.detalle).toBe('bloque 978.416');
    expect(s.quePrueba[0]).toBe('Que tu boleto existía con estos datos el 30/11/2026.');
    expect(s.explicacionLote).toContain('«Sellado junto con 1.284 boletos más»');
  });

  it('TC1b sellando y TC1d demorado (por llamada o por opción del ejemplo)', async () => {
    const sellando = await repoCon().selloBoleto('b-0427', { simular: 'sellando' });
    expect(sellando).toMatchObject({ estado: 'sellando', etiquetaTalon: 'Sello público en camino', registro: { confirmado: false } });
    expect(sellando.selladoEn).toBeUndefined();
    expect(sellando.registro.bloque).toBeUndefined();
    expect(sellando.pasos.map((p) => [p.titulo, p.estado])).toEqual([
      ['Huella guardada', 'hecho'],
      ['Enviada al registro público', 'en_curso'],
      ['Sello confirmado', 'pendiente'],
    ]);
    const demorado = await repoCon({ transparencia: { sello: 'demorado' } }).selloBoleto('b-0427');
    expect(demorado).toMatchObject({
      estado: 'demorado',
      titulo: 'El sello público se está demorando',
      demora: { intentos: 3, proximoIntento: '2026-12-01T02:10:00-05:00', avisoHoras: 24 },
      garantia: { titulo: 'Tu boleto es válido y participa' },
    });
    expect(demorado.garantia.texto).toContain('desde el 30/11/2026 · 21:46');
  });

  it('los demás boletos tienen sello determinista; pide sesión y que el boleto sea suyo', async () => {
    const a = await repoCon().selloBoleto('b-0058');
    const b = await repoCon().selloBoleto('b-0058');
    expect(a).toEqual(b);
    expect(a.prueba && verificarPruebaInclusion(a.prueba)).toBe(true);
    expect((await repoCon().selloBoleto(BOLETO_TRACER_LAURA)).numero).toBe('00427');
    await expect(repoCon({ sesionIniciada: false }).selloBoleto('b-0427')).rejects.toMatchObject({ codigo: 'sin_sesion' });
    await expect(repoCon().selloBoleto('b-9999')).rejects.toBeInstanceOf(ErrorDatos);
  });
});

describe('TC2 · verificador público con sello', () => {
  it('TC2b por código: válido y sellado, con los datos del boleto', async () => {
    const v = await repoCon({ sesionIniciada: false }).comprobarSello('clv-0427-7kq2');
    expect(v.encontrado).toBe(true);
    if (!v.encontrado) return;
    expect(v).toMatchObject({
      resultado: 'valido_sellado',
      titulo: 'Boleto válido y sellado',
      comprobadoCon: 'codigo',
      huellas: { coinciden: true },
      pruebaValida: true,
      datos: {
        rifa: 'Moto Yamaha MT-03 2027',
        numero: '0427',
        titular: 'Laura R.',
        documentoTerminaEn: '4821',
        vendidoEn: '2026-11-30T21:46:00-05:00',
        municipio: 'Medellín (Antioquia)',
        valor: 80000,
        tipoSorteo: 'Lotería tradicional',
        valorPremio: 32000000,
        rifador: 'Motos del Valle S.A.S.',
        autorizacion: 'Res. 0000 de 2026',
        estado: 'Vendido · participa',
      },
    });
    expect(v.huellas.explicacion).toBe(
      'Calculamos la huella con los datos de abajo y la comparamos con la que quedó sellada el 30/11/2026. Son iguales: el boleto no se alteró.',
    );
    expect(v.comprobarloSinClover[2]?.detalle).toBe('Deben decir 978.416 y 30/11/2026.');
    expect('boletoId' in v.sello).toBe(false);
  });

  it('por QR: con la huella del QR; si no es la sellada, no coincide', async () => {
    const repo = repoCon();
    const bien = await repo.comprobarSello('CLV-0427-7KQ2', { huella: 'a3f91c078e2d4b19c05f7a3691e8d2b407c3f5a16b9e2d084f17c6a39d2e5e2b' });
    expect(bien).toMatchObject({ encontrado: true, resultado: 'valido_sellado', comprobadoCon: 'qr' });
    const mal = await repo.comprobarSello('CLV-0427-7KQ2', { huella: 'f'.repeat(64) });
    expect(mal).toMatchObject({ encontrado: true, resultado: 'no_coincide', diferencias: [{ dato: 'Huella del QR' }] });
  });

  it('código mal escrito o inexistente: encontrado false', async () => {
    expect(await repoCon().comprobarSello('CLV-427')).toMatchObject({ encontrado: false, motivo: 'formato' });
    expect(await repoCon().comprobarSello('CLV-0000-ZZZZ')).toMatchObject({ encontrado: false, motivo: 'no_existe' });
  });

  it('TC2d por PDF: boleto-0427.pdf comprobado (212 KB, no se guarda)', async () => {
    const v = await repoCon().verificarBoletoPdf('boleto-0427.pdf');
    expect(v).toMatchObject({
      encontrado: true,
      resultado: 'valido_sellado',
      comprobadoCon: 'pdf',
      archivo: { nombre: 'boleto-0427.pdf', tamanoBytes: 212 * 1024, guardado: false },
    });
  });

  it('TC2c el PDF no coincide: boleto-0472.pdf, otro número y otro titular', async () => {
    const v = await repoCon().verificarBoletoPdf({ nombre: 'boleto-0472.pdf', tamano: 180_000 });
    expect(v.encontrado).toBe(true);
    if (!v.encontrado) return;
    expect(v.resultado).toBe('no_coincide');
    expect(v.titulo).toBe('Este boleto no coincide');
    expect(v.diferencias).toEqual([
      { dato: 'Número', clave: 'numero', enArchivo: '0472', sellado: '0427' },
      { dato: 'Titular', clave: 'titular', enArchivo: 'Carlos M.', sellado: 'Laura R.' },
      { dato: 'Huella', clave: 'huella', enArchivo: '71be…0c94', sellado: 'a3f9…5e2b' },
    ]);
    expect(v.huellas.explicacion).toBe(
      'El código CLV-0427-7KQ2 existe, pero el archivo tiene datos distintos a los que quedaron sellados. Alguien lo cambió después de emitido.',
    );
    expect(v.boletoReal).toEqual({ numero: '0427', titular: 'Laura R.' });
    expect(v.aviso?.texto).toContain('El boleto real es el 0427 a nombre de Laura R.');
    expect(await repoCon().reportarArchivo({ codigo: v.codigo, diferencias: v.diferencias })).toMatchObject({
      id: 'RPA-0001',
      mensaje: 'Gracias. El reporte va al equipo de Clover y queda en la bitácora que revisa la autoridad.',
    });
    // También se fuerza con la opción.
    expect(await repoCon().verificarBoletoPdf('boleto-0427.pdf', { simular: 'no_coincide' })).toMatchObject({ resultado: 'no_coincide' });
  });

  it('PDF que no es boleto, que no existe o que pesa demasiado', async () => {
    expect(await repoCon().verificarBoletoPdf('foto.jpg')).toMatchObject({ encontrado: false, motivo: 'no_es_boleto' });
    expect(await repoCon().verificarBoletoPdf('boleto-9999.pdf')).toMatchObject({ encontrado: false, motivo: 'no_existe' });
    expect(await repoCon().verificarBoletoPdf({ nombre: 'boleto-0427.pdf', tamano: 6 * 1024 * 1024 })).toMatchObject({
      encontrado: false,
      motivo: 'muy_grande',
    });
  });

  it('verificarBoleto (C15) trae el sello con su prueba', async () => {
    const v = await repoCon({ sesionIniciada: false }).verificarBoleto('CLV-0427-7KQ2');
    expect(v.valido && v.sello?.resultado).toBe('valido_sellado');
    const anulado = await repoCon().verificarBoleto('CLV-0311-9TX4');
    expect(anulado.valido && anulado.sello).toBeUndefined();
  });
});

describe('TC3–TC5 · sorteo con número aleatorio de la Yamaha Tracer 9 GT 2027', () => {
  it('TC3a cómo se elige: tres pasos, un ejemplo y entre todos los emitidos', async () => {
    const s = await repoCon().sorteo(RIFA_TRACER_ID);
    expect(s.rifa).toMatchObject({
      nombre: 'Yamaha Tracer 9 GT 2027',
      codigo: 'RF-00231',
      cantidadBoletos: 100000,
      precioBoleto: 2000,
      valorPremio: 82000000,
      fechaSorteo: '2027-02-05T20:00:00-05:00',
      cifras: 5,
    });
    expect(s.tipo).toBe('numero_aleatorio');
    expect(s.comoSeElige?.pasos.map((p) => p.titulo)).toEqual(['Se cierra la lista', 'El número sale en vivo', 'Las últimas 5 cifras']);
    expect(s.comoSeElige?.universo).toBe('emitidos');
    expect(s.comoSeElige?.ejemplo.ultimasCifras).toBe('31508');
  });

  it('TC4a antes: recordatorio, tu boleto 00427 y la cuenta regresiva', async () => {
    const ahora = new Date('2027-02-03T15:29:00-05:00');
    const repo = crearRepositorioEjemplo({ ahora: () => ahora });
    const s = await repo.sorteo(RIFA_TRACER_ID);
    expect(s).toMatchObject({ momento: 'antes', tusBoletos: ['00427'], recordatorio: { activo: false, minutosAntes: 15 } });
    expect(s.listaSellada).toMatchObject({ vendidos: 71904, emitidos: 100000 });
    expect(s.transmision).toMatchObject({ estado: 'programada', transmite: 'clover' });
    expect(s.transmision?.redes.map((r) => r.nombre)).toEqual(['YouTube', 'Facebook']);
    expect(relojSorteo(ahora, s.horaAutorizada).etiqueta).toBe('Faltan 2 días, 4 horas y 31 minutos');
    expect(await repo.recordarSorteo(RIFA_TRACER_CODIGO, true)).toEqual({ activo: true, minutosAntes: 15 });
    expect((await repo.sorteo(RIFA_TRACER_ID)).recordatorio?.activo).toBe(true);
    // Sin sesión: sin boletos ni recordatorio.
    const publico = await crearRepositorioEjemplo({ ahora: () => ahora, sesionIniciada: false }).sorteo(RIFA_TRACER_ID);
    expect(publico.tusBoletos).toEqual([]);
    expect(publico.recordatorio).toBeUndefined();
  });

  it('TC4b en vivo: número pedido a las 20:00:00, esperando, 3.218 conectados', async () => {
    const s = await repoCon().sorteo(RIFA_TRACER_ID, { simular: 'en_vivo' });
    expect(s).toMatchObject({ momento: 'en_vivo', estado: 'solicitado', confirmaciones: { recibidas: 1, pedidas: 3 } });
    expect(s.transmision).toMatchObject({ estado: 'en_vivo', senal: 'principal', conectados: 3218 });
    expect(s.pasos.map((p) => p.estado)).toEqual(['hecho', 'hecho', 'en_curso', 'pendiente']);
    expect(s.pasos[0]?.detalle).toBe('71.904 boletos · huella c81d…44f0');
    expect(s.pasos[1]).toMatchObject({ en: '2027-02-05T20:00:00-05:00', detalle: 'transacción 0x19aa…c3e5' });
    expect(s.numeroAleatorio).toBeUndefined();
  });

  it('TC4d se cayó la señal: reconectando por la alterna; el sorteo sigue', async () => {
    const s = await repoCon({ transparencia: { sorteo: 'senal_caida' } }).sorteo(RIFA_TRACER_ID);
    expect(s.momento).toBe('en_vivo');
    expect(s.transmision).toMatchObject({ estado: 'reconectando', senal: 'alterna', aviso: 'Pasando a la señal alterna' });
    expect(s.transmision?.corte?.titulo).toBe('La transmisión se cortó un momento');
  });

  it('TC4c y TC3b resultado: gana el 31508 (Ana P.); Laura no', async () => {
    const s = await repoCon().sorteo(RIFA_TRACER_ID, { simular: 'resultado' });
    expect(s).toMatchObject({ momento: 'resultado', estado: 'ganador', estadoTexto: 'Ganador vendido' });
    expect(s.resultado).toMatchObject({ numero: '31508', vendido: true, ganador: { titular: 'Ana P.' }, entregaPremio: 'pendiente' });
    expect(s.numeroAleatorio?.valor).toBe(NUMERO_AZAR_TRACER);
    expect(ultimasCifras(s.numeroAleatorio?.valor ?? '', 5)).toBe(s.resultado?.numero);
    expect(s.numeroAleatorio).toMatchObject({ solicitadoEn: '2027-02-05T20:00:00-05:00', recibidoEn: '2027-02-05T20:01:29-05:00' });
    expect(huellaCorta(s.numeroAleatorio?.fuente.transaccion ?? '')).toBe('0x7f3c…a9e1');
    expect(s.numeroAleatorio?.fuente).toMatchObject({ servicio: 'Chainlink VRF', red: '[por definir]' });
    expect(s.tusBoletos.includes(s.resultado?.numero ?? '')).toBe(false);
    expect(s.pasos.map((p) => p.titulo)).toEqual([
      'Lista de vendidos sellada',
      'Número pedido, en vivo',
      'Número recibido con su prueba',
      'Ganador: el boleto 31508',
    ]);
    expect(s.transmision).toMatchObject({ estado: 'finalizada', inicio: '2027-02-05T20:00:00-05:00', fin: '2027-02-05T20:14:00-05:00' });
    // TC3c detalles técnicos, con los marcadores del diseño.
    expect(s.detallesTecnicos).toMatchObject({
      bloque: '[n.º de bloque]',
      confirmacionesPedidas: '[n]',
      auditoria: { firma: '[firma auditora]', fecha: '12/2026' },
      huellaLista: 'c81d0e5a29f7b3c16d48e0a2b75c19f30e2a84d6f1c39b705a6e2d189b0344f0',
    });
    expect(huellaCorta(s.detallesTecnicos?.contrato ?? '')).toBe('0x4b21…77d0');
  });

  it('TC4e número sin vender: 86203, próximo a reprogramar', async () => {
    const s = await repoCon().sorteo(RIFA_TRACER_ID, { simular: 'sin_vender' });
    expect(s).toMatchObject({ momento: 'sin_vender', estado: 'sin_vender', resultado: { numero: '86203', vendido: false } });
    expect(ultimasCifras(NUMERO_AZAR_SIN_VENDER, 5)).toBe('86203');
    expect(s.reprogramacion).toEqual({
      estadoTexto: 'Próximo a reprogramar',
      nuevaFechaTexto: 'La define la autoridad',
      aviso: 'No tienes que hacer nada. Te avisamos la nueva fecha apenas la autoricen.',
    });
    expect(s.resultado?.ganador).toBeUndefined();
  });

  it('sin forzar, el escenario sale del reloj', async () => {
    const en = (iso: string) => crearRepositorioEjemplo({ ahora: () => new Date(iso) }).sorteo(RIFA_TRACER_ID);
    expect((await en('2027-02-05T19:59:00-05:00')).momento).toBe('antes');
    expect((await en('2027-02-05T20:00:30-05:00')).momento).toBe('en_vivo');
    expect((await en('2027-02-05T20:01:35-05:00')).numeroAleatorio?.ultimasCifras).toBe('31508');
    expect((await en('2027-02-05T20:05:00-05:00')).momento).toBe('resultado');
  });

  it('TC5a página pública: en vivo, número recibido y verificando el boleto 31508', async () => {
    const p = await repoCon({ sesionIniciada: false }).paginaPublicaSorteo(RIFA_TRACER_CODIGO, { simular: 'numero_recibido' });
    expect(p.enlace).toBe('https://sorteos.clover.co/RF-00231');
    expect(p.notaDominio).toContain('dentro del dominio principal que registre el Operador Tecnológico');
    expect(p.pie).toBe('Los resultados quedan guardados aquí y en la cadena de bloques.');
    expect(p.numeroAleatorio?.ultimasCifras).toBe('31508');
    expect(p.resultado).toBeUndefined();
    expect(p.pasos.map((x) => [x.titulo, x.estado])).toEqual([
      ['Lista sellada', 'hecho'],
      ['Número pedido', 'hecho'],
      ['Número recibido', 'hecho'],
      ['Verificando el boleto 31508', 'en_curso'],
    ]);
    expect(p.tusBoletos).toEqual([]);
  });

  it('TC4f la MT-03 se sortea con la Lotería de Medellín, sin transmisión de Clover', async () => {
    const s = await repoCon().sorteo('moto-yamaha-mt03');
    expect(s).toMatchObject({ tipo: 'loteria', momento: 'antes', tusBoletos: ['0427'] });
    expect(s.transmision).toBeUndefined();
    expect(s.conLoteria).toMatchObject({
      titulo: 'Esta rifa se sortea con la Lotería de Medellín',
      explicacion:
        'El sorteo lo hace y lo transmite la lotería, no Clover. Gana el boleto que coincide con las últimas 3 cifras del premio mayor.',
      enlaceResultados: { texto: 'Resultados de la Lotería de Medellín' },
    });
    expect(s.conLoteria?.despues).toHaveLength(3);
    await expect(repoCon().sorteo('no-existe')).rejects.toMatchObject({ codigo: 'no_encontrado' });
  });

  it('suscribirSorteo avisa al suscribirse, al cambiar el recordatorio y con el guion en vivo', async () => {
    vi.useFakeTimers();
    try {
      const repo = repoCon({ transparencia: { sorteo: 'antes', guionSorteoMs: 1000 } });
      const vistos: string[] = [];
      const cancelar = repo.suscribirSorteo(RIFA_TRACER_ID, (s) => vistos.push(`${s.momento}${s.numeroAleatorio ? '+n' : ''}`));
      await vi.advanceTimersByTimeAsync(0);
      expect(vistos).toEqual(['antes']);
      await vi.advanceTimersByTimeAsync(5000);
      expect(vistos).toEqual(['antes', 'en_vivo', 'en_vivo+n', 'resultado+n']);
      await repo.recordarSorteo(RIFA_TRACER_ID, true);
      expect(vistos).toHaveLength(5);
      cancelar();
      await repo.recordarSorteo(RIFA_TRACER_ID, false);
      expect(vistos).toHaveLength(5);
    } finally {
      vi.useRealTimers();
    }
  });
});
