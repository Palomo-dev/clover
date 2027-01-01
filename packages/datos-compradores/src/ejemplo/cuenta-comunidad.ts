/**
 * Regalos, avisos, gustos, idioma y país en el repositorio de ejemplo.
 *
 * Los textos salen de los tableros (`Regalos`, `RegaloGanaste`, `Gustos`, `PorQueVeo`, `IdiomaPais`…). «Tus regalos» de
 * Laura trae uno por confirmar, dos que vienen y dos que ya pasaron. Los demás estados se abren por su código, sin salir
 * en la lista, para revisar cada pantalla: `REGALOS_POR_ESTADO`.
 */
import type { AvisoBandeja, MetodosAvisos } from '../avisos';
import type { AjusteGusto, DetalleGusto, Gusto, Gustos, MetodosGustos, MotivoNoInteresa, NivelGusto, PedidoNoInteresa, PorQueVideo } from '../gustos';
import { unirNombres } from '../gustos';
import { SEGUNDOS_RAPIDO } from '../logica/carrete';
import { PREGUNTAS } from './ayuda';
import type { MetodosInternacional, Pais, Region } from '../internacional';
import { IDIOMAS, NOMBRE_MONEDA } from '../internacional';
import type { CampoRegalo, DatosRegalo, MetodosRegalos, MiRegalo, PruebaRegalo, Regalo } from '../regalos';
import { limpiarDatosRegalo, PLAZOS_REGALO, sumarDias, validarDatosRegalo, validarInformacion, validarNoLlego } from '../regalos';
import { ErrorDatos } from '../repositorio';
import type { Categoria, Comprador, FechaISO, Id, Rifa, Rifador, Video } from '../tipos';

export type MetodosCuentaComunidad = MetodosRegalos & MetodosGustos & MetodosAvisos & MetodosInternacional;

export interface DependenciasCuentaComunidad {
  ahora: () => Date;
  pausa: () => Promise<void>;
  haySesion: () => boolean;
  exigirSesion: () => void;
  comprador: () => Comprador;
  rifa: (id: Id) => Rifa | undefined;
  rifador: (id: Id) => Rifador | undefined;
  video: (id: Id) => Video | undefined;
  /** Grupos de la lista única: código y nombre. */
  grupos: () => { codigo: string; nombre: string }[];
}

const clonar = <T>(x: T): T => structuredClone(x);

// ---- Regalos ---------------------------------------------------------------------------------------

const MOTO = { id: 'moto-yamaha-mt03', nombre: 'Moto Yamaha MT-03 2027' };
const VALLE = 'Motos del Valle S.A.S.';
const PIDE: Record<Regalo['tipo'], CampoRegalo[]> = {
  bono: ['correo'],
  producto: ['direccion', 'ciudad', 'talla'],
  dinero: ['medio', 'numero', 'llave', 'banco', 'tipoCuenta', 'titular', 'documento'],
};

const base = (id: string, mas: Partial<Regalo> = {}): Regalo => ({
  id,
  nombre: 'Regalo del viernes',
  tipo: 'bono',
  que: '2 bonos de $ 100.000',
  descripcion: 'Se usa en cualquier almacén de Motos del Valle.',
  valor: 100_000,
  cantidad: 2,
  bonoVence: '2027-05-27T23:59:00-05:00',
  estado: 'entregando',
  eligeEn: '2026-11-27T18:00:00-05:00',
  listaCerradaEn: '2026-11-27T17:59:00-05:00',
  elegidoEn: '2026-11-27T18:00:00-05:00',
  participan: 398,
  participas: true,
  miPuesto: 87,
  conPrueba: true,
  rifa: MOTO,
  rifador: VALLE,
  ...mas,
});

const mio = (estado: MiRegalo['estado'], mas: Partial<MiRegalo> = {}): MiRegalo => ({
  estado,
  que: '1 bono de $ 100.000',
  elegidoEn: '2026-11-27T18:00:00-05:00',
  datosHasta: '2026-12-04T23:59:00-05:00',
  pide: PIDE.bono,
  puede: {
    dejarDatos: estado === 'por_datos' || estado === 'por_entregar' || estado === 'atrasado',
    confirmar: estado === 'enviado' || estado === 'en_revision' || estado === 'atrasado',
    noLlego: estado === 'enviado',
    ...(estado === 'en_revision' ? { agregarInformacion: true } : {}),
  },
  ...mas,
});

const CORREO: DatosRegalo = { correo: 'laura@ejemplo.com' };
const PRUEBA: NonNullable<MiRegalo['prueba']> = {
  subidaEn: '2026-11-30T09:24:00-05:00',
  estado: 'coincide',
  conArchivo: false,
  revisado: [
    { texto: 'El valor es el prometido', cumplido: true },
    { texto: 'El correo es el que dejaste', cumplido: true },
    { texto: 'La fecha es de después de elegirte', cumplido: true },
  ],
};
const SIN_ELEGIR = { estado: 'programado', conPrueba: false } as const;

/** Quita lo que solo existe cuando ya se eligió. */
function porElegir(r: Regalo): Regalo {
  const { listaCerradaEn: _l, elegidoEn: _e, miPuesto: _m, ...resto } = r;
  return resto;
}

