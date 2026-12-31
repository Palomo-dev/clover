/** R20 · la revisión previa de un video: lo que cumple y lo que falta, antes de enviarlo. No guarda nada. */
export interface VideoPorRevisar {
  rifaId: string;
  titulo?: string;
  texto: string;
  duracionSegundos: number;
  ancho: number;
  alto: number;
}

export interface RevisionPreviaVideo {
  cumplen: string[];
  observaciones: { codigo: string; titulo: string; texto: string }[];
  /** Lo que la revisión automática no puede ver: lo mira una persona. */
  porMirar: string[];
  /** Quién decide. */
  pie: string;
}

/** En qué ancho se pide una foto: 320 para una lista, 800 para una tarjeta y 1600 a todo el ancho. */
export type AnchoFotoPremio = 320 | 800 | 1600;

export interface ServiciosVideos {
  /** Una foto de tus premios (`Premio.fotosRef`), en cualquier estado de la rifa. */
  leerFotoPremio(referencia: string, ancho: AnchoFotoPremio): Promise<Blob>;
  /** `null` en el ejemplo: ahí la hace la app. */
  revisarVideoAntes(video: VideoPorRevisar): Promise<RevisionPreviaVideo | null>;
  leerPortadaVideo(videoId: string): Promise<Blob>;
  /** El video como lo subiste, para verlo de nuevo. */
  leerArchivoVideo(videoId: string): Promise<Blob>;
}
