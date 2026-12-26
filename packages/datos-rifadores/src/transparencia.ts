/**
 * Transparencia del sorteo (diseño aprobado `diseno/sorteo/`, plan `docs/coljuegos/PLAN-transparencia.md`).
 * Pantallas del rifador: TR1 (tipo de sorteo al crear la rifa, amplía R9), TR2 (día del sorteo, amplía R15; rige la
 * variante A: transmite Clover) y TR3 (sello de los boletos de la rifa, amplía R14).
 *
 * Decisiones del usuario: el número aleatorio ACOMPAÑA a la lotería (la lotería sigue para rifas de hasta 10.000
 * boletos); el sello usa un solo registro público por ahora; quién paga el sorteo con número aleatorio no está decidido,
 * así que su costo no se inventa (`SorteoAleatorio.costo` queda sin definir y la fila no se muestra).
 */
import type { CantidadBoletos, FechaISO, InstanteISO, PasoLinea, Pesos } from './tipos';

/** Cómo se elige al ganador: con el premio mayor de una lotería tradicional o con un número aleatorio en vivo (GNA). */
export type TipoSorteo = 'loteria' | 'aleatorio';

/** Disponibilidad del sorteo con número aleatorio (TR1). */
export interface SorteoAleatorio {
  /** false mientras el operador y la autoridad no aprueben el generador (TR1c: la opción se ve apagada). */
  disponible: boolean;
  /** Ventana de horas en que se puede programar («08:00» a «22:00»). */
  horaDesde?: string;
  horaHasta?: string;
  /** Redes donde Clover transmite, además de la app y la web (propuesta: YouTube y Facebook). */
  redes?: string[];
  /** Hora que propone Clover («20:00»). */
  horaOmision?: string;
  /** Costo por sorteo. **Sin definir** hasta que se decida quién lo paga: la fila queda oculta. */
  costo?: Pesos;
}

/** Tipos de sorteo permitidos para un tamaño: lotería hasta 10.000 boletos; número aleatorio en todos. */
export function tiposPermitidos(boletos: CantidadBoletos): TipoSorteo[] {
  return boletos <= 10_000 ? ['loteria', 'aleatorio'] : ['aleatorio'];
}

/** Estado del día del sorteo con número aleatorio (TR2). */
export type EstadoDiaSorteo = 'preparacion' | 'en_vivo' | 'con_ganador' | 'sin_vender';

/** Una red o canal que transmite, con cuántas personas lo ven (las cifras las da cada red). */
export interface AudienciaCanal {
  canal: string;
  personas: number;
}

/** Día del sorteo de una rifa con número aleatorio (TR2a, c, d, e). */
export interface DiaSorteo {
  rifaId: string;
  titulo: string;
  tipo: TipoSorteo;
  fecha: FechaISO;
  /** `HH:MM`. */
  hora: string;
  /** Instante del sorteo, para la cuenta regresiva. */
  instante: InstanteISO;
  estado: EstadoDiaSorteo;
  /** Lo que deja listo el sorteo: ventas cerradas, boletería reportada, lista sellada, prueba de transmisión, en vivo. */
  preparacion: (PasoLinea & { detalle?: string })[];
  /** Quién conduce (variante A: el equipo de Clover). */
  conduce: 'clover';
  /** Enlace único de la página pública del sorteo, para compartir. */
  enlace: string;
  /** Redes donde también sale la transmisión. */
  redes: string[];
  /** Compradores a los que ya se les avisó. */
  avisados: number;
  /** Durante la transmisión (TR2c). */
  transmision?: { audiencia: AudienciaCanal[]; total: number };
  /** Paso a paso del sorteo: número pedido, esperando el número con su prueba, boleto ganador. */
  pasos?: PasoLinea[];
  /** Resultado (TR2d con ganador; TR2e sin vender). */
  resultado?: ResultadoAleatorio;
  /** Solicitud de reprogramación cuando el número cayó en un boleto sin vender (TR2e). */
  reprogramacion?: Reprogramacion;
}

export interface ResultadoAleatorio {
  /** Boleto sorteado, con las cifras del tamaño («31508»). */
  numero: string;
  /** Número al azar completo, recortado para mostrar («…12731508»). */
  numeroAlAzar: string;
  vendido: boolean;
  /** Quién ganó, si el boleto se vendió («Ana P.», «Bucaramanga»). */
  ganador?: { nombre: string; ciudad: string };
  /** Cuándo lo registró el sistema (con número aleatorio el sistema registra solo el ganador y el enlace). */
  registrado: InstanteISO;
  /** Hash de la transacción con la prueba («0x7f3c…a9e1»). */
  prueba: string;
}

export interface Reprogramacion {
  /** Fecha y hora propuestas por Clover; el rifador las puede cambiar y la autoridad puede pedir otra. */
  fechaPropuesta: FechaISO;
  horaPropuesta: string;
  motivo: string;
  soporte: string;
  /** Boletos vendidos que siguen en el nuevo intento. */
  boletosQueSiguen: number;
  /** Ya se envió a la autoridad. */
  enviada?: InstanteISO;
}

/** Sello público de los boletos de una rifa (TR3a, b). Un solo registro público por ahora. */
export interface SelloBoletos {
  rifaId: string;
  titulo: string;
  vendidos: number;
  sellados: number;
  /** En camino: el registro público confirma en unas horas. */
  sellando: number;
  /** El registro no respondió y Clover reintenta solo. */
  demorados: number;
  ultimoSello?: InstanteISO;
  /** Cada boleto demorado, con el intento y la hora del próximo. */
  listaDemorados: { numero: string; intento: number; intentos: number; proximo: InstanteISO }[];
  /** Horas tras las que el equipo de Clover revisa un sello demorado y avisa. */
  horasRevision: number;
  /** Enlace del verificador público para compartir con los compradores. */
  verificador: string;
}
