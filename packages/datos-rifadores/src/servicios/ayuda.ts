/** Preguntas frecuentes. Las escribe el servidor con los plazos y porcentajes vigentes. */
export interface PreguntaFrecuente {
  clave: string;
  pregunta: string;
  respuesta: string;
}

export interface SeccionAyuda {
  titulo: string;
  preguntas: PreguntaFrecuente[];
}

export interface ServiciosAyuda {
  /** Se puede leer sin sesión. */
  preguntasFrecuentes(): Promise<SeccionAyuda[]>;
}
