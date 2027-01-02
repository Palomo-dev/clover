/**
 * Transparencia del sorteo en el repositorio de API: rutas del contrato y mapeo tolerante de las formas del backend
 * (`backend/app/modulos/transparencia/`: `rutas.py`, `sellado.estado_sello`, `verificador._respuesta`,
 * `publico.pagina_sorteo` y `publico.prueba_sorteo`).
 */
import { describe, expect, it } from 'vitest';
import { sesionReproductor } from '../transparencia';
import { verificarPruebaInclusion } from '../logica/transparencia';
import { construirArbolMerkle } from '../logica/transparencia';
import { sha256Hex } from '../logica/hash';
import { RUTAS_TRANSPARENCIA, rutaLista } from './index';
import { errorDe, repoDePrueba } from './prueba-servidor';
import { comprobacionDe, estadoSelloDe, huellaSorteo, paginaPublicaDe, selloDe, sorteoDe, verificacionSelloDe } from './mapeo-transparencia';

describe('API · transparencia', () => {
  it('las rutas están en «listo»; solo el aviso de un país no tiene ruta', () => {
    for (const ruta of Object.values(RUTAS_TRANSPARENCIA)) expect(rutaLista(ruta), ruta).toBe(true);
    expect(repoDePrueba().repo.faltantes).toEqual([]);
  });

  it('el sello pide sesión y sale de su ruta', async () => {
    const { repo, llamadas } = repoDePrueba({ 'GET /boletos/B-1/sello': { cuerpo: { numero: 15, codigo: 'ENSAYO-CLV-0015-4A3V', sello: estadoSello } } });
    expect(await repo.selloBoleto('B-1')).toMatchObject({ estado: 'sellado', numero: '0015', codigo: 'CLV-0015-4A3V' });
    expect(llamadas.map((l) => l.ruta)).toEqual(['/boletos/B-1/sello']);
    expect((await errorDe(repoDePrueba({}, { sinSesion: true }).repo.selloBoleto('B-1'))).codigo).toBe('sin_sesion');
  });
});

// ---- Mapeo tolerante, con respuestas con la forma del backend -----------------------------------

const HUELLA = 'a3f91c078e2d4b19c05f7a3691e8d2b407c3f5a16b9e2d084f17c6a39d2e5e2b';
const OTRAS = ['x', 'y', 'z'].map(sha256Hex);
const ARBOL = construirArbolMerkle([HUELLA, ...OTRAS]);

/** `sellado.estado_sello` (sellado). */
const estadoSello = {
  estado: 'sellado',
  estado_texto: 'Sellado',
  huella: HUELLA,
  huella_guardada_en: '2026-11-30T21:46:00-05:00',
  registro: 'bitcoin',
  registro_texto: 'Registro público de Bitcoin, con OpenTimestamps',
  ensayo: false,
  lote: 'L-0412',
  sellado_junto_con: 3,
  raiz: ARBOL.raiz,
  prueba_merkle: ARBOL.pruebas[0],
  transaccion: '5c1e' + '0'.repeat(56) + 'b07a',
  enviado_en: '2026-11-30T21:50:00-05:00',
  bloque: 978416,
  fecha_bloque: '2026-11-30T23:58:00-05:00',
  sellado_en: '2026-11-30T23:58:00-05:00',
  confirmacion: 'confirmado',
  url_bloque: 'https://explorador.ejemplo/block/978416',
  tiene_ots: true,
  intentos: 1,
  intentos_maximos: 6,
  proximo_intento_en: null,
  aviso_horas: 24,
};

