/**
 * La ciudad desde la que se miran las rifas. Sale del registro y se puede cambiar por otra (queda en este teléfono):
 * solo sirve para mirar. Para comprar una rifa local cuenta dónde está la persona al pagar, y eso lo revisa el servidor.
 */
import { nombreCorto, type Municipio, type RepositorioCompradores, type TuLugar } from "@clover/datos-compradores";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { guardarPreferencia, leerPreferencia, suscribirPreferencias } from "@/datos/preferencias";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "./app";

export interface Ciudad {
  /** DANE, 5 cifras. */
  municipio: string;
  nombre: string;
  departamento: string;
  /** De dónde salió: la persona la eligió, es la de su registro o la dio el teléfono. */
  origen: "elegida" | "registro" | "dispositivo";
}

interface Guardado {
  elegida: Ciudad | null;
  recientes: Ciudad[];
}

const VACIO: Guardado = { elegida: null, recientes: [] };
let crudo: string | null = null;
let actual: Guardado = VACIO;
/** Lo último que se cambió, para decirlo y poder deshacerlo. */
let cambio: { de: Ciudad | null; a: Ciudad } | null = null;
/** La ciudad del registro de cada persona: se pide una vez por visita. */
const registros = new Map<string, Ciudad | null>();
const pidiendo = new Set<string>();
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

const esCiudad = (c: unknown): c is Ciudad => typeof c === "object" && c !== null && /^\d{5}$/.test(String((c as Ciudad).municipio)) && typeof (c as Ciudad).nombre === "string";

function leer(): Guardado {
  const texto = leerPreferencia("ciudad");
  if (texto === crudo) return actual;
  crudo = texto;
  try {
    const g = texto ? (JSON.parse(texto) as Partial<Guardado>) : VACIO;
    actual = { elegida: esCiudad(g.elegida) ? g.elegida : null, recientes: Array.isArray(g.recientes) ? g.recientes.filter(esCiudad) : [] };
  } catch {
    actual = VACIO;
  }
  return actual;
}

const guardar = (g: Guardado) => guardarPreferencia("ciudad", JSON.stringify(g));

function suscribir(f: () => void) {
  oyentes.add(f);
  const dejar = suscribirPreferencias(f);
  return () => {
    oyentes.delete(f);
    dejar();
  };
}

export const ciudadDe = (m: Pick<Municipio, "codigoDane" | "nombre" | "departamento">, origen: Ciudad["origen"] = "elegida"): Ciudad => ({
  municipio: m.codigoDane,
  nombre: nombreCorto(m.nombre),
  departamento: m.departamento,
  origen,
});

export const ciudadDeLugar = (l: TuLugar | undefined, origen: Ciudad["origen"]): Ciudad | null =>
  l?.municipio && l.municipioNombre ? { municipio: l.municipio, nombre: nombreCorto(l.municipioNombre), departamento: l.departamentoNombre ?? "", origen } : null;

function pedirRegistro(repo: RepositorioCompradores, persona: string) {
  if (registros.has(persona) || pidiendo.has(persona)) return;
  pidiendo.add(persona);
  repo
    .lugarCatalogo()
    .then((r) => registros.set(persona, ciudadDeLugar(r.lugar, "registro")))
    // Sin este dato se ven las rifas igual: el servidor sabe dónde vive la persona.
    .catch(() => registros.set(persona, null))
    .finally(() => {
      pidiendo.delete(persona);
      avisar();
    });
}

/** Solo para pruebas: olvida lo leído. */
export function olvidarCiudad() {
  crudo = null;
  actual = VACIO;
  cambio = null;
  registros.clear();
  pidiendo.clear();
}

export interface LugarDeMirar {
  /** La que se usa: la elegida o la del registro. */
  ciudad: Ciudad | null;
  registro: Ciudad | null;
  elegida: Ciudad | null;
  recientes: Ciudad[];
  /** false mientras no se sabe si la persona tiene ciudad. */
  listo: boolean;
  elegir: (c: Ciudad) => void;
  cambio: { de: Ciudad | null; a: Ciudad } | null;
  deshacer: () => void;
  olvidarCambio: () => void;
}

const leerCambio = () => cambio;

export function useLugar(): LugarDeMirar {
  const repo = useRepositorio();
  const { sesion, cargandoSesion } = useApp();
  const persona = sesion?.id;
  const guardado = useSyncExternalStore(suscribir, leer, leer);
  const leerRegistro = () => (persona ? registros.get(persona) : null);
  const registro = useSyncExternalStore(suscribir, leerRegistro, leerRegistro);
  const ultimo = useSyncExternalStore(suscribir, leerCambio, leerCambio);

  useEffect(() => {
    if (persona) pedirRegistro(repo, persona);
  }, [repo, persona]);

  return useMemo(() => {
    const delRegistro = registro ?? null;
    const ciudad = guardado.elegida ?? delRegistro;
    const poner = (c: Ciudad | null) =>
      guardar({
        // La del registro no se guarda como elegida: si cambia el registro, cambia con él.
        elegida: c && c.municipio !== delRegistro?.municipio ? c : null,
        recientes: c ? [c, ...guardado.recientes.filter((x) => x.municipio !== c.municipio)].slice(0, 4) : guardado.recientes,
      });
    return {
      ciudad,
      registro: delRegistro,
      elegida: guardado.elegida,
      recientes: guardado.recientes,
      listo: guardado.elegida !== null || (!cargandoSesion && registro !== undefined),
      elegir: (c: Ciudad) => {
        if (c.municipio === ciudad?.municipio) return;
        cambio = { de: ciudad, a: c };
        poner(c);
      },
      cambio: ultimo,
      deshacer: () => {
        const de = cambio?.de ?? null;
        cambio = null;
        poner(de);
      },
      olvidarCambio: () => {
        cambio = null;
        avisar();
      },
    };
  }, [guardado, registro, cargandoSesion, ultimo]);
}
