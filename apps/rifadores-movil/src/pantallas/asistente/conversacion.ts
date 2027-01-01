/**
 * La conversación con el asistente del servidor. Se crea con el primer mensaje, para que abrir la pantalla no deje una
 * vacía. Nada cambia en la rifa hasta que la persona lo confirma.
 */
import { formatearHora, type BloqueAsistente, type MensajeAsistente } from "@clover/datos-rifadores";
import { router } from "expo-router";
import { useRef, useState } from "react";
import type { Adjunto } from "@/datos/adjuntos";
import { mensajeServidor } from "@/datos/errores";
import { horaBogota } from "@/datos/reloj";
import { useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { cambiarBorradorVideo, leerBorradorVideo } from "@/estado/borradorVideo";
import { avisarCambioDeBorrador } from "@/estado/cambioDeBorrador";
import { pasoParaServidor, preguntaPorMinimo, type Escena } from "./escena";

export type Propuesta = BloqueAsistente & { tipo: "sugerencia" | "factura" | "guion" };

type Nuevo =
  | { k: "propia"; texto: string; hora: string; archivo?: Adjunto & { esVideo?: boolean }; /** No salió: sin red (`true`) o lo que dijo el servidor. */ error?: true | string }
  | { k: "mensaje"; mensaje: MensajeAsistente }
  | { k: "aplicada"; que: "descripcion" | "factura"; texto: string; accionId: string; puedeDeshacer: boolean }
  /** Lo contesta la app con los datos que ya tiene. */
  | { k: "local"; que: "minimo" | "sin-borrador" }
  | { k: "texto"; texto: string }
  | { k: "espera" | "leyendo" | "oyendo" };
export type Item = Nuevo & { id: number };

type Archivo = Adjunto & { esVideo?: boolean };
/** Lo que se le pide con cada archivo. */
const pedidoDe = (a: Archivo) => (a.esVideo ? "Ponle subtítulos a mi video" : "Lee mi factura");

export const piezaDe = (m: MensajeAsistente): Nuevo => (m.autor === "yo" ? { k: "propia", texto: m.texto, hora: m.instante ? formatearHora(m.instante) : "" } : { k: "mensaje", mensaje: m });

export function useConversacion(escena: Escena | null, mostrarError: (texto: string) => void) {
  const repo = useRepositorio();
  const cuenta = useRef(0);
  const charla = useRef<Promise<string> | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [ocupado, setOcupado] = useState(false);
  /** Propuestas ya resueltas: sus botones se apagan. */
  const [resueltas, setResueltas] = useState<readonly string[]>([]);
  const [enUso, setEnUso] = useState<string | null>(null);
  const [deshechas, setDeshechas] = useState<readonly string[]>([]);

  const poner = (n: Nuevo): number => {
    const id = ++cuenta.current;
    setItems((xs) => [...xs, { ...n, id }]);
    return id;
  };
  const abrir = () => {
    if (!charla.current) {
      const rifaId = escena?.borrador?.id ?? escena?.rifa?.id;
      const paso = escena ? pasoParaServidor(escena) : undefined;
      const nueva = repo.crearCharlaAsistente(rifaId ? { rifaId, ...(paso ? { paso } : {}) } : undefined).then((x) => x.id);
      nueva.catch(() => (charla.current = null));
      charla.current = nueva;
    }
    return charla.current;
  };
  const consultar = async (propia: number, texto: string, archivo?: Archivo) => {
    setItems((xs) => xs.map((x) => (x.id === propia && x.k === "propia" ? { ...x, error: undefined } : x)));
    const espera = poner({ k: archivo ? (archivo.esVideo ? "oyendo" : "leyendo") : "espera" });
    try {
      const mensaje = await repo.enviarAlAsistente(await abrir(), texto, archivo ? { archivo: await contenidoParaSubir(archivo), nombre: archivo.nombre, ...(archivo.esVideo ? { proposito: "video_contenido" as const } : {}) } : undefined);
      // La respuesta llena la misma burbuja que decía «Escribiendo»: si fuera otra, el chat daría un salto.
      setItems((xs) => xs.map((x) => (x.id === espera ? { k: "mensaje", mensaje, id: espera } : x)));
    } catch (e) {
      const error = mensajeServidor(e) ?? true;
      setItems((xs) => xs.filter((x) => x.id !== espera).map((x) => (x.id === propia && x.k === "propia" ? { ...x, error } : x)));
    }
  };

  const preguntar = (texto: string) => {
    const t = texto.trim();
    if (!t) return;
    const id = poner({ k: "propia", texto: t, hora: horaBogota() });
    if (preguntaPorMinimo(t)) poner({ k: "local", que: "minimo" });
    else void consultar(id, t);
  };

  return {
    items,
    ocupado,
    preguntar,
    contestarAqui: (pregunta: string, que: "minimo" | "sin-borrador") => {
      poner({ k: "propia", texto: pregunta, hora: horaBogota() });
      poner({ k: "local", que });
    },
    leer: (archivo: Archivo) => void consultar(poner({ k: "propia", texto: "", hora: horaBogota(), archivo }), pedidoDe(archivo), archivo),
    reintentar: (it: Item & { k: "propia" }) => void consultar(it.id, it.archivo ? pedidoDe(it.archivo) : it.texto, it.archivo),
    esperando: items.some((x) => x.k === "espera" || x.k === "leyendo" || x.k === "oyendo"),
    resuelta: (accionId: string) => resueltas.includes(accionId),
    /** La que la persona aceptó y sigue puesta. */
    usada: (accionId: string) => accionId === enUso && !deshechas.includes(accionId),
    deshecha: (accionId: string) => deshechas.includes(accionId),
    /** Solo se llama desde la hoja que muestra el antes y el después. */
    aplicar: async (b: Propuesta) => {
      setOcupado(true);
      try {
        const r = await repo.confirmarCambioAsistente(b.accionId);
        setResueltas((x) => [...x, b.accionId]);
        if (b.tipo !== "factura") setEnUso(b.accionId);
        if (b.tipo === "guion") {
          // El video que ya se eligió se queda: solo cambia el texto.
          cambiarBorradorVideo({ texto: b.resumen, ...(escena?.rifa && !leerBorradorVideo().archivo ? { rifaId: escena.rifa.id } : {}) });
          router.dismissTo({ pathname: "/videos/subir", params: { puesto: b.accionId } });
        } else {
          avisarCambioDeBorrador();
          poner({ k: "aplicada", que: b.tipo === "factura" ? "factura" : "descripcion", texto: r.aviso, accionId: b.accionId, puedeDeshacer: r.puedeDeshacer });
        }
      } catch (e) {
        mostrarError(mensajeServidor(e) ?? "No pudimos aplicar el cambio. Todo sigue como estaba.");
      }
      setOcupado(false);
    },
    descartar: (accionId: string) => {
      setResueltas((x) => [...x, accionId]);
      poner({ k: "texto", texto: "Listo. No cambié nada." });
      // Si no llega, la propuesta igual vence sola.
      repo.descartarCambioAsistente(accionId).catch(() => undefined);
    },
    deshacer: async (accionId: string) => {
      setOcupado(true);
      try {
        const texto = await repo.deshacerCambioAsistente(accionId);
        setDeshechas((x) => [...x, accionId]);
        avisarCambioDeBorrador();
        poner({ k: "texto", texto });
      } catch (e) {
        mostrarError(mensajeServidor(e) ?? "No pudimos deshacer el cambio. Inténtalo de nuevo.");
      }
      setOcupado(false);
    },
    pausar: async () => {
      try {
        poner({ k: "texto", texto: await repo.pausarAsistente() });
      } catch (e) {
        mostrarError(mensajeServidor(e) ?? "No pudimos guardarlo. Inténtalo de nuevo.");
      }
    },
    /** Sigue una guardada; sin `id`, empieza otra y la que estaba abierta queda guardada. */
    seguir: async (id?: string): Promise<boolean> => {
      if (!id) {
        charla.current = null;
        setItems([]);
        return true;
      }
      setOcupado(true);
      try {
        const d = await repo.obtenerCharlaAsistente(id);
        charla.current = Promise.resolve(id);
        setItems(d.mensajes.map((m) => ({ ...piezaDe(m), id: ++cuenta.current })));
        return true;
      } catch (e) {
        mostrarError(mensajeServidor(e) ?? "No pudimos abrir esa conversación. Inténtalo de nuevo.");
        return false;
      } finally {
        setOcupado(false);
      }
    },
    borrar: async () => {
      setOcupado(true);
      try {
        if (charla.current) await repo.borrarCharlaAsistente(await charla.current);
        charla.current = null;
        setItems([]);
      } catch (e) {
        mostrarError(mensajeServidor(e) ?? "No pudimos borrar la conversación. Inténtalo de nuevo.");
      }
      setOcupado(false);
    },
  };
}
export type Conversacion = ReturnType<typeof useConversacion>;
