import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Modal, Platform, type ModalProps } from "react-native";

/**
 * iOS muestra una sola capa a la vez y tarda en cerrarla. Si otra (una hoja, la cámara, la galería) se abre mientras
 * la anterior se va, iOS cancela la nueva y deja la vieja puesta, invisible y tapando los toques. Este registro hace
 * que la siguiente espere a que la anterior termine de irse.
 *
 * Lo mismo pasa con un aviso puesto sobre una hoja: si se cierran juntos, iOS cierra solo el aviso y la hoja se queda,
 * invisible y tapando los toques. Por eso la de abajo se cierra cuando la de encima ya se fue.
 */
type Capa = object;
const cerrando = new Map<Capa, ReturnType<typeof setTimeout>>();
const abiertas: Capa[] = [];
/** Sobre qué capa está puesta cada una. */
const debajo = new WeakMap<Capa, Capa | null>();
/** Capas que quieren cerrarse y esperan a la que tienen encima. */
const alIrseLaDeEncima = new Set<() => void>();
const alQuedarQuieto = new Set<() => void>();

/** Si iOS no avisa que una capa se fue (se desmontó), se da por cerrada. */
const TOPE_CIERRE_MS = 800;

function terminarCierre(capa: Capa) {
  const reloj = cerrando.get(capa);
  if (reloj === undefined) return;
  clearTimeout(reloj);
  cerrando.delete(capa);
  avisarALasDeAbajo();
  seguirSiQuieto();
}

const quieto = () => cerrando.size === 0 && alIrseLaDeEncima.size === 0;

function seguirSiQuieto() {
  if (!quieto()) return;
  const siguientes = [...alQuedarQuieto];
  alQuedarQuieto.clear();
  siguientes.forEach((seguir) => seguir());
}

function empezarCierre(capa: Capa, ms = TOPE_CIERRE_MS) {
  clearTimeout(cerrando.get(capa));
  cerrando.set(
    capa,
    setTimeout(() => terminarCierre(capa), ms),
  );
}

/** Llama a `seguir` cuando no hay capas cerrándose (ya mismo si no hay). Devuelve cómo cancelarlo. */
function cuandoQuieto(seguir: () => void): () => void {
  if (quieto()) {
    seguir();
    return () => undefined;
  }
  alQuedarQuieto.add(seguir);
  return () => void alQuedarQuieto.delete(seguir);
}

function quitarAbierta(capa: Capa) {
  const i = abiertas.indexOf(capa);
  if (i >= 0) abiertas.splice(i, 1);
}

const avisarALasDeAbajo = () => [...alIrseLaDeEncima].forEach((mirar) => mirar());

function tieneEncima(capa: Capa): boolean {
  return [...abiertas, ...cerrando.keys()].some((otra) => {
    for (let c = debajo.get(otra); c; c = debajo.get(c)) if (c === capa) return true;
    return false;
  });
}

const ContextoCapa = createContext<Capa | null>(null);
/** La capa de abajo se está yendo: las de encima se van primero. */
const ContextoSeVa = createContext(false);
/** La capa donde vive un componente (`null` en la pantalla). */
export const useCapa = (): Capa | null => useContext(ContextoCapa);
/** Si esa capa es la que la persona tiene al frente. */
export const alFrente = (capa: Capa | null): boolean => (abiertas[abiertas.length - 1] ?? null) === capa;

/** `Modal` de React Native que espera su turno. Úsalo siempre en lugar de `Modal`. */
export function ModalCapa({ visible = true, onShow, onDismiss, children, ...resto }: ModalProps) {
  const [capa] = useState<Capa>(() => ({}));
  const [turno, setTurno] = useState(false);
  const mostrada = useRef(false);
  const base = useCapa();
  const pedida = !useContext(ContextoSeVa) && visible;
  const abierta = Platform.OS === "ios" ? turno && (pedida || tieneEncima(capa)) : pedida;

  // La que se va lo avisa antes (layout effect) de que la que llega pida su turno (effect).
  useLayoutEffect(() => {
    if (!abierta) return;
    abiertas.push(capa);
    debajo.set(capa, base);
    return () => {
      quitarAbierta(capa);
      if (Platform.OS === "ios" && mostrada.current) {
        mostrada.current = false;
        empezarCierre(capa);
      } else avisarALasDeAbajo();
    };
  }, [abierta, capa, base]);

  useLayoutEffect(() => {
    if (Platform.OS !== "ios" || pedida || !turno) return;
    const mirar = () => {
      if (!tieneEncima(capa)) setTurno(false);
    };
    alIrseLaDeEncima.add(mirar);
    mirar();
    return () => {
      alIrseLaDeEncima.delete(mirar);
      seguirSiQuieto();
    };
  }, [pedida, turno, capa]);

  useEffect(() => {
    if (!pedida || Platform.OS !== "ios") return;
    return cuandoQuieto(() => setTurno(true));
  }, [pedida]);

  return (
    <Modal
      {...resto}
      visible={abierta}
      onShow={(e) => {
        mostrada.current = true;
        onShow?.(e);
      }}
      onDismiss={() => {
        terminarCierre(capa);
        onDismiss?.();
      }}
    >
      <ContextoCapa.Provider value={capa}>
        <ContextoSeVa.Provider value={abierta && !pedida}>{children}</ContextoSeVa.Provider>
      </ContextoCapa.Provider>
    </Modal>
  );
}

const pausa = (ms: number) => new Promise<void>((seguir) => setTimeout(seguir, ms));
const SELECTOR: Capa = {};

/** Resuelve cuando la hoja que se acaba de cerrar ya no está (en Android y en la web, de una vez). */
export async function esperarCapas(): Promise<void> {
  if (Platform.OS !== "ios") return;
  // Un respiro para que se pinte el cierre que se pidió en este mismo toque.
  await pausa(60);
  await new Promise<void>((seguir) => void cuandoQuieto(seguir));
}

/**
 * Abre la cámara, la galería o los archivos del teléfono sin pisarse con una hoja. Espera a que la hoja que se está
 * cerrando se vaya y, al volver, a que el selector termine de irse.
 */
export async function conSelector<T>(abrir: () => Promise<T>): Promise<T> {
  if (Platform.OS !== "ios") return abrir();
  await esperarCapas();
  try {
    return await abrir();
  } finally {
    empezarCierre(SELECTOR, 600);
    if (abiertas.length > 0) await pausa(600);
  }
}
