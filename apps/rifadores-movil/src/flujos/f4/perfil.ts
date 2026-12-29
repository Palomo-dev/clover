/**
 * Quién se está dando de alta: lo que escribió en R2 en esta sesión o, si no pasó por R2,
 * el rifador del repositorio. Lo que el servidor no entrega (la cédula completa) queda vacío: nunca se
 * rellena con un ejemplo.
 */
import type { Rifador, TipoPersona } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { useAlta, type RegistroAlta } from "./estado";

export interface PerfilAlta {
  tipo: TipoPersona;
  /** Razón social o nombre completo: el titular verificado. */
  titular: string;
  /** NIT (jurídica) o cédula (natural). */
  documento: string;
  /** Quien se verifica: representante legal o el rifador. */
  persona: string;
  cedula: string;
  /** Correo de contacto (o celular, si entró con celular). */
  contacto: string;
  medio: "correo" | "celular";
}

export function armarPerfil(rifador: Rifador | undefined, registro: RegistroAlta | null): PerfilAlta {
  if (registro) {
    const juridica = registro.tipoPersona === "juridica";
    return {
      tipo: registro.tipoPersona,
      titular: registro.nombre,
      documento: juridica ? (registro.nit ?? "") : registro.cedula,
      persona: juridica ? (registro.representante ?? "") : registro.nombre,
      cedula: registro.cedula,
      contacto: registro.contacto,
      medio: registro.medio,
    };
  }
  const juridica = (rifador?.tipoPersona ?? "juridica") === "juridica";
  const cedula = rifador?.representante?.cedula ?? "";
  return {
    tipo: juridica ? "juridica" : "natural",
    titular: rifador?.nombre ?? "",
    documento: (juridica ? rifador?.nit : cedula) ?? "",
    persona: rifador?.representante?.nombre ?? rifador?.nombre ?? "",
    cedula,
    contacto: rifador?.correo ?? rifador?.celular ?? "",
    medio: rifador?.correo || !rifador?.celular ? "correo" : "celular",
  };
}

/** «NIT 900.000.000-0» o «C.C. 1.000.004.821». El servidor no entrega la cédula: sin ella no se deja el rótulo solo. */
export function documentoTitular(p: PerfilAlta): string {
  return p.documento ? `${p.tipo === "natural" ? "C.C." : "NIT"} ${p.documento}` : "Con tu mismo documento";
}

export function usePerfilAlta(): { perfil: PerfilAlta; listo: boolean } {
  const { registro } = useAlta();
  const rifador = useCarga((r) => r.obtenerRifador());
  return { perfil: armarPerfil(rifador.datos, registro), listo: registro !== null || rifador.estado !== "cargando" };
}

/** «Motos del Valle S.A.S.» → «Motos del Valle» para el saludo. */
export function nombreCorto(nombre: string): string {
  return nombre.replace(/\s*S\.A\.S\.?$|\s*S\.A\.?$|\s*Ltda\.?$/i, "").trim();
}

/** Cierra una frase con punto sin duplicarlo («Motos del Valle S.A.S.» ya lo trae). */
export function conPunto(t: string): string {
  return t.endsWith(".") ? t : `${t}.`;
}
