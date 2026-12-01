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

export type Pesos = number;
export type FechaISO = string;
export type Id = string;

export type Loteria = 'Medellín' | 'Manizales' | 'Bogotá' | 'Boyacá';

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

export interface Garantias {
  rifadorVerificado: boolean;
  premioVerificado: boolean;
  /** «Res. 0000 de 2026» */
  autorizacion: string;
  /** «Póliza N.º 000000» */
  poliza: string;
  polizaVigente: boolean;
  /** «Comprobante N.º 000000» */
  derechos: string;
  derechosPagados: boolean;
}

export interface Comprobante {
  id: Id;
  tipo: 'autorizacion' | 'poliza' | 'derechos' | 'premio' | 'rifador';
  titulo: string;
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
  ciudad: string;
  verificado: boolean;
  enCloverDesde: string; // «03/2025»
  descripcion: string;
  rifasRealizadas: number;
  premiosEntregados: number;
  seguidores: number;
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
}

export interface Rifa {
  id: Id;
  nombre: string;
  categoria: Categoria;
  descripcion: string;
  valorPremio: Pesos;
  precioBoleto: Pesos;
  cantidadBoletos: CantidadBoletos;
  /** Cifras con que se escribe cada número: máx(4, cifras de cantidad − 1). 1.000 → 4, 100.000 → 5. */
  cifras: number;
  reglaSorteo: ReglaSorteo;
  vendidos: number;
  reservados: number;
  loteria: Loteria;
  fechaSorteo: FechaISO;
  cierreVentas: FechaISO;
  estado: EstadoRifa;
  rifadorId: Id;
  garantias: Garantias;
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
}

export interface Fuente {
  rotulo: string;
  valor: string;
}

export interface ResultadoSorteo {
  rifaId: Id;
  fechaSorteo: FechaISO;
  loteria: Loteria;
  premioMayor: string; // «4058»
  serie?: string; // «117»
  numeroGanador: string; // «0058»
  vendidosAlCierre: number;
  confirmadoEn: FechaISO;
  fuentes: Fuente[];
  acta?: string;
}

/** Celda de la cuadrícula de números. */
export interface Numero {
  numero: string;
  estado: EstadoNumero;
}

export interface Comprador {
  id: Id;
  nombre: string;
  apellido: string;
  alias: string;
  ciudad: string;
  correo: string;
  celular: string;
  /** Solo las últimas cifras del documento. */
  documentoTerminaEn: string;
  intereses: Categoria[];
  siguiendo: Id[];
  mayorDeEdad: boolean;
}

export interface Reserva {
  id: Id;
  rifaId: Id;
  numeros: string[];
  creadaEn: FechaISO;
  vence: FechaISO;
  total: Pesos;
}

export type MedioPago = 'pse' | 'tarjeta' | 'nequi' | 'daviplata';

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
  | { estado: 'reserva_vencida' };

export interface Boleto {
  id: Id;
  rifaId: Id;
  numero: string;
  titular: string; // «Laura R.»
  compradoEn: FechaISO;
  valor: Pesos;
  codigo: string; // «CLV-0427-7KQ2»
  estado: EstadoBoleto;
  /** El código sin el prefijo de ensayo («CLV-0427-7KQ2» cuando `codigo` es «ENSAYO-CLV-0427-7KQ2»). */
  codigoCorto?: string;
}

export interface EventoLinea {
  fecha: FechaISO;
  titulo: string;
  hecho: boolean;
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
      boleto: Pick<Boleto, 'numero' | 'titular' | 'codigo' | 'compradoEn' | 'codigoCorto'> & { estado: EstadoBoletoVerificado };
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
        | 'resultado'
      >;
      rifador: Pick<Rifador, 'nombre' | 'verificado'>;
      historial: EventoLinea[];
      /** Solo si el boleto fue anulado. */
      anulacion?: { fecha: FechaISO; motivo: string };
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
}

/** Archivo que la persona sube; `tamano` en bytes. */
export interface ArchivoSubido {
  nombre: string;
  tamano: number;
}

export interface Pregunta {
  id: Id;
  rifaId: Id;
  alias: string;
  fecha: FechaISO;
  texto: string;
  oculta?: boolean;
  respuesta?: {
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
  quienPuedeEscribir: Visibilidad;
  bloqueados: { id: Id; alias: string }[];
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
  miembros?: number;
  /** Para chats uno a uno: id del rifador o del comprador. */
  contraparteId?: Id;
  bloqueada?: boolean;
}

export type TipoMensaje = 'texto' | 'rifa' | 'aviso_bloqueo' | 'sistema' | 'compra';

export interface Mensaje {
  id: Id;
  conversacionId: Id;
  autor: 'yo' | 'otro' | 'asistente' | 'sistema';
  /** Alias o nombre que se muestra en grupos y canales. */
  nombreAutor?: string;
  fecha: FechaISO;
  tipo: TipoMensaje;
  texto: string;
  rifaId?: Id;
  /** Datos ocultos por la regla del chat (teléfonos, enlaces de pago). */
  ocultos?: ('telefono' | 'enlace_pago')[];
  estado?: 'enviando' | 'enviado' | 'visto' | 'error';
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
  miembros: { id: Id; alias: string; admin?: boolean }[];
  rifas: Id[];
  /** Alias de quien compartió cada rifa (C26, pestaña «Rifas»). */
  compartidasPor?: Record<Id, string>;
  enlaceInvitacion: string;
}

export type ObjetoReporte = 'video' | 'perfil' | 'mensaje' | 'grupo' | 'pregunta' | 'conversacion' | 'rifa';

export interface Reporte {
  objeto: ObjetoReporte;
  objetoId: Id;
  motivo: string;
  detalle?: string;
  evidencia?: string[];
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
export type DatosCuenta = Partial<Pick<Comprador, 'nombre' | 'apellido' | 'alias' | 'correo' | 'celular' | 'ciudad'>>;

/** Mensaje dentro de un reclamo de soporte. */
export interface MensajeReclamo {
  id: Id;
  autor: 'yo' | 'soporte';
  fecha: FechaISO;
  texto: string;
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
  destino: 'rifa' | 'comprobantes' | 'boletos' | 'boleto' | 'premio' | 'completar_cuenta';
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
  /** Texto que va después de las tarjetas o los boletos. */
  textoFinal?: string;
  acciones?: AccionAsistente[];
  /** Chips de sugerencia: al tocarlos se envían como pregunta. */
  sugerencias?: string[];
}
