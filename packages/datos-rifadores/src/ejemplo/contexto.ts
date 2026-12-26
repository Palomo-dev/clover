import type { BorradorRifa, CasoSoporte, Conversacion, Grupo, Mensaje, Pregunta, ReglasRifa, Rifa, Rifador } from '../tipos';

/** Lo que el repositorio de ejemplo les presta a los módulos de esta carpeta. */
export interface ContextoEjemplo {
  esperar: <T>(v: T) => Promise<T>;
  /** Para las operaciones que lanzan su error al momento. */
  intentar: <T>(hacer: () => T) => Promise<T>;
  nuevoId: (prefijo: string) => string;
  /** Estado compartido: se cambia en el sitio. */
  rifador: Rifador;
  rifas: Rifa[];
  conversaciones: Conversacion[];
  mensajes: Mensaje[];
  grupos: Grupo[];
  preguntas: Pregunta[];
  casos: CasoSoporte[];
  /** Fotos de los mensajes, por referencia. */
  fotos: Map<string, Blob>;
  /** A quienes aceptaste en un grupo durante la visita. */
  entraron: { grupo: string; persona: string; nombre: string }[];
  borrador: () => BorradorRifa | null;
  cincoGarantias: boolean;
  reglas: ReglasRifa;
}