/** Los de «Tus regalos». */
const lista = (): Regalo[] => [
  base('RG-00142-02', {
    mio: mio('enviado', { datos: CORREO, entregarHasta: '2026-11-30T23:59:00-05:00', enviadoEn: '2026-11-30T09:24:00-05:00', prueba: PRUEBA }),
  }),
  porElegir(base('RG-00142-04', { ...SIN_ELEGIR, eligeEn: '2026-12-25T18:00:00-05:00', participan: 412, bonoVence: '2027-06-25T23:59:00-05:00' })),
  porElegir(
    base('RG-00142-05', {
      ...SIN_ELEGIR,
      nombre: 'Regalo de Reyes',
      tipo: 'producto',
      que: '1 casco integral',
      descripcion: 'Casco integral certificado, en tu talla.',
      valor: 320_000,
      cantidad: 1,
      eligeEn: '2027-01-06T18:00:00-05:00',
      participan: 412,
    }),
  ),
  base('RG-00142-03', { nombre: 'Regalo del sábado', que: '3 bonos de $ 50.000', valor: 50_000, cantidad: 3, estado: 'cumplido', eligeEn: '2026-11-28T18:00:00-05:00', listaCerradaEn: '2026-11-28T17:59:00-05:00', elegidoEn: '2026-11-28T18:00:00-05:00', miPuesto: 212 }),
  base('RG-00198-01', {
    nombre: 'Regalo de la nevera',
    que: '1 bono de $ 50.000',
    descripcion: 'Se usa en los almacenes de Electro Hogar Cali.',
    valor: 50_000,
    cantidad: 1,
    estado: 'cumplido',
    eligeEn: '2026-11-14T18:00:00-05:00',
    listaCerradaEn: '2026-11-14T17:59:00-05:00',
    elegidoEn: '2026-11-14T18:00:00-05:00',
    participan: 61,
    miPuesto: 14,
    rifa: { id: 'nevera-samsung-400', nombre: 'Nevera Samsung 400 L' },
    rifador: 'Electro Hogar Cali S.A.S.',
    mio: mio('cumplido', {
      que: '1 bono de $ 50.000',
      elegidoEn: '2026-11-14T18:00:00-05:00',
      datosHasta: '2026-11-21T23:59:00-05:00',
      entregarHasta: '2026-11-18T23:59:00-05:00',
      enviadoEn: '2026-11-16T11:30:00-05:00',
      cerradoEn: '2026-11-16T15:02:00-05:00',
      datos: CORREO,
      datosSeBorranEn: '2026-12-16T15:02:00-05:00',
      prueba: { ...PRUEBA, subidaEn: '2026-11-16T11:30:00-05:00' },
    }),
  }),
];

const enviado = { datos: CORREO, entregarHasta: '2026-11-30T23:59:00-05:00', enviadoEn: '2026-11-28T10:12:00-05:00', prueba: { ...PRUEBA, subidaEn: '2026-11-28T10:12:00-05:00' } };
const NO_VEO = { motivo: 'no_veo', texto: 'No veo el bono' } as const;

/** Un regalo en cada estado, para abrir su pantalla por el código. No salen en la lista. */
export const REGALOS_POR_ESTADO = (): Regalo[] => [
  porElegir(base('RG-ELIGIENDO', { estado: 'solicitado', conPrueba: true, eligeEn: '2026-11-30T10:49:00-05:00', participan: 412 })),
  base('RG-GANASTE', { mio: mio('por_datos') }),
  base('RG-PRODUCTO', {
    nombre: 'Regalo de la semana',
    tipo: 'producto',
    que: '1 casco integral',
    descripcion: 'Casco integral certificado, en tu talla.',
    valor: 320_000,
    cantidad: 1,
    mio: mio('por_datos', { que: '1 casco integral', pide: PIDE.producto }),
  }),
  // El dinero está apagado en Clover: solo se vería si el servidor lo ofreciera.
  base('RG-DINERO', { tipo: 'dinero', que: '2 regalos de $ 100.000', mio: mio('por_datos', { que: '$ 100.000', pide: PIDE.dinero }) }),
  base('RG-FALTA', { mio: mio('por_datos', { elegidoEn: '2026-11-24T18:00:00-05:00', datosHasta: '2026-12-01T23:59:00-05:00' }) }),
  base('RG-ESPERA', { mio: mio('por_entregar', { datos: CORREO, entregarHasta: '2026-12-01T23:59:00-05:00' }) }),
  base('RG-TARDE', { mio: mio('atrasado', { datos: CORREO, entregarHasta: '2026-11-29T23:59:00-05:00' }) }),
  base('RG-REVISION', { mio: mio('en_revision', { ...enviado, reclamo: { ...NO_VEO, cuando: '2026-11-29T19:40:00-05:00' } }) }),
  base('RG-PERSONA', {
    mio: mio('en_revision', {
      ...enviado,
      enviadoEn: '2026-11-26T10:12:00-05:00',
      reclamo: { ...NO_VEO, cuando: '2026-11-27T19:40:00-05:00', respuestaRifador: 'Lo enviamos a tu correo el jueves.', respuestaEn: '2026-11-28T09:10:00-05:00' },
    }),
  }),
  base('RG-VENCIO', { estado: 'cumplido', mio: mio('vencido', { elegidoEn: '2026-11-20T18:00:00-05:00', datosHasta: '2026-11-27T23:59:00-05:00' }) }),
  porElegir(base('RG-CANCELADO', { estado: 'cancelado', conPrueba: false, eligeEn: '2026-12-04T18:00:00-05:00' })),
  base('RG-NO-SALISTE', { estado: 'cumplido', miPuesto: 212 }),
];

