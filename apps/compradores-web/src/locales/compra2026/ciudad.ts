'use client';

/**
 * La ciudad desde la que se miran las rifas. Sale del registro y se puede cambiar por otra (queda en este navegador):
 * solo sirve para mirar. Para comprar una rifa local cuenta dónde está la persona al pagar, y eso lo revisa el servidor.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Municipio, RepositorioCompradores, TuLugar } from '@clover/datos-compradores';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { nombreCorto } from './lugar-texto';

export interface Ciudad {
  /** DANE, 5 cifras. */
  municipio: string;
  nombre: string;
  departamento: string;
  /** De dónde salió: la persona la eligió, es la de su registro o la dio el navegador. */
  origen: 'elegida' | 'registro' | 'dispositivo';
}

interface Guardado {
  elegida: Ciudad | null;
  recientes: Ciudad[];
}

const CLAVE = 'clover-lugar';
const VACIO: Guardado = { elegida: null, recientes: [] };
const oyentes = new Set<() => void>();
let crudo: string | null | undefined;
let actual: Guardado = VACIO;
/** Lo último que se cambió, para decirlo y poder deshacerlo. */
let cambio: { de: Ciudad | null; a: Ciudad } | null = null;
/** La ciudad del registro de cada persona: se pide una vez por visita. */
const registros = new Map<string, Ciudad | null>();
const pidiendo = new Set<string>();

const avisar = () => oyentes.forEach((f) => f());

function leer(): Guardado {
  let texto: string | null = crudo ?? null;
  try {
    texto = window.localStorage.getItem(CLAVE);
  } catch {
    /* sin almacenamiento: vale lo de esta visita */
  }
  if (texto === crudo) return actual;
  crudo = texto;
  try {
    const g = texto ? (JSON.parse(texto) as Partial<Guardado>) : VACIO;
    actual = { elegida: g.elegida ?? null, recientes: Array.isArray(g.recientes) ? g.recientes : [] };
  } catch {
    actual = VACIO;
  }
  return actual;
}

function guardar(g: Guardado) {
  crudo = JSON.stringify(g);
  actual = g;
  try {
    window.localStorage.setItem(CLAVE, crudo);
  } catch {
    /* sin almacenamiento */
  }
  avisar();
}

function suscribir(f: () => void) {
  oyentes.add(f);
  window.addEventListener('storage', f);
  return () => {
    oyentes.delete(f);
    window.removeEventListener('storage', f);
  };
}

export const ciudadDe = (m: Municipio, origen: Ciudad['origen'] = 'elegida'): Ciudad => ({
  municipio: m.codigoDane,
  nombre: nombreCorto(m.nombre),
  departamento: m.departamento,
  origen,
});

const ciudadDeRegistro = (l: TuLugar): Ciudad | null =>
  l.municipio && l.municipioNombre ? { municipio: l.municipio, nombre: nombreCorto(l.municipioNombre), departamento: l.departamentoNombre ?? '', origen: 'registro' } : null;

function pedirRegistro(repo: RepositorioCompradores, persona: string) {
  if (registros.has(persona) || pidiendo.has(persona)) return;
  pidiendo.add(persona);
  repo
    .lugarCatalogo()
    .then((r) => registros.set(persona, ciudadDeRegistro(r.lugar)))
    // Sin este dato se ven las rifas igual: el servidor sabe dónde vive la persona.
    .catch(() => registros.set(persona, null))
    .finally(() => {
      pidiendo.delete(persona);
      avisar();
    });
}

/** Solo para pruebas: olvida lo leído. */
export function olvidarCiudad() {
  crudo = undefined;
  actual = VACIO;
  cambio = null;
  registros.clear();
}

export interface Lugar {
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

export function useLugar(): Lugar {
  const repo = useRepositorio();
  const { comprador, cargando } = useSesion();
  const persona = comprador?.id;
  const guardado = useSyncExternalStore(suscribir, leer, () => VACIO);
  const registro = useSyncExternalStore(suscribir, () => (persona ? registros.get(persona) : null), () => undefined);
  const ultimo = useSyncExternalStore(suscribir, () => cambio, () => null);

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
      listo: guardado.elegida !== null || (!cargando && registro !== undefined),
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
  }, [guardado, registro, cargando, ultimo]);
}
