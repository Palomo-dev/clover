/** Mensajes al instante. */
export interface ServiciosEnVivo {
  /**
   * Llama a `alLlegar` con cada mensaje nuevo de cualquiera de tus conversaciones, hasta que se cancele la señal.
   * Se reconecta sola; termina antes solo si la sesión se cerró. En el ejemplo no llega nada.
   */
  escucharMensajes(alLlegar: () => void, senal: AbortSignal): Promise<void>;
}
