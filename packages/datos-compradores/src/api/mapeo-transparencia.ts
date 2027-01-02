/**
 * Mapeo tolerante de la transparencia del sorteo (TC1–TC5): JSON del módulo `transparencia` del backend → tipos de
 * `../transparencia`. El módulo se está construyendo (`backend/app/modulos/transparencia/`) y todavía no está en
 * `docs/api/openapi.json`, así que aquí no hay tipos generados: se lee con cuidado, cada campo por su nombre del
 * backend y con valores por defecto, para que una respuesta incompleta no rompa la pantalla.
 *
 * Formas leídas (de `rutas.py`, `sellado.estado_sello`, `verificador._respuesta` y `publico.pagina_sorteo` /
 * `publico.prueba_sorteo`):
 * - `GET /boletos/{boleto_id}/sello` → `selloDe`;
 * - `GET /verificador/{codigo}/sello` y `POST /verificador/pdf` → `verificacionSelloDe`;
 * - `GET /rifas/{codigo}/sorteo-en-vivo` (+ `GET /rifas/{codigo}/prueba-sorteo`) → `sorteoDe`, `paginaPublicaDe`.
 */
import type { FechaISO, Id } from '../tipos';
import { loteriaDe, textoNumero } from './mapeo';
import type {
  ComprobacionSello,
  DatosBoletoSellado,
  DetallesTecnicosSorteo,
  DiferenciaSello,
  EstadoSello,
  EstadoSorteoAleatorio,
  MomentoSorteo,
  NumeroAleatorio,
  PaginaPublicaSorteo,
  PasoMerkle,
  PasoTransparencia,
  RecordatorioSorteo,
  RegistroPublico,
  ResultadoComprobacion,
  SelloBoleto,
  SorteoRifa,
  TransmisionSorteo,
  VerificacionSello,
} from '../transparencia';
import {
  AVISO_DEMORA_SELLO,
  DATOS_DE_LA_HUELLA,
  TEXTOS_SELLO,
  etiquetaTalonSello,
  explicacionLoteSello,
  garantiaSello,
  quePruebaSello,
  ultimasCifras,
} from '../logica/transparencia';

type Objeto = Record<string, unknown>;

const obj = (x: unknown): Objeto => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Objeto) : {});
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const texto = (x: unknown): string | undefined => (typeof x === 'string' && x !== '' ? x : typeof x === 'number' ? String(x) : undefined);
const numero = (x: unknown): number | undefined => {
  if (typeof x === 'number' && Number.isFinite(x)) return x;
  if (typeof x === 'string' && /^\d+$/.test(x)) return Number(x);
  return undefined;
};
const sinCeroX = (h: string) => h.replace(/^0x/i, '').toLowerCase();

/** Quita las claves con `undefined` (las pantallas preguntan `'campo' in x` o `x.campo !== undefined`). */
function limpio<T extends object>(x: T): T {
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;
}

/** Une la base de la API con una ruta relativa («/boletos/…/prueba.ots»). */
function absoluta(base: string | undefined, ruta: string | undefined): string | undefined {
  if (!ruta) return undefined;
  if (/^[a-z][a-z0-9+.-]*:/i.test(ruta) || !base) return ruta;
  return `${base.replace(/\/+$/, '')}${ruta.startsWith('/') ? '' : '/'}${ruta}`;
}

// ---------------------------------------------------------------------------------------------
// Sello (TC1)

/** `pendiente` (huella guardada, aún sin lote) se muestra como `sellando`: el boleto ya es válido. */
export function estadoSelloDe(x: unknown): EstadoSello {
  if (x === 'sellado') return 'sellado';
  if (x === 'demorado' || x === 'fallido' || x === 'con_falla') return 'demorado';
  return 'sellando';
}

function pasosMerkleDe(x: unknown): PasoMerkle[] {
  return lista(x)
    .map(obj)
    .map((p) => ({ lado: p.lado === 'izq' ? ('izq' as const) : ('der' as const), hash: sinCeroX(texto(p.hash) ?? '') }))
    .filter((p) => p.hash.length > 0);
}

