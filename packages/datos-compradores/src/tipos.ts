/**
 * Tipos del dominio del comprador de Clover.
 *
 * Convenciones:
 * - Dinero en pesos colombianos enteros (`Pesos`), sin decimales.
 * - Fechas como texto ISO 8601 con zona de Colombia (`2027-01-15T23:00:00-05:00`).
 *   Para mostrarlas se usan las funciones de `logica/formato.ts`.
 * - Números de boleto como texto con ceros a la izquierda, con las cifras de la rifa (`Rifa.cifras`):
 *   nunca menos de cuatro (`"0427"`); en una rifa de 100.000 boletos, cinco (`"00427"`).
 */
import type { ComprobacionSello } from './transparencia';

export type Pesos = number;
export type FechaISO = string;
export type Id = string;

export type Loteria = 'Medellín' | 'Manizales' | 'Bogotá' | 'Boyacá' | 'Tolima' | 'Huila' | 'Valle';

/** Cantidad de boletos de una rifa: cualquier entero positivo (100, 1.000, 100.000…). */
export type CantidadBoletos = number;

/** Cómo sale el número ganador a partir del resultado de la lotería. */
export interface ReglaSorteo {
  /** Cifras del resultado que cuentan: las de (cantidad − 1). 1.000 → 3, 100.000 → 5. */
  cifrasQueCuentan: number;
  /** Si cuentan más cifras que las del premio mayor, se antepone la serie. */
  usaSerie: boolean;
  /** Texto llano para la ficha y el boleto. */
  descripcion: string;
}

