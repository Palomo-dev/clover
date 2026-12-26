import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Modal, Platform, type ModalProps } from "react-native";

/**
 * iOS muestra una sola capa a la vez y tarda en cerrarla. Si otra (una hoja, la cámara, la galería) se abre mientras
 * la anterior se va, iOS cancela la nueva y deja la vieja puesta, invisible y tapando los toques. Este registro hace
 * que la siguiente espere a que la anterior termine de irse.
 */
type Capa = object;
const cerrando = new Map<Capa, ReturnType<typeof setTimeout>>();
const abiertas: Capa[] = [];
const alQuedarQuieto = new Set<() => void>();

/** Si iOS no avisa que una capa se fue (se desmontó), se da por cerrada. */
const TOPE_CIERRE_MS = 800;

function terminarCierre(capa: Capa) {
  const reloj = cerrando.get(capa);
  if (reloj === undefined) return;
  clearTimeout(reloj);
  cerrando.delete(capa);
  if (cerrando.size > 0) return;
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
  if (cerrando.size === 0) {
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

const ContextoCapa = createContext<Capa | null>(null);
/** La capa donde vive un componente (`null` en la pantalla). */
export const useCapa = (): Capa | null => useContext(ContextoCapa);
/** Si esa capa es la que la persona tiene al frente. */
export const alFrente = (capa: Capa | null): boolean => (abiertas[abiertas.length - 1] ?? null) === capa;

/** `Modal` de React Native que espera su turno. Úsalo siempre en lugar de `Modal`. */
export function ModalCapa({ visible = true, onShow, onDismiss, children, ...resto }: ModalProps) {
  const [capa] = useState<Capa>(() => ({}));
  const [turno, setTurno] = useState(false);
  const mostrada = useRef(false);
  const abierta = visible && (Platform.OS !== "ios" || turno);

  // La que se va lo avisa antes (layout effect) de que la que llega pida su turno (effect).
  useLayoutEffect(() => {
    if (!abierta) return;
    abiertas.push(capa);
    return () => {
      quitarAbierta(capa);
      if (Platform.OS !== "ios" || !mostrada.current) return;
      mostrada.current = false;
      empezarCierre(capa);
    };
  }, [abierta, capa]);

  useEffect(() => {
    if (!visible || Platform.OS !== "ios") return;
    const cancelar = cuandoQuieto(() => setTurno(true));
    return () => {
      cancelar();
      setTurno(false);
    };
  }, [visible]);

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
      <ContextoCapa.Provider value={capa}>{children}</ContextoCapa.Provider>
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