// ---- Gustos ----------------------------------------------------------------------------------------

const APRENDIDO: Record<string, { nivel: NivelGusto; motivo: string }> = {
  Motos: { nivel: 'mucho', motivo: 'Viste 14 videos hasta el final y guardaste 3' },
  Viajes: { nivel: 'bastante', motivo: 'Compartiste 2 rifas esta semana' },
  Tecnología: { nivel: 'algo', motivo: 'Preguntaste por un portátil' },
};
const DETALLES: Record<string, DetalleGusto[]> = {
  Motos: [
    { tipo: 'producto', codigo: 'moto-deportiva', nombre: 'Moto deportiva' },
    { tipo: 'marca', codigo: 'yamaha', nombre: 'Yamaha' },
  ],
  Tecnología: [{ tipo: 'producto', codigo: 'computador-portatil', nombre: 'Computador portátil' }],
};
const CONTENIDOS: DetalleGusto[] = [{ tipo: 'formato', codigo: 'persona_explica', nombre: 'Una persona explica' }];
const TEMAS: DetalleGusto[] = [
  { tipo: 'tema', codigo: 'trabajar', nombre: 'Para trabajar' },
  { tipo: 'tema', codigo: 'casa', nombre: 'Para la casa' },
  { tipo: 'tema', codigo: 'viajar', nombre: 'Para viajar y pasear' },
];
/** Videos distintos de una categoría para preguntarle si quiere ver más. */
const PROPONER_CON = 3;
const ORDEN: NivelGusto[] = ['mucho', 'bastante', 'algo', 'poco', 'nunca'];
const USAMOS = ['Lo que ves y por cuánto tiempo, y lo que pasas rápido', 'Qué productos, marcas y tipos de video ves', 'Para qué sirve el premio, según lo que se dice en los videos que ves', 'Los rifadores que sigues', 'Lo que guardas y compartes', 'Las preguntas que haces en una rifa', 'De qué son las rifas que compras'];
const NO_USAMOS = ['Tus mensajes privados', 'Cuánto gastas o cómo pagas', 'Tus documentos'];

// ---- Avisos ----------------------------------------------------------------------------------------

const avisosIniciales = (): AvisoBandeja[] => {
  const a = (id: string, tipo: string, icono: AvisoBandeja['icono'], titulo: string, detalle: string, fecha: FechaISO, ruta: string, leido = false): AvisoBandeja => ({
    id,
    tipo,
    icono,
    titulo,
    detalle,
    fecha,
    leido,
    enlace: { pantalla: tipo, ruta, datos: {} },
  });
  return [
    a('av-1', 'regalo_enviado', 'regalo', '¿Ya te llegó tu bono de $ 100.000?', 'Motos del Valle S.A.S. subió la prueba del envío.', '2026-11-30T09:24:00-05:00', '/perfil/regalos/RG-00142-02'),
    a('av-c1', 'control', 'reloj', 'Vas en el 80 % de tu límite de la semana', 'Te quedan $ 40.000 hasta el domingo.', '2026-11-30T08:40:00-05:00', '/perfil/control'),
    a('av-2', 'solicitud_mensaje', 'chat', 'dani.rz quiere escribirte', 'Van por la misma rifa: Moto Yamaha MT-03 2027.', '2026-11-30T08:12:00-05:00', '/mensajes?ver=solicitudes'),
    a('av-3', 'grupo_solicitud', 'persona', 'nico.p quiere entrar a Moteros de Medellín', 'Tú decides si entra.', '2026-11-29T20:35:00-05:00', '/mensajes/g-moteros-medellin'),
    a('av-4', 'regalo_programado', 'regalo', 'Viene un regalo de Motos del Valle', '2 bonos de $ 100.000 el 25/12/2026 a las 18:00. Ya participas.', '2026-11-28T10:00:00-05:00', '/perfil/regalos/RG-00142-04', true),
    a('av-5', 'ganaste', 'corona', 'Ganaste la Nevera Samsung 400 L', 'Tu boleto 0058 salió ganador. Reclama tu premio.', '2026-11-26T23:20:00-05:00', '/boletos/b-0058/premio', true),
    a('av-6', 'resultado', 'boleto', 'Ya se sorteó el Televisor 55" 4K', 'Tu boleto 0012 no salió esta vez.', '2026-11-20T23:20:00-05:00', '/boletos/b-0012/resultado', true),
  ];
};

// ---- Países ----------------------------------------------------------------------------------------