function registroDe(s: Objeto, estado: EstadoSello, base?: string, enlacePrueba?: string): RegistroPublico {
  const textoRegistro = texto(s.registro_texto) ?? '';
  const esBitcoin = s.registro === 'bitcoin' || /bitcoin/i.test(textoRegistro);
  const bloque = numero(s.bloque);
  const confirmado = estado === 'sellado' || s.confirmacion === 'confirmado';
  return limpio({
    nombre: esBitcoin ? 'Registro público de Bitcoin' : textoRegistro || 'Registro público',
    detalle: esBitcoin ? 'Bitcoin, con OpenTimestamps' : textoRegistro || 'Registro público',
    corto: esBitcoin ? 'Bitcoin · OpenTimestamps' : undefined,
    bloque,
    fechaBloque: texto(s.fecha_bloque) ?? texto(s.sellado_en),
    transaccion: texto(s.transaccion),
    enlaceBloque: absoluta(base, texto(s.url_bloque)),
    enlacePrueba: s.tiene_ots === true ? absoluta(base, enlacePrueba) : undefined,
    confirmado,
    ensayo: s.ensayo === true ? true : undefined,
  });
}

/** Lo común del sello (en `/boletos/{id}/sello` viene en `sello`; en el verificador, en `sello_publico`). */
function selloComun(
  s: Objeto,
  extra: { boletoId?: Id; rifaId?: Id; numero?: string; codigo?: string; base?: string; enlacePrueba?: string },
): Omit<SelloBoleto, 'boletoId' | 'pasos'> & { boletoId?: Id } {
  const estado = estadoSelloDe(s.estado);
  const huella = sinCeroX(texto(s.huella) ?? '');
  const huellaGuardadaEn = texto(s.huella_guardada_en) ?? '';
  const selladoEn = texto(s.sellado_en);
  const juntos = numero(s.sellado_junto_con);
  const raiz = texto(s.raiz);
  const pasos = pasosMerkleDe(s.prueba_merkle);
  const registro = registroDe(s, estado, extra.base, extra.enlacePrueba);
  return limpio({
    boletoId: extra.boletoId,
    rifaId: extra.rifaId ?? '',
    numero: extra.numero ?? '',
    codigo: extra.codigo ?? '',
    estado,
    ...TEXTOS_SELLO[estado],
    etiquetaTalon: etiquetaTalonSello(estado, registro.bloque),
    huella,
    huellaGuardadaEn,
    enviadoEn: texto(s.enviado_en),
    selladoEn: estado === 'sellado' ? selladoEn : undefined,
    lote: texto(s.lote),
    selladoJuntoCon: juntos,
    prueba: raiz && huella ? { huella, pasos, raiz: sinCeroX(raiz) } : undefined,
    registro,
    demora:
      estado === 'demorado'
        ? limpio({
            motivo: TEXTOS_SELLO.demorado.explicacion,
            intentos: numero(s.intentos) ?? 0,
            proximoIntento: texto(s.proximo_intento_en),
            avisoHoras: numero(s.aviso_horas) ?? 24,
            aviso: AVISO_DEMORA_SELLO,
          })
        : undefined,
    quePrueba: quePruebaSello(selladoEn || huellaGuardadaEn || new Date().toISOString()),
    datosDeLaHuella: DATOS_DE_LA_HUELLA,
    explicacionLote: explicacionLoteSello(juntos ?? 0),
    garantia: garantiaSello(huellaGuardadaEn || new Date().toISOString()),
  });
}

