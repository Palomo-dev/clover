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

/**
 * Qué pasa dentro de un paso. La foto se toma sola, así que la persona siempre sabe cuándo moverse y cuándo no:
 * `mueve` (qué hacer) → `quieto` (3, 2, 1) → `foto` → `revisando` (ya se puede mover) → `quedo`.
 */
export type MomentoVida = "mueve" | "quieto" | "foto" | "revisando" | "quedo";

/** Se le cuenta antes de abrir la cámara, para que nada la tome por sorpresa. */
export const ASI_ES_LA_SELFIE = [
  "Son 4 fotos. Antes de cada una te decimos cómo moverte.",
  "Cuando veas 3, 2, 1, no te muevas: ahí se toma la foto.",
  "Te avisamos cuando quede y seguimos con la otra.",
] as const;

/** Al final la persona ve su foto de frente y decide: nadie manda una selfie movida sin darse cuenta. */
export const MIRA_TU_SELFIE = { titulo: "Ya tenemos tu selfie", detalle: "Mira que se vea clara. Si salió movida, repítela." } as const;

const NO_TE_MUEVAS: Record<PasoVida, string> = {
  frente: "Sigue mirando a la cámara",
  izquierda: "Deja la cabeza girada, así como está",
  derecha: "Deja la cabeza girada, así como está",
  cerca: "Quédate así de cerca, mirando a la cámara",
};

export interface AvisoVida {
  titulo: string;
  detalle: string;
  /** 3, 2, 1: se pinta grande sobre la cara. 0: no hay cuenta. */
  cuenta: number;
  /** Hacia dónde moverse; solo mientras toca moverse. */
  hacia?: Exclude<PasoVida, "frente">;
  /** «Foto 2 de 4». */
  avance?: string;
  /** `bien`: la foto quedó. `aviso`: no sirvió y hay que repetirla. */
  tono: "guia" | "bien" | "aviso";
}

/** Lo que se le dice a la persona en cada momento, igual en las cuatro apps. */
export function avisoVida(estado: EstadoVida): AvisoVida {
  if (estado.fase === "preparando") return { titulo: "Un momento…", detalle: "Sin gafas oscuras, gorra ni tapabocas", cuenta: 0, tono: "guia" };
  if (estado.fase === "lista") return { ...MIRA_TU_SELFIE, cuenta: 0, tono: "bien" };
  if (estado.fase === "detenida") return { titulo: estado.fallo.titulo, detalle: estado.fallo.texto, cuenta: 0, tono: "aviso" };
  const { paso, momento, hechos, total, cuenta, fallo } = estado;
  const base = { cuenta, avance: `Foto ${momento === "quedo" ? hechos : hechos + 1} de ${total}`, tono: "guia" as const };
  if (momento === "quieto") return { ...base, titulo: "No te muevas", detalle: NO_TE_MUEVAS[paso] };
  if (momento === "foto") return { ...base, titulo: "No te muevas", detalle: "Tomando la foto…" };
  if (momento === "revisando") return { ...base, titulo: "Foto tomada", detalle: "Ya te puedes mover. La estamos revisando" };
  if (momento === "quedo") return { ...base, titulo: "¡Quedó bien!", detalle: "Vamos con la siguiente", tono: "bien" };
  const hacia = paso === "frente" ? {} : { hacia: paso };
  if (fallo) return { ...base, ...hacia, titulo: fallo.titulo, detalle: fallo.texto, tono: "aviso" };
  return { ...base, ...hacia, titulo: GUIA_VIDA[paso].pide, detalle: GUIA_VIDA[paso].detalle };
}

export type EstadoVida =
  | { fase: "preparando" }
  | { fase: "paso"; paso: PasoVida; hechos: number; total: number; momento: MomentoVida; cuenta: number; fallo?: FalloFoto }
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
  /** Cada número de la cuenta regresiva: sirve para vibrar. */
  alContar?: () => void;
  /** Lo que se le da a la persona para leer y moverse antes de la cuenta regresiva. */
  esperaMs?: number;
}

/** Cuánto dura cada número de la cuenta y el «¡Quedó bien!». */
const NUMERO_MS = 800;
const QUEDO_MS = 1100;
/** Fotos seguidas que no sirven en un mismo paso antes de parar y dejar que la persona decida. */
const SEGUIDAS = 5;
const SIN_FOTO: FalloFoto = { motivo: "otro", titulo: "No pudimos tomar la foto", texto: "Revisa que otra app no esté usando la cámara." };

/** Hace la prueba completa. Devuelve cómo cancelarla (al cerrar la cámara). */
export function hacerPruebaVida<Foto>({ empezar, darPaso, tomar, falloDe, alCambiar, alAcertar, alContar, esperaMs = 2200 }: OpcionesVida<Foto>): () => void {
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
      decir({ ...base, momento: "mueve", cuenta: 0 });
      await espera(fallo ? esperaMs * 1.4 : esperaMs);
      for (let cuenta = 3; viva && cuenta > 0; cuenta -= 1) {
        alContar?.();
        decir({ ...base, momento: "quieto", cuenta });
        await espera(NUMERO_MS);
      }
      if (!viva) return;
      decir({ ...base, momento: "foto", cuenta: 0 });
      const foto = await tomar();
      if (!viva) return;
      if (foto === null) return void decir({ fase: "detenida", fallo: SIN_FOTO });
      decir({ ...base, momento: "revisando", cuenta: 0 });
      try {
        prueba = await darPaso(prueba.id, paso, foto);
        seguidas = 0;
        fallo = undefined;
        if (!viva) return;
        alAcertar?.();
        if (prueba.siguiente) {
          decir({ fase: "paso", paso, hechos: prueba.hechos, total: prueba.pasos.length, momento: "quedo", cuenta: 0 });
          await espera(QUEDO_MS);
        }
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