export const CATEGORIAS = [
  'Motos',
  'Carros',
  'Tecnología',
  'Hogar',
  'Electrodomésticos',
  'Viajes',
  'Deportes y bicicletas',
  'Videojuegos',
  'Instrumentos musicales',
  'Herramientas',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

/** Estado de una rifa visto por el comprador. */
export type EstadoRifa = 'en_venta' | 'sorteo_pendiente' | 'sorteada' | 'cancelada';

/** Estado de un boleto del comprador. Textos: En venta, Sorteo pendiente, Ganador, No ganador. */
export type EstadoBoleto = 'en_venta' | 'sorteo_pendiente' | 'ganador' | 'no_ganador';

/** Estado de un número en la cuadrícula. Textos: Disponible, Reservado, Vendido, Tuyo. */
export type EstadoNumero = 'disponible' | 'reservado' | 'vendido' | 'tuyo';

/**
 * Estado de la boleta con el vocabulario de la norma (Coljuegos, RQ-100; plan A-10): A autorizado, D disponible,
 * R reservado, V vendido, N no vendido (al cierre), G ganador. Llega aparte de `EstadoNumero` (campo
 * `estadoColjuegos`) para no cambiar las palabras de las pantallas.
 */
export type EstadoColjuegos = 'A' | 'D' | 'R' | 'V' | 'N' | 'G';

/** Estado de la norma en palabras del dominio: los de `EstadoNumero` más `no_vendido`, `ganador` y `autorizado`. */
export type EstadoNumeroNorma = EstadoNumero | 'autorizado' | 'no_vendido' | 'ganador';

export interface Garantias {
  rifadorVerificado: boolean;
  premioVerificado: boolean;
  /** «Res. 0000 de 2026» */
  autorizacion: string;
  /** «Póliza N.º 000000» */
  poliza: string;
  polizaVigente: boolean;
  /** «Respaldo RC-00142»: la entrega la respalda Clover en vez de una aseguradora. No es un seguro ni una póliza. */
  respaldo?: string;
  /** «Comprobante N.º 000000» */
  derechos: string;
  derechosPagados: boolean;
}

/**
 * Lo que se puede decir de una rifa: «verificada» (revisada y aprobada por Clover, todavía sin autorización de
 * operador) o «cinco» (las cinco garantías, con número de autorización).
 */
export type NivelRifa = 'verificada' | 'cinco';

/** Un premio de una rifa con varios (combo). La rifa de un solo premio no los trae: es el de `Rifa`. */
export interface PremioRifa {
  id: Id;
  /** Moneda de los montos (ISO), solo si no son pesos colombianos: cada rifa va en la moneda de su país. */
  moneda?: string;
  /** 1, 2, 3… en el orden en que se muestran. */
  orden: number;
  nombre: string;
  /** Marca, modelo o talla en una línea. */
  detalle?: string;
  valor: Pesos;
  descripcion?: string;
  /** Categoría de la lista única: «Motos». */
  categoria?: string;
  portada?: string;
  fotos?: string[];
  /** «Se entrega en 15 días hábiles». */
  entregaTexto?: string;
  /** Días para entregarlo desde que Clover verifica a quien ganó: 30, o 90 si es una vivienda. */
  entregaDias?: number;
  tipo?: 'vivienda' | 'vehiculo' | 'articulo';
  /** Lo propio de cada tipo, listo para mostrar: «Área · 48 m²», «Color · Blanco». */
  datos?: DatoPremio[];
  /** Clover ya revisó sus papeles. */
  revisado?: boolean;
  /** «Certificado de tradición», «Factura»… Vacío si todavía no se revisa. */
  papeles?: string[];
}

export interface DatoPremio {
  rotulo: string;
  valor: string;
}

/** Impuesto, escritura y traspasos del premio, y quién los paga. */
export interface GastosPremio {
  quienPaga?: 'rifador' | 'ganador';
  /** «Los paga el rifador: escritura, registro, traspasos e impuesto del premio.» */
  texto?: string;
  nota?: string;
  filas: { clave: string; titulo: string; detalle: string; monto?: Pesos }[];
}

/** Una regla de la ficha con su título: «Cuándo se entrega». */
export interface ReglaRifa {
  titulo: string;
  texto: string;
}

/** Dónde está quien mira, con lo que se sabe. `origen` dice de dónde salió. */
export interface TuLugar {
  /** DANE, 5 cifras. */
  municipio?: string;
  municipioNombre?: string;
  /** DANE, 2 cifras. */
  departamento?: string;
  departamentoNombre?: string;
  origen: 'consulta' | 'registro' | 'dispositivo' | 'reserva' | 'desconocido';
}

/** Dónde se vende una rifa: todo el país, unos departamentos o unos municipios. */
export interface LugarVenta {
  tipo: 'pais' | 'departamento' | 'municipio';
  /** País (ISO): «CO». */
  pais: string;
  /** Códigos DANE del departamento (2 cifras) o del municipio (5). Vacío en todo el país. */
  codigos: string[];
  lugares: { codigo: string; nombre: string; departamento?: string }[];
  /** «Todo el país», «Santiago de Cali (Valle del Cauca)». */
  texto: string;
}

export interface Comprobante {
  id: Id;
  tipo: 'autorizacion' | 'poliza' | 'derechos' | 'premio' | 'rifador';
  titulo: string;
  /** Lo que dice el servidor de esta garantía. Sin esto, la pantalla usa sus textos. */
  cumplida?: boolean;
  descripcion?: string;
  dato?: string;
  /** Pares rótulo-valor que se muestran en la lista de datos. */
  datos: { rotulo: string; valor: string }[];
  /** Ruta del documento (PDF de ejemplo o de la API). */
  documento?: string;
}

export interface Rifador {
  id: Id;
  nombre: string;
  alias: string;
  iniciales: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  ciudad: string;
  verificado: boolean;
  enCloverDesde: string; // «03/2025»
  descripcion: string;
  rifasRealizadas: number;
  premiosEntregados: number;
  /** Premios que entregó dentro del plazo. Falta si aún no ha entregado ninguno. */
  entregasATiempo?: { cuantos: number; total: number };
  /** Reclamos de quienes compraron que ya tienen respuesta. Falta si no ha tenido. */
  reclamosResueltos?: { cuantos: number; total: number };
  seguidores: number;
  /** Quien mira ya lo sigue. Viene en el perfil del rifador. */
  loSigo?: boolean;
}

export interface RifaPasada {
  id: Id;
  nombre: string;
  fechaSorteo: FechaISO;
  loteria: Loteria;
  numeroGanador: string;
  premioEntregado: boolean;
}

export interface Video {
  id: Id;
  rifaId: Id;
  titulo: string;
  vistas: number;
  /** Duración en segundos. */
  duracion: number;
  /** Ruta local de la muestra o del marcador; nunca un servicio real. */
  fuente?: string;
  /** En un combo, en qué segundos sale cada premio. Solo de los que se sabe. */
  premios?: PremioEnVideo[];
}

/** El video que se ve en la ficha de una rifa. */
export interface VideoFicha {
  /** Falta solo en los datos de ejemplo. */
  fuente?: string;
  portada?: string;
  /** Duración en segundos. */
  duracion: number;
}

export interface PremioEnVideo {
  premioId: Id;
  desde: number;
  hasta: number;
}

/** El sorteo pasó a otro día: cuándo era y por qué. */
export interface CambioFecha {
  antes: FechaISO;
  /** «El viernes 1 es festivo y la Lotería de Medellín juega el sábado», sin punto final. */
  motivo: string;
  /** El aviso de la lotería, si lo hay. */
  enlace?: string;
}

export interface Rifa {
  id: Id;
  nombre: string;
  categoria: Categoria;
  descripcion: string;
  valorPremio: Pesos;
  precioBoleto: Pesos;
  /** Moneda de los montos (ISO), solo si no son pesos colombianos: cada rifa va en la moneda de su país. */
  moneda?: string;
  cantidadBoletos: CantidadBoletos;
  /** Cifras con que se escribe cada número: máx(4, cifras de cantidad − 1). 1.000 → 4, 100.000 → 5. */
  cifras: number;
  reglaSorteo: ReglaSorteo;
  vendidos: number;
  reservados: number;
  loteria: Loteria;
  fechaSorteo: FechaISO;
  /** Solo si el sorteo pasó a otro día y todavía no se juega. */
  cambioFecha?: CambioFecha;
  cierreVentas: FechaISO;
  estado: EstadoRifa;
  rifadorId: Id;
  garantias: Garantias;
  /** Nivel de garantías, si la fuente lo dice. Se lee con `nivelDe`, que ante la duda da el que menos promete. */
  nivel?: NivelRifa;
  /** Foto principal del premio, si el rifador la subió. */
  portada?: string;
  /** Fotos del premio; la primera es la portada. */
  fotos?: string[];
  /** El video que el rifador subió con el premio, cuando ya se puede ver. No es de Descubrir. */
  videoPremio?: VideoFicha;
  reglas: string[];
  preguntas: number;
  /** Solo cuando ya se jugó. */
  resultado?: ResultadoSorteo;
  /** Cómo se nombra el premio dentro de una frase: «la moto», «la nevera». */
  premioCorto?: string;
  /** Código de la categoría en la lista única (`catalogoCategorias`): «celulares». */
  categoriaCodigo?: string;
  /** Código del grupo de la categoría (chip de C1): «tecnologia». */
  grupo?: string;
  /** Nombre del grupo: «Tecnología». Es el mismo texto que `categoria`. */
  grupoNombre?: string;
  /** Nombre del rifador, tal como lo traen la tarjeta del catálogo y la ficha (C1 no pide el rifador aparte). */
  rifadorNombre?: string;
  /** Si el rifador está verificado (insignia junto a su nombre en C1). */
  rifadorVerificado?: boolean;
  /** Ventas suspendidas por Clover (norma, A-14): no se puede reservar ni pagar. Solo cuando lo están. */
  ventasSuspendidas?: VentasSuspendidas;
  /** Varios premios con un solo boleto ganador. `nombre` y `valorPremio` son los del combo entero. */
  esCombo?: boolean;
  premios?: PremioRifa[];
  /** «Una sola persona gana los 3 premios…». */
  quienGanaTexto?: string;
  /** Mínimo de boletos por compra, si la rifa lo pide (más de 1). Cuando quedan menos, baja a los que quedan. */
  compraMinima?: number;
  /** Lo que se paga por la compra mínima. */
  pagoMinimo?: Pesos;
  /** Dónde se vende. Sin el dato, no se dice nada. */
  lugar?: LugarVenta;
  /** Si quien mira puede comprar según el lugar de su registro. Sin el dato (no se sabe dónde vive), no viene. */
  puedeComprarAqui?: boolean;
  /** «Los 3 premios suman $ 220.000.000». */
  sumaTexto?: string;
  gastos?: GastosPremio;
  /** Las reglas con su título, si la fuente las trae así. `reglas` sigue con solo el texto. */
  reglasTituladas?: ReglaRifa[];
  /** El lugar con que el servidor decidió `puedeComprarAqui`. */
  tuLugar?: TuLugar;
}

/** Interruptor de ventas (norma, A-14), global o de una rifa. */
export interface VentasSuspendidas {
  motivo?: string;
  /** Desde cuándo. */
  desde?: FechaISO;
}

/** Categoría de la lista única de Clover (`GET /categorias/catalogo`). */
export interface CategoriaCatalogo {
  /** Código estable: «computadores-y-tecnologia». */
  codigo: string;
  /** Nombre que elige el rifador: «Computadores y tecnología». */
  nombre: string;
  /** Código del grupo (chip de C1): «tecnologia». */
  grupo: string;
  /** Nombre del grupo: «Tecnología». */
  grupoNombre: string;
  /** «habilitada» o «por_validar». */
  estado: string;
  disponibleParaCrear: boolean;
}

/** Grupo de categorías: lo que el comprador ve como chip en C1 («Tecnología» = Celulares + Computadores). */
export interface GrupoCategorias {
  codigo: string;
  nombre: string;
  /** Códigos de las categorías del grupo. */
  categorias: string[];
}

/** Lista única de categorías y sus grupos. */
export interface CatalogoCategorias {
  categorias: CategoriaCatalogo[];
  grupos: GrupoCategorias[];
}

/** Disponibilidad en vivo de una rifa (C2, C4): `GET /rifas/{codigo}/conteos` y sus eventos. */
export interface ConteosRifa {
  rifaId: Id;
  estado: EstadoRifa;
  ventasAbiertas: boolean;
  /** Boletos de la rifa. */
  emitidos: number;
  disponibles: number;
  reservados: number;
  vendidos: number;
  /** Porcentaje vendido, entero (64). */
  porcentajeVendido: number;
  /** «En vivo · 12 en reserva ahora». */
  enVivo?: string;
  /** «342 disponibles». */
  disponiblesTexto?: string;
  /** Cambia cada vez que cambia algo de los números; se compara por igualdad. */
  version: number;
  actualizadoEn: FechaISO;
  /** Ventas suspendidas (norma, A-14). Solo cuando lo están; `ventasAbiertas` llega en false. */
  ventasSuspendidas?: VentasSuspendidas;
}

export interface Fuente {
  rotulo: string;
  valor: string;
}

export interface ResultadoSorteo {
  rifaId: Id;
  fechaSorteo: FechaISO;
  loteria: Loteria;
  /** «4058». Con número al azar, las cifras que contaron: «34». */
  premioMayor: string;
  serie?: string; // «117»
  numeroGanador: string; // «0058»
  vendidosAlCierre: number;
  confirmadoEn: FechaISO;
  fuentes: Fuente[];
  acta?: string;
  /** Página de la lotería con sus resultados, si se conoce. */
  resultadosUrl?: string;
  /** Salió un número que nadie compró: no hay ganador y se sortea de nuevo. `nuevaFecha`, si ya la hay. */
  sinVender?: { nuevaFecha?: FechaISO };
}

/** Celda de la cuadrícula de números. */
export interface Numero {
  numero: string;
  estado: EstadoNumero;
  /** Código de la norma (A-10), si la API lo manda. */
  estadoColjuegos?: EstadoColjuegos;
  /** Con «tuyo»: tu reserva sin pagar que lo guarda. Sin ella, ya lo compraste. */
  reservaId?: Id;
}

export interface Comprador {
  id: Id;
  nombre: string;
  apellido: string;
  alias: string;
  ciudad: string;
  correo: string;
  celular: string;
  /** El que escribió en su registro y todavía no confirma con un código: no sirve para ingresar. */
  celularPorConfirmar?: string;
  /** Solo las últimas cifras del documento. */
  documentoTerminaEn: string;
  intereses: Categoria[];
  siguiendo: Id[];
  mayorDeEdad: boolean;
  /** Confirmó el código pero no terminó de dar sus datos: con ella todavía no se puede pagar. */
  porCompletar?: true;
}

export interface Reserva {
  id: Id;
  rifaId: Id;
  numeros: string[];
  creadaEn: FechaISO;
  vence: FechaISO;
  /** Solo si ya no sirve para pagar (se pagó, se soltó o se canceló). */
  vigente?: false;
  total: Pesos;
  /** Moneda de los montos (ISO), solo si no son pesos colombianos: cada rifa va en la moneda de su país. */
  moneda?: string;
}

export type MedioPago = 'pse' | 'tarjeta' | 'nequi' | 'daviplata';

/** Código del medio de pago en el modelo de Coljuegos (A-12): BC (débito bancario, PSE), CR (crédito), IN (otros). */
export type CodigoColjuegosPago = 'BC' | 'CR' | 'IN';

/** Medio de pago habilitado, con su código de la norma cuando se conoce. */
export interface MedioPagoNorma {
  codigo: MedioPago;
  nombre: string;
  codigoColjuegos?: CodigoColjuegosPago;
}

export const MEDIOS_PAGO: Record<MedioPago, string> = {
  pse: 'PSE',
  tarjeta: 'Tarjeta débito o crédito',
  nequi: 'Nequi',
  daviplata: 'Daviplata',
};

/** `referencia`: la del intento de pago en la pasarela («PG-…»); C8 la muestra en «Referencia del intento». */
export type ResultadoPago =
  | { estado: 'aprobado'; boletos: Boleto[]; referencia: string }
  | { estado: 'rechazado'; motivo: string; referencia: string }
  /** Daviplata: la persona escribe el código que le llegó por mensaje de texto (`entregarCodigoPago`). */
  | { estado: 'codigo'; referencia: string }
  | { estado: 'reserva_vencida' };

export interface Boleto {
  id: Id;
  rifaId: Id;
  numero: string;
  titular: string; // «Laura R.»
  compradoEn: FechaISO;
  valor: Pesos;
  /** Moneda de los montos (ISO), solo si no son pesos colombianos: cada rifa va en la moneda de su país. */
  moneda?: string;
  codigo: string; // «CLV-0427-7KQ2»
  estado: EstadoBoleto;
  /** El código sin el prefijo de ensayo («CLV-0427-7KQ2» cuando `codigo` es «ENSAYO-CLV-0427-7KQ2»). */
  codigoCorto?: string;
  /** SHA-256 del boleto en hexadecimal (norma, A-09), cuando la API lo manda. */
  hashBoleto?: string;
  /** Estado de la norma (A-10), cuando la API lo manda. */
  estadoColjuegos?: EstadoColjuegos;
}

export interface EventoLinea {
  fecha: FechaISO;
  titulo: string;
  hecho: boolean;
  /** Ya empezó y sigue: «En venta» mientras se vende. */
  enCurso?: boolean;
}

/** Estado de un boleto en el verificador público: además de los de `EstadoBoleto`, «anulado». */
export type EstadoBoletoVerificado = EstadoBoleto | 'anulado';

/**
 * Resultado de consultar un código en el verificador público (C15).
 * `valido: true` = el código existe; un boleto anulado llega con `boleto.estado: 'anulado'` y `anulacion`.
 */
export type VerificacionBoleto =
  | {
      valido: true;
      boleto: Pick<Boleto, 'numero' | 'titular' | 'codigo' | 'compradoEn' | 'codigoCorto' | 'estadoColjuegos'> & {
        estado: EstadoBoletoVerificado;
      };
      rifa: Pick<
        Rifa,
        | 'id'
        | 'nombre'
        | 'loteria'
        | 'fechaSorteo'
        | 'cierreVentas'
        | 'cantidadBoletos'
        | 'vendidos'
        | 'estado'
        | 'cifras'
        | 'reglaSorteo'
        | 'garantias'
        | 'nivel'
        | 'resultado'
      >;
      rifador: Pick<Rifador, 'nombre' | 'verificado'>;
      historial: EventoLinea[];
      /** Solo si el boleto fue anulado. */
      anulacion?: { fecha: FechaISO; motivo: string };
      /** SHA-256 del boleto (norma, A-09), si la API lo manda. */
      hash?: string;
      /** Si el hash coincide al recalcularlo con los datos guardados (A-09). */
      hashCoincide?: boolean;
      /**
       * Sello público del boleto con su prueba (TC2b), cuando el repositorio lo trae (comprobado con el código).
       * Por QR: `comprobarSello`; por PDF: `verificarBoletoPdf`.
       */
      sello?: ComprobacionSello;
    }
  | { valido: false; motivo: 'no_existe' | 'formato' };

/** Proceso para reclamar un premio (C12 a C14). */
export type PasoPremio = 'identidad' | 'entrega' | 'declaracion';
export type EstadoPaso = 'pendiente' | 'en_revision' | 'hecho' | 'rechazado';

export interface Entrega {
  fecha: FechaISO;
  franja: string;
  lugar: string;
  quienEntrega: string;
  envio: string;
  acordada: boolean;
  /** Cuándo quedó acordada la entrega. */
  confirmadaEn?: FechaISO;
  acta: string;
  actaFirmada: boolean;
  declaracionSubida: boolean;
  recibido: boolean;
}

export interface Reclamo {
  boletoId: Id;
  rifaId: Id;
  plazo: FechaISO;
  pasos: Record<PasoPremio, EstadoPaso>;
  /** Cuándo se cumplió cada paso. */
  fechas?: Partial<Record<PasoPremio, FechaISO>>;
  entrega?: Entrega;
  /** Declaración jurada subida (C14). */
  declaracion?: ArchivoSubido;
  /** Pantalla que toca (API): inicial, revision, rechazado, propuesta, coordinar, declaracion, completo, vencido. */
  variante?: VarianteReclamo;
  /** Días que quedan para reclamar (0 si venció). */
  diasRestantes?: number;
  /** Faltan 7 días o menos y la identidad no está resuelta. */
  plazoPorVencer?: boolean;
  /** Último rechazo de la verificación de identidad (C13). */
  rechazo?: RechazoVerificacion;
  /** «en_persona» cuando no autorizó la biometría: se verifica el día de la entrega. */
  modalidadIdentidad?: string;
  /** Si alguien ya comprobó quién es. Con «en_persona», nadie hasta el día de la entrega. */
  identidadVista?: boolean;
  /** Escogió «en_persona» y todavía puede verificarse en la app, o cómo va. La fecha de la entrega no se mueve. */
  enLaApp?: 'disponible' | 'en_revision' | 'rechazada';
  /** Franjas válidas para proponer otra fecha («Entre 09:00 y 12:00»). */
  franjas?: string[];
  /** Aviso antifraude («Reclamar tu premio no tiene costo…»). */
  aviso?: string;
  /**
   * Código que se le da a quien entrega el premio. Llega por correo. `codigo` solo viene en la
   * respuesta de `pedirCodigoEntrega`, una vez.
   */
  codigoEntrega?: { codigo?: string; generadoEn?: FechaISO; vence?: FechaISO; validadoEn?: FechaISO; bloqueado: boolean; ayuda?: string };
  /** Premio y número ganador, para el encabezado de C12. */
  premio?: { nombre: string; valor: Pesos };
  numero?: string;
  /** La entrega está en pausa mientras Clover revisa un caso. */
  pausada?: boolean;
  /** En un combo: el premio del que habla este reclamo. Cada premio tiene su propia entrega. */
  premioId?: Id;
  /** En un combo: el avance de todos los premios. */
  combo?: ComboReclamo;
  /** Si le toca a quien ganó proponer el día, aunque el rifador no haya propuesto. Sin el dato, sí puede. */
  puedeProponer?: boolean;
  /** Hasta cuándo tiene el rifador para entregar este premio. Corre desde que se verifica la identidad. */
  venceEntrega?: FechaISO;
  /** El trámite de escritura y registro, si el premio es una vivienda. */
  vivienda?: ViviendaReclamo;
}

/** Los pasos para que una vivienda quede a nombre de quien ganó. */
export interface ViviendaReclamo {
  pasos: {
    codigo: 'identidad' | 'tradicion' | 'escritura' | 'registro' | 'certificado' | 'llaves';
    texto: string;
    estado: 'hecho' | 'actual' | 'pendiente';
    fecha?: FechaISO;
    detalle?: string;
  }[];
  cita?: { notaria: string; fecha: FechaISO; hora: string };
  gastos?: { quienPaga?: 'rifador' | 'ganador'; texto?: string };
}

/** Cómo va un premio de un combo. Los mismos códigos de la API. */
export type EstadoPremioCombo =
  | 'validada'
  | 'prescrito'
  | 'acta_en_revision'
  | 'por_corregir'
  | 'atrasado'
  | 'espera_identidad'
  | 'en_registro'
  | 'en_escritura'
  | 'cita_acordada'
  | 'por_coordinar'
  | 'recibido';

export interface PremioComboReclamo {
  id: Id;
  orden: number;
  nombre: string;
  valor: Pesos;
  entregado: boolean;
  /** Texto del estado: «En escritura». */
  estado?: string;
  estadoCodigo?: EstadoPremioCombo;
  /** Hay una fecha propuesta sin aceptar y de quién es: `mia` espera respuesta, `rifador` espera la de quien ganó. */
  propuesta?: 'mia' | 'rifador';
  categoriaCodigo?: string;
  /** Hasta cuándo se puede reclamar. */
  venceReclamo?: FechaISO;
  /** Hasta cuándo tiene el rifador para entregarlo. No hay fecha hasta que se verifica la identidad. */
  venceEntrega?: FechaISO;
  /** Lo mismo que `venceEntrega`: la app del celular todavía lo lee con este nombre. */
  vence?: FechaISO;
  /** Pasó la fecha y no ha llegado: responde quien respalda la entrega. */
  vencida?: boolean;
  pausada?: boolean;
  cita?: { fecha: FechaISO; franja: string; lugar?: string };
  citaNotaria?: { notaria: string; fecha: FechaISO; hora: string };
  recibidoEn?: FechaISO;
}

// ---- Respaldo de entrega Clover: hace las veces de la póliza. No es un seguro ni una póliza. ----

/** Lo que cualquiera ve al revisar un código («RC-00142»), sin datos de quien ganó. */
export interface RespaldoPublico {
  codigo: string;
  estado: 'activo' | 'en_uso' | 'cerrado' | 'anulado';
  /** «En uso: Clover está respondiendo». */
  estadoTexto: string;
  emitido: FechaISO;
  /** «Clover S.A.S.» */
  responde: string;
  texto: string;
  rifa: { id: Id; premio: string; premios: string[] };
  rifador: string;
  cubreHasta: Pesos;
  diasEntrega: number;
  /** De dónde salió la plata de cada entrega que Clover hizo por este respaldo. */
  usos: number;
  aviso: string;
  /** Enlace corto para compartirlo o ponerlo en el QR: «goclover.app/rc/00142». */
  enlace?: string;
  /** Ruta del PDF para `descargar`. */
  documento?: string;
  /** Del sorteo, de cuando Clover empezó a responder y de la entrega: solo si la fuente las trae. */
  fechaSorteo?: FechaISO;
  enUsoDesde?: FechaISO;
  entregadoEn?: FechaISO;
  /** Cuándo se cerró, si ya está cerrado. */
  cerradoEn?: FechaISO;
}

export type MotivoRespaldo = 'no_entregado' | 'otra_cosa' | 'danado';

export type EstadoCasoRespaldo =
  | 'por_llamar'
  | 'por_cotizar'
  | 'espera_ganador'
  | 'por_aprobar'
  | 'compra_aprobada'
  | 'entregado'
  | 'cancelado';

/** Lo que Clover está haciendo para que quien ganó reciba su premio. */
export interface CasoRespaldo {
  codigo: string;
  estado: EstadoCasoRespaldo;
  motivo: MotivoRespaldo;
  pedidoEn: FechaISO;
  direccion: string;
  /** `detalle`: cuándo pasó o para cuándo se espera, si la fuente lo dice. */
  pasos: { clave: 'pediste' | 'rifador' | 'premio' | 'entrega'; texto: string; hecho: boolean; detalle?: string; /** Cuándo pasó, si ya pasó. */ en?: FechaISO }[];
  /** Un premio equivalente que quien ganó puede aceptar o no. */
  propuesta?: { descripcion: string; detalle?: string; valor: Pesos; porQue?: string; foto?: string };
  /** El premio equivalente que quien ganó ya aceptó: es el que va a recibir. */
  equivalenteAceptado?: { descripcion: string; valor: Pesos; porQue?: string; foto?: string };
  cita?: { fecha: FechaISO; franja?: string };
  recibidoEn?: FechaISO;
  entregadoEn?: FechaISO;
  /** Quién del equipo de Clover lleva el caso, si la fuente lo dice. */
  atiende?: string;
  /** Falta la declaración jurada para cerrar el caso. */
  faltaDeclaracion: boolean;
}

/** El respaldo visto desde un premio ganado: si ya se puede pedir y cómo va el caso. */
export interface RespaldoPremio {
  rifaId: Id;
  premio: string;
  valorPremio?: Pesos;
  /** «RC-00142». Sin código, la rifa la cubre una póliza. */
  respaldo?: string;
  enlace?: string;
  aviso?: string;
  puedePedir: boolean;
  /** Por qué todavía no se puede pedir. `codigo` es el de la API: «PLAZO_VIGENTE». */
  porQueNo?: { codigo: string; texto: string };
  venceRifador?: FechaISO;
  caso?: CasoRespaldo;
  puedeResponder: boolean;
  puedeConfirmar: boolean;
}

/** Los premios de un combo ganado y cómo va la entrega de cada uno. */
export interface ComboReclamo {
  nombre: string;
  valor: Pesos;
  total: number;
  entregados: number;
  /** «Recibiste 1 de 3 premios». */
  texto?: string;
  ayuda?: string;
  premios: PremioComboReclamo[];
}

export type VarianteReclamo =
  | 'inicial'
  | 'revision'
  | 'rechazado'
  | 'propuesta'
  | 'coordinar'
  | 'declaracion'
  | 'completo'
  | 'vencido';

export interface RechazoVerificacion {
  motivo: string;
  /** Foto que hay que repetir: `cedula_frente`, `cedula_reverso` o `selfie`. */
  fotoARepetir?: string;
  /** Todas las que hay que tomar otra vez; las demás se toman del envío anterior. */
  fotosARepetir?: string[];
  intento: number;
  /** Al segundo rechazo, «una persona de Clover te escribe». */
  contactoPersona: boolean;
}

/** Archivo que la persona sube; `tamano` en bytes. */
export interface ArchivoSubido {
  nombre: string;
  tamano: number;
  /** Referencia del archivo ya subido a la API («ARC-…»). */
  referencia?: string;
  /** Contenido para subirlo (API): un Blob/File en la web o una URI local en la app móvil. */
  contenido?: ImagenDocumento;
}

export interface Pregunta {
  id: Id;
  rifaId: Id;
  alias: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  fecha: FechaISO;
  texto: string;
  oculta?: boolean;
  respuesta?: {
    /** Dirección de la foto de quien rifa. */
    foto?: string;
    fecha: FechaISO;
    texto: string;
    automatica: boolean;
  };
}

/** Lo que una persona decidió mostrar de su perfil (C21, C22, C23). */
export type Visibilidad = 'todos' | 'seguidos' | 'nadie';

export interface Privacidad {
  perfilVisible: Visibilidad;
  /** C23: interruptores «Foto» e «Intereses». */
  mostrarFoto: boolean;
  mostrarIntereses: boolean;
  mostrarPremios: boolean;
  mostrarSiguiendo: boolean;
  /** Ciudad, grupos y rifas en las que participa: apagados hasta que la persona los prenda. */
  mostrarCiudad?: boolean;
  mostrarGrupos?: boolean;
  mostrarRifas?: boolean;
  quienPuedeEscribir: Visibilidad;
  /** `desde`: «Desde el 14/11/2026», si se sabe. */
  bloqueados: { id: Id; alias: string; desde?: string }[];
}

/** Una persona en una lista: seguidores, seguidos, amigos, comunidad o miembros. */
export interface Persona {
  /** La rifa por la que van los dos, si por eso se la sugieren. */
  rifaEnComun?: { id: Id; nombre: string };
  id: Id;
  nombre: string;
  tipo: 'comprador' | 'rifador';
  alias?: string;
  ciudad?: string;
  verificado?: boolean;
  foto?: string;
  loSigo?: boolean;
  meSigue?: boolean;
  /** Se siguen los dos. */
  esAmigo?: boolean;
  esYo?: boolean;
  /** Por qué sale en la comunidad: «También le gustan las motos». */
  motivo?: string;
}

/** Un grupo visto desde afuera: en la comunidad, en un enlace o en una invitación. */
export interface GrupoResumen {
  id: Id;
  nombre: string;
  descripcion?: string;
  cantidadMiembros: number;
  categoria?: string;
  publico?: boolean;
  /** Reglas del grupo, para leerlas antes de pedir entrar. */
  reglas?: string;
  estado: EstadoEnGrupo;
  invitadoPor?: string;
  /** Ruta de la foto del grupo: se baja con la sesión. */
  foto?: string;
}

/** `fuera`: no es miembro; `solicitado`: pidió entrar y espera respuesta; `invitado`: puede aceptar. */
export type EstadoEnGrupo = 'miembro' | 'solicitado' | 'invitado' | 'fuera';

/** «Tu gente en Clover»: solo sale quien eligió mostrarse. */
export interface Comunidad {
  personas: Persona[];
  grupos: GrupoResumen[];
  personasVacio?: string;
  gruposVacio?: string;
  nota?: string;
}

/** Premio entregado por un rifador (su perfil). */
export interface EntregaRifador {
  rifaId: Id;
  premio: string;
  numeroGanador: string;
  fechaSorteo: FechaISO;
  entregadoEn: FechaISO;
  ciudad?: string;
}

/** Motivo de la lista de reportes (C29). */
export interface MotivoReporte {
  codigo: string;
  texto: string;
}

/** Documento que se puede descargar: comprobante, boletos, acta, certificado. */
export interface DocumentoDescarga {
  clave: string;
  titulo: string;
  detalle?: string;
  /** Con qué se pide a `descargar`. */
  ruta: string;
  formato: string;
}

/** Archivo descargado, listo para guardar o compartir. */
export interface ArchivoDescargado {
  nombre: string;
  tipo: string;
  contenido: Blob;
}

export interface PerfilComprador {
  id: Id;
  alias: string;
  iniciales: string;
  ciudad?: string;
  intereses?: Categoria[];
  siguiendo?: string[];
  premios?: { rifa: string; fecha: FechaISO }[];
  /** Si su privacidad le deja recibir mensajes de quien mira. */
  aceptaMensajes: boolean;
  /** Por qué no recibe mensajes, o que el primero le llega como solicitud. */
  notaMensajes?: string;
  seguidores?: number;
  loSigo?: boolean;
  meSigue?: boolean;
  esAmigo?: boolean;
  esRifador?: boolean;
  bloqueadoPorMi?: boolean;
  /** Dirección completa. En el perfil propio, la ruta: se baja con la sesión (`descargar`), porque puede estar oculta. */
  foto?: string;
  /** Grupos y rifas: solo si la persona prendió esos permisos. `tuTambien`: quien mira también está. */
  grupos?: { id: Id; nombre: string; miembros?: number; tuTambien?: boolean; foto?: string }[];
  rifas?: { id: Id; nombre: string; tuTambien?: boolean; fechaSorteo?: FechaISO }[];
  /** Año en que abrió su cuenta. */
  enCloverDesde?: number;
  /** «Tienen en común 1 grupo y 1 rifa» */
  enComun?: string;
}

export type TipoConversacion = 'asistente' | 'rifador' | 'comprador' | 'grupo' | 'canal';

export interface Conversacion {
  id: Id;
  tipo: TipoConversacion;
  nombre: string;
  verificado?: boolean;
  vistaPrevia: string;
  fecha: FechaISO;
  noLeidos: number;
  fijada?: boolean;
  silenciada?: boolean;
  rifaId?: Id;
  /** De un grupo, la ruta: se baja con sesión (`descargar`). De una persona, la dirección completa de su foto. */
  foto?: string;
  miembros?: number;
  /** Para chats uno a uno: id del rifador o del comprador. */
  contraparteId?: Id;
  bloqueada?: boolean;
  /** Si no puede escribir: por qué («Espera a que acepte tu solicitud»). */
  noPuedeEscribir?: string;
  /** Un primer mensaje que todavía no han aceptado. `recibida`: la acepta o rechaza quien mira. */
  solicitud?: 'recibida' | 'enviada';
  archivada?: boolean;
}

export type TipoMensaje = 'texto' | 'rifa' | 'aviso_bloqueo' | 'sistema' | 'compra';

export interface Mensaje {
  id: Id;
  /** Lo tuyo: con qué nombre salió de tu app. La burbuja que ya se ve se reconoce por este. */
  idCliente?: string;
  conversacionId: Id;
  autor: 'yo' | 'otro' | 'asistente' | 'sistema';
  /** Alias o nombre que se muestra en grupos y canales. */
  nombreAutor?: string;
  /** Dirección de la foto de quien lo escribió, si no eres tú. */
  fotoAutor?: string;
  fecha: FechaISO;
  tipo: TipoMensaje;
  texto: string;
  rifaId?: Id;
  /** Datos ocultos por la regla del chat (teléfonos, enlaces de pago). */
  ocultos?: ('telefono' | 'enlace_pago')[];
  estado?: 'enviando' | 'enviado' | 'visto' | 'error';
  /** Rutas de las fotos: se piden con `descargar` (exigen sesión). */
  fotos?: string[];
  /** Por ruta: qué pasa con una foto propia que todavía no se ve («En revisión»). */
  estadoFotos?: Record<string, string>;
  /** De otra persona: cuántas fotos esperan revisión. No llegan. */
  fotosEnRevision?: number;
  /** Título de una publicación de canal (C28): «Póliza al día». */
  titulo?: string;
  /** Video que acompaña una publicación de canal (C28). */
  videoId?: Id;
  /** Lo que acompaña una respuesta del asistente (tarjetas, boletos, confirmación). */
  datosAsistente?: Omit<RespuestaAsistente, 'texto'>;
}

export interface Grupo {
  id: Id;
  nombre: string;
  /** `foto`: dirección completa, si la muestra. */
  miembros: { id: Id; alias: string; admin?: boolean; foto?: string }[];
  rifas: Id[];
  /** Alias de quien compartió cada rifa (C26, pestaña «Rifas»). */
  /** Qué pasa con la foto que acaba de subir quien administra: «En revisión». Solo la ve esa persona. */
  fotoEnRevision?: string;
  compartidasPor?: Record<Id, string>;
  /** Ruta de la foto en la API: necesita sesión, así que se pide con `descargar`. */
  foto?: string;
  /** Vacío si el grupo no tiene enlace o quien mira no es miembro. */
  enlaceInvitacion: string;
  descripcion?: string;
  publico?: boolean;
  categoria?: string;
  /** Cuántas personas hay; quien no es miembro ve el número, no la lista. */
  cantidadMiembros?: number;
  reglas?: string;
  /** Sin el dato, quien mira es miembro. */
  estado?: EstadoEnGrupo;
  soyAdmin?: boolean;
  /** Cuántas personas piden entrar (administradores). */
  solicitudesPendientes?: number;
}

export type ObjetoReporte = 'video' | 'perfil' | 'mensaje' | 'grupo' | 'pregunta' | 'conversacion' | 'rifa';

export interface Reporte {
  objeto: ObjetoReporte;
  objetoId: Id;
  /** Texto del motivo o su código (`motivosReporte`). */
  motivo: string;
  detalle?: string;
  /** Capturas: el archivo (Blob/File o URI). Un nombre suelto solo le sirve al repositorio de ejemplo. */
  evidencia?: (string | ArchivoSubido | ImagenDocumento)[];
}

/**
 * Interruptores de C16. `resultados` y `pasosPremio` siempre van activos (no se pueden apagar).
 * - resultados: «Resultados de mis sorteos»
 * - recordatorios: «Recordatorio el día del sorteo»
 * - pasosPremio: «Pasos para reclamar un premio»
 * - mensajes: «Mensajes nuevos»
 * - canales: «Novedades de rifadores que sigues»
 * - novedades: «Rifas nuevas según tus intereses»
 * - correo: «Recibirlas también por correo»
 */
export interface PreferenciasNotificacion {
  mensajes: boolean;
  canales: boolean;
  resultados: boolean;
  recordatorios: boolean;
  novedades: boolean;
  pasosPremio: boolean;
  correo: boolean;
}

export type EstadoPermiso = 'sin_preguntar' | 'concedido' | 'negado' | 'ahora_no';

export interface Cuenta {
  comprador: Comprador;
  notificaciones: PreferenciasNotificacion;
  permisoNotificaciones: EstadoPermiso;
  reclamos: ReclamoCuenta[];
}

/** Datos de la cuenta que la persona puede cambiar (C16). */
export type DatosCuenta = Partial<Pick<Comprador, 'nombre' | 'apellido' | 'alias' | 'correo' | 'celular' | 'ciudad'>> & {
  /** Foto del perfil (JPG o PNG); `null` la quita. */
  foto?: ImagenDocumento | null;
};

/** Mensaje dentro de un reclamo de soporte. */
export interface MensajeReclamo {
  id: Id;
  autor: 'yo' | 'soporte';
  fecha: FechaISO;
  texto: string;
  /** Cuántos archivos van con el mensaje. */
  adjuntos?: number;
}

/** Reclamo de soporte con su detalle y la conversación con soporte (C16). */
export interface ReclamoCuentaDetalle extends ReclamoCuenta {
  detalle: string;
  rifaId?: Id;
  mensajes: MensajeReclamo[];
}

/** Reclamo de soporte (C16). `fecha` es cuando se abrió. */
export interface ReclamoCuenta {
  id: Id;
  tema: string;
  estado: 'abierto' | 'respondido' | 'cerrado';
  fecha: FechaISO;
  /** «Respuesta antes del 19/12/2026», mientras está abierto. */
  respuestaAntesDe?: FechaISO;
  /** Cuándo se resolvió («Resuelto · 03/11/2026»). */
  cerradoEn?: FechaISO;
}

/** Botón de texto bajo una respuesta del asistente: lleva a otra pantalla, nunca compra solo. */
export interface AccionAsistente {
  texto: string;
  destino: 'rifa' | 'comprobantes' | 'boletos' | 'boleto' | 'premio' | 'completar_cuenta' | 'control';
  id?: Id;
}

/** Respuesta del asistente: siempre se identifica como inteligencia artificial. */
export interface RespuestaAsistente {
  texto: string;
  rifas?: Id[];
  boletos?: Id[];
  /** Acciones que piden confirmación explícita (reservar, pagar). */
  confirmacion?: { pregunta: string; accion: 'reservar' | 'pagar'; rifaId: Id; numeros: string[] };
  /** Rifa cuyo Sello de garantías completo se muestra (C30). */
  garantiasDe?: Id;
  /** Preguntaron por una rifa que no se vende donde está la persona: se ofrece ver las de su ciudad. */
  porLugar?: { rifaId: Id; ciudad?: string };
  /** Contó que el juego se le salió de las manos: pausa, línea de ayuda y autoexclusión. */
  ayudaJuego?: { linea: string };
  /** Texto que va después de las tarjetas o los boletos. */
  textoFinal?: string;
  acciones?: AccionAsistente[];
  /** Chips de sugerencia: al tocarlos se envían como pregunta. */
  sugerencias?: string[];
}

// ---- Registro del jugador (norma de Coljuegos, requerimientos técnicos §3.3.2.1, RQ-104 a RQ-110) ----------

/** Tipo de identificación del jugador (sin tarjeta de identidad: los menores no pueden comprar). */
export type TipoIdentificacion = 'CC' | 'CE' | 'PPT' | 'PA' | 'PEP';

export type Genero = 'femenino' | 'masculino' | 'otro';

/** Municipio de Colombia con su código DANE de 5 cifras (p. ej. Medellín = 05001). */
export interface Municipio {
  codigoDane: string;
  nombre: string;
  departamento: string;
  /** Código DANE del departamento (2 cifras), cuando se conoce. */
  departamentoCodigo?: string;
  /**
   * Solo en `municipioPorUbicacion`: true si se calculó por la cabecera más cercana (cerca de un límite puede
   * ser el vecino). La persona lo confirma.
   */
  aproximado?: boolean;
}

/** Departamento de Colombia (DIVIPOLA). */
export interface Departamento {
  codigo: string;
  nombre: string;
  /** Cantidad de municipios. */
  municipios: number;
}

/** Lugar de nacimiento o de expedición: municipio de Colombia o texto libre (personas nacidas fuera). */
export interface Lugar {
  municipio?: Municipio;
  /** Lo que se muestra: «Medellín, Antioquia» o «Caracas, Venezuela». */
  texto: string;
}

/** Los datos que la norma exige (§3.3.2.1). Fechas como AAAA-MM-DD. */
export interface DatosJugador {
  tipoIdentificacion: TipoIdentificacion;
  numeroIdentificacion: string;
  primerNombre: string;
  segundoNombre?: string;
  primerApellido: string;
  segundoApellido?: string;
  genero: Genero;
  fechaNacimiento: string;
  lugarNacimiento: Lugar;
  fechaExpedicion: string;
  lugarExpedicion: Lugar;
  /** Con cédula de extranjería, PPT o PEP (documentos que vencen). */
  vencimientoDocumento?: string;
  correo: string;
  celular: string;
  /** Municipio de residencia (DIVIPOLA; el departamento son las dos primeras cifras del código). */
  municipio: Municipio;
  /** Dirección de residencia (plan Coljuegos A-05; dato sensible). Opcional en el tipo por compatibilidad; la validación la exige. */
  direccion?: string;
  /** ¿Es (o fue hace poco) una persona expuesta políticamente? Sin valor: no lo ha dicho. Optativo. */
  expuestaPoliticamente?: boolean;
  /** Autorización de tratamiento de datos (Ley 1581 de 2012). */
  autorizaDatos: boolean;
}

/** De dónde salió un dato leído del documento. */
export type FuenteLectura = 'codigo_barras' | 'zona_lectura_mecanica' | 'texto_impreso' | 'no_leido';

/** Un campo leído del documento, con la confianza de la lectura (0 a 1). `valor: null` = no se pudo leer. */
export interface CampoLeido<T = string> {
  valor: T | null;
  confianza: number;
  /** De dónde salió («leído del código de barras»), si el lector lo dice. */
  fuente?: FuenteLectura;
}

/** Lo que el lector de documentos pudo sacar de la cédula. Nada se guarda hasta que la persona confirma. */
export interface LecturaDocumento {
  tipoIdentificacion: CampoLeido<TipoIdentificacion>;
  numeroIdentificacion: CampoLeido;
  primerNombre: CampoLeido;
  segundoNombre: CampoLeido;
  primerApellido: CampoLeido;
  segundoApellido: CampoLeido;
  genero: CampoLeido<Genero>;
  fechaNacimiento: CampoLeido;
  lugarNacimiento: CampoLeido<Lugar>;
  fechaExpedicion: CampoLeido;
  lugarExpedicion: CampoLeido<Lugar>;
  vencimientoDocumento: CampoLeido;
  /** Referencia del archivo subido (API: `ARC-…`), para auditoría. */
  referencia?: string;
  /** Id de la lectura en la API: se manda al confirmar (`guardarDatosJugador` lo usa solo). */
  lecturaId?: string;
  /** Cuándo se borran las fotos y lo leído si no se confirma. */
  seBorraEn?: FechaISO;
}

/** Imagen del documento: un Blob/File en la web o una URI local en la app móvil. */
export type ImagenDocumento = Blob | { uri: string; nombre?: string; tipo?: string };

/** Por debajo de este umbral, la pantalla de confirmación resalta el campo para revisarlo. */
export const CONFIANZA_MINIMA = 0.85;

/** Ubicación de la persona al comprar (RQ-109). */
export interface Ubicacion {
  latitud: number;
  longitud: number;
  /** Precisión en metros, si el dispositivo la da. */
  precision?: number;
  /** Cuándo la tomó el dispositivo. */
  capturadaEn?: FechaISO;
}

export interface EstadoRegistro {
  /** Ya completó los datos de la norma. */
  completo: boolean;
  /** Hace más de 12 meses que no confirma sus datos (RQ-106): mostrar la pantalla corta de confirmación. */
  requiereConfirmacion: boolean;
  /** Cuándo se confirmaron por última vez. */
  confirmadoEn?: FechaISO;
  /** Cuándo vence la confirmación (`jugador_actualizacion_meses` después). */
  vence?: FechaISO;
  datos?: DatosJugador;
  /** Campos de `DatosJugador` que faltan (vacío si está completo). */
  faltan?: string[];
  /** Si ya puede pagar: registro completo y confirmado a tiempo. */
  puedeComprar?: boolean;
  /** Días que faltan para tener que confirmar de nuevo. */
  diasParaActualizar?: number;
  /** De dónde salió cada dato guardado (API). */
  origenes?: Partial<Record<keyof DatosJugador, OrigenDato>>;
  /** Correo de la cuenta (se propone para el registro). */
  correoCuenta?: string;
}

/** Origen de un dato del registro: leído del documento y confirmado, propuesto y aceptado, o escrito a mano. */
export interface OrigenDato {
  origen: 'documento' | 'confirmado' | 'manual';
  /** codigo_barras, zona_lectura_mecanica, texto_impreso, cuenta o propuesta. */
  fuente?: string;
}

// ---- Parámetros de la compra (norma; `GET /parametros`) -----------------------------------------------

/** Cómo se calcula el cierre de ventas. */
export interface ReglaCierreVentas {
  /** `dia_habil_anterior` (norma, A-01) u `horas_antes` (supuesto viejo). */
  regla: 'dia_habil_anterior' | 'horas_antes';
  /** Hora del cierre («18:00») con `dia_habil_anterior`; sin ella, la hora del sorteo. */
  hora?: string;
  /** Con `horas_antes`. */
  horasAntes?: number;
}

/**
 * Plazos y reglas que la app muestra y no debe escribir a mano (A-01, A-02, A-03, A-04, A-05, A-06, A-08,
 * A-12, A-14). Cada valor viene de la API o, en ejemplo, de la norma.
 */
export interface ParametrosCompra {
  /** Minutos que dura una reserva (10, fijo por la norma). */
  reservaMinutos: number;
  /** Plazo para reclamar un premio: 12 meses (norma) o, mientras la API no cambie, 30 días. */
  plazoReclamoPremio: { cantidad: number; unidad: 'meses' | 'dias' };
  cierreVentas: ReglaCierreVentas;
  edadMinima: number;
  /** Cada cuántos meses se confirman los datos del jugador. */
  actualizacionJugadorMeses: number;
  /** Registro del jugador antes de la primera compra. */
  registroAntesDeComprar: boolean;
  /** Ubicación obligatoria al comprar (en ensayo no bloquea). */
  ubicacionRequerida: boolean;
  /** Un ingreso nuevo cierra las demás sesiones. */
  sesionUnica: boolean;
  /** Máximo de números por compra. */
  maximoNumerosPorCompra: number;
  /** Medios de pago habilitados, en orden. */
  mediosPago: MedioPagoNorma[];
  /** Franjas de entrega del premio («Entre 09:00 y 12:00»). */
  franjasEntrega: string[];
  /** Solo cuando las ventas están suspendidas para todas las rifas (A-14). */
  ventasSuspendidas?: VentasSuspendidas;
  /** Derechos de explotación en puntos básicos sobre el total emitido (1400 = 14 %), si la fuente lo dice. */
  derechosExplotacionPb?: number;
  /** Valor mínimo del premio en puntos básicos sobre el total emitido (3000 = 30 %), si la fuente lo dice. */
  premioMinimoPb?: number;
  /** Meses que se guardan las fotos de identidad del ganador después de la entrega, si la fuente lo dice. */
  retencionIdentidadMeses?: number;
  /**
   * Textos listos para mostrar: «10 minutos», «12 meses», «un día hábil antes del sorteo»; los porcentajes
   * («14 %», «30 %») y la retención («6 meses») solo cuando se conocen.
   */
  textos: {
    reserva: string;
    plazoReclamo: string;
    cierreVentas: string;
    actualizacionJugador: string;
    derechosExplotacion?: string;
    premioMinimo?: string;
    retencionIdentidad?: string;
  };
}
