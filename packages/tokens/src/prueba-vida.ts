/**
 * La prueba de vida, igual en las cuatro apps: qué se le pide a la persona y en qué orden se toman y se revisan las
 * fotos. Los pasos los manda el servidor en un orden que cambia cada vez; aquí no se decide si una foto sirve.
 * No depende de React: cada interfaz la envuelve en su `usePruebaVida`.
 */
export type PasoVida = "frente" | "izquierda" | "derecha" | "cerca";

export interface PruebaVida {
  id: string;
  pasos: PasoVida[];
  hechos: number;
  siguiente: PasoVida | null;
  /** Al terminar: la referencia de la selfie que se manda en la verificación. */
  selfie: string | null;
}

/** Por qué no sirvió una foto, en palabras para la persona. */
export interface FalloFoto {
  /** Código del servidor (`borrosa`, `falta_girar`…), `conexion` u `otro`. */
  motivo: string;
  titulo: string;
  texto: string;
  /** Lado de la cédula que hay que repetir. */
  lado?: "frente" | "respaldo";
  /** La prueba de vida se cerró: toca empezar otra. */
  reinicia?: boolean;
}

export const GUIA_VIDA: Record<PasoVida, { pide: string; detalle: string }> = {
  frente: { pide: "Pon tu cara en el marco", detalle: "Mira de frente" },
  izquierda: { pide: "Gira la cabeza a tu izquierda", detalle: "Despacio, sin salirte del marco" },
  derecha: { pide: "Gira la cabeza a tu derecha", detalle: "Despacio, sin salirte del marco" },
  cerca: { pide: "Mira de frente y acércate", detalle: "Hasta que tu cara llene el marco" },
};

export type EstadoVida =
  | { fase: "preparando" }
  | { fase: "paso"; paso: PasoVida; hechos: number; total: number; revisando: boolean; fallo?: FalloFoto }
  | { fase: "detenida"; fallo: FalloFoto }
  | { fase: "lista"; selfie: string };

export interface OpcionesVida<Foto> {
  empezar: () => Promise<PruebaVida>;
  darPaso: (id: string, paso: PasoVida, foto: Foto) => Promise<PruebaVida>;
  /** Una foto de la cámara, sin espejo; `null` si no se pudo tomar. */
  tomar: () => Promise<Foto | null>;
  /** Pasa el error de la capa de datos a palabras. */
  falloDe: (error: unknown) => FalloFoto;
  alCambiar: (estado: EstadoVida) => void;
  /** Cada paso que sale bien: sirve para vibrar. */
  alAcertar?: () => void;
  /** Lo que se le da a la persona para leer y moverse antes de cada foto. */
  esperaMs?: number;
}

/** Fotos seguidas que no sirven en un mismo paso antes de parar y dejar que la persona decida. */
const SEGUIDAS = 5;
const SIN_FOTO: FalloFoto = { motivo: "otro", titulo: "No pudimos tomar la foto", texto: "Revisa que otra app no esté usando la cámara." };

/** Hace la prueba completa. Devuelve cómo cancelarla (al cerrar la cámara). */
export function hacerPruebaVida<Foto>({ empezar, darPaso, tomar, falloDe, alCambiar, alAcertar, esperaMs = 1800 }: OpcionesVida<Foto>): () => void {
  let viva = true;
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const espera = (ms: number) => new Promise<void>((listo) => (reloj = setTimeout(listo, ms)));
  const decir = (e: EstadoVida) => viva && alCambiar(e);

  const correr = async () => {
    decir({ fase: "preparando" });
    let prueba = await empezar();
    let seguidas = 0;
    let fallo: FalloFoto | undefined;
    while (viva && prueba.siguiente) {
      const paso = prueba.siguiente;
      const base = { fase: "paso" as const, paso, hechos: prueba.hechos, total: prueba.pasos.length, ...(fallo ? { fallo } : {}) };
      decir({ ...base, revisando: false });
      await espera(fallo ? esperaMs * 1.4 : esperaMs);
      if (!viva) return;
      const foto = await tomar();
      if (!viva) return;
      if (foto === null) return void decir({ fase: "detenida", fallo: SIN_FOTO });
      decir({ ...base, revisando: true });
      try {
        prueba = await darPaso(prueba.id, paso, foto);
        seguidas = 0;
        fallo = undefined;
        if (viva) alAcertar?.();
      } catch (e) {
        fallo = falloDe(e);
        seguidas += 1;
        const delRostro = fallo.motivo !== "conexion" && fallo.motivo !== "otro";
        if (fallo.reinicia || !delRostro || seguidas >= SEGUIDAS) return void decir({ fase: "detenida", fallo });
      }
    }
    if (prueba.selfie) decir({ fase: "lista", selfie: prueba.selfie });
  };
  correr().catch((e: unknown) => decir({ fase: "detenida", fallo: falloDe(e) }));

  return () => {
    viva = false;
    clearTimeout(reloj);
  };
}

/** Arma el fallo con lo que manda el servidor: el mensaje empieza por el título y sigue con qué hacer. */
export function falloDelServidor(mensaje: string, detalles: Record<string, unknown> = {}): FalloFoto {
  const titulo = typeof detalles.titulo === "string" ? detalles.titulo : "";
  const corte = mensaje.indexOf(". ");
  const lado = detalles.lado === "frente" || detalles.lado === "respaldo" ? detalles.lado : undefined;
  return {
    motivo: typeof detalles.motivo === "string" ? detalles.motivo : "otro",
    titulo: titulo || (corte > 0 ? mensaje.slice(0, corte) : mensaje.replace(/\.$/, "")),
    texto: titulo && mensaje.startsWith(`${titulo}. `) ? mensaje.slice(titulo.length + 2) : corte > 0 ? mensaje.slice(corte + 2) : "",
    ...(lado ? { lado } : {}),
    ...(detalles.reinicia === true ? { reinicia: true } : {}),
  };
}

export const FALLO_CONEXION: FalloFoto = { motivo: "conexion", titulo: "No pudimos revisar la foto", texto: "Revisa tu conexión e intenta otra vez." };
