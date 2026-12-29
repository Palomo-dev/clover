/** Lo que la persona hace sin cuenta (a quién sigue, qué guarda, qué le gusta) queda en este teléfono hasta que ingresa. */
import { leerInvitado, type AlmacenInvitado, type LoDelInvitado } from "@clover/datos-compradores";
import { useMemo, useSyncExternalStore } from "react";
import { guardarPreferencia, leerPreferencia, suscribirPreferencias } from "./preferencias";

const leer = () => leerPreferencia("invitado");

export const almacenInvitado: AlmacenInvitado = { leer, guardar: (texto) => guardarPreferencia("invitado", texto) };

export function useInvitado(): LoDelInvitado {
  const texto = useSyncExternalStore(suscribirPreferencias, leer, leer);
  return useMemo(() => leerInvitado(texto), [texto]);
}
