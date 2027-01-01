/**
 * Lo que la app recuerda en este teléfono y no es secreto: el idioma y el paso en el que quedó el borrador. Un archivo chico en los documentos de la app; en web,
 * `localStorage`. El token de sesión no va aquí (`token.ts`).
 */
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

export type ClavePreferencia = "idioma" | "pasoBorrador";

const LLAVE = "clover.rifadores.preferencias";
type Preferencias = Partial<Record<ClavePreferencia, string>>;

let memoria: Preferencias | null = null;
const oyentes = new Set<() => void>();

const web = () => (globalThis as { localStorage?: Storage }).localStorage;
const archivo = () => new File(Paths.document, "preferencias.json");

function leerTodo(): Preferencias {
  if (memoria) return memoria;
  let texto: string | null = null;
  try {
    if (Platform.OS === "web") texto = web()?.getItem(LLAVE) ?? null;
    else {
      const a = archivo();
      texto = a.exists ? a.textSync() : null;
    }
    memoria = texto ? (JSON.parse(texto) as Preferencias) : {};
  } catch {
    /* Sin almacén o con el archivo dañado: dura lo que dure la app abierta. */
    memoria = {};
  }
  return memoria;
}

export const leerPreferencia = (clave: ClavePreferencia): string | null => leerTodo()[clave] ?? null;

export function guardarPreferencia(clave: ClavePreferencia, valor: string): void {
  memoria = { ...leerTodo(), [clave]: valor };
  const texto = JSON.stringify(memoria);
  try {
    if (Platform.OS === "web") web()?.setItem(LLAVE, texto);
    else {
      const a = archivo();
      if (!a.exists) a.create();
      a.writeSync(texto);
    }
  } catch {
    /* queda en memoria */
  }
  oyentes.forEach((f) => f());
}

export function suscribirPreferencias(avisar: () => void): () => void {
  oyentes.add(avisar);
  return () => void oyentes.delete(avisar);
}

/** Solo para pruebas. */
export function olvidarPreferencias(): void {
  memoria = {};
  try {
    if (Platform.OS === "web") web()?.removeItem(LLAVE);
    else if (archivo().exists) archivo().delete();
  } catch {
    /* nada que borrar */
  }
  oyentes.forEach((f) => f());
}
