/**
 * Estado del alta (Flujo 4) que vive en el celular mientras se recorre: lo escrito en R2, las fotos de R3 y las
 * decisiones sobre permisos. En memoria a propósito: son datos y fotos de identidad, y no se guardan sin cifrar.
 */
import { useSyncExternalStore } from "react";
import type { TipoPersona } from "@clover/datos-rifadores";

export type EstadoPaso = "pendiente" | "lista" | "error";
export type IdPaso = "frente" | "reverso" | "biometria" | "selfie";

export interface ArchivoCargado {
  nombre: string;
  /** Fecha de expedición, `DD/MM/AAAA`. Solo en los datos de ejemplo: nadie lee el archivo en el celular. */
  expedido?: string;
  /** En bytes. */
  tamano?: number;
  uri?: string;
  tipo?: string | null;
  /** Referencia del servidor, cuando ya se subió. */
  referencia?: string;
}

export interface RegistroAlta {
  medio: "correo" | "celular";
  contacto: string;
  tipoPersona: TipoPersona;
  /** Razón social (jurídica) o nombre completo (natural). */
  nombre: string;
  nit?: string;
  representante?: string;
  /** Cédula del representante (jurídica) o del rifador (natural). */
  cedula: string;
  certificado?: ArchivoCargado;
}

export interface EstadoAlta {
  registro: RegistroAlta | null;
  /** Quien ya tiene cuenta y pidió el código para ingresar: a dónde se le envió. */
  ingreso: Pick<RegistroAlta, "medio" | "contacto"> | null;
  /** «Si ya tienes cuenta, el código te lleva a ella.»: lo dice el servidor al revisar el registro. */
  avisoRegistro: string | null;
  pasos: Record<IdPaso, EstadoPaso>;
  /** Dirección local de cada captura, para mostrarla. */
  fotos: Partial<Record<"frente" | "reverso" | "selfie", string>>;
  /** Referencia en el servidor de cada foto que él ya revisó: es lo que se envía. */
  revisadas: Partial<Record<"frente" | "reverso" | "selfie", string>>;
  /** Eligió verificarse por videollamada (sin biometría). */
  videollamada: boolean;
  /** Salió a medias de R3 con «Terminar después». */
  verificacionAMedias: boolean;
  /** Eligió «Lo hago después» en R5. */
  cuentaPendiente: boolean;
  /** Ya se ofreció el permiso de notificaciones en R4 (pantalla completa). */
  notifOfrecidaEnEstado: boolean;
  /** Ya se ofreció (o se descartó) la tarjeta de notificaciones en R6. */
  notifOfrecidaEnInicio: boolean;
  /** Respondió «No permitir» al diálogo de notificaciones. */
  notifNegadas: boolean;
}

const inicial = (): EstadoAlta => ({
  registro: null,
  ingreso: null,
  avisoRegistro: null,
  pasos: { frente: "pendiente", reverso: "pendiente", biometria: "pendiente", selfie: "pendiente" },
  fotos: {},
  revisadas: {},
  videollamada: false,
  verificacionAMedias: false,
  cuentaPendiente: false,
  notifOfrecidaEnEstado: false,
  notifOfrecidaEnInicio: false,
  notifNegadas: false,
});

let estado: EstadoAlta = inicial();
const oyentes = new Set<() => void>();

export function leerAlta(): EstadoAlta {
  return estado;
}

export function cambiarAlta(cambio: Partial<EstadoAlta> | ((e: EstadoAlta) => Partial<EstadoAlta>)) {
  const parcial = typeof cambio === "function" ? cambio(estado) : cambio;
  estado = { ...estado, ...parcial };
  oyentes.forEach((o) => o());
}

export function marcarPaso(id: IdPaso, valor: EstadoPaso) {
  cambiarAlta((e) => ({ pasos: { ...e.pasos, [id]: valor } }));
}

/** Para las pruebas. */
export function reiniciarAlta() {
  estado = inicial();
  oyentes.forEach((o) => o());
}

function suscribir(o: () => void) {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
}

export function useAlta(): EstadoAlta {
  return useSyncExternalStore(suscribir, leerAlta, leerAlta);
}
