/**
 * Transparencia del sorteo en el repositorio de API: mientras el módulo `transparencia` del backend no esté en el
 * contrato, todo se delega al respaldo y queda en `faltantes`; el mapeo tolerante lee las formas del backend
 * (`backend/app/modulos/transparencia/`: `rutas.py`, `sellado.estado_sello`, `verificador._respuesta`,
 * `publico.pagina_sorteo` y `publico.prueba_sorteo`).
 */
import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo } from '../ejemplo/repositorio';
import { RIFA_TRACER_ID } from '../ejemplo/transparencia';
import { verificarPruebaInclusion } from '../logica/transparencia';
import { construirArbolMerkle } from '../logica/transparencia';
import { sha256Hex } from '../logica/hash';
import { crearRepositorioApi, RUTAS_TRANSPARENCIA, rutaLista } from './index';
import { comprobacionDe, estadoSelloDe, paginaPublicaDe, selloDe, sorteoDe, verificacionSelloDe } from './mapeo-transparencia';

const METODOS = [
  'selloBoleto',
  'comprobarSello',
  'verificarBoletoPdf',
  'reportarArchivo',
  'sorteo',
  'suscribirSorteo',
  'paginaPublicaSorteo',
  'recordarSorteo',
] as const;

function repoSinRed(conRespaldo = true) {
  const llamadas: string[] = [];
  const repo = crearRepositorioApi({
    baseUrl: 'http://127.0.0.1:8000',
    fetch: (async (url: string) => {
      llamadas.push(String(url));
      throw new Error('sin red en esta prueba');
    }) as unknown as typeof fetch,
    ...(conRespaldo ? { respaldo: crearRepositorioEjemplo({ ahora: () => new Date('2026-12-01T10:05:00-05:00') }) } : {}),
    EventSource: null,
  });
  return { repo, llamadas };
}

describe('API · transparencia todavía sin contrato', () => {
  it('las rutas no están en «listo»: los ocho métodos quedan en faltantes', () => {
    for (const ruta of Object.values(RUTAS_TRANSPARENCIA)) expect(rutaLista(ruta)).toBe(false);
    const { repo } = repoSinRed();
    expect(repo.faltantes).toEqual(expect.arrayContaining([...METODOS]));
  });

  it('delega al respaldo sin llamar a la red', async () => {
    const { repo, llamadas } = repoSinRed();
    expect((await repo.selloBoleto('b-0427')).estado).toBe('sellado');
    expect(await repo.comprobarSello('CLV-0427-7KQ2')).toMatchObject({ encontrado: true, resultado: 'valido_sellado' });
    expect(await repo.verificarBoletoPdf('boleto-0472.pdf')).toMatchObject({ resultado: 'no_coincide' });
    expect((await repo.sorteo(RIFA_TRACER_ID, { simular: 'resultado' })).resultado?.numero).toBe('31508');
    expect((await repo.paginaPublicaSorteo(RIFA_TRACER_ID)).enlace).toBe('https://sorteos.clover.co/RF-00231');
    expect(await repo.recordarSorteo(RIFA_TRACER_ID, true)).toEqual({ activo: true, minutosAntes: 15 });
    const vistos: string[] = [];
    const cancelar = repo.suscribirSorteo(RIFA_TRACER_ID, (s) => vistos.push(s.momento));
    await new Promise((r) => setTimeout(r, 10));
    cancelar();
    expect(vistos).toEqual(['antes']);
    expect(llamadas).toHaveLength(0);
  });

  it('sin respaldo: no_implementado', async () => {
    const { repo } = repoSinRed(false);
    await expect(repo.selloBoleto('b-0427')).rejects.toMatchObject({ codigo: 'no_implementado' });
    const errores: unknown[] = [];
    repo.suscribirSorteo('RF-00231', () => undefined, (e) => errores.push(e));
    await new Promise((r) => setTimeout(r, 5));
    expect(errores).toHaveLength(1);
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
        qr: `https://clover.co/verificador/CLV-0427-7KQ2?h=${HUELLA}`,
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
      enlaceQr: `https://clover.co/verificador/CLV-0427-7KQ2?h=${HUELLA}`,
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

  it('en vivo, esperando el número (TC4b)', () => {
    const s = sorteoDe({
      enlace: 'https://sorteos.clover.co/RF-00231',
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
    expect(s.transmision?.redes.map((r) => r.nombre)).toEqual(['YouTube', 'Facebook']);
    expect(s.comoSeElige?.pasos[0]?.titulo).toBe('Se cierra la lista');
    expect(s.numeroAleatorio).toBeUndefined();
    expect(s.resultado).toBeUndefined();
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
    expect(s.detallesTecnicos).toMatchObject({ bloque: '[n.º de bloque]', confirmacionesPedidas: '[n]' });
    expect(s.pasos[1]?.en).toBe('2027-02-05T20:00:00-05:00');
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
    const p = paginaPublicaDe({ enlace: 'https://sorteos.clover.co/RF-00231', dominio_nota: 'La norma pide…', rifa, tipo_sorteo: 'gna', regla, sorteo: { estado: 'armado' } });
    expect(p).toMatchObject({ enlace: 'https://sorteos.clover.co/RF-00231', momento: 'antes', tusBoletos: [] });
  });
});