describe('mapeo · sello (GET /boletos/{id}/sello)', () => {
  it('lee el sello, la prueba de Merkle y la línea de tiempo', () => {
    const s = selloDe(
      {
        boleto_id: 'B-1',
        codigo: 'CLV-0427-7KQ2',
        numero: 427,
        rifa: 'Moto Yamaha MT-03 2027',
        sello: estadoSello,
        qr: `https://goclover.app/verificador/CLV-0427-7KQ2?h=${HUELLA}`,
        linea_de_tiempo: [
          { paso: 'Compra', en: '2026-11-30T21:46:00-05:00', hecho: true },
          { paso: 'Sello público', en: '2026-11-30T23:58:00-05:00', hecho: true },
          { paso: 'Sorteo', en: null, hecho: false },
        ],
        que_prueba: ['Que tu boleto existía con estos datos en esa fecha.'],
      },
      'B-1',
      'http://api',
    );
    expect(s).toMatchObject({
      boletoId: 'B-1',
      estado: 'sellado',
      etiquetaTalon: 'Sello público · bloque 978.416',
      selladoJuntoCon: 3,
      registro: { nombre: 'Registro público de Bitcoin', bloque: 978416, confirmado: true, enlacePrueba: 'http://api/boletos/B-1/sello/prueba.ots' },
      enlaceQr: `https://goclover.app/verificador/CLV-0427-7KQ2?h=${HUELLA}`,
    });
    expect(s.prueba && verificarPruebaInclusion(s.prueba)).toBe(true);
    expect(s.pasos.map((p) => [p.titulo, p.estado])).toEqual([
      ['Compra', 'hecho'],
      ['Sello público', 'hecho'],
      ['Sorteo', 'pendiente'],
    ]);
    expect(s.pasos[2]?.en).toBeUndefined();
  });

  it('pendiente se muestra como sellando; demorado trae la demora; lo que falta no rompe', () => {
    expect(estadoSelloDe('pendiente')).toBe('sellando');
    const demorado = selloDe({ sello: { ...estadoSello, estado: 'demorado', proximo_intento_en: '2026-12-01T02:10:00-05:00', intentos: 3 } }, 'B-1');
    expect(demorado.demora).toMatchObject({ intentos: 3, proximoIntento: '2026-12-01T02:10:00-05:00', avisoHoras: 24 });
    expect(demorado.selladoEn).toBeUndefined();
    const vacio = selloDe({}, 'B-2');
    expect(vacio).toMatchObject({ boletoId: 'B-2', estado: 'sellando', pasos: [] });
    expect(vacio.prueba).toBeUndefined();
  });
});

describe('mapeo · verificador (GET /verificador/{codigo}/sello, POST /verificador/pdf)', () => {
  it('PDF que no coincide: diferencias, boleto real y aviso', () => {
    const v = verificacionSelloDe({
      resultado: 'no_coincide',
      titulo: 'Este boleto no coincide',
      comprobado_con: 'pdf',
      codigo: 'CLV-0427-7KQ2',
      consultado_en: '2026-12-01T10:12:00-05:00',
      huellas: { calculada_ahora: '71be' + '1'.repeat(56) + '0c94', sellada: HUELLA, coinciden: false, explicacion: 'No son iguales.' },
      diferencias: [
        { dato: 'Número', clave: 'numero', en_archivo: '0472', sellado: '0427' },
        { dato: 'Titular', clave: 'titular', en_archivo: 'Carlos M.', sellado: 'Laura R.' },
      ],
      boleto: { rifa: 'Moto Yamaha MT-03 2027', numero_texto: '0427', titular: 'Laura R.', rifador: 'Motos del Valle S.A.S.', rifador_verificado: true },
      sello_publico: { ...estadoSello, prueba_merkle_valida: true },
      archivo: { nombre: 'boleto-0472.pdf', tamano_bytes: 180000, hash: 'ab', guardado: false },
      aviso: 'No uses este archivo como prueba. Si te lo vendieron o te lo pasaron como boleto ganador, no pagues nada y repórtalo.',
      boleto_real: { numero: '0427', titular: 'Laura R.' },
      comprobarlo_sin_clover: ['Descarga los datos del boleto y su prueba.'],
    });
    expect(v).toMatchObject({
      encontrado: true,
      resultado: 'no_coincide',
      comprobadoCon: 'pdf',
      diferencias: [{ dato: 'Número', enArchivo: '0472', sellado: '0427' }, { dato: 'Titular' }],
      boletoReal: { numero: '0427', titular: 'Laura R.' },
      aviso: { titulo: 'No uses este archivo como prueba' },
      archivo: { nombre: 'boleto-0472.pdf', tamanoBytes: 180000, guardado: false },
      pruebaValida: true,
      datos: { rifa: 'Moto Yamaha MT-03 2027', numero: '0427', rifadorVerificado: true },
    });
  });

  it('válido y sellando, sin campos opcionales', () => {
    const c = comprobacionDe({
      resultado: 'valido_sellando',
      codigo: 'CLV-0427-7KQ2',
      huellas: { calculada_ahora: HUELLA, sellada: HUELLA, coinciden: true },
      sello_publico: { estado: 'sellando', huella: HUELLA, huella_guardada_en: '2026-11-30T21:46:00-05:00' },
    });
    expect(c).toMatchObject({ resultado: 'valido_sellando', titulo: 'Boleto válido · sello en camino', comprobadoCon: 'codigo' });
    expect(c.sello.estado).toBe('sellando');
    expect(c.archivo).toBeUndefined();
    expect(c.aviso).toBeUndefined();
  });
});

