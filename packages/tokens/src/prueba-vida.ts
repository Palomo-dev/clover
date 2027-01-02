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
  /** El servidor ya va en este paso: la foto anterior sí le llegó, aunque su respuesta se perdió. */
  siguiente?: PasoVida;
  /** El servidor ya había terminado esta prueba. */
  completa?: boolean;
}

export const GUIA_VIDA: Record<PasoVida, { pide: string; detalle: string }> = {
  frente: { pide: "Pon tu cara en el óvalo", detalle: "Mira de frente" },
  izquierda: { pide: "Gira la cabeza a tu izquierda", detalle: "Despacio, sin salirte del óvalo" },
  derecha: { pide: "Gira la cabeza a tu derecha", detalle: "Despacio, sin salirte del óvalo" },
  cerca: { pide: "Mira de frente y acércate", detalle: "Hasta que tu cara llene el óvalo" },
};

/**
 * Qué pasa dentro de un paso. La foto se toma sola, así que la persona siempre sabe cuándo moverse y cuándo no:
 * `mueve` (qué hacer) → `quieto` (3, 2, 1) → `foto` → `revisando` (ya se puede mover) → `quedo`.
 * `demora`: la revisión va lenta. `camara`: la cámara no respondió y se está abriendo otra vez.
 */
export type MomentoVida = "mueve" | "quieto" | "foto" | "revisando" | "demora" | "quedo" | "camara";

/** Se le cuenta antes de abrir la cámara, para que nada la tome por sorpresa. */
export const ASI_ES_LA_SELFIE = [
  "Son 4 fotos. Te decimos cómo moverte en cada una.",
  "Con el 3, 2, 1, quédate quieto: ahí se toma.",
  "Cada foto buena pinta de verde una parte del óvalo.",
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
  /** 3, 2, 1: se pinta grande. 0: no hay cuenta. */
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
  if (estado.fase === "detenida") {
    const { fallo, hechos, total } = estado;
    return { titulo: fallo.titulo, detalle: fallo.texto, cuenta: 0, tono: "aviso", ...(hechos === undefined ? {} : { avance: `Foto ${hechos + 1} de ${total}` }) };
  }
  const { paso, momento, hechos, total, cuenta, fallo } = estado;
  const base = { cuenta, avance: `Foto ${momento === "quedo" ? hechos : hechos + 1} de ${total}`, tono: "guia" as const };
  if (momento === "quieto") return { ...base, titulo: "No te muevas", detalle: NO_TE_MUEVAS[paso] };
  if (momento === "foto") return { ...base, titulo: "No te muevas", detalle: "Tomando la foto…" };
  if (momento === "revisando") return { ...base, titulo: "Foto tomada", detalle: "Ya te puedes mover. La estamos revisando" };
  if (momento === "demora") return { ...base, titulo: "Foto tomada", detalle: "Se está demorando un poco. Seguimos revisando" };
  if (momento === "camara") return { ...base, titulo: "Un momento…", detalle: "La cámara no respondió. La estamos abriendo otra vez" };
  if (momento === "quedo") return { ...base, titulo: "¡Quedó bien!", detalle: hechos < total ? "Vamos con la siguiente" : "Era la última", tono: "bien" };
  const hacia = paso === "frente" ? {} : { hacia: paso };
  if (fallo) return { ...base, ...hacia, avance: `${base.avance} · La repetimos`, titulo: fallo.titulo, detalle: fallo.texto, tono: "aviso" };
  return { ...base, ...hacia, titulo: GUIA_VIDA[paso].pide, detalle: GUIA_VIDA[paso].detalle };
}

export type EstadoVida =
  | { fase: "preparando" }
  | { fase: "paso"; paso: PasoVida; hechos: number; total: number; momento: MomentoVida; cuenta: number; fallo?: FalloFoto }
  /** Con `hechos`, al intentar otra vez se sigue en esa misma foto; sin él, se empieza de nuevo. */
  | { fase: "detenida"; fallo: FalloFoto; hechos?: number; total?: number }
  | { fase: "lista"; selfie: string };

/** Lo que se guarda entre un intento y otro, para repetir solo la foto que faltó. */
export interface MemoriaVida {
  prueba: PruebaVida | null;
  /** Se paró porque la cámara no respondió: antes de seguir hay que abrirla otra vez. */
  sinCamara: boolean;
}