/** «2026-12-26T20:00:26-05:00» o «24/12/2026 · 23:00» (hora de Colombia) → ISO; una hora suelta no alcanza. */
function fechaDeHora(hora: string | undefined): string | undefined {
  if (hora?.includes('T')) return hora;
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) · (\d{2}:\d{2})$/.exec(hora ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00-05:00` : undefined;
}

/** `GET|PUT|DELETE /rifas/{codigo}/recordatorio`. */
export function recordatorioDe(x: unknown): RecordatorioSorteo {
  const r = obj(x);
  return limpio({ activo: r.activo === true, avisaEn: texto(r.avisa_en), texto: texto(r.texto) });
}

function pasoDe(x: unknown): PasoTransparencia {
  const p = obj(x);
  // El paso a paso de la prueba solo trae lo que ya pasó, sin `hecho` ni `estado`.
  const hecho = p.hecho === true || p.estado === 'hecho' || (p.hecho === undefined && p.estado === undefined);
  return limpio({
    titulo: texto(p.titulo) ?? texto(p.paso) ?? '',
    estado: hecho ? ('hecho' as const) : p.estado === 'en_curso' ? ('en_curso' as const) : ('pendiente' as const),
    en: texto(p.en) ?? fechaDeHora(texto(p.hora)),
    detalle: texto(p.detalle),
  });
}

/** `GET /boletos/{boleto_id}/sello` → `SelloBoleto`. `base`: la dirección de la API, para los enlaces relativos. */
export function selloDe(json: unknown, boletoId: Id, base?: string): SelloBoleto {
  const r = obj(json);
  const s = obj(r.sello);
  const comun = selloComun(s, {
    boletoId: texto(r.boleto_id) ?? boletoId,
    rifaId: texto(r.rifa_codigo) ?? texto(r.rifa_id) ?? '',
    // Sin la rifa no se sabe cuántas cifras lleva: al menos 4, como los boletos.
    numero: texto(r.numero_texto) ?? (numero(r.numero) !== undefined ? textoNumero(numero(r.numero) ?? 0, 4) : (texto(r.numero) ?? '')),
    codigo: texto(r.codigo) ?? '',
    base,
    enlacePrueba: `/boletos/${boletoId}/sello/prueba.ots`,
  });
  const pasos = lista(r.linea_de_tiempo).map(pasoDe);
  return limpio({
    ...comun,
    boletoId: comun.boletoId ?? boletoId,
    pasos,
    quePrueba: lista(r.que_prueba).length > 0 ? lista(r.que_prueba).map((x) => String(x)) : comun.quePrueba,
    datosDeLaHuella: texto(r.datos_de_la_huella) ?? comun.datosDeLaHuella,
    enlaceQr: texto(r.qr),
    enlacePdf: absoluta(base, `/boletos/${boletoId}/comprobante.pdf`),
  });
}

// ---------------------------------------------------------------------------------------------
// Verificador (TC2)

function resultadoComprobacionDe(x: unknown, coinciden: boolean, estado: EstadoSello): ResultadoComprobacion {
  if (x === 'no_coincide' || !coinciden) return 'no_coincide';
  if (x === 'valido_sellado') return 'valido_sellado';
  if (x === 'valido_sellando') return 'valido_sellando';
  return estado === 'sellado' ? 'valido_sellado' : 'valido_sellando';
}

function diferenciaDe(x: unknown): DiferenciaSello {
  const d = obj(x);
  return limpio({
    dato: texto(d.dato) ?? texto(d.clave) ?? '',
    clave: texto(d.clave),
    enArchivo: texto(d.en_archivo) ?? '',
    sellado: texto(d.sellado) ?? '',
  });
}

function datosDe(n: Objeto, codigo: string): DatosBoletoSellado {
  const loteria = texto(n.loteria) ? loteriaDe(texto(n.loteria)) : undefined;
  return limpio({
    rifa: texto(n.rifa) ?? '',
    numero: texto(n.numero_texto) ?? texto(n.numero) ?? codigo,
    titular: texto(n.titular) ?? '',
    documentoTerminaEn: texto(n.documento_termina_en),
    tipoDocumento: texto(n.tipo_documento),
    vendidoEn: texto(n.comprado_en) ?? '',
    canal: texto(n.canal) ?? 'Clover',
    municipio: texto(n.municipio),
    valor: numero(n.valor) ?? 0,
    tipoSorteo: n.tipo_sorteo === 'gna' || n.tipo_sorteo === 'numero_aleatorio' ? 'Número aleatorio' : 'Lotería tradicional',
    fechaSorteo: texto(n.fecha_sorteo) ?? '',
    loteria,
    premio: texto(n.premio) ?? texto(n.rifa) ?? '',
    valorPremio: numero(n.valor_premio) ?? 0,
    caducaPremio: texto(n.caduca_premio) ?? 'Un año después del sorteo',
    rifador: texto(n.rifador) ?? '',
    rifadorVerificado: n.rifador_verificado === true,
    autorizacion: texto(n.autorizacion) ?? '',
    estado: texto(n.estado_boleto_texto) ?? '',
  });
}

/** Comprobación del verificador (`_respuesta` del backend) → `ComprobacionSello`. */
export function comprobacionDe(json: unknown, base?: string): ComprobacionSello {
  const r = obj(json);
  const h = obj(r.huellas);
  const s = obj(r.sello_publico);
  const codigo = texto(r.codigo) ?? '';
  const nucleo = obj(r.boleto);
  const sello = selloComun(s, {
    codigo,
    rifaId: texto(nucleo.rifa_codigo) ?? '',
    numero: texto(nucleo.numero_texto) ?? '',
    base,
    enlacePrueba: `/verificador/${codigo}/prueba.ots`,
  });
  const diferencias = lista(r.diferencias).map(diferenciaDe);
  const coinciden = h.coinciden !== false && diferencias.length === 0;
  const resultado = resultadoComprobacionDe(r.resultado, coinciden, sello.estado);
  const forma = r.comprobado_con === 'qr' || r.comprobado_con === 'pdf' ? r.comprobado_con : 'codigo';
  const archivo = obj(r.archivo);
  const real = obj(r.boleto_real);
  const avisoTexto = texto(r.aviso);
  return limpio({
    resultado,
    titulo:
      texto(r.titulo) ??
      (resultado === 'no_coincide' ? 'Este boleto no coincide' : resultado === 'valido_sellado' ? 'Boleto válido y sellado' : 'Boleto válido · sello en camino'),
    comprobadoCon: forma,
    codigo,
    comprobadoEn: texto(r.consultado_en) ?? new Date().toISOString(),
    huellas: {
      calculada: sinCeroX(texto(h.calculada_ahora) ?? texto(r.huella_archivo) ?? ''),
      sellada: sinCeroX(texto(h.sellada) ?? sello.huella),
      coinciden,
      explicacion: texto(h.explicacion) ?? '',
    },
    diferencias,
    datos: datosDe(nucleo, codigo),
    sello: { ...sello, pasos: [] },
    pruebaValida: typeof s.prueba_merkle_valida === 'boolean' ? s.prueba_merkle_valida : undefined,
    archivo: texto(archivo.nombre) || numero(archivo.tamano_bytes) !== undefined
      ? limpio({
          nombre: texto(archivo.nombre) ?? 'boleto.pdf',
          tamanoBytes: numero(archivo.tamano_bytes),
          hash: texto(archivo.hash),
          guardado: false as const,
        })
      : undefined,
    boletoReal: texto(real.numero) ? { numero: String(real.numero), titular: texto(real.titular) ?? '' } : undefined,
    aviso: avisoTexto
      ? avisoTexto.startsWith('No uses este archivo como prueba.')
        ? { titulo: 'No uses este archivo como prueba', texto: avisoTexto.replace(/^No uses este archivo como prueba\.\s*/, '') }
        : { titulo: 'Atención', texto: avisoTexto }
      : undefined,
    comprobarloSinClover: lista(r.comprobarlo_sin_clover).map((x, i) => ({
      titulo: ['Descarga los datos y la prueba', 'Calcula la huella', 'Ábrela en un verificador independiente'][i] ?? `Paso ${i + 1}`,
      detalle: String(x),
    })),
    privacidad: texto(r.privacidad) ?? 'Mostramos el titular con iniciales y los últimos cuatro dígitos del documento.',
  });
}

/** Lo mismo, con la marca `encontrado: true` (los errores de la API se traducen en `api/index.ts`). */
export function verificacionSelloDe(json: unknown, base?: string): VerificacionSello {
  return { encontrado: true, ...comprobacionDe(json, base) };
}

// ---------------------------------------------------------------------------------------------
// Sorteo (TC3, TC4, TC5)

const ESTADOS_GNA: readonly EstadoSorteoAleatorio[] = [
  'programado',
  'armando',
  'armado',
  'solicitado',
  'sin_respuesta',
  'ganador',
  'sin_vender',
  'detenido',
  'suspendido',
  'no_armado',
  'reprogramado',
];

function estadoGnaDe(x: unknown): EstadoSorteoAleatorio {
  return ESTADOS_GNA.includes(x as EstadoSorteoAleatorio) ? (x as EstadoSorteoAleatorio) : 'programado';
}

function momentoDe(x: unknown, estado: EstadoSorteoAleatorio): MomentoSorteo {
  if (x === 'antes' || x === 'en_vivo' || x === 'resultado' || x === 'sin_vender' || x === 'reprogramar') return x;
  if (estado === 'solicitado' || estado === 'sin_respuesta') return 'en_vivo';
  if (estado === 'ganador') return 'resultado';
  if (estado === 'sin_vender') return 'sin_vender';
  if (estado === 'detenido' || estado === 'suspendido' || estado === 'no_armado' || estado === 'reprogramado') return 'reprogramar';
  return 'antes';
}

function transmisionDe(x: unknown): TransmisionSorteo | undefined {
  const t = obj(x);
  if (Object.keys(t).length === 0) return undefined;
  const estadoCrudo = texto(t.estado);
  const estado: TransmisionSorteo['estado'] =
    t.reconectando === true
      ? 'reconectando'
      : estadoCrudo === 'en_vivo' || estadoCrudo === 'finalizada' || estadoCrudo === 'cancelada'
        ? estadoCrudo
        : 'programada';
  const portada = obj(t.portada);
  const grabacion = obj(t.grabacion);
  // Una red sale solo con su enlace de verdad: sin él, el botón llevaría a Clover otra vez.
  const redes = lista(t.destinos)
    .map(obj)
    .filter((d) => d.clave === 'youtube' || d.clave === 'facebook')
    .map((d) => ({
      red: d.clave as 'youtube' | 'facebook',
      nombre: texto(d.nombre) ?? (d.clave === 'youtube' ? 'YouTube' : 'Facebook'),
      enlace: texto(d.enlace) ?? texto(d.url) ?? '',
    }))
    .filter((d) => /^https:\/\//.test(d.enlace));
  return limpio({
    transmite: 'clover' as const,
    estado,
    senal: t.senal === 'alterna' ? ('alterna' as const) : ('principal' as const),
    video: /^https:\/\//.test(texto(t.video) ?? '') ? texto(t.video) : undefined,
    conectados: numero(t.conectados),
    portada: {
      etiqueta: texto(portada.etiqueta) ?? 'Sorteo con número aleatorio',
      titulo: texto(portada.titulo) ?? '',
      descripcion: texto(portada.descripcion) ?? '',
    },
    redes,
    inicio: texto(t.inicio),
    fin: texto(t.fin),
    grabacion:
      numero(grabacion.duracion_segundos) !== undefined
        ? limpio({ enlace: texto(grabacion.enlace), duracionSegundos: numero(grabacion.duracion_segundos) ?? 0, huella: texto(grabacion.huella) })
        : undefined,
    aviso: texto(t.aviso_pantalla) ?? (estado === 'reconectando' ? 'Pasando a la señal alterna' : undefined),
    corte:
      estado === 'reconectando'
        ? {
            titulo: 'La transmisión se cortó un momento',
            texto:
              redes.length > 0
                ? 'El sorteo sigue igual: el número no sale del video. Si la imagen no vuelve, mira el paso a paso aquí abajo o en las redes.'
                : 'El sorteo sigue igual: el número no sale del video. Si la imagen no vuelve, mira el paso a paso aquí abajo.',
          }
        : undefined,
    dondeVerlo: redes.length > 0 ? 'Aquí en Clover y al mismo tiempo en estas redes. Es la misma señal.' : 'Aquí en Clover.',
  });
}

/** Lo que la API no trae se dice así: nunca un valor de relleno. */
const SIN_DATO = 'No disponible';
/** El servidor marca entre corchetes lo que todavía no tiene («[por definir]»). */
const oSinDato = (x: unknown): string => {
  const t = texto(x);
  return t && !/^\[.*\]$/.test(t) ? t : SIN_DATO;
};

function numeroAleatorioDe(res: Objeto, datos: Objeto, cifras: number, pedidoEn?: string): NumeroAleatorio | undefined {
  const valor = texto(res.numero_aleatorio) ?? texto(datos.numero_aleatorio);
  if (!valor || !/^\d+$/.test(valor)) return undefined;
  const c = numero(res.cifras) ?? cifras;
  return {
    valor,
    ultimasCifras: texto(res.ultimas_cifras) ?? ultimasCifras(valor, c),
    cifras: c,
    solicitadoEn: texto(datos.solicitud_en) ?? texto(res.solicitado_en) ?? pedidoEn ?? '',
    recibidoEn: texto(res.recibido_en) ?? texto(datos.fecha_hora) ?? '',
    fuente: limpio({
      servicio: oSinDato(datos.servicio),
      red: oSinDato(datos.red),
      transaccion: texto(res.transaccion) ?? texto(datos.transaccion),
      solicitud: texto(datos.solicitud),
      contrato: texto(datos.contrato),
      enlaceExplorador: texto(datos.explorador),
      pruebaVerificada: res.prueba_verificada === true || datos.prueba_verificada === true,
      ensayo: datos.ensayo === true ? true : undefined,
    }),
  };
}

function detallesDe(datos: Objeto, cifras: number, ganador: string | undefined, comprobarlo: string[]): DetallesTecnicosSorteo | undefined {
  if (!texto(datos.transaccion) && !texto(datos.solicitud)) return undefined;
  const auditoria = obj(datos.auditoria);
  const prueba = obj(datos.prueba);
  const semilla = texto(prueba.semilla);
  const faro = prueba.tipo === 'FARO_PUBLICO' && semilla ? { ronda: String(prueba.ronda), semilla } : undefined;
  return {
    contrato: oSinDato(datos.contrato),
    solicitud: texto(datos.solicitud) ?? '',
    respuesta: texto(datos.transaccion) ?? '',
    bloque: oSinDato(datos.bloque),
    confirmacionesPedidas: oSinDato(datos.confirmaciones_pedidas),
    huellaLista: texto(datos.lista_huella) ?? '',
    red: oSinDato(datos.red),
    servicio: oSinDato(datos.servicio),
    ...(faro ? { faro } : { auditoria: { firma: oSinDato(auditoria.firma ?? datos.auditoria), fecha: texto(auditoria.fecha) ?? '' } }),
    pasos: faro ? pasosDelFaro(faro, comprobarlo) : [
      { titulo: 'Abre la respuesta en el explorador', detalle: 'Verás el número al azar y que el contrato aceptó su prueba.' },
      { titulo: `Toma las últimas ${cifras} cifras`, detalle: ganador ? `En decimal. Deben dar ${ganador}.` : 'En decimal.' },
      {
        titulo: ganador ? `Busca el ${ganador} en la lista` : 'Busca ese número en la lista',
        detalle: 'Descarga la lista de vendidos y compara su huella con la de arriba.',
      },
    ],
    enlaces: [{ texto: 'Lista de vendidos (números, sin nombres)' }, ...(faro ? [] : [{ texto: 'Código del contrato y su auditoría' }])],
  };
}

/** Los pasos que manda el servidor («Abre la ronda…», «Calcula el SHA-256…»), con un título corto cada uno. */
function pasosDelFaro(faro: { ronda: string }, comprobarlo: string[]): { titulo: string; detalle: string }[] {
  const titulos = [`Mira la ronda ${faro.ronda} del faro`, 'Repite la cuenta', 'Saca el boleto', 'Búscalo en la lista'];
  return comprobarlo.map((detalle, i) => ({ titulo: titulos[i] ?? `Paso ${i + 1}`, detalle }));
}

/**
 * `GET /rifas/{codigo}/sorteo-en-vivo` (y, si se pidió, `GET /rifas/{codigo}/prueba-sorteo` como `prueba`) →
 * `SorteoRifa`.
 */
export function sorteoDe(json: unknown, prueba?: unknown): SorteoRifa {
  const r = obj(json);
  const rifa = obj(r.rifa);
  const regla = obj(r.regla);
  const s = obj(r.sorteo);
  const res = obj(r.resultado);
  const p = obj(prueba);
  const datos = obj(p.datos);
  const cifras = numero(regla.cifras) ?? numero(res.cifras) ?? 5;
  const tipo = r.tipo_sorteo === 'gna' || regla.tipo === 'gna' ? ('numero_aleatorio' as const) : ('loteria' as const);
  const estado = estadoGnaDe(s.estado);
  const momento = tipo === 'loteria' ? (obj(r.loteria).numero_ganador ? 'resultado' : 'antes') : momentoDe(s.momento, estado);
  const codigo = texto(rifa.codigo) ?? '';
  const lv = obj(r.lista_vendidos);
  const numeroAzar = tipo === 'numero_aleatorio' ? numeroAleatorioDe(res, datos, cifras, fechaDeHora(texto(obj(lista(p.pasos).find((x) => /^Número pedido/.test(texto(obj(x).titulo) ?? ''))).hora))) : undefined;
  // El ganador se escribe como en el boleto (0427): «427» no sería igual a ninguno de los tuyos.
  const cifrasBoleto = Math.max(4, String((numero(rifa.boletos) ?? 1) - 1).length);
  const comoBoleto = (x: unknown) => (/^\d+$/.test(texto(x) ?? '') ? textoNumero(Number(x), cifrasBoleto) : texto(x));
  const ganador = comoBoleto(res.numero_ganador);
  const loteria = obj(r.loteria);
  const pasosRegla = lista(regla.pasos).map((x) => String(x));
  const salida: SorteoRifa = limpio({
    rifa: limpio({
      id: codigo,
      codigo: codigo || undefined,
      nombre: texto(rifa.nombre) ?? '',
      rifador: texto(rifa.rifador) ?? '',
      ciudad: texto(rifa.ciudad),
      autorizacion: texto(rifa.autorizacion) ?? '',
      cantidadBoletos: numero(rifa.boletos) ?? 0,
      vendidos: numero(rifa.vendidos),
      precioBoleto: numero(rifa.valor_boleto) ?? 0,
      valorPremio: numero(rifa.premio) ?? 0,
      fechaSorteo: texto(rifa.fecha_sorteo) ?? '',
      cierreVentas: texto(rifa.cierre_ventas) ?? '',
      cifras: Math.max(4, cifras),
      loteria: texto(loteria.loteria) ? loteriaDe(texto(loteria.loteria)) : undefined,
    }),
    tipo,
    momento,
    estado: tipo === 'numero_aleatorio' ? estado : undefined,
    estadoTexto: texto(s.estado_texto) ?? (momento === 'resultado' ? 'Resultado confirmado' : 'Programado'),
    intento: numero(s.intento) ?? 1,
    horaAutorizada: texto(s.hora_autorizada) ?? texto(rifa.fecha_sorteo) ?? '',
    comoSeElige:
      tipo === 'numero_aleatorio'
        ? {
            titulo: texto(regla.titulo) ?? 'Un número que nadie puede elegir',
            explicacion:
              'Esta rifa no usa la lotería. El ganador sale de un número al azar que pide Clover, en vivo, a un servicio público e independiente. Nadie lo conoce antes y nadie lo puede cambiar después: ni Clover, ni el rifador.',
            pasos: pasosRegla.map((t) => {
              const [titulo, ...resto] = t.split(': ');
              return { titulo: titulo ?? t, detalle: resto.join(': ') };
            }),
            ejemplo: {
              numeroAleatorio: '…6 4673 31508',
              ultimasCifras: '31508'.slice(-cifras),
              boletoGanador: textoNumero(Number('31508'.slice(-cifras)), cifrasBoleto),
              nota: 'Es un ejemplo. El número real se conoce solo en el sorteo.',
            },
            sinVender: { titulo: 'Si el número cae en un boleto sin vender', texto: texto(regla.sin_vender) ?? '' },
            universo: regla.universo === 'vendidos' ? ('vendidos' as const) : ('emitidos' as const),
            notaUniverso: texto(regla.variante) ?? '',
          }
        : undefined,
    conLoteria:
      tipo === 'loteria'
        ? limpio({
            loteria: loteriaDe(texto(loteria.loteria)),
            titulo: texto(regla.titulo) ?? '',
            explicacion: texto(regla.explicacion) ?? '',
            cifras,
            enlaceResultados: { texto: 'Resultados de la lotería', url: texto(loteria.resultados_url) ?? '' },
            despues: [
              { dato: 'Número ganador', valor: 'Lo registra el rifador apenas sale' },
              { dato: 'Enlace al resultado', valor: 'La página oficial de la lotería' },
              { dato: 'Confirmación', valor: 'Clover lo compara con dos fuentes' },
            ],
            nota: texto(regla.nota) ?? '',
            numeroGanador: comoBoleto(loteria.numero_ganador),
          })
        : undefined,
    listaSellada: texto(lv.huella)
      ? {
          cerradaEn: texto(rifa.cierre_ventas) ?? '',
          vendidos: numero(lv.vendidos) ?? 0,
          emitidos: numero(rifa.boletos) ?? 0,
          huella: texto(lv.huella) ?? '',
        }
      : undefined,
    pasos: (lista(p.pasos).length > 0 && momento !== 'en_vivo' ? lista(p.pasos) : lista(r.pasos)).map(pasoDe),
    numeroAleatorio: numeroAzar,
    resultado:
      numeroAzar && ganador && (estado === 'ganador' || estado === 'sin_vender')
        ? limpio({
            intento: numero(s.intento) ?? 1,
            numero: ganador,
            vendido: res.vendido === true,
            ganador: texto(res.ganador_publico) ? { titular: texto(res.ganador_publico) ?? '' } : undefined,
            numeroAleatorio: numeroAzar,
            explicacion: texto(res.explicacion) ?? '',
          })
        : undefined,
    intentos: lista(r.intentos)
      .map(obj)
      .map((i) =>
        limpio({
          intento: numero(i.intento) ?? 1,
          estado: estadoGnaDe(i.estado),
          numero: comoBoleto(i.numero) ?? comoBoleto(i.numero_ganador),
          fecha: texto(i.fecha) ?? texto(i.programado_para) ?? '',
        }),
      ),
    transmision: tipo === 'numero_aleatorio' ? transmisionDe(r.transmision) : undefined,
    detallesTecnicos: Object.keys(datos).length > 0 ? detallesDe(datos, cifras, ganador, lista(p.comprobarlo).map((x) => texto(x) ?? '').filter(Boolean)) : undefined,
    tusBoletos: lista(r.tus_boletos).map((x) => textoNumero(Number(x), cifrasBoleto)),
    falla: texto(s.falla),
    reprogramacion:
      estado === 'sin_vender'
        ? {
            estadoTexto: 'Próximo a reprogramar',
            nuevaFechaTexto: 'La define la autoridad',
            aviso: 'No tienes que hacer nada. Te avisamos la nueva fecha apenas la autoricen.',
          }
        : undefined,
    notaVideo:
      texto(r.nota_video) ??
      (tipo === 'loteria'
        ? 'El sorteo lo hace y lo transmite la lotería, no Clover.'
        : 'El resultado no depende de la transmisión: el número queda publicado con su prueba y cualquiera puede revisarlo.'),
    avisoLegal: texto(r.aviso_legal) ?? '+18 · Juega con responsabilidad',
    ensayo: datos.ensayo === true ? true : undefined,
  });
  return salida;
}

/** `GET /rifas/{codigo}/sorteo-en-vivo` → `PaginaPublicaSorteo` (TC5). */
export function paginaPublicaDe(json: unknown, prueba?: unknown): PaginaPublicaSorteo {
  const r = obj(json);
  return {
    ...sorteoDe(json, prueba),
    enlace: texto(r.enlace) ?? '',
    notaDominio: texto(r.dominio_nota) ?? '',
    pie: 'Los resultados quedan guardados aquí con su prueba.',
  };
}

/** Fecha ISO tolerante (para comparar instantáneas del sorteo en vivo). */
export function huellaSorteo(s: SorteoRifa): string {
  const fechaClave: FechaISO = s.numeroAleatorio?.recibidoEn ?? '';
  return [s.momento, s.estado ?? '', s.transmision?.estado ?? '', s.transmision?.senal ?? '', s.transmision?.video ?? '', s.transmision?.grabacion?.enlace ?? '', s.transmision?.conectados ?? '', fechaClave, s.pasos.map((p) => p.estado).join(','), s.recordatorio?.activo ?? ''].join('|');
}
