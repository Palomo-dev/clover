/**
 * Quién se está dando de alta: lo que escribió en R2 en esta sesión o, si no pasó por R2,
 * el rifador del repositorio. El correo de contacto cae en el marcador del diseño.
 */
import type { Rifador, TipoPersona } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { useAlta, type RegistroAlta } from "./estado";
import { CORREO_EJEMPLO } from "./historia";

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
  return {
    tipo: juridica ? "juridica" : "natural",
    titular: rifador?.nombre ?? "Motos del Valle S.A.S.",
    documento: (juridica ? rifador?.nit : rifador?.representante?.cedula) ?? "900.000.000-0",
    persona: rifador?.representante?.nombre ?? rifador?.nombre ?? "Andrés Gómez",
    cedula: rifador?.representante?.cedula ?? "0.000.000.000",
    contacto: CORREO_EJEMPLO,
    medio: "correo",
  };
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