export interface OpcionesVida<Foto> {
  empezar: () => Promise<PruebaVida>;
  darPaso: (id: string, paso: PasoVida, foto: Foto) => Promise<PruebaVida>;
  /** Una foto de la cámara, sin espejo; `null` si no se pudo tomar. */
  tomar: () => Promise<Foto | null>;
  /** Cierra la cámara y la abre otra vez; termina cuando ya se ve. */
  reabrir?: () => Promise<void>;
  /** La selfie de una prueba que el servidor ya terminó, si la respuesta de la última foto se perdió. */
  selfieHecha?: () => Promise<string | null>;
  memoria?: MemoriaVida;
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
/** Ninguna espera es infinita. Normalmente la foto sale en menos de 2 segundos y se revisa en menos de 3. */
const ESPERA = { foto: 7_000, camara: 9_000, empezar: 10_000, demora: 5_000, repetir: 9_000, revisar: 45_000 };
/** Veces seguidas que se abre otra vez la cámara antes de parar. */
const REABRIR = 2;
const SIN_RESPUESTA = Symbol("sin respuesta");
const SIN_FOTO: FalloFoto = { motivo: "otro", titulo: "No pudimos tomar la foto", texto: "Revisa que otra app no esté usando la cámara." };

/** La cámara nunca mostró imagen, ni abriéndola otra vez. */
export const CAMARA_NO_ABRE: EstadoVida = { fase: "detenida", fallo: { motivo: "otro", titulo: "No pudimos abrir la cámara", texto: "Revisa que otra app no la esté usando e intenta otra vez." } };
/** Cuánto se espera a que la cámara muestre imagen antes de abrirla otra vez, y cuántas veces. */
export const CAMARA_ABRE = { ms: 6_000, veces: REABRIR } as const;

/** Proporción del óvalo de la cara: ancho entre alto. */
export const OVALO = 0.75;
/** El borde del óvalo partido en tramos, uno por foto, desde arriba y como el reloj. Entre uno y otro queda un hueco. */
export function trazosOvalo(ancho: number, alto: number, partes: number, grosor: number): string[] {
  const [rx, ry] = [(ancho - grosor) / 2, (alto - grosor) / 2];
  const punto = (a: number) => `${(ancho / 2 + rx * Math.cos(a)).toFixed(2)} ${(alto / 2 + ry * Math.sin(a)).toFixed(2)}`;
  // Las puntas son redondas: el hueco cuenta medio grosor de cada lado.
  const hueco = (grosor * 2) / (rx + ry);
  const tramo = (2 * Math.PI) / partes;
  return Array.from({ length: partes }, (_, i) => {
    const desde = i * tramo - Math.PI / 2;
    return `M${punto(desde + hueco)} A${rx} ${ry} 0 ${tramo - 2 * hueco > Math.PI ? 1 : 0} 1 ${punto(desde + tramo - hueco)}`;
  });
}
/** Cómo va cada foto en el óvalo. */
export function avanceOvalo(estado: EstadoVida | null): { hechas: number; total: number; /** La que se está haciendo. */ actual: number | null } {
  if (estado?.fase === "lista") return { hechas: 4, total: 4, actual: null };
  const hechas = (estado && "hechos" in estado && estado.hechos) || 0;
  const total = (estado && "total" in estado && estado.total) || 4;
  return { hechas, total, actual: estado?.fase === "paso" && estado.momento !== "quedo" ? hechas : null };
}

/** Hace la prueba completa. Devuelve cómo cancelarla (al cerrar la cámara). */
export function hacerPruebaVida<Foto>(opciones: OpcionesVida<Foto>): () => void {
  const { empezar, darPaso, tomar, reabrir, selfieHecha, falloDe, alCambiar, alAcertar, alContar, esperaMs = 2200 } = opciones;
  const memoria = opciones.memoria ?? { prueba: null, sinCamara: false };
  let viva = true;
  const relojes = new Set<ReturnType<typeof setTimeout>>();
  const en = (ms: number, hacer: () => void) => {
    const reloj = setTimeout(() => {
      relojes.delete(reloj);
      hacer();
    }, ms);
    relojes.add(reloj);
    return () => {
      clearTimeout(reloj);
      relojes.delete(reloj);
    };
  };
  const espera = (ms: number) => new Promise<void>((listo) => void en(ms, listo));
  const decir = (e: EstadoVida) => viva && alCambiar(e);
  const parar = (fallo: FalloFoto) => {
    const p = memoria.prueba;
    decir({ fase: "detenida", fallo, ...(p ? { hechos: p.hechos, total: p.pasos.length } : {}) });
  };

  /** Lo que tarde más que el límite cuenta como que no llegó. */
  const conLimite = <T, R>(ms: number, hacer: () => Promise<T>, siNo: () => R): Promise<T | R> =>
    new Promise((listo, mal) => {
      const soltar = en(ms, () => {
        try {
          listo(siNo());
        } catch (e) {
          mal(e);
        }
      });
      hacer().then(listo, mal).finally(soltar);
    });
  /** La cámara puede fallar o no volver: nunca corta la prueba por sí sola. */
  const volverAAbrir = () => conLimite(ESPERA.camara, () => (reabrir?.() ?? Promise.resolve()).catch(() => undefined), () => undefined);
  const sinRespuesta = (): never => {
    throw SIN_RESPUESTA;
  };
  const comoFallo = (e: unknown): FalloFoto => (e === SIN_RESPUESTA ? FALLO_CONEXION : falloDe(e));

  const abrirPrueba = (): Promise<PruebaVida> =>
    // Si la primera petición se perdió, la segunda cierra la prueba que haya quedado abierta.
    conLimite(ESPERA.empezar, empezar, () => null).then((p) => p ?? conLimite(ESPERA.empezar, empezar, sinRespuesta));

  /** Si la respuesta no llega, la misma foto se manda otra vez: la primera que responda cuenta. */
  const revisar = (prueba: PruebaVida, paso: PasoVida, foto: Foto, alDemorar: () => void): Promise<PruebaVida> =>
    new Promise((listo, mal) => {
      const soltar = [en(ESPERA.demora, alDemorar), en(ESPERA.repetir, () => intentar()), en(ESPERA.revisar, () => mal(SIN_RESPUESTA))];
      let esperando = 0;
      const intentar = () => {
        esperando += 1;
        darPaso(prueba.id, paso, foto)
          .catch(async (e: unknown) => {
            // La foto ya le había llegado: se sigue donde va el servidor.
            const fallo = falloDe(e);
            const va = fallo.siguiente ? prueba.pasos.indexOf(fallo.siguiente) : -1;
            if (va > prueba.hechos) return { ...prueba, hechos: va, siguiente: prueba.pasos[va] ?? null };
            const selfie = fallo.completa ? await selfieHecha?.() : null;
            if (selfie) return { ...prueba, hechos: prueba.pasos.length, siguiente: null, selfie };
            throw e;
          })
          .then(
            (p) => {
              soltar.forEach((s) => s());
              listo(p);
            },
            (e: unknown) => {
              esperando -= 1;
              // Se cayó un intento, pero el otro todavía puede responder.
              if (esperando > 0 && falloDe(e).motivo === "conexion") return;
              soltar.forEach((s) => s());
              mal(e);
            },
          );
      };
      intentar();
    });

  const correr = async () => {
    decir({ fase: "preparando" });
    if (memoria.sinCamara) await volverAAbrir();
    memoria.sinCamara = false;
    if (!viva) return;
    let prueba = memoria.prueba ?? (await abrirPrueba());
    if (!viva) return;
    memoria.prueba = prueba;
    let seguidas = 0;
    let sinFoto = 0;
    let fallo: FalloFoto | undefined;
    while (viva && prueba.siguiente) {
      const paso: PasoVida = prueba.siguiente;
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
      const foto = await conLimite(ESPERA.foto, () => tomar().catch(() => null), () => null);
      if (!viva) return;
      if (foto === null) {
        sinFoto += 1;
        if (!reabrir || sinFoto > REABRIR) {
          memoria.sinCamara = true;
          return parar(SIN_FOTO);
        }
        decir({ ...base, momento: "camara", cuenta: 0 });
        await volverAAbrir();
        continue;
      }
      sinFoto = 0;
      decir({ ...base, momento: "revisando", cuenta: 0 });
      try {
        prueba = await revisar(prueba, paso, foto, () => decir({ ...base, momento: "demora", cuenta: 0 }));
        if (!viva) return;
        memoria.prueba = prueba;
        seguidas = 0;
        fallo = undefined;
        alAcertar?.();
        decir({ fase: "paso", paso, hechos: prueba.hechos, total: prueba.pasos.length, momento: "quedo", cuenta: 0 });
        await espera(QUEDO_MS);
      } catch (e) {
        if (!viva) return;
        fallo = comoFallo(e);
        seguidas += 1;
        const delRostro = fallo.motivo !== "conexion" && fallo.motivo !== "otro";
        if (fallo.reinicia) memoria.prueba = null;
        if (fallo.reinicia || !delRostro || seguidas >= SEGUIDAS) return parar(fallo);
      }
    }
    memoria.prueba = null;
    if (prueba.selfie) decir({ fase: "lista", selfie: prueba.selfie });
    else parar(FALLO_CONEXION);
  };
  correr().catch((e: unknown) => viva && parar(comoFallo(e)));

  return () => {
    viva = false;
    relojes.forEach(clearTimeout);
    relojes.clear();
  };
}

/** Arma el fallo con lo que manda el servidor: el mensaje empieza por el título y sigue con qué hacer. */
export function falloDelServidor(mensaje: string, detalles: Record<string, unknown> = {}): FalloFoto {
  const titulo = typeof detalles.titulo === "string" ? detalles.titulo : "";
  const corte = mensaje.indexOf(". ");
  const siguiente = (["frente", "izquierda", "derecha", "cerca"] as const).find((p) => p === detalles.siguiente);
  const lado = detalles.lado === "frente" || detalles.lado === "respaldo" ? detalles.lado : undefined;
  return {
    motivo: typeof detalles.motivo === "string" ? detalles.motivo : "otro",
    titulo: titulo || (corte > 0 ? mensaje.slice(0, corte) : mensaje.replace(/\.$/, "")),
    texto: titulo && mensaje.startsWith(`${titulo}. `) ? mensaje.slice(titulo.length + 2) : corte > 0 ? mensaje.slice(corte + 2) : "",
    ...(lado ? { lado } : {}),
    ...(detalles.reinicia === true ? { reinicia: true } : {}),
    ...(siguiente ? { siguiente } : {}),
    ...(detalles.estado === "completa" ? { completa: true } : {}),
  };
}

export const FALLO_CONEXION: FalloFoto = { motivo: "conexion", titulo: "No pudimos revisar la foto", texto: "Revisa tu conexión e intenta otra vez." };