const pais = (codigo: string, nombre: string, moneda: string, simbolo: string, hora: string, indicativo: string, lineaAyuda: string, disponible = false): Pais => ({
  codigo,
  nombre,
  disponible,
  moneda: { codigo: moneda, nombre: NOMBRE_MONEDA[moneda] ?? moneda, simbolo },
  hora,
  indicativo,
  lineaAyuda,
});
const PAISES: Pais[] = [
  pais('CO', 'Colombia', 'COP', '$', 'America/Bogota', '+57', '106', true),
  pais('MX', 'México', 'MXN', '$', 'America/Mexico_City', '+52', '800 911 2000'),
  pais('PE', 'Perú', 'PEN', 'S/', 'America/Lima', '+51', '113, opción 5'),
  pais('BR', 'Brasil', 'BRL', 'R$', 'America/Sao_Paulo', '+55', '188'),
  pais('EC', 'Ecuador', 'USD', 'US$', 'America/Guayaquil', '+593', '171, opción 6'),
];

export function crearCuentaComunidadEjemplo(d: DependenciasCuentaComunidad): MetodosCuentaComunidad & {
  /** Videos y rifadores que pidió no ver, para que Descubrir los deje por fuera. */
  seOculta: (video: Video, rifa: Rifa) => boolean;
} {
  const regalos = lista();
  const otros = REGALOS_POR_ESTADO();
  const estado = {
    avisos: avisosIniciales(),
    aprender: true,
    mostrar: { cierranPronto: true, nuevas: true, distinto: true },
    aprendido: { ...APRENDIDO } as Record<string, { nivel: NivelGusto; motivo: string }>,
    ajustes: {} as Record<string, AjusteGusto>,
    detallesFuera: new Set<string>(),
    /** Categoría → videos que vio, y si ya se le preguntó. */
    vistos: new Map<string, Set<Id>>(),
    propuesta: null as string | null,
    region: { idioma: null, pais: 'CO' } as Region,
    paisesPorAvisar: new Set<string>(),
    regalosPorAvisar: new Set<Id>(),
    videosOcultos: new Set<Id>(),
    rifadoresOcultos: new Set<Id>(),
    aceptados: new Set<string>(),
  };
  const deshacer = new Map<string, () => void>();
  let marcas = 0;
  const hoy = (): FechaISO => sumarDias(d.ahora().toISOString(), 0);

  const buscar = (id: Id): Regalo => {
    const r = [...regalos, ...otros].find((x) => x.id === id);
    if (!r) throw new ErrorDatos('no_encontrado', 'No encontramos ese regalo.');
    return r;
  };
  /** «Avísame cuando elijan»: solo a quien participa y mientras no se elija. */
  const conAviso = (r: Regalo): Regalo => ({ ...clonar(r), avisame: { pedido: estado.regalosPorAvisar.has(r.id), disponible: r.participas && !r.mio && ['programado', 'cerrado', 'solicitado'].includes(r.estado) } });
  const buscarMio = (id: Id): { r: Regalo; m: MiRegalo } => {
    const r = buscar(id);
    if (!r.mio) throw new ErrorDatos('no_encontrado', 'Este regalo no te salió a ti.');
    return { r, m: r.mio };
  };
  const poner = (r: Regalo, m: MiRegalo): Regalo => {
    r.mio = m;
    return clonar(r);
  };

  const codigoDe = (nombre: string) => d.grupos().find((g) => g.nombre === nombre)?.codigo ?? nombre;

  const sinQuitados = (x: DetalleGusto[]) => x.filter((y) => !estado.detallesFuera.has(`${y.tipo}:${y.codigo}`));

  function gustos(): Gustos {
    const elegidas = d.comprador().intereses as string[];
    const nombres = [...new Set([...(estado.aprender ? Object.keys(estado.aprendido) : []), ...elegidas, ...Object.keys(estado.ajustes)])];
    const subir: Record<AjusteGusto, number> = { mas: -1, normal: 0, menos: 1, nunca: 0 };
    const categorias = nombres.map((nombre): Gusto => {
      const a = estado.aprender ? estado.aprendido[nombre] : undefined;
      const ajuste = estado.ajustes[nombre] ?? 'normal';
      const de = ORDEN.indexOf(a?.nivel ?? 'poco');
      const nivel = ajuste === 'nunca' ? 'nunca' : (ORDEN[Math.min(3, Math.max(0, de + subir[ajuste]))] as NivelGusto);
      const motivo = a?.motivo ?? (elegidas.includes(nombre) ? (estado.aprender ? 'Lo elegiste al empezar' : 'Lo elegiste tú') : 'Lo ajustaste tú');
      return { codigo: codigoDe(nombre), nombre, nivel, motivo, elegida: elegidas.includes(nombre), ajuste, detalles: a && ajuste !== 'nunca' ? sinQuitados(DETALLES[nombre] ?? []) : [] };
    });
    categorias.sort((x, y) => ORDEN.indexOf(x.nivel) - ORDEN.indexOf(y.nivel));
    return {
      aprender: estado.aprender,
      categorias,
      contenidos: estado.aprender ? sinQuitados(CONTENIDOS) : [],
      temas: estado.aprender ? sinQuitados(TEMAS) : [],
      agregar: d.grupos().filter((g) => !nombres.includes(g.nombre)),
      mostrar: { ...estado.mostrar },
      usamos: USAMOS,
      noUsamos: NO_USAMOS,
      hayAprendido: Object.keys(estado.aprendido).length > 0,
    };
  }

  function elemento(videoId: Id): { video: Video; rifa: Rifa; rifador: Rifador } {
    const video = d.video(videoId);
    const rifa = video && d.rifa(video.rifaId);
    const rifador = rifa && d.rifador(rifa.rifadorId);
    if (!video || !rifa || !rifador) throw new ErrorDatos('no_encontrado', 'Este video ya no está.');
    return { video, rifa, rifador };
  }

  return {
    seOculta: (video, rifa) => estado.videosOcultos.has(video.id) || estado.rifadoresOcultos.has(rifa.rifadorId) || estado.ajustes[rifa.categoria] === 'nunca',

    // Regalos ------------------------------------------------------------------------------------
    async regalos() {
      await d.pausa();
      d.exigirSesion();
      return regalos.map(conAviso);
    },
    async regalosDeRifa(rifaId) {
      await d.pausa();
      return d.haySesion() ? regalos.filter((r) => r.rifa.id === rifaId).map(conAviso) : [];
    },
    async regalo(id) {
      await d.pausa();
      d.exigirSesion();
      return conAviso(buscar(id));
    },
    async avisarmeRegalo(id, si) {
      await d.pausa();
      d.exigirSesion();
      const r = buscar(id);
      if (si && !conAviso(r).avisame?.disponible) throw new ErrorDatos('paso_no_disponible', 'Este regalo ya no está por elegir.');
      if (si) estado.regalosPorAvisar.add(id);
      else estado.regalosPorAvisar.delete(id);
      return conAviso(r);
    },
    async agregarInformacionRegalo(id, { texto = '', archivo }) {
      await d.pausa();
      d.exigirSesion();
      const { r, m } = buscarMio(id);
      if (m.estado !== 'en_revision' || !m.reclamo) throw new ErrorDatos('paso_no_disponible', 'Este regalo no está por aclarar.');
      const quedan = m.informacionQuedan ?? 3;
      if (quedan === 0) throw new ErrorDatos('paso_no_disponible', 'Ya agregaste información 3 veces. Con eso resolvemos tu caso.');
      const error = validarInformacion(texto, archivo !== undefined);
      if (error) throw new ErrorDatos('datos_invalidos', error, { campo: 'texto' });
      const previa = m.reclamo.informacion ?? [];
      const limpio = texto.trim();
      const uri = archivo && typeof archivo === 'object' && 'contenido' in archivo ? archivo.contenido : archivo;
      // En la web llega el archivo elegido: se muestra desde la memoria del navegador.
      const enMemoria = (globalThis as { URL?: { createObjectURL?: (b: unknown) => string } }).URL?.createObjectURL;
      const foto = typeof uri === 'string' ? uri : uri && 'uri' in uri ? uri.uri : uri && enMemoria ? enMemoria(uri) : undefined;
      return poner(r, {
        ...m,
        reclamo: { ...m.reclamo, informacion: [...previa, { id: `info-${previa.length + 1}`, cuando: hoy(), ...(limpio ? { texto: limpio } : {}), ...(foto ? { foto } : {}) }] },
        informacionQuedan: quedan - 1,
        puede: { ...m.puede, agregarInformacion: quedan > 1 },
      });
    },
    async dejarDatosRegalo(id, datos) {
      await d.pausa();
      d.exigirSesion();
      const { r, m } = buscarMio(id);
      if (!m.puede.dejarDatos) throw new ErrorDatos('paso_no_disponible', 'Ya no se pueden cambiar tus datos.');
      if (m.estado === 'por_datos' && d.ahora().getTime() > Date.parse(m.datosHasta)) {
        throw new ErrorDatos('paso_no_disponible', 'Pasó el plazo para dejar tus datos. Elegimos a otra persona.');
      }
      const [campo, mensaje] = Object.entries(validarDatosRegalo(r.tipo, datos))[0] ?? [];
      if (campo) throw new ErrorDatos('datos_invalidos', mensaje, { campo });
      const limpios = limpiarDatosRegalo(r.tipo, datos);
      if (m.estado !== 'por_datos') return poner(r, { ...m, datos: limpios });
      const entregarHasta = `${sumarDias(hoy(), PLAZOS_REGALO.entrega).slice(0, 10)}T23:59:00-05:00`;
      return poner(r, { ...m, estado: 'por_entregar', datos: limpios, entregarHasta });
    },
    async confirmarRegalo(id) {
      await d.pausa();
      d.exigirSesion();
      const { r, m } = buscarMio(id);
      if (!m.puede.confirmar) throw new ErrorDatos('paso_no_disponible', 'Este regalo ya está cerrado.');
      const cerradoEn = hoy();
      return poner(r, { ...m, estado: 'cumplido', cerradoEn, datosSeBorranEn: sumarDias(cerradoEn, PLAZOS_REGALO.borrarDatos), puede: { dejarDatos: false, confirmar: false, noLlego: false } });
    },
    async avisarRegaloNoLlego(id, { motivo, detalle = '' }) {
      await d.pausa();
      d.exigirSesion();
      const { r, m } = buscarMio(id);
      if (!m.puede.noLlego) throw new ErrorDatos('paso_no_disponible', 'El rifador todavía no ha enviado este regalo.');
      const error = validarNoLlego(motivo, detalle);
      if (error) throw new ErrorDatos('datos_invalidos', error, { campo: 'detalle' });
      const texto = { no_veo: 'No veo el regalo', llego_menos: 'Llegó menos de lo prometido', datos_mal: 'Mis datos estaban mal', otra: 'Otra cosa' }[motivo];
      return poner(r, {
        ...m,
        estado: 'en_revision',
        reclamo: { motivo, texto, cuando: hoy(), ...(detalle.trim() ? { detalle: detalle.trim() } : {}) },
        informacionQuedan: 3,
        puede: { dejarDatos: false, confirmar: true, noLlego: false, agregarInformacion: true },
      });
    },
    async pruebaRegalo(id): Promise<PruebaRegalo> {
      await d.pausa();
      const r = buscar(id);
      if (!r.conPrueba || !r.listaCerradaEn) throw new ErrorDatos('paso_no_disponible', 'La lista todavía no se ha cerrado.', { eligeEn: r.eligeEn });
      const ganadores = [
        { puesto: r.mio ? (r.miPuesto ?? 87) : 87, alias: r.mio ? 'laura.r' : 'sofi.v', suplente: false },
        { puesto: 301, alias: 'kike84', suplente: false },
        { puesto: 156, alias: 'mafe.t', suplente: false },
      ].slice(0, r.cantidad);
      const puestos = unirNombres(ganadores.map((g) => `${g.puesto}`));
      return {
        id: r.id,
        titulo: 'Así se eligió',
        nombre: r.nombre,
        rifa: r.rifa.nombre,
        rifador: r.rifador,
        participantes: r.participan,
        pasos: [
          { titulo: 'La lista se cerró', cuando: r.listaCerradaEn, texto: `${r.participan} personas`, hecho: true },
          { titulo: 'Llegó el número al azar', cuando: r.elegidoEn ?? r.eligeEn, hecho: true },
          { titulo: ganadores.length === 1 ? `Salió el puesto ${puestos}` : `Salieron los puestos ${puestos}`, texto: unirNombres(ganadores.map((g) => g.alias)), hecho: true },
        ],
        ganadores,
        comoRepetir: 'La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.',
        numeroAleatorio: '8f2c71d04be95a36c1f7e2',
        huellaLista: '5b1e0c9a7d42f8630e94',
        daLoMismo: true,
      };
    },
    async descargarPruebaRegalo(id, que) {
      await d.pausa();
      const r = buscar(id);
      if (que === 'documento') throw new ErrorDatos('no_implementado', 'En los datos de ejemplo no hay documentos para descargar.');
      const cuerpo = JSON.stringify({ codigo: r.id, regalo: r.nombre, lista_cerrada_en: r.listaCerradaEn, participantes: r.participan, ejemplo: true }, null, 2);
      // En una constante: el Blob de React Native exige `lastModified` y el de la web no lo conoce.
      const opciones = { type: 'application/json', lastModified: Date.now() };
      return { nombre: `lista-${r.id}.json`, tipo: 'application/json', contenido: new Blob([cuerpo], opciones) };
    },

    // Gustos -------------------------------------------------------------------------------------
    async gustos() {
      await d.pausa();
      d.exigirSesion();
      return gustos();
    },
    async guardarGustos({ aprender, ...mostrar }) {
      await d.pausa();
      d.exigirSesion();
      if (aprender !== undefined) estado.aprender = aprender;
      Object.assign(estado.mostrar, mostrar);
      return gustos();
    },
    async ajustarGusto(codigo, { ajuste, elegida }) {
      await d.pausa();
      d.exigirSesion();
      const nombre = d.grupos().find((g) => g.codigo === codigo)?.nombre;
      if (!nombre) throw new ErrorDatos('no_encontrado', 'No encontramos esa categoría.');
      const yo = d.comprador();
      if (elegida === true && !yo.intereses.includes(nombre as Categoria)) yo.intereses = [...yo.intereses, nombre as Categoria];
      if (elegida === false) yo.intereses = yo.intereses.filter((c) => c !== nombre);
      if (ajuste === null || ajuste === 'normal' || (elegida && ajuste === undefined)) estado.ajustes = Object.fromEntries(Object.entries(estado.ajustes).filter(([c]) => c !== nombre));
      else if (ajuste) estado.ajustes[nombre] = ajuste;
      return gustos();
    },
    async borrarGustos() {
      await d.pausa();
      d.exigirSesion();
      estado.aprendido = {};
      estado.ajustes = {};
      estado.vistos.clear();
      for (const x of CONTENIDOS) estado.detallesFuera.add(`${x.tipo}:${x.codigo}`);
      return gustos();
    },
    async quitarDetalleGusto(tipo, codigo) {
      await d.pausa();
      d.exigirSesion();
      estado.detallesFuera.add(`${tipo}:${codigo}`);
      return gustos();
    },
    async registrarVista(videoId, { segundos }) {
      await d.pausa();
      if (!d.haySesion() || !estado.aprender || segundos < SEGUNDOS_RAPIDO) return null;
      const nombre: string = elemento(videoId).rifa.categoria;
      const vistos = estado.vistos.get(nombre) ?? new Set<Id>();
      estado.vistos.set(nombre, vistos.add(videoId));
      const elegida = (d.comprador().intereses as string[]).includes(nombre);
      if (vistos.size < PROPONER_CON || estado.propuesta || elegida || estado.ajustes[nombre]) return null;
      estado.propuesta = nombre;
      return { categoria: codigoDe(nombre), nombre, texto: `Has visto ${nombre === 'Motos' ? 'varias motos' : `varios videos de ${nombre.toLowerCase()}`}, ¿quieres ver más?` };
    },
    async responderPropuesta(categoria, respuesta) {
      await d.pausa();
      d.exigirSesion();
      const nombre = estado.propuesta;
      if (!nombre || codigoDe(nombre) !== categoria) throw new ErrorDatos('no_encontrado', 'No tienes una propuesta de esa categoría.');
      if (respuesta !== 'si') return 'Listo. Todo sigue como estaba.';
      const yo = d.comprador();
      yo.intereses = [...new Set([...yo.intereses, nombre as Categoria])];
      return `Listo. Te mostraremos más ${nombre.toLowerCase()}.`;
    },
    async registrarCompartido(videoId) {
      await d.pausa();
      elemento(videoId);
    },
    async porQueVideo(videoId): Promise<PorQueVideo> {
      await d.pausa();
      const { rifa, rifador } = elemento(videoId);
      const g = d.haySesion() ? gustos().categorias.find((x) => x.nombre === rifa.categoria) : undefined;
      const sigo = d.haySesion() && d.comprador().siguiendo.includes(rifador.id);
      const nombre = rifa.categoria.toLowerCase();
      const premios = rifa.esCombo ? (rifa.premios ?? []) : [];
      const motivos: MotivoNoInteresa[] = premios.length ? ['categoria', 'varios_premios', 'precio'] : ['categoria', 'precio', 'repetido', 'rifador', 'video'];
      const nivelDe = (categoria: string | undefined) => gustos().categorias.find((x) => x.nombre === categoria);
      return {
        videoId,
        razones: [
          ...(rifa.categoria === 'Motos' && !premios.length && d.haySesion() && gustos().temas?.some((x) => x.codigo === 'trabajar')
            ? [{ icono: 'tema' as const, titulo: 'Te gustan los premios para trabajar', detalle: 'Viste 6 videos así hasta el final' }]
            : []),
          ...(g ? [{ icono: 'gusto' as const, titulo: `Te ${/s$/.test(nombre) ? 'gustan' : 'gusta'} ${conArticulo(rifa.categoria)}`, detalle: g.motivo }] : []),
          { icono: 'lugar', titulo: premios.length ? 'Lo puedes comprar' : 'La puedes comprar', detalle: rifa.lugar && rifa.lugar.tipo !== 'pais' ? 'Se vende donde estás' : 'Se vende en todo el país' },
          ...(sigo ? [{ icono: 'persona' as const, titulo: `Sigues a ${rifador.nombre.replace(/ S\.A\.S\.?$/, '')}` }] : []),
        ],
        regla: premios.length ? 'Miramos cada premio del combo, no solo el primero. El rifador no pagó para salir aquí.' : 'El rifador no pagó para salir aquí.',
        ...(premios.length
          ? {
              premios: premios.map((p) => {
                const suyo = nivelDe(p.categoria);
                return {
                  id: p.id,
                  titulo: p.nombre,
                  detalle: suyo?.motivo ?? 'Todavía no sabemos si te gusta',
                  nivel: suyo ? { mucho: 'Mucho', bastante: 'Bastante', algo: 'Algo', poco: 'Poco', nunca: 'No te mostramos' }[suyo.nivel] : 'Nuevo',
                  categoria: p.categoria ?? p.nombre,
                };
              }),
            }
          : {}),
        categoria: conArticulo(rifa.categoria),
        rifador: { id: rifador.id, nombre: rifador.nombre },
        motivos: d.haySesion() ? motivos : [],
        puedeAjustar: d.haySesion(),
      };
    },
    async noMeInteresa(videoId, pedidos: PedidoNoInteresa[]) {
      await d.pausa();
      d.exigirSesion();
      const { video, rifa, rifador } = elemento(videoId);
      const antes = { ajustes: { ...estado.ajustes }, videos: new Set(estado.videosOcultos), rifadores: new Set(estado.rifadoresOcultos) };
      let mensaje = '';
      for (const p of pedidos) {
        if (p.motivo === 'categoria') {
          const de = p.premios?.length ? (rifa.premios ?? []).filter((x) => p.premios?.includes(x.id)).map((x) => x.categoria ?? x.nombre) : [rifa.categoria as string];
          for (const c of de) estado.ajustes[c] = 'menos';
          mensaje ||= `Te mostramos menos rifas de ${unirNombres([...new Set(de)].map((c) => c.toLowerCase()))}.`;
        } else if (p.motivo === 'precio') mensaje ||= 'Te mostramos menos rifas de ese precio.';
        else if (p.motivo === 'varios_premios') mensaje ||= 'Te mostramos menos rifas con varios premios.';
        else if (p.motivo === 'rifador') {
          estado.rifadoresOcultos.add(rifador.id);
          mensaje ||= `Ya no te mostramos los videos de ${rifador.nombre.replace(/\.$/, '')}.`;
        } else {
          estado.videosOcultos.add(video.id);
          mensaje ||= p.motivo === 'repetido' ? 'Listo. No te lo volvemos a mostrar.' : 'Listo. Ya no te mostramos este video.';
        }
      }
      const marca = `nmi-${++marcas}`;
      deshacer.set(marca, () => {
        estado.ajustes = antes.ajustes;
        estado.videosOcultos = antes.videos;
        estado.rifadoresOcultos = antes.rifadores;
      });
      return { mensaje, deshacer: marca };
    },
    async deshacerNoInteresa(marca) {
      await d.pausa();
      const f = deshacer.get(marca);
      if (!f) throw new ErrorDatos('no_encontrado', 'Ya no se puede deshacer.');
      f();
      deshacer.delete(marca);
    },

    // Avisos -------------------------------------------------------------------------------------
    async avisos({ soloNoLeidos = false } = {}) {
      await d.pausa();
      d.exigirSesion();
      const l = estado.avisos.filter((a) => !soloNoLeidos || !a.leido);
      return { avisos: clonar(l), total: l.length };
    },
    async avisosNoLeidos() {
      await d.pausa();
      return d.haySesion() ? estado.avisos.filter((a) => !a.leido).length : 0;
    },
    async leerAviso(id) {
      await d.pausa();
      d.exigirSesion();
      const a = estado.avisos.find((x) => x.id === id);
      if (a) a.leido = true;
      return estado.avisos.filter((x) => !x.leido).length;
    },
    async leerTodosLosAvisos() {
      await d.pausa();
      d.exigirSesion();
      for (const a of estado.avisos) a.leido = true;
      return 0;
    },

    // Idioma y país --------------------------------------------------------------------------------
    async idiomas() {
      await d.pausa();
      return clonar([...IDIOMAS]);
    },
    async paises() {
      await d.pausa();
      return clonar(PAISES);
    },
    async region() {
      await d.pausa();
      return d.haySesion() ? { ...estado.region } : { idioma: null, pais: 'CO' };
    },
    async guardarRegion({ idioma, pais: codigo }) {
      await d.pausa();
      d.exigirSesion();
      if (codigo && !PAISES.some((p) => p.codigo === codigo && p.disponible)) {
        throw new ErrorDatos('no_disponible', 'Por ahora Clover no está disponible en ese país.', { campo: 'pais' });
      }
      estado.region = { idioma: idioma ?? estado.region.idioma, pais: codigo ?? estado.region.pais };
      return { ...estado.region };
    },
    async avisarmeDePais(codigo) {
      await d.pausa();
      estado.paisesPorAvisar.add(codigo);
    },
    async quitarAvisoDePais(codigo) {
      await d.pausa();
      estado.paisesPorAvisar.delete(codigo);
    },
    async avisosDePaises() {
      await d.pausa();
      return [...estado.paisesPorAvisar];
    },
    usarIdioma() {},
    async preguntasFrecuentes() {
      await d.pausa();
      return PREGUNTAS;
    },
    async textoLegal(clave, { idioma = 'es' } = {}) {
      await d.pausa();
      const titulo = clave === 'terminos' ? 'Términos y condiciones' : 'Política de tratamiento de datos';
      const corto =
        clave === 'terminos'
          ? [
              { titulo: 'Solo mayores de 18 años', texto: 'Para comprar un boleto tienes que ser mayor de edad.' },
              { titulo: 'El rifador entrega el premio', texto: 'Clover revisa la rifa, guarda la plata de los boletos y vigila la entrega.' },
              { titulo: 'El ganador no lo escoge nadie', texto: 'Sale de la lotería o de un número al azar que cualquiera puede comprobar.' },
            ]
          : [
              { titulo: 'Usamos lo necesario', texto: 'Tus datos sirven para darte tu boleto, avisarte y entregarte un premio.' },
              { titulo: 'No los vendemos', texto: 'Nadie paga por tus datos.' },
              { titulo: 'Son tuyos', texto: 'Los puedes ver, corregir o borrar en Cuenta y soporte.' },
            ];
      return {
        clave,
        titulo,
        version: '2026-11',
        vigenteDesde: '2026-11-01T00:00:00-05:00',
        idioma: 'es',
        corto,
        puntos: corto,
        vale: true,
        ...(idioma !== 'es' ? { aviso: 'Todavía no tenemos este texto en ese idioma. Lo ves en español, que es el que vale.' } : {}),
      };
    },
    async textosPorAceptar() {
      await d.pausa();
      return [];
    },
    async aceptarTextoLegal(clave, version) {
      await d.pausa();
      d.exigirSesion();
      estado.aceptados.add(`${clave}@${version}`);
    },
  };
}

/** «Motos» → «las motos»; «Hogar» → «el hogar». */
function conArticulo(categoria: string): string {
  const c = categoria.toLowerCase();
  if (/^(motos|herramientas)/.test(c)) return `las ${c}`;
  if (/^(tecnología)/.test(c)) return `la ${c}`;
  if (/^(hogar)/.test(c)) return `el ${c}`;
  return `los ${c}`;
}