describe('mapeo · sorteo (GET /rifas/{codigo}/sorteo-en-vivo y /prueba-sorteo)', () => {
  it('en una rifa de 1.000 el número ganador se escribe como el boleto, para que quien ganó se entere', () => {
    const s = sorteoDe({
      rifa: { codigo: 'RF-1', nombre: 'Moto', boletos: 1000 },
      tipo_sorteo: 'gna',
      regla: { cifras: 3 },
      tus_boletos: ['427'],
      sorteo: { intento: 1, momento: 'resultado', estado: 'ganador' },
      resultado: { numero_aleatorio: '98765432427', ultimas_cifras: '427', cifras: 3, numero_ganador: '427', vendido: true },
      intentos: [{ intento: 1, estado: 'ganador', numero_ganador: '427' }],
    });
    expect(s.resultado?.numero).toBe('0427');
    expect(s.tusBoletos).toContain(s.resultado?.numero);
    expect(s.intentos[0]?.numero).toBe('0427');
  });

  const rifa = {
    codigo: 'RF-00231',
    nombre: 'Yamaha Tracer 9 GT 2027',
    rifador: 'Motos del Valle S.A.S.',
    ciudad: 'Cali',
    autorizacion: 'Res. 0000 de 2026',
    boletos: 100000,
    vendidos: 71904,
    valor_boleto: 2000,
    premio: 82000000,
    fecha_sorteo: '2027-02-05T20:00:00-05:00',
    cierre_ventas: '2027-02-04T20:00:00-05:00',
  };
  const regla = {
    tipo: 'gna',
    titulo: 'Un número que nadie puede elegir',
    cifras: 5,
    universo: 'emitidos',
    pasos: ['Se cierra la lista: al cierre de ventas sellamos la lista.', 'El número sale en vivo: a la hora autorizada.', 'Las últimas 5 cifras: si ese boleto se vendió, gana.'],
    sin_vender: 'No hay ganador en ese intento.',
    variante: 'Sortear entre todos los números emitidos, como dice la norma (p. 36).',
  };
  const numero = '5927401833654190277461509322841765938051294673150873622018449305127' + '31508';

  it('con video de verdad trae la señal al aire, y cambiar de señal se nota', () => {
    const crudo = (video: unknown) => sorteoDe({ rifa, tipo_sorteo: 'gna', regla, sorteo: { momento: 'en_vivo', estado: 'solicitado' }, transmision: { estado: 'en_vivo', video, destinos: [{ clave: 'pagina' }] } });
    const una = crudo('https://stream.mux.com/uno.m3u8');
    expect(una.transmision).toMatchObject({ video: 'https://stream.mux.com/uno.m3u8', redes: [], dondeVerlo: 'Aquí en Clover.' });
    expect(huellaSorteo(una)).not.toBe(huellaSorteo(crudo('https://stream.mux.com/dos.m3u8')));
    expect(crudo('javascript:alert(1)').transmision?.video).toBeUndefined();
    expect(sesionReproductor()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('en vivo, esperando el número (TC4b)', () => {
    const s = sorteoDe({
      enlace: 'https://goclover.app/sorteos/RF-00231',
      rifa,
      tipo_sorteo: 'gna',
      regla,
      tus_boletos: ['00427'],
      sorteo: { intento: 1, momento: 'en_vivo', estado: 'solicitado', estado_texto: 'Esperando respuesta', hora_autorizada: rifa.fecha_sorteo },
      transmision: {
        estado: 'en_vivo',
        en_vivo: true,
        reconectando: false,
        senal: 'principal',
        conectados: 3218,
        portada: { titulo: 'Yamaha Tracer 9 GT 2027' },
        destinos: [{ clave: 'pagina' }, { clave: 'youtube', nombre: 'YouTube' }, { clave: 'facebook', nombre: 'Facebook' }],
      },
      pasos: [
        { paso: 1, titulo: 'Lista de vendidos sellada', hecho: true, detalle: '71.904 boletos · huella c81d…44f0' },
        { paso: 2, titulo: 'Número pedido', hecho: true, hora: '20:00:00' },
        { paso: 3, titulo: 'Esperando el número con su prueba', hecho: false },
      ],
      resultado: null,
      intentos: [],
    });
    expect(s).toMatchObject({
      tipo: 'numero_aleatorio',
      momento: 'en_vivo',
      estado: 'solicitado',
      tusBoletos: ['00427'],
      rifa: { codigo: 'RF-00231', cantidadBoletos: 100000, precioBoleto: 2000, valorPremio: 82000000, cifras: 5 },
      transmision: { estado: 'en_vivo', conectados: 3218 },
      comoSeElige: { universo: 'emitidos' },
    });
    // El servidor no manda el enlace de esas redes: el botón no sale (antes abría Clover).
    expect(s.transmision).toMatchObject({ redes: [], dondeVerlo: 'Aquí en Clover.' });
    expect(s.transmision?.video).toBeUndefined();
    expect(s.comoSeElige?.pasos[0]?.titulo).toBe('Se cierra la lista');
    expect(s.numeroAleatorio).toBeUndefined();
    expect(s.resultado).toBeUndefined();
  });

  it('una red del en vivo sale solo con su enlace de verdad', () => {
    const destinos = [
      { clave: 'youtube', nombre: 'YouTube', enlace: 'https://www.youtube.com/watch?v=abc' },
      { clave: 'facebook', nombre: 'Facebook', enlace: '/sorteos/RF-00231' },
    ];
    const s = sorteoDe({ rifa, tipo_sorteo: 'gna', regla, sorteo: { momento: 'en_vivo', estado: 'solicitado' }, transmision: { estado: 'en_vivo', reconectando: true, destinos } });
    expect(s.transmision?.redes).toEqual([{ red: 'youtube', nombre: 'YouTube', enlace: 'https://www.youtube.com/watch?v=abc' }]);
    expect(s.transmision?.corte?.texto).toMatch(/o en las redes\.$/);
    const sinRedes = sorteoDe({ rifa, tipo_sorteo: 'gna', regla, sorteo: { momento: 'en_vivo', estado: 'solicitado' }, transmision: { estado: 'en_vivo', reconectando: true, destinos: [] } });
    expect(sinRedes.transmision?.corte?.texto).toMatch(/aquí abajo\.$/);
  });

  it('con el número al azar propio dice la ronda del faro y no nombra un contrato que no hay', () => {
    const s = sorteoDe(
      { rifa, tipo_sorteo: 'gna', regla, sorteo: { momento: 'resultado', estado: 'ganador' }, resultado: { numero_aleatorio: numero, ultimas_cifras: '31508', cifras: 5, numero_ganador: '31508', vendido: true } },
      {
        datos: {
          transaccion: 'faro-36361013-aa', solicitud: 'azar-36361013-bb', contrato: null, auditoria: null, red: 'Faro público drand (quicknet)', servicio: 'Número al azar de Clover', explorador: 'https://faro.example/36361013', ensayo: false,
          prueba: { tipo: 'FARO_PUBLICO', ronda: 36361013, semilla: 'RF-00231|1|c81d|36361013' },
        },
        comprobarlo: ['Abre la ronda 36361013 del faro público.', 'Calcula el SHA-256.', 'Toma las últimas 5 cifras.', 'Busca ese número.'],
      },
    );
    const d = s.detallesTecnicos;
    expect(d).toMatchObject({ faro: { ronda: '36361013', semilla: 'RF-00231|1|c81d|36361013' }, red: 'Faro público drand (quicknet)' });
    expect(d?.auditoria).toBeUndefined();
    expect(d?.pasos.map((p) => p.titulo)).toEqual(['Mira la ronda 36361013 del faro', 'Repite la cuenta', 'Saca el boleto', 'Búscalo en la lista']);
    expect(JSON.stringify([d?.pasos, d?.enlaces])).not.toMatch(/contrato/i);
    expect(s.numeroAleatorio?.fuente).toMatchObject({ enlaceExplorador: 'https://faro.example/36361013', servicio: 'Número al azar de Clover' });
  });

  it('resultado con su prueba (TC4c, TC3b) y señal caída', () => {
    const resultado = {
      numero_aleatorio: numero,
      ultimas_cifras: '31508',
      cifras: 5,
      universo: 'emitidos',
      numero_ganador: '31508',
      vendido: true,
      ganador_publico: 'Ana P.',
      transaccion: '0x7f3c' + '0'.repeat(56) + 'a9e1',
      recibido_en: '2027-02-05T20:01:29-05:00',
      prueba_verificada: true,
    };
    const prueba = {
      pasos: [{ titulo: 'Lista de vendidos sellada', hora: '04/02/2027 · 20:00' }, { titulo: 'Número pedido, en vivo', hora: '2027-02-05T20:00:00-05:00' }],
      datos: { transaccion: resultado.transaccion, solicitud: '0x19aa', contrato: '0x4b21', red: '[por definir]', servicio: 'Chainlink VRF', lista_huella: 'c81d', solicitud_en: '2027-02-05T20:00:00-05:00', ensayo: true },
    };
    const base = { rifa, tipo_sorteo: 'gna', regla, sorteo: { momento: 'resultado', estado: 'ganador' }, resultado, transmision: { estado: 'finalizada' } };
    const s = sorteoDe(base, prueba);
    expect(s).toMatchObject({ momento: 'resultado', resultado: { numero: '31508', vendido: true, ganador: { titular: 'Ana P.' } }, ensayo: true });
    expect(s.numeroAleatorio).toMatchObject({ ultimasCifras: '31508', solicitadoEn: '2027-02-05T20:00:00-05:00', fuente: { servicio: 'Chainlink VRF' } });
    expect(s.detallesTecnicos).toMatchObject({ bloque: 'No disponible', confirmacionesPedidas: 'No disponible', red: 'No disponible' });
    expect(s.pasos).toMatchObject([
      { estado: 'hecho', en: '2027-02-04T20:00:00-05:00' },
      { estado: 'hecho', en: '2027-02-05T20:00:00-05:00' },
    ]);
    const caida = sorteoDe({ ...base, sorteo: { momento: 'en_vivo', estado: 'solicitado' }, resultado: null, transmision: { estado: 'en_vivo', reconectando: true, senal: 'alterna' } });
    expect(caida.transmision).toMatchObject({ estado: 'reconectando', senal: 'alterna', corte: { titulo: 'La transmisión se cortó un momento' } });
  });

  it('lotería (TC4f) y página pública (TC5a)', () => {
    const s = sorteoDe({
      rifa: { ...rifa, boletos: 1000 },
      tipo_sorteo: 'loteria',
      regla: { tipo: 'loteria', titulo: 'Esta rifa se sortea con la lotería (medellin)', cifras: 3, nota: 'Con lotería la norma no exige transmisión.' },
      loteria: { loteria: 'Medellín', numero_ganador: null },
    });
    expect(s).toMatchObject({ tipo: 'loteria', momento: 'antes', conLoteria: { cifras: 3 } });
    expect(s.transmision).toBeUndefined();
    const p = paginaPublicaDe({ enlace: 'https://goclover.app/sorteos/RF-00231', dominio_nota: 'La norma pide…', rifa, tipo_sorteo: 'gna', regla, sorteo: { estado: 'armado' } });
    expect(p).toMatchObject({ enlace: 'https://goclover.app/sorteos/RF-00231', momento: 'antes', tusBoletos: [] });
  });
});
